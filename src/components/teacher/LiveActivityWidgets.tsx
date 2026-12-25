import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Megaphone,
  UserCheck,
  UtensilsCrossed,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  getActiveWorkingDayId,
  getTodayLocalIso,
  loadActiveTimetableBundle,
  subscribeClassroomHubEvents,
} from '../../utils/classroomHubEngine';
import {
  computeDailyAdjustments,
  formatTime12h,
  getPeriodEventsForProfile,
  getProfileForDay,
  parseTimeToMinutes,
  type AdjustmentEntry,
} from '../../utils/timetableEngine';
import {
  MDM_UPDATED_EVENT,
  SMART_GATE_UPDATED_EVENT,
  loadRegisteredStudents,
  loadSmartGateMdmSyncMeta,
  loadTodayCheckIns,
} from '../../utils/smartGateEngine';
import {
  computeMdmFull,
  getConfiguredMdmSections,
  getEnabledSections,
  getMenuForDayOfWeek,
  getTotalEnrolment,
  loadMdmState,
} from '../../utils/mdmEngine';
import {
  fetchSchoolCirculars,
  type SchoolCircular,
} from '../../utils/absenteeEcosystemClient';
import { subscribeEcosystemSync } from '../../utils/schoolMasterSync';

export type LiveWidgetToolTarget =
  | 'timetable'
  | 'adjustment'
  | 'mdm'
  | 'circulars'
  | 'panchapadi';

interface LiveActivityWidgetsProps {
  lang: Language;
  onOpenTool: (tool: LiveWidgetToolTarget) => void;
}

const TEACHER_STORAGE_KEY = 'sahayata_live_widget_teacher_id_v1';

