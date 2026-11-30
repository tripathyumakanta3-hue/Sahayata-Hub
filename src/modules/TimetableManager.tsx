import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  UserCheck,
  Users,
  Plus,
  Trash2,
  RefreshCw,
  Printer,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Settings2,
  Lock,
  ShieldCheck,
  Pin,
  Clock,
  BookOpen,
  XCircle,
  CalendarClock,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import type { Language } from '../types';
import {
  ALL_DAYS,
  DEFAULT_TIMETABLE_CONFIG,
  computeDailyAdjustments,
  expandPeriodLockCells,
  exportAdjustmentSlipHtml,
  formatCompactTimeRange,
  formatMinutesToHHMM,
  generateClashFreeTimetable,
  getActivePeriodCountForDay,
  getPeriodEventForDay,
  getPrimaryScheduleProfile,
  getProfileForDay,
  isTeacherAvailableAt,
  loadSavedTimetableConfig,
  loadSavedTimetableResult,
  parseTimeToMinutes,
  renumberProfilePeriods,
  resolvePeriodIndicesForLock,
  saveTimetableConfig,
  saveTimetableResult,
  syncPeriodsPerDayFromProfiles,
  validateTimetableConstraints,
  type BellScheduleEvent,
  type ClassSubjectAllocation,
  type DayId,
  type GeneratedTimetable,
  type PeriodLockRule,
  type PeriodLockSlotPreset,
  type PinPosition,
  type PinnedSubjectRule,
  type TeacherInput,
  type TimetableConfig,
} from '../utils/timetableEngine';
import {
  exportClassWiseExcel,
  exportClassWisePdf,
  exportTeacherWiseExcel,
  exportTeacherWisePdf,
} from '../utils/timetableExports';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { BellScheduleSettings } from '../components/timetable/BellScheduleSettings';

interface TimetableManagerProps {
  lang: Language;
}

