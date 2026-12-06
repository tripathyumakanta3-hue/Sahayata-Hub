import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';
import type { Language } from '../../types';
import type { CareerUserProfile } from '../../utils/careerMatchingEngine';
import { ReadAloudButton } from '../ReadAloudButton';

interface CareerGuidancePanelProps {
  lang: Language;
  profile: CareerUserProfile;
  onEditProfile: () => void;
}

interface InterviewQA {
  id: string;
  trackEn: string;
  trackOr: string;
  questionEn: string;
  questionOr: string;
  answerEn: string;
  answerOr: string;
  tipEn: string;
  tipOr: string;
}

const INTERVIEW_QA_LIST: InterviewQA[] = [
  {
    id: 'qa-intro',
    trackEn: 'All Interviews · Opening',
    trackOr: 'ସମସ୍ତ ସାକ୍ଷାତକାର · ପରିଚୟ',
    questionEn: 'Tell us about yourself and your educational background.',
    questionOr: 'ନିଜ ବିଷୟରେ ଏବଂ ଆପଣଙ୍କ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ବିଷୟରେ କୁହନ୍ତୁ।',
    answerEn:
      'Start with your name, home district in Odisha, highest qualification, key practical skills (e.g., MS Excel, Tally, ITI trade, or teaching), and end with why you are motivated to contribute to this role.',
    answerOr:
      'ଆପଣଙ୍କ ନାମ, ଓଡ଼ିଶାର ଜିଲ୍ଲା, ସର୍ବୋଚ୍ଚ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ଓ ମୁଖ୍ୟ ଦକ୍ଷତା (ଯେପରି Excel, Tally, ITI ବା ଶିକ୍ଷାଦାନ) ସଂକ୍ଷେପରେ କହି ଏହି ପଦବୀରେ କାମ କରିବାର ଉତ୍ସାହ ପ୍ରକାଶ କରନ୍ତୁ।',
    tipEn: 'Keep it crisp (60–75 seconds) and avoid reading your resume line by line.',
    tipOr: '୬୦–୭୫ ସେକେଣ୍ଡ୍ ଭିତରେ ସ୍ପଷ୍ଟ ଓ ଆତ୍ମବିଶ୍ୱାସର ସହ କୁହନ୍ତୁ।',
  },
  {
    id: 'qa-govt-viva',
    trackEn: 'OSSC / OSSSC / Govt Viva',
    trackOr: 'OSSC / OSSSC / ସରକାରୀ ଭାଇଭା',
    questionEn: 'Why do you want to work in Odisha public administration / rural services?',
    questionOr: 'ଓଡ଼ିଶା ସରକାରୀ ସେବା ବା ଗ୍ରାମୀଣ ପ୍ରଶାସନରେ କାମ କରିବାକୁ କାହିଁକି ଚାହୁଁଛନ୍ତି?',
    answerEn:
      'Highlight grassroots understanding of district blocks and panchayats, commitment to transparent digital citizen delivery (5T / Mo Seba Kendra), and bilingual communication in Odia and English.',
    answerOr:
      'ଜିଲ୍ଲା ବ୍ଲକ୍ ଓ ପଞ୍ଚାୟତ ସ୍ତରରେ ନାଗରିକ ସେବା, ସ୍ୱଚ୍ଛ ଡିଜିଟାଲ୍ ସେବା ପ୍ରଦାନ ଏବଂ ଓଡ଼ିଆ ଓ ଇଂରାଜୀ ଭାଷାରେ ଲୋକଙ୍କ ସହ ସହଜ ଯୋଗାଯୋଗ କରିବାର ଆଗ୍ରହ ଦର୍ଶାନ୍ତୁ।',
    tipEn: 'Brush up on your home district’s major rivers, schemes, and block structure.',
    tipOr: 'ନିଜ ଜିଲ୍ଲାର ନଦୀ, ବ୍ଲକ୍ ଓ ମୁଖ୍ୟ ସରକାରୀ ଯୋଜନା ବିଷୟରେ ଜାଣି ରଖନ୍ତୁ।',
  },
  {
    id: 'qa-fresher-exp',
    trackEn: 'Youth Freshers · Private & IT',
    trackOr: 'ନୂତନ ଯୁବକ · ଘରୋଇ ଓ IT',
    questionEn: 'You are a fresher without formal job experience. Why should we hire you?',
    questionOr: 'ଆପଣଙ୍କର ପୂର୍ବ ଚାକିରି ଅଭିଜ୍ଞତା ନାହିଁ। ଆମେ ଆପଣଙ୍କୁ କାହିଁକି ନିଯୁକ୍ତି ଦେବୁ?',
    answerEn:
      'Point to hands-on projects, vocational certifications (PMKVY / OSDA / ITI), internships, or community volunteer work that prove you learn fast, show up reliably, and solve practical problems.',
    answerOr:
      'ଆପଣଙ୍କ ପ୍ରାକ୍ଟିକାଲ୍ ପ୍ରକଳ୍ପ, ବୃତ୍ତିଗତ ପ୍ରମାଣପତ୍ର (PMKVY / OSDA / ITI) କିମ୍ବା ଇଣ୍ଟର୍ନସିପ୍ ଉଦାହରଣ ଦେଇ ଶୀଘ୍ର ଶିଖିବାର ଓ ନିଷ୍ଠାର ସହ କାମ କରିବାର କ୍ଷମତା ଦର୍ଶାନ୍ତୁ।',
    tipEn: 'Bring a printed folder with 1–2 project sheets or trade skill certificates.',
    tipOr: 'ସାକ୍ଷାତକାରକୁ ପ୍ରକଳ୍ପ କାଗଜ ଓ ପ୍ରମାଣପତ୍ରର ଏକ ସଫା ଫୋଲ୍ଡର୍ ନେଇଯାଆନ୍ତୁ।',
  },
  {
    id: 'qa-weakness',
    trackEn: 'HR & Banking / CSC',
    trackOr: 'HR ଓ ବ୍ୟାଙ୍କିଂ / CSC',
    questionEn: 'How do you handle difficult customers or tight deadlines?',
    questionOr: 'କଠିନ ଗ୍ରାହକ କିମ୍ବା କମ୍ ସମୟ ଭିତରେ ଅଧିକ କାମ କିପରି ପରିଚାଳନା କରିବେ?',
    answerEn:
      'Stay calm, listen without interrupting, verify facts or documents step by step, prioritize urgent tasks first, and escalate honestly if supervisor approval is required.',
    answerOr:
      'ଶାନ୍ତ ରହି ଶୁଣନ୍ତୁ, କାଗଜପତ୍ର ସୋପାନ କ୍ରମେ ଯାଞ୍ଚ କରନ୍ତୁ, ଜରୁରୀ କାମକୁ ପ୍ରଥମେ ସାରନ୍ତୁ ଏବଂ ଆବଶ୍ୟକ ହେଲେ ଅଧିକାରୀଙ୍କୁ ଜଣାନ୍ତୁ।',
    tipEn: 'Share one short real example from college, family business, or volunteering.',
    tipOr: 'କଲେଜ୍ ବା ସ୍ଥାନୀୟ କାମରୁ ଏକ ଛୋଟ ବାସ୍ତବ ଉଦାହରଣ ଦିଅନ୍ତୁ।',
  },
];

