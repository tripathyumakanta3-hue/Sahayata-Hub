import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckSquare,
  Cloud,
  CloudOff,
  Filter,
  Layers,
  Square,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Language } from '../types';
import { useTeacherHubData } from '../hooks/useTeacherHubData';
import {
  buildUnifiedStudentRiskProfiles,
  extractDiscoveredAssessments,
  loadExcludedAssessmentKeys,
  saveExcludedAssessmentKeys,
} from '../utils/earlyInterventionEngine';
import { EarlyInterventionDashboard } from '../components/attendance/EarlyInterventionDashboard';

interface AiProgressAnalyticsHubProps {
  lang: Language;
  onJumpToAttendanceScanner: () => void;
  onJumpToHomeworkHub: () => void;
  onSendParentAlert: (studentId: string) => void;
}

const CORE_SUBJECTS = ['Mathematics', 'Science', 'English', 'Social Science', 'Odia'];

export function AiProgressAnalyticsHub({
  lang,
  onJumpToAttendanceScanner,
  onJumpToHomeworkHub,
  onSendParentAlert,
}: AiProgressAnalyticsHubProps) {
  const isOr = lang === 'or';

  const [excludedKeysList, setExcludedKeysList] = useState<string[]>(() =>
    loadExcludedAssessmentKeys()
  );
  const excludedAssessmentKeys = useMemo(() => new Set(excludedKeysList), [excludedKeysList]);
  const [showScoreTogglePanel, setShowScoreTogglePanel] = useState(true);

  const {
    user,
    isOnline,
    rosters,
    attendanceRecords,
    omrResults,
    subjectiveEvals,
    registerScanLogs,
    homeworkChecklists,
    topicTags,
    interventionPlans,
    saveInterventionPlan,
  } = useTeacherHubData(excludedAssessmentKeys);

  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');

  const discoveredAssessments = useMemo(
    () =>
      extractDiscoveredAssessments({
        omrResults,
        subjectiveEvals,
        registerScanLogs,
        topicTags,
      }),
    [omrResults, subjectiveEvals, registerScanLogs, topicTags]
  );

  const toggleAssessmentIncluded = (key: string) => {
    setExcludedKeysList((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
      saveExcludedAssessmentKeys(next);
      return next;
    });
  };

  const setSourcePreset = (preset: 'ALL' | 'OMR_ONLY' | 'SUBJ_ONLY') => {
    if (preset === 'ALL') {
      setExcludedKeysList([]);
      saveExcludedAssessmentKeys([]);
      return;
    }
    const nextExcluded = discoveredAssessments
      .filter((a) => (preset === 'OMR_ONLY' ? a.source !== 'OMR' : a.source !== 'SUBJECTIVE'))
      .map((a) => a.key);
    setExcludedKeysList(nextExcluded);
    saveExcludedAssessmentKeys(nextExcluded);
  };

  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    rosters.forEach((r) => {
      if (r.className.trim()) set.add(r.className.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [rosters]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    rosters.forEach((r) => {
      if (gradeFilter !== 'ALL' && r.className.trim() !== gradeFilter) return;
      set.add(r.section.trim() || 'A');
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rosters, gradeFilter]);

  useEffect(() => {
    if (sectionFilter !== 'ALL' && !availableSections.includes(sectionFilter)) {
      setSectionFilter('ALL');
    }
  }, [sectionFilter, availableSections]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(CORE_SUBJECTS);
    topicTags.forEach((t) => {
      if (t.subject.trim()) set.add(t.subject.trim());
    });
    subjectiveEvals.forEach((e) => {
      if (e.subject.trim()) set.add(e.subject.trim());
    });
    registerScanLogs.forEach((l) => {
      if (l.subject.trim()) set.add(l.subject.trim());
    });
    homeworkChecklists.forEach((h) => {
      if (h.subject.trim()) set.add(h.subject.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [topicTags, subjectiveEvals, registerScanLogs, homeworkChecklists]);

  const filteredRosters = useMemo(() => {
    return rosters.filter((r) => {
      if (gradeFilter !== 'ALL' && r.className.trim() !== gradeFilter) return false;
      if (sectionFilter !== 'ALL' && (r.section.trim() || 'A') !== sectionFilter) return false;
      return true;
    });
  }, [rosters, gradeFilter, sectionFilter]);

  // Continuously correlates Attendance + Included OMR & Subjective Scans + Register Scans + Homework + Chapter Tags
  const scopedProfiles = useMemo(
    () =>
      buildUnifiedStudentRiskProfiles({
        rosters: filteredRosters,
        attendanceRecords,
        omrResults,
        subjectiveEvals,
        registerScanLogs,
        homeworkChecklists,
        topicTags,
        interventionPlans,
        excludedAssessmentKeys,
      }),
    [
      filteredRosters,
      attendanceRecords,
      omrResults,
      subjectiveEvals,
      registerScanLogs,
      homeworkChecklists,
      topicTags,
      interventionPlans,
      excludedAssessmentKeys,
    ]
  );

  // Class-level subject-wise performance trends across all included assessments
  const classSubjectTrends = useMemo(() => {
    const agg = new Map<
      string,
      { subject: string; sum: number; count: number; deltaSum: number; deltaCount: number }
    >();
    for (const prof of scopedProfiles) {
      for (const st of prof.subjectTrends) {
        const key = st.subject.toLowerCase();
        const prev = agg.get(key);
        if (prev) {
          prev.sum += st.averagePercent;
          prev.count += 1;
          if (st.attempts >= 2) {
            prev.deltaSum += st.delta;
            prev.deltaCount += 1;
          }
        } else {
          agg.set(key, {
            subject: st.subject,
            sum: st.averagePercent,
            count: 1,
            deltaSum: st.attempts >= 2 ? st.delta : 0,
            deltaCount: st.attempts >= 2 ? 1 : 0,
          });
        }
      }
    }
    return Array.from(agg.values())
      .map((item) => ({
        subject: item.subject,
        avgPercent: Math.round((item.sum / Math.max(1, item.count)) * 10) / 10,
        studentsCount: item.count,
        avgDelta:
          item.deltaCount > 0 ? Math.round((item.deltaSum / item.deltaCount) * 10) / 10 : 0,
      }))
      .sort((a, b) => a.avgPercent - b.avgPercent);
  }, [scopedProfiles]);

  const scopeLabel = useMemo(() => {
    const cls =
      gradeFilter === 'ALL'
        ? isOr
          ? 'ସମସ୍ତ ଶ୍ରେଣୀ'
          : 'All Classes'
        : sectionFilter === 'ALL'
        ? gradeFilter
        : `${gradeFilter} - ${sectionFilter}`;
    return subjectFilter === 'ALL' ? cls : `${cls} · ${subjectFilter}`;
  }, [gradeFilter, sectionFilter, subjectFilter, isOr]);

  const includedTestsCount = useMemo(
    () => discoveredAssessments.filter((a) => !excludedAssessmentKeys.has(a.key)).length,
    [discoveredAssessments, excludedAssessmentKeys]
  );

  // Cross-metric correlation summary (Attendance + Homework + Academics)
  const correlationSummary = useMemo(() => {
    const withAttAndAcad = scopedProfiles.filter(
      (p) => p.attendancePercent !== null && p.academicAveragePercent !== null
    );
    const lowAttGroup = withAttAndAcad.filter((p) => (p.attendancePercent ?? 100) < 75);
    const strongAttGroup = withAttAndAcad.filter((p) => (p.attendancePercent ?? 0) >= 85);

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : null;

    const lowAttAvgScore = avg(lowAttGroup.map((p) => p.academicAveragePercent ?? 0));
    const strongAttAvgScore = avg(strongAttGroup.map((p) => p.academicAveragePercent ?? 0));

    return {
      syncedAttendanceDays: attendanceRecords.length,
      syncedExams: omrResults.length + subjectiveEvals.length + registerScanLogs.length,
      syncedHomeworkLists: homeworkChecklists.length,
      taggedTopics: topicTags.reduce((s, t) => s + t.topics.length, 0),
      lowAttAvgScore,
      strongAttAvgScore,
    };
  }, [
    scopedProfiles,
    attendanceRecords.length,
    omrResults.length,
    subjectiveEvals.length,
    registerScanLogs.length,
    homeworkChecklists.length,
    topicTags,
  ]);

  return (
    <div className="space-y-5">
      {/* AI PROGRESS ANALYTICS & MARKS TRACKING HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <BarChart3 className="w-6 h-6 text-rose-700 shrink-0" />
              <span>
                {isOr
                  ? 'AI ପ୍ରଗତି ବିଶ୍ଳେଷଣ ଓ ମାର୍କ ଟ୍ରାକିଂ (OMR + Subjective)'
                  : 'AI Progress Analytics & Marks Tracking'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ରୋଲ୍ ନମ୍ବର ଦ୍ୱାରା OMR ସ୍କାନ୍ ଓ ସବଜେକ୍ଟିଭ୍ ମୂଲ୍ୟାଙ୍କନ ମାର୍କ ସ୍ୱୟଂଚାଳିତ ଭାବେ ମିଶାଏ — ନିର୍ଦ୍ଦିଷ୍ଟ ପରୀକ୍ଷା ସାମିଲ୍/ବାଦ୍ କରି ବିଷୟ-ଭିତ୍ତିକ ଧାରା ଓ AI ପରାମର୍ଶ ଦେଖନ୍ତୁ।'
                : 'Auto-combines OMR Scan & Subjective Evaluation scores by Roll Number — toggle specific tests in or out to inspect subject-wise trends and per-student AI insights.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            {user && isOnline ? (
              <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span className="font-mono-tabular">
              {omrResults.length} OMR · {subjectiveEvals.length} Subjective ·{' '}
              {correlationSummary.syncedAttendanceDays} {isOr ? 'ଉପସ୍ଥାନ ଦିନ' : 'Att. Logs'}
            </span>
          </div>
        </div>

        {/* CLASS, SECTION & SUBJECT FILTERS */}
        <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ଶ୍ରେଣୀ (Grade)' : 'Class / Grade'}
            </label>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              <option value="ALL">{isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ' : 'All Grades'}</option>
              {availableGrades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ସେକ୍ସନ୍ (Section)' : 'Section'}
            </label>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              <option value="ALL">{isOr ? 'ସମସ୍ତ ସେକ୍ସନ୍' : 'All Sections'}</option>
              {availableSections.map((sec) => (
                <option key={sec} value={sec}>
                  {isOr ? `ସେକ୍ସନ୍ ${sec}` : `Section ${sec}`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-indigo-700" />
              <span>{isOr ? 'ବିଷୟ ଫିଲ୍ଟର୍' : 'Subject Filter'}</span>
            </label>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full rounded-xl border border-indigo-300 bg-indigo-50/40 px-3.5 py-2.5 text-sm font-bold text-slate-900 min-h-[44px]"
            >
              <option value="ALL">{isOr ? 'ସମସ୍ତ ବିଷୟ (All Subjects)' : 'All Subjects'}</option>
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* SYNCED OMR + SUBJECTIVE TEST SCORE INCLUSION / EXCLUSION TOGGLE BAR */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowScoreTogglePanel((v) => !v)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 cursor-pointer"
            >
              <Filter className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `ସିଙ୍କ୍ ହୋଇଥିବା ପରୀକ୍ଷା ମାର୍କ ଫିଲ୍ଟର୍ (${includedTestsCount}/${discoveredAssessments.length} ସାମିଲ୍)`
                  : `Synced Test Scores Included (${includedTestsCount}/${discoveredAssessments.length} active)`}
              </span>
            </button>

            {discoveredAssessments.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSourcePreset('ALL')}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 font-bold text-slate-700 cursor-pointer"
                >
                  {isOr ? 'ସବୁ ସାମିଲ୍' : 'Include All'}
                </button>
                <button
                  type="button"
                  onClick={() => setSourcePreset('OMR_ONLY')}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 font-bold text-slate-700 cursor-pointer"
                >
                  {isOr ? 'କେବଳ OMR' : 'OMR Only'}
                </button>
                <button
                  type="button"
                  onClick={() => setSourcePreset('SUBJ_ONLY')}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 font-bold text-slate-700 cursor-pointer"
                >
                  {isOr ? 'କେବଳ Subjective' : 'Subjective Only'}
                </button>
              </div>
            )}
          </div>

          {showScoreTogglePanel && (
            <>
              {discoveredAssessments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'OMR ସ୍କାନ୍ କିମ୍ବା ସବଜେକ୍ଟିଭ୍ ମୂଲ୍ୟାଙ୍କନରେ ପରୀକ୍ଷା ଖାତା ଯାଞ୍ଚ କଲେ, ରୋଲ୍ ନମ୍ବର ଅନୁସାରେ ଏଠାରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦେଖାଯିବ।'
                    : 'Scan answer sheets in OMR Scan or Subjective Evaluation — student scores will automatically sync here by Roll Number with include/exclude toggles.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {discoveredAssessments.map((test) => {
                    const included = !excludedAssessmentKeys.has(test.key);
                    return (
                      <button
                        key={test.key}
                        type="button"
                        onClick={() => toggleAssessmentIncluded(test.key)}
                        className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                          included
                            ? 'border-emerald-300 bg-white text-slate-900'
                            : 'border-slate-200 bg-slate-100/70 text-slate-400 line-through'
                        }`}
                      >
                        {included ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">{test.title}</p>
                          <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                            {test.source} · {test.subject} · {test.studentCount}{' '}
                            {isOr ? 'ଛାତ୍ର' : 'students'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* SUBJECT-WISE PERFORMANCE TRENDS STRIP */}
        {classSubjectTrends.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {isOr ? 'ବିଷୟ-ଭିତ୍ତିକ ପ୍ରଦର୍ଶନ ଧାରା' : 'Subject-Wise Performance Trends'}
              </h3>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {classSubjectTrends.length} {isOr ? 'ବିଷୟ' : 'subjects tracked'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {classSubjectTrends.map((sub) => {
                const barTone =
                  sub.avgPercent < 50
                    ? 'bg-rose-600'
                    : sub.avgPercent < 70
                    ? 'bg-amber-500'
                    : 'bg-emerald-600';
                const textTone =
                  sub.avgPercent < 50
                    ? 'text-rose-700'
                    : sub.avgPercent < 70
                    ? 'text-amber-700'
                    : 'text-emerald-700';
                return (
                  <div
                    key={sub.subject}
                    className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {sub.subject}
                      </span>
                      <span className={`text-sm font-extrabold font-mono-tabular ${textTone}`}>
                        {sub.avgPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barTone}`}
                        style={{ width: `${Math.min(100, Math.max(4, sub.avgPercent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
                      <span>
                        {sub.studentsCount} {isOr ? 'ଛାତ୍ର' : 'students'}
                      </span>
                      {sub.avgDelta !== 0 && (
                        <span
                          className={`inline-flex items-center gap-0.5 font-bold ${
                            sub.avgDelta > 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {sub.avgDelta > 0 ? (
                            <TrendingUp className="w-3 h-3" />
                          ) : (
                            <TrendingDown className="w-3 h-3" />
                          )}
                          {sub.avgDelta > 0 ? `+${sub.avgDelta}%` : `${sub.avgDelta}%`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LIVE CORRELATION INSIGHT STRIP */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-semibold">
            <Layers className="w-4 h-4 text-indigo-700 shrink-0" />
            <span>
              {isOr
                ? `ନିରନ୍ତର ସହ-ସମ୍ପର୍କ: ${correlationSummary.taggedTopics} ଅଧ୍ୟାୟ ବିଷୟ ମ୍ୟାପ୍ ହୋଇଛି`
                : `Continuous Correlation Engine: ${correlationSummary.taggedTopics} chapter topics mapped across attendance, OMR/Subjective tests & homework`}
            </span>
          </div>
          {correlationSummary.lowAttAvgScore !== null &&
            correlationSummary.strongAttAvgScore !== null && (
              <span className="font-mono-tabular font-bold text-slate-900">
                &lt;75% Att Avg: <span className="text-rose-700">{correlationSummary.lowAttAvgScore}%</span>{' '}
                vs ≥85% Att Avg:{' '}
                <span className="text-emerald-700">{correlationSummary.strongAttAvgScore}%</span>
              </span>
            )}
        </div>
      </section>

      <EarlyInterventionDashboard
        lang={lang}
        isOnline={isOnline}
        profiles={scopedProfiles}
        classFilterLabel={scopeLabel}
        subjectFilter={subjectFilter}
        onSaveInterventionPlan={saveInterventionPlan}
        onJumpToScanner={onJumpToAttendanceScanner}
        onJumpToHomeworkTags={onJumpToHomeworkHub}
        onSendParentAlert={onSendParentAlert}
      />
    </div>
  );
}
