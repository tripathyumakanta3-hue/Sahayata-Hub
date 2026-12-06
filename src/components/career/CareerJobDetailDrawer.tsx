import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  IndianRupee,
  ListChecks,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  EDUCATION_OPTIONS,
  isSafeExternalHttpUrl,
  type AiCareerFitPlan,
  type CareerUserProfile,
  type EvaluatedJobMatch,
  type IngestedJobPosting,
  type WorkMode,
} from '../../utils/careerMatchingEngine';
import type {
  CareerApplicationStatus,
  CareerSavedApplication,
} from '../../utils/careerOpportunityService';
import { speakText, stopSpeaking } from '../../utils/speech';

interface CareerJobDetailDrawerProps {
  open: boolean;
  lang: Language;
  evaluated: EvaluatedJobMatch;
  profile: CareerUserProfile;
  savedApp: CareerSavedApplication | undefined;
  onClose: () => void;
  onSaveStatus: (status: CareerApplicationStatus, notes: string) => void;
  onRemoveSaved: () => void;
}

const APP_STATUS_OPTIONS: Array<{
  value: CareerApplicationStatus;
  en: string;
  or: string;
}> = [
  { value: 'SAVED', en: 'Saved', or: 'ସଂରକ୍ଷିତ' },
  { value: 'APPLIED', en: 'Applied', or: 'ଆବେଦନ କଲି' },
  { value: 'INTERVIEW', en: 'Exam / Interview', or: 'ପରୀକ୍ଷା / ସାକ୍ଷାତ୍କାର' },
  { value: 'OFFER', en: 'Selected / Offer', or: 'ଚୟନିତ' },
];

export function formatWorkModeLabel(mode: WorkMode, lang: Language): string {
  if (lang === 'or') {
    if (mode === 'remote') return 'ରିମୋଟ୍ (ଘରୁ କାମ)';
    if (mode === 'hybrid') return 'ହାଇବ୍ରିଡ୍';
    return 'ଅଫିସ୍ (ଅନ୍-ସାଇଟ୍)';
  }
  if (mode === 'remote') return 'Remote';
  if (mode === 'hybrid') return 'Hybrid';
  return 'On-site';
}