const RESUME_CHECKLIST = [
  {
    en: 'Clear full name, active mobile number, email & Odisha district/block at the top',
    or: 'ଉପରେ ସ୍ପଷ୍ଟ ପୂର୍ଣ୍ଣ ନାମ, ସକ୍ରିୟ ମୋବାଇଲ୍ ନମ୍ବର, ଇମେଲ୍ ଓ ଓଡ଼ିଶା ଜିଲ୍ଲା ଠିକଣା',
  },
  {
    en: 'Reverse-chronological education table (Degree/ITI/12th/10th, Board, Year, %)',
    or: 'ସଦ୍ୟତମ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ସାରଣୀ (ଡିଗ୍ରୀ/ITI/+୨/ଦଶମ, ବୋର୍ଡ, ବର୍ଷ, ପ୍ରତିଶତ)',
  },
  {
    en: 'Concrete job-ready skills (e.g., Tally Prime, MS Excel, Odia Typing, House Wiring)',
    or: 'ବାସ୍ତବ କାର୍ଯ୍ୟ ଦକ୍ଷତା (ଯେପରି Tally Prime, MS Excel, ଓଡ଼ିଆ ଟାଇପିଂ, ଇଲେକ୍ଟ୍ରିକାଲ୍)',
  },
  {
    en: 'Government skill certificates (OSDA, PMKVY, NCVT, OS-CIT, CCC) with year',
    or: 'ସରକାରୀ ଦକ୍ଷତା ପ୍ରମାଣପତ୍ର (OSDA, PMKVY, NCVT, OS-CIT, CCC) ବର୍ଷ ସହ',
  },
  {
    en: 'Keep it clean on 1 page (max 2 pages), zero spelling mistakes, saved as PDF',
    or: '୧ ପୃଷ୍ଠା (ସର୍ବାଧିକ ୨ ପୃଷ୍ଠା) ରେ ସଫା ଭାବେ ଲେଖି PDF ଆକାରରେ ରଖନ୍ତୁ',
  },
];