function getDefaultDayId(days: DayId[]): DayId {
  const jsDay = new Date().getDay();
  const map: Record<number, DayId> = {
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  const today = map[jsDay];
  if (today && days.includes(today)) return today;
  return days[0] ?? 'mon';
}

export function TimetableManager({ lang }: TimetableManagerProps) {
  const isOr = lang === 'or';

  const [config, setConfig] = useState<TimetableConfig>(() => loadSavedTimetableConfig());
  const [seed, setSeed] = useState(0);
  const [timetable, setTimetable] = useState<GeneratedTimetable>(() => {
    const saved = loadSavedTimetableResult();
    if (saved) return saved;
    return generateClashFreeTimetable(loadSavedTimetableConfig(), 0);
  });

  const [subView, setSubView] = useState<
    'classGrid' | 'teacherGrid' | 'timings' | 'rules' | 'setup' | 'adjustment'
  >('classGrid');

  // Class & Teacher grid filters
  const [selectedClass, setSelectedClass] = useState<string>(
    () => config.classes[0] ?? 'Class VI'
  );
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    () => config.teachers[0]?.id ?? ''
  );

  // Setup: Class-wise subject editor state
  const [setupClassTab, setSetupClassTab] = useState<string>(
    () => config.classes[0] ?? 'Class VI'
  );
  const [newClassName, setNewClassName] = useState('');
  const [newAllocSubject, setNewAllocSubject] = useState('');
  const [newAllocTeacherId, setNewAllocTeacherId] = useState<string>(
    () => config.teachers[0]?.id ?? ''
  );
  const [newAllocWeeklyLimit, setNewAllocWeeklyLimit] = useState<number>(4);

  // Setup: Add teacher form state
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherSubject, setNewTeacherSubject] = useState('');
  const [newTeacherMaxWeekly, setNewTeacherMaxWeekly] = useState(28);
  const [newTeacherAvailDays, setNewTeacherAvailDays] = useState<DayId[]>(() => [...config.days]);
  const [newTeacherBlockedPeriods, setNewTeacherBlockedPeriods] = useState<number[]>([]);
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);

  // Rules & Locking: New Pinned Subject form state
  const [pinSubject, setPinSubject] = useState('');
  const [pinPosition, setPinPosition] = useState<PinPosition>('last');
  const [pinAllClasses, setPinAllClasses] = useState(true);
  const [pinSelectedClasses, setPinSelectedClasses] = useState<string[]>([]);

  // Rules & Locking: Period Locking Engine form state (exact Day + Slot + Classes)
  const [lockSubject, setLockSubject] = useState('');
  const [lockTeacherId, setLockTeacherId] = useState('');
  const [lockSupervisor, setLockSupervisor] = useState('');
  const [lockDays, setLockDays] = useState<DayId[]>(() =>
    config.days.includes('sat') ? ['sat'] : [config.days[config.days.length - 1] ?? 'sat']
  );
  const [lockSlotPreset, setLockSlotPreset] = useState<PeriodLockSlotPreset>('first');
  const [lockCustomPeriods, setLockCustomPeriods] = useState<number[]>([0]);
  const [lockAllClasses, setLockAllClasses] = useState(true);
  const [lockSelectedClasses, setLockSelectedClasses] = useState<string[]>([]);
  const [lockDeductQuota, setLockDeductQuota] = useState(true);

  // Daily Adjustment (Substitution) state
  const [adjustmentDay, setAdjustmentDay] = useState<DayId>(() => getDefaultDayId(config.days));
  const [absentIds, setAbsentIds] = useState<string[]>([]);
  const [manualOverrides, setManualOverrides] = useState<Record<string, string | null>>({});

  // Download / Export Timetable toolbar state
  const [exportMode, setExportMode] = useState<'classWise' | 'teacherWise'>('classWise');
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // Live pre-generation constraint validation
  const liveValidation = useMemo(() => validateTimetableConstraints(config), [config]);

  useEffect(() => {
    saveTimetableConfig(config);
  }, [config]);

  useEffect(() => {
    if (!config.classes.includes(selectedClass) && config.classes.length > 0) {
      setSelectedClass(config.classes[0]);
    }
    if (!config.classes.includes(setupClassTab) && config.classes.length > 0) {
      setSetupClassTab(config.classes[0]);
    }
    if (!config.teachers.some((t) => t.id === selectedTeacherId) && config.teachers.length > 0) {
      setSelectedTeacherId(config.teachers[0].id);
    }
    if (!config.teachers.some((t) => t.id === newAllocTeacherId) && config.teachers.length > 0) {
      setNewAllocTeacherId(config.teachers[0].id);
    }
    if (!config.days.includes(adjustmentDay) && config.days.length > 0) {
      setAdjustmentDay(config.days[0]);
    }
  }, [config, selectedClass, setupClassTab, selectedTeacherId, newAllocTeacherId, adjustmentDay]);

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const cs of config.classSubjects) {
      if (cs.subject.trim()) set.add(cs.subject.trim());
    }
    for (const t of config.teachers) {
      if (t.subject.trim()) set.add(t.subject.trim());
    }
    return Array.from(set).sort();
  }, [config.classSubjects, config.teachers]);

  const teacherMap = useMemo(
    () => new Map(config.teachers.map((t) => [t.id, t])),
    [config.teachers]
  );

  const teacherAssignedWeeklyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cs of config.classSubjects) {
      map.set(cs.teacherId, (map.get(cs.teacherId) ?? 0) + cs.weeklyLimit);
    }
    return map;
  }, [config.classSubjects]);

  const expandedPeriodLocks = useMemo(() => expandPeriodLockCells(config), [config]);

  const lockMatrixByDayPeriod = useMemo(() => {
    const map = new Map<string, { subjects: string[]; classCount: number; allClasses: boolean }>();
    for (const day of config.days) {
      for (let p = 0; p < config.periodsPerDay; p++) {
        const matches = expandedPeriodLocks.filter((c) => c.day === day && c.periodIndex === p);
        if (matches.length === 0) continue;
        const subjects = Array.from(new Set(matches.map((m) => m.rule.subject)));
        const classesSet = new Set(matches.map((m) => m.className));
        map.set(`${day}::${p}`, {
          subjects,
          classCount: classesSet.size,
          allClasses: classesSet.size === config.classes.length && config.classes.length > 0,
        });
      }
    }
    return map;
  }, [config.days, config.periodsPerDay, config.classes.length, expandedPeriodLocks]);

  // Keep TeacherInput.classes synced with classSubjects for Daily Adjustment matching
  const syncTeacherClasses = (nextConfig: TimetableConfig): TimetableConfig => {
    const classesByTeacher = new Map<string, Set<string>>();
    for (const cs of nextConfig.classSubjects) {
      const set = classesByTeacher.get(cs.teacherId) ?? new Set<string>();
      set.add(cs.className);
      classesByTeacher.set(cs.teacherId, set);
    }
    return {
      ...nextConfig,
      teachers: nextConfig.teachers.map((t) => ({
        ...t,
        classes: Array.from(classesByTeacher.get(t.id) ?? []),
      })),
    };
  };

  const applyConfigAndRegenerate = (rawNext: TimetableConfig, nextSeed = seed + 1) => {
    const synced = syncTeacherClasses(rawNext);
    setConfig(synced);
    const check = validateTimetableConstraints(synced);
    if (check.isValid) {
      const generated = generateClashFreeTimetable(synced, nextSeed);
      setSeed(nextSeed);
      setTimetable(generated);
      saveTimetableResult(generated);
      setManualOverrides({});
    }
  };

  const handleVerifyAndGenerate = (nextSeed = seed + 1) => {
    const check = validateTimetableConstraints(config);
    if (!check.isValid) {
      setSubView('rules');
      return;
    }
    const generated = generateClashFreeTimetable(config, nextSeed);
    setSeed(nextSeed);
    setTimetable(generated);
    saveTimetableResult(generated);
    setManualOverrides({});
  };

  const handleResetDemo = () => {
    setConfig(DEFAULT_TIMETABLE_CONFIG);
    const generated = generateClashFreeTimetable(DEFAULT_TIMETABLE_CONFIG, 0);
    setSeed(0);
    setTimetable(generated);
    saveTimetableResult(generated);
    setAbsentIds([]);
    setManualOverrides({});
    setSelectedClass(DEFAULT_TIMETABLE_CONFIG.classes[0]);
    setSetupClassTab(DEFAULT_TIMETABLE_CONFIG.classes[0]);
    setSelectedTeacherId(DEFAULT_TIMETABLE_CONFIG.teachers[0].id);
  };

  // --- Setup Handlers ---
  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newClassName.trim();
    if (!cleaned || config.classes.includes(cleaned)) return;
    const nextConfig: TimetableConfig = {
      ...config,
      classes: [...config.classes, cleaned],
    };
    setNewClassName('');
    setSetupClassTab(cleaned);
    applyConfigAndRegenerate(nextConfig);
  };

  const handleRemoveClass = (cls: string) => {
    if (config.classes.length <= 1) return;
    const nextClassTeachers = { ...config.classTeachers };
    delete nextClassTeachers[cls];
    const nextPeriodLocks = config.periodLocks
      .map((r) => ({
        ...r,
        classes: r.classes.filter((c) => c !== cls),
      }))
      .filter((r, idx) => config.periodLocks[idx].classes.length === 0 || r.classes.length > 0);
    const nextConfig: TimetableConfig = {
      ...config,
      classes: config.classes.filter((c) => c !== cls),
      classSubjects: config.classSubjects.filter((cs) => cs.className !== cls),
      classTeachers: nextClassTeachers,
      pinnedRules: config.pinnedRules.map((r) => ({
        ...r,
        classes: r.classes.filter((c) => c !== cls),
      })),
      periodLocks: nextPeriodLocks,
    };
    applyConfigAndRegenerate(nextConfig);
  };

  const handleToggleDay = (dayId: DayId) => {
    const exists = config.days.includes(dayId);
    if (exists && config.days.length <= 1) return;
    const nextDays = exists
      ? config.days.filter((d) => d !== dayId)
      : ALL_DAYS.map((d) => d.id).filter((id) => id === dayId || config.days.includes(id));
    const nextPeriodLocks = config.periodLocks
      .map((r) => ({
        ...r,
        days: r.days.filter((d) => nextDays.includes(d)),
      }))
      .filter((r) => r.days.length > 0);
    applyConfigAndRegenerate({ ...config, days: nextDays, periodLocks: nextPeriodLocks });
  };

  const handleChangePeriodsPerDay = (periods: number) => {
    const clamped = Math.min(9, Math.max(4, periods));
    const primary = getPrimaryScheduleProfile(config);
    const updatedProfiles = config.scheduleProfiles.map((prof) => {
      if (prof.id !== primary.id) return prof;
      const events: BellScheduleEvent[] = [...prof.events];
      const currentPeriods = events.filter((e) => e.type === 'period').length;
      if (clamped > currentPeriods) {
        const toAdd = clamped - currentPeriods;
        for (let i = 0; i < toAdd; i++) {
          const lastEv = events[events.length - 1];
          const startMin = lastEv ? parseTimeToMinutes(lastEv.endTime) : 9 * 60 + 45;
          const endMin = Math.min(22 * 60, startMin + 40);
          events.push({
            id: `ev-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            type: 'period',
            label: `Period ${currentPeriods + i + 1}`,
            periodNumber: currentPeriods + i + 1,
            startTime: formatMinutesToHHMM(startMin),
            endTime: formatMinutesToHHMM(endMin),
          });
        }
      } else if (clamped < currentPeriods) {
        let toRemove = currentPeriods - clamped;
        for (let idx = events.length - 1; idx >= 0 && toRemove > 0; idx--) {
          if (events[idx].type === 'period') {
            events.splice(idx, 1);
            toRemove -= 1;
          }
        }
      }
      return {
        ...prof,
        events: renumberProfilePeriods(events),
      };
    });

    const nextTeachers = config.teachers.map((t) => ({
      ...t,
      unavailablePeriods: t.unavailablePeriods.filter((p) => p < clamped),
    }));
    const nextPeriodLocks = config.periodLocks.map((r) => ({
      ...r,
      periodIndices:
        r.slotPreset === 'custom'
          ? r.periodIndices.filter((p) => p >= 0 && p < clamped)
          : r.periodIndices,
    }));
    setLockCustomPeriods((prev) => {
      const valid = prev.filter((p) => p < clamped);
      return valid.length > 0 ? valid : [0];
    });
    applyConfigAndRegenerate(
      syncPeriodsPerDayFromProfiles({
        ...config,
        periodsPerDay: clamped,
        scheduleProfiles: updatedProfiles,
        teachers: nextTeachers,
        periodLocks: nextPeriodLocks,
      })
    );
  };

  const handleAddClassSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const subj = newAllocSubject.trim();
    if (!subj || !newAllocTeacherId || !setupClassTab) return;
    const nextAlloc: ClassSubjectAllocation = {
      id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      className: setupClassTab,
      subject: subj,
      teacherId: newAllocTeacherId,
      weeklyLimit: Math.max(1, Math.min(12, Number(newAllocWeeklyLimit) || 4)),
    };
    setNewAllocSubject('');
    applyConfigAndRegenerate({
      ...config,
      classSubjects: [...config.classSubjects, nextAlloc],
    });
  };

  const handleUpdateClassSubject = (
    allocId: string,
    patch: Partial<Pick<ClassSubjectAllocation, 'teacherId' | 'weeklyLimit' | 'subject'>>
  ) => {
    const next = {
      ...config,
      classSubjects: config.classSubjects.map((cs) =>
        cs.id === allocId ? { ...cs, ...patch } : cs
      ),
    };
    applyConfigAndRegenerate(next);
  };

  const handleRemoveClassSubject = (allocId: string) => {
    applyConfigAndRegenerate({
      ...config,
      classSubjects: config.classSubjects.filter((cs) => cs.id !== allocId),
    });
  };

  const handleAddTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeacherName.trim() || !newTeacherSubject.trim()) return;
    const newTeacher: TeacherInput = {
      id: `t-${Date.now()}`,
      name: newTeacherName.trim(),
      subject: newTeacherSubject.trim(),
      classes: [],
      periodsPerClassPerWeek: 4,
      availableDays:
        newTeacherAvailDays.length > 0 ? [...newTeacherAvailDays] : [...config.days],
      unavailablePeriods: [...newTeacherBlockedPeriods],
      maxWeeklyPeriods: Math.max(1, Math.min(54, Number(newTeacherMaxWeekly) || 28)),
    };
    setNewTeacherName('');
    setNewTeacherSubject('');
    setNewTeacherBlockedPeriods([]);
    applyConfigAndRegenerate({
      ...config,
      teachers: [...config.teachers, newTeacher],
    });
  };

  const handleUpdateTeacher = (teacherId: string, patch: Partial<TeacherInput>) => {
    applyConfigAndRegenerate({
      ...config,
      teachers: config.teachers.map((t) => (t.id === teacherId ? { ...t, ...patch } : t)),
    });
  };

  const handleToggleTeacherDay = (teacher: TeacherInput, day: DayId) => {
    const has = teacher.availableDays.includes(day);
    if (has && teacher.availableDays.length <= 1) return;
    const nextDays = has
      ? teacher.availableDays.filter((d) => d !== day)
      : ALL_DAYS.map((d) => d.id).filter((id) => id === day || teacher.availableDays.includes(id));
    handleUpdateTeacher(teacher.id, { availableDays: nextDays });
  };

  const handleToggleTeacherBlockedPeriod = (teacher: TeacherInput, periodIdx: number) => {
    const blocked = teacher.unavailablePeriods.includes(periodIdx);
    const nextBlocked = blocked
      ? teacher.unavailablePeriods.filter((p) => p !== periodIdx)
      : [...teacher.unavailablePeriods, periodIdx].sort((a, b) => a - b);
    handleUpdateTeacher(teacher.id, { unavailablePeriods: nextBlocked });
  };

  const handleRemoveTeacher = (id: string) => {
    if (config.teachers.length <= 1) return;
    const nextClassTeachers: Record<string, string> = {};
    for (const [cls, tid] of Object.entries(config.classTeachers)) {
      if (tid !== id) nextClassTeachers[cls] = tid;
    }
    setAbsentIds((prev) => prev.filter((aid) => aid !== id));
    applyConfigAndRegenerate({
      ...config,
      teachers: config.teachers.filter((t) => t.id !== id),
      classSubjects: config.classSubjects.filter((cs) => cs.teacherId !== id),
      classTeachers: nextClassTeachers,
      periodLocks: config.periodLocks.map((r) =>
        r.teacherId === id ? { ...r, teacherId: undefined } : r
      ),
    });
  };

  // --- Rule-Locking Handlers ---
  const handleToggleClassTeacherRule = () => {
    applyConfigAndRegenerate({
      ...config,
      enforceClassTeacherFirstPeriod: !config.enforceClassTeacherFirstPeriod,
    });
  };

  const handleAssignClassTeacher = (cls: string, teacherId: string) => {
    const nextMap = { ...config.classTeachers };
    if (!teacherId) {
      delete nextMap[cls];
    } else {
      nextMap[cls] = teacherId;
    }
    applyConfigAndRegenerate({ ...config, classTeachers: nextMap });
  };

  const handleAddPinnedRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinSubject.trim();
    if (!cleaned) return;
    const newRule: PinnedSubjectRule = {
      id: `pin-${Date.now()}`,
      subject: cleaned,
      position: pinPosition,
      classes: pinAllClasses ? [] : pinSelectedClasses.filter((c) => config.classes.includes(c)),
    };
    setPinSubject('');
    setPinSelectedClasses([]);
    applyConfigAndRegenerate({
      ...config,
      pinnedRules: [...config.pinnedRules, newRule],
    });
  };

  const handleRemovePinnedRule = (ruleId: string) => {
    applyConfigAndRegenerate({
      ...config,
      pinnedRules: config.pinnedRules.filter((r) => r.id !== ruleId),
    });
  };

  // --- Period Locking Engine Handlers ---
  const handleToggleLockDay = (day: DayId) => {
    setLockDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleToggleCustomLockPeriod = (periodIdx: number) => {
    setLockCustomPeriods((prev) =>
      prev.includes(periodIdx)
        ? prev.filter((p) => p !== periodIdx)
        : [...prev, periodIdx].sort((a, b) => a - b)
    );
  };

  const handleAddPeriodLock = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSubject = lockSubject.trim();
    const validDays = lockDays.filter((d) => config.days.includes(d));
    const validCustomPeriods = lockCustomPeriods.filter(
      (p) => p >= 0 && p < config.periodsPerDay
    );
    if (!cleanedSubject || validDays.length === 0) return;
    if (lockSlotPreset === 'custom' && validCustomPeriods.length === 0) return;
    const targetClasses = lockAllClasses
      ? []
      : lockSelectedClasses.filter((c) => config.classes.includes(c));
    if (!lockAllClasses && targetClasses.length === 0) return;

    const newLock: PeriodLockRule = {
      id: `lock-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      subject: cleanedSubject,
      teacherId: lockTeacherId || undefined,
      supervisorLabel: lockTeacherId
        ? undefined
        : lockSupervisor.trim() || 'All Staff / Mentors',
      days: ALL_DAYS.map((d) => d.id).filter((d) => validDays.includes(d)),
      slotPreset: lockSlotPreset,
      periodIndices: lockSlotPreset === 'custom' ? validCustomPeriods : [],
      classes: targetClasses,
      deductFromSubjectQuota: lockDeductQuota,
    };

    setLockSubject('');
    setLockSupervisor('');
    setLockTeacherId('');
    setLockSelectedClasses([]);

    applyConfigAndRegenerate({
      ...config,
      periodLocks: [...config.periodLocks, newLock],
    });
  };

  const handleApplyPeriodLockPreset = (
    presetKey: 'mass_drill' | 'club_activities' | 'morning_yoga'
  ) => {
    const satOrLastDay: DayId = config.days.includes('sat')
      ? 'sat'
      : config.days[config.days.length - 1] ?? 'sat';
    const monOrFirstDay: DayId = config.days.includes('mon')
      ? 'mon'
      : config.days[0] ?? 'mon';

    const presetRule: PeriodLockRule =
      presetKey === 'mass_drill'
        ? {
            id: `lock-mass-drill-${Date.now()}`,
            subject: 'Mass Drill & Assembly',
            supervisorLabel: 'PET & All Staff',
            days: [satOrLastDay],
            slotPreset: 'first',
            periodIndices: [0],
            classes: [],
            deductFromSubjectQuota: true,
          }
        : presetKey === 'club_activities'
        ? {
            id: `lock-club-activities-${Date.now()}`,
            subject: 'Club & Co-Curricular Activities',
            supervisorLabel: 'Club Mentors / All Staff',
            days: [satOrLastDay],
            slotPreset: 'last_two',
            periodIndices: [Math.max(0, config.periodsPerDay - 2), config.periodsPerDay - 1],
            classes: [],
            deductFromSubjectQuota: true,
          }
        : {
            id: `lock-morning-yoga-${Date.now()}`,
            subject: 'Yoga & Moral Assembly',
            supervisorLabel: 'All Staff / Faculty',
            days: [monOrFirstDay],
            slotPreset: 'first',
            periodIndices: [0],
            classes: [],
            deductFromSubjectQuota: true,
          };

    // Replace any existing lock that occupies the exact same day+slot preset so quick presets never clash
    const presetPeriods = resolvePeriodIndicesForLock(presetRule, config.periodsPerDay);
    const nonOverlapping = config.periodLocks.filter((existing) => {
      const existingPeriods = resolvePeriodIndicesForLock(existing, config.periodsPerDay);
      const dayOverlap = existing.days.some((d) => presetRule.days.includes(d));
      const periodOverlap = existingPeriods.some((p) => presetPeriods.includes(p));
      return !(dayOverlap && periodOverlap);
    });

    applyConfigAndRegenerate({
      ...config,
      periodLocks: [...nonOverlapping, presetRule],
    });
  };

  const handleRemovePeriodLock = (ruleId: string) => {
    applyConfigAndRegenerate({
      ...config,
      periodLocks: config.periodLocks.filter((r) => r.id !== ruleId),
    });
  };

  const handleToggleAbsent = (id: string) => {
    setManualOverrides({});
    setAbsentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExportTimetable = (format: 'excel' | 'pdf') => {
    try {
      let filename = '';
      if (exportMode === 'classWise') {
        filename =
          format === 'excel'
            ? exportClassWiseExcel(config, timetable)
            : exportClassWisePdf(config, timetable);
      } else {
        filename =
          format === 'excel'
            ? exportTeacherWiseExcel(config, timetable)
            : exportTeacherWisePdf(config, timetable);
      }
      setExportFeedback(
        isOr
          ? `ସଫଳତାର ସହ ଡାଉନଲୋଡ୍ ହେଲା: ${filename}`
          : `Downloaded ${filename}`
      );
    } catch {
      setExportFeedback(
        isOr
          ? 'ଫାଇଲ୍ ଏକ୍ସପୋର୍ଟ କରିବାରେ ତ୍ରୁଟି ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Could not generate export file. Please try again.'
      );
    }
  };

  const adjustments = useMemo(
    () =>
      computeDailyAdjustments(
        timetable,
        config.teachers,
        adjustmentDay,
        absentIds,
        manualOverrides
      ),
    [timetable, config.teachers, adjustmentDay, absentIds, manualOverrides]
  );

  const dayLabel = (id: DayId, full = false) => {
    const meta = ALL_DAYS.find((d) => d.id === id);
    if (!meta) return id;
    if (isOr) return full ? meta.fullOr : meta.shortOr;
    return full ? meta.fullEn : meta.shortEn;
  };

  const absentTeachersList = config.teachers.filter((t) => absentIds.includes(t.id));

  const adjustmentSpeechSummary = useMemo(() => {
    if (adjustments.length === 0) return '';
    const dName = dayLabel(adjustmentDay, true);
    const items = adjustments.map((a) => {
      const sub = a.assignedSubstituteId ? teacherMap.get(a.assignedSubstituteId) : null;
      if (isOr) {
        return `ପିରିୟଡ୍ ${a.periodIndex + 1}, ${a.className}: ${a.absentTeacherName} ଙ୍କ ବଦଳରେ ${
          sub ? sub.name : 'କୌଣସି ଖାଲି ଶିକ୍ଷକ ଉପଲବ୍ଧ ନାହାନ୍ତି'
        }`;
      }
      return `Period ${a.periodIndex + 1}, ${a.className}: ${
        sub
          ? `${sub.name} substitutes for ${a.absentTeacherName}`
          : `No free teacher for ${a.absentTeacherName}`
      }`;
    });
    return `${dName}. ${items.join('. ')}`;
  }, [adjustments, adjustmentDay, teacherMap, isOr]);

  const setupClassAllocs = useMemo(
    () => config.classSubjects.filter((cs) => cs.className === setupClassTab),
    [config.classSubjects, setupClassTab]
  );
  const setupClassTotalPeriods = setupClassAllocs.reduce((sum, a) => sum + a.weeklyLimit, 0);
  const maxSlotsPerClass = useMemo(
    () => config.days.reduce((sum, d) => sum + getActivePeriodCountForDay(config, d), 0),
    [config]
  );

  // Build visual columns for Class & Teacher Grids directly from the primary configured Bell Schedule
  const primaryScheduleProfile = useMemo(() => getPrimaryScheduleProfile(config), [config]);
  const gridColumns = useMemo(() => {
    const cols: Array<
      | {
          kind: 'period';
          key: string;
          periodIndex: number;
          label: string;
          timeRange: string;
        }
      | {
          kind: 'prayer';
          key: string;
          label: string;
          shortLabel: string;
          timeRange: string;
        }
      | {
          kind: 'break';
          key: string;
          label: string;
          shortLabel: string;
          timeRange: string;
        }
    > = [];
    let pIdx = 0;
    for (const ev of primaryScheduleProfile.events) {
      const timeRange = formatCompactTimeRange(ev.startTime, ev.endTime);
      if (ev.type === 'period') {
        cols.push({
          kind: 'period',
          key: ev.id,
          periodIndex: pIdx,
          label: ev.label,
          timeRange,
        });
        pIdx += 1;
      } else if (ev.type === 'prayer') {
        cols.push({
          kind: 'prayer',
          key: ev.id,
          label: ev.label,
          shortLabel: isOr ? 'ପ୍ରାର୍ଥନା' : 'Prayer',
          timeRange,
        });
      } else {
        const upper = ev.label.toUpperCase();
        const isLunch = upper.includes('LUNCH') || upper.includes('MDM');
        cols.push({
          kind: 'break',
          key: ev.id,
          label: ev.label,
          shortLabel: isLunch
            ? isOr
              ? 'ମଧ୍ୟାହ୍ନ'
              : 'Lunch'
            : isOr
            ? 'ବିରତି'
            : 'Recess',
          timeRange,
        });
      }
    }
    return cols;
  }, [primaryScheduleProfile, isOr]);

  return (
    <div className="space-y-6">
      {/* Sub-module Header, Verification Summary & Download / Export Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
              {liveValidation.isValid && timetable.audit.allConstraintsMet ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {isOr
                    ? 'ସମସ୍ତ ନିୟମ ଓ ଉପଲବ୍ଧତା ଯାଞ୍ଚ ସଫଳ · ଶୂନ୍ୟ ଦ୍ୱନ୍ଦ୍ୱ'
                    : 'All Constraints Verified · Zero Clashes'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-red-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {isOr
                    ? `${liveValidation.errors.length}ଟି ନିୟମ ଦ୍ୱନ୍ଦ୍ୱ ସମାଧାନ ଆବଶ୍ୟକ`
                    : `${liveValidation.errors.length} Constraint Error(s) Need Resolution`}
                </span>
              )}
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-slate-600">
                {timetable.totalFilledSlots} / {timetable.totalAvailableSlots}{' '}
                {isOr ? 'ପିରିୟଡ୍' : 'periods'}
              </span>
              {config.enforceClassTeacherFirstPeriod && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-700">
                    {isOr ? 'P1 ଶ୍ରେଣୀ ଶିକ୍ଷକ ଲକ୍' : 'P1 Class Teacher Lock'}
                  </span>
                </>
              )}
              {config.periodLocks.length > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tabular text-indigo-800">
                    {config.periodLocks.length}{' '}
                    {isOr ? 'ପିରିୟଡ୍ ଲକ୍' : 'period lock(s)'} ({expandedPeriodLocks.length}{' '}
                    {isOr ? 'ସ୍ଲଟ୍' : 'slots'})
                  </span>
                </>
              )}
              {config.pinnedRules.length > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tabular text-slate-700">
                    {config.pinnedRules.length} {isOr ? 'ପିନ୍ ନିୟମ' : 'pinned rule(s)'}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              {isOr
                ? 'ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ, ନିୟମ-ଲକ୍ ଓ ଦୈନିକ ବ୍ୟବସ୍ଥା'
                : 'School Timetable, Rule-Locking & Daily Adjustment'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleVerifyAndGenerate(seed + 1)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                liveValidation.isValid
                  ? 'bg-emerald-800 hover:bg-emerald-900'
                  : 'bg-red-700 hover:bg-red-800'
              }`}
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>
                {liveValidation.isValid
                  ? isOr
                    ? 'ଯାଞ୍ଚ ଓ ସମୟସାରଣୀ ତିଆରି'
                    : 'Verify & Regenerate'
                  : isOr
                  ? 'ନିୟମ ଦ୍ୱନ୍ଦ୍ୱ ଦେଖନ୍ତୁ'
                  : 'View Constraint Errors'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ନମୁନା ସ୍କୁଲ୍ ଲୋଡ୍' : 'Reset Sample School'}</span>
            </button>
          </div>
        </div>

        {/* Download / Export Timetable Toolbar (Excel .xlsx & Print-Ready Landscape A4 PDF) */}
        <div className="border-t border-slate-200 pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-slate-900">
              {isOr ? 'ସମୟସାରଣୀ ଡାଉନଲୋଡ୍ / ଏକ୍ସପୋର୍ଟ' : 'Download & Export Timetable'}
            </p>
            <p className="text-xs text-slate-600">
              {exportMode === 'classWise'
                ? isOr
                  ? `ଶ୍ରେଣୀ-ଭିତ୍ତିକ: ${timetable.classes.length} ଶ୍ରେଣୀ ସିଟ୍ + ମାଷ୍ଟର୍ ଓଭରଭ୍ୟୁ (ସମୟ, ମଧ୍ୟାହ୍ନ ବିରତି, ଲକ୍ ରଙ୍ଗ ଓ ଶିକ୍ଷକ ତାଲିକା)`
                  : `Class-Wise: ${timetable.classes.length} class sheets + Master Overview with bell timings, Recess/Lunch break, locked-slot highlights & legend`
                : isOr
                ? `ଶିକ୍ଷକ-ଭିତ୍ତିକ: କାର୍ଯ୍ୟଭାର ସାରାଂଶ + ${config.teachers.length} ଶିକ୍ଷକଙ୍କ ବ୍ୟକ୍ତିଗତ ସମୟସାରଣୀ (FREE ପିରିୟଡ୍ ସହିତ)`
                : `Teacher-Wise: Workload Summary + ${config.teachers.length} individual staff schedules showing assigned classes, FREE slots & weekly load`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label={isOr ? 'ଏକ୍ସପୋର୍ଟ ମୋଡ୍' : 'Export view mode'}
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => {
                  setExportMode('classWise');
                  setExportFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                  exportMode === 'classWise'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ (Class-Wise)' : 'Class-Wise'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMode('teacherWise');
                  setExportFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                  exportMode === 'teacherWise'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ଶିକ୍ଷକ-ଭିତ୍ତିକ (Teacher-Wise)' : 'Teacher-Wise'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleExportTimetable('excel')}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-emerald-100 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ଏକ୍ସେଲ୍ (.xlsx)' : 'Export Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportTimetable('pdf')}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ପ୍ରିଣ୍ଟ PDF (A4)' : 'Export PDF (A4 Landscape)'}</span>
            </button>
          </div>
        </div>

        {exportFeedback && (
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-mono-tabular">{exportFeedback}</span>
            </span>
            <button
              type="button"
              onClick={() => setExportFeedback(null)}
              className="underline cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
            </button>
          </div>
        )}
      </div>

      {/* Persistent Constraint Error Banner (shown on any view when hard constraints fail) */}
      {!liveValidation.isValid && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-red-950">
                  {isOr
                    ? 'ସମୟସାରଣୀ ତିଆରି ପୂର୍ବରୁ ନିମ୍ନଲିଖିତ ପ୍ରତିବନ୍ଧକ ସମାଧାନ କରନ୍ତୁ:'
                    : 'Constraint Verification Failed — Resolve Before Generating:'}
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm text-red-900 list-disc pl-5">
                  {liveValidation.errors.map((err, idx) => (
                    <li key={`${err.code}-${idx}`}>
                      {isOr ? err.messageOr : err.messageEn}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {subView !== 'rules' && (
              <button
                type="button"
                onClick={() => setSubView('rules')}
                className="px-3.5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                {isOr ? 'ନିୟମ ସଂଶୋଧନ' : 'Fix Constraints'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Segmented View Controls */}
      <div
        role="tablist"
        className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-slate-200/80 border border-slate-300/60 w-fit"
      >
        {(
          [
            {
              id: 'classGrid',
              label: isOr ? 'ଶ୍ରେଣୀ ସମୟସାରଣୀ' : 'Class Timetable',
              icon: CalendarDays,
            },
            {
              id: 'teacherGrid',
              label: isOr ? 'ଶିକ୍ଷକ ସମୟସାରଣୀ' : 'Teacher-Wise Grid',
              icon: Users,
            },
            {
              id: 'timings',
              label: isOr ? 'ସମୟ ଓ ବେଲ୍ ସେଟଅପ୍' : 'Timings & Bell Setup',
              icon: Clock,
            },
            {
              id: 'rules',
              label: isOr ? 'ନିୟମ-ଲକ୍ ଓ ଯାଞ୍ଚ' : 'Rules & Locking',
              icon: Lock,
            },
            {
              id: 'setup',
              label: isOr ? 'ବିଷୟ ଓ ଶିକ୍ଷକ ଉପଲବ୍ଧତା' : 'Subjects & Availability',
              icon: Settings2,
            },
            {
              id: 'adjustment',
              label: isOr ? 'ଦୈନିକ ବ୍ୟବସ୍ଥା (Adjustment)' : 'Daily Adjustment',
              icon: UserCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subView === tab.id}
              onClick={() => {
                setSubView(tab.id);
                if (tab.id === 'classGrid') setExportMode('classWise');
                if (tab.id === 'teacherGrid') setExportMode('teacherWise');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                subView === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* VIEW 1: WEEKLY CLASS TIMETABLE */}
      {subView === 'classGrid' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {config.classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass(cls)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                    selectedClass === cls
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
            <div className="text-sm text-slate-600 flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">{config.schoolName}</span>
              {config.classTeachers[selectedClass] && (
                <>
                  <span className="text-slate-300">·</span>
                  <span>
                    {isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ:' : 'Class Teacher:'}{' '}
                    <strong className="text-emerald-800">
                      {teacherMap.get(config.classTeachers[selectedClass])?.name}
                    </strong>
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => setSubView('timings')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 transition-colors cursor-pointer min-h-[38px]"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'ବେଲ୍ ସମୟ ସେଟଅପ୍' : 'Edit Bell Timings'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('rules')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer min-h-[38px]"
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isOr
                    ? `ପିରିୟଡ୍ ଲକ୍ (${config.periodLocks.length})`
                    : `Period Locks (${config.periodLocks.length})`}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse min-w-[940px]">
              <thead>
                <tr className="bg-slate-900 text-white text-sm font-semibold">
                  <th className="py-3.5 px-4 w-36">{isOr ? 'ଦିନ ଓ ପ୍ରୋଫାଇଲ୍' : 'Day & Schedule'}</th>
                  {gridColumns.map((col) => {
                    if (col.kind === 'prayer') {
                      return (
                        <th
                          key={col.key}
                          className="py-3 px-2 text-center bg-sky-900/90 text-sky-100 w-24"
                        >
                          <div className="text-xs font-bold uppercase tracking-wide">
                            {col.shortLabel}
                          </div>
                          <div className="text-[11px] font-mono-tabular font-medium text-sky-200 mt-0.5">
                            {col.timeRange}
                          </div>
                        </th>
                      );
                    }
                    if (col.kind === 'break') {
                      return (
                        <th
                          key={col.key}
                          className="py-3 px-2 text-center bg-amber-900/80 text-amber-100 w-24"
                        >
                          <div className="text-xs font-bold uppercase tracking-wide">
                            {col.shortLabel}
                          </div>
                          <div className="text-[11px] font-mono-tabular font-medium text-amber-200 mt-0.5">
                            {col.timeRange}
                          </div>
                        </th>
                      );
                    }
                    return (
                      <th key={col.key} className="py-3 px-2.5 text-center font-mono-tabular">
                        <div>{isOr ? `ପିରିୟଡ୍ ${col.periodIndex + 1}` : `P${col.periodIndex + 1}`}</div>
                        <div className="text-[11px] font-mono-tabular font-normal text-slate-300 mt-0.5">
                          {col.timeRange}
                        </div>
                        {col.periodIndex === 0 && config.enforceClassTeacherFirstPeriod && (
                          <div className="text-[10px] font-sans font-medium text-emerald-300 mt-0.5">
                            {isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ' : 'Class Teacher'}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {timetable.days.map((day) => {
                  const row = timetable.classGrid[selectedClass]?.[day] ?? [];
                  const dayProfile = getProfileForDay(config, day);
                  const isAltProfile = dayProfile.id !== primaryScheduleProfile.id;
                  const activeCount = getActivePeriodCountForDay(config, day);
                  const daySpan =
                    dayProfile.events.length > 0
                      ? formatCompactTimeRange(
                          dayProfile.events[0].startTime,
                          dayProfile.events[dayProfile.events.length - 1].endTime
                        )
                      : '';
                  const dayPrayerEv = dayProfile.events.find((e) => e.type === 'prayer');

                  return (
                    <tr key={day} className="bg-white hover:bg-slate-50/70">
                      <td className="py-3 px-3.5 border-r border-slate-200 bg-slate-50/80 whitespace-nowrap align-top">
                        <p className="font-bold text-slate-900">{dayLabel(day, true)}</p>
                        {isAltProfile ? (
                          <div className="mt-1 space-y-0.5">
                            <p className="text-[11px] font-bold text-amber-800">
                              {dayProfile.kind === 'half'
                                ? isOr
                                  ? `ଅର୍ଦ୍ଧ ଦିବସ (${activeCount}P)`
                                  : `Half-Day (${activeCount}P)`
                                : `${dayProfile.name} (${activeCount}P)`}
                            </p>
                            {daySpan && (
                              <p className="text-[11px] font-mono-tabular text-slate-600">
                                {daySpan}
                              </p>
                            )}
                          </div>
                        ) : (
                          daySpan && (
                            <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {daySpan}
                            </p>
                          )
                        )}
                      </td>

                      {gridColumns.map((col) => {
                        if (col.kind === 'prayer') {
                          const prayerTime =
                            isAltProfile && dayPrayerEv
                              ? formatCompactTimeRange(dayPrayerEv.startTime, dayPrayerEv.endTime)
                              : null;
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2 border-r border-slate-200/80 bg-sky-50/70 text-center align-middle"
                            >
                              <p className="text-[11px] font-bold text-sky-900 leading-tight">
                                {col.shortLabel}
                              </p>
                              {prayerTime && (
                                <p className="text-[10px] font-mono-tabular text-sky-700 mt-0.5">
                                  {prayerTime}
                                </p>
                              )}
                            </td>
                          );
                        }

                        if (col.kind === 'break') {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2 border-r border-slate-200/80 bg-amber-50/70 text-center align-middle"
                            >
                              <p className="text-[11px] font-bold text-amber-900 leading-tight">
                                {col.shortLabel}
                              </p>
                            </td>
                          );
                        }

                        const pIdx = col.periodIndex;
                        if (pIdx >= activeCount) {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2.5 border-r border-slate-100 last:border-r-0 bg-slate-100/80 text-center align-middle"
                            >
                              <span className="text-[11px] font-medium text-slate-400">
                                {isOr ? 'ଅର୍ଦ୍ଧ ଦିବସ ଛୁଟି' : 'Half-Day Off'}
                              </span>
                            </td>
                          );
                        }

                        const cell = row[pIdx] ?? null;
                        const isPeriodLock = cell?.lockedBy === 'period_lock';
                        const isCtLock = cell?.lockedBy === 'class_teacher_p1';
                        const isPinLock =
                          cell?.lockedBy === 'pinned_first' || cell?.lockedBy === 'pinned_last';
                        const altPeriodEv = isAltProfile
                          ? getPeriodEventForDay(config, day, pIdx)
                          : null;

                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-2.5 border-r border-slate-100 last:border-r-0 align-top ${
                              isPeriodLock
                                ? 'bg-indigo-50/80'
                                : isCtLock
                                ? 'bg-emerald-50/60'
                                : isPinLock
                                ? 'bg-amber-50/60'
                                : ''
                            }`}
                          >
                            {altPeriodEv && (
                              <p className="text-[10px] font-mono-tabular font-semibold text-amber-800 mb-1">
                                {formatCompactTimeRange(altPeriodEv.startTime, altPeriodEv.endTime)}
                              </p>
                            )}
                            {cell ? (
                              <div className="space-y-0.5">
                                <p
                                  className={`font-bold leading-snug ${
                                    isPeriodLock ? 'text-indigo-950' : 'text-slate-900'
                                  }`}
                                >
                                  {cell.subject}
                                </p>
                                <p
                                  className={`text-xs font-medium ${
                                    isPeriodLock ? 'text-indigo-800' : 'text-emerald-800'
                                  }`}
                                >
                                  {cell.teacherName}
                                </p>
                                {isPeriodLock && (
                                  <p className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-900 pt-0.5">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>{isOr ? 'ପିରିୟଡ୍ ଲକ୍' : 'Locked Slot'}</span>
                                  </p>
                                )}
                                {isCtLock && (
                                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-900 pt-0.5">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>{isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ' : 'Class Teacher'}</span>
                                  </p>
                                )}
                                {isPinLock && (
                                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 pt-0.5">
                                    <Pin className="w-3 h-3 shrink-0" />
                                    <span>
                                      {cell.lockedBy === 'pinned_first'
                                        ? isOr
                                          ? 'ପ୍ରଥମ ପିନ୍'
                                          : 'Pinned P1'
                                        : isOr
                                        ? 'ଶେଷ ପିନ୍'
                                        : 'Pinned Last'}
                                    </span>
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {isOr ? 'ଖାଲି / ଅଧ୍ୟୟନ' : 'Free / Library'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-900">
              <span className="w-3 h-3 rounded-sm bg-sky-100 border border-sky-300 inline-block" />
              {isOr ? 'ସକାଳ ପ୍ରାର୍ଥନା / ସଭା' : 'Morning Prayer / Assembly'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
              <span className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-300 inline-block" />
              {isOr ? 'ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ' : 'Recess / Lunch Break'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
              <span className="w-3 h-3 rounded-sm bg-indigo-100 border border-indigo-300 inline-block" />
              {isOr ? 'ପିରିୟଡ୍ ଲକ୍ (Mass Drill / Club)' : 'Period Lock Engine'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
              <span className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300 inline-block" />
              {isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ (P1)' : 'Class Teacher P1'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
              <span className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300 inline-block" />
              {isOr ? 'ଅର୍ଦ୍ଧ ଦିବସ ଛୁଟି (Half-Day Off)' : 'Half-Day Off'}
            </span>
          </div>
        </section>
      )}

      {/* VIEW 2: TEACHER-WISE TIMETABLE */}
      {subView === 'teacherGrid' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="teacher-grid-select"
                className="text-sm font-semibold text-slate-800"
              >
                {isOr ? 'ଶିକ୍ଷକ ବାଛନ୍ତୁ:' : 'Select Teacher:'}
              </label>
              <select
                id="teacher-grid-select"
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 min-h-[46px]"
              >
                {config.teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name} — {teacher.subject}
                  </option>
                ))}
              </select>
            </div>

            {(() => {
              const tObj = teacherMap.get(selectedTeacherId);
              if (!tObj) return null;
              const weekTotal = timetable.days.reduce(
                (sum, d) =>
                  sum + (timetable.teacherGrid[tObj.id]?.[d]?.filter(Boolean).length ?? 0),
                0
              );
              const homeroom = Object.entries(config.classTeachers).find(
                ([, tid]) => tid === tObj.id
              )?.[0];
              return (
                <p className="text-sm font-mono-tabular font-semibold text-slate-700">
                  {tObj.subject} · {weekTotal} / {tObj.maxWeeklyPeriods}{' '}
                  {isOr ? 'ପିରିୟଡ୍ ସୀମା' : 'weekly limit'}
                  {homeroom
                    ? ` · ${isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ:' : 'Class Teacher:'} ${homeroom}`
                    : ''}
                </p>
              );
            })()}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse min-w-[940px]">
              <thead>
                <tr className="bg-slate-900 text-white text-sm font-semibold">
                  <th className="py-3.5 px-4 w-36">{isOr ? 'ଦିନ ଓ ପ୍ରୋଫାଇଲ୍' : 'Day & Schedule'}</th>
                  {gridColumns.map((col) => {
                    if (col.kind === 'prayer') {
                      return (
                        <th
                          key={col.key}
                          className="py-3 px-2 text-center bg-sky-900/90 text-sky-100 w-24"
                        >
                          <div className="text-xs font-bold uppercase tracking-wide">
                            {col.shortLabel}
                          </div>
                          <div className="text-[11px] font-mono-tabular font-medium text-sky-200 mt-0.5">
                            {col.timeRange}
                          </div>
                        </th>
                      );
                    }
                    if (col.kind === 'break') {
                      return (
                        <th
                          key={col.key}
                          className="py-3 px-2 text-center bg-amber-900/80 text-amber-100 w-24"
                        >
                          <div className="text-xs font-bold uppercase tracking-wide">
                            {col.shortLabel}
                          </div>
                          <div className="text-[11px] font-mono-tabular font-medium text-amber-200 mt-0.5">
                            {col.timeRange}
                          </div>
                        </th>
                      );
                    }
                    return (
                      <th key={col.key} className="py-3 px-2.5 text-center font-mono-tabular">
                        <div>{isOr ? `ପିରିୟଡ୍ ${col.periodIndex + 1}` : `P${col.periodIndex + 1}`}</div>
                        <div className="text-[11px] font-mono-tabular font-normal text-slate-300 mt-0.5">
                          {col.timeRange}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {timetable.days.map((day) => {
                  const row = timetable.teacherGrid[selectedTeacherId]?.[day] ?? [];
                  const tObj = teacherMap.get(selectedTeacherId);
                  const dayProfile = getProfileForDay(config, day);
                  const isAltProfile = dayProfile.id !== primaryScheduleProfile.id;
                  const activeCount = getActivePeriodCountForDay(config, day);
                  const daySpan =
                    dayProfile.events.length > 0
                      ? formatCompactTimeRange(
                          dayProfile.events[0].startTime,
                          dayProfile.events[dayProfile.events.length - 1].endTime
                        )
                      : '';
                  const dayPrayerEv = dayProfile.events.find((e) => e.type === 'prayer');

                  return (
                    <tr key={day} className="bg-white">
                      <td className="py-3 px-3.5 border-r border-slate-200 bg-slate-50/80 whitespace-nowrap align-top">
                        <p className="font-bold text-slate-900">{dayLabel(day, true)}</p>
                        {isAltProfile ? (
                          <div className="mt-1 space-y-0.5">
                            <p className="text-[11px] font-bold text-amber-800">
                              {dayProfile.kind === 'half'
                                ? isOr
                                  ? `ଅର୍ଦ୍ଧ ଦିବସ (${activeCount}P)`
                                  : `Half-Day (${activeCount}P)`
                                : `${dayProfile.name} (${activeCount}P)`}
                            </p>
                            {daySpan && (
                              <p className="text-[11px] font-mono-tabular text-slate-600">
                                {daySpan}
                              </p>
                            )}
                          </div>
                        ) : (
                          daySpan && (
                            <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {daySpan}
                            </p>
                          )
                        )}
                      </td>

                      {gridColumns.map((col) => {
                        if (col.kind === 'prayer') {
                          const prayerTime =
                            isAltProfile && dayPrayerEv
                              ? formatCompactTimeRange(dayPrayerEv.startTime, dayPrayerEv.endTime)
                              : null;
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2 border-r border-slate-200/80 bg-sky-50/70 text-center align-middle"
                            >
                              <p className="text-[11px] font-bold text-sky-900 leading-tight">
                                {col.shortLabel}
                              </p>
                              {prayerTime && (
                                <p className="text-[10px] font-mono-tabular text-sky-700 mt-0.5">
                                  {prayerTime}
                                </p>
                              )}
                            </td>
                          );
                        }

                        if (col.kind === 'break') {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2 border-r border-slate-200/80 bg-amber-50/70 text-center align-middle"
                            >
                              <p className="text-[11px] font-bold text-amber-900 leading-tight">
                                {col.shortLabel}
                              </p>
                            </td>
                          );
                        }

                        const pIdx = col.periodIndex;
                        if (pIdx >= activeCount) {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-2.5 border-r border-slate-100 last:border-r-0 bg-slate-100/80 text-center align-middle"
                            >
                              <span className="text-[11px] font-medium text-slate-400">
                                {isOr ? 'ଅର୍ଦ୍ଧ ଦିବସ ଛୁଟି' : 'Half-Day Off'}
                              </span>
                            </td>
                          );
                        }

                        const cell = row[pIdx] ?? null;
                        const available = tObj ? isTeacherAvailableAt(tObj, day, pIdx) : true;
                        const isPeriodLock = cell?.lockedBy === 'period_lock';
                        const altPeriodEv = isAltProfile
                          ? getPeriodEventForDay(config, day, pIdx)
                          : null;

                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-2.5 border-r border-slate-100 last:border-r-0 align-top ${
                              isPeriodLock
                                ? 'bg-indigo-50/80'
                                : cell
                                ? 'bg-emerald-50/50'
                                : !available
                                ? 'bg-slate-100/80'
                                : ''
                            }`}
                          >
                            {altPeriodEv && (
                              <p className="text-[10px] font-mono-tabular font-semibold text-amber-800 mb-1">
                                {formatCompactTimeRange(altPeriodEv.startTime, altPeriodEv.endTime)}
                              </p>
                            )}
                            {cell ? (
                              <div className="space-y-0.5">
                                <p
                                  className={`font-bold ${
                                    isPeriodLock ? 'text-indigo-950' : 'text-emerald-950'
                                  }`}
                                >
                                  {cell.className}
                                </p>
                                <p className="text-xs text-slate-600">{cell.subject}</p>
                                {isPeriodLock && (
                                  <p className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-900 pt-0.5">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>{isOr ? 'ପିରିୟଡ୍ ଲକ୍' : 'Locked Slot'}</span>
                                  </p>
                                )}
                              </div>
                            ) : !available ? (
                              <span className="text-xs font-medium text-slate-500">
                                {isOr ? 'ଅନୁପଲବ୍ଧ' : 'Unavailable'}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {isOr ? 'ଖାଲି (Free)' : 'Free'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 2.5: MASTER TIMING, BELL SCHEDULE & DAY-SPECIFIC PROFILES */}
      {subView === 'timings' && (
        <BellScheduleSettings
          lang={lang}
          config={config}
          onUpdateConfig={(nextCfg) => applyConfigAndRegenerate(nextCfg)}
        />
      )}

      {/* VIEW 3: RULES, LOCKING & CONSTRAINT VERIFICATION */}
      {subView === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Period Locking Engine + Class Teacher P1 Rule + Pinned Subject Rules */}
          <div className="lg:col-span-7 space-y-6">
            {/* Rule 0: PERIOD LOCKING ENGINE (Exact Day + Time Slot + Class Scope) */}
            <section className="rounded-2xl border border-indigo-200 bg-white p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <CalendarClock className="w-5 h-5 text-indigo-700 shrink-0" />
                    <span>
                      {isOr
                        ? 'ପିରିୟଡ୍ ଲକିଂ ଇଞ୍ଜିନ୍ (ନିର୍ଦ୍ଦିଷ୍ଟ ଦିନ ଓ ସମୟ ସ୍ଲଟ୍ ଲକ୍)'
                        : 'Period Locking Engine (Exact Day & Time-Slot Locks)'}
                    </span>
                  </h3>
                  <span className="text-xs font-mono-tabular font-bold text-indigo-800">
                    {config.periodLocks.length} {isOr ? 'ନିୟମ' : 'rule(s)'} ·{' '}
                    {expandedPeriodLocks.length} {isOr ? 'ଲକ୍ ସ୍ଲଟ୍' : 'locked slots'}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ସମସ୍ତ ଶ୍ରେଣୀ କିମ୍ବା ନିର୍ଦ୍ଦିଷ୍ଟ ଶ୍ରେଣୀ ପାଇଁ ମାସ୍ ଡ୍ରିଲ୍, କ୍ଲବ୍ କାର୍ଯ୍ୟକଳାପ, ଯୋଗ କିମ୍ବା ପ୍ରାକ୍ଟିକାଲ୍ ବିଷୟକୁ ନିର୍ଦ୍ଦିଷ୍ଟ ଦିନ (ଯଥା: ଶନିବାର) ଓ ନିର୍ଦ୍ଦିଷ୍ଟ ପିରିୟଡ୍ (ପ୍ରଥମ, ଶେଷ ଦୁଇଟି କିମ୍ବା ନିଜ ପସନ୍ଦର ପିରିୟଡ୍) ରେ କଡ଼ାକଡ଼ି ଲକ୍ କରନ୍ତୁ।'
                    : 'Pin school-wide or class-specific subjects (such as Mass Drill or Club Activities) to exact periods on designated days. The solver locks these slots first and schedules all remaining academic periods strictly around them.'}
                </p>
              </div>

              {/* Quick 1-Click School Presets */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {isOr ? 'ତୁରନ୍ତ ବିଦ୍ୟାଳୟ ପ୍ରିସେଟ୍ (Quick Presets)' : 'One-Click School Presets'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyPeriodLockPreset('mass_drill')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOr
                        ? 'Mass Drill · ଶନିବାର P1 (ସମସ୍ତ ଶ୍ରେଣୀ)'
                        : 'Mass Drill · Sat P1 (All Classes)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPeriodLockPreset('club_activities')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOr
                        ? `Club Activities · ଶନିବାର P${Math.max(1, config.periodsPerDay - 1)}–P${config.periodsPerDay}`
                        : `Club Activities · Sat Last 2 (P${Math.max(1, config.periodsPerDay - 1)}–P${config.periodsPerDay})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPeriodLockPreset('morning_yoga')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOr
                        ? 'Yoga / Assembly · ସୋମବାର P1'
                        : 'Yoga / Assembly · Mon P1'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Period Lock Rule Builder Form */}
              <form
                onSubmit={handleAddPeriodLock}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="lock-subject-input"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      {isOr ? 'ବିଷୟ / କାର୍ଯ୍ୟକଳାପ ନାମ' : 'Subject or Activity to Lock'}
                    </label>
                    <input
                      id="lock-subject-input"
                      type="text"
                      list="period-lock-suggestions"
                      value={lockSubject}
                      onChange={(e) => setLockSubject(e.target.value)}
                      placeholder={
                        isOr
                          ? 'ଯଥା: Mass Drill, Club Activities, Library'
                          : 'e.g., Mass Drill, Club Activities, Science Lab'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                      required
                    />
                    <datalist id="period-lock-suggestions">
                      <option value="Mass Drill & Assembly" />
                      <option value="Club & Co-Curricular Activities" />
                      <option value="Yoga & Moral Assembly" />
                      <option value="House / Bal Sansad" />
                      <option value="Library & Reading Hour" />
                      <option value="SUPW / Craft & Eco Club" />
                      {uniqueSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="lock-teacher-select"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      {isOr ? 'ତତ୍ତ୍ୱାବଧାୟକ / ଶିକ୍ଷକ' : 'Supervision / Assigned Teacher'}
                    </label>
                    <select
                      id="lock-teacher-select"
                      value={lockTeacherId}
                      onChange={(e) => setLockTeacherId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 min-h-[44px]"
                    >
                      <option value="">
                        {isOr
                          ? 'ସମସ୍ତ ଶିକ୍ଷକ / ବିଦ୍ୟାଳୟ-ସ୍ତରୀୟ (All Staff)'
                          : 'All Staff / School-Wide Activity (No Clash)'}
                      </option>
                      {config.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.subject})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!lockTeacherId && (
                  <div>
                    <label
                      htmlFor="lock-supervisor-label"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      {isOr
                        ? 'ପ୍ରଦର୍ଶିତ ତତ୍ତ୍ୱାବଧାୟକ ଲେବଲ୍ (ଇଚ୍ଛାଧୀନ)'
                        : 'Supervisor Label Shown on Timetable (Optional)'}
                    </label>
                    <input
                      id="lock-supervisor-label"
                      type="text"
                      value={lockSupervisor}
                      onChange={(e) => setLockSupervisor(e.target.value)}
                      placeholder={
                        isOr
                          ? 'ଯଥା: PET & All Staff, Club Mentors'
                          : 'e.g., PET & All Staff, Club Mentors / Faculty'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                )}

                {/* Designated Days */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      {isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ଦିନ ବାଛନ୍ତୁ (Designated Days)' : 'Designated Days'}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      {config.days.includes('sat') && (
                        <button
                          type="button"
                          onClick={() => setLockDays(['sat'])}
                          className="font-semibold text-indigo-800 hover:underline cursor-pointer"
                        >
                          {isOr ? 'କେବଳ ଶନିବାର' : 'Saturday Only'}
                        </button>
                      )}
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => setLockDays([...config.days])}
                        className="font-semibold text-slate-700 hover:underline cursor-pointer"
                      >
                        {isOr ? 'ସମସ୍ତ ଦିନ' : 'All Working Days'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {config.days.map((d) => {
                      const active = lockDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleToggleLockDay(d)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer min-h-[40px] ${
                            active
                              ? 'bg-indigo-700 text-white border-indigo-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {dayLabel(d, false)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Exact Time Slot Selector */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-bold text-slate-700">
                    {isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ସମୟ ସ୍ଲଟ୍ (Exact Time Slot)' : 'Exact Time Slot'}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        {
                          id: 'first',
                          labelEn: 'First (P1)',
                          labelOr: 'ପ୍ରଥମ (P1)',
                        },
                        {
                          id: 'first_two',
                          labelEn: 'First 2 (P1–P2)',
                          labelOr: 'ପ୍ରଥମ ୨ (P1–P2)',
                        },
                        {
                          id: 'last',
                          labelEn: `Last (P${config.periodsPerDay})`,
                          labelOr: `ଶେଷ (P${config.periodsPerDay})`,
                        },
                        {
                          id: 'last_two',
                          labelEn: `Last 2 (P${Math.max(1, config.periodsPerDay - 1)}–P${config.periodsPerDay})`,
                          labelOr: `ଶେଷ ୨ (P${Math.max(1, config.periodsPerDay - 1)}–P${config.periodsPerDay})`,
                        },
                        {
                          id: 'custom',
                          labelEn: 'Custom Slots',
                          labelOr: 'ନିଜ ପସନ୍ଦ',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLockSlotPreset(opt.id)}
                        className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer min-h-[42px] ${
                          lockSlotPreset === opt.id
                            ? 'bg-indigo-700 text-white border-indigo-800'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {isOr ? opt.labelOr : opt.labelEn}
                      </button>
                    ))}
                  </div>

                  {lockSlotPreset === 'custom' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {Array.from({ length: config.periodsPerDay }, (_, idx) => {
                        const selected = lockCustomPeriods.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleToggleCustomLockPeriod(idx)}
                            className={`w-11 h-10 rounded-lg text-xs font-mono-tabular font-bold border cursor-pointer ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            P{idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Class Scope */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        checked={lockAllClasses}
                        onChange={() => setLockAllClasses(true)}
                        className="accent-indigo-700"
                      />
                      <span>
                        {isOr
                          ? `ସମସ୍ତ ଶ୍ରେଣୀ (${config.classes.length})`
                          : `All Classes (${config.classes.length})`}
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        checked={!lockAllClasses}
                        onChange={() => setLockAllClasses(false)}
                        className="accent-indigo-700"
                      />
                      <span>{isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ଶ୍ରେଣୀ ବାଛନ୍ତୁ' : 'Selected Classes Only'}</span>
                    </label>
                  </div>

                  {!lockAllClasses && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {config.classes.map((cls) => {
                        const checked = lockSelectedClasses.includes(cls);
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() =>
                              setLockSelectedClasses((prev) =>
                                prev.includes(cls)
                                  ? prev.filter((c) => c !== cls)
                                  : [...prev, cls]
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer min-h-[36px] ${
                              checked
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            {cls}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockDeductQuota}
                      onChange={(e) => setLockDeductQuota(e.target.checked)}
                      className="w-4 h-4 rounded accent-indigo-700"
                    />
                    <span>
                      {isOr
                        ? 'ବିଷୟ ମେଳ ଖାଇଲେ ସାପ୍ତାହିକ କୋଟାରୁ କାଟନ୍ତୁ'
                        : 'Count toward subject weekly quota if subject matches'}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={
                      !lockSubject.trim() ||
                      lockDays.filter((d) => config.days.includes(d)).length === 0 ||
                      (lockSlotPreset === 'custom' && lockCustomPeriods.length === 0) ||
                      (!lockAllClasses && lockSelectedClasses.length === 0)
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'ପିରିୟଡ୍ ଲକ୍ ଯୋଡ଼ନ୍ତୁ' : 'Lock Time Slot'}</span>
                  </button>
                </div>
              </form>

              {/* Visual Weekly Lock Matrix Overview */}
              {config.periodLocks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {isOr
                      ? 'ସାପ୍ତାହିକ ଲକ୍ ମ୍ୟାଟ୍ରିକ୍ସ (Weekly Lock Map)'
                      : 'Weekly Locked Slots Overview'}
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs min-w-[480px]">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold">
                          <th className="py-2 px-3 w-16">{isOr ? 'ଦିନ' : 'Day'}</th>
                          {Array.from({ length: config.periodsPerDay }, (_, idx) => (
                            <th key={idx} className="py-2 px-1.5 text-center font-mono-tabular">
                              P{idx + 1}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {config.days.map((day) => (
                          <tr key={day} className="bg-white">
                            <td className="py-2 px-3 font-bold text-slate-800 bg-slate-50/70 border-r border-slate-200">
                              {dayLabel(day, false)}
                            </td>
                            {Array.from({ length: config.periodsPerDay }, (_, pIdx) => {
                              const entry = lockMatrixByDayPeriod.get(`${day}::${pIdx}`);
                              return (
                                <td
                                  key={pIdx}
                                  className={`py-1.5 px-1.5 text-center border-r border-slate-100 last:border-r-0 ${
                                    entry ? 'bg-indigo-50 text-indigo-950 font-semibold' : 'text-slate-300'
                                  }`}
                                  title={entry ? entry.subjects.join(', ') : undefined}
                                >
                                  {entry ? (
                                    <div className="leading-tight">
                                      <div className="truncate max-w-[78px] mx-auto">
                                        {entry.subjects[0]}
                                      </div>
                                      <div className="text-[10px] font-mono-tabular text-indigo-700">
                                        {entry.allClasses
                                          ? isOr
                                            ? 'ସମସ୍ତ'
                                            : 'All'
                                          : `${entry.classCount} cls`}
                                      </div>
                                    </div>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Active Period Locks List */}
              {config.periodLocks.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {isOr
                    ? 'କୌଣସି ନିର୍ଦ୍ଦିଷ୍ଟ ଦିନ-ପିରିୟଡ୍ ଲକ୍ ନାହିଁ। ଉପରେ ଥିବା ପ୍ରିସେଟ୍ କିମ୍ବା ଫର୍ମ ବ୍ୟବହାର କରି Mass Drill କିମ୍ବା Club Activities ଲକ୍ କରନ୍ତୁ।'
                    : 'No exact day-and-period locks active. Use a one-click preset or the builder above to pin Mass Drill, Club Activities, or Labs.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {config.periodLocks.map((rule) => {
                    const resolvedPeriods = resolvePeriodIndicesForLock(rule, config.periodsPerDay);
                    const periodStr = resolvedPeriods.map((p) => `P${p + 1}`).join(', ');
                    const dayStr = rule.days.map((d) => dayLabel(d, false)).join(', ');
                    const assignedTeacher = rule.teacherId ? teacherMap.get(rule.teacherId) : null;
                    return (
                      <li
                        key={rule.id}
                        className="p-3.5 sm:px-4 bg-white flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                            <span className="truncate">{rule.subject}</span>
                          </p>
                          <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="font-bold text-indigo-800 font-mono-tabular">
                              {dayStr} · {periodStr}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span>
                              {rule.classes.length === 0
                                ? isOr
                                  ? 'ସମସ୍ତ ଶ୍ରେଣୀ'
                                  : 'All Classes'
                                : rule.classes.join(', ')}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-500">
                              {assignedTeacher
                                ? assignedTeacher.name
                                : rule.supervisorLabel || 'All Staff / Mentors'}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePeriodLock(rule.id)}
                          aria-label={`Remove period lock for ${rule.subject}`}
                          className="p-2 text-slate-500 hover:text-red-700 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Rule 1: Class Teacher First Period Enforcement */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Lock className="w-5 h-5 text-emerald-800 shrink-0" />
                    <span>
                      {isOr
                        ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ ପ୍ରଥମ ପିରିୟଡ୍ ନିୟମ (Class Teacher → P1)'
                        : 'Class Teacher First-Period Rule (Period 1 Lock)'}
                    </span>
                  </h3>
                  <p className="text-sm text-slate-600">
                    {isOr
                      ? 'ସକ୍ରିୟ କଲେ ପ୍ରତ୍ୟେକ ଶ୍ରେଣୀର ଶ୍ରେଣୀ ଶିକ୍ଷକ ପ୍ରତିଦିନ ପ୍ରଥମ ପିରିୟଡ୍ (P1) ନେବେ (ପିରିୟଡ୍ ଲକ୍ ଥିବା ଦିନ ବ୍ୟତୀତ)।'
                      : 'When enabled, every designated Class Teacher is strictly locked into Period 1 of their homeroom class on all non-locked working days.'}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 cursor-pointer shrink-0 min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={config.enforceClassTeacherFirstPeriod}
                    onChange={handleToggleClassTeacherRule}
                    className="w-5 h-5 rounded accent-emerald-800 cursor-pointer"
                  />
                  <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                    {config.enforceClassTeacherFirstPeriod
                      ? isOr
                        ? 'ନିୟମ ଚାଲୁ ଅଛି'
                        : 'Rule Active'
                      : isOr
                      ? 'ନିୟମ ବନ୍ଦ ଅଛି'
                      : 'Rule Off'}
                  </span>
                </label>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                {config.classes.map((cls) => {
                  const ctId = config.classTeachers[cls] ?? '';
                  const ctAllocs = config.classSubjects.filter(
                    (a) => a.className === cls && a.teacherId === ctId
                  );
                  const ctPeriods = ctAllocs.reduce((sum, a) => sum + a.weeklyLimit, 0);
                  const ctTeacher = ctId ? teacherMap.get(ctId) : null;
                  const p1LockedDays = new Set(
                    expandedPeriodLocks
                      .filter((c) => c.className === cls && c.periodIndex === 0)
                      .map((c) => c.day)
                  );
                  const requiredCtDays = config.days.filter((d) => !p1LockedDays.has(d));
                  const p1AvailableRequiredDays = ctTeacher
                    ? requiredCtDays.every((d) => isTeacherAvailableAt(ctTeacher, d, 0))
                    : false;
                  const isReady =
                    !config.enforceClassTeacherFirstPeriod ||
                    !ctId ||
                    (ctPeriods >= requiredCtDays.length && p1AvailableRequiredDays);

                  return (
                    <div
                      key={cls}
                      className="p-3.5 sm:px-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{cls}</p>
                        {ctTeacher && (
                          <p
                            className={`text-xs font-medium mt-0.5 ${
                              isReady ? 'text-emerald-800' : 'text-red-700'
                            }`}
                          >
                            {isReady
                              ? isOr
                                ? `✓ ${ctPeriods} ପିରିୟଡ୍/ସପ୍ତାହ · ${requiredCtDays.length} ଦିନ P1 ଉପଲବ୍ଧ`
                                : `✓ ${ctPeriods} periods/wk in ${cls} · P1 ready (${requiredCtDays.length}/${config.days.length} days)`
                              : isOr
                              ? `⚠ P1 ପାଇଁ ${requiredCtDays.length} ପିରିୟଡ୍ ଓ P1 ଉପଲବ୍ଧତା ଦରକାର (ବର୍ତ୍ତମାନ ${ctPeriods})`
                              : `⚠ Needs ≥ ${requiredCtDays.length} weekly periods & P1 availability (has ${ctPeriods})`}
                          </p>
                        )}
                      </div>

                      <select
                        value={ctId}
                        onChange={(e) => handleAssignClassTeacher(cls, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] sm:w-64"
                      >
                        <option value="">
                          {isOr ? '— ଶ୍ରେଣୀ ଶିକ୍ଷକ ବାଛନ୍ତୁ —' : '— Select Class Teacher —'}
                        </option>
                        {config.teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.subject})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Rule 2: Subject Rule-Locking (Pin Strictly to First or Last Period) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Pin className="w-5 h-5 text-amber-700 shrink-0" />
                  <span>
                    {isOr
                      ? 'ବିଷୟ ପିନ୍ ନିୟମ (ପ୍ରଥମ କିମ୍ବା ଶେଷ ପିରିୟଡରେ ଲକ୍ କରନ୍ତୁ)'
                      : 'Subject Rule-Locking (Pin to First or Last Period)'}
                  </span>
                </h3>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ସଭା (Assembly), କମ୍ପ୍ୟୁଟର୍, ଖେଳ (PET) କିମ୍ବା ଇଚ୍ଛାଧୀନ ବିଷୟକୁ କେବଳ ପ୍ରଥମ (P1) କିମ୍ବା ଶେଷ ପିରିୟଡରେ ଲକ୍ କରନ୍ତୁ।'
                    : 'Pin specific subjects such as Assembly, Electives, Labs, or PET strictly to the very first (P1) or very last period of the day.'}
                </p>
              </div>

              <form
                onSubmit={handleAddPinnedRule}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ବିଷୟ ବାଛନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ' : 'Subject to Pin'}
                    </label>
                    <input
                      type="text"
                      list="timetable-subject-suggestions"
                      value={pinSubject}
                      onChange={(e) => setPinSubject(e.target.value)}
                      placeholder={
                        isOr
                          ? 'ଯଥା: Assembly, PET & Sports, Elective'
                          : 'e.g., Morning Assembly, Elective / Computer Lab'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                      required
                    />
                    <datalist id="timetable-subject-suggestions">
                      {uniqueSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                      <option value="Morning Assembly" />
                    </datalist>
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପିନ୍ ସ୍ଥାନ (Slot Lock)' : 'Strict Period Lock'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPinPosition('first')}
                        className={`px-3 py-2.5 rounded-lg text-xs font-bold border cursor-pointer min-h-[44px] ${
                          pinPosition === 'first'
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {isOr ? 'ପ୍ରଥମ ପିରିୟଡ୍ (P1)' : 'First Period (P1)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPinPosition('last')}
                        className={`px-3 py-2.5 rounded-lg text-xs font-bold border cursor-pointer min-h-[44px] ${
                          pinPosition === 'last'
                            ? 'bg-amber-700 text-white border-amber-800'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {isOr
                          ? `ଶେଷ ପିରିୟଡ୍ (P${config.periodsPerDay})`
                          : `Last Period (P${config.periodsPerDay})`}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        checked={pinAllClasses}
                        onChange={() => setPinAllClasses(true)}
                        className="accent-emerald-800"
                      />
                      <span>{isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ ପାଇଁ' : 'Apply to All Classes'}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        checked={!pinAllClasses}
                        onChange={() => setPinAllClasses(false)}
                        className="accent-emerald-800"
                      />
                      <span>{isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ଶ୍ରେଣୀ ବାଛନ୍ତୁ' : 'Specific Classes Only'}</span>
                    </label>
                  </div>

                  {!pinAllClasses && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {config.classes.map((cls) => {
                        const checked = pinSelectedClasses.includes(cls);
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() =>
                              setPinSelectedClasses((prev) =>
                                prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              checked
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            {cls}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!pinSubject.trim() || (!pinAllClasses && pinSelectedClasses.length === 0)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer min-h-[44px]"
                >
                  <Pin className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ପିନ୍ ନିୟମ ଯୋଡ଼ନ୍ତୁ' : 'Add Pinned Rule'}</span>
                </button>
              </form>

              {config.pinnedRules.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {isOr
                    ? 'କୌଣସି ବିଷୟ ପିନ୍ ନିୟମ ଯୋଡ଼ାଯାଇନାହିଁ।'
                    : 'No subject pins active yet. Add one above to lock Assembly or Electives to P1 or the final period.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {config.pinnedRules.map((rule) => (
                    <li
                      key={rule.id}
                      className="p-3.5 sm:px-4 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{rule.subject}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          <span
                            className={`font-semibold ${
                              rule.position === 'first' ? 'text-emerald-800' : 'text-amber-800'
                            }`}
                          >
                            {rule.position === 'first'
                              ? isOr
                                ? 'କେବଳ ପ୍ରଥମ ପିରିୟଡ୍ (P1)'
                                : 'Strictly First Period (P1)'
                              : isOr
                              ? `କେବଳ ଶେଷ ପିରିୟଡ୍ (P${config.periodsPerDay})`
                              : `Strictly Last Period (P${config.periodsPerDay})`}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>
                            {rule.classes.length === 0
                              ? isOr
                                ? 'ସମସ୍ତ ଶ୍ରେଣୀ'
                                : 'All Classes'
                              : rule.classes.join(', ')}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePinnedRule(rule.id)}
                        aria-label={`Remove pin for ${rule.subject}`}
                        className="p-2 text-slate-500 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Right Column: Live Constraint-Satisfaction Verifier */}
          <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-800 shrink-0" />
                <span>
                  {isOr ? 'ପ୍ରତିବନ୍ଧକ ଯାଞ୍ଚ ରିପୋର୍ଟ' : 'Constraint Verification Audit'}
                </span>
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              {[
                {
                  ok:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'PERIOD_LOCK_OVERLAP' &&
                        e.code !== 'PERIOD_LOCK_TEACHER_UNAVAILABLE' &&
                        e.code !== 'PERIOD_LOCK_TEACHER_CLASH'
                    ) && timetable.audit.periodLockViolations === 0,
                  label: isOr
                    ? 'ପିରିୟଡ୍ ଲକିଂ ଇଞ୍ଜିନ୍ (Fixed Slots)'
                    : 'Period Locking Engine (Exact Slots)',
                  detail:
                    timetable.audit.periodLockViolations === 0
                      ? `${config.periodLocks.length} ${isOr ? 'ନିୟମ' : 'rules'} · ${timetable.audit.lockedSlotsCount} ${isOr ? 'ସ୍ଲଟ୍' : 'slots'}`
                      : `${timetable.audit.periodLockViolations} violation(s)`,
                },
                {
                  ok: liveValidation.isValid && timetable.audit.clashCount === 0,
                  label: isOr ? 'ଶୂନ୍ୟ ଶିକ୍ଷକ ଦ୍ୱନ୍ଦ୍ୱ (Zero Clashes)' : 'Zero Teacher Clashes',
                  detail: `${timetable.audit.clashCount} ${isOr ? 'ଦ୍ୱନ୍ଦ୍ୱ' : 'clashes'}`,
                },
                {
                  ok:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'TEACHER_AVAILABILITY_EXCEEDED' &&
                        e.code !== 'TEACHER_MAX_LIMIT_EXCEEDED'
                    ) && timetable.audit.availabilityViolations === 0,
                  label: isOr
                    ? 'ଶିକ୍ଷକ ଉପଲବ୍ଧତା ଓ ସାପ୍ତାହିକ ସୀମା'
                    : 'Teacher Availability & Weekly Limits',
                  detail:
                    timetable.audit.availabilityViolations === 0
                      ? isOr
                        ? 'ସଠିକ୍'
                        : 'Verified'
                      : `${timetable.audit.availabilityViolations} issue(s)`,
                },
                {
                  ok:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'CLASS_TEACHER_P1_UNAVAILABLE' &&
                        e.code !== 'CLASS_TEACHER_INSUFFICIENT_PERIODS' &&
                        e.code !== 'DUPLICATE_CLASS_TEACHER_P1' &&
                        e.code !== 'CLASS_TEACHER_P1_PIN_CONFLICT'
                    ) && timetable.audit.classTeacherP1Violations === 0,
                  label: isOr
                    ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ ପ୍ରଥମ ପିରିୟଡ୍ ଲକ୍'
                    : 'Class Teacher First-Period Lock',
                  detail: !config.enforceClassTeacherFirstPeriod
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.classTeacherP1Violations === 0
                    ? isOr
                      ? 'ସମସ୍ତ ଦିନ P1 ଲକ୍'
                      : '100% Locked'
                    : `${timetable.audit.classTeacherP1Violations} missing`,
                },
                {
                  ok:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'CLASS_PIN_OVERFLOW' &&
                        e.code !== 'TEACHER_PIN_CAPACITY_EXCEEDED' &&
                        e.code !== 'CONFLICTING_PIN_POSITION'
                    ) && timetable.audit.pinViolations === 0,
                  label: isOr
                    ? 'ପ୍ରଥମ / ଶେଷ ପିରିୟଡ୍ ପିନ୍ ନିୟମ'
                    : 'First / Last Period Pinned Subjects',
                  detail:
                    timetable.audit.pinViolations === 0
                      ? `${config.pinnedRules.length} ${isOr ? 'ନିୟମ ସଠିକ୍' : 'rules verified'}`
                      : `${timetable.audit.pinViolations} violation(s)`,
                },
                {
                  ok: liveValidation.isValid && timetable.unplacedCount === 0,
                  label: isOr
                    ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ ବିଷୟ ସୀମା ପୂରଣ'
                    : 'Class-Wise Subject Weekly Limits',
                  detail:
                    timetable.unplacedCount === 0
                      ? isOr
                        ? '୧୦୦% ନିର୍ଦ୍ଧାରିତ'
                        : '100% Scheduled'
                      : `${timetable.unplacedCount} unplaced`,
                },
              ].map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-900 truncate">{row.label}</span>
                  </div>
                  <span
                    className={`text-xs font-mono-tabular font-bold shrink-0 ${
                      row.ok ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {row.detail}
                  </span>
                </div>
              ))}
            </div>

            {liveValidation.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1.5 text-xs text-amber-950">
                <p className="font-bold">
                  {isOr ? 'ସୂଚନା (Advisories):' : 'Advisory Notes:'}
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  {liveValidation.warnings.map((w, i) => (
                    <li key={i}>{isOr ? w.messageOr : w.messageEn}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              disabled={!liveValidation.isValid}
              onClick={() => {
                handleVerifyAndGenerate(seed + 1);
                setSubView('classGrid');
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[48px]"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? 'ଯାଞ୍ଚ କରି ଶୂନ୍ୟ-ଦ୍ୱନ୍ଦ୍ୱ ସମୟସାରଣୀ ତିଆରି କରନ୍ତୁ'
                  : 'Generate Conflict-Free Timetable'}
              </span>
            </button>
          </aside>
        </div>
      )}

      {/* VIEW 4: SETUP CLASS-WISE SUBJECTS, WEEKLY LIMITS & TEACHER AVAILABILITY */}
      {subView === 'setup' && (
        <div className="space-y-6">
          {/* Top Row: School Basic Settings & Class-Wise Subjects + Weekly Period Limits */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* School Settings (5 cols) */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ' : 'School Name'}
                </label>
                <input
                  type="text"
                  value={config.schoolName}
                  onChange={(e) => setConfig({ ...config, schoolName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base min-h-[46px]"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 mb-2">
                  {isOr ? 'କାର୍ଯ୍ୟ ଦିବସ (Working Days)' : 'Working Days'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_DAYS.map((d) => {
                    const active = config.days.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleDay(d.id)}
                        className={`px-3.5 py-2 rounded-lg text-sm font-semibold border cursor-pointer min-h-[40px] ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {isOr ? d.shortOr : d.shortEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 mb-2">
                  {isOr ? 'ଦୈନିକ ପିରିୟଡ୍ ସଂଖ୍ୟା' : 'Periods Per Day'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {[5, 6, 7, 8, 9].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleChangePeriodsPerDay(num)}
                      className={`w-12 h-11 rounded-lg text-base font-mono-tabular font-bold border cursor-pointer ${
                        config.periodsPerDay === num
                          ? 'bg-emerald-800 text-white border-emerald-900'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">
                  {isOr ? 'ଶ୍ରେଣୀ ତାଲିକା (Classes)' : 'Classes'}
                </h3>
                <form onSubmit={handleAddClass} className="flex gap-2">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: Class XI' : 'e.g., Class XI'}
                    className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}</span>
                  </button>
                </form>

                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {config.classes.map((cls) => (
                    <div
                      key={cls}
                      className="flex items-center justify-between px-4 py-2.5 bg-white text-sm font-semibold text-slate-900"
                    >
                      <span>{cls}</span>
                      {config.classes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveClass(cls)}
                          aria-label={`Remove ${cls}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Class-Wise Subjects & Weekly Period Limits (7 cols) */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-emerald-800 shrink-0" />
                    <span>
                      {isOr
                        ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ ବିଷୟ ଓ ସାପ୍ତାହିକ ପିରିୟଡ୍ ସୀମା'
                        : 'Class-Wise Subjects & Weekly Period Limits'}
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    {isOr
                      ? 'ପ୍ରତ୍ୟେକ ଶ୍ରେଣୀ ପାଇଁ ବିଷୟ, ଶିକ୍ଷକ ଏବଂ ସାପ୍ତାହିକ ପିରିୟଡ୍ ସଂଖ୍ୟା ନିର୍ଦ୍ଧାରଣ କରନ୍ତୁ।'
                      : 'Configure exact subjects, assigned teachers, and weekly period limits for each class.'}
                  </p>
                </div>

                <span
                  className={`text-sm font-mono-tabular font-bold ${
                    setupClassTotalPeriods > maxSlotsPerClass
                      ? 'text-red-700'
                      : 'text-emerald-800'
                  }`}
                >
                  {setupClassTotalPeriods} / {maxSlotsPerClass}{' '}
                  {isOr ? 'ସ୍ଲଟ୍ ବ୍ୟବହୃତ' : 'weekly slots'}
                </span>
              </div>

              {/* Class selector strip */}
              <div className="flex flex-wrap gap-2">
                {config.classes.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setSetupClassTab(cls)}
                    className={`px-3.5 py-2 rounded-lg text-sm font-semibold border cursor-pointer min-h-[40px] ${
                      setupClassTab === cls
                        ? 'bg-emerald-800 text-white border-emerald-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>

              {/* Add Subject to Selected Class */}
              <form
                onSubmit={handleAddClassSubject}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ବିଷୟ ନାମ' : 'Subject Name'}
                  </label>
                  <input
                    type="text"
                    value={newAllocSubject}
                    onChange={(e) => setNewAllocSubject(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: Assembly, Math' : 'e.g., Assembly, Math'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
                    required
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଶିକ୍ଷକ' : 'Assigned Teacher'}
                  </label>
                  <select
                    value={newAllocTeacherId}
                    onChange={(e) => setNewAllocTeacherId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
                  >
                    {config.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ପିରିୟଡ୍/ସପ୍ତାହ' : 'Pds/Wk'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={newAllocWeeklyLimit}
                    onChange={(e) => setNewAllocWeeklyLimit(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900 cursor-pointer min-h-[42px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}</span>
                  </button>
                </div>
              </form>

              {/* Editable Table for Selected Class */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-2.5 px-3">{isOr ? 'ବିଷୟ' : 'Subject'}</th>
                      <th className="py-2.5 px-3">{isOr ? 'ଶିକ୍ଷକ' : 'Teacher'}</th>
                      <th className="py-2.5 px-3 w-28 text-center">
                        {isOr ? 'ପିରିୟଡ୍/ସପ୍ତାହ' : 'Weekly Limit'}
                      </th>
                      <th className="py-2.5 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {setupClassAllocs.map((alloc) => (
                      <tr key={alloc.id} className="bg-white">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{alloc.subject}</td>
                        <td className="py-2.5 px-3">
                          <select
                            value={alloc.teacherId}
                            onChange={(e) =>
                              handleUpdateClassSubject(alloc.id, { teacherId: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 min-h-[38px]"
                          >
                            {config.teachers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={alloc.weeklyLimit}
                            onChange={(e) =>
                              handleUpdateClassSubject(alloc.id, {
                                weeklyLimit: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-center text-sm font-mono-tabular font-bold min-h-[38px]"
                          />
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveClassSubject(alloc.id)}
                            aria-label={`Remove ${alloc.subject}`}
                            className="p-1.5 text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Bottom Full-Width Section: Teachers & Availability Constraints */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-800 shrink-0" />
                <span>
                  {isOr
                    ? `ଶିକ୍ଷକ ତାଲିକା ଓ ଉପଲବ୍ଧତା ସୀମା (${config.teachers.length})`
                    : `Teacher Roster, Availability & Weekly Load Limits (${config.teachers.length})`}
                </span>
              </h3>
              <p className="text-sm text-slate-600">
                {isOr
                  ? 'ପ୍ରତ୍ୟେକ ଶିକ୍ଷକ କେଉଁ ଦିନ ଓ କେଉଁ ପିରିୟଡରେ ଉପଲବ୍ଧ ଅଛନ୍ତି ଏବଂ ସର୍ବାଧିକ ସାପ୍ତାହିକ ପିରିୟଡ୍ ସୀମା ଏଠାରେ ନିୟନ୍ତ୍ରଣ କରନ୍ତୁ।'
                  : 'Define each teacher’s available working days, blocked/unavailable periods, and maximum weekly period limit.'}
              </p>
            </div>

            {/* Add New Teacher Form */}
            <form
              onSubmit={handleAddTeacher}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4"
            >
              <h4 className="text-sm font-bold text-slate-900">
                {isOr ? 'ନୂଆ ଶିକ୍ଷକ ଯୋଡ଼ନ୍ତୁ' : 'Add New Teacher'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  placeholder={isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ' : 'Teacher Name'}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                  required
                />
                <input
                  type="text"
                  value={newTeacherSubject}
                  onChange={(e) => setNewTeacherSubject(e.target.value)}
                  placeholder={isOr ? 'ମୁଖ୍ୟ ବିଷୟ (ଯଥା: ଗଣିତ)' : 'Primary Subject (e.g., Physics)'}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                  required
                />
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    max={54}
                    value={newTeacherMaxWeekly}
                    onChange={(e) => setNewTeacherMaxWeekly(Number(e.target.value))}
                    title={isOr ? 'ସର୍ବାଧିକ ସାପ୍ତାହିକ ପିରିୟଡ୍' : 'Max Weekly Periods'}
                    placeholder={isOr ? 'ସର୍ବାଧିକ/ସପ୍ତାହ' : 'Max/Wk'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular min-h-[44px]"
                  />
                </div>
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-600">
                    {isOr ? 'ଉପଲବ୍ଧ କାର୍ଯ୍ୟ ଦିବସ:' : 'Available Working Days:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {config.days.map((d) => {
                      const active = newTeacherAvailDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setNewTeacherAvailDays((prev) =>
                              prev.includes(d)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== d)
                                  : prev
                                : [...prev, d]
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${
                            active
                              ? 'bg-emerald-800 text-white border-emerald-900'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {dayLabel(d)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-600">
                    {isOr
                      ? 'ଅନୁପଲବ୍ଧ ପିରିୟଡ୍ ବ୍ଲକ୍ କରନ୍ତୁ (ବୈକଳ୍ପିକ):'
                      : 'Block Unavailable Periods (Optional):'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: config.periodsPerDay }, (_, pIdx) => {
                      const blocked = newTeacherBlockedPeriods.includes(pIdx);
                      return (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() =>
                            setNewTeacherBlockedPeriods((prev) =>
                              prev.includes(pIdx)
                                ? prev.filter((x) => x !== pIdx)
                                : [...prev, pIdx]
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-md text-xs font-mono-tabular font-semibold border cursor-pointer ${
                            blocked
                              ? 'bg-red-700 text-white border-red-800'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          P{pIdx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </form>

            {/* Teachers List with Inline Availability Editor */}
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
              {config.teachers.map((teacher) => {
                const assignedCount = teacherAssignedWeeklyMap.get(teacher.id) ?? 0;
                const overloaded = assignedCount > teacher.maxWeeklyPeriods;
                const isExpanded = expandedTeacherId === teacher.id;

                return (
                  <div key={teacher.id} className="bg-white p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold text-slate-900">{teacher.name}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-sm text-slate-700">{teacher.subject}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 font-mono-tabular">
                          <span className={overloaded ? 'text-red-700 font-bold' : 'text-emerald-800 font-semibold'}>
                            {assignedCount} / {teacher.maxWeeklyPeriods}{' '}
                            {isOr ? 'ପିରିୟଡ୍' : 'pds/wk'}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-sans">
                            {teacher.availableDays.map((d) => dayLabel(d)).join(', ')}
                          </span>
                          {teacher.unavailablePeriods.length > 0 && (
                            <>
                              <span className="mx-1.5 text-slate-300">·</span>
                              <span className="text-red-700 font-semibold">
                                {isOr ? 'ବ୍ଲକ୍:' : 'Blocked:'}{' '}
                                {teacher.unavailablePeriods.map((p) => `P${p + 1}`).join(', ')}
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTeacherId(isExpanded ? null : teacher.id)
                          }
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[38px]"
                        >
                          {isExpanded
                            ? isOr
                              ? 'ବନ୍ଦ କରନ୍ତୁ'
                              : 'Done'
                            : isOr
                            ? 'ଉପଲବ୍ଧତା ବଦଳାନ୍ତୁ'
                            : 'Edit Availability'}
                        </button>
                        {config.teachers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTeacher(teacher.id)}
                            aria-label={`Remove ${teacher.name}`}
                            className="p-2 text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 space-y-1.5">
                          <p className="text-xs font-bold text-slate-700">
                            {isOr ? 'ଉପଲବ୍ଧ ଦିନ (Available Days)' : 'Available Days'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {config.days.map((d) => {
                              const active = teacher.availableDays.includes(d);
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => handleToggleTeacherDay(teacher, d)}
                                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${
                                    active
                                      ? 'bg-emerald-800 text-white border-emerald-900'
                                      : 'bg-white text-slate-500 border-slate-300'
                                  }`}
                                >
                                  {dayLabel(d)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="md:col-span-4 space-y-1.5">
                          <p className="text-xs font-bold text-slate-700">
                            {isOr
                              ? 'ଅନୁପଲବ୍ଧ ପିରିୟଡ୍ (Click to Block)'
                              : 'Unavailable Periods (Click to Block)'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from({ length: config.periodsPerDay }, (_, pIdx) => {
                              const blocked = teacher.unavailablePeriods.includes(pIdx);
                              return (
                                <button
                                  key={pIdx}
                                  type="button"
                                  onClick={() =>
                                    handleToggleTeacherBlockedPeriod(teacher, pIdx)
                                  }
                                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono-tabular font-semibold border cursor-pointer ${
                                    blocked
                                      ? 'bg-red-700 text-white border-red-800'
                                      : 'bg-white text-slate-700 border-slate-300'
                                  }`}
                                >
                                  P{pIdx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="md:col-span-3 space-y-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            {isOr ? 'ସର୍ବାଧିକ ପିରିୟଡ୍/ସପ୍ତାହ' : 'Max Weekly Limit'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={54}
                            value={teacher.maxWeeklyPeriods}
                            onChange={(e) =>
                              handleUpdateTeacher(teacher.id, {
                                maxWeeklyPeriods: Math.max(
                                  1,
                                  Math.min(54, Number(e.target.value) || 1)
                                ),
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-bold min-h-[38px]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* VIEW 5: DAILY ADJUSTMENT (SUBSTITUTION) MANAGER */}
      {subView === 'adjustment' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Select Day + Absent Teachers Today */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="space-y-2">
              <label className="block text-sm font-bold text-slate-900">
                {isOr ? 'ଆଜିର ଦିନ ବାଛନ୍ତୁ' : 'Select Working Day'}
              </label>
              <div className="flex flex-wrap gap-2">
                {timetable.days.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setAdjustmentDay(d);
                      setManualOverrides({});
                    }}
                    className={`px-3.5 py-2 rounded-lg text-sm font-semibold border cursor-pointer min-h-[40px] ${
                      adjustmentDay === d
                        ? 'bg-emerald-800 text-white border-emerald-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {dayLabel(d)}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {isOr ? 'ଆଜି ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ (Absent Teachers Today)' : 'Absent Teachers Today'}
                </h3>
                {absentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAbsentIds([]);
                      setManualOverrides({});
                    }}
                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    {isOr ? 'ସବୁ ସଫା କରନ୍ତୁ' : 'Clear Selection'}
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {config.teachers.map((teacher) => {
                  const isAbsent = absentIds.includes(teacher.id);
                  const periodsToday =
                    timetable.teacherGrid[teacher.id]?.[adjustmentDay]?.filter(Boolean).length ?? 0;

                  return (
                    <label
                      key={teacher.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        isAbsent
                          ? 'border-red-500 bg-red-50 text-red-950'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isAbsent}
                          onChange={() => handleToggleAbsent(teacher.id)}
                          className="w-5 h-5 rounded accent-red-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm sm:text-base truncate">{teacher.name}</p>
                          <p className="text-xs text-slate-600 truncate">
                            {teacher.subject} · {periodsToday}{' '}
                            {isOr ? 'ପିରିୟଡ୍ ଆଜି' : 'periods today'}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right: Automated Substitution Table + One-Click Print/Export Slip */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  {isOr ? 'ସ୍ୱୟଂଚାଳିତ ବିକଳ୍ପ ଶିକ୍ଷକ ତାଲିକା' : 'Auto-Assigned Substitution Plan'}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  {isOr
                    ? 'ଉପଲବ୍ଧତା ଯାଞ୍ଚ କରି ସମାନ ଶ୍ରେଣୀ ପଢ଼ାଉଥିବା ଓ ସବୁଠାରୁ କମ୍ ପିରିୟଡ୍ ଥିବା ଖାଲି ଶିକ୍ଷକଙ୍କୁ ପ୍ରାଥମିକତା ଦିଆଯାଇଛି।'
                    : 'Respects teacher availability while prioritizing free teachers who teach the same class and have the fewest periods today.'}
                </p>
              </div>

              {adjustments.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <ReadAloudButton text={adjustmentSpeechSummary} lang={lang} />
                  <button
                    type="button"
                    onClick={() =>
                      exportAdjustmentSlipHtml({
                        schoolName: config.schoolName,
                        day: adjustmentDay,
                        absentTeachers: absentTeachersList,
                        adjustments,
                        teachers: config.teachers,
                        lang,
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>
                      {isOr ? 'ପ୍ରିଣ୍ଟ / ଏକ୍ସପୋର୍ଟ ସ୍ଲିପ୍' : 'Print / Export Adjustment Slip'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {absentIds.length === 0 ? (
              <div className="py-12 text-center space-y-2 max-w-md mx-auto">
                <UserCheck className="w-10 h-10 text-emerald-700 mx-auto" />
                <p className="text-base font-semibold text-slate-900">
                  {isOr ? 'କୌଣସି ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ ବଛାଯାଇନାହିଁ' : 'No Absent Teachers Selected'}
                </p>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ବାମ ପଟ ତାଲିକାରୁ ଜଣେ କିମ୍ବା ଏକାଧିକ ଅନୁପସ୍ଥିତ ଶିକ୍ଷକଙ୍କୁ ବାଛନ୍ତୁ — ତୁରନ୍ତ ଖାଲି ଥିବା ଉପଯୁକ୍ତ ଶିକ୍ଷକଙ୍କ ତାଲିକା ପ୍ରସ୍ତୁତ ହୋଇଯିବ।'
                    : 'Check one or more absent teachers on the left to automatically scan today’s timetable and assign free substitute teachers.'}
                </p>
              </div>
            ) : adjustments.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm sm:text-base font-medium text-emerald-950">
                {isOr
                  ? `${dayLabel(adjustmentDay, true)} ଦିନ ବଛାଯାଇଥିବା ଶିକ୍ଷକଙ୍କର କୌଣସି ଶ୍ରେଣୀ ପିରିୟଡ୍ ନାହିଁ।`
                  : `Selected absent teacher(s) have no scheduled periods on ${dayLabel(adjustmentDay, true)}.`}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs sm:text-sm font-bold text-slate-700">
                      <th className="py-3 px-3">{isOr ? 'ପିରିୟଡ୍' : 'Period'}</th>
                      <th className="py-3 px-3">{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</th>
                      <th className="py-3 px-3">{isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent Teacher'}</th>
                      <th className="py-3 px-3">{isOr ? 'ବିକଳ୍ପ ଶିକ୍ଷକ (Substitute)' : 'Assigned Substitute'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {adjustments.map((adj) => {
                      const chosenCand = adj.candidates.find(
                        (c) => c.teacherId === adj.assignedSubstituteId
                      );
                      return (
                        <tr key={adj.slotKey} className="bg-white">
                          <td className="py-3.5 px-3 font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                            P{adj.periodIndex + 1}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                            {adj.className}
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-slate-900">{adj.absentTeacherName}</p>
                            <p className="text-xs text-slate-500">{adj.subject}</p>
                          </td>
                          <td className="py-3.5 px-3 space-y-1.5">
                            {adj.candidates.length > 0 ? (
                              <>
                                <select
                                  value={adj.assignedSubstituteId ?? ''}
                                  onChange={(e) =>
                                    setManualOverrides((prev) => ({
                                      ...prev,
                                      [adj.slotKey]: e.target.value || null,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[40px]"
                                >
                                  {adj.candidates.map((cand) => (
                                    <option key={cand.teacherId} value={cand.teacherId}>
                                      {cand.teacherName} ({cand.subject}) — {cand.periodsOnDay}{' '}
                                      {isOr ? 'ପିରିୟଡ୍' : 'pds'}
                                      {cand.teachesSameClass
                                        ? isOr
                                          ? ' ★ ସମାନ ଶ୍ରେଣୀ'
                                          : ' ★ Same Class'
                                        : ''}
                                    </option>
                                  ))}
                                </select>
                                {chosenCand && (
                                  <p className="text-xs text-emerald-800 font-medium">
                                    {chosenCand.teachesSameClass
                                      ? isOr
                                        ? `ସମାନ ଶ୍ରେଣୀ ଶିକ୍ଷକ · ଆଜି ${chosenCand.periodsOnDay} ପିରିୟଡ୍`
                                        : `Teaches ${adj.className} · ${chosenCand.periodsOnDay} periods today`
                                      : isOr
                                      ? `ଖାଲି ଶିକ୍ଷକ · ଆଜି ${chosenCand.periodsOnDay} ପିରିୟଡ୍`
                                      : `Lowest daily load · ${chosenCand.periodsOnDay} periods today`}
                                  </p>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                {isOr
                                  ? 'ଏହି ପିରିୟଡରେ କୌଣସି ଖାଲି ଶିକ୍ଷକ ନାହାନ୍ତି'
                                  : 'No free teacher available in this period'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
