import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Footprints,
  Monitor,
  Play,
  Presentation,
  Radio,
  Smartphone,
  Sparkles,
  UserCheck,
  Vibrate,
  BookOpen,
} from 'lucide-react';
import type { Language } from '../../types';
import { playSequentialChimes } from '../../utils/smartBellEngine';
import { ALL_DAYS, formatTime12h, type DayId } from '../../utils/timetableEngine';
import {
  COMPANION_TEACHER_STORAGE_KEY,
  findScheduledStudyKit,
  getActiveWorkingDayId,
  getSecondsUntilHHMM,
  getTodayLocalIso,
  loadActiveTimetableBundle,
  loadClassroomLiveState,
  loadScheduledStudyKits,
  pullClassroomSyncFromServer,
  resolveTeacherScheduleForDay,
  saveClassroomLiveState,
  subscribeClassroomHubEvents,
  type ClassroomLiveState,
  type ResolvedClassroomPeriod,
  type ScheduledStudyKit,
} from '../../utils/classroomHubEngine';
import type { QuickStudyKitPrefill } from './ClassroomSmartPanelMode';

interface TeacherCompanionModeProps {
  lang: Language;
  onSwitchToSmartPanel?: () => void;
  onQuickAiLessonKit?: (prefill: QuickStudyKitPrefill) => void;
}