export function LiveActivityWidgets({ lang, onOpenTool }: LiveActivityWidgetsProps) {
  const isOr = lang === 'or';
  const { teacherId: authTeacherId } = useAuthRbac();

  const [now, setNow] = useState(() => new Date());
  const [timetableBundle, setTimetableBundle] = useState(() => loadActiveTimetableBundle());
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => {
    try {
      return localStorage.getItem(TEACHER_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [mdmState, setMdmState] = useState(() => loadMdmState());
  const [checkIns, setCheckIns] = useState(() => loadTodayCheckIns(getTodayLocalIso()));
  const [registeredStudents, setRegisteredStudents] = useState(() => loadRegisteredStudents());
  const [syncMeta, setSyncMeta] = useState(() => loadSmartGateMdmSyncMeta());
  const [circulars, setCirculars] = useState<SchoolCircular[]>([]);
  const [circularsLoaded, setCircularsLoaded] = useState(false);

  const refreshLocalStores = useCallback(() => {
    const today = getTodayLocalIso();
    setTimetableBundle(loadActiveTimetableBundle());
    setMdmState(loadMdmState());
    setCheckIns(loadTodayCheckIns(today));
    setRegisteredStudents(loadRegisteredStudents());
    setSyncMeta(loadSmartGateMdmSyncMeta());
  }, []);

  const refreshRemoteFeeds = useCallback(async () => {
    try {
      const res = await fetchSchoolCirculars();
      setCirculars(Array.isArray(res.circulars) ? res.circulars : []);
    } catch {
      // Keep last known circulars when offline
    } finally {
      setCircularsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refreshRemoteFeeds();
    const unsubClassroom = subscribeClassroomHubEvents(refreshLocalStores);
    const onMdmUpdate = () => refreshLocalStores();
    window.addEventListener(MDM_UPDATED_EVENT, onMdmUpdate);
    window.addEventListener(SMART_GATE_UPDATED_EVENT, onMdmUpdate);

    const unsubEcosystem = subscribeEcosystemSync(
      ['roster', 'attendance', 'omr', 'subjective', 'timetable', 'mdm', 'circulars'],
      () => {
        refreshLocalStores();
      }
    );

    const clockId = window.setInterval(() => {
      setNow(new Date());
    }, 30000);

    const feedId = window.setInterval(() => {
      void refreshRemoteFeeds();
    }, 60000);

    return () => {
      unsubClassroom();
      unsubEcosystem();
      window.removeEventListener(MDM_UPDATED_EVENT, onMdmUpdate);
      window.removeEventListener(SMART_GATE_UPDATED_EVENT, onMdmUpdate);
      window.clearInterval(clockId);
      window.clearInterval(feedId);
    };
  }, [refreshLocalStores, refreshRemoteFeeds]);

  const handleTeacherChange = (nextId: string) => {
    setSelectedTeacherId(nextId);
    try {
      localStorage.setItem(TEACHER_STORAGE_KEY, nextId);
    } catch {
      // Ignore storage quota errors
    }
  };

  // 1. Schedule & Substitutions (live for today)
  const scheduleSummary = useMemo(() => {
    const { config, timetable, adjustments: savedAdj } = timetableBundle;
    const todayDay = getActiveWorkingDayId(config);
    const todayIso = getTodayLocalIso();
    const profile = getProfileForDay(config, todayDay);
    const periodEvents = getPeriodEventsForProfile(profile);
    const teachers = config.teachers;

    const matchedTeacher =
      teachers.find((t) => t.id === selectedTeacherId) ||
      teachers.find((t) => t.id === authTeacherId || t.name.toLowerCase() === (authTeacherId || '').toLowerCase()) ||
      teachers[0] ||
      null;

    const dayAdjustments: AdjustmentEntry[] =
      savedAdj && savedAdj.dateIso === todayIso && savedAdj.day === todayDay
        ? savedAdj.adjustments.length > 0
          ? savedAdj.adjustments
          : computeDailyAdjustments(
              timetable,
              teachers,
              todayDay,
              savedAdj.absentIds,
              savedAdj.manualOverrides
            )
        : [];

    const nowMins = now.getHours() * 60 + now.getMinutes();

    const allocatedPeriods = matchedTeacher
      ? (timetable.teacherGrid[matchedTeacher.id]?.[todayDay] ?? [])
          .map((cell, idx) => {
            if (!cell) return null;
            const ev = periodEvents[idx];
            const startMin = ev ? parseTimeToMinutes(ev.startTime) : -1;
            const endMin = ev ? parseTimeToMinutes(ev.endTime) : -1;
            const isCurrent = startMin >= 0 && endMin > startMin && nowMins >= startMin && nowMins < endMin;
            const isNext = !isCurrent && startMin > nowMins;
            return {
              periodNumber: idx + 1,
              className: cell.className,
              subject: cell.subject,
              timeRange: ev ? `${formatTime12h(ev.startTime)}–${formatTime12h(ev.endTime)}` : `P${idx + 1}`,
              isCurrent,
              isNext,
              isSubstitute: false,
              absentTeacherName: undefined as string | undefined,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [];

    const assignedSubs = matchedTeacher
      ? dayAdjustments
          .filter((adj) => adj.assignedSubstituteId === matchedTeacher.id)
          .map((adj) => {
            const ev = periodEvents[adj.periodIndex];
            const startMin = ev ? parseTimeToMinutes(ev.startTime) : -1;
            const endMin = ev ? parseTimeToMinutes(ev.endTime) : -1;
            const isCurrent = startMin >= 0 && endMin > startMin && nowMins >= startMin && nowMins < endMin;
            return {
              periodNumber: adj.periodIndex + 1,
              className: adj.className,
              subject: adj.subject,
              timeRange: ev
                ? `${formatTime12h(ev.startTime)}–${formatTime12h(ev.endTime)}`
                : `P${adj.periodIndex + 1}`,
              isCurrent,
              isNext: !isCurrent && startMin > nowMins,
              isSubstitute: true,
              absentTeacherName: adj.absentTeacherName,
            };
          })
      : [];

    const combinedToday = [...allocatedPeriods, ...assignedSubs].sort(
      (a, b) => a.periodNumber - b.periodNumber
    );

    const currentPeriod =
      combinedToday.find((p) => p.isCurrent) ||
      combinedToday.find((p) => p.isNext) ||
      combinedToday[0] ||
      null;

    return {
      teachers,
      activeTeacher: matchedTeacher,
      combinedToday,
      assignedSubsCount: assignedSubs.length,
      totalSchoolSubs: dayAdjustments.length,
      currentPeriod,
      isCurrentLive: Boolean(currentPeriod?.isCurrent),
    };
  }, [timetableBundle, selectedTeacherId, authTeacherId, now]);

  // 2. Real-time Attendance (Class-wise + Total Daily)
  const attendanceSummary = useMemo(() => {
    const todayIso = getTodayLocalIso();
    const classMap = new Map<string, { present: number; enrolled: number }>();

    for (const s of registeredStudents) {
      const cls = (s.className || 'General').trim();
      const prev = classMap.get(cls) || { present: 0, enrolled: 0 };
      prev.enrolled += 1;
      classMap.set(cls, prev);
    }

    for (const c of checkIns) {
      const cls = (c.className || 'General').trim();
      const prev = classMap.get(cls) || { present: 0, enrolled: 0 };
      prev.present += 1;
      if (prev.enrolled < prev.present) prev.enrolled = prev.present;
      classMap.set(cls, prev);
    }

    const classBreakdown = Array.from(classMap.entries())
      .map(([className, counts]) => ({ className, ...counts }))
      .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));

    // Fallback to MDM today's section counts if check-in roster is empty
    const todayMdmRow = mdmState.days.find((d) => d.date === todayIso);
    const enabledSecs = getEnabledSections(mdmState);
    const sectionBreakdown = enabledSecs.map((sec) => ({
      id: sec.id,
      label: isOr ? sec.labelOr : sec.shortEn,
      present: todayMdmRow && !todayMdmRow.isHoliday && todayMdmRow.dayOfWeek !== 0
        ? todayMdmRow.attendance[sec.id] ?? 0
        : 0,
    }));

    const checkInTotal = checkIns.length;
    const mdmSectionTotal = sectionBreakdown.reduce((sum, s) => sum + s.present, 0);
    const syncMetaTotal =
      syncMeta && syncMeta.active && syncMeta.dateIso === todayIso ? syncMeta.totalPresent : 0;

    const totalPresent = Math.max(checkInTotal, syncMetaTotal, mdmSectionTotal);
    const totalEnrolled =
      registeredStudents.length > 0
        ? registeredStudents.length
        : enabledSecs.reduce(
            (sum, sec) => sum + getTotalEnrolment(mdmState.enrolment[sec.id]),
            0
          );

    return {
      totalPresent,
      totalEnrolled,
      classBreakdown,
      sectionBreakdown,
      usingClassBreakdown: classBreakdown.length > 0 && checkInTotal > 0,
      lastSyncedAt: syncMeta && syncMeta.active && syncMeta.dateIso === todayIso ? syncMeta.lastSyncedAt : null,
    };
  }, [checkIns, registeredStudents, mdmState, syncMeta, isOr]);

  // 3. Real-time MDM Ration Requirements for Today
  const mdmToday = useMemo(() => {
    const computed = computeMdmFull(mdmState);
    const enabledSecs = getConfiguredMdmSections(mdmState);
    const todayIso = getTodayLocalIso();
    let dayIndex = mdmState.days.findIndex((d) => d.date === todayIso);
    if (dayIndex < 0) dayIndex = 0;
    const dayRow = mdmState.days[dayIndex];
    const dow = dayRow?.dayOfWeek ?? new Date().getDay();
    const isHoliday = Boolean(dayRow?.isHoliday || dow === 0);
    const menu = getMenuForDayOfWeek(dow, isHoliday);

    const totals = enabledSecs.reduce(
      (acc, sec) => {
        const d = computed.bySection[sec.id].dailyRows[dayIndex];
        if (!d) return acc;
        acc.present += d.present;
        acc.riceKg += d.riceKg;
        acc.dalKg += d.dalKg;
        acc.soyaKg += d.soyaKg;
        acc.oilLitre += d.oilLitre;
        acc.vegKg += d.vegKg;
        acc.eggsCount += d.eggsCount;
        acc.laddooCount += d.laddooCount;
        acc.totalCookingCost += d.totalCookingCost;
        return acc;
      },
      {
        present: 0,
        riceKg: 0,
        dalKg: 0,
        soyaKg: 0,
        oilLitre: 0,
        vegKg: 0,
        eggsCount: 0,
        laddooCount: 0,
        totalCookingCost: 0,
      }
    );

    return {
      isHoliday,
      isSunday: dow === 0,
      menuLabel: isOr ? menu.labelOr : menu.labelEn,
      ...totals,
    };
  }, [mdmState, isOr]);

  // 4. Active Notices & Circulars
  const activeCirculars = useMemo(() => {
    const sorted = [...circulars].sort((a, b) => {
      if (a.priority === 'Urgent' && b.priority !== 'Urgent') return -1;
      if (b.priority === 'Urgent' && a.priority !== 'Urgent') return 1;
      return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
    });
    return {
      items: sorted.slice(0, 3),
      totalCount: circulars.length,
      urgentCount: circulars.filter((c) => c.priority === 'Urgent').length,
    };
  }, [circulars]);

  return (
    <section
      aria-label={isOr ? 'ଲାଇଭ୍ ଆକ୍ଟିଭିଟି ୱିଜେଟ୍ସ' : 'Live Activity Widgets'}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
          <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
            {isOr ? 'ଲାଇଭ୍ ଆକ୍ଟିଭିଟି ୱିଜେଟ୍ସ' : 'Live Activity Widgets'}
          </h3>
        </div>
        {scheduleSummary.teachers.length > 0 && (
          <select
            aria-label={isOr ? 'ଶିକ୍ଷକ ବାଛନ୍ତୁ' : 'Select Teacher Schedule'}
            value={scheduleSummary.activeTeacher?.id || ''}
            onChange={(e) => handleTeacherChange(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 max-w-[200px] truncate cursor-pointer"
          >
            {scheduleSummary.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
        {/* 1. SCHEDULE & SUBSTITUTIONS WIDGET */}
        <article className="rounded-2xl border border-cyan-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-cyan-700 text-white inline-flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-950 leading-tight">
                    {isOr ? 'ସମୟସାରଣୀ ଓ ବଦଳି' : 'Schedule & Substitutions'}
                  </h4>
                  <p className="text-[11px] font-medium text-slate-500">
                    {scheduleSummary.activeTeacher?.name || (isOr ? 'ଆଜିର ତାଲିକା' : "Today's allocation")}
                  </p>
                </div>
              </div>
              {scheduleSummary.assignedSubsCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-900 border border-orange-200 text-[11px] font-extrabold font-mono-tabular whitespace-nowrap">
                  +{scheduleSummary.assignedSubsCount} {isOr ? 'ବଦଳି' : 'Sub'}
                </span>
              )}
            </div>

            {scheduleSummary.combinedToday.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                {isOr
                  ? 'ଆଜି ପାଇଁ କୌଣସି ପିରିୟଡ୍ ଆବଣ୍ଟିତ ହୋଇନାହିଁ।'
                  : 'No periods allocated for today.'}
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-[164px] overflow-y-auto pr-0.5">
                {scheduleSummary.combinedToday.map((p, idx) => (
                  <li
                    key={`${p.periodNumber}-${p.className}-${p.isSubstitute ? 'sub' : 'reg'}-${idx}`}
                    className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                      p.isSubstitute
                        ? 'border-orange-300 bg-orange-50/80 text-orange-950'
                        : p.isCurrent
                        ? 'border-cyan-400 bg-cyan-50 text-cyan-950'
                        : 'border-slate-200 bg-slate-50/70 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono-tabular font-extrabold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] shrink-0">
                        P{p.periodNumber}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {p.subject} · {p.className}
                        </p>
                        {p.isSubstitute && (
                          <p className="text-[10px] font-semibold text-orange-800 truncate">
                            {isOr
                              ? `ବଦଳି (${p.absentTeacherName})`
                              : `Sub for ${p.absentTeacherName}`}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono-tabular font-semibold text-slate-500 shrink-0">
                      {p.isCurrent ? (isOr ? 'ଚାଲୁଅଛି' : 'NOW') : p.timeRange.split('–')[0]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onOpenTool('timetable')}
              className="inline-flex items-center gap-1 text-xs font-bold text-cyan-800 hover:underline cursor-pointer"
            >
              <span>{isOr ? 'ସମୟସାରଣୀ' : 'Timetable'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('adjustment')}
              className="inline-flex items-center gap-1 text-xs font-bold text-orange-700 hover:underline cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>
                {isOr
                  ? `ବଦଳି (${scheduleSummary.totalSchoolSubs})`
                  : `Substitutions (${scheduleSummary.totalSchoolSubs})`}
              </span>
            </button>
          </div>
        </article>

        {/* 2. ATTENDANCE WIDGET (Class-wise & Total Daily) */}
        <article className="rounded-2xl border border-teal-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-teal-600 text-white inline-flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-950 leading-tight">
                    {isOr ? 'ଦୈନିକ ଉପସ୍ଥାନ' : 'Daily Attendance'}
                  </h4>
                  <p className="text-[11px] font-medium text-slate-500">
                    {attendanceSummary.lastSyncedAt
                      ? isOr
                        ? `ସିଙ୍କ୍: ${attendanceSummary.lastSyncedAt}`
                        : `Synced ${attendanceSummary.lastSyncedAt}`
                      : isOr
                      ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ ଓ ମୋଟ'
                      : 'Class-wise & total'}
                  </p>
                </div>
              </div>
              <div className="text-right font-mono-tabular">
                <span className="text-lg font-extrabold text-teal-800">
                  {attendanceSummary.totalPresent}
                </span>
                {attendanceSummary.totalEnrolled > 0 && (
                  <span className="text-xs font-semibold text-slate-500">
                    {' '}
                    / {attendanceSummary.totalEnrolled}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 max-h-[144px] overflow-y-auto pr-0.5">
              {attendanceSummary.usingClassBreakdown
                ? attendanceSummary.classBreakdown.map((cls) => (
                    <div
                      key={cls.className}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 flex items-center justify-between gap-1 text-xs"
                    >
                      <span className="font-semibold text-slate-700 truncate">{cls.className}</span>
                      <span className="font-mono-tabular font-bold text-slate-950 shrink-0">
                        {cls.present}/{cls.enrolled}
                      </span>
                    </div>
                  ))
                : attendanceSummary.sectionBreakdown.map((sec) => (
                    <div
                      key={sec.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 flex items-center justify-between gap-1 text-xs"
                    >
                      <span className="font-semibold text-slate-700 truncate">{sec.label}</span>
                      <span className="font-mono-tabular font-bold text-slate-950 shrink-0">
                        {sec.present}
                      </span>
                    </div>
                  ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenTool('mdm')}
            className="inline-flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs font-bold text-teal-800 hover:underline cursor-pointer"
          >
            <span>{isOr ? 'MDM ଉପସ୍ଥାନ ଖୋଲନ୍ତୁ' : 'Open MDM Attendance'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* 3. MDM REQUIREMENTS WIDGET */}
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-600 text-white inline-flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-950 leading-tight">
                    {isOr ? 'ଆଜିର MDM ଆବଶ୍ୟକତା' : 'MDM Requirements'}
                  </h4>
                  <p className="text-[11px] font-medium text-slate-500 truncate max-w-[180px]">
                    {mdmToday.menuLabel}
                  </p>
                </div>
              </div>
              <span className="font-mono-tabular text-xs font-extrabold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                ₹{Math.round(mdmToday.totalCookingCost).toLocaleString('en-IN')}
              </span>
            </div>

            {mdmToday.isHoliday ? (
              <p className="text-xs text-slate-500 py-3">
                {mdmToday.isSunday
                  ? isOr
                    ? 'ରବିବାର — ମଧ୍ୟାହ୍ନ ଭୋଜନ ବନ୍ଦ'
                    : 'Sunday — No midday meal served today.'
                  : isOr
                  ? 'ଆଜି ଛୁଟି ଦିନ ଚିହ୍ନିତ ହୋଇଛି।'
                  : 'Marked as a holiday today.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-amber-900">
                    {isOr ? 'ଚାଉଳ (Rice)' : 'Rice'}
                  </p>
                  <p className="text-sm sm:text-base font-black font-mono-tabular text-slate-950">
                    {mdmToday.riceKg.toFixed(2)} kg
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-amber-900">
                    {isOr ? 'ଡାଲି (Dal)' : 'Dal'}
                  </p>
                  <p className="text-sm sm:text-base font-black font-mono-tabular text-slate-950">
                    {mdmToday.dalKg.toFixed(2)} kg
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-emerald-900">
                    {isOr ? 'ଭୋଜନ' : 'Meals'}
                  </p>
                  <p className="text-sm sm:text-base font-black font-mono-tabular text-slate-950">
                    {mdmToday.present.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {isOr ? 'ଅଣ୍ଡା' : 'Eggs'}
                  </p>
                  <p className="text-sm sm:text-base font-black font-mono-tabular text-slate-950">
                    {mdmToday.eggsCount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {isOr ? 'ସୋୟା (Soy)' : 'Soy'}
                  </p>
                  <p className="text-sm font-black font-mono-tabular text-slate-950">
                    {mdmToday.soyaKg.toFixed(2)} kg
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {isOr ? 'ତେଲ (Oil)' : 'Oil'}
                  </p>
                  <p className="text-sm font-black font-mono-tabular text-slate-950">
                    {mdmToday.oilLitre.toFixed(2)} L
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {isOr ? 'ପନିପରିବା' : 'Vegetables'}
                  </p>
                  <p className="text-sm font-black font-mono-tabular text-slate-950">
                    {mdmToday.vegKg.toFixed(2)} kg
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {isOr ? 'ମାଣ୍ଡିଆ ଲଡ଼ୁ' : 'Millet Laddoo'}
                  </p>
                  <p className="text-sm font-black font-mono-tabular text-slate-950">
                    {mdmToday.laddooCount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenTool('mdm')}
            className="inline-flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs font-bold text-amber-800 hover:underline cursor-pointer"
          >
            <span>{isOr ? 'MDM ହିସାବ ଖୋଲନ୍ତୁ' : 'Open MDM Calculator'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* 4. NOTICES & CIRCULARS WIDGET */}
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3 md:col-span-1 xl:col-span-2">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-blue-700 text-white inline-flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-950 leading-tight">
                    {isOr ? 'ସକ୍ରିୟ ସୂଚନା ଓ ସର୍କୁଲାର୍' : 'Notices & Circulars'}
                  </h4>
                  <p className="text-[11px] font-medium text-slate-500">
                    {activeCirculars.totalCount}{' '}
                    {isOr ? 'ଟି ସକ୍ରିୟ ନୋଟିସ୍' : 'active notices'}
                  </p>
                </div>
              </div>
              {activeCirculars.urgentCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-extrabold">
                  {activeCirculars.urgentCount} {isOr ? 'ଜରୁରୀ' : 'Urgent'}
                </span>
              )}
            </div>

            {!circularsLoaded ? (
              <p className="text-xs text-slate-400 py-2">
                {isOr ? 'ନୋଟିସ୍ ଲୋଡ୍ ହେଉଛି...' : 'Loading notices...'}
              </p>
            ) : activeCirculars.items.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {isOr
                  ? 'ଏବେ କୌଣସି ସକ୍ରିୟ ସୂଚନା ନାହିଁ।'
                  : 'No active school notices posted yet.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {activeCirculars.items.map((circ) => (
                  <li
                    key={circ.id}
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      circ.priority === 'Urgent'
                        ? 'border-rose-200 bg-rose-50/70'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-900 line-clamp-1">{circ.title}</p>
                      <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                        {new Date(circ.postedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-1 mt-0.5">{circ.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenTool('circulars')}
            className="inline-flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs font-bold text-blue-800 hover:underline cursor-pointer"
          >
            <span>{isOr ? 'ସମସ୍ତ ସୂଚନା ଦେଖନ୍ତୁ ଓ ଲେଖନ୍ତୁ' : 'View & Post Notices'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </article>
      </div>
    </section>
  );
}
