import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  ListChecks,
  Maximize2,
  Minimize2,
  Play,
  Presentation,
  Radio,
  Sparkles,
  StickyNote,
  UserCheck,
  Volume2,
  X,
  ArrowRightCircle,
  Timer,
  Smartphone,
} from 'lucide-react';
import type { Language, QuizQuestion } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';
import { playSequentialChimes, type BellChimeStyle } from '../../utils/smartBellEngine';
import { speakText } from '../../utils/speech';
import {
  ALL_DAYS,
  formatTime12h,
  parseTimeToMinutes,
  type DayId,
} from '../../utils/timetableEngine';
import {
  buildDemoClassXScienceStudyKit,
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

function InlineClassroomQuiz({ questions, lang }: { questions: QuizQuestion[]; lang: Language }) {
  const isOr = lang === 'or';
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
          <ListChecks className="w-5 h-5 text-emerald-400" />
          <span>{isOr ? 'ଶ୍ରେଣୀଗୃହ ଅଭ୍ୟାସ କୁଇଜ୍' : 'Classroom Practice Quiz'}</span>
        </h4>
        {!checked ? (
          <button
            type="button"
            onClick={() => setChecked(true)}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2 text-xs font-extrabold cursor-pointer"
          >
            {isOr ? 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ' : 'Reveal Answers'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSelected({});
              setChecked(false);
            }}
            className="rounded-xl bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            {isOr ? 'ପୁନଃ ଅଭ୍ୟାସ' : 'Reset Quiz'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {questions.map((q, qIdx) => {
          const picked = selected[qIdx];
          return (
            <div
              key={qIdx}
              className="rounded-2xl border border-white/15 bg-slate-900/90 p-4 space-y-3"
            >
              <p className="text-sm sm:text-base font-bold text-white leading-snug">
                {qIdx + 1}. {q.question}
              </p>
              <div className="grid grid-cols-1 gap-2">
                {q.options.map((opt, oIdx) => {
                  const isPicked = picked === oIdx;
                  const isCorrect = checked && oIdx === q.correctIndex;
                  const isWrong = checked && isPicked && oIdx !== q.correctIndex;
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => setSelected((prev) => ({ ...prev, [qIdx]: oIdx }))}
                      className={`text-left rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                        isCorrect
                          ? 'bg-emerald-600/35 border-emerald-400 text-emerald-100'
                          : isWrong
                          ? 'bg-red-600/35 border-red-400 text-red-100'
                          : isPicked
                          ? 'bg-sky-500/30 border-sky-400 text-white'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-mono-tabular font-bold mr-2">
                        {String.fromCharCode(65 + oIdx)}.
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>
              {checked && q.explanation && (
                <p className="text-xs text-emerald-200 bg-emerald-950/60 border border-emerald-500/30 rounded-lg px-3 py-2">
                  {q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ClassroomSmartPanelMode({
  lang,
  chimeStyle = 'tubular',
  onQuickAiLessonKit,
  onSwitchToPhoneCompanion,
}: ClassroomSmartPanelModeProps) {
  const isOr = lang === 'or';
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [bundle, setBundle] = useState(() => loadActiveTimetableBundle());
  const [kits, setKits] = useState<ScheduledStudyKit[]>(() => loadScheduledStudyKits());
  const [selectedClass, setSelectedClass] = useState<string>(() => {
    const saved = loadClassroomLiveState();
    if (saved?.className && bundle.config.classes.includes(saved.className)) {
      return saved.className;
    }
    const clsX = bundle.config.classes.find((c) => /class\s*x\b|class\s*10\b/i.test(c));
    return clsX || bundle.config.classes[0] || 'Class X';
  });
  const [selectedDay, setSelectedDay] = useState<DayId>(() =>
    getActiveWorkingDayId(bundle.config)
  );
  const [now, setNow] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Live Classroom Transition & Handover state
  const [liveState, setLiveState] = useState<ClassroomLiveState | null>(() =>
    loadClassroomLiveState()
  );

  // 5-Second Live Exhibition Demo countdown (null when idle)
  const [demoCountdown, setDemoCountdown] = useState<number | null>(null);
  const demoContextRef = useRef<{
    className: string;
    outgoing: ResolvedClassroomPeriod;
    incoming: ResolvedClassroomPeriod;
    demoKit: ScheduledStudyKit;
  } | null>(null);

  // Active Study Kit Presentation viewer toggles
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [showSpeakerNotes, setShowSpeakerNotes] = useState(true);
  const [showPracticeQuiz, setShowPracticeQuiz] = useState(false);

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
      const subPrefixOr = incoming.isSubstitute ? 'ବଦଳି ଶ୍ରେଣୀ। ' : '';
      const msgEn = `Period ${outgoingNum} ended. ${subPrefixEn}Next is Period ${incoming.periodNumber}, ${incoming.className}, ${incoming.subject}, by ${incoming.teacherName}.`;
      const msgOr = `ପିରିୟଡ୍ ${outgoingNum} ସମାପ୍ତ ହେଲା। ${subPrefixOr}ପରବର୍ତ୍ତୀ ପିରିୟଡ୍ ${incoming.periodNumber}, ${incoming.className}, ${incoming.subject}, ଶିକ୍ଷକ ${incoming.teacherName}।`;

      window.setTimeout(() => {
        if (isOr) {
          void speakText(msgOr, 'or', { playbackRate: 0.96 });
        } else {
          void speakText(msgEn, 'en', {
            playbackRate: 0.96,
            onEnd: () => {
              void speakText(msgOr, 'or', { playbackRate: 0.96 });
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
      setActiveSlideIdx(0);
      setShowPracticeQuiz(false);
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
      studyKit: buildDemoClassXScienceStudyKit(isOr),
      isDemoSample: true,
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

  const activeLaunchedKit = useMemo<ScheduledStudyKit | null>(() => {
    if (!isStateForThisClass || !liveState || liveState.phase !== 'handover_complete') {
      return null;
    }
    if (liveState.activeStudyKitId) {
      const byId = kits.find((k) => k.id === liveState.activeStudyKitId);
      if (byId) return byId;
    }
    return findScheduledStudyKit({
      dateIso: liveState.dateIso || todayIso,
      className: liveState.className,
      periodNumber: liveState.currentPeriodNumber,
      teacherName: liveState.currentTeacherName,
      kits,
    });
  }, [isStateForThisClass, kits, liveState, todayIso]);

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

        {/* Classroom Selector, 5-Sec Exhibition Demo, Companion Switch, Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Classroom"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer min-h-[40px]"
          >
            {bundle.config.classes.map((cls) => (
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

          <button
            type="button"
            onClick={startFiveSecondDemo}
            disabled={demoCountdown !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[40px] shadow-sm"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {demoCountdown !== null
                ? isOr
                  ? `ଡେମୋ ବେଲ୍ ${demoCountdown} ସେକେଣ୍ଡରେ...`
                  : `Transition in ${demoCountdown}s...`
                : isOr
                ? 'ପରବର୍ତ୍ତୀ ପିରିୟଡ୍ ଡେମୋ (5-Sec)'
                : 'Simulate Next Period Transition (5-Sec Demo)'}
            </span>
          </button>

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

      {/* LIVE 5-SECOND EXHIBITION DEMO COUNTDOWN RIBBON (NON-BLOCKING) */}
      {demoCountdown !== null && (
        <div className="px-5 py-2.5 bg-amber-500/20 border-b border-amber-400/30 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-bold text-amber-200">
            <Timer className="w-4 h-4 animate-spin shrink-0" />
            <span>
              {isOr
                ? `୫-ସେକେଣ୍ଡ ପ୍ରଦର୍ଶନୀ ଡେମୋ: ବର୍ତ୍ତମାନର ପିରିୟଡ୍ ${demoCountdown} ସେକେଣ୍ଡରେ ଶେଷ ହେବ — ଶିକ୍ଷକଙ୍କ ବୋର୍ଡ ବନ୍ଦ ନକରି କୋଣରେ ଗ୍ରେସ୍ ବ୍ୟାନର୍ ଓ ଫୋନ୍ ଆଲର୍ଟ ଆସିବ!`
                : `5-Sec Exhibition Demo: Period ending in ${demoCountdown}s — watch the soft chime, non-intrusive bottom-right grace banner, Teacher Phone alert & auto Study Kit launch!`}
            </span>
          </div>
          <span className="font-mono-tabular font-extrabold text-amber-300 text-base">
            00:0{demoCountdown}
          </span>
        </div>
      )}

      {/* ================================================================== */}
      {/* MAIN IFP CLASSROOM STAGE                                           */}
      {/* ================================================================== */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-6">
        {/* CASE A: HANDOVER COMPLETED + SCHEDULED STUDY KIT / SLIDES AUTO-LAUNCHED FULL-SCREEN */}
        {isStateForThisClass && liveState?.phase === 'handover_complete' && activeLaunchedKit ? (
          <div className="space-y-5 flex-1 flex flex-col">
            {/* Study Kit Presentation Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-950/70 border border-emerald-500/35 px-4 py-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isOr
                      ? `ସ୍ୱୟଂଚାଳିତ ଅଧ୍ୟୟନ କିଟ୍ ଖୋଲିଲା · ପିରିୟଡ୍ ${liveState.currentPeriodNumber} · ${liveState.className}`
                      : `AUTO-LAUNCHED STUDY KIT · PERIOD ${liveState.currentPeriodNumber} · ${liveState.className}`}
                  </span>
                  {liveState.startedByTeacherPhone && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/25 text-sky-200 border border-sky-400/30">
                      {isOr ? 'ଶିକ୍ଷକ ଫୋନ୍‌ରୁ ଆରମ୍ଭ' : 'Started via Teacher Phone'}
                    </span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white">
                  {activeLaunchedKit.studyKit?.kitTitle || activeLaunchedKit.attachment?.name}
                </h2>
                <p className="text-xs text-slate-300">
                  {liveState.currentSubject} · {liveState.currentTeacherName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeLaunchedKit.studyKit && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSpeakerNotes((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border cursor-pointer ${
                        showSpeakerNotes
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/15'
                      }`}
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଶିକ୍ଷକ ନୋଟ୍' : 'Speaker Notes'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowPracticeQuiz((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border cursor-pointer ${
                        showPracticeQuiz
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/15'
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଅଭ୍ୟାସ କୁଇଜ୍' : 'Practice Quiz'}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleReturnToBoard}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ବୋର୍ଡକୁ ଫେରନ୍ତୁ' : 'Exit Deck'}</span>
                </button>
              </div>
            </div>

            {/* Study Kit Slides OR Quiz OR Uploaded PDF/File Viewer */}
            {activeLaunchedKit.kitType === 'studykit' && activeLaunchedKit.studyKit ? (
              showPracticeQuiz ? (
                <InlineClassroomQuiz questions={activeLaunchedKit.studyKit.quiz} lang={lang} />
              ) : (
                (() => {
                  const slides = activeLaunchedKit.studyKit.slides;
                  const slide = slides[Math.min(activeSlideIdx, Math.max(0, slides.length - 1))];
                  if (!slide) return null;
                  return (
                    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
                      {/* SLIDE CANVAS */}
                      <div
                        className={`${
                          showSpeakerNotes ? 'lg:col-span-8' : 'lg:col-span-12'
                        } rounded-2xl border border-white/15 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/70 p-6 sm:p-8 flex flex-col justify-between space-y-6`}
                      >
                        <div className="space-y-5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300 font-mono-tabular">
                              {isOr ? 'ସ୍ଲାଇଡ୍' : 'SLIDE'} {slide.slideNumber} / {slides.length}
                            </span>
                            <ReadAloudButton
                              text={`${slide.title}. ${slide.bullets.join('. ')}`}
                              lang={lang}
                            />
                          </div>

                          <h3 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                            {slide.title}
                          </h3>

                          <ul className="space-y-3.5 text-base sm:text-lg text-slate-100">
                            {slide.bullets.map((bullet, idx) => (
                              <li key={idx} className="flex items-start gap-3">
                                <span className="w-6 h-6 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <span className="leading-relaxed">{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Slide Navigation Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
                          <button
                            type="button"
                            disabled={activeSlideIdx <= 0}
                            onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 px-4 py-2.5 text-xs sm:text-sm font-bold text-white cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>{isOr ? 'ପୂର୍ବ ସ୍ଲାଇଡ୍' : 'Previous'}</span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            {slides.map((s, idx) => (
                              <button
                                key={s.slideNumber}
                                type="button"
                                onClick={() => setActiveSlideIdx(idx)}
                                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                                  idx === activeSlideIdx
                                    ? 'w-8 bg-emerald-400'
                                    : 'w-2.5 bg-white/25 hover:bg-white/40'
                                }`}
                                aria-label={`Slide ${idx + 1}`}
                              />
                            ))}
                          </div>

                          <button
                            type="button"
                            disabled={activeSlideIdx >= slides.length - 1}
                            onClick={() =>
                              setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 cursor-pointer"
                          >
                            <span>{isOr ? 'ପରବର୍ତ୍ତୀ ସ୍ଲାଇଡ୍' : 'Next Slide'}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* TEACHER SPEAKER NOTES PANEL */}
                      {showSpeakerNotes && (
                        <aside className="lg:col-span-4 rounded-2xl border border-amber-400/30 bg-amber-950/35 p-5 flex flex-col justify-between space-y-4">
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                              <StickyNote className="w-4 h-4" />
                              <span>{isOr ? 'ଶିକ୍ଷକ ବକ୍ତବ୍ୟ ନୋଟ୍' : 'Teacher Speaker Notes'}</span>
                            </div>
                            <p className="text-sm sm:text-base text-amber-50/95 leading-relaxed">
                              {slide.speakerNotes}
                            </p>
                          </div>

                          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-xs text-slate-300 space-y-1">
                            <p className="font-bold text-white">
                              {isOr ? 'ଅଧ୍ୟାୟ ସାରାଂଶ' : 'Lesson Overview'}
                            </p>
                            <p>{activeLaunchedKit.studyKit.summary}</p>
                          </div>
                        </aside>
                      )}
                    </div>
                  );
                })()
              )
            ) : activeLaunchedKit.attachment ? (
              <div className="flex-1 rounded-2xl border border-white/15 bg-slate-900 p-5 flex flex-col items-center justify-center gap-4 text-center">
                {activeLaunchedKit.attachment.mimeType.startsWith('image/') ? (
                  <img
                    src={activeLaunchedKit.attachment.dataUrl}
                    alt={activeLaunchedKit.attachment.name}
                    className="max-h-[440px] rounded-xl border border-white/15 object-contain"
                  />
                ) : activeLaunchedKit.attachment.mimeType === 'application/pdf' ? (
                  <iframe
                    title={activeLaunchedKit.attachment.name}
                    src={activeLaunchedKit.attachment.dataUrl}
                    className="w-full h-[460px] rounded-xl bg-white"
                  />
                ) : (
                  <div className="space-y-3">
                    <FileText className="w-12 h-12 text-emerald-400 mx-auto" />
                    <p className="text-lg font-extrabold text-white">
                      {activeLaunchedKit.attachment.name}
                    </p>
                    <a
                      href={activeLaunchedKit.attachment.dataUrl}
                      download={activeLaunchedKit.attachment.name}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 px-5 py-2.5 text-sm font-extrabold"
                    >
                      {isOr ? 'ଫାଇଲ୍ ଡାଉନଲୋଡ୍ / ଖୋଲନ୍ତୁ' : 'Open / Download Attached Slides'}
                    </a>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : isStateForThisClass && liveState?.phase === 'handover_complete' && !activeLaunchedKit ? (
          /* CASE B: HANDOVER COMPLETED, NO STUDY KIT ATTACHED -> CLEAN WELCOME BOARD + QUICK AI LESSON KIT */
          <div className="flex-1 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-emerald-950/60 to-slate-900 p-8 flex flex-col items-center justify-center text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isOr
                  ? `ପିରିୟଡ୍ ${liveState.currentPeriodNumber} ଆରମ୍ଭ ହେଲା`
                  : `Period ${liveState.currentPeriodNumber} Now Active`}
              </span>
            </div>

            <div className="space-y-2 max-w-xl">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
                {liveState.className} · {liveState.currentSubject}
              </h2>
              <p className="text-base sm:text-lg font-semibold text-emerald-200">
                {isOr ? 'ଶିକ୍ଷକ:' : 'Welcome,'} {liveState.currentTeacherName}
                {liveState.nextIsSubstitute && (
                  <span className="ml-2 inline-flex px-2.5 py-0.5 rounded-full text-xs bg-amber-400/20 text-amber-200 border border-amber-400/35">
                    {isOr ? 'ବଦଳି ଶିକ୍ଷକ' : 'Substitute Teacher'}
                  </span>
                )}
              </p>
              <p className="text-sm text-slate-300 pt-1">
                {isOr
                  ? 'ଏହି ପିରିୟଡ୍ ପାଇଁ କୌଣସି ପୂର୍ବ-ନିର୍ଦ୍ଧାରିତ ଅଧ୍ୟୟନ କିଟ୍ କିମ୍ବା ସ୍ଲାଇଡ୍ ସଂଯୁକ୍ତ ନାହିଁ। ଗୋଟିଏ ଟ୍ୟାପ୍‌ରେ ତୁରନ୍ତ AI ପାଠ୍ୟ କିଟ୍ ତିଆରି କରନ୍ତୁ!'
                  : 'No pre-scheduled Study Kit or slide deck is attached to this period yet. Generate a ready-to-teach lesson deck in one tap.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {onQuickAiLessonKit && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickAiLessonKit({
                      className: liveState.className,
                      subject: liveState.currentSubject,
                      periodNumber: liveState.currentPeriodNumber,
                      teacherName: liveState.currentTeacherName,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-6 py-3.5 text-sm font-extrabold cursor-pointer shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isOr ? 'ତୁରନ୍ତ AI ପାଠ୍ୟ କିଟ୍ ତିଆରି କରନ୍ତୁ' : 'Quick AI Lesson Kit'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnToBoard}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white px-5 py-3.5 text-sm font-bold cursor-pointer"
              >
                <span>{isOr ? 'ସମୟସାରଣୀ ବୋର୍ଡ ଦେଖନ୍ତୁ' : 'View Classroom Board'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* CASE C: ACTIVE TEACHING BOARD (NEVER COVERED OR INTERRUPTED DURING GRACE WINDOW!) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
            {/* Active Teaching Board Canvas */}
            <div className="lg:col-span-7 rounded-2xl border border-white/15 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/60 p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-3.5 py-1 text-xs font-extrabold text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {isOr ? 'ସକ୍ରିୟ ଶିକ୍ଷାଦାନ ସ୍କ୍ରିନ୍' : 'ACTIVE TEACHING SCREEN'}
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
                  <div className="space-y-2.5 pt-2">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {activePeriod.className} ·{' '}
                      {isOr ? `ପିରିୟଡ୍ ${activePeriod.periodNumber}` : `Period ${activePeriod.periodNumber}`}{' '}
                      · {activePeriod.timeRange12h}
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                      {activePeriod.subject}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2.5 text-sm sm:text-base font-semibold text-emerald-200">
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>{activePeriod.teacherName}</span>
                      {activePeriod.isSubstitute && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-400/35">
                          {isOr
                            ? `ବଦଳି (${activePeriod.absentTeacherName} ଙ୍କ ସ୍ଥାନରେ)`
                            : `Substitute for ${activePeriod.absentTeacherName}`}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-lg font-bold text-slate-300">
                    {isOr ? 'ଆଜି ପାଇଁ କୌଣସି ପିରିୟଡ୍ ନାହିଁ' : 'No scheduled periods for this class'}
                  </p>
                )}

                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {isOr ? 'ଅଣ-ବାଧାକାରୀ ପିରିୟଡ୍ ପରିବର୍ତ୍ତନ ସୁରକ୍ଷା' : 'Non-Intrusive Class Continuity Guard'}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {isOr
                      ? 'ପିରିୟଡ୍ ସମାପ୍ତ ହେଲେ ଏହି ଶିକ୍ଷାଦାନ ସ୍କ୍ରିନ୍ ହଠାତ୍ ବନ୍ଦ ହେବ ନାହିଁ — ତଳ-ଡାହାଣ କୋଣରେ "+3 Min Grace" ଓ "Hand Over Now" ବଟନ୍ ସହ ସୂଚନା ବ୍ୟାନର୍ ଦେଖାଯିବ।'
                      : 'When a period ends, this active board stays completely uninterrupted. A soft single bell chime + voice announcement plays and a compact bottom-right corner banner offers +3 Min Grace or Hand Over Now.'}
                  </p>
                </div>
              </div>

              {/* Quick Actions for Active Period */}
              {activePeriod && (
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/10">
                  {activePeriod.scheduledKit ? (
                    <button
                      type="button"
                      onClick={() => {
                        const openNow: ClassroomLiveState = {
                          roomId: 'default',
                          className: activePeriod.className,
                          day: selectedDay,
                          dateIso: todayIso,
                          phase: 'handover_complete',
                          currentPeriodNumber: activePeriod.periodNumber,
                          currentSubject: activePeriod.subject,
                          currentTeacherId: activePeriod.teacherId,
                          currentTeacherName: activePeriod.teacherName,
                          nextPeriodNumber: null,
                          nextSubject: null,
                          nextTeacherId: null,
                          nextTeacherName: null,
                          nextIsSubstitute: activePeriod.isSubstitute,
                          nextAbsentTeacherName: activePeriod.absentTeacherName,
                          graceEndsAtMs: null,
                          graceExtendedCount: 0,
                          incomingTeacherStatus: 'in_class',
                          activeStudyKitId: activePeriod.scheduledKit?.id ?? null,
                          demoMode: false,
                          updatedAt: Date.now(),
                        };
                        setLiveState(openNow);
                        setActiveSlideIdx(0);
                        saveClassroomLiveState(openNow);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {isOr ? 'ସଂଯୁକ୍ତ ଅଧ୍ୟୟନ କିଟ୍ ଖୋଲନ୍ତୁ' : 'Open Attached Study Kit'}
                      </span>
                    </button>
                  ) : (
                    onQuickAiLessonKit && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickAiLessonKit({
                            className: activePeriod.className,
                            subject: activePeriod.subject,
                            periodNumber: activePeriod.periodNumber,
                            teacherName: activePeriod.teacherName,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 px-4 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>{isOr ? 'Quick AI Lesson Kit' : 'Quick AI Lesson Kit'}</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* RIGHT 5 COLS: TODAY'S CLASS PERIOD TIMELINE (TIMETABLE + SUBSTITUTES + ATTACHED KITS) */}
            <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-slate-900/90 p-5 space-y-3 overflow-y-auto max-h-[500px]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  <span>
                    {isOr
                      ? `${selectedClass} — ଆଜିର ପିରିୟଡ୍ ସୂଚୀ`
                      : `${selectedClass} — Today's Synced Schedule`}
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
                        <span className="text-[11px] font-mono-tabular text-slate-300 shrink-0">
                          {formatTime12h(period.startTime)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-xs">
                        <span className="text-slate-300 truncate">
                          {period.teacherName}
                          {period.isSubstitute && (
                            <span className="ml-1.5 text-amber-300 font-bold">
                              ({isOr ? 'ବଦଳି' : 'Sub'})
                            </span>
                          )}
                        </span>
                        {period.scheduledKit ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                            <Presentation className="w-3 h-3" />
                            {isOr ? 'କିଟ୍ ସଂଯୁକ୍ତ' : 'Kit Ready'}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">
                            {isOr ? 'ସ୍ଲାଇଡ୍ ନାହିଁ' : 'No kit'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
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