export function TeacherCompanionMode({
  lang,
  onSwitchToSmartPanel,
  onQuickAiLessonKit,
}: TeacherCompanionModeProps) {
  const isOr = lang === 'or';

  const [bundle, setBundle] = useState(() => loadActiveTimetableBundle());
  const [kits, setKits] = useState<ScheduledStudyKit[]>(() => loadScheduledStudyKits());
  const [liveState, setLiveState] = useState<ClassroomLiveState | null>(() =>
    loadClassroomLiveState()
  );

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(COMPANION_TEACHER_STORAGE_KEY);
      if (saved && bundle.config.teachers.some((t) => t.id === saved)) return saved;
    } catch {
      // Ignore
    }
    return bundle.config.teachers[1]?.id || bundle.config.teachers[0]?.id || '';
  });

  const [selectedDay, setSelectedDay] = useState<DayId>(() =>
    getActiveWorkingDayId(bundle.config)
  );
  const [now, setNow] = useState(() => new Date());
  const [phoneNotice, setPhoneNotice] = useState<string | null>(null);

  // Track alerts already chimed/vibrated so we don't spam every second
  const chimedAlertKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!selectedTeacherId) return;
    try {
      localStorage.setItem(COMPANION_TEACHER_STORAGE_KEY, selectedTeacherId);
    } catch {
      // Ignore
    }
  }, [selectedTeacherId]);

  // 1-second clock for 2-minute pre-period alert countdown
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to cross-tab + local timetable/adjustment/classroom updates
  const refreshStores = useCallback(() => {
    const nextBundle = loadActiveTimetableBundle();
    setBundle(nextBundle);
    setKits(loadScheduledStudyKits());
    setLiveState(loadClassroomLiveState());
  }, []);

  useEffect(() => {
    const unsub = subscribeClassroomHubEvents(refreshStores);
    const onTimetable = () => refreshStores();
    window.addEventListener('sahayata-timetable-imported', onTimetable);
    window.addEventListener('sahayata-timetable-updated', onTimetable);
    return () => {
      unsub();
      window.removeEventListener('sahayata-timetable-imported', onTimetable);
      window.removeEventListener('sahayata-timetable-updated', onTimetable);
    };
  }, [refreshStores]);

  // Lightweight cross-device sync poll ONLY while Teacher Smartphone Companion Mode is mounted
  useEffect(() => {
    let active = true;
    const poll = async () => {
      const remote = await pullClassroomSyncFromServer('default');
      if (!active || !remote?.liveState) return;
      const local = loadClassroomLiveState();
      if (!local || remote.liveState.updatedAt > local.updatedAt) {
        saveClassroomLiveState(remote.liveState, { syncServer: false });
        setLiveState(remote.liveState);
      }
    };
    const id = window.setInterval(() => {
      void poll();
    }, 2200);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const selectedTeacher = useMemo(
    () => bundle.config.teachers.find((t) => t.id === selectedTeacherId) ?? bundle.config.teachers[0],
    [bundle.config.teachers, selectedTeacherId]
  );

  const todayIso = getTodayLocalIso();
  const teacherPeriods = useMemo(
    () =>
      selectedTeacher
        ? resolveTeacherScheduleForDay({
            config: bundle.config,
            timetable: bundle.timetable,
            day: selectedDay,
            teacherId: selectedTeacher.id,
            adjustments: bundle.adjustments,
            kits,
            dateIso: todayIso,
          })
        : [],
    [bundle, kits, selectedDay, selectedTeacher, todayIso]
  );

  // Check if any regular OR substitute period starts within 2 minutes (1..120 sec)
  const twoMinUpcomingPeriod = useMemo<
    (ResolvedClassroomPeriod & { secondsUntil: number }) | null
  >(() => {
    for (const p of teacherPeriods) {
      const sec = getSecondsUntilHHMM(p.startTime, now);
      if (sec > -60 && sec <= 120) {
        return { ...p, secondsUntil: Math.max(0, sec) };
      }
    }
    return null;
  }, [now, teacherPeriods]);

  // Check if Classroom Smart Panel has an active transition/demo targeting this teacher (or demo mode!)
  const isIncomingFromLivePanel = useMemo(() => {
    if (!liveState || !liveState.nextPeriodNumber) return false;
    if (liveState.phase !== 'transition_grace' && !liveState.demoMode) return false;
    if (!selectedTeacher) return liveState.demoMode;
    const matchesTeacher =
      liveState.nextTeacherId === selectedTeacher.id ||
      (liveState.nextTeacherName || '').toLowerCase() === selectedTeacher.name.toLowerCase();
    return matchesTeacher || liveState.demoMode;
  }, [liveState, selectedTeacher]);

  const activeAlertInfo = useMemo(() => {
    if (isIncomingFromLivePanel && liveState && liveState.nextPeriodNumber) {
      const attachedKit = findScheduledStudyKit({
        dateIso: liveState.dateIso || todayIso,
        className: liveState.className,
        periodNumber: liveState.nextPeriodNumber,
        teacherName: liveState.nextTeacherName || undefined,
        kits,
      });
      return {
        key: `panel::${liveState.className}::P${liveState.nextPeriodNumber}::${liveState.phase}`,
        className: liveState.className,
        periodNumber: liveState.nextPeriodNumber,
        subject: liveState.nextSubject || 'Class Session',
        teacherName: liveState.nextTeacherName || selectedTeacher?.name || 'Teacher',
        isSubstitute: liveState.nextIsSubstitute,
        absentTeacherName: liveState.nextAbsentTeacherName,
        status: liveState.incomingTeacherStatus,
        phase: liveState.phase,
        hasKit: Boolean(attachedKit),
        kitTitle: attachedKit?.studyKit?.kitTitle || attachedKit?.attachment?.name,
        secondsUntil: liveState.phase === 'transition_grace' ? 0 : 5,
        source: 'panel' as const,
      };
    }

    if (twoMinUpcomingPeriod) {
      return {
        key: `clock::${todayIso}::${twoMinUpcomingPeriod.className}::P${twoMinUpcomingPeriod.periodNumber}`,
        className: twoMinUpcomingPeriod.className,
        periodNumber: twoMinUpcomingPeriod.periodNumber,
        subject: twoMinUpcomingPeriod.subject,
        teacherName: twoMinUpcomingPeriod.teacherName,
        isSubstitute: twoMinUpcomingPeriod.isSubstitute,
        absentTeacherName: twoMinUpcomingPeriod.absentTeacherName,
        status:
          liveState &&
          liveState.className === twoMinUpcomingPeriod.className &&
          liveState.nextPeriodNumber === twoMinUpcomingPeriod.periodNumber
            ? liveState.incomingTeacherStatus
            : ('pending' as const),
        phase: 'teaching' as const,
        hasKit: Boolean(twoMinUpcomingPeriod.scheduledKit),
        kitTitle:
          twoMinUpcomingPeriod.scheduledKit?.studyKit?.kitTitle ||
          twoMinUpcomingPeriod.scheduledKit?.attachment?.name,
        secondsUntil: twoMinUpcomingPeriod.secondsUntil,
        source: 'clock' as const,
      };
    }

    return null;
  }, [isIncomingFromLivePanel, kits, liveState, selectedTeacher, todayIso, twoMinUpcomingPeriod]);

  // Automatic audio chime + haptic vibration when an alert arrives!
  const triggerChimeAndVibrate = useCallback(() => {
    void playSequentialChimes(1, { style: 'electronic', volume: 0.65 });
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 100, 220]);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }, []);

  useEffect(() => {
    if (!activeAlertInfo) return;
    if (chimedAlertKeysRef.current.has(activeAlertInfo.key)) return;
    chimedAlertKeysRef.current.add(activeAlertInfo.key);
    triggerChimeAndVibrate();
  }, [activeAlertInfo, triggerChimeAndVibrate]);

  const showToast = (msg: string) => {
    setPhoneNotice(msg);
    window.setTimeout(() => setPhoneNotice((prev) => (prev === msg ? null : prev)), 4000);
  };

  // Action 1: "Acknowledge / On My Way" -> updates Classroom Smart Panel live status!
  const handleAcknowledgeOnMyWay = () => {
    if (!activeAlertInfo) return;
    const base = liveState;
    const nextState: ClassroomLiveState = base
      ? {
          ...base,
          incomingTeacherStatus: 'on_my_way',
          incomingTeacherAckAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }),
          updatedAt: Date.now(),
        }
      : {
          roomId: 'default',
          className: activeAlertInfo.className,
          day: selectedDay,
          dateIso: todayIso,
          phase: 'transition_grace',
          currentPeriodNumber: Math.max(1, activeAlertInfo.periodNumber - 1),
          currentSubject: 'Previous Period',
          currentTeacherId: '',
          currentTeacherName: 'Outgoing Teacher',
          nextPeriodNumber: activeAlertInfo.periodNumber,
          nextSubject: activeAlertInfo.subject,
          nextTeacherId: selectedTeacher?.id || '',
          nextTeacherName: activeAlertInfo.teacherName,
          nextIsSubstitute: activeAlertInfo.isSubstitute,
          nextAbsentTeacherName: activeAlertInfo.absentTeacherName,
          graceEndsAtMs: Date.now() + 180 * 1000,
          graceExtendedCount: 0,
          incomingTeacherStatus: 'on_my_way',
          incomingTeacherAckAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }),
          activeStudyKitId: null,
          demoMode: false,
          updatedAt: Date.now(),
        };

    setLiveState(nextState);
    saveClassroomLiveState(nextState);
    showToast(
      isOr
        ? `କ୍ଲାସରୁମ୍ ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍‌କୁ "ମୁଁ ଆସୁଛି" ସୂଚନା ପଠାଗଲା!`
        : `Classroom Smart Panel updated: "${activeAlertInfo.teacherName} is On The Way!"`
    );
  };

  // Action 2: "Start My Class / Open Slides" -> ends grace & auto-launches scheduled Study Kit on IFP!
  const handleStartMyClassOpenSlides = (targetPeriod?: {
    className: string;
    periodNumber: number;
    subject: string;
    teacherName: string;
    isSubstitute: boolean;
    absentTeacherName?: string;
  }) => {
    const info = targetPeriod ?? activeAlertInfo;
    if (!info) return;

    const matchedKit = findScheduledStudyKit({
      dateIso: todayIso,
      className: info.className,
      periodNumber: info.periodNumber,
      teacherName: info.teacherName,
      kits: loadScheduledStudyKits(),
    });

    const nextState: ClassroomLiveState = {
      roomId: 'default',
      className: info.className,
      day: selectedDay,
      dateIso: todayIso,
      phase: 'handover_complete',
      currentPeriodNumber: info.periodNumber,
      currentSubject: info.subject,
      currentTeacherId: selectedTeacher?.id || '',
      currentTeacherName: info.teacherName,
      nextPeriodNumber: null,
      nextSubject: null,
      nextTeacherId: null,
      nextTeacherName: null,
      nextIsSubstitute: info.isSubstitute,
      nextAbsentTeacherName: info.absentTeacherName,
      graceEndsAtMs: null,
      graceExtendedCount: 0,
      incomingTeacherStatus: 'in_class',
      activeStudyKitId: matchedKit ? matchedKit.id : null,
      startedByTeacherPhone: true,
      demoMode: Boolean(liveState?.demoMode),
      updatedAt: Date.now(),
    };

    setLiveState(nextState);
    saveClassroomLiveState(nextState);
    showToast(
      matchedKit
        ? isOr
          ? 'ଶ୍ରେଣୀ ଆରମ୍ଭ ହେଲା! ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍‌ରେ ଆପଣଙ୍କ ଅଧ୍ୟୟନ କିଟ୍ ସ୍ଲାଇଡ୍ ସ୍ୱୟଂଚାଳିତ ଖୋଲିଗଲା।'
          : 'Class started! Your scheduled Study Kit slides just auto-opened on the Classroom Smart Panel.'
        : isOr
        ? 'ଶ୍ରେଣୀ ଆରମ୍ଭ ହେଲା! ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍ ସ୍ୱାଗତ ବୋର୍ଡକୁ ଅପଡେଟ୍ ହୋଇଛି।'
        : 'Class started! Classroom Smart Panel switched to your Welcome Board.'
    );
  };

  // Quick manual 2-minute alert tester for judges on smartphone view
  const handleSimulateTwoMinPhoneAlert = () => {
    const targetPeriod = teacherPeriods[0];
    const teacherName = selectedTeacher?.name || 'Teacher';
    const nextClass = targetPeriod?.className || bundle.config.classes[0] || 'Class X';
    const nextPNum = targetPeriod?.periodNumber || 3;
    const nextSubject = targetPeriod?.subject || 'Science';

    const demoState: ClassroomLiveState = {
      roomId: 'default',
      className: nextClass,
      day: selectedDay,
      dateIso: todayIso,
      phase: 'transition_grace',
      currentPeriodNumber: Math.max(1, nextPNum - 1),
      currentSubject: 'Mathematics',
      currentTeacherId: '',
      currentTeacherName: 'Outgoing Teacher',
      nextPeriodNumber: nextPNum,
      nextSubject,
      nextTeacherId: selectedTeacher?.id || '',
      nextTeacherName: teacherName,
      nextIsSubstitute: Boolean(targetPeriod?.isSubstitute),
      nextAbsentTeacherName: targetPeriod?.absentTeacherName,
      graceEndsAtMs: Date.now() + 180 * 1000,
      graceExtendedCount: 0,
      incomingTeacherStatus: 'pending',
      activeStudyKitId: null,
      demoMode: true,
      updatedAt: Date.now(),
    };
    chimedAlertKeysRef.current.clear();
    setLiveState(demoState);
    saveClassroomLiveState(demoState);
    triggerChimeAndVibrate();
  };

  const substituteCount = teacherPeriods.filter((p) => p.isSubstitute).length;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* TEACHER COMPANION HEADER CARD */}
      <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 space-y-4 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              <Smartphone className="w-3.5 h-3.5" />
              <span>
                {isOr ? 'ଶିକ୍ଷକ ସ୍ମାର୍ଟଫୋନ୍ କମ୍ପାନିଅନ୍ ମୋଡ୍' : 'TEACHER SMARTPHONE COMPANION MODE'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <Radio className="w-3 h-3 animate-pulse" />
                {isOr ? 'ଲାଇଭ୍ ସିଙ୍କ୍' : 'Live Synced'}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold">
              {isOr
                ? 'ପିରିୟଡ୍ ଓ ବିକଳ୍ପ ଶ୍ରେଣୀ (Substitution Class) ସତର୍କତା (୨ ମିନିଟ୍ ପୂର୍ବରୁ)'
                : '2-Min Pre-Period & Substitute Alert Companion'}
            </h3>
            <p className="text-xs text-slate-300">
              {isOr
                ? 'ଆପଣଙ୍କ ନାମ ବାଛନ୍ତୁ — ନିୟମିତ କିମ୍ବା ନୂଆ ବଦଳି (Adjustment) ପିରିୟଡ୍ ପୂର୍ବରୁ ସ୍ୱୟଂଚାଳିତ ଚାଇମ୍, ଭାଇବ୍ରେସନ୍ ଓ ସ୍କ୍ରିନ୍ ଆଲର୍ଟ ପାଇବେ।'
                : 'Select your name to receive automatic chime, vibration, and alert banners 2 minutes before any regular or Substitute Adjustment period.'}
            </p>
          </div>

          {onSwitchToSmartPanel && (
            <button
              type="button"
              onClick={onSwitchToSmartPanel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-3 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{isOr ? 'ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍ ଦେଖନ୍ତୁ' : 'View Smart Panel'}</span>
            </button>
          )}
        </div>

        {/* Teacher Name & Day Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-200 mb-1">
              {isOr ? 'ଆପଣଙ୍କ ନାମ ବାଛନ୍ତୁ (Select Teacher)' : 'Select Your Name'}
            </label>
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="w-full rounded-xl border border-white/20 bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-white cursor-pointer min-h-[44px]"
            >
              {bundle.config.teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name} ({teacher.subject})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-200 mb-1">
              {isOr ? 'ଦିନ' : 'Day'}
            </label>
            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value as DayId)}
              className="w-full rounded-xl border border-white/20 bg-slate-800 px-3 py-2.5 text-sm font-bold text-white cursor-pointer min-h-[44px]"
            >
              {ALL_DAYS.map((d) => (
                <option key={d.id} value={d.id}>
                  {isOr ? d.fullOr : d.fullEn}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 flex items-end">
            <button
              type="button"
              onClick={handleSimulateTwoMinPhoneAlert}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
            >
              <Vibrate className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଆଲର୍ଟ ଟେଷ୍ଟ୍' : 'Test 2-Min Alert'}</span>
            </button>
          </div>
        </div>
      </section>

      {phoneNotice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-950 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{phoneNotice}</span>
        </div>
      )}

      {/* ================================================================== */}
      {/* ACTIVE PRE-PERIOD / INCOMING HANDOVER ALERT BANNER                 */}
      {/* ================================================================== */}
      {activeAlertInfo && (
        <section
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-5 shadow-lg space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                <BellRing className="w-4 h-4 animate-bounce text-amber-600" />
                <span>
                  {activeAlertInfo.phase === 'transition_grace'
                    ? isOr
                      ? 'ପିରିୟଡ୍ ଆରମ୍ଭ ହେଉଛି — କ୍ଲାସରୁମ୍ ପ୍ରସ୍ତୁତ!'
                      : 'PERIOD TRANSITION NOW — CLASSROOM READY!'
                    : isOr
                    ? `ଆଗାମୀ ପିରିୟଡ୍ ଆଲର୍ଟ (${Math.ceil(activeAlertInfo.secondsUntil / 60)} ମିନିଟ୍ ବାକି)`
                    : `UPCOMING PERIOD IN ${Math.max(1, Math.ceil(activeAlertInfo.secondsUntil / 60))} MIN`}
                </span>
                {activeAlertInfo.isSubstitute && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px]">
                    {isOr ? 'ନୂଆ ବଦଳି (SUBSTITUTE)' : 'SUBSTITUTE ADJUSTMENT'}
                  </span>
                )}
              </div>

              <h4 className="text-xl font-extrabold text-slate-950">
                {activeAlertInfo.className} ·{' '}
                {isOr ? `ପିରିୟଡ୍ ${activeAlertInfo.periodNumber}` : `Period ${activeAlertInfo.periodNumber}`}{' '}
                · {activeAlertInfo.subject}
              </h4>

              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                {activeAlertInfo.isSubstitute && activeAlertInfo.absentTeacherName
                  ? isOr
                    ? `${activeAlertInfo.absentTeacherName} ଙ୍କ ବଦଳରେ ଆପଣଙ୍କୁ ନିଯୁକ୍ତ କରାଯାଇଛି।`
                    : `Assigned as substitute for ${activeAlertInfo.absentTeacherName}.`
                  : isOr
                  ? `ଶିକ୍ଷକ: ${activeAlertInfo.teacherName}`
                  : `Teacher: ${activeAlertInfo.teacherName}`}
                {activeAlertInfo.hasKit && (
                  <span className="ml-2 inline-flex items-center gap-1 text-emerald-800 font-bold">
                    <Presentation className="w-3.5 h-3.5 inline" />
                    {isOr ? 'ଅଧ୍ୟୟନ କିଟ୍ ସ୍ଲାଇଡ୍ ପ୍ରସ୍ତୁତ' : `Slides ready: ${activeAlertInfo.kitTitle}`}
                  </span>
                )}
              </p>
            </div>

            {activeAlertInfo.status === 'on_my_way' && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 text-white px-3 py-1 text-xs font-extrabold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isOr ? 'ମୁଁ ଆସୁଛି (ପଠାଗଲା)' : 'On My Way Sent'}
              </span>
            )}
          </div>

          {/* TWO ONE-TAP TEACHER SMARTPHONE ACTIONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleAcknowledgeOnMyWay}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-extrabold cursor-pointer transition-colors min-h-[48px] ${
                activeAlertInfo.status === 'on_my_way'
                  ? 'bg-emerald-100 text-emerald-900 border-2 border-emerald-600'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Footprints className="w-4 h-4 shrink-0" />
              <span>
                {activeAlertInfo.status === 'on_my_way'
                  ? isOr
                    ? '✓ ସ୍ୱୀକୃତ · ମୁଁ ଆସୁଛି'
                    : '✓ Acknowledged · On My Way'
                  : isOr
                  ? 'ସ୍ୱୀକାର କରନ୍ତୁ / ମୁଁ ଆସୁଛି'
                  : 'Acknowledge / On My Way'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleStartMyClassOpenSlides()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-3.5 text-sm font-extrabold cursor-pointer transition-colors min-h-[48px] shadow-sm"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>
                {isOr ? 'ଶ୍ରେଣୀ ଆରମ୍ଭ / ସ୍ଲାଇଡ୍ ଖୋଲନ୍ତୁ' : 'Start My Class / Open Slides'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* TEACHER'S TODAY SCHEDULE (REGULAR + NEWLY ASSIGNED SUBSTITUTES) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h4 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-700" />
              <span>
                {selectedTeacher?.name} —{' '}
                {isOr ? 'ଆଜିର ଶ୍ରେଣୀ ଓ ବଦଳି ତାଲିକା' : "Today's Periods & Substitute Duties"}
              </span>
            </h4>
            <p className="text-xs text-slate-600">
              {isOr
                ? `ମୋଟ ${teacherPeriods.length} ପିରିୟଡ୍ (${substituteCount} ବଦଳି ପିରିୟଡ୍ ଅନ୍ତର୍ଭୁକ୍ତ)`
                : `${teacherPeriods.length} period(s) today (${substituteCount} newly assigned substitute adjustment${
                    substituteCount === 1 ? '' : 's'
                  })`}
            </p>
          </div>

          <span className="font-mono-tabular text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg">
            {now.toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })}
          </span>
        </div>

        {teacherPeriods.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
            {isOr
              ? 'ଏହି ଦିନ ପାଇଁ ଆପଣଙ୍କର କୌଣସି ନିର୍ଦ୍ଧାରିତ କିମ୍ବା ବଦଳି ପିରିୟଡ୍ ନାହିଁ।'
              : 'No regular or substitute periods scheduled for you on this day.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {teacherPeriods.map((period) => (
              <div
                key={`${period.className}-${period.periodNumber}`}
                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  period.isSubstitute
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-mono-tabular font-bold">
                      P{period.periodNumber}
                    </span>
                    <span className="text-sm font-extrabold text-slate-950">
                      {period.className} · {period.subject}
                    </span>
                    {period.isSubstitute && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold">
                        {isOr
                          ? `ବଦଳି (${period.absentTeacherName} ଙ୍କ ସ୍ଥାନରେ)`
                          : `Substitute for ${period.absentTeacherName}`}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTime12h(period.startTime)} – {formatTime12h(period.endTime)}
                    </span>
                    {period.scheduledKit ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <Presentation className="w-3.5 h-3.5" />
                        {period.scheduledKit.studyKit?.kitTitle ||
                          period.scheduledKit.attachment?.name}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {isOr ? 'ଅଧ୍ୟୟନ କିଟ୍ ସଂଯୁକ୍ତ ନାହିଁ' : 'No study kit scheduled'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleStartMyClassOpenSlides({
                        className: period.className,
                        periodNumber: period.periodNumber,
                        subject: period.subject,
                        teacherName: period.teacherName,
                        isSubstitute: period.isSubstitute,
                        absentTeacherName: period.absentTeacherName,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isOr ? 'ସ୍ଲାଇଡ୍ ଖୋଲନ୍ତୁ' : 'Start / Open Slides'}</span>
                  </button>

                  {!period.scheduledKit && onQuickAiLessonKit && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickAiLessonKit({
                          className: period.className,
                          subject: period.subject,
                          periodNumber: period.periodNumber,
                          teacherName: period.teacherName,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-2.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isOr ? 'କିଟ୍ ଯୋଡ଼ନ୍ତୁ' : 'Attach Kit'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
