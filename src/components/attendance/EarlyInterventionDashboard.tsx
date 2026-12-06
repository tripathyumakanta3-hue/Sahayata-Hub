import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Loader2,
  Printer,
  Search,
  Send,
  ShieldAlert,
  TrendingDown,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  buildBilingualInterventionMessage,
  computeClassTopicLearningGaps,
  exportEarlyInterventionExcel,
  loadSavedAiAnalyticsReport,
  printEarlyInterventionReport,
  saveAiAnalyticsReport,
  type AiAnalyticsReport,
  type InterventionActionPlan,
  type InterventionFocus,
  type InterventionStatus,
  type RiskTier,
  type UnifiedStudentRiskProfile,
} from '../../utils/earlyInterventionEngine';
import {
  RiskDistributionD3Chart,
  RiskQuadrantD3Chart,
  TopicLearningGapD3Chart,
} from './EarlyInterventionCharts';

interface EarlyInterventionDashboardProps {
  lang: Language;
  isOnline: boolean;
  profiles: UnifiedStudentRiskProfile[];
  classFilterLabel: string;
  subjectFilter?: string;
  onSaveInterventionPlan: (plan: InterventionActionPlan) => Promise<void> | void;
  onJumpToScanner: () => void;
  onJumpToHomeworkTags: () => void;
  onSendParentAlert?: (studentId: string) => void;
}

const TIER_STYLES: Record<
  RiskTier,
  { labelEn: string; labelOr: string; textClass: string; rowTint: string }
> = {
  CRITICAL: {
    labelEn: 'CRITICAL',
    labelOr: 'ଗୁରୁତର',
    textClass: 'text-rose-700',
    rowTint: 'bg-rose-50/45',
  },
  HIGH: {
    labelEn: 'HIGH RISK',
    labelOr: 'ଉଚ୍ଚ ବିପଦ',
    textClass: 'text-orange-700',
    rowTint: 'bg-orange-50/35',
  },
  WATCH: {
    labelEn: 'WATCH',
    labelOr: 'ନଜର',
    textClass: 'text-amber-700',
    rowTint: 'bg-amber-50/25',
  },
  ON_TRACK: {
    labelEn: 'ON TRACK',
    labelOr: 'ସୁରକ୍ଷିତ',
    textClass: 'text-emerald-700',
    rowTint: '',
  },
};

function defaultFollowUpDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 5);
  return d.toISOString().slice(0, 10);
}

