import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Copy,
  IdCard,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { AttendanceDailyRecord, Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  loadLocalUnifiedEvaluations,
  type UnifiedEvaluationResult,
} from '../../utils/evaluationSyncService';
import {
  loadReportCardState,
  type ParsedWorkbookData,
  type StudentResult,
} from '../../utils/reportCardEngine';
import {
  loadLocalHomeworkChecklists,
  type HomeworkChecklistRecord,
} from '../../utils/earlyInterventionEngine';
import { subscribeEcosystemSync } from '../../utils/schoolMasterSync';

const ATTENDANCE_RECORDS_KEY = 'sahayata_hub_attendance_records_v1';

interface ScopedAssignmentItem {
  id: string;
  schoolId: string;
  teacherId: string;
  studentId: string;
  grade: string;
  subject: string;
  title: string;
  dueDate: string;
  completed: boolean;
}

interface ScopedProgressData {
  attendancePercent: number;
  updatedAt: string;
}

interface StudentProgressCardProps {
  lang: Language;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeToken(value: string | undefined | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function extractClassNum(value: string | undefined | null): string {
  const m = String(value || '').match(/\d+/);
  return m ? m[0] : normalizeToken(value);
}

function readStoredAttendanceRecords(): AttendanceDailyRecord[] {
  try {
    const raw = localStorage.getItem(ATTENDANCE_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AttendanceDailyRecord[]) : [];
  } catch {
    return [];
  }
}

export function StudentProgressCard({ lang }: StudentProgressCardProps) {
  const isOr = lang === 'or';
  const isHi = lang === 'hi';
  const { apiFetch, activeStudent, session } = useAuthRbac();

  const [progress, setProgress] = useState<ScopedProgressData | null>(null);
  const [assignments, setAssignments] = useState<ScopedAssignmentItem[]>([]);
  const [unifiedEvals, setUnifiedEvals] = useState<UnifiedEvaluationResult[]>(() =>
    loadLocalUnifiedEvaluations(activeStudent.schoolId || undefined)
  );
  const [reportCardData, setReportCardData] = useState<ParsedWorkbookData | null>(() =>
    loadReportCardState()
  );
  const [homeworkChecklists, setHomeworkChecklists] = useState<HomeworkChecklistRecord[]>(() =>
    loadLocalHomeworkChecklists()
  );
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceDailyRecord[]>(() =>
    readStoredAttendanceRecords()
  );
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const todayIso = getTodayIso();
  const hasStudentId = Boolean(activeStudent.studentId && activeStudent.studentId.trim());
  const displayName =
    activeStudent.fullName?.trim() ||
    session?.displayName?.trim() ||
    (isOr
      ? 'ଛାତ୍ର ଆଇଡି ନିର୍ଦ୍ଧାରିତ ହୋଇନାହିଁ'
      : isHi
      ? 'छात्र आईडी असाइन नहीं है'
      : 'No Student Profile Assigned');

  const refreshLocalStores = useCallback(() => {
    setUnifiedEvals(loadLocalUnifiedEvaluations(activeStudent.schoolId || undefined));
    setReportCardData(loadReportCardState());
    setHomeworkChecklists(loadLocalHomeworkChecklists());
    setAttendanceRecords(readStoredAttendanceRecords());
  }, [activeStudent.schoolId]);

  useEffect(() => {
    refreshLocalStores();
    const onAttUpdate = () => setAttendanceRecords(readStoredAttendanceRecords());
    const onEvalUpdate = () => refreshLocalStores();
    window.addEventListener('sahayata-attendance-updated', onAttUpdate);
    window.addEventListener('storage', onEvalUpdate);
    const unsub = subscribeEcosystemSync(
      ['omr', 'subjective', 'reportcard', 'attendance', 'roster'],
      refreshLocalStores
    );
    return () => {
      window.removeEventListener('sahayata-attendance-updated', onAttUpdate);
      window.removeEventListener('storage', onEvalUpdate);
      unsub();
    };
  }, [refreshLocalStores]);

  useEffect(() => {
    if (!hasStudentId) {
      setProgress(null);
      setAssignments([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const sid = encodeURIComponent(activeStudent.studentId);
        const [pResp, aResp] = await Promise.all([
          apiFetch(`/api/hierarchy/student-progress?studentId=${sid}`),
          apiFetch(`/api/hierarchy/student-assignments?studentId=${sid}`),
        ]);
        if (!cancelled) {
          if (pResp.ok) {
            const pData = (await pResp.json()) as { progress?: ScopedProgressData };
            setProgress(pData.progress ?? null);
          } else {
            setProgress(null);
          }
          if (aResp.ok) {
            const aData = (await aResp.json()) as { assignments?: ScopedAssignmentItem[] };
            setAssignments(Array.isArray(aData.assignments) ? aData.assignments : []);
          } else {
            setAssignments([]);
          }
        }
      } catch {
        if (!cancelled) {
          setProgress(null);
          setAssignments([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, activeStudent.studentId, hasStudentId]);

  const handleCopyId = () => {
    if (!hasStudentId) return;
    try {
      void navigator.clipboard.writeText(activeStudent.studentId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  // Match helpers scoped strictly to the logged-in student
  const studentIdKey = normalizeToken(activeStudent.studentId);
  const studentRollKey = normalizeToken(activeStudent.rollNumber);
  const studentNameKey = normalizeToken(activeStudent.fullName);
  const studentClassNum = extractClassNum(activeStudent.grade);

  const matchesStudentIdentity = useCallback(
    (candidate: {
      uid?: string;
      userId?: string;
      roll?: string;
      name?: string;
      classLabel?: string;
    }) => {
      if (studentIdKey && candidate.uid && normalizeToken(candidate.uid) === studentIdKey) {
        return true;
      }
      if (studentIdKey && candidate.userId && normalizeToken(candidate.userId) === studentIdKey) {
        return true;
      }
      const sameClass =
        !studentClassNum ||
        !candidate.classLabel ||
        extractClassNum(candidate.classLabel) === studentClassNum;
      if (
        sameClass &&
        studentRollKey &&
        candidate.roll &&
        normalizeToken(candidate.roll) === studentRollKey
      ) {
        return true;
      }
      if (
        sameClass &&
        studentNameKey &&
        candidate.name &&
        normalizeToken(candidate.name) === studentNameKey
      ) {
        return true;
      }
      return false;
    },
    [studentClassNum, studentIdKey, studentNameKey, studentRollKey]
  );

  // (a) Exam Results & Progress Card
  const studentEvaluations = useMemo(() => {
    if (!hasStudentId) return [];
    return unifiedEvals
      .filter((ev) =>
        matchesStudentIdentity({
          uid: ev.studentUid,
          userId: ev.userId,
          roll: ev.rollNo,
          name: ev.studentName,
          classLabel: ev.class,
        })
      )
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [hasStudentId, matchesStudentIdentity, unifiedEvals]);

  const matchedProgressCard = useMemo<StudentResult | null>(() => {
    if (!hasStudentId || !reportCardData?.students?.length) return null;
    return (
      reportCardData.students.find((row) =>
        matchesStudentIdentity({
          roll: row.rollNo,
          name: row.name,
          classLabel: row.classDiv,
        })
      ) ?? null
    );
  }, [hasStudentId, matchesStudentIdentity, reportCardData]);

  // (b) Today's Homework (scoped to today from server assignments + teacher homework checklists)
  const todaysHomework = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subject: string;
      status: string;
      source: 'assignment' | 'checklist';
    }> = [];

    for (const a of assignments) {
      if (a.dueDate === todayIso) {
        items.push({
          id: `asg-${a.id}`,
          title: a.title,
          subject: a.subject,
          status: a.completed ? (isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Completed') : isOr ? 'ବାକି' : 'Pending',
          source: 'assignment',
        });
      }
    }

    for (const hw of homeworkChecklists) {
      const dueMatchesToday = hw.dueDate === todayIso || (hw.updatedAt || '').slice(0, 10) === todayIso;
      const classMatches =
        !studentClassNum || extractClassNum(hw.classLabel) === studentClassNum;
      if (!dueMatchesToday || !classMatches) continue;

      const entry = hw.entries?.find((e) =>
        matchesStudentIdentity({
          uid: e.studentId,
          roll: e.rollNumber,
          name: e.studentName,
          classLabel: hw.classLabel,
        })
      );

      items.push({
        id: `hw-${hw.id}`,
        title: hw.assignmentTitle || hw.chapterName || hw.subject,
        subject: hw.subject,
        status: entry
          ? entry.status
          : isOr
          ? 'ପ୍ରଦତ୍ତ'
          : 'Assigned',
        source: 'checklist',
      });
    }

    return items;
  }, [assignments, homeworkChecklists, isOr, matchesStudentIdentity, studentClassNum, todayIso]);

  // (c) Attendance Summary — ONLY Total Attendance and Attendance Percentage
  const attendanceSummary = useMemo(() => {
    let totalDays = 0;
    let presentDays = 0;

    if (hasStudentId && attendanceRecords.length > 0) {
      const seenDates = new Set<string>();
      const sorted = [...attendanceRecords].sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || '')
      );
      for (const rec of sorted) {
        if (seenDates.has(rec.date)) continue;
        const entry = rec.entries?.find((e) =>
          matchesStudentIdentity({
            uid: e.studentId,
            roll: e.rollNumber,
            name: e.studentName,
            classLabel: rec.grade,
          })
        );
        if (!entry) continue;
        seenDates.add(rec.date);
        totalDays += 1;
        if (entry.status === 'PRESENT' || entry.status === 'LATE') {
          presentDays += 1;
        }
      }
    }

    if (totalDays > 0) {
      return {
        hasData: true,
        presentDays,
        totalDays,
        percentage: Math.round((presentDays / totalDays) * 100),
      };
    }

    if (progress && progress.updatedAt && progress.attendancePercent > 0) {
      return {
        hasData: true,
        presentDays: null as number | null,
        totalDays: null as number | null,
        percentage: Math.round(progress.attendancePercent),
      };
    }

    return {
      hasData: false,
      presentDays: 0,
      totalDays: 0,
      percentage: 0,
    };
  }, [attendanceRecords, hasStudentId, matchesStudentIdentity, progress]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      {/* Digital Student ID Header */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-900 to-slate-900 text-white p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0">
            <IdCard className="w-6 h-6 text-emerald-200" />
          </span>
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {isOr
                ? 'ଡିଜିଟାଲ୍ ଛାତ୍ର ପରିଚୟ ପତ୍ର'
                : isHi
                ? 'सत्यापित छात्र पहचान पत्र'
                : 'Verified Student ID Card'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{displayName}</h2>
            <p className="text-xs text-slate-200">
              {hasStudentId
                ? [
                    activeStudent.grade,
                    activeStudent.section ? `Section ${activeStudent.section}` : '',
                    activeStudent.rollNumber ? `Roll ${activeStudent.rollNumber}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || (isOr ? 'ଶ୍ରେଣୀ ଅପେକ୍ଷାରେ' : 'Class not assigned yet')
                : isOr
                ? 'ଆଡମିନ୍‌ଙ୍କ ଦ୍ୱାରା ଛାତ୍ର ଆଇଡି ପ୍ରଦାନ ପରେ ଏଠାରେ ବିବରଣୀ ଦେଖାଯିବ'
                : isHi
                ? 'एडमिन द्वारा छात्र आईडी जारी करने के बाद विवरण यहाँ दिखेगा'
                : 'Details appear once your school Admin provisions your Student ID'}
            </p>
          </div>
        </div>

        {hasStudentId ? (
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3.5 py-2 text-xs font-mono font-bold text-white cursor-pointer"
          >
            <span>{copied ? (isOr ? 'କପି ହେଲା!' : 'Copied!') : activeStudent.studentId}</span>
            <Copy className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="inline-flex items-center rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs font-semibold text-slate-200">
            {isOr ? 'ଆଇଡି ନାହିଁ' : isHi ? 'आईडी नहीं' : 'No ID Assigned'}
          </span>
        )}
      </div>

      {/* Multi-Tenant Isolation Chain */}
      <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
        <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
        <span className="font-bold text-emerald-950">
          {isOr ? 'ଡାଟା ସୀମା:' : isHi ? 'डेटा स्कोप:' : 'Tenant Link Chain:'}
        </span>
        <span className="font-mono font-semibold text-slate-800">
          {activeStudent.schoolId || '—'}
        </span>
        <span className="text-emerald-600">→</span>
        <span className="font-mono font-semibold text-slate-800">
          {activeStudent.teacherId || '—'}
        </span>
        <span className="text-emerald-600">→</span>
        <span className="font-mono font-bold text-emerald-900">
          {activeStudent.studentId || '—'}
        </span>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
          <span>
            {isOr ? 'ଲୋଡ୍ ହେଉଛି...' : isHi ? 'लोड हो रहा है...' : 'Loading student records...'}
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* a) Exam Results & Progress Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <Award className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {isOr
                    ? 'ପରୀକ୍ଷା ଫଳାଫଳ ଓ ପ୍ରଗତି କାର୍ଡ'
                    : isHi
                    ? 'परीक्षा परिणाम और प्रगति कार्ड'
                    : 'Exam Results & Progress Card'}
                </span>
              </div>
              {matchedProgressCard && (
                <span className="rounded-md bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-bold font-mono-tabular">
                  {matchedProgressCard.finalGrade} · {matchedProgressCard.finalPercent.toFixed(1)}%
                </span>
              )}
            </div>

            {matchedProgressCard && (
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">
                    {isOr ? 'ମୋଟ ନମ୍ବର' : 'Final Total'}
                  </span>
                  <span className="font-mono-tabular font-extrabold text-slate-950 text-sm">
                    {matchedProgressCard.finalTotal}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    {isOr ? 'ପ୍ରତିଶତ' : 'Percentage'}
                  </span>
                  <span className="font-mono-tabular font-extrabold text-emerald-800 text-sm">
                    {matchedProgressCard.finalPercent.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{isOr ? 'ଗ୍ରେଡ୍ / ର‍୍ୟାଙ୍କ' : 'Grade / Rank'}</span>
                  <span className="font-mono-tabular font-extrabold text-slate-950 text-sm">
                    {matchedProgressCard.finalGrade}
                    {matchedProgressCard.rank > 0 ? ` · #${matchedProgressCard.rank}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{isOr ? 'ସ୍ଥିତି' : 'Result'}</span>
                  <span
                    className={`font-extrabold text-sm ${
                      matchedProgressCard.isPass ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {matchedProgressCard.isPass
                      ? isOr
                        ? 'ଉତ୍ତୀର୍ଣ୍ଣ'
                        : 'Pass'
                      : isOr
                      ? 'ପୁନଃଚେଷ୍ଟା'
                      : 'Needs Support'}
                  </span>
                </div>
              </div>
            )}

            {studentEvaluations.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-2 px-3">{isOr ? 'ପରୀକ୍ଷା' : 'Exam'}</th>
                      <th className="py-2 px-3">{isOr ? 'ବିଷୟ' : 'Subject'}</th>
                      <th className="py-2 px-3">{isOr ? 'ପ୍ରକାର' : 'Type'}</th>
                      <th className="py-2 px-3 text-right">{isOr ? 'ନମ୍ବର' : 'Marks'}</th>
                      <th className="py-2 px-3 text-right">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentEvaluations.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{ev.examTitle}</td>
                        <td className="py-2 px-3 text-slate-700">{ev.subject}</td>
                        <td className="py-2 px-3">
                          <span className="rounded bg-slate-100 text-slate-700 px-1.5 py-0.5 text-[10px] font-bold">
                            {ev.type}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold text-slate-900">
                          {ev.marksObtained} / {ev.maxMarks}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold text-emerald-800">
                          {Math.round(ev.percentage)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : !matchedProgressCard ? (
              <p className="text-xs text-slate-500 bg-white rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center">
                {isOr
                  ? 'ଶିକ୍ଷକ OMR କିମ୍ବା ପରୀକ୍ଷା ଫଳାଫଳ ସିଙ୍କ୍ କଲେ ଏଠାରେ ଦେଖାଯିବ।'
                  : 'Exam marks and progress cards appear here once synced by your teacher.'}
              </p>
            ) : null}
          </div>

          {/* b) Today's Homework */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <BookOpen className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>
                  {isOr ? 'ଆଜିର ଗୃହକାର୍ଯ୍ୟ' : isHi ? 'आज का गृहकार्य' : "Today's Homework"}
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-slate-500">{todayIso}</span>
            </div>

            {todaysHomework.length === 0 ? (
              <p className="text-xs text-slate-500 bg-white rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center">
                {isOr ? 'ଆଜି ପାଇଁ କୌଣସି ଗୃହକାର୍ଯ୍ୟ ନାହିଁ।' : 'No homework assigned for today.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {todaysHomework.map((hw) => (
                  <div
                    key={hw.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-950 truncate">{hw.title}</p>
                      <p className="text-slate-500">{hw.subject}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 text-slate-700 px-2 py-1 text-[11px] font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                      {hw.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* c) Attendance Summary — ONLY Total Attendance and Attendance Percentage */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950 border-b border-slate-200 pb-2.5">
              <CalendarCheck2 className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                {isOr ? 'ଉପସ୍ଥାନ ସାରାଂଶ' : isHi ? 'उपस्थिति सारांश' : 'Attendance Summary'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ମୋଟ ଉପସ୍ଥାନ' : isHi ? 'कुल उपस्थिति' : 'Total Attendance'}
                </p>
                <p className="text-2xl font-extrabold font-mono-tabular text-slate-950">
                  {attendanceSummary.hasData && attendanceSummary.totalDays !== null
                    ? `${attendanceSummary.presentDays} / ${attendanceSummary.totalDays}`
                    : attendanceSummary.hasData
                    ? '—'
                    : '0 / 0'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr
                    ? 'ଉପସ୍ଥାନ ପ୍ରତିଶତ'
                    : isHi
                    ? 'उपस्थिति प्रतिशत'
                    : 'Attendance Percentage'}
                </p>
                <p className="text-2xl font-extrabold font-mono-tabular text-emerald-800">
                  {attendanceSummary.hasData ? `${attendanceSummary.percentage}%` : '0%'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
