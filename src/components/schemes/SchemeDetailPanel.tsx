import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  ExternalLink,
  Flag,
  PhoneCall,
  Volume2,
  Square,
  CheckSquare,
  Square as EmptySquare,
  ArrowLeft,
  ShieldCheck,
  FileCheck2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  SCHEME_CATEGORY_META,
  type GovernmentScheme,
  type SchemeMatchResult,
} from '../../data/governmentSchemes';

interface SchemeDetailPanelProps {
  lang: Language;
  scheme: GovernmentScheme;
  matchResult: SchemeMatchResult | null;
  profileActive: boolean;
  readyDocuments: Record<string, boolean>;
  isFlaggedInAnyInquiry: boolean;
  isSpeaking: boolean;
  onToggleDocument: (schemeId: string, docId: string) => void;
  onMarkAllDocuments: (schemeId: string, docIds: string[], ready: boolean) => void;
  onFlagForScheme: (schemeId: string) => void;
  onToggleReadAloud: (scheme: GovernmentScheme) => void;
  onBackMobile?: () => void;
}

export function SchemeDetailPanel({
  lang,
  scheme,
  matchResult,
  profileActive,
  readyDocuments,
  isFlaggedInAnyInquiry,
  isSpeaking,
  onToggleDocument,
  onMarkAllDocuments,
  onFlagForScheme,
  onToggleReadAloud,
  onBackMobile,
}: SchemeDetailPanelProps) {
  const isOr = lang === 'or';
  const categoryMeta = SCHEME_CATEGORY_META[scheme.category];

  const govLevelLabel =
    scheme.governmentLevel === 'central'
      ? isOr
        ? 'କେନ୍ଦ୍ର ସରକାର'
        : 'Central Government'
      : scheme.governmentLevel === 'state'
        ? isOr
          ? 'ଓଡ଼ିଶା ସରକାର'
          : 'Govt. of Odisha'
        : isOr
          ? 'କେନ୍ଦ୍ର ଓ ଓଡ଼ିଶା ଯୁଗ୍ମ'
          : 'Central + Odisha Joint';

  const docKeys = scheme.requiredDocuments.map((d) => `${scheme.id}:${d.id}`);
  const readyCount = docKeys.filter((k) => Boolean(readyDocuments[k])).length;
  const totalDocs = scheme.requiredDocuments.length;
  const mandatoryDocs = scheme.requiredDocuments.filter((d) => d.mandatory);
  const readyMandatoryCount = mandatoryDocs.filter((d) =>
    Boolean(readyDocuments[`${scheme.id}:${d.id}`])
  ).length;
  const docProgressPct = totalDocs > 0 ? Math.round((readyCount / totalDocs) * 100) : 0;

  const steps = isOr ? scheme.applicationStepsOr : scheme.applicationStepsEn;

  return (
    <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Mobile Back Bar */}
      {onBackMobile && (
        <div className="lg:hidden px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackMobile}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:text-emerald-800 min-h-[44px] px-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଯୋଜନା ତାଲିକାକୁ ଫେରନ୍ତୁ' : 'Back to Directory'}</span>
          </button>
          <span className="text-xs font-mono-tabular font-semibold text-slate-500">
            {scheme.code}
          </span>
        </div>
      )}

      {/* Scheme Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{govLevelLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{isOr ? categoryMeta.labelOr : categoryMeta.labelEn}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{scheme.code}</span>
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug text-balance">
              {isOr ? scheme.nameOr : scheme.nameEn}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600">
              {isOr ? scheme.ministryOr : scheme.ministryEn}
            </p>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ସହାୟତା ରାଶି / ସୁବିଧା' : 'Key Benefit'}
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-emerald-800 font-mono-tabular">
              {scheme.benefitAmountLabel}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {isOr ? scheme.summaryOr : scheme.summaryEn}
        </p>

        {/* Primary Action Strip: Direct Official Portal + Flag Profile + Read Aloud */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href={scheme.officialPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="app-tactile inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap shrink-0 transition-colors"
          >
            <span>{isOr ? scheme.portalLabelOr : scheme.portalLabelEn}</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>

          <button
            type="button"
            onClick={() => onFlagForScheme(scheme.id)}
            className={`app-tactile inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
              isFlaggedInAnyInquiry
                ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                : 'bg-white text-slate-900 border-slate-300 hover:border-emerald-700 hover:text-emerald-900'
            }`}
          >
            <Flag className="w-4 h-4 shrink-0" />
            <span>
              {isFlaggedInAnyInquiry
                ? isOr
                  ? 'ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍ ହୋଇଛି · ଅପଡେଟ୍ କରନ୍ତୁ'
                  : 'Profile Flagged · Manage Inquiry'
                : isOr
                  ? 'ଯୋଗ୍ୟତା ଯାଞ୍ଚ ପାଇଁ ଫ୍ଲାଗ୍ କରନ୍ତୁ'
                  : 'Flag Profile for Eligibility Match'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleReadAloud(scheme)}
            className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSpeaking ? (
              <>
                <Square className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop'}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ଶୁଣନ୍ତୁ' : 'Read Aloud'}</span>
              </>
            )}
          </button>

          {scheme.statusCheckUrl && (
            <a
              href={scheme.statusCheckUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-800 hover:underline px-2 py-2 min-h-[44px] whitespace-nowrap shrink-0"
            >
              <span>{isOr ? 'ଆବେଦନ ସ୍ଥିତି ଦେଖନ୍ତୁ' : 'Check Beneficiary Status'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}
        </div>
      </div>

      {/* Live Profile Eligibility Match Summary (when citizen profile is filled) */}
      {profileActive && matchResult && (
        <div
          className={`px-5 sm:px-6 py-4 border-b border-slate-200 space-y-2.5 ${
            matchResult.verdict === 'LIKELY_ELIGIBLE'
              ? 'bg-emerald-50/70'
              : matchResult.verdict === 'NEEDS_VERIFICATION'
                ? 'bg-amber-50/70'
                : 'bg-slate-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {matchResult.verdict === 'LIKELY_ELIGIBLE' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : matchResult.verdict === 'NEEDS_VERIFICATION' ? (
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-slate-500 shrink-0" />
              )}
              <span className="text-sm font-extrabold text-slate-950">
                {matchResult.verdict === 'LIKELY_ELIGIBLE'
                  ? isOr
                    ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ଅନୁସାରେ ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ'
                    : 'Likely Eligible Based on Your Profile'
                  : matchResult.verdict === 'NEEDS_VERIFICATION'
                    ? isOr
                      ? 'ଆଂଶିକ ମେଳ — ହେଲ୍ପଡେସ୍କ ଯାଞ୍ଚ ଆବଶ୍ୟକ'
                      : 'Partial Match — Verify Criteria with Helpdesk'
                    : isOr
                      ? 'ବର୍ତ୍ତମାନ ପ୍ରୋଫାଇଲ୍ ସହ ମେଳ ଖାଉନାହିଁ'
                      : 'Does Not Match Current Profile'}
              </span>
            </div>
            <span className="text-xs font-mono-tabular font-bold text-slate-700">
              {matchResult.matchedCount}/{matchResult.totalChecks}{' '}
              {isOr ? 'ମାନଦଣ୍ଡ ମେଳ' : 'criteria matched'} · {matchResult.matchPercent}%
            </span>
          </div>

          <ul className="space-y-1.5 text-xs text-slate-700">
            {matchResult.checks.map((check, idx) => (
              <li key={idx} className="flex items-start gap-2">
                {check.status === 'matched' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : check.status === 'verify' ? (
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>
                  <strong className="text-slate-900">
                    {isOr ? check.labelOr : check.labelEn}:
                  </strong>{' '}
                  {isOr ? check.reasonOr : check.reasonEn}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Detail Body */}
      <div className="p-5 sm:p-6 space-y-8">
        {/* Section 1: Eligibility Criteria */}
        <section aria-labelledby="scheme-eligibility-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="scheme-eligibility-heading"
              className="text-base font-extrabold text-slate-950 flex items-center gap-2"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ଯୋଗ୍ୟତା ମାନଦଣ୍ଡ (Eligibility Criteria)' : 'Eligibility Criteria'}</span>
            </h3>
            <span className="text-xs font-mono-tabular font-semibold text-slate-500">
              {scheme.eligibilityCriteria.length} {isOr ? 'ନିୟମ' : 'rules'}
            </span>
          </div>

          <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
            {scheme.eligibilityCriteria.map((criterion, index) => (
              <div key={criterion.id} className="py-3.5 flex items-start gap-3">
                <span className="text-xs font-mono-tabular font-bold text-slate-400 pt-0.5 shrink-0 w-6">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-slate-950">
                    {isOr ? criterion.labelOr : criterion.labelEn}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {isOr ? criterion.detailOr : criterion.detailEn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Interactive Required Document Checklist */}
        <section aria-labelledby="scheme-documents-heading" className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                id="scheme-documents-heading"
                className="text-base font-extrabold text-slate-950 flex items-center gap-2"
              >
                <FileCheck2 className="w-5 h-5 text-emerald-800 shrink-0" />
                <span>
                  {isOr ? 'ଆବଶ୍ୟକୀୟ କାଗଜପତ୍ର ତାଲିକା' : 'Required Document Checklist'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ଆପଣଙ୍କ ପାଖରେ ଥିବା କାଗଜପତ୍ରରେ ଟିକ୍ କରନ୍ତୁ — ଏହା ଅଟୋ-ସେଭ୍ ହେବ।'
                  : 'Tick off documents you already have ready — progress saves automatically.'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-mono-tabular font-bold text-emerald-800">
                {readyCount}/{totalDocs} {isOr ? 'ପ୍ରସ୍ତୁତ' : 'ready'} · {readyMandatoryCount}/
                {mandatoryDocs.length} {isOr ? 'ବାଧ୍ୟତାମୂଳକ' : 'mandatory'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onMarkAllDocuments(
                    scheme.id,
                    scheme.requiredDocuments.map((d) => d.id),
                    readyCount < totalDocs
                  )
                }
                className="text-xs font-bold text-slate-700 hover:text-emerald-800 underline cursor-pointer whitespace-nowrap"
              >
                {readyCount < totalDocs
                  ? isOr
                    ? 'ସବୁ ଟିକ୍ କରନ୍ତୁ'
                    : 'Mark all ready'
                  : isOr
                    ? 'ସଫା କରନ୍ତୁ'
                    : 'Clear'}
              </button>
            </div>
          </div>

          {/* Readiness Progress Bar */}
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-700 transition-all duration-200"
              style={{ width: `${docProgressPct}%` }}
            />
          </div>

          <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
            {scheme.requiredDocuments.map((docItem) => {
              const key = `${scheme.id}:${docItem.id}`;
              const checked = Boolean(readyDocuments[key]);
              return (
                <button
                  key={docItem.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleDocument(scheme.id, docItem.id)}
                  className="w-full text-left py-3.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 flex items-start gap-3 cursor-pointer min-h-[52px] transition-colors"
                >
                  <span className="mt-0.5 shrink-0">
                    {checked ? (
                      <CheckSquare className="w-5 h-5 text-emerald-700" strokeWidth={2.4} />
                    ) : (
                      <EmptySquare className="w-5 h-5 text-slate-400" strokeWidth={2.1} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          checked ? 'text-emerald-900 line-through decoration-emerald-700/50' : 'text-slate-950'
                        }`}
                      >
                        {isOr ? docItem.nameOr : docItem.nameEn}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        {docItem.mandatory
                          ? isOr
                            ? 'ବାଧ୍ୟତାମୂଳକ'
                            : 'Mandatory'
                          : isOr
                            ? 'ଐଚ୍ଛିକ / ପ୍ରଯୁଜ୍ୟ ହେଲେ'
                            : 'If applicable'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">
                      {isOr ? docItem.noteOr : docItem.noteEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: How to Apply + Helpline */}
        <section aria-labelledby="scheme-steps-heading" className="space-y-3">
          <h3 id="scheme-steps-heading" className="text-base font-extrabold text-slate-950">
            {isOr ? 'ଆବେଦନ ପ୍ରକ୍ରିୟା (How to Apply)' : 'Step-by-Step Application Guide'}
          </h3>

          <ol className="space-y-2.5">
            {steps.map((step, index) => (
              <li key={index} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                <span className="font-mono-tabular text-xs font-extrabold text-emerald-800 pt-0.5 shrink-0 w-6">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="pt-4 mt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-600">
              <span className="font-semibold text-slate-900">
                {isOr ? 'ସରକାରୀ ହେଲ୍ପଲାଇନ୍:' : 'Official Toll-Free Helpline:'}
              </span>{' '}
              <a
                href={`tel:${scheme.helplineNumber.replace(/[^0-9+]/g, '')}`}
                className="inline-flex items-center gap-1 font-mono-tabular font-extrabold text-emerald-800 hover:underline"
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                <span>{scheme.helplineNumber}</span>
              </a>
            </div>

            <a
              href={scheme.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-800 hover:underline whitespace-nowrap"
            >
              <span>{scheme.officialPortalUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </section>
      </div>
    </article>
  );
}
