import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Hash,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrRosterMatchStatus, OmrSetCode } from '../../types';
import type { StrictMarkedChoice } from '../../utils/omrGradingEngine';
import { OMR_SET_CODES } from '../../utils/omrExamStore';
import {
  STRICT_CERTAINTY_THRESHOLD,
  type OmrOpticalPipelineResult,
  type PreprocessedVisionGridResult,
} from '../../utils/omrVisionEngine';
import { formatClassSectionLabel, lookupStudentInRosters } from '../../utils/omrRosterStore';

export interface PendingMandatoryReviewData {
  sourceImage: string;
  fileName: string;
  optical: OmrOpticalPipelineResult;
  engineUsed: 'OPTICAL_FIDUCIAL' | 'DESKEWED_AI' | 'AI_FALLBACK';
  preprocessedForAi: PreprocessedVisionGridResult | null;
  overallCertaintyPercent: number;
  flaggedQuestions: number[];
  questionNumbers: number[];
  detectedChoices: Record<number, StrictMarkedChoice>;
  originalChoices: Record<number, StrictMarkedChoice>;
  questionConfidence: Record<number, number>;
  fillScoresByQuestion: Record<number, Record<'A' | 'B' | 'C' | 'D', number>>;
  initialStudentName: string;
  initialRollNumber: string;
  detectedRollNumber: string | null;
  detectedSetCode?: OmrSetCode | null;
  initialSetCode: OmrSetCode;
  detectedClassSection: string | null;
  resolvedClassId?: string;
  resolvedClassLabel?: string;
  rosterMatchStatus: OmrRosterMatchStatus;
  scanDurationMs: number;
  detectedCount?: number;
  missingQuestionNumbers?: number[];
  incompleteScanWarning?: string | null;
}

export interface ApprovedMandatoryReviewPayload {
  verifiedChoices: Record<number, StrictMarkedChoice>;
  studentName: string;
  rollNumber: string;
  questionSetCode: OmrSetCode;
  classSectionId?: string;
  classSectionLabel?: string;
  rosterMatchStatus: OmrRosterMatchStatus;
}

interface OmrMandatoryReviewScreenProps {
  lang: Language;
  pending: PendingMandatoryReviewData;
  rosters: OmrClassSection[];
  activeClassId: string;
  onApproveAndScore: (payload: ApprovedMandatoryReviewPayload) => void;
  onDiscard: () => void;
}

const CHOICE_BUTTONS: Array<{ value: StrictMarkedChoice; label: string }> = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
  { value: 'D', label: 'D' },
  { value: 'BLANK', label: 'Blank' },
  { value: 'MULTIPLE', label: 'Multi' },
];

type ImagePreviewTab = 'grid' | 'adaptive' | 'fiducials' | 'original';