export function formatReadableDate(isoOrDate: string | null | undefined, lang: Language): string {
  if (!isoOrDate) return lang === 'or' ? 'ଚାଲୁ ଅଛି (Rolling)' : 'Open / Rolling';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString(lang === 'or' ? 'en-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDeadlineUrgency(deadlineDate: string | null, lang: Language): {
  daysLeft: number | null;
  label: string;
  toneClass: string;
  urgent: boolean;
} {
  const isOr = lang === 'or';
  if (!deadlineDate) {
    return {
      daysLeft: null,
      label: isOr ? 'ନିରନ୍ତର ଆବେଦନ ଚାଲୁ' : 'Rolling Applications',
      toneClass: 'text-slate-700 bg-slate-100 border-slate-200',
      urgent: false,
    };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(deadlineDate);
  target.setHours(0, 0, 0, 0);
  if (Number.isNaN(target.getTime())) {
    return {
      daysLeft: null,
      label: isOr ? 'ଖୋଲା ଅଛି' : 'Open',
      toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
      urgent: false,
    };
  }
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0) {
    return {
      daysLeft: diffDays,
      label: isOr ? 'ଆବେଦନ ସମୟ ସମାପ୍ତ' : 'Deadline Passed',
      toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
      urgent: true,
    };
  }
  if (diffDays === 0) {
    return {
      daysLeft: 0,
      label: isOr ? 'ଆଜି ଶେଷ ତାରିଖ!' : 'Closes Today!',
      toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
      urgent: true,
    };
  }
  if (diffDays <= 5) {
    return {
      daysLeft: diffDays,
      label: isOr ? `ଜରୁରୀ: ${diffDays} ଦିନ ବାକି` : `Urgent: ${diffDays} days left`,
      toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
      urgent: true,
    };
  }
  if (diffDays <= 15) {
    return {
      daysLeft: diffDays,
      label: isOr ? `ଶୀଘ୍ର ଆବେଦନ: ${diffDays} ଦିନ ବାକି` : `Closing Soon: ${diffDays} days left`,
      toneClass: 'text-amber-900 bg-amber-50 border-amber-200',
      urgent: false,
    };
  }
  return {
    daysLeft: diffDays,
    label: isOr ? `ଖୋଲା ଅଛି · ${diffDays} ଦିନ ବାକି` : `Open · ${diffDays} days left`,
    toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    urgent: false,
  };
}

function buildSelectionSteps(job: IngestedJobPosting, lang: Language): string[] {
  const isOr = lang === 'or';
  const titleLower = `${job.title} ${job.domain} ${job.departmentOrIndustry}`.toLowerCase();

  if (job.sector === 'government') {
    if (/(nurse|cho|pharma|medical|health|anm|gnm)/i.test(titleLower)) {
      return isOr
        ? [
            'ଅନଲାଇନ୍ ଆବେଦନ ଓ ବୈଧ କାଉନସିଲ୍ ପଞ୍ଜୀକରଣ ଯାଞ୍ଚ',
            'ମେରିଟ୍ ତାଲିକା / ଲିଖିତ କମ୍ପ୍ୟୁଟର୍ ପରୀକ୍ଷା (CBT)',
            'ଜିଲ୍ଲା CDM & PHO କାର୍ଯ୍ୟାଳୟରେ ମୂଳ କାଗଜପତ୍ର ଯାଞ୍ଚ',
            'ଚୂଡ଼ାନ୍ତ ଚୟନ ଓ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ରରେ ନିଯୁକ୍ତି',
          ]
        : [
            'Online application submission & council registration check',
            'Merit shortlisting / Computer-Based Written Test (CBT)',
            'Original document verification at District CDM & PHO office',
            'Final merit publication & facility posting',
          ];
    }
    return isOr
      ? [
          'ଅନଲାଇନ୍ ପଞ୍ଜୀକରଣ ଓ ଯୋଗ୍ୟତା / ବର୍ଗ ପ୍ରମାଣପତ୍ର ଦାଖଲ',
          'ପ୍ରାରମ୍ଭିକ ଓ ମୁଖ୍ୟ ଲିଖିତ ପରୀକ୍ଷା (CBT / OMR)',
          'କମ୍ପ୍ୟୁଟର୍ / ଦକ୍ଷତା ପରୀକ୍ଷା ଓ କାଗଜପତ୍ର ଯାଞ୍ଚ',
          'ଚୂଡ଼ାନ୍ତ ମେରିଟ୍ ତାଲିକା ଓ ଜିଲ୍ଲା ନିଯୁକ୍ତି ପତ୍ର',
        ]
      : [
          'Online registration & eligibility / category verification',
          'Preliminary & Main Written Examination (CBT / OMR)',
          'Computer / Skill Test & Original Document Verification',
          'Final Merit List publication & District Appointment Letter',
        ];
  }

  if (/(analyst|mis|data|software|developer|react|it|tech)/i.test(titleLower)) {
    return isOr
      ? [
          'ଆବେଦନ ଓ ରିଜ୍ୟୁମ୍ ପ୍ରାଥମିକ ଚୟନ',
          'ବ୍ୟବହାରିକ ଦକ୍ଷତା ପରୀକ୍ଷା (Excel / SQL / Technical Task)',
          'ଟେକ୍ନିକାଲ୍ ଓ HR ସାକ୍ଷାତକାର (ଅନଲାଇନ୍ କିମ୍ବା ଅଫିସ୍)',
          'ଅଫର୍ ଲେଟର୍ ଓ ପ୍ରଶିକ୍ଷଣ ସହ ଯୋଗଦାନ',
        ]
      : [
          'Application & resume screening against core skills',
          'Practical skills assessment (Excel / SQL / Technical assignment)',
          'Technical & HR Interview (Virtual or In-person)',
          'Offer letter issuance & structured onboarding',
        ];
  }

  if (/(account|gst|tally|finance|bank)/i.test(titleLower)) {
    return isOr
      ? [
          'ରିଜ୍ୟୁମ୍ ଓ ବାଣିଜ୍ୟ/Tally ଯୋଗ୍ୟତା ଯାଞ୍ଚ',
          'Tally Prime, GST ରିଟର୍ଣ୍ଣ ଓ Excel ବ୍ୟବହାରିକ ପରୀକ୍ଷା',
          'ଆକାଉଣ୍ଟ୍ସ ମ୍ୟାନେଜର୍ ଓ HR ସାକ୍ଷାତକାର',
          'କାଗଜପତ୍ର ଯାଞ୍ଚ ଓ ଚୂଡ଼ାନ୍ତ ନିଯୁକ୍ତି',
        ]
      : [
          'Resume & Commerce / Tally qualification screening',
          'Practical test on Tally Prime, GST filing & Excel sheets',
          'Accounts Manager & HR personal interview',
          'Reference verification & final joining offer',
        ];
  }

  return isOr
    ? [
        'ପ୍ରୋଫାଇଲ୍ ଓ ଆବେଦନ ପ୍ରାଥମିକ ଯାଞ୍ଚ',
        'ବ୍ୟବହାରିକ ଦକ୍ଷତା କିମ୍ବା ଟ୍ରେଡ୍ ମୂଲ୍ୟାଙ୍କନ',
        'ନିଯୁକ୍ତିଦାତା ଓ HR ସାକ୍ଷାତକାର',
        'ଚୂଡ଼ାନ୍ତ ଚୟନ ଓ ଯୋଗଦାନ ପତ୍ର',
      ]
    : [
        'Initial application & profile shortlisting',
        'Practical skill or domain competency evaluation',
        'Hiring manager & HR interview round',
        'Document check & final offer letter',
      ];
}

export function CareerJobDetailDrawer({
  open,
  lang,
  evaluated,
  profile,
  savedApp,
  onClose,
  onSaveStatus,
  onRemoveSaved,
}: CareerJobDetailDrawerProps) {
  const isOr = lang === 'or';
  const { job, matchScore, breakdown, matchedSkills, missingSkills, matchReasons, eligibilityWarnings } =
    evaluated;

  const [notes, setNotes] = useState(savedApp?.notes ?? '');
  const [aiPlan, setAiPlan] = useState<AiCareerFitPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  // Quick Demo Apply Form & Confirmation state
  const [viewMode, setViewMode] = useState<'details' | 'apply_form' | 'apply_confirmed'>('details');
  const [applicantName, setApplicantName] = useState(profile.fullName || '');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantDistrict, setApplicantDistrict] = useState(profile.district || 'Bhubaneswar');
  const [applicantQualification, setApplicantQualification] = useState(() => {
    const matched = EDUCATION_OPTIONS.find((e) => e.value === profile.educationLevel);
    return matched ? `${matched.labelEn} (${profile.stream || 'General'})` : profile.educationLevel;
  });
  const [applicantNote, setApplicantNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRefId, setSubmittedRefId] = useState<string | null>(null);
  const [submittedAtLabel, setSubmittedAtLabel] = useState<string>('');

  useEffect(() => {
    setNotes(savedApp?.notes ?? '');
    setAiPlan(null);
    setPlanError(null);
    setViewMode('details');
    setFormError(null);
    setSubmittedRefId(null);
    stopSpeaking();
    setSpeaking(false);
  }, [job.id, open]);

  useEffect(() => {
    if (!open) return;
    setApplicantName((prev) => prev || profile.fullName || '');
    setApplicantDistrict((prev) => prev || profile.district || 'Bhubaneswar');
  }, [open, profile.fullName, profile.district]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const safeApplyUrl = isSafeExternalHttpUrl(job.applyUrl)
    ? job.applyUrl
    : 'https://www.ncs.gov.in/';

  const urgency = useMemo(
    () => getDeadlineUrgency(job.deadlineDate, lang),
    [job.deadlineDate, lang]
  );

  const selectionSteps = useMemo(() => buildSelectionSteps(job, lang), [job, lang]);

  if (!open) return null;

  const handleClose = () => {
    stopSpeaking();
    setSpeaking(false);
    onClose();
  };

  const handleGenerateAiPlan = async () => {
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const resp = await fetch('/api/career/ai-fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          profile,
          job,
          matchScore,
        }),
      });
      const data = (await resp.json()) as AiCareerFitPlan & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not generate preparation plan.');
      setAiPlan(data);
    } catch (err) {
      setPlanError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ପ୍ରସ୍ତୁତି ଯୋଜନା ତିଆରି ହୋଇପାରିଲା ନାହିଁ।'
          : 'Failed to generate AI prep plan.'
      );
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleToggleSpeech = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const vacanciesPhrase = job.vacanciesCount
      ? isOr
        ? `ମୋଟ ${job.vacanciesCount} ପଦବୀ।`
        : `${job.vacanciesCount} total vacancies.`
      : '';
    const text = isOr
      ? `${job.title}। ସଂସ୍ଥା: ${job.organization}। ସ୍ଥାନ: ${job.location}। ଦରମା: ${job.salaryDisplay}। ${vacanciesPhrase} ${job.summary}`
      : `${job.title}. Organization: ${job.organization}. Location: ${job.location}. Salary: ${job.salaryDisplay}. ${vacanciesPhrase} ${job.summary}`;
    setSpeaking(true);
    void speakText(text, lang, {
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const handleSubmitDemoApplication = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = applicantName.trim();
    const cleanPhone = applicantPhone.trim();
    if (cleanName.length < 2) {
      setFormError(
        isOr ? 'ଦୟାକରି ଆପଣଙ୍କ ପୂର୍ଣ୍ଣ ନାମ ଲେଖନ୍ତୁ।' : 'Please enter your full name to submit.'
      );
      return;
    }
    if (cleanPhone.length < 6) {
      setFormError(
        isOr
          ? 'ଦୟାକରି ବୈଧ ମୋବାଇଲ୍ ନମ୍ବର କିମ୍ବା ଇମେଲ୍ ଲେଖନ୍ତୁ।'
          : 'Please enter a valid mobile number or email address.'
      );
      return;
    }
    setFormError(null);
    const refCode = `SH-${job.sector === 'government' ? 'GOV' : 'PVT'}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;
    const nowLabel = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    setSubmittedRefId(refCode);
    setSubmittedAtLabel(nowLabel);

    const trackerNote = `Demo Application Ref: ${refCode} · Applicant: ${cleanName} (${applicantDistrict})${
      applicantNote.trim() ? ` · ${applicantNote.trim()}` : ''
    }`;
    setNotes(trackerNote);
    onSaveStatus('APPLIED', trackerNote);
    setViewMode('apply_confirmed');
  };

  const breakdownRows = [
    { label: isOr ? 'ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା' : 'Qualification & Experience', score: breakdown.qualification, max: 30 },
    { label: isOr ? 'ଦକ୍ଷତା ମେଳ' : 'Skills & Certifications', score: breakdown.skills, max: 30 },
    { label: isOr ? 'କ୍ଷେତ୍ର ଓ ବିଭାଗ' : 'Sector & Domain Fit', score: breakdown.sectorDomain, max: 15 },
    { label: isOr ? 'ସ୍ଥାନ ଓ କାର୍ଯ୍ୟ ମୋଡ୍' : 'Location & Work Mode', score: breakdown.locationMode, max: 15 },
    { label: isOr ? 'ଦରମା ଓ ବୟସ ଯୋଗ୍ୟତା' : 'Salary & Age Eligibility', score: breakdown.salaryEligibility, max: 10 },
  ];

  const scoreAccent =
    matchScore >= 75
      ? 'text-emerald-800'
      : matchScore >= 55
      ? 'text-amber-700'
      : 'text-slate-600';

  const vacancyText = job.vacanciesCount
    ? isOr
      ? `${job.vacanciesCount.toLocaleString('en-IN')} ପଦବୀ`
      : `${job.vacanciesCount.toLocaleString('en-IN')} ${job.vacanciesCount === 1 ? 'Post' : 'Posts'}`
    : isOr
    ? 'ଏକାଧିକ ପଦବୀ'
    : 'Multiple Vacancies';

  const ageLimitText =
    job.ageLimitMin !== null && job.ageLimitMax !== null
      ? isOr
        ? `${job.ageLimitMin} – ${job.ageLimitMax} ବର୍ଷ${
            job.sector === 'government' ? ' (SC/ST/SEBC/ମହିଳାଙ୍କ ପାଇଁ ସରକାରୀ ରିହାତି)' : ''
          }`
        : `${job.ageLimitMin}–${job.ageLimitMax} years${
            job.sector === 'government' ? ' (+ Govt category relaxation)' : ''
          }`
      : isOr
      ? 'କୌଣସି କଠୋର ବୟସ ସୀମା ନାହିଁ (୧୮+ ବର୍ଷ)'
      : 'No strict upper age limit (18+ years)';

  const experienceText =
    job.minExperienceYears === 0
      ? isOr
        ? `୦ – ${job.maxExperienceYears} ବର୍ଷ (ନୂତନ ପ୍ରାର୍ଥୀ ଯୋଗ୍ୟ)`
        : `0–${job.maxExperienceYears} yrs (Freshers eligible)`
      : isOr
      ? `${job.minExperienceYears} – ${job.maxExperienceYears} ବର୍ଷ ଅଭିଜ୍ଞତା`
      : `${job.minExperienceYears}–${job.maxExperienceYears} years experience`;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="career-job-modal-title"
      className="no-print print:hidden fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label={isOr ? 'ବିବରଣୀ ବନ୍ଦ କରନ୍ତୁ' : 'Close job details'}
        onClick={handleClose}
        className="app-backdrop-enter absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Modal / Slide-Up Drawer Container */}
      <div className="app-sheet-enter relative z-10 w-full max-w-3xl max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Mobile Grab Handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-slate-300" aria-hidden="true" />
        </div>

        {/* Sticky Modal Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={
                viewMode === 'apply_form' ? () => setViewMode('details') : handleClose
              }
              aria-label={isOr ? 'ଫେରନ୍ତୁ' : 'Back'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={2.4} />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-800 truncate">
                {viewMode === 'apply_form'
                  ? isOr
                    ? 'ତ୍ୱରିତ ଡେମୋ ଆବେଦନ ଫର୍ମ'
                    : 'Quick Demo Application'
                  : viewMode === 'apply_confirmed'
                  ? isOr
                    ? 'ଆବେଦନ ନିଶ୍ଚିତକରଣ'
                    : 'Application Confirmed'
                  : isOr
                  ? 'ସମ୍ପୂର୍ଣ୍ଣ ଚାକିରି ବିବରଣୀ'
                  : 'Complete Job Details'}
              </p>
              <p className="text-xs text-slate-500 truncate">{job.organization}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewMode === 'details' && (
              <button
                type="button"
                onClick={handleToggleSpeech}
                aria-label={speaking ? 'Stop reading' : 'Read aloud'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span className="hidden xs:inline">
                  {speaking ? (isOr ? 'ବନ୍ଦ' : 'Stop') : isOr ? 'ଶୁଣନ୍ତୁ' : 'Listen'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* VIEW 1: COMPLETE JOB DETAILS */}
          {viewMode === 'details' && (
            <>
              {/* 1. JOB OVERVIEW */}
              <section className="space-y-4 border-b border-slate-100 pb-5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                  <span
                    className={
                      job.sector === 'government'
                        ? 'text-emerald-800 font-bold'
                        : 'text-indigo-700 font-bold'
                    }
                  >
                    {job.sector === 'government'
                      ? isOr
                        ? 'ସରକାରୀ ଚାକିରି'
                        : 'Government'
                      : isOr
                      ? 'ଘରୋଇ ଚାକିରି'
                      : 'Private'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatWorkModeLabel(job.workMode, lang)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{job.domain}</span>
                  {savedApp && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-800 font-bold">
                        {isOr ? 'ସ୍ଥିତି:' : 'Status:'} {savedApp.status}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <h2
                      id="career-job-modal-title"
                      className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug [text-wrap:balance]"
                    >
                      {job.title}
                    </h2>
                    <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{job.organization}</span>
                    </p>
                  </div>

                  <div className="shrink-0 sm:text-right">
                    <p className="text-xs font-semibold text-slate-500">
                      {isOr ? 'ପ୍ରୋଫାଇଲ୍ ମ୍ୟାଚ୍' : 'Profile Match'}
                    </p>
                    <p
                      className={`text-3xl font-extrabold font-mono tabular-nums leading-none mt-1 ${scoreAccent}`}
                    >
                      {matchScore}%
                    </p>
                  </div>
                </div>

                {/* Structured Overview Grid */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <IndianRupee className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{isOr ? 'ଦରମା / ବେତନ ସ୍କେଲ୍' : 'Salary / Pay Scale'}</span>
                    </dt>
                    <dd className="text-sm font-bold text-slate-950 font-mono tabular-nums mt-1">
                      {job.salaryDisplay}
                    </dd>
                  </div>

                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{isOr ? 'କାର୍ଯ୍ୟ ସ୍ଥାନ' : 'Location'}</span>
                    </dt>
                    <dd className="text-sm font-bold text-slate-950 mt-1">{job.location}</dd>
                  </div>

                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{isOr ? 'ଚାକିରି ପ୍ରକାର ଓ ମୋଡ୍' : 'Job Type & Mode'}</span>
                    </dt>
                    <dd className="text-sm font-bold text-slate-950 mt-1">
                      {job.sector === 'government'
                        ? isOr
                          ? 'ସରକାରୀ'
                          : 'Government'
                        : isOr
                        ? 'ଘରୋଇ'
                        : 'Private'}{' '}
                      · {formatWorkModeLabel(job.workMode, lang)}
                    </dd>
                  </div>

                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{isOr ? 'ବିଭାଗ / ସୂତ୍ର' : 'Department / Source'}</span>
                    </dt>
                    <dd className="text-sm font-bold text-slate-950 mt-1 truncate" title={job.departmentOrIndustry || job.sourceName}>
                      {job.departmentOrIndustry || job.sourceName}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 2. VACANCY & DEADLINES */}
              <section className="space-y-3 border-b border-slate-100 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-950">
                    {isOr ? 'ପଦବୀ ସଂଖ୍ୟା ଓ ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ତାରିଖ' : 'Vacancy & Important Deadlines'}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold font-mono tabular-nums ${urgency.toneClass}`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{urgency.label}</span>
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-slate-200 p-3.5 bg-white">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{isOr ? 'ମୋଟ ପଦବୀ ସଂଖ୍ୟା' : 'Total Vacancies'}</span>
                    </dt>
                    <dd className="text-base font-extrabold text-slate-950 font-mono tabular-nums mt-1">
                      {vacancyText}
                    </dd>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-3.5 bg-white">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{isOr ? 'ଆବେଦନ ଆରମ୍ଭ ତାରିଖ' : 'Application Start Date'}</span>
                    </dt>
                    <dd className="text-sm font-bold text-slate-950 font-mono tabular-nums mt-1">
                      {formatReadableDate(job.postedAt, lang)}
                    </dd>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-3.5 bg-white">
                    <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>{isOr ? 'ଆବେଦନ ଶେଷ ତାରିଖ' : 'Last Date to Apply'}</span>
                    </dt>
                    <dd className="text-sm font-extrabold text-rose-800 font-mono tabular-nums mt-1">
                      {formatReadableDate(job.deadlineDate, lang)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 3. ELIGIBILITY & REQUIREMENTS */}
              <section className="space-y-3.5 border-b border-slate-100 pb-5">
                <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>{isOr ? 'ଯୋଗ୍ୟତା ଓ ଆବଶ୍ୟକ ଦକ୍ଷତା' : 'Eligibility & Requirements'}</span>
                </h3>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">
                      {isOr ? 'ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା' : 'Educational Qualification'}
                    </dt>
                    <dd className="font-bold text-slate-950 mt-1 text-xs sm:text-sm">
                      {job.educationLabel}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-semibold text-slate-500">
                      {isOr ? 'ବୟସ ସୀମା' : 'Age Limit'}
                    </dt>
                    <dd className="font-bold text-slate-950 mt-1 font-mono tabular-nums text-xs sm:text-sm">
                      {ageLimitText}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-semibold text-slate-500">
                      {isOr ? 'ଅଭିଜ୍ଞତା' : 'Experience Required'}
                    </dt>
                    <dd className="font-bold text-slate-950 mt-1 text-xs sm:text-sm">
                      {experienceText}
                    </dd>
                  </div>
                </dl>

                {/* Key Skills Needed */}
                <div className="pt-1 space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    {isOr ? 'ଆବଶ୍ୟକ ମୁଖ୍ୟ ଦକ୍ଷତା' : 'Key Skills Needed'} (
                    {job.requiredSkills.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3">
                      <p className="font-bold text-emerald-900">
                        {isOr ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ସହିତ ମେଳ' : 'Matched with Your Profile'} (
                        {matchedSkills.length})
                      </p>
                      <p className="text-slate-700 mt-1 leading-relaxed">
                        {matchedSkills.length > 0
                          ? matchedSkills.join(' · ')
                          : isOr
                          ? 'କୌଣସି ସିଧାସଳଖ ଦକ୍ଷତା ମେଳ ନାହିଁ'
                          : 'No direct skill overlap yet'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <p className="font-bold text-slate-800">
                        {isOr ? 'ଅତିରିକ୍ତ ଆବଶ୍ୟକ ଦକ୍ଷତା' : 'Additional Skills to Highlight'} (
                        {missingSkills.length})
                      </p>
                      <p className="text-slate-600 mt-1 leading-relaxed">
                        {missingSkills.length > 0
                          ? missingSkills.join(' · ')
                          : isOr
                          ? 'ସମସ୍ତ ମୁଖ୍ୟ ଦକ୍ଷତା ଆପଣଙ୍କ ପ୍ରୋଫାଇଲରେ ଅଛି'
                          : 'All listed skills covered in your profile'}
                      </p>
                    </div>
                  </div>
                </div>

                {eligibilityWarnings.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {eligibilityWarnings.map((warn) => (
                      <li key={warn} className="flex items-start gap-2 text-xs text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
                        <span>{warn}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 4. SELECTION PROCESS & DESCRIPTION */}
              <section className="space-y-4 border-b border-slate-100 pb-5">
                <div className="space-y-2">
                  <h3 className="text-sm font-extrabold text-slate-950">
                    {isOr ? 'କାର୍ଯ୍ୟ ଦାୟିତ୍ୱ ଓ ବିବରଣୀ' : 'Role Description & Responsibilities'}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{job.summary}</p>
                  {job.highlights.length > 0 && (
                    <ul className="space-y-1.5 pt-1">
                      {job.highlights.map((h) => (
                        <li
                          key={h}
                          className="flex items-start gap-2 text-xs sm:text-sm text-slate-700"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2.5 pt-1">
                  <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-emerald-800 shrink-0" />
                    <span>{isOr ? 'ଚୟନ ପ୍ରକ୍ରିୟା (Selection Process)' : 'Selection Process'}</span>
                  </h4>
                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectionSteps.map((step, index) => (
                      <li
                        key={step}
                        className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs sm:text-sm text-slate-800"
                      >
                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <span className="leading-snug">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>

              {/* 5. PROFILE MATCH SCORE BREAKDOWN */}
              <section className="space-y-3 border-b border-slate-100 pb-5">
                <h3 className="text-sm font-extrabold text-slate-950">
                  {isOr
                    ? 'ପ୍ରୋଫାଇଲ୍ ମ୍ୟାଚ୍ ବିଶ୍ଳେଷଣ (୧୦୦ ମଧ୍ୟରୁ)'
                    : 'Profile Match Breakdown (Out of 100)'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                  {breakdownRows.map((row) => {
                    const pct = Math.round((row.score / row.max) * 100);
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{row.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {row.score}/{row.max}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-700 transition-all duration-200"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {matchReasons.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {matchReasons.map((reason) => (
                      <li key={reason} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 6. APPLICATION TRACKER (IF SAVED / APPLIED) */}
              {savedApp && (
                <section className="space-y-3 border-b border-slate-100 pb-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-slate-900">
                      {isOr ? 'ଆବେଦନ ସ୍ଥିତି ଓ ନୋଟ୍' : 'Application Tracker'}
                    </p>
                    <button
                      type="button"
                      onClick={onRemoveSaved}
                      className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                    >
                      {isOr ? 'ଟ୍ରାକରରୁ ହଟାନ୍ତୁ' : 'Remove from Tracker'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {APP_STATUS_OPTIONS.map((opt) => {
                      const active = savedApp.status === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onSaveStatus(opt.value, notes)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          {isOr ? opt.or : opt.en}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      maxLength={400}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={
                        isOr
                          ? 'ଆବେଦନ ନମ୍ବର, ପରୀକ୍ଷା ତାରିଖ କିମ୍ବା ନୋଟ୍...'
                          : 'Add registration ID, exam date, or follow-up note...'
                      }
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[40px]"
                    />
                    <button
                      type="button"
                      onClick={() => onSaveStatus(savedApp.status, notes)}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                    >
                      {isOr ? 'ନୋଟ୍ ସେଭ୍' : 'Save Note'}
                    </button>
                  </div>
                </section>
              )}

              {/* 7. OPTIONAL AI 7-DAY PREPARATION PLAN + OFFICIAL LINK */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-950">
                      {isOr ? '୭-ଦିନ ପ୍ରସ୍ତୁତି ଯୋଜନା ଓ ଅଫିସିଆଲ୍ ଲିଙ୍କ୍' : '7-Day Prep Plan & Official Portal'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {isOr
                        ? 'ଆବଶ୍ୟକ ହେଲେ କାଗଜପତ୍ର ତାଲିକା ଓ ପ୍ରସ୍ତୁତି ପରାମର୍ଶ ପାଆନ୍ତୁ'
                        : 'Optional gap analysis, document checklist, or visit the external recruitment portal'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingPlan}
                      onClick={() => void handleGenerateAiPlan()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-900 whitespace-nowrap cursor-pointer min-h-[40px]"
                    >
                      {loadingPlan ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span>
                        {loadingPlan
                          ? isOr
                            ? 'ପ୍ରସ୍ତୁତ ହେଉଛି...'
                            : 'Generating...'
                          : isOr
                          ? 'ପ୍ରସ୍ତୁତି ଯୋଜନା'
                          : 'Prep Plan'}
                      </span>
                    </button>

                    <a
                      href={safeApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap min-h-[40px]"
                    >
                      <span>{isOr ? 'ଅଫିସିଆଲ୍ ପୋର୍ଟାଲ୍' : 'Official Portal'}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </div>

                {planError && <p className="text-xs font-semibold text-rose-700">{planError}</p>}

                {aiPlan && (
                  <div className="space-y-3.5 pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-700">
                    <p className="font-semibold text-slate-950">{aiPlan.fitVerdict}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs font-bold text-emerald-800 mb-1">
                          {isOr ? 'ଆପଣଙ୍କ ଶକ୍ତି' : 'Your Key Strengths'}
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-xs">
                          {aiPlan.strengthHighlights.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-bold text-amber-800 mb-1">
                          {isOr ? 'ଉନ୍ନତି ପାଇଁ କ୍ଷେତ୍ର' : 'Gaps to Address'}
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-xs">
                          {aiPlan.skillGapsToClose.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 mb-1">
                        {isOr ? '୭-ଦିନ କାର୍ଯ୍ୟ ଯୋଜନା' : '7-Day Action Plan'}
                      </p>
                      <ol className="list-decimal pl-4 space-y-1 text-xs">
                        {aiPlan.sevenDayActionPlan.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 mb-1">
                        {isOr ? 'ଆବଶ୍ୟକ କାଗଜପତ୍ର' : 'Documents Checklist'}
                      </p>
                      <p className="text-xs text-slate-600">{aiPlan.documentsChecklist.join(' · ')}</p>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {/* VIEW 2: QUICK DEMO APPLICATION FORM */}
          {viewMode === 'apply_form' && (
            <form id="career-demo-apply-form" onSubmit={handleSubmitDemoApplication} className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1">
                <p className="text-xs font-bold text-emerald-800">
                  {isOr ? 'ଆବେଦନ କରୁଥିବା ପଦବୀ' : 'Applying For'}
                </p>
                <h3 className="text-base font-extrabold text-slate-950">{job.title}</h3>
                <p className="text-xs text-slate-600">
                  {job.organization} · {job.location} · {vacancyText}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-slate-700">
                    {isOr ? 'ପ୍ରାର୍ଥୀଙ୍କ ପୂର୍ଣ୍ଣ ନାମ *' : 'Full Name *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: ସୁମନ କୁମାର ସାହୁ' : 'e.g., Suman Kumar Sahoo'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-slate-700">
                    {isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର / ଇମେଲ୍ *' : 'Mobile Number or Email *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: 98610-XXXXX' : 'e.g., 98610-XXXXX or email'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-slate-700">
                    {isOr ? 'ଜିଲ୍ଲା / ସ୍ଥାନ' : 'District / City'}
                  </span>
                  <input
                    type="text"
                    value={applicantDistrict}
                    onChange={(e) => setApplicantDistrict(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: ସମ୍ବଲପୁର / ଭୁବନେଶ୍ୱର' : 'e.g., Sambalpur / Bhubaneswar'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-slate-700">
                    {isOr ? 'ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା' : 'Highest Qualification'}
                  </span>
                  <input
                    type="text"
                    value={applicantQualification}
                    onChange={(e) => setApplicantQualification(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">
                  {isOr ? 'ଅଭିଜ୍ଞତା / ସଂକ୍ଷିପ୍ତ ବିବରଣୀ (ଐଚ୍ଛିକ)' : 'Experience / Brief Note (Optional)'}
                </span>
                <textarea
                  rows={3}
                  value={applicantNote}
                  onChange={(e) => setApplicantNote(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଆପଣଙ୍କ ମୁଖ୍ୟ ଦକ୍ଷତା (ଯଥା Excel, Tally, Odia Typing) କିମ୍ବା ପ୍ରମାଣପତ୍ର ଲେଖନ୍ତୁ...'
                      : 'Mention relevant skills (e.g., Excel, SQL, Tally Prime) or certifications...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 bg-white focus:outline-none focus:border-emerald-700"
                />
              </label>

              {formError && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {formError}
                </p>
              )}

              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଡେମୋ ମୋଡ୍: ଆପଣଙ୍କ ଆବେଦନ ସ୍ଥାନୀୟ ଭାବେ "ଆବେଦନ କଲି (APPLIED)" ସ୍ଥିତି ସହ ଆଲର୍ଟ ଓ ଟ୍ରାକରରେ ସେଭ୍ ହେବ।'
                  : 'Demo Mode: Submitting logs a simulated application confirmation locally and updates your Application Tracker to APPLIED.'}
              </p>
            </form>
          )}

          {/* VIEW 3: SIMULATED APPLICATION CONFIRMATION */}
          {viewMode === 'apply_confirmed' && (
            <div className="py-4 space-y-5 text-center max-w-lg mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" strokeWidth={2.4} />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl font-extrabold text-slate-950">
                  {isOr ? 'ଆବେଦନ ସଫଳତାର ସହ ଦାଖଲ ହେଲା!' : 'Application Submitted Successfully!'}
                </h3>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ଆପଣଙ୍କ ଡେମୋ ଆବେଦନ ରେକର୍ଡ ହୋଇଛି ଏବଂ "ଆଲର୍ଟ ଓ ଟ୍ରାକର୍" ଟ୍ୟାବରେ ସଂରକ୍ଷିତ ହୋଇଛି।'
                    : 'Your demo application has been recorded and automatically saved in your Alerts & Tracker tab.'}
                </p>
              </div>

              <dl className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 font-semibold">
                    {isOr ? 'ଆବେଦନ ରେଫରେନ୍ସ ID' : 'Reference ID'}
                  </dt>
                  <dd className="font-mono tabular-nums font-extrabold text-emerald-800">
                    {submittedRefId}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 font-semibold">{isOr ? 'ପଦବୀ' : 'Position'}</dt>
                  <dd className="font-bold text-slate-950 text-right truncate max-w-[260px]">
                    {job.title}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 font-semibold">{isOr ? 'ପ୍ରାର୍ଥୀ' : 'Applicant'}</dt>
                  <dd className="font-semibold text-slate-900">
                    {applicantName} ({applicantDistrict})
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 font-semibold">{isOr ? 'ସମୟ' : 'Submitted At'}</dt>
                  <dd className="font-mono tabular-nums text-slate-700">{submittedAtLabel}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <a
                  href={safeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap min-h-[44px]"
                >
                  <span>{isOr ? 'ଅଫିସିଆଲ୍ ପୋର୍ଟାଲ୍ ଦେଖନ୍ତୁ' : 'Visit Official Portal'}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={handleClose}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <span>{isOr ? 'ଚାକିରି ତାଲିକାକୁ ଫେରନ୍ତୁ' : 'Done / Back to Jobs'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer Action Bar */}
        {viewMode !== 'apply_confirmed' && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/95 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={viewMode === 'apply_form' ? () => setViewMode('details') : handleClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>
                {viewMode === 'apply_form'
                  ? isOr
                    ? 'ବିବରଣୀକୁ ଫେରନ୍ତୁ'
                    : 'Back to Details'
                  : isOr
                  ? 'ବନ୍ଦ / ଫେରନ୍ତୁ'
                  : 'Close / Back'}
              </span>
            </button>

            <div className="flex items-center gap-2.5">
              {viewMode === 'details' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      savedApp
                        ? onSaveStatus(savedApp.status, notes)
                        : onSaveStatus('SAVED', notes)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    <Bookmark
                      className={`w-4 h-4 shrink-0 ${
                        savedApp ? 'fill-slate-900 text-slate-900' : ''
                      }`}
                    />
                    <span>
                      {savedApp
                        ? isOr
                          ? 'ସଂରକ୍ଷିତ'
                          : 'Saved'
                        : isOr
                        ? 'ସେଭ୍ କରନ୍ତୁ'
                        : 'Save'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('apply_form')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>
                      {savedApp?.status === 'APPLIED'
                        ? isOr
                          ? 'ପୁନଃ ଆବେଦନ କରନ୍ତୁ'
                          : 'Apply Again'
                        : isOr
                        ? 'ବର୍ତ୍ତମାନ ଆବେଦନ କରନ୍ତୁ'
                        : 'Apply Now'}
                    </span>
                  </button>
                </>
              )}

              {viewMode === 'apply_form' && (
                <button
                  type="submit"
                  form="career-demo-apply-form"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ଆବେଦନ ଦାଖଲ କରନ୍ତୁ' : 'Submit Application'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}
