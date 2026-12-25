import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  HelpCircle,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  lookupParentToken,
  submitParentReason,
  type AbsenteeFollowUpRecord,
  type AiRoutingOutput,
  type ParentReasonInputCategory,
  type ParentTokenStudentView,
} from '../../utils/absenteeEcosystemClient';

interface ParentReasonPortalProps {
  token: string;
  lang: Language;
  onChangeLang?: (lang: Language) => void;
  /** When true, renders as a compact in-app modal preview rather than full standalone page */
  embedded?: boolean;
  onClose?: () => void;
  onSubmitted?: (record: AbsenteeFollowUpRecord, output: AiRoutingOutput) => void;
}

const REASON_OPTIONS: Array<{
  id: ParentReasonInputCategory;
  labelEn: string;
  labelOr: string;
  descEn: string;
  descOr: string;
  icon: typeof HeartPulse;
  accent: string;
}> = [
  {
    id: 'Health',
    labelEn: 'Health',
    labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ଜନିତ',
    descEn: 'Fever, illness, or medical checkup',
    descOr: 'ଜ୍ୱର, ଅସୁସ୍ଥତା କିମ୍ବା ଡାକ୍ତରୀ ପରୀକ୍ଷା',
    icon: HeartPulse,
    accent: 'border-rose-300 bg-rose-50/70 text-rose-900',
  },
  {
    id: 'Agriculture',
    labelEn: 'Agriculture',
    labelOr: 'କୃଷି କାର୍ଯ୍ୟ',
    descEn: 'Helping family with sowing, harvest, or farm work',
    descOr: 'ଚାଷ, ଅମଳ କିମ୍ବା କୃଷି କାମରେ ପରିବାରକୁ ସାହାଯ୍ୟ',
    icon: Sprout,
    accent: 'border-emerald-300 bg-emerald-50/70 text-emerald-900',
  },
  {
    id: 'Festival/Holiday',
    labelEn: 'Festival / Holiday',
    labelOr: 'ପର୍ବପର୍ବାଣି / ଛୁଟି',
    descEn: 'Local festival, village ceremony, or family function',
    descOr: 'ସ୍ଥାନୀୟ ପର୍ବ, ଗ୍ରାମୀଣ ଉତ୍ସବ କିମ୍ବା ପାରିବାରିକ କାର୍ଯ୍ୟ',
    icon: CalendarDays,
    accent: 'border-amber-300 bg-amber-50/70 text-amber-900',
  },
  {
    id: 'Other',
    labelEn: 'Other',
    labelOr: 'ଅନ୍ୟାନ୍ୟ କାରଣ',
    descEn: 'Any other reason (please type a brief note)',
    descOr: 'ଅନ୍ୟ କୌଣସି କାରଣ (ଦୟାକରି ସଂକ୍ଷେପରେ ଲେଖନ୍ତୁ)',
    icon: HelpCircle,
    accent: 'border-indigo-300 bg-indigo-50/70 text-indigo-900',
  },
];