export function OmrMandatoryReviewScreen({
  lang,
  pending,
  rosters,
  activeClassId,
  onApproveAndScore,
  onDiscard,
}: OmrMandatoryReviewScreenProps) {
  const isOr = lang === 'or';

  const [choices, setChoices] = useState<Record<number, StrictMarkedChoice>>(() => ({
    ...pending.detectedChoices,
  }));
  const [verifiedSet, setVerifiedSet] = useState<Set<number>>(() => new Set<number>());
  const [filterMode, setFilterMode] = useState<'flagged' | 'all'>(() =>
    pending.flaggedQuestions.length > 0 ? 'flagged' : 'all'
  );
  const [imageTab, setImageTab] = useState<ImagePreviewTab>(() => {
    if (pending.optical.mappedGridOverlayDataUrl) return 'grid';
    if (pending.preprocessedForAi?.dataUrl || pending.optical.visionPreprocessedGrid?.dataUrl) {
      return 'adaptive';
    }
    if (pending.optical.sourceOverlayDataUrl) return 'fiducials';
    return 'original';
  });
  const [zoomed, setZoomed] = useState(false);

  const [studentName, setStudentName] = useState(pending.initialStudentName);
  const [rollNumber, setRollNumber] = useState(pending.initialRollNumber);
  const [questionSetCode, setQuestionSetCode] = useState<OmrSetCode>(pending.initialSetCode);
  const [classSectionId, setClassSectionId] = useState<string | undefined>(pending.resolvedClassId);
  const [classSectionLabel, setClassSectionLabel] = useState<string | undefined>(
    pending.resolvedClassLabel
  );
  const [rosterMatchStatus, setRosterMatchStatus] = useState<OmrRosterMatchStatus>(
    pending.rosterMatchStatus
  );

  const flaggedSet = useMemo(() => new Set(pending.flaggedQuestions), [pending.flaggedQuestions]);

  // Ensure even if no single question was individually flagged (e.g. 3/4 fiducials lowered overall certainty),
  // the teacher explicitly confirms inspection before final score calculation.
  const requiredReviewQuestions = useMemo(
    () => (pending.flaggedQuestions.length > 0 ? pending.flaggedQuestions : pending.questionNumbers),
    [pending.flaggedQuestions, pending.questionNumbers]
  );

  const verifiedRequiredCount = useMemo(
    () => requiredReviewQuestions.filter((q) => verifiedSet.has(q)).length,
    [requiredReviewQuestions, verifiedSet]
  );

  const allFlaggedVerified = verifiedRequiredCount >= requiredReviewQuestions.length;

  const visibleQuestions = useMemo(() => {
    if (filterMode === 'flagged' && pending.flaggedQuestions.length > 0) {
      return pending.flaggedQuestions;
    }
    return pending.questionNumbers;
  }, [filterMode, pending.flaggedQuestions, pending.questionNumbers]);

  const activeImageSrc = useMemo(() => {
    const adaptiveUrl =
      pending.preprocessedForAi?.dataUrl ?? pending.optical.visionPreprocessedGrid?.dataUrl ?? null;
    switch (imageTab) {
      case 'grid':
        return (
          pending.optical.mappedGridOverlayDataUrl ||
          pending.optical.deskewedSheetDataUrl ||
          pending.sourceImage
        );
      case 'adaptive':
        return adaptiveUrl || pending.optical.deskewedSheetDataUrl || pending.sourceImage;
      case 'fiducials':
        return pending.optical.sourceOverlayDataUrl || pending.sourceImage;
      default:
        return pending.sourceImage;
    }
  }, [imageTab, pending]);

  const handleSelectChoice = (qNum: number, nextChoice: StrictMarkedChoice) => {
    setChoices((prev) => ({ ...prev, [qNum]: nextChoice }));
    setVerifiedSet((prev) => {
      const next = new Set(prev);
      next.add(qNum);
      return next;
    });
  };

  const handleToggleVerified = (qNum: number) => {
    setVerifiedSet((prev) => {
      const next = new Set(prev);
      if (next.has(qNum)) {
        next.delete(qNum);
      } else {
        next.add(qNum);
      }
      return next;
    });
  };

  const handleVerifyAllRemaining = () => {
    setVerifiedSet(new Set(pending.questionNumbers));
  };

  const handleRollChange = (nextRoll: string) => {
    setRollNumber(nextRoll);
    const lookup = lookupStudentInRosters({
      rosters,
      rollNumber: nextRoll,
      preferredClassSectionId: classSectionId || activeClassId || null,
    });
    if (lookup.matched && lookup.student && lookup.classSection) {
      setStudentName(lookup.student.name);
      setClassSectionId(lookup.classSection.id);
      setClassSectionLabel(formatClassSectionLabel(lookup.classSection));
      setRosterMatchStatus('MATCHED');
    } else {
      setRosterMatchStatus(nextRoll.trim() ? 'UNMAPPED' : 'MANUAL');
    }
  };

  const stages = pending.optical.preprocessingStages;

  return (
    <section
      aria-label="Mandatory OMR Bubble Review Screen"
      className="rounded-2xl border-2 border-amber-400 bg-white shadow-sm overflow-hidden"
    >
      {/* MANDATORY REVIEW ALERT HEADER */}
      <header className="bg-amber-50 border-b border-amber-200 px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {isOr
                    ? 'ବାଧ୍ୟତାମୂଳକ ଶିକ୍ଷକ ଯାଞ୍ଚ ଆବଶ୍ୟକ (ନିଶ୍ଚିତତା 98% ରୁ କମ୍)'
                    : 'Mandatory Review Required — Certainty Below 98%'}
                </h3>
                <span className="font-mono-tabular text-sm font-bold text-amber-900">
                  {pending.overallCertaintyPercent.toFixed(1)}% / {STRICT_CERTAINTY_THRESHOLD}.0%
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 mt-0.5">
                {isOr
                  ? 'ଫାଇନାଲ୍ ନମ୍ବର ଗଣନା ଅଟକାଯାଇଛି। ତଳେ ଚିହ୍ନିତ ବବଲ୍ ଗୁଡ଼ିକୁ ଯାଞ୍ଚ କରି ନିଶ୍ଚିତ କରନ୍ତୁ।'
                  : 'Final score calculation is paused. Manually inspect the processed sheet and verify flagged bubble fills below before calculating the final score.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDiscard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isOr ? 'ବାତିଲ୍ ଓ ପୁନଃ ସ୍କାନ୍' : 'Discard & Rescan'}</span>
          </button>
        </div>

        {/* Enforced Pre-Processing Audit Strip (Unboxed Tabular Readout) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-amber-200/80 text-xs font-mono-tabular text-slate-800">
          <span className="inline-flex items-center gap-1 font-semibold">
            {stages.autoCroppedToFiducials ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
            )}
            <span>
              {isOr ? 'ଅଟୋ-କ୍ରପ୍:' : 'Auto-Crop:'} {pending.optical.registration.detectedMarksCount}/4{' '}
              {isOr ? 'କୋଣା' : 'Fiducials'}
            </span>
          </span>
          <span className="text-amber-400">·</span>
          <span>
            {isOr ? 'ଡେସ୍କ୍ୟୁ:' : 'Perspective:'}{' '}
            <strong>
              {stages.perspectiveCorrected
                ? `${pending.optical.registration.skewAngleDeg.toFixed(1)}° corrected`
                : 'Fallback'}
            </strong>
          </span>
          <span className="text-amber-400">·</span>
          <span>
            {isOr ? 'ଆଡାପ୍ଟିଭ୍ ଥ୍ରେସହୋଲ୍ଡ:' : 'Adaptive Threshold:'}{' '}
            <strong>Otsu {stages.otsuThreshold}</strong>
          </span>
          <span className="text-amber-400">·</span>
          <span className="font-bold text-amber-950">
            {pending.flaggedQuestions.length > 0
              ? isOr
                ? `${pending.flaggedQuestions.length}ଟି ପ୍ରଶ୍ନ ଯାଞ୍ଚ ଆବଶ୍ୟକ`
                : `${pending.flaggedQuestions.length} flagged question${pending.flaggedQuestions.length === 1 ? '' : 's'} (<98%)`
              : isOr
              ? 'ସିଟ୍ ଆଲାଇନମେଣ୍ଟ ଯାଞ୍ଚ ଆବଶ୍ୟକ'
              : 'Full sheet confirmation required'}
          </span>
        </div>

        {pending.incompleteScanWarning && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-950">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">
                {isOr
                  ? 'ଅସମ୍ପୂର୍ଣ୍ଣ OMR ସିଟ୍ ଚେତାବନୀ — ଦୟାକରି ପୁଣି ଫଟୋ ନିଅନ୍ତୁ'
                  : 'Incomplete OMR Sheet Warning — Retake Recommended'}
              </p>
              <p>{pending.incompleteScanWarning}</p>
            </div>
          </div>
        )}
      </header>

      {/* TWO-COLUMN VERIFICATION WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* LEFT COLUMN (5 cols): PRE-PROCESSED SHEET VISUAL INSPECTOR + IDENTITY CHECK */}
        <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 bg-slate-50/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
              {(
                [
                  { id: 'grid', label: isOr ? 'ସିଧା ଗ୍ରିଡ୍' : 'Deskewed Grid' },
                  { id: 'adaptive', label: isOr ? 'ମୋନୋକ୍ରୋମ୍' : 'Adaptive B&W' },
                  { id: 'fiducials', label: isOr ? 'କୋଣା କ୍ରପ୍' : 'Fiducials' },
                  { id: 'original', label: isOr ? 'ମୂଳ ଫଟୋ' : 'Original' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setImageTab(tab.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    imageTab === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              <span>{zoomed ? '1.0×' : '1.7×'}</span>
            </button>
          </div>

          <div className={`rounded-xl border border-slate-200 bg-slate-950 ${zoomed ? 'overflow-auto' : 'overflow-hidden'}`}>
            <img
              src={activeImageSrc}
              alt="Pre-processed OMR sheet for mandatory bubble verification"
              className={`block mx-auto transition-all ${
                zoomed ? 'w-[170%] max-w-none' : 'w-full h-auto object-contain'
              }`}
            />
          </div>

          {/* Student Identity Verification Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {isOr ? 'ଛାତ୍ର ପରିଚୟ ଯାଞ୍ଚ କରନ୍ତୁ' : 'Verify Student Identity'}
              </span>
              {rosterMatchStatus === 'MATCHED' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{classSectionLabel || (isOr ? 'ତାଲିକା ମିଳିଛି' : 'Roster Matched')}</span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isOr ? 'ରୋଲ୍ ନଂ' : 'Roll No.'}
                </label>
                <div className="relative">
                  <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => handleRollChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-7 pr-2 py-2 text-xs font-mono-tabular font-bold text-slate-900"
                  />
                </div>
              </div>
              <div className="col-span-7">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isOr ? 'ଛାତ୍ରଙ୍କ ନାମ' : 'Student Name'}
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-7 pr-2 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <span className="text-[11px] font-semibold text-slate-600">
                {isOr ? 'Question Set Code:' : 'Question Set Code:'}
                {pending.detectedSetCode && (
                  <span className="ml-1.5 font-mono-tabular font-bold text-violet-700">
                    (Auto: Set {pending.detectedSetCode})
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1">
                {OMR_SET_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setQuestionSetCode(code)}
                    className={`min-w-[34px] min-h-[30px] rounded-md border text-xs font-mono-tabular font-bold cursor-pointer ${
                      questionSetCode === code
                        ? 'border-violet-700 bg-violet-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): INTERACTIVE BUBBLE FILL INSPECTION & CONFIRMATION */}
        <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {pending.flaggedQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterMode('flagged')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    filterMode === 'flagged'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {isOr ? 'ଯାଞ୍ଚ ଆବଶ୍ୟକ' : 'Needs Review'} ({pending.flaggedQuestions.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {isOr ? 'ସମସ୍ତ ପ୍ରଶ୍ନ' : 'All Questions'} ({pending.questionNumbers.length})
              </button>
            </div>

            {!allFlaggedVerified && (
              <button
                type="button"
                onClick={handleVerifyAllRemaining}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-900 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {isOr ? 'ସମସ୍ତ ଚିହ୍ନଟ ବବଲ୍ ନିଶ୍ଚିତ କରନ୍ତୁ' : 'Confirm All Detected Fills'}
                </span>
              </button>
            )}
          </div>

          {/* Bubble Verification Rows (Full natural height, no nested scrollbox) */}
          <div className="space-y-2.5">
            {visibleQuestions.map((qNum) => {
              const selected = choices[qNum] ?? 'BLANK';
              const original = pending.originalChoices[qNum] ?? 'BLANK';
              const conf = pending.questionConfidence[qNum] ?? pending.overallCertaintyPercent;
              const isFlagged = flaggedSet.has(qNum) || conf < STRICT_CERTAINTY_THRESHOLD;
              const isVerified = verifiedSet.has(qNum);
              const fillScores = pending.fillScoresByQuestion[qNum];

              return (
                <div
                  key={qNum}
                  className={`rounded-xl border p-3 transition-colors space-y-2 ${
                    isVerified
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : isFlagged
                      ? 'border-amber-300 bg-amber-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-tabular text-sm font-bold text-slate-900">
                        Q{qNum}
                      </span>
                      <span
                        className={`font-mono-tabular text-xs font-bold ${
                          isVerified
                            ? 'text-emerald-800'
                            : conf < STRICT_CERTAINTY_THRESHOLD
                            ? 'text-amber-800'
                            : 'text-emerald-800'
                        }`}
                      >
                        {isVerified
                          ? isOr
                            ? '✓ ନିଶ୍ଚିତ'
                            : '✓ Verified'
                          : isFlagged
                          ? isOr
                            ? 'ଯାଞ୍ଚ କରନ୍ତୁ'
                            : 'Verify'
                          : ''}
                      </span>
                      {selected !== original && (
                        <span className="text-[11px] text-slate-600">
                          ({isOr ? 'ସ୍କାନ୍:' : 'scan:'}{' '}
                          <strong className="font-mono-tabular">{original}</strong>)
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleVerified(qNum)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        isVerified
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-emerald-50 hover:border-emerald-400'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>
                        {isVerified
                          ? isOr
                            ? 'ନିଶ୍ଚିତ'
                            : 'Confirmed'
                          : isOr
                          ? 'ନିଶ୍ଚିତ କରନ୍ତୁ'
                          : 'Confirm'}
                      </span>
                    </button>
                  </div>

                  {/* Adaptive-Threshold Optical Fill Density Readout (A / B / C / D) */}
                  {fillScores && (
                    <div className="grid grid-cols-4 gap-2">
                      {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                        const pct = Math.min(100, Math.round((fillScores[opt] ?? 0) * 100));
                        const strong = pct >= 34;
                        return (
                          <div key={opt} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                              <span className={strong ? 'font-bold text-slate-900' : 'text-slate-500'}>
                                {opt}
                              </span>
                              <span className={strong ? 'font-bold text-slate-900' : 'text-slate-500'}>
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full rounded-full ${
                                  strong ? 'bg-slate-900' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Selectable Bubble Choice Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {CHOICE_BUTTONS.map((btn) => {
                      const active = selected === btn.value;
                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() => handleSelectChoice(qNum, btn.value)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-mono-tabular font-bold transition-colors cursor-pointer min-h-[34px] ${
                            active
                              ? btn.value === 'MULTIPLE'
                                ? 'bg-rose-700 text-white border-rose-700'
                                : btn.value === 'BLANK'
                                ? 'bg-slate-700 text-white border-slate-700'
                                : 'bg-emerald-800 text-white border-emerald-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* MANDATORY APPROVAL FOOTER */}
      <footer className="bg-slate-50 border-t border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm font-medium text-slate-700 font-mono-tabular">
          {allFlaggedVerified ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? 'ସମସ୍ତ ଚିହ୍ନିତ ପ୍ରଶ୍ନ ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ — ଫାଇନାଲ୍ ସ୍କୋର୍ ଗଣନା ପାଇଁ ପ୍ରସ୍ତୁତ'
                  : 'All flagged bubble fills verified — ready for final score calculation'}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? `${verifiedRequiredCount}/${requiredReviewQuestions.length}ଟି ପ୍ରଶ୍ନ ଯାଞ୍ଚ ହୋଇଛି — ସ୍କୋର୍ ପୂର୍ବରୁ ସବୁ ନିଶ୍ଚିତ କରନ୍ତୁ`
                  : `${verifiedRequiredCount}/${requiredReviewQuestions.length} items verified — confirm flagged fills to unlock final score`}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!allFlaggedVerified}
          onClick={() =>
            onApproveAndScore({
              verifiedChoices: choices,
              studentName: studentName.trim(),
              rollNumber: rollNumber.trim(),
              questionSetCode,
              classSectionId,
              classSectionLabel,
              rosterMatchStatus,
            })
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-300 disabled:text-slate-500 text-white px-5 py-3 text-sm font-bold cursor-pointer disabled:cursor-not-allowed min-h-[46px]"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {isOr
              ? 'ନିଶ୍ଚିତ କରନ୍ତୁ ଓ ଫାଇନାଲ୍ ନମ୍ବର ଗଣନା କରନ୍ତୁ'
              : 'Approve & Calculate Final Score'}
          </span>
        </button>
      </footer>
    </section>
  );
}
