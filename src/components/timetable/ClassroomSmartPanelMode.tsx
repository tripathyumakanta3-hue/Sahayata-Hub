import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Presentation,
  Radio,
  UserCheck,
  Volume2,
  ArrowRightCircle,
  Timer,
  Smartphone,
} from 'lucide-react';
import type { Language } from '../../types';
import { useSmartBell } from '../../context/SmartBellContext';
import { playSequentialChimes, type BellChimeStyle } from '../../utils/smartBellEngine';
import { speakText } from '../../utils/speech';
import {
  ALL_DAYS,
  formatTime12h,
  parseTimeToMinutes,
  type DayId,
} from '../../utils/timetableEngine';
import {
  findScheduledStudyKit,
  getActiveWorkingDayId,
  getTodayLocalIso,
  loadActiveTimetableBundle,
  loadClassroomLiveState,
  loadScheduledStudyKits,
  pullClassroomSyncFromServer,
  resolveClassScheduleForDay,
  saveClassroomLiveState,
  subscribeClassroomHubEvents,
  upsertScheduledStudyKit,
  type ClassroomLiveState,
  type ResolvedClassroomPeriod,
  type ScheduledStudyKit,
} from '../../utils/classroomHubEngine';
import {
  getCanonicalClasses1To10,
  normalizeBellClassLabel,
  subscribeEcosystemSync,
} from '../../utils/schoolMasterSync';

export interface QuickStudyKitPrefill {
  className: string;
  subject: string;
  periodNumber: number;
  teacherName?: string;
}

interface ClassroomSmartPanelModeProps {
  lang: Language;
  chimeStyle?: BellChimeStyle;
  onQuickAiLessonKit?: (prefill: QuickStudyKitPrefill) => void;
  onSwitchToPhoneCompanion?: () => void;
}

function formatCountdownMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ClassroomSmartPanelMode({
  lang,
  chimeStyle = 'tubular',
  onSwitchToPhoneCompanion,
}: ClassroomSmartPanelModeProps) {
  const isOr = lang === 'or';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { settings, updateSettings } = useSmartBell();

  const [bundle, setBundle] = useState(() => loadActiveTimetableBundle());
  const [unifiedClasses, setUnifiedClasses] = useState<string[]>(() =>
    getCanonicalClasses1To10(loadActiveTimetableBundle().config.classes)
  );
  const [kits, setKits] = useState<ScheduledStudyKit[]>(() => loadScheduledStudyKits());
  const [selectedClass, setSelectedClass] = useState<string>(() => {
    const normBound = normalizeBellClassLabel(settings.boundClass);
    if (normBound && unifiedClasses.includes(normBound)) {
      return normBound;
    }
    const saved = loadClassroomLiveState();
    const normSaved = normalizeBellClassLabel(saved?.className);
    if (normSaved && unifiedClasses.includes(normSaved)) {
      return normSaved;
    }
    return unifiedClasses.includes('Class 10') ? 'Class 10' : unifiedClasses[0] || 'Class 10';
  });
  const [showBindSetup, setShowBindSetup] = useState<boolean>(() => !settings.boundClass);
  const [bindDraftClass, setBindDraftClass] = useState<string>(() => {
    const normBound = normalizeBellClassLabel(settings.boundClass);
    if (normBound && unifiedClasses.includes(normBound)) {
      return normBound;
    }
    return unifiedClasses.includes('Class 6') ? 'Class 6' : unifiedClasses[0] || 'Class 1';
  });

  useEffect(() => {
    if (settings.boundClass) {
      const norm = normalizeBellClassLabel(settings.boundClass) || settings.boundClass;
      setSelectedClass(norm);
      setBindDraftClass(norm);
    }
  }, [settings.boundClass]);

  useEffect(() => {
    return subscribeEcosystemSync(['roster', 'timetable'], () => {
      const nextBundle = loadActiveTimetableBundle();
      setBundle(nextBundle);
      setUnifiedClasses(getCanonicalClasses1To10(nextBundle.config.classes));
    });
  }, []);

  const [selectedDay, setSelectedDay] = useState<DayId>(() =>
    getActiveWorkingDayId(bundle.config)
  );
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Live Classroom Transition & Handover state
  const [liveState, setLiveState] = useState<ClassroomLiveState | null>(() =>
    loadClassroomLiveState()
  );

  // Live period transition countdown (null when idle)
  const [demoCountdown, setDemoCountdown] = useState<number | null>(null);
  const demoContextRef = useRef<{
    className: string;
    outgoing: ResolvedClassroomPeriod;
    incoming: ResolvedClassroomPeriod;
    demoKit: ScheduledStudyKit;
  } | null>(null);

  // Avoid firing the same real-clock period end transition twice
  const firedRealTransitionsRef = useRef<Set<string>>(new Set());

  // 1-second live clock
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Refresh timetable, adjustments, kits, and cross-tab/cross-device state
  const refreshAllStores = useCallback(() => {
    setBundle(loadActiveTimetableBundle());
    setKits(loadScheduledStudyKits());
    const latest = loadClassroomLiveState();
    if (latest) setLiveState(latest);
  }, []);

  useEffect(() => {
    const unsub = subscribeClassroomHubEvents(refreshAllStores);
    const onTimetableChange = () => refreshAllStores();
    window.addEventListener('sahayata-timetable-imported', onTimetableChange);
    window.addEventListener('sahayata-timetable-updated', onTimetableChange);
    return () => {
      unsub();
      window.removeEventListener('sahayata-timetable-imported', onTimetableChange);
      window.removeEventListener('sahayata-timetable-updated', onTimetableChange);
    };
  }, [refreshAllStores]);

  // Lightweight dual-device sync poll ONLY while Classroom Smart Panel Mode is open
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
    }, 2500);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // Track browser native fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Gracefully ignore if browser blocks fullscreen in iframe
    }
  };

  // Resolved periods for selected classroom & day (including Daily Adjustments & scheduled kits)
  const todayIso = getTodayLocalIso();
  const classPeriods = useMemo(
    () =>
      resolveClassScheduleForDay({
        config: bundle.config,
        timetable: bundle.timetable,
        day: selectedDay,
        className: selectedClass,
        adjustments: bundle.adjustments,
        kits,
        dateIso: todayIso,
      }),
    [bundle, selectedDay, selectedClass, kits, todayIso]
  );

  // Determine natural real-clock active period index for display
  const realClockCurrentIdx = useMemo(() => {
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const idx = classPeriods.findIndex((p) => {
      const s = parseTimeToMinutes(p.startTime);
      const e = parseTimeToMinutes(p.endTime);
      return nowMins >= s && nowMins < e;
    });
    if (idx >= 0) return idx;
    const upcomingIdx = classPeriods.findIndex((p) => nowMins < parseTimeToMinutes(p.startTime));
    return upcomingIdx >= 0 ? upcomingIdx : 0;
  }, [classPeriods, now]);

  // Soft single bell chime + Odia/English voice announcement on non-intrusive period end
  const announcePeriodTransition = useCallback(
    async (outgoingNum: number, incoming: ResolvedClassroomPeriod) => {
      void playSequentialChimes(1, { style: chimeStyle, volume: 0.55 });
      const subPrefixEn = incoming.isSubstitute ? 'Substitute class. ' : '';
      const subPrefixOr = incoming.isSubstitute ? 'ବିକଳ୍ପ ଶ୍ରେଣୀ। ' : '';
      const msgEn = `Period ${outgoingNum} ended. ${subPrefixEn}Next is Period ${incoming.periodNumber}, ${incoming.className}, ${incoming.subject}, by ${incoming.teacherName}.`;
      const msgOr = `ପିରିୟଡ୍ ${outgoingNum} ସମାପ୍ତ ହେଲା। ${subPrefixOr}ପରବର୍ତ୍ତୀ ପିରିୟଡ୍ ${incoming.periodNumber}, ${incoming.className}, ${incoming.subject}, ଶିକ୍ଷକ ${incoming.teacherName}।`;

      window.setTimeout(() => {
        if (isOr) {
          void speakText(msgOr, 'or', { playbackRate: 0.96, engine: 'neural' });
        } else {
          void speakText(msgEn, 'en', {
            playbackRate: 0.96,
            engine: 'neural',
            onEnd: () => {
              void speakText(msgOr, 'or', { playbackRate: 0.96, engine: 'neural' });
            },
          });
        }
      }, 850);
    },
    [chimeStyle, isOr]
  );

  // Complete Handover -> Transition to Incoming Period & Auto-Open Scheduled Study Kit / Slides
  const executeHandoverNow = useCallback(
    (sourceState?: ClassroomLiveState | null) => {
      const st = sourceState ?? liveState;
      if (!st || !st.nextPeriodNumber) return;

      const latestKits = loadScheduledStudyKits();
      const matchedKit = findScheduledStudyKit({
        dateIso: st.dateIso || todayIso,
        className: st.className,
        periodNumber: st.nextPeriodNumber,
        teacherName: st.nextTeacherName || undefined,
        kits: latestKits,
      });

      const nextState: ClassroomLiveState = {
        ...st,
        phase: 'handover_complete',
        currentPeriodNumber: st.nextPeriodNumber,
        currentSubject: st.nextSubject || 'Class Session',
        currentTeacherId: st.nextTeacherId || '',
        currentTeacherName: st.nextTeacherName || 'Assigned Teacher',
        graceEndsAtMs: null,
        incomingTeacherStatus: 'in_class',
        activeStudyKitId: matchedKit ? matchedKit.id : null,
        updatedAt: Date.now(),
      };

      setLiveState(nextState);
      saveClassroomLiveState(nextState);
    },
    [liveState, todayIso]
  );

  // Trigger non-intrusive period transition (grace window starts; teaching board stays untouched!)
  const triggerNonIntrusiveTransition = useCallback(
    (
      outgoing: ResolvedClassroomPeriod,
      incoming: ResolvedClassroomPeriod,
      options?: { demoMode?: boolean; initialGraceSeconds?: number }
    ) => {
      const graceSeconds = options?.initialGraceSeconds ?? 180;
      const nextState: ClassroomLiveState = {
        roomId: 'default',
        className: outgoing.className,
        day: selectedDay,
        dateIso: todayIso,
        phase: 'transition_grace',
        currentPeriodNumber: outgoing.periodNumber,
        currentSubject: outgoing.subject,
        currentTeacherId: outgoing.teacherId,
        currentTeacherName: outgoing.teacherName,
        nextPeriodNumber: incoming.periodNumber,
        nextSubject: incoming.subject,
        nextTeacherId: incoming.teacherId,
        nextTeacherName: incoming.teacherName,
        nextIsSubstitute: incoming.isSubstitute,
        nextAbsentTeacherName: incoming.absentTeacherName,
        graceEndsAtMs: Date.now() + graceSeconds * 1000,
        graceExtendedCount: 0,
        incomingTeacherStatus: 'pending',
        activeStudyKitId: null,
        demoMode: Boolean(options?.demoMode),
        updatedAt: Date.now(),
      };

      setLiveState(nextState);
      saveClassroomLiveState(nextState);
      void announcePeriodTransition(outgoing.periodNumber, incoming);
    },
    [announcePeriodTransition, selectedDay, todayIso]
  );

  // Automatic real-clock period-end watcher (only fires when live clock hits an exact period endTime)
  useEffect(() => {
    if (demoCountdown !== null) return;
    if (liveState?.phase === 'transition_grace') return;

    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    if (now.getSeconds() > 2) return;

    const endingIdx = classPeriods.findIndex((p) => p.endTime === nowHHMM);
    if (endingIdx < 0 || endingIdx + 1 >= classPeriods.length) return;

    const key = `${todayIso}::${selectedClass}::P${classPeriods[endingIdx].periodNumber}`;
    if (firedRealTransitionsRef.current.has(key)) return;
    firedRealTransitionsRef.current.add(key);

    triggerNonIntrusiveTransition(classPeriods[endingIdx], classPeriods[endingIdx + 1], {
      demoMode: false,
      initialGraceSeconds: 180,
    });
  }, [
    classPeriods,
    demoCountdown,
    liveState?.phase,
    now,
    selectedClass,
    todayIso,
    triggerNonIntrusiveTransition,
  ]);

  // Auto-handover when grace window naturally counts down to 0
  const graceRemainingSec = useMemo(() => {
    if (liveState?.phase !== 'transition_grace' || !liveState.graceEndsAtMs) return 0;
    return Math.max(0, Math.ceil((liveState.graceEndsAtMs - now.getTime()) / 1000));
  }, [liveState, now]);

  useEffect(() => {
    if (
      liveState?.phase === 'transition_grace' &&
      liveState.graceEndsAtMs &&
      now.getTime() >= liveState.graceEndsAtMs
    ) {
      executeHandoverNow(liveState);
    }
  }, [executeHandoverNow, liveState, now]);

  // "+3 Min Grace" button handler
  const handleAddThreeMinGrace = () => {
    if (!liveState || liveState.phase !== 'transition_grace') return;
    const baseMs = Math.max(Date.now(), liveState.graceEndsAtMs ?? Date.now());
    const updated: ClassroomLiveState = {
      ...liveState,
      graceEndsAtMs: baseMs + 180 * 1000,
      graceExtendedCount: liveState.graceExtendedCount + 1,
      updatedAt: Date.now(),
    };
    setLiveState(updated);
    saveClassroomLiveState(updated);
  };

  /* ------------------------------------------------------------------------ */
  /* 5-SECOND LIVE EXHIBITION DEMO MODE                                       */
  /* ------------------------------------------------------------------------ */

  const startFiveSecondDemo = useCallback(() => {
    // Pick Class X if available, else currently selected class
    const targetClass =
      bundle.config.classes.find((c) => /class\s*x\b|class\s*10\b/i.test(c)) || selectedClass;
    setSelectedClass(targetClass);

    const periodsForTarget = resolveClassScheduleForDay({
      config: bundle.config,
      timetable: bundle.timetable,
      day: selectedDay,
      className: targetClass,
      adjustments: bundle.adjustments,
      kits: loadScheduledStudyKits(),
      dateIso: todayIso,
    });

    const fallbackTeacher1 = bundle.config.teachers[0] ?? { id: 't1', name: 'Sri R. K. Mohanty' };
    const fallbackTeacher2 = bundle.config.teachers[1] ?? { id: 't2', name: 'Smt. S. Dash' };

    const outgoing: ResolvedClassroomPeriod = periodsForTarget[1] ??
      periodsForTarget[0] ?? {
        periodNumber: 2,
        periodIndex: 1,
        className: targetClass,
        startTime: '10:45',
        endTime: '11:30',
        timeRange12h: '10:45 AM – 11:30 AM',
        subject: 'Mathematics',
        teacherId: fallbackTeacher1.id,
        teacherName: fallbackTeacher1.name,
        isSubstitute: false,
        scheduledKit: null,
      };

    const incomingPeriodNum = outgoing.periodNumber + 1;
    const naturalIncoming = periodsForTarget[outgoing.periodIndex + 1];

    // Pre-load the rich Class X Science sample Study Kit for the incoming period!
    const demoKit: ScheduledStudyKit = {
      id: `demo-kit-${targetClass.toLowerCase().replace(/\s+/g, '-')}-p${incomingPeriodNum}`,
      dateIso: todayIso,
      className: targetClass,
      periodNumber: incomingPeriodNum,
      subject: 'Science (Light: Reflection & Refraction)',
      teacherId: naturalIncoming?.teacherId || fallbackTeacher2.id,
      teacherName: naturalIncoming?.teacherName || fallbackTeacher2.name,
      kitType: 'studykit',
      studyKit: undefined,
      createdAt: new Date().toISOString(),
    };

    const updatedKits = upsertScheduledStudyKit(demoKit);
    setKits(updatedKits);

    const incoming: ResolvedClassroomPeriod = {
      periodNumber: incomingPeriodNum,
      periodIndex: outgoing.periodIndex + 1,
      className: targetClass,
      startTime: naturalIncoming?.startTime || '11:30',
      endTime: naturalIncoming?.endTime || '12:15',
      timeRange12h: naturalIncoming?.timeRange12h || '11:30 AM – 12:15 PM',
      subject: 'Science',
      teacherId: naturalIncoming?.teacherId || fallbackTeacher2.id,
      teacherName: naturalIncoming?.teacherName || fallbackTeacher2.name,
      isSubstitute: Boolean(naturalIncoming?.isSubstitute),
      absentTeacherName: naturalIncoming?.absentTeacherName,
      scheduledKit: demoKit,
    };

    demoContextRef.current = {
      className: targetClass,
      outgoing,
      incoming,
      demoKit,
    };

    // Place board in active outgoing teaching state & notify Teacher Smartphone Companion 5s before!
    const preTransitionState: ClassroomLiveState = {
      roomId: 'default',
      className: targetClass,
      day: selectedDay,
      dateIso: todayIso,
      phase: 'teaching',
      currentPeriodNumber: outgoing.periodNumber,
      currentSubject: outgoing.subject,
      currentTeacherId: outgoing.teacherId,
      currentTeacherName: outgoing.teacherName,
      nextPeriodNumber: incoming.periodNumber,
      nextSubject: incoming.subject,
      nextTeacherId: incoming.teacherId,
      nextTeacherName: incoming.teacherName,
      nextIsSubstitute: incoming.isSubstitute,
      nextAbsentTeacherName: incoming.absentTeacherName,
      graceEndsAtMs: null,
      graceExtendedCount: 0,
      incomingTeacherStatus: 'pending',
      activeStudyKitId: null,
      demoMode: true,
      updatedAt: Date.now(),
    };
    setLiveState(preTransitionState);
    saveClassroomLiveState(preTransitionState);
    setDemoCountdown(5);
  }, [bundle, isOr, selectedClass, selectedDay, todayIso]);

  // 5-second countdown ticker -> fires soft chime + corner grace banner at 0!
  useEffect(() => {
    if (demoCountdown === null) return;
    if (demoCountdown <= 0) {
      const ctx = demoContextRef.current;
      setDemoCountdown(null);
      if (ctx) {
        triggerNonIntrusiveTransition(ctx.outgoing, ctx.incoming, {
          demoMode: true,
          initialGraceSeconds: 180,
        });
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setDemoCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [demoCountdown, triggerNonIntrusiveTransition]);

  // Determine what to render on the main Classroom Smart Panel stage
  const isStateForThisClass = Boolean(
    liveState && liveState.className.toLowerCase() === selectedClass.toLowerCase()
  );

  const activePeriod = useMemo(() => {
    if (isStateForThisClass && liveState) {
      const matched = classPeriods.find((p) => p.periodNumber === liveState.currentPeriodNumber);
      if (matched) {
        return {
          ...matched,
          subject: liveState.currentSubject || matched.subject,
          teacherName: liveState.currentTeacherName || matched.teacherName,
        };
      }
      return {
        periodNumber: liveState.currentPeriodNumber,
        periodIndex: Math.max(0, liveState.currentPeriodNumber - 1),
        className: liveState.className,
        startTime: '10:45',
        endTime: '11:30',
        timeRange12h: '10:45 AM – 11:30 AM',
        subject: liveState.currentSubject,
        teacherId: liveState.currentTeacherId,
        teacherName: liveState.currentTeacherName,
        isSubstitute: liveState.nextIsSubstitute && liveState.phase === 'handover_complete',
        absentTeacherName: liveState.nextAbsentTeacherName,
        scheduledKit: null,
      } satisfies ResolvedClassroomPeriod;
    }
    return classPeriods[realClockCurrentIdx] ?? null;
  }, [classPeriods, isStateForThisClass, liveState, realClockCurrentIdx]);

  const showFloatingGraceBanner = Boolean(
    isStateForThisClass && liveState && liveState.phase === 'transition_grace'
  );

  const handleReturnToBoard = () => {
    if (!liveState) return;
    const reset: ClassroomLiveState = {
      ...liveState,
      phase: 'teaching',
      activeStudyKitId: null,
      graceEndsAtMs: null,
      demoMode: false,
      updatedAt: Date.now(),
    };
    setLiveState(reset);
    saveClassroomLiveState(reset);
  };

  return (
    <div
      ref={containerRef}
      className={`relative rounded-2xl border border-slate-800 bg-slate-950 text-white overflow-hidden shadow-xl ${
        isFullscreen ? 'min-h-screen p-6 flex flex-col justify-between' : 'min-h-[620px] flex flex-col'
      }`}
    >
      {/* TOP IFP CLASSROOM HEADER BAR */}
      <header className="px-5 py-4 bg-slate-900/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <Presentation className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <span className="inline-flex items-center gap-1">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                {isOr ? 'ସ୍ମାର୍ଟ କ୍ଲାସରୁମ୍ ପ୍ୟାନେଲ୍ (IFP)' : 'CLASSROOM SMART PANEL (IFP)'}
              </span>
              {bundle.adjustments && bundle.adjustments.adjustments.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  {bundle.adjustments.adjustments.length}{' '}
                  {isOr ? 'ଦୈନିକ ବଦଳି ସକ୍ରିୟ' : 'Substitute Synced'}
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              {bundle.config.schoolName}
            </h3>
          </div>
        </div>

        {/* Classroom Binding Indicator, Selector, Companion Switch, Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBindDraftClass(settings.boundClass || selectedClass);
              setShowBindSetup(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-2 text-xs sm:text-sm font-extrabold text-emerald-200 cursor-pointer min-h-[40px]"
            title={isOr ? 'ଏହି TV ଡିଭାଇସ୍‌କୁ ଅନ୍ୟ ଶ୍ରେଣୀ ସହ ଯୋଡ଼ନ୍ତୁ' : 'Change bound class for this Smart TV'}
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>
              {settings.boundClass
                ? isOr
                  ? `ବାନ୍ଧିଥିବା ଶ୍ରେଣୀ: ${settings.boundClass}`
                  : `Bound: ${settings.boundClass}`
                : isOr
                ? 'TV ଶ୍ରେଣୀ ବାଛନ୍ତୁ'
                : 'Bind TV Class'}
            </span>
          </button>

          <select
            aria-label="Select Classroom"
            value={selectedClass}
            onChange={(e) => {
              const nextCls = e.target.value;
              setSelectedClass(nextCls);
              updateSettings({ boundClass: nextCls });
            }}
            className="rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer min-h-[40px]"
          >
            {unifiedClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Day"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value as DayId)}
            className="rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer min-h-[40px]"
          >
            {ALL_DAYS.map((d) => (
              <option key={d.id} value={d.id}>
                {isOr ? d.shortOr : d.shortEn}
              </option>
            ))}
          </select>

          {onSwitchToPhoneCompanion && (
            <button
              type="button"
              onClick={onSwitchToPhoneCompanion}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isOr ? 'ଶିକ୍ଷକ ଫୋନ୍ ମୋଡ୍' : 'Teacher Phone'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Toggle Fullscreen"
            className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white p-2.5 cursor-pointer min-h-[40px]"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* SMART TV DEVICE CLASS BINDING SETUP STEP */}
      {showBindSetup && (
        <div className="p-5 sm:p-8 bg-slate-900/95 border-b border-emerald-500/30 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                {isOr ? 'ସ୍ମାର୍ଟ TV ସେଟଅପ୍ · ସୋପାନ ୧' : 'Smart TV App Setup · Class Binding'}
              </p>
              <h4 className="text-xl sm:text-2xl font-extrabold text-white">
                {isOr
                  ? 'ଏହି TV / ପ୍ୟାନେଲ୍‌କୁ କେଉଁ ଶ୍ରେଣୀ ସହ ଯୋଡ଼ିବେ?'
                  : 'Bind This Smart TV Device to a Class'}
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                {isOr
                  ? 'ଶ୍ରେଣୀ ବାଛିଲେ ଏହି TV ଡିଭାଇସ୍‌ରେ କେବଳ ସେହି ଶ୍ରେଣୀର ପିରିଅଡ୍ ପାଇଁ ସ୍ମାର୍ଟ ବେଲ୍ ବାଜିବ।'
                  : 'Select the classroom where this Smart TV is mounted so automated bell triggers ring only for that class.'}
              </p>
            </div>
            {settings.boundClass && (
              <button
                type="button"
                onClick={() => setShowBindSetup(false)}
                className="rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {unifiedClasses.map((cls) => {
              const active = bindDraftClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setBindDraftClass(cls)}
                  className={`rounded-xl px-4 py-3.5 text-sm font-extrabold border-2 transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-md'
                      : 'border-white/15 bg-white/5 text-white hover:border-emerald-400/60 hover:bg-white/10'
                  }`}
                >
                  {cls}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!bindDraftClass) return;
                updateSettings({ boundClass: bindDraftClass });
                setSelectedClass(bindDraftClass);
                setShowBindSetup(false);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-5 py-3 text-sm font-extrabold cursor-pointer min-h-[46px]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? `${bindDraftClass} ସହ ଯୋଡ଼ନ୍ତୁ ଓ ଆରମ୍ଭ କରନ୍ତୁ`
                  : `Bind TV to ${bindDraftClass} & Start`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MAIN IFP CLASSROOM STAGE: ONLY PERIOD NUMBER, SUBJECT & TEACHER    */}
      {/* ================================================================== */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
          {/* Active Period Card: Period Number, Subject & Teacher Name ONLY */}
          <div className="lg:col-span-7 rounded-2xl border border-white/15 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/60 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-3.5 py-1 text-xs font-extrabold text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  {isOr ? 'ବର୍ତ୍ତମାନ ପିରିଅଡ୍' : 'CURRENT PERIOD'}
                </span>
                <span className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-white">
                  {now.toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  })}
                </span>
              </div>

              {activePeriod ? (
                <div className="space-y-5 pt-4">
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {isOr ? 'ପିରିଅଡ୍ ସଂଖ୍ୟା' : 'Period Number'}
                    </p>
                    <p className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-emerald-300">
                      {isOr ? `ପିରିଅଡ୍ ${activePeriod.periodNumber}` : `Period ${activePeriod.periodNumber}`}
                    </p>
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {isOr ? 'ବିଷୟ' : 'Subject'}
                    </p>
                    <h2 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
                      {activePeriod.subject}
                    </h2>
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ' : 'Teacher Name'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xl sm:text-2xl font-bold text-emerald-200">
                      <UserCheck className="w-6 h-6 shrink-0" />
                      <span>{activePeriod.teacherName}</span>
                      {activePeriod.isSubstitute && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-400/35">
                          {isOr
                            ? `ବଦଳି (${activePeriod.absentTeacherName})`
                            : `Sub: ${activePeriod.absentTeacherName}`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-lg font-bold text-slate-300 pt-8">
                  {isOr ? 'ଆଜି ପାଇଁ କୌଣସି ପିରିୟଡ୍ ନାହିଁ' : 'No scheduled periods for this class'}
                </p>
              )}
            </div>

            {isStateForThisClass && liveState?.phase === 'handover_complete' && (
              <div className="pt-4 border-t border-white/10 flex justify-end">
                <button
                  type="button"
                  onClick={handleReturnToBoard}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <span>{isOr ? 'ଲାଇଭ୍ ସମୟସାରଣୀ' : 'Live Schedule'}</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT 5 COLS: TODAY'S PERIOD LIST (Period Number, Subject, Teacher Name ONLY) */}
          <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-slate-900/90 p-5 space-y-3 overflow-y-auto max-h-[500px]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>
                  {isOr
                    ? `${selectedClass} — ପିରିଅଡ୍ ତାଲିକା`
                    : `${selectedClass} — Periods`}
                </span>
              </h4>
              <span className="text-[11px] text-slate-400 font-mono-tabular">
                {classPeriods.length} {isOr ? 'ପିରିୟଡ୍' : 'periods'}
              </span>
            </div>

            <div className="space-y-2">
              {classPeriods.map((period) => {
                const isCurrent = activePeriod?.periodNumber === period.periodNumber;
                const isNextIncoming =
                  showFloatingGraceBanner && liveState?.nextPeriodNumber === period.periodNumber;
                return (
                  <div
                    key={period.periodNumber}
                    className={`rounded-xl border p-3 transition-colors ${
                      isNextIncoming
                        ? 'border-amber-400/60 bg-amber-500/15'
                        : isCurrent
                        ? 'border-emerald-400/60 bg-emerald-500/15'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono-tabular font-extrabold px-2 py-0.5 rounded-md bg-white/10 text-white shrink-0">
                          P{period.periodNumber}
                        </span>
                        <span className="text-sm font-bold text-white truncate">
                          {period.subject}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-slate-300 truncate max-w-[45%] text-right">
                        {period.teacherName}
                        {period.isSubstitute && (
                          <span className="ml-1 text-amber-300 font-bold">
                            ({isOr ? 'ବଦଳି' : 'Sub'})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================== */}
      {/* NON-INTRUSIVE FLOATING BOTTOM-RIGHT CORNER GRACE BANNER            */}
      {/* Never covers or closes the active teaching screen!                 */}
      {/* ================================================================== */}
      {showFloatingGraceBanner && liveState && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 w-[min(92vw,420px)] rounded-2xl border-2 border-emerald-400 bg-slate-950/95 backdrop-blur-md text-white p-4 shadow-2xl shadow-black/60 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                <BellRing className="w-3.5 h-3.5 animate-bounce shrink-0" />
                <span>
                  {isOr ? 'ଅଣ-ବାଧାକାରୀ ପିରିୟଡ୍ ପରିବର୍ତ୍ତନ' : 'NON-INTRUSIVE HANDOVER'}
                </span>
                <span className="font-mono-tabular px-1.5 py-0.5 rounded bg-white/10 text-white">
                  {formatCountdownMMSS(graceRemainingSec)}
                </span>
              </div>

              <p className="text-sm font-extrabold text-white leading-snug">
                {isOr
                  ? `ପିରିୟଡ୍ ${liveState.currentPeriodNumber} ସମାପ୍ତ • ପରବର୍ତ୍ତୀ: ${liveState.nextSubject} (${liveState.nextTeacherName})`
                  : `Period ${liveState.currentPeriodNumber} Ended • Next: ${liveState.nextSubject} (${liveState.nextTeacherName})`}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {liveState.nextIsSubstitute && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-200 font-bold border border-amber-400/35">
                    {isOr ? 'ବଦଳି (Substitute)' : 'Substitute Period'}
                  </span>
                )}
                {liveState.incomingTeacherStatus === 'on_my_way' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 font-bold border border-emerald-400/40">
                    <CheckCircle2 className="w-3 h-3" />
                    {isOr
                      ? `${liveState.nextTeacherName} ଆସୁଛନ୍ତି!`
                      : `${liveState.nextTeacherName} is On The Way!`}
                  </span>
                ) : (
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <Volume2 className="w-3 h-3 text-emerald-400" />
                    {isOr
                      ? 'ଶିକ୍ଷକ ଫୋନ୍‌କୁ ଆଲର୍ଟ ପଠାଯାଇଛି'
                      : 'Alert sent to incoming teacher phone'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* TWO ONE-TAP GRACE CONTROLS */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={handleAddThreeMinGrace}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>{isOr ? '+3 ମିନିଟ୍ ଗ୍ରେସ୍' : '+3 Min Grace'}</span>
            </button>

            <button
              type="button"
              onClick={() => executeHandoverNow(liveState)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              <ArrowRightCircle className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ବର୍ତ୍ତମାନ ହସ୍ତାନ୍ତର' : 'Hand Over Now'}</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