export function EarlyInterventionDashboard({
  lang,
  isOnline,
  profiles,
  classFilterLabel,
  subjectFilter = 'ALL',
  onSaveInterventionPlan,
  onJumpToScanner,
  onJumpToHomeworkTags,
  onSendParentAlert,
}: EarlyInterventionDashboardProps) {
  const isOr = lang === 'or';

  const [tierFilter, setTierFilter] = useState<RiskTier | 'ALL'>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // AI Analytics Engine state
  const [aiReport, setAiReport] = useState<AiAnalyticsReport | null>(() =>
    loadSavedAiAnalyticsReport()
  );
  const [runningAi, setRunningAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Intervention Plan Editor state inside Student Profile Drawer
  const [planFocus, setPlanFocus] = useState<InterventionFocus>('COMBINED');
  const [planSummary, setPlanSummary] = useState('');
  const [planStatus, setPlanStatus] = useState<InterventionStatus>('IN_PROGRESS');
  const [planDate, setPlanDate] = useState(defaultFollowUpDate());
  const [planParentContacted, setPlanParentContacted] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);

  const topicGaps = useMemo(() => {
    const allGaps = computeClassTopicLearningGaps(profiles);
    if (!subjectFilter || subjectFilter === 'ALL') return allGaps;
    const norm = subjectFilter.toLowerCase();
    return allGaps.filter((g) => g.subject.toLowerCase() === norm);
  }, [profiles, subjectFilter]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.studentId === selectedStudentId) || null,
    [profiles, selectedStudentId]
  );

  const openStudentProfile = (profile: UnifiedStudentRiskProfile) => {
    setSelectedStudentId(profile.studentId);
    const existing = profile.activePlan;
    setPlanFocus(existing?.focusArea || 'COMBINED');
    setPlanSummary(
      existing?.actionSummary ||
        (isOr ? profile.recommendedActionsOr[0] : profile.recommendedActionsEn[0]) ||
        ''
    );
    setPlanStatus(existing?.status || 'IN_PROGRESS');
    setPlanDate(existing?.followUpDate || defaultFollowUpDate());
    setPlanParentContacted(Boolean(existing?.parentContacted));
  };

  const counts = useMemo(() => {
    const critical = profiles.filter((p) => p.riskTier === 'CRITICAL').length;
    const high = profiles.filter((p) => p.riskTier === 'HIGH').length;
    const watch = profiles.filter((p) => p.riskTier === 'WATCH').length;
    const onTrack = profiles.filter((p) => p.riskTier === 'ON_TRACK').length;
    const criticalGaps = topicGaps.filter((g) => g.severity === 'CRITICAL_GAP').length;
    return { critical, high, watch, onTrack, criticalGaps };
  }, [profiles, topicGaps]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (tierFilter !== 'ALL' && p.riskTier !== tierFilter) return false;
      if (
        topicFilter &&
        !p.topicMastery.some(
          (tm) => tm.topic.toLowerCase() === topicFilter.toLowerCase() && tm.averagePercent < 65
        )
      ) {
        return false;
      }
      if (q) {
        return (
          p.studentName.toLowerCase().includes(q) ||
          p.rollNumber.toLowerCase().includes(q) ||
          p.classLabel.toLowerCase().includes(q) ||
          p.weakTopics.some((t) => t.toLowerCase().includes(q)) ||
          p.triggersEn.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [profiles, tierFilter, topicFilter, searchQuery]);

  const handleRunAiAnalytics = async () => {
    if (!isOnline || profiles.length === 0) return;
    setRunningAi(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/teacher/ai-analytics-gaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classScope: classFilterLabel,
          lang,
          students: profiles.slice(0, 45).map((p) => ({
            studentName: p.studentName,
            rollNumber: p.rollNumber,
            classLabel: p.classLabel,
            attendancePercent: p.attendancePercent,
            academicAveragePercent: p.academicAveragePercent,
            homeworkCompletionPercent: p.homeworkCompletionPercent,
            riskScore: p.riskScore,
            riskTier: p.riskTier,
            predictedTrajectory: p.predictedTrajectory,
            weakTopics: p.weakTopics,
            triggers: p.triggersEn,
          })),
          topicGaps: topicGaps.slice(0, 20).map((g) => ({
            topic: g.topic,
            chapterName: g.chapterName,
            subject: g.subject,
            classAveragePercent: g.classAveragePercent,
            studentsTested: g.studentsTested,
            studentsStrugglingCount: g.studentsStrugglingCount,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'AI Analytics Engine request failed.');
      }
      const nextReport = data as AiAnalyticsReport;
      setAiReport(nextReport);
      saveAiAnalyticsReport(nextReport);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to run AI Analytics Engine.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleCopyParentAlert = async (profile: UnifiedStudentRiskProfile) => {
    const msg = buildBilingualInterventionMessage(profile, lang);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(profile.studentId);
      setTimeout(() => setCopiedId(null), 2400);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCommitPlan = async () => {
    if (!selectedProfile || !planSummary.trim()) return;
    setSavingPlan(true);
    try {
      const plan: InterventionActionPlan = {
        id: selectedProfile.activePlan?.id || `intv_${selectedProfile.studentId}`,
        studentId: selectedProfile.studentId,
        studentName: selectedProfile.studentName,
        rollNumber: selectedProfile.rollNumber,
        classId: selectedProfile.classId,
        classLabel: selectedProfile.classLabel,
        riskTier: selectedProfile.riskTier,
        riskScore: selectedProfile.riskScore,
        focusArea: planFocus,
        actionSummary: planSummary.trim(),
        status: planStatus,
        followUpDate: planDate || defaultFollowUpDate(),
        parentContacted: planParentContacted,
        updatedAt: new Date().toISOString(),
      };
      await onSaveInterventionPlan(plan);
      setSelectedStudentId(null);
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* HEADER + AI ANALYTICS ENGINE & REPORT EXPORT ACTIONS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              {isOr
                ? 'AI ବିଶ୍ଳେଷଣ, ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ଓ ପ୍ରାରମ୍ଭିକ ହସ୍ତକ୍ଷେପ'
                : 'AI Analytics Engine, Learning Gaps & Early Intervention'}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {isOr
              ? 'ଉପସ୍ଥାନ, ଅଧ୍ୟାୟ-ଟ୍ୟାଗ୍ ହୋଇଥିବା OMR/ବିଷୟଗତ/ବାର୍ଷିକ ମାର୍କ ଓ ଗୃହକାର୍ଯ୍ୟ ଧାରାକୁ ବିଶ୍ଳେଷଣ କରି ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ଓ ଶିକ୍ଷାଗତ ବିପଦ ପୂର୍ବାନୁମାନ କରେ।'
              : 'Continuously aggregates longitudinal Attendance, chapter-tagged OMR/Subjective/Periodic/Annual scores, and Homework checklists to pinpoint topic gaps and predict academic risks.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runningAi || !isOnline || profiles.length === 0}
            onClick={() => void handleRunAiAnalytics()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            {runningAi ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <BrainCircuit className="w-4 h-4 shrink-0" />
            )}
            <span>
              {runningAi
                ? isOr
                  ? 'AI ବିଶ୍ଳେଷଣ ଚାଲିଛି...'
                  : 'Analyzing Gaps & Risks...'
                : isOr
                ? 'AI ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ରିପୋର୍ଟ'
                : 'Run AI Gap & Risk Engine'}
            </span>
          </button>

          <button
            type="button"
            onClick={onJumpToScanner}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>{isOr ? 'ରେଜିଷ୍ଟର୍ ସ୍କାନ୍' : 'Scan Register'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              printEarlyInterventionReport({
                profiles: filteredProfiles,
                topicGaps,
                aiReport,
                classLabelFilter: classFilterLabel,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>{isOr ? 'A4 ପ୍ରିଣ୍ଟ' : 'Print Report'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportEarlyInterventionExcel({
                profiles: filteredProfiles,
                topicGaps,
                classLabelFilter: classFilterLabel,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isOr ? 'ଏକ୍ସେଲ୍' : 'Export Excel'}</span>
          </button>
        </div>
      </div>

      {aiError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          {aiError}
        </div>
      )}

      {/* AI ANALYTICS ENGINE REPORT PANEL (WHEN GENERATED) */}
      {aiReport && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800">
                {isOr ? 'AI ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ଓ ବିପଦ ପୂର୍ବାନୁମାନ' : 'AI ANALYTICS ENGINE DIAGNOSTIC'} ·{' '}
                {aiReport.classScope}
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-1 leading-relaxed">
                {aiReport.executiveSummary}
              </p>
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-500">
              {new Date(aiReport.generatedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Topic Learning Gaps */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                {isOr ? 'ଚିହ୍ନଟ ହୋଇଥିବା ଅଧ୍ୟାୟ/ବିଷୟ ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍' : 'Identified Topic Learning Gaps'}
              </h4>
              <div className="space-y-2.5">
                {aiReport.topicLearningGaps.map((g, i) => (
                  <div key={i} className="border-b border-slate-100 last:border-b-0 pb-2.5 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-extrabold text-slate-900">
                        {g.topic}{' '}
                        <span className="font-normal text-slate-500">
                          ({g.subject} · {g.chapterName})
                        </span>
                      </p>
                      <span className="text-xs font-mono-tabular font-extrabold text-rose-700 shrink-0">
                        {g.averageMasteryPercent}% · {g.affectedStudentsCount} students
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{g.rootCause}</p>
                    <p className="text-xs font-semibold text-emerald-800 mt-0.5">
                      {isOr ? 'ପ୍ରତିକାର:' : 'Remedial:'} {g.remedialStrategy}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Predicted Academic Risk Alerts + Weekly Roadmap */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-orange-800">
                {isOr ? 'ପୂର୍ବାନୁମାନିତ ଶିକ୍ଷାଗତ ବିପଦ ସତର୍କତା' : 'Predicted Academic Risk Alerts'}
              </h4>
              <div className="space-y-2">
                {aiReport.predictedRiskAlerts.map((a, i) => (
                  <div key={i} className="border-b border-slate-100 last:border-b-0 pb-2 last:pb-0">
                    <p className="text-xs font-extrabold text-slate-900">
                      {a.studentName} (Roll {a.rollNumber}) ·{' '}
                      <span className="text-rose-700">{a.predictedRiskLevel}</span>
                    </p>
                    <p className="text-xs text-slate-600">{a.predictionBasis}</p>
                    <p className="text-xs font-semibold text-indigo-800">{a.recommendedAction}</p>
                  </div>
                ))}
              </div>

              {aiReport.weeklyInterventionRoadmap.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                    {isOr ? 'ଏହି ସପ୍ତାହର କାର୍ଯ୍ୟ ଯୋଜନା' : 'Weekly Teacher Intervention Roadmap'}
                  </p>
                  <ol className="list-decimal pl-4 text-xs text-slate-800 space-y-1">
                    {aiReport.weeklyInterventionRoadmap.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4-METRIC RISK KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setTierFilter((t) => (t === 'CRITICAL' ? 'ALL' : 'CRITICAL'))}
          className={`text-left rounded-2xl border p-4 cursor-pointer transition-colors ${
            tierFilter === 'CRITICAL'
              ? 'border-rose-500 bg-rose-50'
              : 'border-slate-200 bg-white hover:bg-rose-50/40'
          }`}
        >
          <p className="text-xs font-semibold text-rose-800">
            {isOr ? 'ଗୁରୁତର ବିପଦ (Critical)' : 'Critical Risk'}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-rose-700 mt-1">
            {counts.critical}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {isOr ? 'ତୁରନ୍ତ ହସ୍ତକ୍ଷେପ ଆବଶ୍ୟକ' : 'Immediate teacher + parent action'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTierFilter((t) => (t === 'HIGH' ? 'ALL' : 'HIGH'))}
          className={`text-left rounded-2xl border p-4 cursor-pointer transition-colors ${
            tierFilter === 'HIGH'
              ? 'border-orange-500 bg-orange-50'
              : 'border-slate-200 bg-white hover:bg-orange-50/40'
          }`}
        >
          <p className="text-xs font-semibold text-orange-800">
            {isOr ? 'ଉଚ୍ଚ ବିପଦ (High)' : 'High Risk'}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-orange-700 mt-1">
            {counts.high}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {isOr ? '୨+ ସୂଚକରେ ହ୍ରାସ' : 'Multi-factor decline detected'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTierFilter((t) => (t === 'WATCH' ? 'ALL' : 'WATCH'))}
          className={`text-left rounded-2xl border p-4 cursor-pointer transition-colors ${
            tierFilter === 'WATCH'
              ? 'border-amber-500 bg-amber-50'
              : 'border-slate-200 bg-white hover:bg-amber-50/40'
          }`}
        >
          <p className="text-xs font-semibold text-amber-800">
            {isOr ? 'ନଜର ତାଲିକା (Watch)' : 'Watch List'}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-amber-700 mt-1">
            {counts.watch}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {isOr ? 'ପ୍ରାରମ୍ଭିକ ସତର୍କତା' : 'Early single-factor dip'}
          </p>
        </button>

        <button
          type="button"
          onClick={onJumpToHomeworkTags}
          className="text-left rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 p-4 cursor-pointer transition-colors"
        >
          <p className="text-xs font-semibold text-indigo-800">
            {isOr ? 'ଦୁର୍ବଳ ବିଷୟ ଗ୍ୟାପ୍ (<55%)' : 'Topic Learning Gaps (<55%)'}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-indigo-700 mt-1">
            {counts.criticalGaps}
            <span className="text-sm font-semibold text-slate-400">
              {' '}
              / {topicGaps.length} {isOr ? 'ବିଷୟ' : 'topics'}
            </span>
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {isOr ? 'ଅଧ୍ୟାୟ ଟ୍ୟାଗ୍ ଓ ଗୃହକାର୍ଯ୍ୟ ଖୋଲନ୍ତୁ →' : 'Manage chapter tags & HW →'}
          </p>
        </button>
      </div>

      {/* D3 VISUAL RISK & TOPIC LEARNING GAP CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900">
                {isOr
                  ? 'ଉପସ୍ଥାନ ବନାମ ପରୀକ୍ଷା ବିପଦ ମ୍ୟାଟ୍ରିକ୍ସ'
                  : 'Attendance vs. Academic Risk Matrix'}
              </h4>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଛାତ୍ରଙ୍କ ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରୋଫାଇଲ୍ ଖୋଲିବାକୁ ଯେକୌଣସି ବିନ୍ଦୁରେ କ୍ଲିକ୍ କରନ୍ତୁ।'
                  : 'Click any dot to open the Comprehensive Student Profile.'}
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500">{classFilterLabel}</span>
          </div>
          <RiskQuadrantD3Chart
            profiles={profiles}
            lang={lang}
            onSelectStudent={openStudentProfile}
          />
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900">
                {isOr ? 'ଅଧ୍ୟାୟ-ବିଷୟ ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ (D3)' : 'Topic-Level Learning Gaps (Mastery %)'}
              </h4>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ସେହି ବିଷୟରେ ଦୁର୍ବଳ ଛାତ୍ରଙ୍କୁ ଫିଲ୍ଟର୍ କରିବାକୁ ବାର୍‌ରେ କ୍ଲିକ୍ କରନ୍ତୁ'
                  : 'Click a topic bar to filter struggling students below'}
              </p>
            </div>
            {topicFilter && (
              <button
                type="button"
                onClick={() => setTopicFilter('')}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                {isOr ? 'ଫିଲ୍ଟର୍ ହଟାନ୍ତୁ' : `Clear: ${topicFilter}`}
              </button>
            )}
          </div>
          <TopicLearningGapD3Chart
            gaps={topicGaps}
            lang={lang}
            onSelectTopic={(g) => setTopicFilter((cur) => (cur === g.topic ? '' : g.topic))}
          />
          <div className="pt-2 border-t border-slate-100">
            <RiskDistributionD3Chart
              profiles={profiles}
              activeTier={tierFilter}
              lang={lang}
              onSelectTier={setTierFilter}
            />
          </div>
        </div>
      </div>

      {/* COMPREHENSIVE STUDENT PROFILES & RISK TABLE */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm sm:text-base font-bold text-slate-900">
              {isOr
                ? 'ସମ୍ପୂର୍ଣ୍ଣ ଛାତ୍ର ପ୍ରୋଫାଇଲ୍ ଓ ବିପଦ ତାଲିକା'
                : 'Comprehensive Student Profiles & Predictive Risk Roster'}
            </h4>
            <p className="text-xs text-slate-500 font-mono-tabular">
              {filteredProfiles.length} / {profiles.length} {isOr ? 'ଛାତ୍ର' : 'profiles'}
              {topicFilter ? ` · Topic Gap: ${topicFilter}` : ''}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isOr ? 'ନାମ, ରୋଲ୍ ବା ଦୁର୍ବଳ ବିଷୟ ଖୋଜନ୍ତୁ...' : 'Search student, roll, or weak topic...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 min-h-[42px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">{isOr ? 'ବିପଦ ସ୍ତର' : 'Risk Tier'}</th>
                <th className="py-2.5 px-3">{isOr ? 'ଛାତ୍ର ପ୍ରୋଫାଇଲ୍' : 'Student Profile'}</th>
                <th className="py-2.5 px-3 text-right">{isOr ? 'ଉପସ୍ଥାନ' : 'Attendance'}</th>
                <th className="py-2.5 px-3 text-right">{isOr ? 'ପରୀକ୍ଷା ହାରାହାରି' : 'Test Avg'}</th>
                <th className="py-2.5 px-3 text-right">{isOr ? 'ଗୃହକାର୍ଯ୍ୟ' : 'Homework'}</th>
                <th className="py-2.5 px-3">{isOr ? 'ଦୁର୍ବଳ ବିଷୟ ଓ କାରଣ' : 'Topic Gaps & Drivers'}</th>
                <th className="py-2.5 px-4 text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProfiles.map((p) => {
                const st = TIER_STYLES[p.riskTier];
                const triggers = isOr ? p.triggersOr : p.triggersEn;
                return (
                  <tr key={p.studentId} className={`${st.rowTint} hover:bg-slate-50/90`}>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className={`text-xs font-extrabold ${st.textClass}`}>
                        {isOr ? st.labelOr : st.labelEn}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        Score {p.riskScore} · {p.predictedTrajectory.replace(/_/g, ' ')}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900">{p.studentName}</p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {p.classLabel} · Roll {p.rollNumber}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      <p
                        className={`font-bold ${
                          p.attendancePercent !== null && p.attendancePercent < 75
                            ? 'text-rose-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {p.attendancePercent !== null ? `${p.attendancePercent.toFixed(1)}%` : '--'}
                      </p>
                      {p.consecutiveAbsences >= 2 && (
                        <p className="text-[11px] text-rose-600 font-semibold">
                          {p.consecutiveAbsences}d streak
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      <p
                        className={`font-bold ${
                          p.academicAveragePercent !== null && p.academicAveragePercent < 50
                            ? 'text-rose-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {p.academicAveragePercent !== null
                          ? `${p.academicAveragePercent.toFixed(1)}%`
                          : '--'}
                      </p>
                      {p.scoreTrendDelta <= -10 && (
                        <p className="text-[11px] text-orange-700 inline-flex items-center gap-0.5 justify-end">
                          <TrendingDown className="w-3 h-3" />
                          {p.scoreTrendDelta.toFixed(0)}%
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      <p
                        className={`font-bold ${
                          p.homeworkCompletionPercent !== null && p.homeworkCompletionPercent < 65
                            ? 'text-rose-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {p.homeworkCompletionPercent !== null
                          ? `${p.homeworkCompletionPercent.toFixed(0)}%`
                          : '--'}
                      </p>
                      {p.homeworkTotalTracked > 0 && (
                        <p className="text-[11px] text-slate-500">
                          {p.homeworkDoneCount}/{p.homeworkTotalTracked}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[280px]">
                      {p.weakTopics.length > 0 && (
                        <p className="text-xs font-bold text-rose-800 leading-snug">
                          Gap: {p.weakTopics.slice(0, 2).join(' · ')}
                        </p>
                      )}
                      {triggers.length > 0 ? (
                        <p className="text-xs text-slate-700 leading-snug">
                          {triggers.slice(0, 2).join(' · ')}
                        </p>
                      ) : (
                        p.weakTopics.length === 0 && (
                          <p className="text-xs text-emerald-700 font-medium">
                            {isOr ? 'ସବୁ ସୂଚକ ସ୍ୱାଭାବିକ' : 'All metrics healthy'}
                          </p>
                        )
                      )}
                      {p.activePlan && (
                        <p className="text-[11px] font-bold text-indigo-700 mt-0.5">
                          Plan: {p.activePlan.status} · Due {p.activePlan.followUpDate}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {onSendParentAlert && (
                          <button
                            type="button"
                            onClick={() => onSendParentAlert(p.studentId)}
                            title={isOr ? 'SMS/WhatsApp ସତର୍କତା ପଠାନ୍ତୁ' : 'Send SMS/WhatsApp Alert'}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 px-2.5 h-9 text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden sm:inline">{isOr ? 'ସତର୍କତା' : 'Alert'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyParentAlert(p)}
                          title={isOr ? 'ଅଭିଭାବକ ବାର୍ତ୍ତା କପି' : 'Copy parent alert'}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-2.5 h-9 text-xs font-semibold cursor-pointer"
                        >
                          {copiedId === p.studentId ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudentProfile(p)}
                          className="inline-flex items-center justify-center rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 h-9 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରୋଫାଇଲ୍' : 'Full Profile'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredProfiles.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    {isOr
                      ? 'ଏହି ଫିଲ୍ଟର୍ ପାଇଁ କୌଣସି ଛାତ୍ର ମିଳିଲେ ନାହିଁ।'
                      : 'No students match the selected risk or topic filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* COMPREHENSIVE STUDENT PROFILE & INTERVENTION PLAN MODAL */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="p-4 sm:p-5 bg-slate-950 text-white flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  {selectedProfile.riskTier} · Risk Score {selectedProfile.riskScore}/100 ·{' '}
                  {selectedProfile.predictedTrajectory.replace(/_/g, ' ')}
                </p>
                <h3 className="text-lg sm:text-xl font-extrabold mt-0.5">
                  {selectedProfile.studentName}
                </h3>
                <p className="text-xs text-slate-300 font-mono-tabular mt-0.5">
                  {selectedProfile.classLabel} · Roll {selectedProfile.rollNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                aria-label="Close student profile"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
              {/* 4-Column Longitudinal KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-bold text-slate-500">
                    {isOr ? 'ଉପସ୍ଥାନ' : 'Attendance'}
                  </p>
                  <p className="text-xl font-extrabold font-mono-tabular text-slate-900 mt-0.5">
                    {selectedProfile.attendancePercent !== null
                      ? `${selectedProfile.attendancePercent.toFixed(1)}%`
                      : '--'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    {selectedProfile.daysAttended}/{selectedProfile.totalDaysTracked}d
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-bold text-slate-500">
                    {isOr ? 'ପରୀକ୍ଷା ହାରାହାରି' : 'Combined Tests'}
                  </p>
                  <p className="text-xl font-extrabold font-mono-tabular text-slate-900 mt-0.5">
                    {selectedProfile.academicAveragePercent !== null
                      ? `${selectedProfile.academicAveragePercent.toFixed(1)}%`
                      : '--'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    OMR {selectedProfile.omrAveragePercent ?? '--'}% · Subj{' '}
                    {selectedProfile.subjectiveAveragePercent ?? '--'}%
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-bold text-slate-500">
                    {isOr ? 'ବାର୍ଷିକ / ପିରିଅଡିକ୍' : 'Periodic / Annual'}
                  </p>
                  <p className="text-xl font-extrabold font-mono-tabular text-slate-900 mt-0.5">
                    {selectedProfile.annualExamAveragePercent !== null
                      ? `${selectedProfile.annualExamAveragePercent.toFixed(1)}%`
                      : selectedProfile.periodicTestAveragePercent !== null
                      ? `${selectedProfile.periodicTestAveragePercent.toFixed(1)}%`
                      : '--'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    {selectedProfile.totalAssessments} {isOr ? 'ମୋଟ ପରୀକ୍ଷା' : 'total exams'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-bold text-slate-500">
                    {isOr ? 'ଗୃହକାର୍ଯ୍ୟ' : 'Homework'}
                  </p>
                  <p className="text-xl font-extrabold font-mono-tabular text-slate-900 mt-0.5">
                    {selectedProfile.homeworkCompletionPercent !== null
                      ? `${selectedProfile.homeworkCompletionPercent.toFixed(0)}%`
                      : '--'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    {selectedProfile.homeworkMissingCount} {isOr ? 'ବାକି' : 'missing'}
                  </p>
                </div>
              </div>

              {/* Topic-by-Topic Mastery Matrix */}
              {selectedProfile.topicMastery.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {isOr
                      ? 'ବିଷୟ-ଭିତ୍ତିକ ଦକ୍ଷତା ଓ ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍'
                      : 'Topic-by-Topic Mastery & Learning Gaps'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedProfile.topicMastery.map((tm, idx) => (
                      <div
                        key={`${tm.subject}-${tm.topic}-${idx}`}
                        className="rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{tm.topic}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {tm.subject} · {tm.chapterName}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-xs font-mono-tabular font-extrabold ${
                              tm.status === 'GAP'
                                ? 'text-rose-700'
                                : tm.status === 'DEVELOPING'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {tm.averagePercent.toFixed(0)}%
                          </p>
                          <p className="text-[10px] font-bold text-slate-500">{tm.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Longitudinal Assessment Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  {isOr
                    ? 'ଦୀର୍ଘକାଳୀନ ପରୀକ୍ଷା ଇତିହାସ (OMR · ବିଷୟଗତ · ପିରିଅଡିକ୍ · ବାର୍ଷିକ)'
                    : 'Longitudinal Assessment Timeline (OMR · Subjective · Periodic · Annual)'}
                </h4>
                {selectedProfile.scoreHistory.length > 0 ? (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 max-h-[200px] overflow-y-auto">
                    {selectedProfile.scoreHistory.map((pt, idx) => (
                      <div
                        key={`${pt.date}-${idx}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{pt.title}</p>
                          <p className="text-slate-500 font-mono-tabular truncate">
                            {pt.date} · {pt.source} · {pt.chapterName}
                          </p>
                        </div>
                        <span
                          className={`font-mono-tabular font-extrabold text-sm shrink-0 ${
                            pt.percent < 50 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {pt.percent.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 p-3">
                    {isOr
                      ? 'ଏହି ଛାତ୍ରଙ୍କ ପାଇଁ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ପରୀକ୍ଷା ମାର୍କ ସିଙ୍କ୍ ହୋଇନାହିଁ।'
                      : 'No OMR, Subjective, Periodic, or Annual test scores synced yet for this student.'}
                  </p>
                )}
              </div>

              {/* Auto-Generated Recommended Actions */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
                <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {isOr ? 'ପରାମର୍ଶିତ ହସ୍ତକ୍ଷେପ ପଦକ୍ଷେପ' : 'Recommended Early Interventions'}
                  </span>
                </p>
                <ul className="list-disc pl-5 text-xs text-amber-950 space-y-1">
                  {(isOr
                    ? selectedProfile.recommendedActionsOr
                    : selectedProfile.recommendedActionsEn
                  ).map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>

              {/* Log / Update Intervention Action Plan */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  {isOr
                    ? 'ଶିକ୍ଷକ ହସ୍ତକ୍ଷେପ ଯୋଜନା ସଂରକ୍ଷଣ କରନ୍ତୁ'
                    : 'Log Teacher Intervention Action Plan'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={planFocus}
                    onChange={(e) => setPlanFocus(e.target.value as InterventionFocus)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 min-h-[42px]"
                  >
                    <option value="COMBINED">{isOr ? 'ସମନ୍ୱିତ ସହାୟତା' : 'Combined Support'}</option>
                    <option value="ATTENDANCE">
                      {isOr ? 'ଉପସ୍ଥାନ ଉନ୍ନତି' : 'Attendance Recovery'}
                    </option>
                    <option value="ACADEMICS">
                      {isOr ? 'ପ୍ରତିକାରାତ୍ମକ ଶିକ୍ଷା' : 'Remedial Academics'}
                    </option>
                    <option value="HOMEWORK">{isOr ? 'ଗୃହକାର୍ଯ୍ୟ ଅଭ୍ୟାସ' : 'Homework Habit'}</option>
                  </select>

                  <select
                    value={planStatus}
                    onChange={(e) => setPlanStatus(e.target.value as InterventionStatus)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 min-h-[42px]"
                  >
                    <option value="OPEN">{isOr ? 'ଖୋଲା (Open)' : 'Open'}</option>
                    <option value="IN_PROGRESS">
                      {isOr ? 'ଚାଲୁ ଅଛି (In Progress)' : 'In Progress'}
                    </option>
                    <option value="RESOLVED">{isOr ? 'ସମାଧାନ ହେଲା (Resolved)' : 'Resolved'}</option>
                  </select>

                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular font-bold text-slate-900 min-h-[42px]"
                  />
                </div>

                <textarea
                  rows={3}
                  value={planSummary}
                  onChange={(e) => setPlanSummary(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଛାତ୍ର ଓ ଅଭିଭାବକଙ୍କ ପାଇଁ ନିର୍ଦ୍ଦିଷ୍ଟ ପଦକ୍ଷେପ ଲେଖନ୍ତୁ...'
                      : 'Enter concrete remedial plan or parent follow-up notes...'
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900"
                />

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planParentContacted}
                    onChange={(e) => setPlanParentContacted(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>
                    {isOr
                      ? 'ଅଭିଭାବକଙ୍କ ସହ ଯୋଗାଯୋଗ କରାଯାଇଛି'
                      : 'Parent / Guardian has been contacted'}
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {onSendParentAlert && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = selectedProfile.studentId;
                          setSelectedStudentId(null);
                          onSendParentAlert(targetId);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-3.5 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>{isOr ? 'SMS/WhatsApp ପଠାନ୍ତୁ' : 'Send SMS / WhatsApp Alert'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyParentAlert(selectedProfile)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>
                        {copiedId === selectedProfile.studentId
                          ? isOr
                            ? 'ବାର୍ତ୍ତା କପି ହେଲା'
                            : 'Copied Parent Message'
                          : isOr
                          ? 'ଅଭିଭାବକ ବାର୍ତ୍ତା କପି'
                          : 'Copy Alert Text'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={savingPlan || !planSummary.trim()}
                    onClick={() => void handleCommitPlan()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-5 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {savingPlan
                        ? isOr
                          ? 'ସଂରକ୍ଷଣ ହେଉଛି...'
                          : 'Saving Plan...'
                        : isOr
                        ? 'ହସ୍ତକ୍ଷେପ ଯୋଜନା ସଂରକ୍ଷଣ'
                        : 'Save Intervention Plan'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