export function ParentReasonPortal({
  token,
  lang,
  onChangeLang,
  embedded = false,
  onClose,
  onSubmitted,
}: ParentReasonPortalProps) {
  const isOr = lang === 'or';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [student, setStudent] = useState<ParentTokenStudentView | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ParentReasonInputCategory | null>(null);
  const [otherText, setOtherText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [routingOutput, setRoutingOutput] = useState<AiRoutingOutput | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<AbsenteeFollowUpRecord | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRoutingOutput(null);
    setSubmittedRecord(null);
    setSelectedCategory(null);
    setOtherText('');

    lookupParentToken(token)
      .then((res) => {
        if (!active) return;
        setStudent(res.student);
        if (res.student.submittedCategory) {
          setSelectedCategory(res.student.submittedCategory);
        }
        if (res.student.aiRouting) {
          setRoutingOutput(res.student.aiRouting);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : isOr
              ? 'ଏହି ଲିଙ୍କ୍ ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ।'
              : 'Could not verify this secure parent link.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, isOr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) {
      setSubmitError(
        isOr ? 'ଦୟାକରି ଅନୁପସ୍ଥିତିର କାରଣ ବାଛନ୍ତୁ।' : 'Please select an absence reason.'
      );
      return;
    }
    if (selectedCategory === 'Other' && otherText.trim().length < 3) {
      setSubmitError(
        isOr
          ? 'ଅନ୍ୟାନ୍ୟ କାରଣ ପାଇଁ ଦୟାକରି ସଂକ୍ଷେପରେ ବିବରଣୀ ଲେଖନ୍ତୁ।'
          : 'Please enter a brief explanation for "Other".'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await submitParentReason({
        token,
        category: selectedCategory,
        otherText: selectedCategory === 'Other' ? otherText.trim() : undefined,
        lang,
      });
      const canonical: AiRoutingOutput = {
        student_id: response.student_id,
        category: response.category,
        action_required: response.action_required,
      };
      setRoutingOutput(canonical);
      setSubmittedRecord(response.record);
      onSubmitted?.(response.record, canonical);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'ତଥ୍ୟ ପଠାଇବାରେ ତ୍ରୁଟି ହେଲା।'
            : 'Failed to submit reason. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="w-full max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#0F2C59] to-[#1E3A8A] text-white px-5 py-4 flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase text-emerald-200 mb-1">
            <Lock className="w-3.5 h-3.5" />
            {isOr ? 'ସୁରକ୍ଷିତ ଲଗ୍-ଇନ୍ ବିହୀନ ଅଭିଭାବକ ପୃଷ୍ଠା' : 'Secure No-Login Parent Link'}
          </div>
          <h1 className="text-lg font-extrabold leading-tight">
            {isOr ? 'ଅନୁପସ୍ଥିତି କାରଣ ଜଣାନ୍ତୁ' : 'Share Student Absence Reason'}
          </h1>
          <p className="text-xs text-blue-100 mt-0.5">
            {isOr
              ? 'ସ୍କୁଲ୍ ସହାୟକ · ବିଦ୍ୟାଳୟ-ଅଭିଭାବକ ସ୍ମାର୍ଟ ଯୋଗାଯୋଗ'
              : 'School Sahayak · Privacy-Safe School & Parent Bridge'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onChangeLang && (
            <button
              type="button"
              onClick={() => onChangeLang(isOr ? 'en' : 'or')}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white border border-white/25"
            >
              {isOr ? 'EN' : 'ଓଡ଼ିଆ'}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        {loading && (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
            <p className="text-sm font-medium">
              {isOr ? 'ସୁରକ୍ଷିତ ଲିଙ୍କ୍ ଯାଞ୍ଚ ହେଉଛି...' : 'Verifying secure parent link...'}
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {isOr ? 'ଲିଙ୍କ୍ ଅବୈଧ କିମ୍ବା ସମୟ ସମାପ୍ତ' : 'Link Invalid or Expired'}
            </div>
            <p className="text-xs leading-relaxed">{error}</p>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800"
              >
                {isOr ? 'ସ୍କୁଲ୍ ସହାୟକ‌କୁ ଫେରନ୍ତୁ' : 'Return to School Sahayak'}
              </button>
            )}
          </div>
        )}

        {!loading && !error && student && (
          <>
            {/* Minimal Privacy-Safe Student Banner */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {student.schoolName}
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  {student.studentName}{' '}
                  <span className="text-xs font-semibold text-slate-600">
                    ({student.className} · {isOr ? 'ରୋଲ୍' : 'Roll'} {student.rollNo})
                  </span>
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold">
                {isOr ? 'ତାରିଖ' : 'Date'}: {student.dateIso}
              </span>
            </div>

            {routingOutput ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    {isOr
                      ? 'ଧନ୍ୟବାଦ! ଆପଣଙ୍କ ସୂଚନା ବିଦ୍ୟାଳୟରେ ସଫଳତାର ସହ ପହଞ୍ଚିଗଲା।'
                      : 'Thank you! Your response has been recorded and routed.'}
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    {routingOutput.action_required}
                  </p>
                </div>

                {/* Contextual Next-Step Info Card */}
                {routingOutput.category === 'Health' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-rose-900 font-bold text-xs uppercase">
                      <HeartPulse className="w-4 h-4" />
                      {isOr ? 'SMC ଓ ସ୍ୱାସ୍ଥ୍ୟ କର୍ମୀ ସହାୟତା' : 'SMC & Local Health Worker Outreach'}
                    </div>
                    <p className="text-xs text-rose-800">
                      {submittedRecord?.healthOutreach?.alertMessage ||
                        (isOr
                          ? 'ବିଦ୍ୟାଳୟ ପରିଚାଳନା କମିଟି (SMC) ଏବଂ ସ୍ଥାନୀୟ ASHA ସ୍ୱାସ୍ଥ୍ୟ କର୍ମୀଙ୍କୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସୂଚନା ପଠାଯାଇଛି।'
                          : 'An automated outreach alert has been triggered for the School Management Committee (SMC) and local health worker.')}
                    </p>
                  </div>
                )}

                {(routingOutput.category === 'Agriculture' ||
                  routingOutput.category === 'Festival') && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-blue-900 font-bold text-xs uppercase">
                      <BookOpen className="w-4 h-4" />
                      {submittedRecord?.bridgeModule?.title ||
                        (isOr ? 'ବ୍ରିଜ୍ ଲର୍ଣ୍ଣିଂ ମଡ୍ୟୁଲ୍ ପ୍ରସ୍ତୁତ' : 'Bridge Learning Module Ready')}
                    </div>
                    <p className="text-xs text-blue-800">
                      {submittedRecord?.bridgeModule?.summary ||
                        (isOr
                          ? 'ପାଠପଢ଼ାର କ୍ଷତି ରୋକିବା ପାଇଁ ଶିକ୍ଷକ ଆପଣଙ୍କୁ WhatsApp ରେ ସଂକ୍ଷିପ୍ତ ଅଭ୍ୟାସ ପାଠ ପଠାଇବେ।'
                          : 'A short home Bridge Learning Module has been recommended for the teacher to send via WhatsApp to prevent learning loss.')}
                    </p>
                    {submittedRecord?.bridgeModule?.homeTasks &&
                      submittedRecord.bridgeModule.homeTasks.length > 0 && (
                        <ul className="list-disc pl-4 space-y-1 text-xs text-blue-900">
                          {submittedRecord.bridgeModule.homeTasks.map((task, idx) => (
                            <li key={idx}>{task}</li>
                          ))}
                        </ul>
                      )}
                  </div>
                )}

                {routingOutput.category === 'Other' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs uppercase">
                      <ClipboardCheck className="w-4 h-4" />
                      {isOr ? 'ଶିକ୍ଷକ ଯାଞ୍ଚ ପାଇଁ ପଠାଯାଇଛି' : 'Flagged for Teacher Verification'}
                    </div>
                    <p className="text-xs text-amber-800">
                      {isOr
                        ? 'ଆପଣଙ୍କ ବାର୍ତ୍ତା ଶ୍ରେଣୀ ଶିକ୍ଷକଙ୍କ ଡ୍ୟାସବୋର୍ଡରେ ମାନବୀୟ ଯାଞ୍ଚ ପାଇଁ ଚିହ୍ନିତ ହୋଇଛି।'
                        : "Your note has been flagged on the class teacher's dashboard for human verification."}
                    </p>
                  </div>
                )}

                {/* Structured AI Routing Output JSON */}
                <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-3.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      {isOr ? 'AI ରାଉଟିଂ JSON ଆଉଟପୁଟ୍' : 'AI Action Router JSON Output'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ID: {routingOutput.student_id}
                    </span>
                  </div>
                  <pre className="text-[11px] font-mono whitespace-pre-wrap break-words text-emerald-200">
                    {JSON.stringify(routingOutput, null, 2)}
                  </pre>
                </div>

                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-2.5 rounded-xl bg-[#0F2C59] hover:bg-[#1E3A8A] text-white text-sm font-bold transition"
                  >
                    {embedded
                      ? isOr
                        ? 'ବନ୍ଦ କରନ୍ତୁ ଓ ଡ୍ୟାସବୋର୍ଡ ଦେଖନ୍ତୁ'
                        : 'Done · View Updated School Dashboard'
                      : isOr
                        ? 'ସ୍କୁଲ୍ ସହାୟକ ଖୋଲନ୍ତୁ'
                        : 'Open School Sahayak'}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-sm text-slate-700 leading-relaxed">
                  {isOr
                    ? 'ଆଜି ସକାଳ ୧୦:୩୦ ସୁଦ୍ଧା ଆପଣଙ୍କ ପିଲା ସ୍ମାର୍ଟ ଗେଟ୍ ରେ ଉପସ୍ଥାନ ସ୍କାନ୍ କରିନାହାନ୍ତି। ଦୟାକରି ଗୋଟିଏ କାରଣ ବାଛନ୍ତୁ (କୌଣସି ଲଗ୍-ଇନ୍ ଆବଶ୍ୟକ ନାହିଁ):'
                    : 'Your child did not scan in at the school Smart Gate by 10:30 AM today. Please tap one reason below (no login required):'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {REASON_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = selectedCategory === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(opt.id);
                          setSubmitError(null);
                        }}
                        className={`text-left p-3.5 rounded-xl border-2 transition flex items-start gap-3 ${
                          active
                            ? `${opt.accent} ring-2 ring-offset-1 ring-blue-600`
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <div className="p-2 rounded-lg bg-white/80 border border-slate-200/80 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-snug">
                            {isOr ? opt.labelOr : opt.labelEn}
                          </div>
                          <div className="text-[11px] opacity-80 leading-snug mt-0.5">
                            {isOr ? opt.descOr : opt.descEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedCategory === 'Other' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      {isOr
                        ? 'ସଂକ୍ଷିପ୍ତ ବିବରଣୀ ଲେଖନ୍ତୁ (ଆବଶ୍ୟକ):'
                        : 'Brief Explanation (Required for Other):'}
                    </label>
                    <textarea
                      value={otherText}
                      onChange={(e) => setOtherText(e.target.value)}
                      rows={3}
                      maxLength={380}
                      placeholder={
                        isOr
                          ? 'ଉଦାହରଣ: ପାରିବାରିକ ଜରୁରୀ କାମ କିମ୍ବା ଭାରି ବର୍ଷା ଯୋଗୁଁ ରାସ୍ତା ବନ୍ଦ...'
                          : 'e.g., Heavy rain blocked village road, or urgent family travel...'
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !selectedCategory}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isOr ? 'AI ଯାଞ୍ଚ ଓ ପ୍ରେରଣ ହେଉଛି...' : 'Processing & Routing via AI...'}
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      {isOr ? 'ଅନୁପସ୍ଥିତି କାରଣ ପଠାନ୍ତୁ' : 'Submit Absence Reason'}
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {isOr
                      ? 'କୌଣସି ପାସୱାର୍ଡ କିମ୍ବା ବ୍ୟକ୍ତିଗତ ଡାଟା ଆବଶ୍ୟକ ନାହିଁ।'
                      : 'Zero login required · Only your child’s class teacher & school team receive this update.'}
                  </span>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 via-blue-50/40 to-slate-100 px-4 py-8 flex items-center justify-center">
      {content}
    </div>
  );
}
