import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  HeartPulse,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  UserX,
} from 'lucide-react';
import type { Language } from '../../types';
import type { SmartGateCheckInRecord, SmartGateStudent } from '../../utils/smartGateEngine';
import { getTodayLocalIso } from '../../utils/smartGateEngine';
import { loadLocalClassRosters } from '../../utils/omrRosterStore';
import {
  buildParentReasonLink,
  buildSmsHref,
  buildWhatsAppHref,
  fetchAbsenteeRecords,
  run1030AbsenteeCheck,
  verifyFlaggedAbsenteeRecord,
  type AbsenteeFollowUpRecord,
  type Run1030CheckResponse,
} from '../../utils/absenteeEcosystemClient';
import { ParentReasonPortal } from './ParentReasonPortal';

interface AbsenteeActionRouterPanelProps {
  lang: Language;
  faceStudents: SmartGateStudent[];
  todayCheckIns: SmartGateCheckInRecord[];
}

function formatIstClock(now: Date): { label: string; hour: number; minute: number } {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const second = ist.getUTCSeconds();
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    label: `${pad(h12)}:${pad(minute)}:${pad(second)} ${ampm} IST`,
    hour,
    minute,
  };
}

export function AbsenteeActionRouterPanel({
  lang,
  faceStudents,
  todayCheckIns,
}: AbsenteeActionRouterPanelProps) {
  const isOr = lang === 'or';
  const todayIso = getTodayLocalIso();

  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [auto1030Armed, setAuto1030Armed] = useState(false);
  const [autoFiredForDate, setAutoFiredForDate] = useState<string | null>(null);

  const [records, setRecords] = useState<AbsenteeFollowUpRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [runningCheck, setRunningCheck] = useState(false);
  const [lastCheckSummary, setLastCheckSummary] = useState<Run1030CheckResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Roster source: use Smart Gate face students if registered, otherwise fall back to Master Class Roster
  const masterRosters = useMemo(() => loadLocalClassRosters(), []);
  const [selectedRosterId, setSelectedRosterId] = useState<string>(
    () => masterRosters[0]?.id || ''
  );

  // Interactive UI helpers
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewToken, setPreviewToken] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'HEALTH' | 'BRIDGE' | 'FLAGGED'>('ALL');

  const istClock = useMemo(() => formatIstClock(clockNow), [clockNow]);

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const res = await fetchAbsenteeRecords(todayIso);
      setRecords(res.records);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load absentee follow-up records.'
      );
    } finally {
      setLoadingRecords(false);
    }
  }, [todayIso]);

  useEffect(() => {
    void refreshRecords();
  }, [refreshRecords]);

  // Build candidate roster cross-referenced with Smart Gate face check-ins
  const crossRefRoster = useMemo(() => {
    const allMasterStudents = masterRosters.flatMap((cls) =>
      cls.students.map((s) => ({
        ...s,
        className: cls.section ? `${cls.className} - Sec ${cls.section}` : cls.className,
      }))
    );

    if (faceStudents.length > 0) {
      return faceStudents.map((stu) => {
        const masterMatch = allMasterStudents.find(
          (m) =>
            m.name.toLowerCase() === stu.name.toLowerCase() ||
            m.rollNumber.replace(/^0+/, '') === stu.rollNo.replace(/^0+/, '')
        );
        return {
          studentId: stu.id,
          studentName: stu.name,
          rollNo: stu.rollNo,
          className: stu.className,
          parentName: masterMatch?.guardianName,
          parentPhone: masterMatch?.parentContact,
        };
      });
    }

    const activeMasterClass =
      masterRosters.find((c) => c.id === selectedRosterId) || masterRosters[0];
    if (!activeMasterClass) return [];

    const clsLabel = activeMasterClass.section
      ? `${activeMasterClass.className} - Sec ${activeMasterClass.section}`
      : activeMasterClass.className;

    return activeMasterClass.students.map((stu) => ({
      studentId: stu.id,
      studentName: stu.name,
      rollNo: stu.rollNumber,
      className: clsLabel,
      parentName: stu.guardianName,
      parentPhone: stu.parentContact,
    }));
  }, [faceStudents, masterRosters, selectedRosterId]);

  const presentIds = useMemo(
    () => todayCheckIns.map((c) => c.studentId),
    [todayCheckIns]
  );

  const handleRun1030Check = useCallback(
    async (triggeredBy: 'auto_1030_am' | 'manual_1030_demo') => {
      if (crossRefRoster.length === 0) {
        setErrorMsg(
          isOr
            ? 'ଯାଞ୍ଚ କରିବା ପାଇଁ କୌଣସି ପଞ୍ଜୀକୃତ ଛାତ୍ର ନାହାନ୍ତି।'
            : 'No registered students found to cross-reference.'
        );
        return;
      }

      setRunningCheck(true);
      setErrorMsg(null);
      try {
        const result = await run1030AbsenteeCheck({
          dateIso: todayIso,
          schoolName: 'Sahayata Hub Model High School',
          triggeredBy,
          registeredStudents: crossRefRoster,
          presentStudentIds: presentIds,
        });
        setLastCheckSummary(result);
        setRecords(result.records);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isOr
              ? '୧୦:୩୦ ଅନୁପସ୍ଥିତି ଯାଞ୍ଚ ବିଫଳ ହେଲା।'
              : 'Failed to run 10:30 AM absentee check.'
        );
      } finally {
        setRunningCheck(false);
      }
    },
    [crossRefRoster, isOr, presentIds, todayIso]
  );

  // Opt-in automatic trigger at exactly 10:30 AM IST (only when user explicitly arms the switch)
  useEffect(() => {
    if (!auto1030Armed || autoFiredForDate === todayIso) return;
    const isAtOrAfter1030 =
      istClock.hour > 10 || (istClock.hour === 10 && istClock.minute >= 30);
    if (isAtOrAfter1030 && crossRefRoster.length > 0 && !runningCheck) {
      setAutoFiredForDate(todayIso);
      void handleRun1030Check('auto_1030_am');
    }
  }, [
    auto1030Armed,
    autoFiredForDate,
    crossRefRoster.length,
    handleRun1030Check,
    istClock.hour,
    istClock.minute,
    runningCheck,
    todayIso,
  ]);

  const handleCopyLink = async (record: AbsenteeFollowUpRecord) => {
    const link = buildParentReasonLink(record.token);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(record.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === record.id ? null : curr)), 2200);
    } catch {
      setCopiedId(null);
    }
  };

  const handleVerifyFlagged = async (recordId: string) => {
    setVerifyingId(recordId);
    setErrorMsg(null);
    try {
      const note = reviewNotes[recordId]?.trim() || 'Verified by class teacher';
      const res = await verifyFlaggedAbsenteeRecord(recordId, note);
      setRecords((prev) => prev.map((r) => (r.id === recordId ? res.record : r)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to verify record.');
    } finally {
      setVerifyingId(null);
    }
  };

  const stats = useMemo(() => {
    const pending = records.filter((r) => r.status === 'PENDING_PARENT').length;
    const health = records.filter((r) => r.aiRouting?.category === 'Health').length;
    const bridge = records.filter(
      (r) =>
        r.aiRouting?.category === 'Agriculture' || r.aiRouting?.category === 'Festival'
    ).length;
    const flagged = records.filter((r) => r.flaggedForTeacherReview).length;
    return { total: records.length, pending, health, bridge, flagged };
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (filterStatus === 'ALL') return records;
    if (filterStatus === 'PENDING') return records.filter((r) => r.status === 'PENDING_PARENT');
    if (filterStatus === 'HEALTH') return records.filter((r) => r.aiRouting?.category === 'Health');
    if (filterStatus === 'BRIDGE')
      return records.filter(
        (r) => r.aiRouting?.category === 'Agriculture' || r.aiRouting?.category === 'Festival'
      );
    return records.filter((r) => r.flaggedForTeacherReview);
  }, [filterStatus, records]);

  return (
    <div className="space-y-5">
      {/* TOP CONTROL CARD: 10:30 AM AUTOMATED ABSENTEE TRIGGER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-700">
              <Sparkles className="w-4 h-4" />
              {isOr
                ? '୧୦:୩୦ AM ସ୍ୱୟଂଚାଳିତ ଅନୁପସ୍ଥିତି ଓ AI ଆକ୍ସନ୍ ରାଉଟର୍'
                : '10:30 AM Automated Absentee Trigger & AI Action Router'}
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">
              {isOr
                ? 'ଫେସ୍-ସ୍କାନ୍ କ୍ରସ୍-ରେଫରେନ୍ସ · ଅଭିଭାବକ ଲିଙ୍କ୍ · AI ସହାୟତା ରାଉଟିଂ'
                : 'Face-Scan Cross-Reference · No-Login Parent Links · AI Routing'}
            </h3>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              {isOr
                ? 'ସକାଳ ୧୦:୩୦ ରେ ସ୍ମାର୍ଟ ଗେଟ୍ ରେ ସ୍କାନ୍ କରିନଥିବା ଛାତ୍ରଙ୍କୁ ଅନୁପସ୍ଥିତ ଚିହ୍ନଟ କରି ଅଭିଭାବକଙ୍କୁ ସୁରକ୍ଷିତ ଲଗ୍-ଇନ୍ ବିହୀନ SMS ଓ App ଲିଙ୍କ୍ ପଠାନ୍ତୁ।'
                : 'Cross-references Smart Gate face-scan check-ins at 10:30 AM daily, marks non-scanned students Absent, generates secure no-login parent links, and routes Health, Agriculture/Festival, or Other responses automatically.'}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-mono font-bold">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>{istClock.label}</span>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={auto1030Armed}
                onChange={(e) => setAuto1030Armed(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-700"
              />
              <span>
                {isOr ? '୧୦:୩୦ AM ଅଟୋ-ଟ୍ରିଗର୍ ସକ୍ରିୟ କରନ୍ତୁ' : 'Arm Daily 10:30 AM Auto-Trigger'}
              </span>
            </label>
          </div>
        </div>

        {/* Roster Source Bar */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700 space-y-0.5">
            <p className="font-bold text-slate-900">
              {faceStudents.length > 0
                ? isOr
                  ? `ସ୍ମାର୍ଟ ଗେଟ୍ ପଞ୍ଜୀକୃତ ଛାତ୍ର: ${faceStudents.length} · ଆଜି ସ୍କାନ୍ ହୋଇଥିବା: ${todayCheckIns.length}`
                  : `Smart Gate Face Registry: ${faceStudents.length} students · Scanned Present today: ${todayCheckIns.length}`
                : isOr
                  ? `ମାଷ୍ଟର୍ ଶ୍ରେଣୀ ତାଲିକା (ବିକଳ୍ପ): ${crossRefRoster.length} ଛାତ୍ର · ସ୍କାନ୍ ହୋଇଥିବା: ${todayCheckIns.length}`
                  : `Using Master Class Roster fallback (${crossRefRoster.length} students) · Scanned Present: ${todayCheckIns.length}`}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOr
                ? 'ଯେଉଁ ଛାତ୍ରମାନେ ଆଜି ସ୍କାନ୍ କରିନାହାନ୍ତି, ସେମାନଙ୍କୁ ୧୦:୩୦ AM ଯାଞ୍ଚରେ ଅନୁପସ୍ଥିତ ଚିହ୍ନଟ କରାଯିବ।'
                : 'Students who have not scanned in at Smart Gate will be marked Absent and issued unique 48-hour no-login parent links.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {faceStudents.length === 0 && masterRosters.length > 0 && (
              <select
                value={selectedRosterId}
                onChange={(e) => setSelectedRosterId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
              >
                {masterRosters.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.className} {cls.section ? `- Sec ${cls.section}` : ''} ({cls.students.length})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => void handleRun1030Check('manual_1030_demo')}
              disabled={runningCheck}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white px-4 py-2.5 text-xs sm:text-sm font-bold transition shadow-sm cursor-pointer"
            >
              {runningCheck ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BellRing className="w-4 h-4" />
              )}
              <span>
                {isOr
                  ? '୧୦:୩୦ AM ଅନୁପସ୍ଥିତି ଯାଞ୍ଚ ଚଲାନ୍ତୁ'
                  : 'Run 10:30 AM Absentee Check & Notify Parents'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void refreshRecords()}
              disabled={loadingRecords}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 px-3 py-2.5 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
              <span>{isOr ? 'ରିଫ୍ରେସ୍' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {lastCheckSummary && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              {isOr
                ? `୧୦:୩୦ AM ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ (${lastCheckSummary.dateIso}): ମୋଟ ${lastCheckSummary.totalRosterChecked} · ଉପସ୍ଥିତ ${lastCheckSummary.presentCount} · ଅନୁପସ୍ଥିତ ${lastCheckSummary.absentCount} (ନୂତନ SMS/App ଲିଙ୍କ୍: ${lastCheckSummary.newlyMarkedCount})`
                : `10:30 AM Cross-Reference Complete (${lastCheckSummary.dateIso}): Checked ${lastCheckSummary.totalRosterChecked} · Present ${lastCheckSummary.presentCount} · Absent ${lastCheckSummary.absentCount} (${lastCheckSummary.newlyMarkedCount} new secure parent links created)`}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* KPI SUMMARY STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          {
            key: 'ALL' as const,
            label: isOr ? 'ମୋଟ ଅନୁପସ୍ଥିତ' : 'Total Absent',
            value: stats.total,
            cls: 'border-slate-200 bg-white text-slate-900',
          },
          {
            key: 'PENDING' as const,
            label: isOr ? 'ଅଭିଭାବକ ଅପେକ୍ଷାରେ' : 'Awaiting Parent',
            value: stats.pending,
            cls: 'border-amber-200 bg-amber-50/70 text-amber-950',
          },
          {
            key: 'HEALTH' as const,
            label: isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ (SMC/ASHA)' : 'Health (SMC/ASHA)',
            value: stats.health,
            cls: 'border-rose-200 bg-rose-50/70 text-rose-950',
          },
          {
            key: 'BRIDGE' as const,
            label: isOr ? 'ବ୍ରିଜ୍ ମଡ୍ୟୁଲ୍ (WhatsApp)' : 'Bridge Module',
            value: stats.bridge,
            cls: 'border-blue-200 bg-blue-50/70 text-blue-950',
          },
          {
            key: 'FLAGGED' as const,
            label: isOr ? 'ଶିକ୍ଷକ ଯାଞ୍ଚ ପାଇଁ' : 'Flagged Review',
            value: stats.flagged,
            cls: 'border-purple-200 bg-purple-50/70 text-purple-950',
          },
        ].map((item) => {
          const active = filterStatus === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterStatus(item.key)}
              className={`rounded-xl border p-3 text-left transition cursor-pointer ${item.cls} ${
                active ? 'ring-2 ring-indigo-600 shadow-sm' : 'hover:shadow-xs'
              }`}
            >
              <p className="text-[11px] font-bold opacity-80">{item.label}</p>
              <p className="text-2xl font-extrabold font-mono-tabular mt-0.5">{item.value}</p>
            </button>
          );
        })}
      </div>

      {/* ABSENTEE RECORDS & AI ROUTING CARDS */}
      {loadingRecords && records.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
          {isOr ? 'ଅନୁପସ୍ଥିତି ତଥ୍ୟ ଲୋଡ୍ ହେଉଛି...' : 'Loading absentee records...'}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-2">
          <UserX className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            {isOr
              ? 'ଏହି ଫିଲ୍ଟର୍ ପାଇଁ କୌଣସି ଅନୁପସ୍ଥିତ ଛାତ୍ର ନାହାନ୍ତି।'
              : 'No absentee records in this view yet.'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isOr
              ? 'ଉପରେ ଥିବା "୧୦:୩୦ AM ଅନୁପସ୍ଥିତି ଯାଞ୍ଚ ଚଲାନ୍ତୁ" ବଟନ୍ ଦବାଇ ସ୍ମାର୍ଟ ଗେଟ୍ କ୍ରସ୍-ରେଫରେନ୍ସ ଓ ଅଭିଭାବକ ଲିଙ୍କ୍ ଆରମ୍ଭ କରନ୍ତୁ।'
              : 'Click "Run 10:30 AM Absentee Check & Notify Parents" above to cross-reference today’s face-scan check-ins and generate secure no-login parent links.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredRecords.map((rec) => {
            const parentLink = buildParentReasonLink(rec.token);
            const smsHref = buildSmsHref(rec.smsMessage, rec.parentPhone);
            const waParentHref = buildWhatsAppHref(rec.smsMessage, rec.parentPhone);

            return (
              <div
                key={rec.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs space-y-3.5 ${
                  rec.flaggedForTeacherReview
                    ? 'border-purple-300 ring-1 ring-purple-200'
                    : rec.aiRouting?.category === 'Health'
                      ? 'border-rose-300'
                      : 'border-slate-200'
                }`}
              >
                {/* Row 1: Student Info + Status */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-extrabold text-slate-900">
                        {rec.studentName}
                      </h4>
                      <span className="text-xs font-semibold text-slate-600">
                        ({rec.className} · {isOr ? 'ରୋଲ୍' : 'Roll'} {rec.rollNo})
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        ID: {rec.studentId}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {rec.parentName ? `${isOr ? 'ଅଭିଭାବକ' : 'Parent'}: ${rec.parentName}` : ''}
                      {rec.parentPhone ? ` · ${rec.parentPhone}` : ''}
                      {' · '}
                      {isOr ? 'ଅନୁପସ୍ଥିତ ଚିହ୍ନିତ' : 'Marked Absent'}:{' '}
                      {new Date(rec.markedAbsentAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.status === 'PENDING_PARENT' && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold">
                        {isOr ? 'ଅଭିଭାବକ ଉତ୍ତର ଅପେକ୍ଷାରେ' : 'Pending Parent Reason'}
                      </span>
                    )}
                    {rec.aiRouting?.category === 'Health' && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 border border-rose-200 text-xs font-bold">
                        Health · SMC & ASHA Alert
                      </span>
                    )}
                    {(rec.aiRouting?.category === 'Agriculture' ||
                      rec.aiRouting?.category === 'Festival') && (
                      <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 border border-blue-200 text-xs font-bold">
                        {rec.aiRouting.category} · Bridge Module
                      </span>
                    )}
                    {rec.flaggedForTeacherReview && (
                      <span className="px-2.5 py-1 rounded-lg bg-purple-100 text-purple-900 border border-purple-200 text-xs font-bold">
                        Other · Flagged for Verification
                      </span>
                    )}
                    {rec.status === 'VERIFIED_BY_TEACHER' && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isOr ? 'ଶିକ୍ଷକ ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ' : 'Teacher Verified'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Row 2: Automated SMS / App Notification & No-Login Link Actions */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {isOr
                        ? 'ଅଭିଭାବକଙ୍କ ପାଇଁ ସୁରକ୍ଷିତ ଲଗ୍-ଇନ୍ ବିହୀନ ଲିଙ୍କ୍ (SMS & App)'
                        : 'Parent Notification & Secure No-Login Link (SMS + Parent App)'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewToken(rec.token)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>
                          {rec.status === 'PENDING_PARENT'
                            ? isOr
                              ? 'ଅଭିଭାବକ ଲିଙ୍କ୍ ଖୋଲନ୍ତୁ (Demo)'
                              : 'Open Parent Link (Demo)'
                            : isOr
                              ? 'ଅଭିଭାବକ ଉତ୍ତର ଦେଖନ୍ତୁ'
                              : 'View Parent Submission'}
                        </span>
                      </button>

                      <a
                        href={smsHref}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>SMS</span>
                      </a>

                      <a
                        href={waParentHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => void handleCopyLink(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        {copiedId === rec.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{isOr ? 'କପି ହେଲା' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ଲିଙ୍କ୍ କପି' : 'Copy Link'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 break-all">{parentLink}</p>
                </div>

                {/* Row 3: AI-Driven Action Routing Artifact */}
                {rec.healthOutreach && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-rose-900 font-extrabold text-xs uppercase">
                        <HeartPulse className="w-4 h-4" />
                        <span>
                          {isOr
                            ? 'ସ୍ୱୟଂଚାଳିତ ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା ଆଲର୍ଟ (SMC ଓ ASHA/ANM)'
                            : 'Automated Health Outreach Alert · SMC & Local Health Worker'}
                        </span>
                      </div>
                      <a
                        href={buildWhatsAppHref(rec.healthOutreach.alertMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold"
                      >
                        <Send className="w-3 h-3" />
                        <span>{isOr ? 'SMC / ASHA ଙ୍କୁ ପଠାନ୍ତୁ' : 'Alert SMC / ASHA'}</span>
                      </a>
                    </div>
                    <p className="text-xs text-rose-900 leading-relaxed">
                      {rec.healthOutreach.alertMessage}
                    </p>
                  </div>
                )}

                {rec.bridgeModule && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-blue-900 font-extrabold text-xs uppercase">
                        <BookOpen className="w-4 h-4" />
                        <span>
                          {rec.bridgeModule.title} ({rec.bridgeModule.subjectFocus})
                        </span>
                      </div>
                      <a
                        href={buildWhatsAppHref(
                          `${rec.bridgeModule.whatsappMessage}\n\nTasks:\n${rec.bridgeModule.homeTasks
                            .map((t, i) => `${i + 1}. ${t}`)
                            .join('\n')}`,
                          rec.parentPhone
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        <Send className="w-3 h-3" />
                        <span>
                          {isOr ? 'WhatsApp ରେ ବ୍ରିଜ୍ ମଡ୍ୟୁଲ୍ ପଠାନ୍ତୁ' : 'Send Bridge Module on WhatsApp'}
                        </span>
                      </a>
                    </div>
                    <p className="text-xs text-blue-900">{rec.bridgeModule.summary}</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-blue-950">
                      {rec.bridgeModule.homeTasks.map((task, idx) => (
                        <li key={idx}>{task}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {rec.parentSubmission?.selectedOption === 'Other' && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-purple-950 font-extrabold text-xs uppercase">
                      <ShieldAlert className="w-4 h-4" />
                      <span>
                        {rec.flaggedForTeacherReview
                          ? isOr
                            ? 'ଶିକ୍ଷକ ମାନବୀୟ ଯାଞ୍ଚ ପାଇଁ ଚିହ୍ନିତ (Other)'
                            : 'Flagged on Teacher Dashboard for Human Verification (Other)'
                          : isOr
                            ? 'ଶିକ୍ଷକଙ୍କ ଦ୍ୱାରା ଯାଞ୍ଚ ସମାପ୍ତ'
                            : 'Human Verification Completed'}
                      </span>
                    </div>
                    <p className="text-xs text-purple-900">
                      <strong>{isOr ? 'ଅଭିଭାବକଙ୍କ ବିବରଣୀ:' : 'Parent Note:'}</strong>{' '}
                      {rec.parentSubmission.otherText}
                    </p>
                    {rec.flaggedForTeacherReview ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={reviewNotes[rec.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [rec.id]: e.target.value }))
                          }
                          placeholder={
                            isOr
                              ? 'ଶିକ୍ଷକ ଯାଞ୍ଚ ନୋଟ୍ ଲେଖନ୍ତୁ (ଉଦାହରଣ: ଫୋନ୍ ରେ ନିଶ୍ଚିତ ହେଲା)...'
                              : 'Teacher verification note (e.g., Confirmed via call)...'
                          }
                          className="flex-1 min-w-[200px] rounded-lg border border-purple-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={verifyingId === rec.id}
                          onClick={() => void handleVerifyFlagged(rec.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
                        >
                          {verifyingId === rec.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ClipboardCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{isOr ? 'ଯାଞ୍ଚ ନିଶ୍ଚିତ କରନ୍ତୁ' : 'Mark Verified'}</span>
                        </button>
                      </div>
                    ) : (
                      rec.teacherReviewNote && (
                        <p className="text-xs text-emerald-800 font-semibold">
                          ✓ {rec.teacherReviewNote}
                        </p>
                      )
                    )}
                  </div>
                )}

                {/* Row 4: Exact Required JSON Output Preview */}
                {rec.aiRouting && (
                  <details className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 px-3.5 py-2.5">
                    <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-emerald-300 select-none">
                      {isOr
                        ? 'AI ଆକ୍ସନ୍ ରାଉଟର୍ JSON ଆଉଟପୁଟ୍ ଦେଖନ୍ତୁ'
                        : 'AI Action Router JSON Output'}
                    </summary>
                    <pre className="mt-2 text-[11px] font-mono whitespace-pre-wrap break-words text-emerald-200">
                      {JSON.stringify(rec.aiRouting, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* IN-APP ZERO-LOGIN PARENT REASON PORTAL DEMO MODAL */}
      {previewToken && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl my-auto">
            <ParentReasonPortal
              token={previewToken}
              lang={lang}
              embedded
              onClose={() => setPreviewToken(null)}
              onSubmitted={(updatedRecord) => {
                setRecords((prev) => {
                  const exists = prev.some((r) => r.id === updatedRecord.id);
                  return exists
                    ? prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
                    : [updatedRecord, ...prev];
                });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