const YOUTH_OPPORTUNITIES = [
  {
    id: 'yo-naps',
    titleEn: 'National Apprenticeship Promotion Scheme (NAPS)',
    titleOr: 'ଜାତୀୟ ଆପ୍ରେଣ୍ଟିସସିପ୍ ପ୍ରୋତ୍ସାହନ ଯୋଜନା (NAPS)',
    detailEn: 'Paid on-the-job industrial training (₹7,000–₹12,000 monthly stipend) for 10th/ITI/Diploma/Graduates across Odisha PSUs & factories.',
    detailOr: 'ଦଶମ/ITI/ଡିପ୍ଲୋମା/ସ୍ନାତକ ଯୁବକଙ୍କ ପାଇଁ ମାସିକ ₹୭,୦୦୦–₹୧୨,୦୦୦ ବୃତ୍ତି ସହ କାରଖାନା ଓ PSU ପ୍ରଶିକ୍ଷଣ।',
    url: 'https://www.apprenticeshipindia.gov.in/',
  },
  {
    id: 'yo-emp',
    titleEn: 'Odisha District Employment Exchange & Job Fairs (Niyukti Mela)',
    titleOr: 'ଓଡ଼ିଶା ଜିଲ୍ଲା ନିୟୋଜନ କାର୍ଯ୍ୟାଳୟ ଓ ନିଯୁକ୍ତି ମେଳା',
    detailEn: 'Free registration for block-level Niyukti Melas, private campus drives, and SMS vacancy alerts in every Odisha district.',
    detailOr: 'ପ୍ରତ୍ୟେକ ଜିଲ୍ଲାରେ ବ୍ଲକ୍-ସ୍ତରୀୟ ନିଯୁକ୍ତି ମେଳା ଓ ଘରୋଇ କ୍ୟାମ୍ପସ୍ ଚାକିରି ପାଇଁ ମାଗଣା ପଞ୍ଜୀକରଣ।',
    url: 'https://empmissionodisha.gov.in/',
  },
  {
    id: 'yo-ncs',
    titleEn: 'National Career Service (NCS) Free Career Counselling',
    titleOr: 'ଜାତୀୟ କ୍ୟାରିଅର ସେବା (NCS) ମାଗଣା ପରାମର୍ଶ',
    detailEn: 'Verified central & private vacancies, free online soft-skills courses, and video interview prep for Indian youth.',
    detailOr: 'ଯାଞ୍ଚିତ କେନ୍ଦ୍ର ଓ ଘରୋଇ ଚାକିରି, ମାଗଣା ଅନଲାଇନ୍ ସଫ୍ଟ-ସ୍କିଲ୍ କୋର୍ସ ଓ ସାକ୍ଷାତକାର ପ୍ରସ୍ତୁତି।',
    url: 'https://www.ncs.gov.in/',
  },
];

export function CareerGuidancePanel({
  lang,
  profile,
  onEditProfile,
}: CareerGuidancePanelProps) {
  const isOr = lang === 'or';
  const [openQaId, setOpenQaId] = useState<string>(INTERVIEW_QA_LIST[0].id);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({ 0: true, 1: true });
  const [copied, setCopied] = useState(false);

  const resumeText = [
    `NAME: ${profile.fullName || 'Odisha Youth Candidate'}`,
    `DISTRICT: ${profile.district || 'Odisha'} | AGE: ${profile.age || 23}`,
    `EDUCATION: ${profile.educationLevel.toUpperCase()} (${profile.stream || 'General'}) — ${profile.percentageOrCgpa || 'First Division'}`,
    `EXPERIENCE: ${profile.experienceYears} year(s)`,
    `KEY SKILLS: ${profile.skills.length > 0 ? profile.skills.join(', ') : 'MS Office, Odia & English Communication, Digital Literacy'}`,
    `CERTIFICATIONS: ${profile.certifications.length > 0 ? profile.certifications.join(', ') : 'OS-CIT / Basic Computer Skills'}`,
    `PREFERRED LOCATIONS: ${profile.preferredLocations.join(', ') || 'Odisha'}`,
    `CAREER OBJECTIVE: Dedicated candidate from ${profile.district || 'Odisha'} seeking a growth-oriented opportunity in ${profile.preferredDomains.join(', ') || 'administration & operations'}.`,
  ].join('\n');

  const handleCopyResume = async () => {
    try {
      await navigator.clipboard.writeText(resumeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. RESUME / BIO-DATA BUILDER PREVIEW & CHECKLIST */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-800 shrink-0" />
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
                  {isOr ? 'ରିଜ୍ୟୁମ୍ / ବାୟୋ-ଡାଟା ପ୍ରିଭ୍ୟୁ' : 'Instant Resume / Bio-Data Preview'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ଆପଣଙ୍କ କ୍ୟାରିଅର ପ୍ରୋଫାଇଲ୍‌ରୁ ସ୍ୱୟଂଚାଳିତ ପ୍ରସ୍ତୁତ'
                    : 'Auto-filled from your saved Career Profile'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onEditProfile}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer min-h-[36px] whitespace-nowrap"
              >
                {isOr ? 'ପ୍ରୋଫାଇଲ୍ ଏଡିଟ୍' : 'Edit Profile'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyResume()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer min-h-[36px] whitespace-nowrap"
              >
                {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isOr ? 'କପି ହେଲା!' : 'Copied!') : isOr ? 'ଟେକ୍ସଟ୍ କପି' : 'Copy Text'}</span>
              </button>
            </div>
          </div>

          <pre className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-mono leading-relaxed overflow-x-auto">
            {resumeText}
          </pre>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-extrabold text-slate-950">
              {isOr ? 'ଉତ୍ତମ ରିଜ୍ୟୁମ୍ ଯାଞ୍ଚ ତାଲିକା' : '5-Point Resume Checklist'}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଆବେଦନ ପୂର୍ବରୁ ଏହି ୫ଟି ବିଷୟ ନିଶ୍ଚିତ କରନ୍ତୁ'
                : 'Verify these essentials before submitting any job application'}
            </p>
          </div>

          <div className="space-y-2.5">
            {RESUME_CHECKLIST.map((item, idx) => (
              <label
                key={idx}
                className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[idx])}
                  onChange={() =>
                    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className="mt-1 w-4 h-4 accent-emerald-800 shrink-0 cursor-pointer"
                />
                <span className={checkedItems[idx] ? 'line-through text-slate-400' : 'text-slate-800'}>
                  {isOr ? item.or : item.en}
                </span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 2. INTERVIEW QUESTIONS & MODEL ANSWERS */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-5 h-5 text-emerald-800 shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
                {isOr ? 'ସାକ୍ଷାତକାର ପ୍ରଶ୍ନ ଓ ଆଦର୍ଶ ଉତ୍ତର' : 'Interview Preparation & Model Answers'}
              </h2>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'OSSC/OSSSC ଭାଇଭା, ବ୍ୟାଙ୍କିଂ ଓ ଘରୋଇ ଚାକିରି ପାଇଁ ଅଭ୍ୟାସ କରନ୍ତୁ'
                  : 'Practice high-frequency questions for OSSC/OSSSC Viva, Banking, CSC, and Private roles'}
              </p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
          {INTERVIEW_QA_LIST.map((qa) => {
            const expanded = openQaId === qa.id;
            return (
              <div key={qa.id} className="bg-white">
                <button
                  type="button"
                  onClick={() => setOpenQaId(expanded ? '' : qa.id)}
                  aria-expanded={expanded}
                  className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-emerald-800">
                      {isOr ? qa.trackOr : qa.trackEn}
                    </p>
                    <p className="text-sm font-bold text-slate-950">
                      {isOr ? qa.questionOr : qa.questionEn}
                    </p>
                  </div>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>

                {expanded && (
                  <div className="px-4 pb-4 pt-1 bg-slate-50/70 space-y-3 border-t border-slate-100">
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {isOr ? qa.answerOr : qa.answerEn}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{isOr ? qa.tipOr : qa.tipEn}</span>
                      </p>
                      <ReadAloudButton
                        lang={lang}
                        text={`${isOr ? qa.questionOr : qa.questionEn}. ${
                          isOr ? qa.answerOr : qa.answerEn
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. YOUTH JOB & APPRENTICESHIP OPPORTUNITIES SPOTLIGHT */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-0.5">
          <GraduationCap className="w-5 h-5 text-emerald-800" />
          <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
            {isOr ? 'ଯୁବକ-ଯୁବତୀଙ୍କ ପାଇଁ ଅତିରିକ୍ତ ନିଯୁକ୍ତି ପୋର୍ଟାଲ୍' : 'Youth Apprenticeships & Employment Portals'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {YOUTH_OPPORTUNITIES.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-950 leading-snug">
                  {isOr ? item.titleOr : item.titleEn}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isOr ? item.detailOr : item.detailEn}
                </p>
              </div>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:underline whitespace-nowrap"
              >
                <span>{isOr ? 'ପୋର୍ଟାଲ୍ ଦେଖନ୍ତୁ' : 'Visit Official Portal'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
