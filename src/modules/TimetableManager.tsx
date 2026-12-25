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
  Unlock,
  ShieldCheck,
  Pin,
  Clock,
  BookOpen,
  XCircle,
  CalendarClock,
  FileSpreadsheet,
  Download,
  SlidersHorizontal,
  Sun,
  LayoutGrid,
  Search,
  BellRing,
  Upload,
  Link2,
  Share2,
  Loader2,
  X,
  Check,
  ArrowRight,
  Save,
} from 'lucide-react';
import type { Language } from '../types';
import {
  ALL_DAYS,
  DEFAULT_CORE_SUBJECT_KEYWORDS,
  DEFAULT_SCHEDULING_RULES,
  DEFAULT_TIMETABLE_CONFIG,
  buildMasterMatrixColumns,
  computeDailyAdjustments,
  downloadAdjustmentSlipPdf,
  expandPeriodLockCells,
  shareAdjustmentSlipPdfOnWhatsApp,
  formatCompactClass,
  formatCompactTimeRange,
  formatMinutesToHHMM,
  formatSubjectCode,
  generateClashFreeTimetable,
  getActivePeriodCountForDay,
  getFirstHalfBreakLabel,
  getFirstHalfPeriodCount,
  getPeriodEventForDay,
  getPrimaryScheduleProfile,
  getProfileForDay,
  getTeacherDesignation,
  isCorePrioritySubject,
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
  type SchedulingRulesConfig,
  type TeacherInput,
  type TimetableConfig,
  type TimetableConflict,
  type TimetableConflictType,
} from '../utils/timetableEngine';
import {
  exportClassWiseExcel,
  exportClassWisePdf,
  exportMasterCommonRoomExcel,
  exportMasterCommonRoomPdf,
  exportMasterConsolidatedPdf,
  exportTeacherWiseExcel,
  exportTeacherWisePdf,
} from '../utils/timetableExports';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { BellScheduleSettings } from '../components/timetable/BellScheduleSettings';
import { SmartBellScheduler } from '../components/timetable/SmartBellScheduler';
import { TimetableImportPanel } from '../components/timetable/TimetableImportPanel';
import {
  clearTimetableSource,
  loadTimetableSource,
  type TimetableSourceInfo,
} from '../utils/timetableImport';
import {
  getTodayLocalIso,
  loadSavedDailyAdjustments,
  saveDailyAdjustmentsState,
} from '../utils/classroomHubEngine';

interface TimetableManagerProps {
  lang: Language;
  initialView?: 'classGrid' | 'adjustment';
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

export function TimetableManager({ lang, initialView = 'classGrid' }: TimetableManagerProps) {
  const isOr = lang === 'or';

  const [config, setConfig] = useState<TimetableConfig>(() => loadSavedTimetableConfig());
  const [seed, setSeed] = useState(0);
  const [timetable, setTimetable] = useState<GeneratedTimetable>(() => {
    const saved = loadSavedTimetableResult();
    if (saved) return saved;
    return generateClashFreeTimetable(loadSavedTimetableConfig(), 0);
  });

  const [subView, setSubView] = useState<
    | 'classGrid'
    | 'teacherGrid'
    | 'masterGrid'
    | 'import'
    | 'timings'
    | 'smartBell'
    | 'rules'
    | 'setup'
    | 'adjustment'
  >(initialView);

  useEffect(() => {
    setSubView(initialView);
  }, [initialView]);
  const [sourceInfo, setSourceInfo] = useState<TimetableSourceInfo | null>(() =>
    loadTimetableSource()
  );

  // Class, Teacher & Master Common Room grid filters
  const [selectedClass, setSelectedClass] = useState<string>(
    () => config.classes[0] ?? 'Class VI'
  );
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    () => config.teachers[0]?.id ?? ''
  );
  const [masterLayout, setMasterLayout] = useState<'consolidated' | 'singleDay'>('consolidated');
  const [masterDay, setMasterDay] = useState<DayId>(() => getDefaultDayId(config.days));
  const [masterSearch, setMasterSearch] = useState('');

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
  const [newTeacherDesignation, setNewTeacherDesignation] = useState('');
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
  const [newCoreKeyword, setNewCoreKeyword] = useState('');

  // Quick 1-click inline cell locking on the Class Timetable Grid
  const [quickLockTarget, setQuickLockTarget] = useState<{
    className: string;
    day: DayId;
    periodIndex: number;
  } | null>(null);
  const [quickLockSubject, setQuickLockSubject] = useState('');
  const [quickLockTeacherId, setQuickLockTeacherId] = useState('');
  const [showAllConflicts, setShowAllConflicts] = useState(false);

  // Daily Adjustment (Substitution) state (persisted & synced with Smart Classroom Bell & Teacher Companion)
  const [adjustmentDay, setAdjustmentDay] = useState<DayId>(() => {
    const saved = loadSavedDailyAdjustments();
    if (saved && saved.dateIso === getTodayLocalIso() && config.days.includes(saved.day)) {
      return saved.day;
    }
    return getDefaultDayId(config.days);
  });
  const [absentIds, setAbsentIds] = useState<string[]>(() => {
    const saved = loadSavedDailyAdjustments();
    return saved && saved.dateIso === getTodayLocalIso() ? saved.absentIds : [];
  });
  const [manualOverrides, setManualOverrides] = useState<Record<string, string | null>>(() => {
    const saved = loadSavedDailyAdjustments();
    return saved && saved.dateIso === getTodayLocalIso() ? saved.manualOverrides : {};
  });
  const [adjustmentSlipBusy, setAdjustmentSlipBusy] = useState<'download' | 'share' | null>(null);
  const [adjustmentSlipError, setAdjustmentSlipError] = useState<string | null>(null);
  const [showSubstitutionModal, setShowSubstitutionModal] = useState(false);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string | null>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Download / Export Timetable toolbar state
  const [exportMode, setExportMode] = useState<'classWise' | 'teacherWise' | 'masterConsolidated'>(
    'classWise'
  );
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // Live pre-generation constraint validation
  const liveValidation = useMemo(() => validateTimetableConstraints(config), [config]);
  const activeSchedulingRules = config.schedulingRules ?? DEFAULT_SCHEDULING_RULES;

  useEffect(() => {
    saveTimetableConfig(config);
  }, [config]);

  // Keep TimetableManager & Daily Adjustment synced whenever a school timetable is uploaded/linked anywhere in the app
  useEffect(() => {
    const handleExternalImport = () => {
      const nextCfg = loadSavedTimetableConfig();
      const nextResult = loadSavedTimetableResult();
      setConfig(nextCfg);
      if (nextResult) {
        setTimetable(nextResult);
      }
      setSourceInfo(loadTimetableSource());
      setAbsentIds([]);
      setManualOverrides({});
      if (nextCfg.classes[0]) {
        setSelectedClass(nextCfg.classes[0]);
        setSetupClassTab(nextCfg.classes[0]);
      }
      if (nextCfg.teachers[0]) {
        setSelectedTeacherId(nextCfg.teachers[0].id);
      }
    };
    window.addEventListener('sahayata-timetable-imported', handleExternalImport);
    return () => window.removeEventListener('sahayata-timetable-imported', handleExternalImport);
  }, []);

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
    if (!config.days.includes(masterDay) && config.days.length > 0) {
      setMasterDay(config.days[0]);
    }
  }, [config, selectedClass, setupClassTab, selectedTeacherId, newAllocTeacherId, adjustmentDay, masterDay]);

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

  const homeroomByTeacher = useMemo(() => {
    const map = new Map<string, string>();
    for (const [cls, tid] of Object.entries(config.classTeachers)) {
      if (tid) map.set(tid, cls);
    }
    return map;
  }, [config.classTeachers]);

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
    clearTimetableSource();
    setSourceInfo(null);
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
      designation: newTeacherDesignation.trim() || undefined,
      subject: newTeacherSubject.trim(),
      classes: [],
      periodsPerClassPerWeek: 4,
      availableDays:
        newTeacherAvailDays.length > 0 ? [...newTeacherAvailDays] : [...config.days],
      unavailablePeriods: [...newTeacherBlockedPeriods],
      maxWeeklyPeriods: Math.max(1, Math.min(54, Number(newTeacherMaxWeekly) || 28)),
    };
    setNewTeacherName('');
    setNewTeacherDesignation('');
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

  const handleUpdateSchedulingRules = (patch: Partial<SchedulingRulesConfig>) => {
    const current = config.schedulingRules ?? DEFAULT_SCHEDULING_RULES;
    applyConfigAndRegenerate({
      ...config,
      schedulingRules: {
        ...current,
        ...patch,
      },
    });
  };

  const handleAddCoreKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCoreKeyword.trim();
    if (!cleaned) return;
    const current = activeSchedulingRules.coreSubjectKeywords;
    if (current.some((k) => k.toLowerCase() === cleaned.toLowerCase())) {
      setNewCoreKeyword('');
      return;
    }
    handleUpdateSchedulingRules({ coreSubjectKeywords: [...current, cleaned] });
    setNewCoreKeyword('');
  };

  const handleRemoveCoreKeyword = (kw: string) => {
    const next = activeSchedulingRules.coreSubjectKeywords.filter((k) => k !== kw);
    handleUpdateSchedulingRules({ coreSubjectKeywords: next });
  };

  const handleOpenQuickLock = (className: string, day: DayId, periodIndex: number) => {
    const existingSlot = timetable.classGrid[className]?.[day]?.[periodIndex];
    const fallbackAlloc = config.classSubjects.find((a) => a.className === className);
    setQuickLockTarget({ className, day, periodIndex });
    setQuickLockSubject(existingSlot?.subject ?? fallbackAlloc?.subject ?? '');
    setQuickLockTeacherId(
      existingSlot && !existingSlot.isCollectiveActivity
        ? existingSlot.teacherId
        : fallbackAlloc?.teacherId ?? ''
    );
  };

  const handleSaveQuickLock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickLockTarget || !quickLockSubject.trim()) return;
    const { className, day, periodIndex } = quickLockTarget;
    const newRule: PeriodLockRule = {
      id: `lock-cell-${Date.now()}`,
      subject: quickLockSubject.trim(),
      teacherId: quickLockTeacherId || undefined,
      supervisorLabel: quickLockTeacherId ? undefined : 'All Staff / Activity',
      days: [day],
      slotPreset: 'custom',
      periodIndices: [periodIndex],
      classes: [className],
      deductFromSubjectQuota: true,
    };

    // Replace any existing single-cell lock targeting this exact cell
    const filtered = config.periodLocks.filter((r) => {
      const sameSingleClass = r.classes.length === 1 && r.classes[0] === className;
      const sameSingleDay = r.days.length === 1 && r.days[0] === day;
      const resolved = resolvePeriodIndicesForLock(r, getActivePeriodCountForDay(config, day));
      const sameSinglePeriod = resolved.length === 1 && resolved[0] === periodIndex;
      return !(sameSingleClass && sameSingleDay && sameSinglePeriod);
    });

    applyConfigAndRegenerate({
      ...config,
      periodLocks: [...filtered, newRule],
    });
    setQuickLockTarget(null);
  };

  const handleQuickUnlockCell = (
    className: string,
    day: DayId,
    periodIndex: number,
    lockRuleId?: string
  ) => {
    const rule = lockRuleId
      ? config.periodLocks.find((r) => r.id === lockRuleId)
      : config.periodLocks.find((r) => {
          const targetsClass = r.classes.length === 0 || r.classes.includes(className);
          const targetsDay = r.days.includes(day);
          const resolved = resolvePeriodIndicesForLock(r, getActivePeriodCountForDay(config, day));
          return targetsClass && targetsDay && resolved.includes(periodIndex);
        });
    if (!rule) return;

    const resolved = resolvePeriodIndicesForLock(rule, getActivePeriodCountForDay(config, day));
    const isSingleCellRule =
      rule.classes.length === 1 &&
      rule.classes[0] === className &&
      rule.days.length === 1 &&
      rule.days[0] === day &&
      resolved.length === 1 &&
      resolved[0] === periodIndex;

    if (isSingleCellRule) {
      handleRemovePeriodLock(rule.id);
    } else {
      // Broader multi-class/day rule — navigate to Rules & Locking so teacher can edit or remove it safely
      setSubView('rules');
    }
  };

  // Conflict lookup maps for instant highlighting on Class & Teacher grids
  const conflictMaps = useMemo(() => {
    const classCellMap = new Map<string, TimetableConflict[]>();
    const teacherCellMap = new Map<string, TimetableConflict[]>();
    const teacherZeroDayMap = new Map<string, TimetableConflict>();
    const classConflictCount = new Map<string, number>();
    const teacherConflictCount = new Map<string, number>();

    for (const c of timetable.conflicts ?? []) {
      if (c.className && c.day && typeof c.periodIndex === 'number') {
        const key = `${c.className}::${c.day}::${c.periodIndex}`;
        const list = classCellMap.get(key) ?? [];
        list.push(c);
        classCellMap.set(key, list);
        classConflictCount.set(c.className, (classConflictCount.get(c.className) ?? 0) + 1);
      }
      if (c.teacherId && c.day && typeof c.periodIndex === 'number') {
        const key = `${c.teacherId}::${c.day}::${c.periodIndex}`;
        const list = teacherCellMap.get(key) ?? [];
        list.push(c);
        teacherCellMap.set(key, list);
        teacherConflictCount.set(c.teacherId, (teacherConflictCount.get(c.teacherId) ?? 0) + 1);
      }
      if (c.type === 'TEACHER_ZERO_DAY' && c.teacherId && c.day) {
        teacherZeroDayMap.set(`${c.teacherId}::${c.day}`, c);
        teacherConflictCount.set(c.teacherId, (teacherConflictCount.get(c.teacherId) ?? 0) + 1);
      }
    }

    return {
      classCellMap,
      teacherCellMap,
      teacherZeroDayMap,
      classConflictCount,
      teacherConflictCount,
    };
  }, [timetable.conflicts]);

  // Unique human-readable conflict messages for banners (avoids listing both cells of a duplicate/back-to-back twice)
  const uniqueConflicts = useMemo(() => {
    const seen = new Set<string>();
    const list: TimetableConflict[] = [];
    for (const c of timetable.conflicts ?? []) {
      const sig = `${c.type}::${c.messageEn}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      list.push(c);
    }
    return list;
  }, [timetable.conflicts]);

  const primaryConflicts = useMemo(
    () => uniqueConflicts.filter((c) => c.type !== 'TEACHER_BACK_TO_BACK'),
    [uniqueConflicts]
  );

  const conflictBadgeLabel = (type: TimetableConflictType): string => {
    switch (type) {
      case 'DUPLICATE_SUBJECT_DAY':
        return isOr ? 'ବିଷୟ ପୁନରାବୃତ୍ତି' : 'Duplicate Subject';
      case 'BACK_TO_BACK_SUBJECT':
        return isOr ? 'ଲଗାତାର ପିରିୟଡ୍' : 'Back-to-Back';
      case 'TEACHER_BACK_TO_BACK':
        return isOr ? 'ଲଗାତାର (କୋମଳ)' : 'Back-to-Back (Soft)';
      case 'CORE_AFTER_BREAK':
        return isOr ? 'ବିରତି ପରେ ମୁଖ୍ୟ' : 'Core After Break';
      case 'TEACHER_ZERO_DAY':
        return isOr ? '୦ କ୍ଲାସ୍' : '0 Classes';
      case 'TEACHER_CLASH':
        return isOr ? 'ଶିକ୍ଷକ ଦ୍ୱନ୍ଦ୍ୱ' : 'Teacher Clash';
      case 'AVAILABILITY_VIOLATION':
        return isOr ? 'ଅନୁପଲବ୍ଧ' : 'Unavailable';
      case 'UNPLACED_PERIOD':
        return isOr ? 'ଅବସିତ' : 'Unplaced';
    }
  };

  const handleExportMasterPdf = (mode: 'consolidated' | DayId) => {
    try {
      const filename =
        mode === 'consolidated'
          ? exportMasterConsolidatedPdf(config, timetable)
          : exportMasterCommonRoomPdf(config, timetable, mode);
      setExportFeedback(
        isOr
          ? `ମାଷ୍ଟର୍ ସମୟସାରଣୀ PDF ଡାଉନଲୋଡ୍ ହେଲା: ${filename}`
          : `Downloaded ${filename}`
      );
    } catch {
      setExportFeedback(
        isOr
          ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀ PDF ତିଆରି କରିବାରେ ତ୍ରୁଟି ହେଲା।'
          : 'Could not generate Master Timetable PDF. Please try again.'
      );
    }
  };

  const handleExportMasterExcel = () => {
    try {
      const filename = exportMasterCommonRoomExcel(config, timetable);
      setExportFeedback(
        isOr
          ? `ମାଷ୍ଟର୍ ସମୟସାରଣୀ Excel ଡାଉନଲୋଡ୍ ହେଲା: ${filename}`
          : `Downloaded ${filename}`
      );
    } catch {
      setExportFeedback(
        isOr
          ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀ Excel ତିଆରି କରିବାରେ ତ୍ରୁଟି ହେଲା।'
          : 'Could not generate Master Timetable Excel file. Please try again.'
      );
    }
  };

  const handleToggleAbsent = (id: string) => {
    setSavedNotice(null);
    setAbsentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleOpenSubstitutionModal = () => {
    if (absentIds.length === 0) return;
    setAdjustmentSlipError(null);
    setDraftOverrides({ ...manualOverrides });
    setShowSubstitutionModal(true);
  };

  const handleCancelSubstitutionModal = () => {
    setDraftOverrides({ ...manualOverrides });
    setAdjustmentSlipError(null);
    setShowSubstitutionModal(false);
  };

  const handleConfirmSubstitutions = () => {
    const committedOverrides = { ...draftOverrides };
    setManualOverrides(committedOverrides);
    const committedAdjustments = computeDailyAdjustments(
      timetable,
      config.teachers,
      adjustmentDay,
      absentIds,
      committedOverrides
    );
    saveDailyAdjustmentsState({
      dateIso: getTodayLocalIso(),
      day: adjustmentDay,
      absentIds,
      manualOverrides: committedOverrides,
      adjustments: committedAdjustments,
      updatedAt: new Date().toISOString(),
    });
    setShowSubstitutionModal(false);
    setSavedNotice(
      isOr
        ? `${absentIds.length} ଜଣ ଅନୁପସ୍ଥିତ ଶିକ୍ଷକଙ୍କ ପାଇଁ ${committedAdjustments.length} ଟି ସବ୍‌ଷ୍ଟିଚ୍ୟୁସନ୍ ସେଭ୍ ହେଲା।`
        : `Saved ${committedAdjustments.length} substitution(s) for ${absentIds.length} absent teacher(s).`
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
      } else if (exportMode === 'teacherWise') {
        filename =
          format === 'excel'
            ? exportTeacherWiseExcel(config, timetable)
            : exportTeacherWisePdf(config, timetable);
      } else {
        filename =
          format === 'excel'
            ? exportMasterCommonRoomExcel(config, timetable)
            : exportMasterConsolidatedPdf(config, timetable);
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

  const draftAdjustments = useMemo(
    () =>
      computeDailyAdjustments(
        timetable,
        config.teachers,
        adjustmentDay,
        absentIds,
        draftOverrides
      ),
    [timetable, config.teachers, adjustmentDay, absentIds, draftOverrides]
  );

  // Sync live Daily Adjustments (Substitutes) to Classroom Smart Panel & Teacher Smartphone Companion
  useEffect(() => {
    saveDailyAdjustmentsState({
      dateIso: getTodayLocalIso(),
      day: adjustmentDay,
      absentIds,
      manualOverrides,
      adjustments,
      updatedAt: new Date().toISOString(),
    });
  }, [adjustmentDay, absentIds, manualOverrides, adjustments]);

  const dayLabel = (id: DayId, full = false) => {
    const meta = ALL_DAYS.find((d) => d.id === id);
    if (!meta) return id;
    if (isOr) return full ? meta.fullOr : meta.shortOr;
    return full ? meta.fullEn : meta.shortEn;
  };

  const absentTeachersList = config.teachers.filter((t) => absentIds.includes(t.id));

  const activeSpeechAdjustments = showSubstitutionModal ? draftAdjustments : adjustments;

  const adjustmentSpeechSummary = useMemo(() => {
    if (activeSpeechAdjustments.length === 0) return '';
    const dName = dayLabel(adjustmentDay, true);
    const items = activeSpeechAdjustments.map((a) => {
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
  }, [activeSpeechAdjustments, adjustmentDay, teacherMap, isOr]);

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
    <div className={subView === 'adjustment' ? 'space-y-4' : 'space-y-6'}>
      {/* Sub-module Header, Verification Summary & Download / Export Toolbar (hidden in direct Substitution mode for zero-scroll access) */}
      {subView !== 'adjustment' && (
      <div className="rounded-3xl liquid-glass-elevated p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
              {!liveValidation.isValid ? (
                <span className="inline-flex items-center gap-1.5 text-red-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {isOr
                    ? `${liveValidation.errors.length}ଟି ନିୟମ ଦ୍ୱନ୍ଦ୍ୱ ସମାଧାନ ଆବଶ୍ୟକ`
                    : `${liveValidation.errors.length} Constraint Error(s) Need Resolution`}
                </span>
              ) : timetable.audit.allConstraintsMet ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {isOr
                    ? 'ସମସ୍ତ ନିୟମ ଓ ଉପଲବ୍ଧତା ଯାଞ୍ଚ ସଫଳ · ଶୂନ୍ୟ ଦ୍ୱନ୍ଦ୍ୱ'
                    : 'All Constraints Verified · Zero Conflicts'}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setSubView('rules')}
                  className="inline-flex items-center gap-1.5 text-amber-800 hover:underline cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                  <span>
                    {isOr
                      ? `${primaryConflicts.length}ଟି ସମୟସାରଣୀ ଦ୍ୱନ୍ଦ୍ୱ ଚିହ୍ନିତ (ଗ୍ରିଡରେ ହାଇଲାଇଟ୍)`
                      : `${primaryConflicts.length} Scheduling Conflict(s) Highlighted on Grid`}
                  </span>
                </button>
              )}
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-slate-600">
                {timetable.totalFilledSlots} / {timetable.totalAvailableSlots}{' '}
                {isOr ? 'ପିରିୟଡ୍' : 'periods'}
              </span>
              {activeSchedulingRules.avoidTeacherBackToBack && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  {timetable.audit.teacherBackToBackCount === 0 ? (
                    <span className="font-mono-tabular text-emerald-800">
                      {isOr ? '୦ ଶିକ୍ଷକ ଲଗାତାର ପିରିୟଡ୍' : '0 teacher back-to-back'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubView('masterGrid')}
                      className="font-mono-tabular text-amber-800 hover:underline cursor-pointer"
                    >
                      {timetable.audit.teacherBackToBackCount}{' '}
                      {isOr ? 'ଶିକ୍ଷକ ଲଗାତାର (କୋମଳ)' : 'teacher back-to-back (soft)'}
                    </button>
                  )}
                </>
              )}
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
              onClick={() => setSubView('import')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                subView === 'import'
                  ? 'bg-indigo-800 text-white'
                  : 'border border-indigo-300 bg-indigo-50 text-indigo-950 hover:bg-indigo-100'
              }`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ସମୟସାରଣୀ ଅପଲୋଡ୍ / ଲିଙ୍କ୍' : 'Upload / Link Timetable'}</span>
            </button>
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
                : exportMode === 'teacherWise'
                ? isOr
                  ? `ଶିକ୍ଷକ-ଭିତ୍ତିକ: କାର୍ଯ୍ୟଭାର ସାରାଂଶ + ${config.teachers.length} ଶିକ୍ଷକଙ୍କ ବ୍ୟକ୍ତିଗତ ସମୟସାରଣୀ (FREE ପିରିୟଡ୍ ସହିତ)`
                  : `Teacher-Wise: Workload Summary + ${config.teachers.length} individual staff schedules showing assigned classes, FREE slots & weekly load`
                : isOr
                ? `ସମନ୍ୱିତ ମାଷ୍ଟର୍ (A4): ଗୋଟିଏ A4 ଲ୍ୟାଣ୍ଡସ୍କେପ୍ ପୃଷ୍ଠାରେ ଉପରେ ସମସ୍ତ ଦିନ/ପିରିୟଡ୍/ସମୟ ଓ ବାମରେ ସମସ୍ତ ${config.teachers.length} ଶିକ୍ଷକ (ବିଷୟ କୋଡ୍ / ଶ୍ରେଣୀ, ଖାଲି ପିରିୟଡ୍ ଶୂନ୍ୟ)`
                : `Consolidated Master (A4): Single-page A4 Landscape matrix with Days, Periods & vertical Timings across top × all ${config.teachers.length} teachers on left (Subject Code / Class, free cells blank)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label={isOr ? 'ଏକ୍ସପୋର୍ଟ ମୋଡ୍' : 'Export view mode'}
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => {
                  setExportMode('classWise');
                  setExportFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                  exportMode === 'classWise'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ' : 'Class-Wise'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMode('teacherWise');
                  setExportFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                  exportMode === 'teacherWise'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ଶିକ୍ଷକ-ଭିତ୍ତିକ' : 'Teacher-Wise'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMode('masterConsolidated');
                  setExportFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                  exportMode === 'masterConsolidated'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ମାଷ୍ଟର୍ (A4)' : 'Master (A4)'}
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
      )}

      {/* Persistent Constraint Error Banner (shown on non-substitution views when hard constraints fail) */}
      {subView !== 'adjustment' && !liveValidation.isValid && (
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

      {/* Segmented View Controls (hidden in direct Substitution mode for zero-scroll access) */}
      {subView !== 'adjustment' && (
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
              id: 'masterGrid',
              label: isOr ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀ (କମନ୍ ରୁମ୍)' : 'Master Timetable',
              icon: LayoutGrid,
            },
            {
              id: 'import',
              label: isOr ? 'ଅପଲୋଡ୍ / ଲିଙ୍କ୍' : 'Upload / Link',
              icon: Upload,
            },
            {
              id: 'timings',
              label: isOr ? 'ସମୟ ଓ ବେଲ୍ ସେଟଅପ୍' : 'Timings & Bell Setup',
              icon: Clock,
            },
            {
              id: 'smartBell',
              label: isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଘୋଷଣା' : 'Smart Bell & PA',
              icon: BellRing,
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
                if (tab.id === 'masterGrid') setExportMode('masterConsolidated');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                subView === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'rules' && (!liveValidation.isValid || primaryConflicts.length > 0) && (
                <span
                  className={`font-mono-tabular text-xs font-bold ${
                    !liveValidation.isValid ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  ({!liveValidation.isValid ? liveValidation.errors.length : primaryConflicts.length})
                </span>
              )}
            </button>
          );
        })}
      </div>
      )}

      {/* VIEW 1: WEEKLY CLASS TIMETABLE */}
      {subView === 'classGrid' && (() => {
        const selectedClassConflicts = uniqueConflicts.filter((c) => c.className === selectedClass);
        const hasClassErrors = selectedClassConflicts.some((c) => c.severity === 'error');
        const primaryDay = timetable.days[0] ?? 'mon';
        const primaryFirstHalfEnd = getFirstHalfPeriodCount(config, primaryDay);
        const visibleConflicts = showAllConflicts
          ? selectedClassConflicts
          : selectedClassConflicts.slice(0, 4);

        return (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {config.classes.map((cls) => {
                  const clsConflictCnt = conflictMaps.classConflictCount.get(cls) ?? 0;
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => {
                        setSelectedClass(cls);
                        setQuickLockTarget(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                        selectedClass === cls
                          ? 'bg-emerald-800 text-white border-emerald-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{cls}</span>
                      {clsConflictCnt > 0 && (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            selectedClass === cls ? 'text-amber-300' : 'text-amber-600'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 transition-colors cursor-pointer min-h-[38px] whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ବେଲ୍ ସମୟ ସେଟଅପ୍' : 'Edit Bell Timings'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('rules')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer min-h-[38px] whitespace-nowrap"
                >
                  <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isOr
                      ? `ନିୟମ ଓ ଲକ୍ (${config.periodLocks.length})`
                      : `Rules & Locks (${config.periodLocks.length})`}
                  </span>
                </button>
              </div>
            </div>

            {/* Inline Quick Cell-Locking Bar (triggered by clicking Lock on any grid cell) */}
            {quickLockTarget && quickLockTarget.className === selectedClass && (
              <form
                onSubmit={handleSaveQuickLock}
                className="rounded-xl border border-indigo-300 bg-indigo-50/70 p-4 flex flex-col lg:flex-row lg:items-end gap-3"
              >
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3">
                    <p className="text-xs font-bold text-indigo-950 mb-1">
                      {isOr ? 'ଲକ୍ ସ୍ଲଟ୍ (Slot)' : 'Locking Slot'}
                    </p>
                    <p className="text-sm font-mono-tabular font-bold text-indigo-900 py-2">
                      {quickLockTarget.className} · {dayLabel(quickLockTarget.day)} P
                      {quickLockTarget.periodIndex + 1}
                    </p>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      {isOr ? 'ବିଷୟ / କାର୍ଯ୍ୟକଳାପ' : 'Subject / Activity'}
                    </label>
                    <input
                      type="text"
                      list="quick-lock-subjects"
                      value={quickLockSubject}
                      onChange={(e) => setQuickLockSubject(e.target.value)}
                      placeholder={isOr ? 'ବିଷୟ ଲେଖନ୍ତୁ' : 'e.g., Mathematics'}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                      required
                    />
                    <datalist id="quick-lock-subjects">
                      {uniqueSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      {isOr ? 'ଶିକ୍ଷକ (କିମ୍ବା ସମସ୍ତ ଶିକ୍ଷକ)' : 'Teacher (or Collective Activity)'}
                    </label>
                    <select
                      value={quickLockTeacherId}
                      onChange={(e) => setQuickLockTeacherId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                    >
                      <option value="">
                        {isOr ? 'ସମସ୍ତ ଶିକ୍ଷକ / ସାମୂହିକ କାର୍ଯ୍ୟକ୍ରମ' : 'All Staff / Collective Activity'}
                      </option>
                      {config.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.subject})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-800 cursor-pointer min-h-[40px] whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{isOr ? 'ଲକ୍ କରି ତିଆରି କରନ୍ତୁ' : 'Lock & Regenerate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickLockTarget(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[40px]"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}

            {/* Class-Specific Scheduling Conflict Banner */}
            {selectedClassConflicts.length > 0 && (
              <div
                role="status"
                className={`rounded-xl border p-4 space-y-2 ${
                  hasClassErrors
                    ? 'border-red-300 bg-red-50/90 text-red-950'
                    : 'border-amber-300 bg-amber-50/90 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        hasClassErrors ? 'text-red-700' : 'text-amber-700'
                      }`}
                    />
                    <span>
                      {isOr
                        ? `${selectedClass} ରେ ${selectedClassConflicts.length}ଟି ନିୟମ ଦ୍ୱନ୍ଦ୍ୱ ଚିହ୍ନିତ:`
                        : `${selectedClassConflicts.length} Scheduling Conflict(s) Highlighted in ${selectedClass}:`}
                    </span>
                  </p>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    {selectedClassConflicts.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowAllConflicts((prev) => !prev)}
                        className="underline cursor-pointer"
                      >
                        {showAllConflicts
                          ? isOr
                            ? 'କମ୍ ଦେଖାନ୍ତୁ'
                            : 'Show fewer'
                          : isOr
                          ? `ସମସ୍ତ ${selectedClassConflicts.length} ଦେଖାନ୍ତୁ`
                          : `Show all ${selectedClassConflicts.length}`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSubView('rules')}
                      className="underline cursor-pointer"
                    >
                      {isOr ? 'ନିୟମ ଓ ଲକ୍ ଦେଖନ୍ତୁ' : 'Open Rules & Locking'}
                    </button>
                  </div>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  {visibleConflicts.map((c) => (
                    <li key={c.id}>{isOr ? c.messageOr : c.messageEn}</li>
                  ))}
                </ul>
              </div>
            )}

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
                      const isFirstHalfCol =
                        activeSchedulingRules.enforceCoreFirstHalf &&
                        col.periodIndex < primaryFirstHalfEnd;
                      return (
                        <th key={col.key} className="py-3 px-2.5 text-center font-mono-tabular">
                          <div>{isOr ? `ପିରିୟଡ୍ ${col.periodIndex + 1}` : `P${col.periodIndex + 1}`}</div>
                          <div className="text-[11px] font-mono-tabular font-normal text-slate-300 mt-0.5">
                            {col.timeRange}
                          </div>
                          {col.periodIndex === 0 && config.enforceClassTeacherFirstPeriod ? (
                            <div className="text-[10px] font-sans font-medium text-emerald-300 mt-0.5">
                              {isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ' : 'Class Teacher'}
                            </div>
                          ) : isFirstHalfCol ? (
                            <div className="text-[10px] font-sans font-medium text-sky-300 mt-0.5">
                              {isOr ? 'ପ୍ରଥମାର୍ଦ୍ଧ (Core)' : 'First Half'}
                            </div>
                          ) : null}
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
                    const dayFirstHalfEnd = getFirstHalfPeriodCount(config, day);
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

                          const cellConflicts =
                            conflictMaps.classCellMap.get(`${selectedClass}::${day}::${pIdx}`) ?? [];
                          const hasErrorConflict = cellConflicts.some((c) => c.severity === 'error');
                          const hasWarnConflict = cellConflicts.length > 0 && !hasErrorConflict;
                          const isCoreInFirstHalf =
                            Boolean(cell) &&
                            activeSchedulingRules.enforceCoreFirstHalf &&
                            pIdx < dayFirstHalfEnd &&
                            !isPeriodLock &&
                            isCorePrioritySubject(
                              cell!.subject,
                              activeSchedulingRules.coreSubjectKeywords
                            );
                          const conflictTooltip = cellConflicts
                            .map((c) => (isOr ? c.messageOr : c.messageEn))
                            .join(' | ');

                          return (
                            <td
                              key={col.key}
                              title={conflictTooltip || undefined}
                              className={`group relative py-2.5 px-2.5 border-r border-slate-100 last:border-r-0 align-top ${
                                hasErrorConflict
                                  ? 'bg-red-50/95 ring-2 ring-inset ring-red-400'
                                  : hasWarnConflict
                                  ? 'bg-amber-50/95 ring-2 ring-inset ring-amber-400'
                                  : isPeriodLock
                                  ? 'bg-indigo-50/80'
                                  : isCtLock
                                  ? 'bg-emerald-50/60'
                                  : isPinLock
                                  ? 'bg-amber-50/60'
                                  : ''
                              }`}
                            >
                              {/* Quick Lock / Unlock Slot Trigger */}
                              <div className="flex items-start justify-between gap-1">
                                {altPeriodEv ? (
                                  <p className="text-[10px] font-mono-tabular font-semibold text-amber-800 mb-1">
                                    {formatCompactTimeRange(
                                      altPeriodEv.startTime,
                                      altPeriodEv.endTime
                                    )}
                                  </p>
                                ) : (
                                  <span />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    isPeriodLock
                                      ? handleQuickUnlockCell(
                                          selectedClass,
                                          day,
                                          pIdx,
                                          cell?.lockRuleId
                                        )
                                      : handleOpenQuickLock(selectedClass, day, pIdx)
                                  }
                                  title={
                                    isPeriodLock
                                      ? isOr
                                        ? 'ଏହି ସ୍ଲଟ୍ ଅନଲକ୍ / ପରିବର୍ତ୍ତନ କରନ୍ତୁ'
                                        : 'Unlock or manage locked slot'
                                      : isOr
                                      ? 'ଏହି ପିରିୟଡ୍ ଓ ଶିକ୍ଷକଙ୍କୁ ଲକ୍ କରନ୍ତୁ'
                                      : 'Lock subject & teacher to this slot'
                                  }
                                  className={`p-1 rounded transition-opacity cursor-pointer shrink-0 ${
                                    isPeriodLock
                                      ? 'text-indigo-700 hover:bg-indigo-100 opacity-80 group-hover:opacity-100'
                                      : 'text-slate-400 hover:text-indigo-700 hover:bg-slate-100 opacity-0 group-hover:opacity-100 focus:opacity-100'
                                  }`}
                                >
                                  {isPeriodLock ? (
                                    <Unlock className="w-3 h-3" />
                                  ) : (
                                    <Lock className="w-3 h-3" />
                                  )}
                                </button>
                              </div>

                              {cell ? (
                                <div className="space-y-0.5">
                                  <p
                                    className={`font-bold leading-snug ${
                                      hasErrorConflict
                                        ? 'text-red-950'
                                        : isPeriodLock
                                        ? 'text-indigo-950'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {cell.subject}
                                  </p>
                                  <p
                                    className={`text-xs font-medium ${
                                      hasErrorConflict
                                        ? 'text-red-800'
                                        : isPeriodLock
                                        ? 'text-indigo-800'
                                        : 'text-emerald-800'
                                    }`}
                                  >
                                    {cell.teacherName}
                                  </p>
                                  {cellConflicts.length > 0 && (
                                    <div className="pt-1 space-y-0.5">
                                      {Array.from(new Set(cellConflicts.map((c) => c.type))).map(
                                        (cType) => {
                                          const cObj = cellConflicts.find((x) => x.type === cType)!;
                                          return (
                                            <p
                                              key={cType}
                                              className={`inline-flex items-center gap-1 text-[11px] font-bold leading-tight ${
                                                cObj.severity === 'error'
                                                  ? 'text-red-700'
                                                  : 'text-amber-800'
                                              }`}
                                            >
                                              <AlertTriangle className="w-3 h-3 shrink-0" />
                                              <span>{conflictBadgeLabel(cType)}</span>
                                            </p>
                                          );
                                        }
                                      )}
                                    </div>
                                  )}
                                  {cellConflicts.length === 0 && isCoreInFirstHalf && !isCtLock && (
                                    <p className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-800 pt-0.5">
                                      <Sun className="w-3 h-3 shrink-0" />
                                      <span>{isOr ? 'ପ୍ରଥମାର୍ଦ୍ଧ ମୁଖ୍ୟ' : 'Core · 1st Half'}</span>
                                    </p>
                                  )}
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
                {isOr ? 'ସକାଳ ପ୍ରାର୍ଥନା / ସଭା' : 'Morning Prayer'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                <span className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-300 inline-block" />
                {isOr ? 'ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ' : 'Recess / Lunch'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
                <span className="w-3 h-3 rounded-sm bg-indigo-100 border border-indigo-300 inline-block" />
                {isOr ? 'ପିରିୟଡ୍ ଲକ୍ (ହୋଭର୍ କରି ଲକ୍ କରନ୍ତୁ)' : 'Locked Slot (hover cell to lock)'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                <span className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300 inline-block" />
                {isOr ? 'ଶ୍ରେଣୀ ଶିକ୍ଷକ (P1)' : 'Class Teacher P1'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                <span className="w-3 h-3 rounded-sm bg-red-100 border-2 border-red-400 inline-block" />
                {isOr ? 'ନିୟମ ଦ୍ୱନ୍ଦ୍ୱ (Duplicate / Back-to-Back)' : 'Rule Conflict (Error)'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                <span className="w-3 h-3 rounded-sm bg-amber-100 border-2 border-amber-400 inline-block" />
                {isOr ? 'ବିରତି ପରେ ମୁଖ୍ୟ ବିଷୟ (Warning)' : 'Core After Break (Warning)'}
              </span>
            </div>
          </section>
        );
      })()}

      {/* VIEW 2: TEACHER-WISE TIMETABLE */}
      {subView === 'teacherGrid' && (() => {
        const selectedTeacherConflicts = uniqueConflicts.filter(
          (c) => c.teacherId === selectedTeacherId
        );
        const hasTeacherErrors = selectedTeacherConflicts.some((c) => c.severity === 'error');

        return (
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
                  {config.teachers.map((teacher) => {
                    const cCount = conflictMaps.teacherConflictCount.get(teacher.id) ?? 0;
                    return (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name} — {teacher.subject}
                        {cCount > 0 ? ` (${cCount} ${isOr ? 'ଦ୍ୱନ୍ଦ୍ୱ' : 'conflict(s)'})` : ''}
                      </option>
                    );
                  })}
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

            {selectedTeacherConflicts.length > 0 && (
              <div
                role="status"
                className={`rounded-xl border p-4 space-y-2 ${
                  hasTeacherErrors
                    ? 'border-red-300 bg-red-50/90 text-red-950'
                    : 'border-amber-300 bg-amber-50/90 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        hasTeacherErrors ? 'text-red-700' : 'text-amber-700'
                      }`}
                    />
                    <span>
                      {isOr
                        ? `${selectedTeacherConflicts.length}ଟି ଶିକ୍ଷକ ସମୟସାରଣୀ ଦ୍ୱନ୍ଦ୍ୱ ଚିହ୍ନିତ:`
                        : `${selectedTeacherConflicts.length} Scheduling Conflict(s) for Selected Teacher:`}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubView('rules')}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    {isOr ? 'ନିୟମ ଓ ଲକ୍ ଦେଖନ୍ତୁ' : 'Review Rules & Locking'}
                  </button>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  {selectedTeacherConflicts.map((c) => (
                    <li key={c.id}>{isOr ? c.messageOr : c.messageEn}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse min-w-[940px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-sm font-semibold">
                    <th className="py-3.5 px-4 w-44">{isOr ? 'ଦିନ ଓ ପ୍ରୋଫାଇଲ୍' : 'Day & Schedule'}</th>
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
                    const zeroDayConflict = conflictMaps.teacherZeroDayMap.get(
                      `${selectedTeacherId}::${day}`
                    );
                    const dayLoadCount = row.filter(Boolean).length;

                    return (
                      <tr
                        key={day}
                        className={zeroDayConflict ? 'bg-red-50/40' : 'bg-white'}
                      >
                        <td
                          title={
                            zeroDayConflict
                              ? isOr
                                ? zeroDayConflict.messageOr
                                : zeroDayConflict.messageEn
                              : undefined
                          }
                          className={`py-3 px-3.5 border-r whitespace-nowrap align-top ${
                            zeroDayConflict
                              ? 'bg-red-50 border-red-200 ring-2 ring-inset ring-red-400'
                              : 'bg-slate-50/80 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-slate-900">{dayLabel(day, true)}</p>
                            <span
                              className={`text-[11px] font-mono-tabular font-bold ${
                                zeroDayConflict ? 'text-red-700' : 'text-slate-600'
                              }`}
                            >
                              {dayLoadCount}P
                            </span>
                          </div>
                          {zeroDayConflict && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                {isOr ? '୦ କ୍ଲାସ୍ · ଦୈନିକ ନିୟମ' : '0 Classes · Min Load'}
                              </span>
                            </p>
                          )}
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
                          const cellConflicts =
                            conflictMaps.teacherCellMap.get(
                              `${selectedTeacherId}::${day}::${pIdx}`
                            ) ?? [];
                          const hasErrorConflict = cellConflicts.some(
                            (c) => c.severity === 'error'
                          );
                          const hasWarnConflict = cellConflicts.length > 0 && !hasErrorConflict;
                          const conflictTooltip = cellConflicts
                            .map((c) => (isOr ? c.messageOr : c.messageEn))
                            .join(' | ');

                          return (
                            <td
                              key={col.key}
                              title={conflictTooltip || undefined}
                              className={`py-2.5 px-2.5 border-r border-slate-100 last:border-r-0 align-top ${
                                hasErrorConflict
                                  ? 'bg-red-50/95 ring-2 ring-inset ring-red-400'
                                  : hasWarnConflict
                                  ? 'bg-amber-50/95 ring-2 ring-inset ring-amber-400'
                                  : isPeriodLock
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
                                  {formatCompactTimeRange(
                                    altPeriodEv.startTime,
                                    altPeriodEv.endTime
                                  )}
                                </p>
                              )}
                              {cell ? (
                                <div className="space-y-0.5">
                                  <p
                                    className={`font-bold ${
                                      hasErrorConflict
                                        ? 'text-red-950'
                                        : isPeriodLock
                                        ? 'text-indigo-950'
                                        : 'text-emerald-950'
                                    }`}
                                  >
                                    {cell.className}
                                  </p>
                                  <p className="text-xs text-slate-600">{cell.subject}</p>
                                  {cellConflicts.length > 0 && (
                                    <div className="pt-0.5 space-y-0.5">
                                      {Array.from(new Set(cellConflicts.map((c) => c.type))).map(
                                        (cType) => {
                                          const cObj = cellConflicts.find((x) => x.type === cType)!;
                                          return (
                                            <p
                                              key={cType}
                                              className={`inline-flex items-center gap-1 text-[11px] font-bold leading-tight ${
                                                cObj.severity === 'error'
                                                  ? 'text-red-700'
                                                  : 'text-amber-800'
                                              }`}
                                            >
                                              <AlertTriangle className="w-3 h-3 shrink-0" />
                                              <span>{conflictBadgeLabel(cType)}</span>
                                            </p>
                                          );
                                        }
                                      )}
                                    </div>
                                  )}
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
        );
      })()}

      {/* VIEW 2B: SINGLE-PAGE A4 MASTER TIMETABLE MATRIX (DAYS/PERIODS ON TOP × TEACHERS DOWN LEFT) */}
      {subView === 'masterGrid' && (() => {
        const query = masterSearch.trim().toLowerCase();
        const activeDays = timetable.days;
        const singleDayTarget: DayId = activeDays.includes(masterDay)
          ? masterDay
          : activeDays[0] ?? 'mon';

        const filteredTeachers = config.teachers.filter((t) => {
          if (!query) return true;
          if (t.name.toLowerCase().includes(query)) return true;
          if (t.subject.toLowerCase().includes(query)) return true;
          if (getTeacherDesignation(t).toLowerCase().includes(query)) return true;
          const homeroom = homeroomByTeacher.get(t.id);
          if (homeroom && homeroom.toLowerCase().includes(query)) return true;
          const daysToSearch = masterLayout === 'consolidated' ? activeDays : [singleDayTarget];
          return daysToSearch.some((d) =>
            (timetable.teacherGrid[t.id]?.[d] ?? []).some(
              (s) =>
                s &&
                (s.className.toLowerCase().includes(query) ||
                  s.subject.toLowerCase().includes(query) ||
                  formatSubjectCode(s.subject).toLowerCase().includes(query))
            )
          );
        });

        const visibleSoftB2B = uniqueConflicts.filter(
          (c) =>
            c.type === 'TEACHER_BACK_TO_BACK' &&
            c.day &&
            (masterLayout === 'consolidated'
              ? activeDays.includes(c.day)
              : c.day === singleDayTarget) &&
            (!query || filteredTeachers.some((t) => t.id === c.teacherId))
        );

        // Shared matrix column & day-group model (exact parity with A4 PDF & Excel exports)
        const { columns: matrixCols, dayGroups: matrixDayGroups } = buildMasterMatrixColumns(
          config,
          activeDays
        );

        // Subject Code Reference Legend entries derived from active curriculum
        const subjectCodeLegend = new Map<string, string>();
        for (const cs of config.classSubjects) {
          const code = formatSubjectCode(cs.subject);
          if (!subjectCodeLegend.has(code)) subjectCodeLegend.set(code, cs.subject);
        }
        for (const t of config.teachers) {
          const code = formatSubjectCode(t.subject);
          if (!subjectCodeLegend.has(code)) subjectCodeLegend.set(code, t.subject);
        }

        const buildDayColumns = (day: DayId) => {
          const prof = getProfileForDay(config, day);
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
          for (const ev of prof.events) {
            const timeRange = formatCompactTimeRange(ev.startTime, ev.endTime);
            if (ev.type === 'period') {
              cols.push({
                kind: 'period',
                key: `${day}-${ev.id}`,
                periodIndex: pIdx,
                label: ev.label,
                timeRange,
              });
              pIdx += 1;
            } else if (ev.type === 'prayer') {
              cols.push({
                kind: 'prayer',
                key: `${day}-${ev.id}`,
                label: ev.label,
                shortLabel: isOr ? 'ପ୍ରାର୍ଥନା' : 'Prayer',
                timeRange,
              });
            } else {
              const upper = ev.label.toUpperCase();
              const isLunch = upper.includes('LUNCH') || upper.includes('MDM');
              cols.push({
                kind: 'break',
                key: `${day}-${ev.id}`,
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
        };

        return (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            {/* Header Row with Dual PDF & Excel Export Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-emerald-800 shrink-0" />
                  <span>
                    {isOr
                      ? 'ସମନ୍ୱିତ ମାଷ୍ଟର୍ ସମୟସାରଣୀ (କମନ୍ ରୁମ୍ A4)'
                      : 'Consolidated Master Timetable (A4 Common Room)'}
                  </span>
                </h3>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ଉପରେ ସମସ୍ତ କାର୍ଯ୍ୟ ଦିବସ, ପିରିୟଡ୍ ଓ ଭର୍ଟିକାଲ୍ ସମୟ ଏବଂ ବାମ ପଟେ ଶିକ୍ଷକଙ୍କ ନାମ ଓ ପଦବୀ — କେବଳ ବିଷୟ କୋଡ୍ ଓ ଶ୍ରେଣୀ (ଖାଲି ପିରିୟଡ୍ ସମ୍ପୂର୍ଣ୍ଣ ଶୂନ୍ୟ)।'
                    : 'Single-page A4 Landscape matrix with Days, Periods & vertical Timings across the top and Teachers down the left — Subject Code over Class only, with free periods left cleanly blank.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportMasterExcel}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>{isOr ? 'ମାଷ୍ଟର୍ Excel (.xlsx)' : 'Export Excel (.xlsx)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleExportMasterPdf(
                      masterLayout === 'consolidated' ? 'consolidated' : singleDayTarget
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>
                    {masterLayout === 'consolidated'
                      ? isOr
                        ? 'ସମନ୍ୱିତ A4 PDF'
                        : 'Export A4 PDF'
                      : isOr
                      ? `${dayLabel(singleDayTarget)} PDF`
                      : `Export ${dayLabel(singleDayTarget)} PDF`}
                  </span>
                </button>
              </div>
            </div>

            {/* Layout Mode Switcher + Day Selector (Single-Day) + Search & Summary */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-y border-slate-200 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label={isOr ? 'ମାଷ୍ଟର୍ ଦୃଶ୍ୟ ପ୍ରକାର' : 'Master timetable layout'}
                  className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
                >
                  <button
                    type="button"
                    onClick={() => setMasterLayout('consolidated')}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                      masterLayout === 'consolidated'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isOr ? 'ସମନ୍ୱିତ ସପ୍ତାହ (A4)' : 'Consolidated Weekly (A4)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMasterLayout('singleDay')}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                      masterLayout === 'singleDay'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isOr ? 'ଦିନ-ଭିତ୍ତିକ ପିରିୟଡ୍' : 'Single-Day Period Grid'}
                  </button>
                </div>

                {masterLayout === 'singleDay' && (
                  <div className="flex flex-wrap items-center gap-1">
                    {activeDays.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setMasterDay(d)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                          singleDayTarget === d
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {dayLabel(d)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:flex-none sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={masterSearch}
                    onChange={(e) => setMasterSearch(e.target.value)}
                    placeholder={
                      isOr
                        ? 'ଶିକ୍ଷକ, ବିଷୟ କିମ୍ବା ଶ୍ରେଣୀ ଖୋଜନ୍ତୁ...'
                        : 'Filter teacher, subject, or class...'
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 min-h-[40px]"
                  />
                  {masterSearch && (
                    <button
                      type="button"
                      onClick={() => setMasterSearch('')}
                      aria-label={isOr ? 'ଖୋଜା ସଫା କରନ୍ତୁ' : 'Clear search'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono-tabular font-semibold text-slate-600">
                  <span>
                    {filteredTeachers.length}/{config.teachers.length}{' '}
                    {isOr ? 'ଶିକ୍ଷକ' : 'staff'}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {activeDays.length} {isOr ? 'ଦିନ' : 'days'}
                  </span>
                  {activeSchedulingRules.avoidTeacherBackToBack && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          visibleSoftB2B.length === 0 ? 'text-emerald-800' : 'text-amber-800'
                        }
                      >
                        {visibleSoftB2B.length === 0
                          ? isOr
                            ? '୦ ଲଗାତାର'
                            : '0 back-to-back'
                          : `${visibleSoftB2B.length} ${
                              isOr ? 'ଲଗାତାର (କୋମଳ)' : 'back-to-back (soft)'
                            }`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {filteredTeachers.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  {isOr
                    ? `"${masterSearch}" ସହିତ କୌଣସି ଶିକ୍ଷକ କିମ୍ବା ଶ୍ରେଣୀ ମିଳିଲା ନାହିଁ।`
                    : `No teachers, subjects, or classes match "${masterSearch}".`}
                </p>
                <button
                  type="button"
                  onClick={() => setMasterSearch('')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  {isOr ? 'ଫିଲ୍ଟର୍ ସଫା କରନ୍ତୁ' : 'Clear Search Filter'}
                </button>
              </div>
            ) : masterLayout === 'consolidated' ? (
              <div className="space-y-3">
                {/* Compact A4 Sheet Title Bar */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {config.schoolName}
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-semibold text-slate-600">
                      {isOr
                        ? 'ଏକକ A4 ଲ୍ୟାଣ୍ଡସ୍କେପ୍ ମାଷ୍ଟର୍ ମ୍ୟାଟ୍ରିକ୍ସ'
                        : 'Single-Page A4 Landscape Master Matrix'}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-slate-600">
                    {matrixDayGroups.length} {isOr ? 'ଦିନ' : 'days'} · {matrixCols.length}{' '}
                    {isOr ? 'ପିରିୟଡ୍ ସ୍ଲଟ୍' : 'period cols'} · {filteredTeachers.length}{' '}
                    {isOr ? 'ଶିକ୍ଷକ' : 'teachers'}
                  </span>
                </div>

                {/* SINGLE-PAGE HORIZONTAL MATRIX: DAYS / PERIODS / VERTICAL TIMINGS ON TOP × TEACHERS ON LEFT */}
                <div className="overflow-x-auto rounded-xl border-2 border-slate-900 bg-white">
                  <table className="w-full border-collapse table-fixed min-w-[1120px]">
                    <colgroup>
                      <col className="w-[172px]" />
                      {matrixCols.map((col) => (
                        <col key={`col-${col.key}`} className="w-[34px]" />
                      ))}
                    </colgroup>

                    <thead>
                      {/* ROW 1: DAYS */}
                      <tr className="bg-slate-900 text-white text-[11px] font-bold tracking-wide">
                        <th className="sticky left-0 z-30 bg-slate-900 py-2 px-3 text-left border-b border-slate-700 border-r-2 border-r-slate-950">
                          {isOr ? 'ଦିନ (Days)' : 'Days'}
                        </th>
                        {matrixDayGroups.map((grp) => (
                          <th
                            key={`day-${grp.day}`}
                            colSpan={grp.colSpan}
                            className="py-2 px-1 text-center border-b border-slate-700 border-r-2 border-r-slate-950 last:border-r-0"
                          >
                            {grp.label}
                          </th>
                        ))}
                      </tr>

                      {/* ROW 2: PERIODS */}
                      <tr className="bg-slate-200 text-slate-900 text-[11px] font-bold font-mono-tabular">
                        <th className="sticky left-0 z-30 bg-slate-200 py-1.5 px-3 text-left font-sans border-b border-slate-300 border-r-2 border-r-slate-900">
                          {isOr ? 'ପିରିୟଡ୍ (Periods)' : 'Periods'}
                        </th>
                        {matrixCols.map((col, cIdx) => {
                          const isLastCol = cIdx === matrixCols.length - 1;
                          const rightBorder = col.isDayEnd
                            ? isLastCol
                              ? ''
                              : 'border-r-2 border-r-slate-900'
                            : col.hasBreakAfter
                            ? 'border-r-[3px] border-r-amber-700'
                            : 'border-r border-r-slate-300';
                          return (
                            <th
                              key={`pnum-${col.key}`}
                              title={
                                col.hasBreakAfter && col.breakLabelAfter
                                  ? `${col.breakLabelAfter} follows Period ${col.periodNumber}`
                                  : undefined
                              }
                              className={`py-1.5 px-0.5 text-center border-b border-slate-300 ${rightBorder}`}
                            >
                              {col.periodNumber}
                            </th>
                          );
                        })}
                      </tr>

                      {/* ROW 3: CORNER LABEL ("Time →" / "Name of the teachers ↓") + VERTICAL PERIOD TIMINGS */}
                      <tr className="bg-slate-50 text-slate-700">
                        <th className="sticky left-0 z-30 bg-slate-50 p-0 h-[84px] border-b-2 border-b-slate-900 border-r-2 border-r-slate-900 align-top">
                          <div className="relative w-full h-[84px] select-none overflow-hidden">
                            <svg
                              className="absolute inset-0 w-full h-full pointer-events-none"
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                            >
                              <line
                                x1="0"
                                y1="0"
                                x2="100"
                                y2="100"
                                stroke="#94a3b8"
                                strokeWidth="1"
                              />
                            </svg>
                            <span className="absolute top-2 right-2.5 text-[11px] font-bold text-slate-900 leading-none">
                              {isOr ? 'ସମୟ →' : 'Time →'}
                            </span>
                            <span className="absolute bottom-2 left-2.5 text-[10px] font-bold text-slate-900 leading-tight text-left max-w-[115px]">
                              {isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ ↓' : 'Name of the teachers ↓'}
                            </span>
                          </div>
                        </th>
                        {matrixCols.map((col, cIdx) => {
                          const isLastCol = cIdx === matrixCols.length - 1;
                          const rightBorder = col.isDayEnd
                            ? isLastCol
                              ? ''
                              : 'border-r-2 border-r-slate-900'
                            : col.hasBreakAfter
                            ? 'border-r-[3px] border-r-amber-700'
                            : 'border-r border-r-slate-300';
                          return (
                            <th
                              key={`time-${col.key}`}
                              title={
                                col.hasBreakAfter && col.breakLabelAfter
                                  ? `${col.timeRange} · ${col.breakLabelAfter} after P${col.periodNumber}`
                                  : col.timeRange
                              }
                              className={`p-0.5 h-[84px] border-b-2 border-b-slate-900 align-middle text-center ${rightBorder}`}
                            >
                              <span className="inline-block text-[9.5px] font-mono-tabular font-semibold text-slate-700 whitespace-nowrap [writing-mode:vertical-rl] rotate-180 leading-none tracking-tight">
                                {col.timeRange}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredTeachers.map((teacher, tIdx) => {
                        const isAltRow = tIdx % 2 === 1;
                        const desig = getTeacherDesignation(teacher);
                        const hasAnyZeroDay = activeDays.some((d) =>
                          conflictMaps.teacherZeroDayMap.has(`${teacher.id}::${d}`)
                        );

                        return (
                          <tr
                            key={teacher.id}
                            className={`border-b border-slate-200 last:border-b-0 ${
                              isAltRow ? 'bg-slate-50/60' : 'bg-white'
                            }`}
                          >
                            {/* Left Sticky Teacher Name + Designation Column */}
                            <td
                              className={`sticky left-0 z-20 py-2 px-2.5 border-r-2 border-r-slate-900 align-middle ${
                                hasAnyZeroDay
                                  ? 'bg-red-50'
                                  : isAltRow
                                  ? 'bg-slate-50'
                                  : 'bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTeacherId(teacher.id);
                                  setSubView('teacherGrid');
                                }}
                                className="block w-full text-left text-xs font-bold text-slate-900 hover:text-emerald-800 hover:underline cursor-pointer leading-tight truncate"
                                title={teacher.name}
                              >
                                {teacher.name}
                              </button>
                              <p
                                className="text-[10px] text-slate-600 mt-0.5 leading-tight truncate"
                                title={desig}
                              >
                                {desig}
                              </p>
                            </td>

                            {/* Horizontal Period Cells: Subject Code over Class (Free Periods Blank) */}
                            {matrixCols.map((col, cIdx) => {
                              const isLastCol = cIdx === matrixCols.length - 1;
                              const rightBorder = col.isDayEnd
                                ? isLastCol
                                  ? ''
                                  : 'border-r-2 border-r-slate-900'
                                : col.hasBreakAfter
                                ? 'border-r-[3px] border-r-amber-700'
                                : 'border-r border-r-slate-200';

                              const slot =
                                timetable.teacherGrid[teacher.id]?.[col.day]?.[col.periodIndex] ??
                                null;

                              if (!slot) {
                                return (
                                  <td
                                    key={`${teacher.id}-${col.key}`}
                                    className={`p-0.5 h-[42px] align-middle text-center ${rightBorder}`}
                                  />
                                );
                              }

                              const cellConflicts =
                                conflictMaps.teacherCellMap.get(
                                  `${teacher.id}::${col.day}::${col.periodIndex}`
                                ) ?? [];
                              const hasErrorConflict = cellConflicts.some(
                                (c) => c.severity === 'error'
                              );
                              const hasWarnConflict =
                                cellConflicts.length > 0 && !hasErrorConflict;
                              const isPeriodLock = slot.lockedBy === 'period_lock';
                              const isClassTeacherP1 = slot.lockedBy === 'class_teacher_p1';

                              const subjectCode = formatSubjectCode(slot.subject);
                              const compactClass = formatCompactClass(slot.className);
                              const cellTooltip = [
                                `${slot.subject} (${subjectCode}) · ${slot.className}`,
                                `${dayLabel(col.day, true)} P${col.periodNumber} (${col.timeRange})`,
                                ...cellConflicts.map((c) => (isOr ? c.messageOr : c.messageEn)),
                              ].join(' — ');

                              return (
                                <td
                                  key={`${teacher.id}-${col.key}`}
                                  title={cellTooltip}
                                  className={`p-0.5 h-[42px] align-middle text-center ${rightBorder} ${
                                    hasErrorConflict
                                      ? 'bg-red-50 ring-1 ring-inset ring-red-400'
                                      : hasWarnConflict
                                      ? 'bg-amber-50/90'
                                      : isPeriodLock
                                      ? 'bg-indigo-50/80'
                                      : isClassTeacherP1
                                      ? 'bg-emerald-50/70'
                                      : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedClass(slot.className);
                                      setSubView('classGrid');
                                    }}
                                    className="w-full h-full flex flex-col items-center justify-center leading-none gap-0.5 cursor-pointer hover:opacity-80"
                                  >
                                    <span
                                      className={`text-[10px] font-bold tracking-tight ${
                                        hasErrorConflict
                                          ? 'text-red-800'
                                          : hasWarnConflict
                                          ? 'text-amber-900'
                                          : isPeriodLock
                                          ? 'text-indigo-900'
                                          : isClassTeacherP1
                                          ? 'text-emerald-900'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {subjectCode}
                                    </span>
                                    <span className="text-[9.5px] font-semibold text-slate-600">
                                      {compactClass}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Compact Subject Code Reference Strip */}
                {subjectCodeLegend.size > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
                    <span className="font-bold text-slate-800">
                      {isOr ? 'ବିଷୟ କୋଡ୍:' : 'Subject Codes:'}
                    </span>
                    {Array.from(subjectCodeLegend.entries()).map(([code, full]) => (
                      <span key={code}>
                        <strong className="text-slate-900 font-mono-tabular">{code}</strong> ={' '}
                        {full}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              (() => {
                const day = singleDayTarget;
                const dayCols = buildDayColumns(day);
                const dayProfile = getProfileForDay(config, day);
                const activeCount = getActivePeriodCountForDay(config, day);
                const daySpan =
                  dayProfile.events.length > 0
                    ? formatCompactTimeRange(
                        dayProfile.events[0].startTime,
                        dayProfile.events[dayProfile.events.length - 1].endTime
                      )
                    : '';
                const periodBusyCounts = new Map<number, number>();
                let dayTotalActive = 0;
                for (const teacher of filteredTeachers) {
                  const tRow = timetable.teacherGrid[teacher.id]?.[day] ?? [];
                  for (let p = 0; p < activeCount; p++) {
                    if (tRow[p]) {
                      periodBusyCounts.set(p, (periodBusyCounts.get(p) ?? 0) + 1);
                      dayTotalActive += 1;
                    }
                  }
                }

                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h4 className="font-bold text-slate-900">{dayLabel(day, true)}</h4>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          {dayProfile.name}
                        </span>
                        {daySpan && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs font-mono-tabular text-slate-600">
                              {daySpan} ({activeCount}P)
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse min-w-[960px]">
                        <thead>
                          <tr className="bg-slate-900 text-white text-xs sm:text-sm font-semibold">
                            <th className="sticky left-0 z-20 bg-slate-900 py-3.5 px-4 min-w-[215px] border-r border-slate-700">
                              {isOr ? 'ଶିକ୍ଷକ ଓ ବିଷୟ' : 'Teacher & Subject'}
                            </th>
                            {dayCols.map((col) => {
                              if (col.kind === 'prayer') {
                                return (
                                  <th
                                    key={col.key}
                                    className="py-3 px-2 text-center bg-sky-900/90 text-sky-100 w-20"
                                  >
                                    <div className="text-[11px] font-bold uppercase tracking-wide">
                                      {col.shortLabel}
                                    </div>
                                    <div className="text-[10px] font-mono-tabular font-normal text-sky-200 mt-0.5">
                                      {col.timeRange}
                                    </div>
                                  </th>
                                );
                              }
                              if (col.kind === 'break') {
                                return (
                                  <th
                                    key={col.key}
                                    className="py-3 px-2 text-center bg-amber-900/80 text-amber-100 w-20"
                                  >
                                    <div className="text-[11px] font-bold uppercase tracking-wide">
                                      {col.shortLabel}
                                    </div>
                                    <div className="text-[10px] font-mono-tabular font-normal text-amber-200 mt-0.5">
                                      {col.timeRange}
                                    </div>
                                  </th>
                                );
                              }
                              return (
                                <th
                                  key={col.key}
                                  className="py-3 px-2.5 text-center font-mono-tabular min-w-[104px]"
                                >
                                  <div>
                                    {isOr
                                      ? `ପିରିୟଡ୍ ${col.periodIndex + 1}`
                                      : `P${col.periodIndex + 1}`}
                                  </div>
                                  <div className="text-[11px] font-mono-tabular font-normal text-slate-300 mt-0.5">
                                    {col.timeRange}
                                  </div>
                                </th>
                              );
                            })}
                            <th className="py-3 px-3 text-center font-mono-tabular w-20 border-l border-slate-700">
                              {isOr ? 'ଭାର' : 'Load'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {filteredTeachers.map((teacher) => {
                            const row = timetable.teacherGrid[teacher.id]?.[day] ?? [];
                            const dayLoadCount = row.slice(0, activeCount).filter(Boolean).length;
                            const weekTotal = activeDays.reduce(
                              (sum, wd) =>
                                sum +
                                (timetable.teacherGrid[teacher.id]?.[wd]?.filter(Boolean).length ??
                                  0),
                              0
                            );
                            const homeroom = homeroomByTeacher.get(teacher.id);
                            const zeroDayConflict = conflictMaps.teacherZeroDayMap.get(
                              `${teacher.id}::${day}`
                            );

                            return (
                              <tr
                                key={`${day}-${teacher.id}`}
                                className={zeroDayConflict ? 'bg-red-50/40' : 'bg-white'}
                              >
                                <td
                                  title={
                                    zeroDayConflict
                                      ? isOr
                                        ? zeroDayConflict.messageOr
                                        : zeroDayConflict.messageEn
                                      : undefined
                                  }
                                  className={`sticky left-0 z-10 py-2.5 px-3.5 border-r align-top ${
                                    zeroDayConflict
                                      ? 'bg-red-50 border-red-200 ring-2 ring-inset ring-red-400'
                                      : 'bg-slate-50 border-slate-200'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedTeacherId(teacher.id);
                                      setSubView('teacherGrid');
                                    }}
                                    className="text-left font-bold text-slate-900 hover:text-emerald-800 hover:underline cursor-pointer leading-snug"
                                  >
                                    {teacher.name}
                                  </button>
                                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                                    <span>{teacher.subject}</span>
                                    {homeroom && (
                                      <>
                                        <span className="mx-1 text-slate-300">·</span>
                                        <span className="font-semibold text-emerald-800">
                                          CT: {homeroom}
                                        </span>
                                      </>
                                    )}
                                  </p>
                                  <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                                    {dayLoadCount}P {isOr ? 'ଆଜି' : 'today'} · {weekTotal}/
                                    {teacher.maxWeeklyPeriods} {isOr ? 'ସପ୍ତାହ' : 'wk'}
                                  </p>
                                  {zeroDayConflict && (
                                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>
                                        {isOr ? '୦ କ୍ଲାସ୍ · ଦୈନିକ ନିୟମ' : '0 Classes · Min Load'}
                                      </span>
                                    </p>
                                  )}
                                </td>

                                {dayCols.map((col) => {
                                  if (col.kind === 'prayer') {
                                    return (
                                      <td
                                        key={col.key}
                                        className="py-2.5 px-1.5 border-r border-slate-200/80 bg-sky-50/70 text-center align-middle"
                                      >
                                        <span className="text-[11px] font-bold text-sky-900">
                                          {col.shortLabel}
                                        </span>
                                      </td>
                                    );
                                  }

                                  if (col.kind === 'break') {
                                    return (
                                      <td
                                        key={col.key}
                                        className="py-2.5 px-1.5 border-r border-slate-200/80 bg-amber-50/70 text-center align-middle"
                                      >
                                        <span className="text-[11px] font-bold text-amber-900">
                                          {col.shortLabel}
                                        </span>
                                      </td>
                                    );
                                  }

                                  const pIdx = col.periodIndex;
                                  const cell = row[pIdx] ?? null;
                                  const available = isTeacherAvailableAt(teacher, day, pIdx);
                                  const isPeriodLock = cell?.lockedBy === 'period_lock';
                                  const isClassTeacherP1 = cell?.lockedBy === 'class_teacher_p1';
                                  const cellConflicts =
                                    conflictMaps.teacherCellMap.get(
                                      `${teacher.id}::${day}::${pIdx}`
                                    ) ?? [];
                                  const hasErrorConflict = cellConflicts.some(
                                    (c) => c.severity === 'error'
                                  );
                                  const hasWarnConflict =
                                    cellConflicts.length > 0 && !hasErrorConflict;
                                  const conflictTooltip = cellConflicts
                                    .map((c) => (isOr ? c.messageOr : c.messageEn))
                                    .join(' | ');

                                  return (
                                    <td
                                      key={col.key}
                                      title={conflictTooltip || undefined}
                                      className={`py-2.5 px-2.5 border-r border-slate-100 align-top ${
                                        hasErrorConflict
                                          ? 'bg-red-50/95 ring-2 ring-inset ring-red-400'
                                          : hasWarnConflict
                                          ? 'bg-amber-50/95 ring-2 ring-inset ring-amber-400'
                                          : isPeriodLock
                                          ? 'bg-indigo-50/80'
                                          : isClassTeacherP1
                                          ? 'bg-emerald-50/70'
                                          : cell
                                          ? 'bg-white'
                                          : !available
                                          ? 'bg-slate-100/60'
                                          : 'bg-white'
                                      }`}
                                    >
                                      {cell ? (
                                        <div className="space-y-0.5">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedClass(cell.className);
                                              setSubView('classGrid');
                                            }}
                                            className={`text-left font-bold leading-snug hover:underline cursor-pointer ${
                                              hasErrorConflict
                                                ? 'text-red-950'
                                                : isPeriodLock
                                                ? 'text-indigo-950'
                                                : isClassTeacherP1
                                                ? 'text-emerald-950'
                                                : 'text-slate-900'
                                            }`}
                                          >
                                            {cell.className}
                                          </button>
                                          <p className="text-xs text-slate-600 leading-snug">
                                            {cell.subject}
                                          </p>
                                          {cellConflicts.length > 0 && (
                                            <div className="pt-0.5 space-y-0.5">
                                              {Array.from(
                                                new Set(cellConflicts.map((c) => c.type))
                                              ).map((cType) => {
                                                const cObj = cellConflicts.find(
                                                  (x) => x.type === cType
                                                )!;
                                                return (
                                                  <p
                                                    key={cType}
                                                    className={`inline-flex items-center gap-1 text-[10px] font-bold leading-tight ${
                                                      cObj.severity === 'error'
                                                        ? 'text-red-700'
                                                        : 'text-amber-800'
                                                    }`}
                                                  >
                                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                                    <span>{conflictBadgeLabel(cType)}</span>
                                                  </p>
                                                );
                                              })}
                                            </div>
                                          )}
                                          {isPeriodLock && (
                                            <p className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-900 pt-0.5">
                                              <Lock className="w-2.5 h-2.5 shrink-0" />
                                              <span>{isOr ? 'ଲକ୍' : 'Locked'}</span>
                                            </p>
                                          )}
                                        </div>
                                      ) : null}
                                    </td>
                                  );
                                })}

                                <td className="py-2.5 px-3 text-center font-mono-tabular font-bold text-slate-800 border-l border-slate-200 bg-slate-50/70 align-middle">
                                  {dayLoadCount > 0 ? `${dayLoadCount}P` : ''}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-300 text-xs font-bold text-slate-800">
                            <td className="sticky left-0 z-10 bg-slate-100 py-2.5 px-3.5 border-r border-slate-300">
                              {isOr ? 'ମୋଟ୍ ସକ୍ରିୟ କ୍ଲାସ୍' : 'Active Classes'}
                            </td>
                            {dayCols.map((col) => {
                              if (col.kind === 'prayer' || col.kind === 'break') {
                                return (
                                  <td
                                    key={`sum-${col.key}`}
                                    className="py-2.5 px-1.5 text-center text-slate-400 border-r border-slate-200"
                                  />
                                );
                              }
                              const busy = periodBusyCounts.get(col.periodIndex) ?? 0;
                              return (
                                <td
                                  key={`sum-${col.key}`}
                                  className="py-2.5 px-2 text-center font-mono-tabular text-slate-900 border-r border-slate-200"
                                >
                                  {busy}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-center font-mono-tabular border-l border-slate-300 text-slate-900">
                              {dayTotalActive}P
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })()
            )}

            {/* Compact Common Room Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 pt-1">
              <span className="font-semibold text-slate-800">
                {isOr
                  ? 'କେବଳ ସକ୍ରିୟ କ୍ଲାସ୍ (ଖାଲି ପିରିୟଡ୍ ଶୂନ୍ୟ)'
                  : 'Active assignments only (free periods blank)'}
              </span>
              <span>
                <strong className="text-slate-900">|</strong> ={' '}
                {isOr ? 'ଦିନ ବିଭାଜକ' : 'Day Separator'}
              </span>
              <span>
                <strong className="text-amber-700 font-black">┃</strong> ={' '}
                {isOr ? 'ବିରତି / ମଧ୍ୟାହ୍ନ ବିରତି' : 'Recess / Lunch Break Divider'}
              </span>
              <span>
                <strong className="text-emerald-800">{isOr ? 'ସବୁଜ' : 'Green tint'}</strong> ={' '}
                {isOr ? 'P1 ଶ୍ରେଣୀ ଶିକ୍ଷକ' : 'Class Teacher P1'}
              </span>
              <span>
                <strong className="text-indigo-800">{isOr ? 'ନୀଳ' : 'Indigo tint'}</strong> ={' '}
                {isOr ? 'ମାନୁଆଲ୍ ଲକ୍' : 'Manual Lock'}
              </span>
              <span>
                <strong className="text-amber-800">{isOr ? 'ହଳଦିଆ' : 'Amber tint'}</strong> ={' '}
                {isOr ? 'ଲଗାତାର ଶିକ୍ଷାଦାନ (କୋମଳ)' : 'Back-to-Back (Soft Notice)'}
              </span>
            </div>
          </section>
        );
      })()}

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
          {/* Left Column: Scheduling Rules + Period Locking Engine + Class Teacher P1 Rule + Pinned Subject Rules */}
          <div className="lg:col-span-7 space-y-6">
            {/* Scheduling Rules & Constraints Configuration */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-emerald-800 shrink-0" />
                  <span>
                    {isOr
                      ? 'ସମୟସାରଣୀ ନିୟମ ଓ ପ୍ରତିବନ୍ଧକ (Scheduling Rules)'
                      : 'Scheduling Rules & Automated Constraints'}
                  </span>
                </h3>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ସମୟସାରଣୀ ତିଆରି ସମୟରେ ଏହି ନିୟମଗୁଡ଼ିକ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଲାଗୁ ହୁଏ। ଯଦି ଶିକ୍ଷକ ଉପଲବ୍ଧତା କିମ୍ବା ଲକ୍ ସ୍ଲଟ୍ ଯୋଗୁଁ କୌଣସି ନିୟମ ପୂରଣ ନହୁଏ, ତେବେ ଗ୍ରିଡରେ ଦ୍ୱନ୍ଦ୍ୱ ସ୍ପଷ୍ଟ ଭାବେ ହାଇଲାଇଟ୍ ହେବ।'
                    : 'Configure the automated scheduling constraints enforced during timetable generation. Any constraint that cannot be strictly met due to teacher availability or locked slots is highlighted clearly on the generated grid.'}
                </p>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                {/* Rule A: Minimum Daily Teacher Workload */}
                <label className="flex items-start justify-between gap-4 p-4 bg-white cursor-pointer hover:bg-slate-50/70">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {isOr
                        ? 'ସର୍ବନିମ୍ନ ଦୈନିକ ଶିକ୍ଷକ କାର୍ଯ୍ୟଭାର (≥ ୧ ପିରିୟଡ୍/ଦିନ)'
                        : 'Minimum Daily Teacher Workload (≥ 1 Period / Day)'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {isOr
                        ? 'ପ୍ରତ୍ୟେକ ସକ୍ରିୟ ଶିକ୍ଷକଙ୍କୁ ପ୍ରତ୍ୟେକ କାର୍ଯ୍ୟ ଦିବସରେ ଅତିକମରେ ଗୋଟିଏ ପିରିୟଡ୍ ଦିଆଯିବ (କୌଣସି ଶିକ୍ଷକଙ୍କର ଶୂନ୍ୟ କ୍ଲାସ୍ ଦିନ ରହିବ ନାହିଁ)।'
                        : 'Ensure no active teacher has zero classes on any working day — every active teacher gets at least one period per day.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={activeSchedulingRules.enforceMinDailyTeacherLoad}
                    onChange={(e) =>
                      handleUpdateSchedulingRules({
                        enforceMinDailyTeacherLoad: e.target.checked,
                      })
                    }
                    className="w-5 h-5 mt-0.5 rounded accent-emerald-800 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Rule B: No Duplicate Subjects per Day */}
                <label className="flex items-start justify-between gap-4 p-4 bg-white cursor-pointer hover:bg-slate-50/70">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {isOr
                        ? 'ଦିନରେ ବିଷୟର ପୁନରାବୃତ୍ତି ନିଷେଧ (No Duplicate Subjects/Day)'
                        : 'No Duplicate Subjects per Day'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {isOr
                        ? 'ଗୋଟିଏ ଶ୍ରେଣୀରେ ଗୋଟିଏ ଦିନରେ ସମାନ ବିଷୟ ଏକାଧିକ ଥର ବସିବ ନାହିଁ (ମାନୁଆଲ୍ ପିରିୟଡ୍ ଲକ୍ ଦ୍ୱାରା ନିର୍ଦ୍ଧାରିତ ହୋଇଥିଲେ ଛାଡ଼)।'
                        : 'Prevent assigning the same subject more than once in a single day for the same class (unless explicitly overridden via manual locking).'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={activeSchedulingRules.enforceNoDuplicateSubjectPerDay}
                    onChange={(e) =>
                      handleUpdateSchedulingRules({
                        enforceNoDuplicateSubjectPerDay: e.target.checked,
                      })
                    }
                    className="w-5 h-5 mt-0.5 rounded accent-emerald-800 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Rule C: No Back-to-Back Repetition */}
                <label className="flex items-start justify-between gap-4 p-4 bg-white cursor-pointer hover:bg-slate-50/70">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {isOr
                        ? 'ଲଗାତାର ସମାନ ପିରିୟଡ୍ ନିଷେଧ (No Back-to-Back Repetition)'
                        : 'No Back-to-Back Repetition (Prevent Double Periods)'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {isOr
                        ? 'ଗୋଟିଏ ଶ୍ରେଣୀରେ ସମାନ ଶିକ୍ଷକ ଓ ସମାନ ବିଷୟର ଲଗାତାର ଦୁଇଟି ପିରିୟଡ୍ (Double Period) ରୋକାଯିବ।'
                        : 'Avoid assigning consecutive (back-to-back) periods to the same teacher for the same class and subject.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={activeSchedulingRules.enforceNoBackToBackSameSubject}
                    onChange={(e) =>
                      handleUpdateSchedulingRules({
                        enforceNoBackToBackSameSubject: e.target.checked,
                      })
                    }
                    className="w-5 h-5 mt-0.5 rounded accent-emerald-800 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Rule C2 (Soft Constraint): Minimize Back-to-Back Periods for Any Teacher */}
                <label className="flex items-start justify-between gap-4 p-4 bg-white cursor-pointer hover:bg-slate-50/70">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {isOr
                        ? 'ଶିକ୍ଷକଙ୍କ ପାଇଁ ଲଗାତାର ପିରିୟଡ୍ କମ୍ କରନ୍ତୁ (କୋମଳ ନିୟମ)'
                        : 'Avoid Back-to-Back Periods for Teachers (Soft Constraint)'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {isOr
                        ? 'ଯେତେବେଳେ ସମ୍ଭବ କୌଣସି ଶିକ୍ଷକଙ୍କୁ ଗୋଟିଏ କିମ୍ବା ଭିନ୍ନ ଶ୍ରେଣୀରେ ଲଗାତାର ଦୁଇଟି ପିରିୟଡ୍ ନ ଦେବାକୁ ଚେଷ୍ଟା କରେ। ବିରତି ଓ ମଧ୍ୟାହ୍ନ ଭୋଜନ ବିଶ୍ରାମ ଭାବେ ଗଣାଯାଏ ଏବଂ ଏହା କୌଣସି କଠୋର ଲକ୍ କୁ ବାଧା ଦେବ ନାହିଁ।'
                        : 'Minimize or avoid scheduling consecutive (back-to-back) periods for any teacher across the same or different classes whenever possible. Recess and Lunch breaks count as rest intervals; hard locks and weekly quotas always take precedence.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={activeSchedulingRules.avoidTeacherBackToBack}
                    onChange={(e) =>
                      handleUpdateSchedulingRules({
                        avoidTeacherBackToBack: e.target.checked,
                      })
                    }
                    className="w-5 h-5 mt-0.5 rounded accent-emerald-800 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Rule D: First-Half Priority for Core Subjects (MTH, SSC, SLE) */}
                <div className="p-4 bg-white space-y-3">
                  <label className="flex items-start justify-between gap-4 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Sun className="w-4 h-4 text-sky-700 shrink-0" />
                        <span>
                          {isOr
                            ? 'ମୁଖ୍ୟ ବିଷୟ ପାଇଁ ପ୍ରଥମାର୍ଦ୍ଧ ଅଗ୍ରାଧିକାର (MTH, SSC, SLE)'
                            : 'First-Half Priority for Core Subjects (MTH, SSC, SLE)'}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {isOr
                          ? 'ଗଣିତ (MTH), ସାମାଜିକ ବିଜ୍ଞାନ (SSC) ଏବଂ ଇଂରାଜୀ (SLE) ଭଳି କଠିନ ବିଷୟଗୁଡ଼ିକୁ ମଧ୍ୟାହ୍ନ ଭୋଜନ / ବିରତି ପୂର୍ବରୁ (ପ୍ରଥମାର୍ଦ୍ଧ) ଅଗ୍ରାଧିକାର ଦିଆଯିବ।'
                          : 'Prioritize scheduling core/difficult subjects—specifically MTH (Mathematics), SSC (Social Science), and SLE (Second Language English)—before the Lunch / Recess break.'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={activeSchedulingRules.enforceCoreFirstHalf}
                      onChange={(e) =>
                        handleUpdateSchedulingRules({
                          enforceCoreFirstHalf: e.target.checked,
                        })
                      }
                      className="w-5 h-5 mt-0.5 rounded accent-emerald-800 shrink-0 cursor-pointer"
                    />
                  </label>

                  {activeSchedulingRules.enforceCoreFirstHalf && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700">
                          {(() => {
                            const sampleDay = config.days[0] ?? 'mon';
                            const fhCount = getFirstHalfPeriodCount(config, sampleDay);
                            const brk = getFirstHalfBreakLabel(config, sampleDay);
                            return isOr
                              ? `ପ୍ରଥମାର୍ଦ୍ଧ ସୀମା: P1–P${fhCount} (${brk} ପୂର୍ବରୁ)`
                              : `Detected First Half: P1–P${fhCount} (before ${brk})`;
                          })()}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateSchedulingRules({
                              coreSubjectKeywords: [...DEFAULT_CORE_SUBJECT_KEYWORDS],
                            })
                          }
                          className="font-semibold text-sky-800 hover:underline cursor-pointer"
                        >
                          {isOr ? 'ଡିଫଲ୍ଟ (MTH/SSC/SLE) ଫେରାନ୍ତୁ' : 'Reset Default Core List'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {activeSchedulingRules.coreSubjectKeywords.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => handleRemoveCoreKeyword(kw)}
                            title={isOr ? 'ଅପସାରଣ କରିବାକୁ କ୍ଲିକ୍ କରନ୍ତୁ' : 'Click to remove'}
                            className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-sky-950 hover:border-red-300 hover:bg-red-50 hover:text-red-800 transition-colors cursor-pointer"
                          >
                            <span>{kw}</span>
                            <span aria-hidden="true" className="text-slate-400 font-bold">
                              ×
                            </span>
                          </button>
                        ))}
                      </div>

                      <form onSubmit={handleAddCoreKeyword} className="flex gap-2">
                        <input
                          type="text"
                          value={newCoreKeyword}
                          onChange={(e) => setNewCoreKeyword(e.target.value)}
                          list="core-subject-suggestions"
                          placeholder={
                            isOr
                              ? 'ନୂଆ ମୁଖ୍ୟ ବିଷୟ କୋଡ୍ / ନାମ (ଯଥା: SCI, Physics)'
                              : 'Add core subject code or name (e.g., Science, PHY)'
                          }
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs min-h-[38px]"
                        />
                        <datalist id="core-subject-suggestions">
                          <option value="MTH" />
                          <option value="SSC" />
                          <option value="SLE" />
                          {uniqueSubjects.map((s) => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                        <button
                          type="submit"
                          disabled={!newCoreKeyword.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer min-h-[38px] whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Rule 0: PERIOD LOCKING ENGINE (Exact Day + Time Slot + Class Scope + Teacher) */}
            <section className="rounded-2xl border border-indigo-200 bg-white p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <CalendarClock className="w-5 h-5 text-indigo-700 shrink-0" />
                    <span>
                      {isOr
                        ? 'ପିରିୟଡ୍ ଓ ଶିକ୍ଷକ ଲକିଂ ଇଞ୍ଜିନ୍ (Manual Slot Locks)'
                        : 'Period & Teacher Locking Engine (Exact Slot Locks)'}
                    </span>
                  </h3>
                  <span className="text-xs font-mono-tabular font-bold text-indigo-800">
                    {config.periodLocks.length} {isOr ? 'ନିୟମ' : 'rule(s)'} ·{' '}
                    {expandedPeriodLocks.length} {isOr ? 'ଲକ୍ ସ୍ଲଟ୍' : 'locked slots'}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ଯେକୌଣସି ଶ୍ରେଣୀ, ଦିନ ଓ ପିରିୟଡ୍ ପାଇଁ ନିର୍ଦ୍ଦିଷ୍ଟ ବିଷୟ ଓ ଶିକ୍ଷକଙ୍କୁ ଆଗୁଆ ଲକ୍ କରନ୍ତୁ (କିମ୍ବା ଶ୍ରେଣୀ ସମୟସାରଣୀ ଗ୍ରିଡରେ ଯେକୌଣସି ସେଲ୍ ଉପରେ ଲକ୍ ବଟନ୍ କ୍ଲିକ୍ କରନ୍ତୁ)। ବାକି ସ୍ଲଟ୍ ସ୍ୱୟଂଚାଳିତ ପୂରଣ ହେବ।'
                    : 'Manually lock specific subjects, teachers, or periods for any class and day before auto-generating the remaining slots. You can also hover any cell on the Class Timetable grid to lock or unlock it directly.'}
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

            <div className="space-y-2.5 text-sm">
              {[
                {
                  status:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'PERIOD_LOCK_OVERLAP' &&
                        e.code !== 'PERIOD_LOCK_TEACHER_UNAVAILABLE' &&
                        e.code !== 'PERIOD_LOCK_TEACHER_CLASH'
                    ) && timetable.audit.periodLockViolations === 0
                      ? 'ok'
                      : 'error',
                  label: isOr
                    ? 'ପିରିୟଡ୍ ଓ ଶିକ୍ଷକ ଲକିଂ (Manual Locks)'
                    : 'Period & Teacher Locking',
                  detail:
                    timetable.audit.periodLockViolations === 0
                      ? `${config.periodLocks.length} ${isOr ? 'ନିୟମ' : 'rules'} · ${timetable.audit.lockedSlotsCount} ${isOr ? 'ସ୍ଲଟ୍' : 'slots'}`
                      : `${timetable.audit.periodLockViolations} violation(s)`,
                },
                {
                  status: !activeSchedulingRules.enforceMinDailyTeacherLoad
                    ? 'off'
                    : timetable.audit.teacherZeroDayViolations === 0
                    ? 'ok'
                    : 'error',
                  label: isOr
                    ? 'ସର୍ବନିମ୍ନ ଦୈନିକ ଶିକ୍ଷକ କାର୍ଯ୍ୟଭାର'
                    : 'Minimum Daily Teacher Workload',
                  detail: !activeSchedulingRules.enforceMinDailyTeacherLoad
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.teacherZeroDayViolations === 0
                    ? isOr
                      ? '୦ ଶୂନ୍ୟ ଦିନ'
                      : '0 zero-class days'
                    : `${timetable.audit.teacherZeroDayViolations} ${isOr ? 'ଶୂନ୍ୟ ଦିନ' : 'zero day(s)'}`,
                },
                {
                  status: !activeSchedulingRules.enforceNoDuplicateSubjectPerDay
                    ? 'off'
                    : timetable.audit.duplicateSubjectViolations === 0
                    ? 'ok'
                    : 'error',
                  label: isOr
                    ? 'ଦିନରେ ବିଷୟ ପୁନରାବୃତ୍ତି ନିଷେଧ'
                    : 'No Duplicate Subjects / Day',
                  detail: !activeSchedulingRules.enforceNoDuplicateSubjectPerDay
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.duplicateSubjectViolations === 0
                    ? isOr
                      ? '୦ ପୁନରାବୃତ୍ତି'
                      : '0 duplicates'
                    : `${timetable.audit.duplicateSubjectViolations} ${isOr ? 'ପୁନରାବୃତ୍ତି' : 'duplicate(s)'}`,
                },
                {
                  status: !activeSchedulingRules.enforceCoreFirstHalf
                    ? 'off'
                    : timetable.audit.coreAfterBreakViolations === 0
                    ? 'ok'
                    : 'warn',
                  label: isOr
                    ? 'ମୁଖ୍ୟ ବିଷୟ ପ୍ରଥମାର୍ଦ୍ଧ (MTH/SSC/SLE)'
                    : 'Core Subjects First-Half Priority',
                  detail: !activeSchedulingRules.enforceCoreFirstHalf
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.coreAfterBreakViolations === 0
                    ? isOr
                      ? '୧୦୦% ପ୍ରଥମାର୍ଦ୍ଧ'
                      : '100% before break'
                    : `${timetable.audit.coreAfterBreakViolations} ${isOr ? 'ବିରତି ପରେ' : 'after break'}`,
                },
                {
                  status: !activeSchedulingRules.enforceNoBackToBackSameSubject
                    ? 'off'
                    : timetable.audit.backToBackViolations === 0
                    ? 'ok'
                    : 'error',
                  label: isOr
                    ? 'ଲଗାତାର ସମାନ ପିରିୟଡ୍ ନିଷେଧ'
                    : 'No Back-to-Back Repetition',
                  detail: !activeSchedulingRules.enforceNoBackToBackSameSubject
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.backToBackViolations === 0
                    ? isOr
                      ? '୦ ଲଗାତାର'
                      : '0 consecutive'
                    : `${timetable.audit.backToBackViolations} ${isOr ? 'ଲଗାତାର' : 'double(s)'}`,
                },
                {
                  status: !activeSchedulingRules.avoidTeacherBackToBack
                    ? 'off'
                    : timetable.audit.teacherBackToBackCount === 0
                    ? 'ok'
                    : 'warn',
                  label: isOr
                    ? 'ଶିକ୍ଷକ ଲଗାତାର ପିରିୟଡ୍ (କୋମଳ ନିୟମ)'
                    : 'Teacher Back-to-Back (Soft)',
                  detail: !activeSchedulingRules.avoidTeacherBackToBack
                    ? isOr
                      ? 'ବନ୍ଦ'
                      : 'Disabled'
                    : timetable.audit.teacherBackToBackCount === 0
                    ? isOr
                      ? '୦ ଲଗାତାର'
                      : '0 consecutive'
                    : `${timetable.audit.teacherBackToBackCount} ${isOr ? 'ଲଗାତାର (କୋମଳ)' : 'stretch(es) (soft)'}`,
                },
                {
                  status: liveValidation.isValid && timetable.audit.clashCount === 0 ? 'ok' : 'error',
                  label: isOr ? 'ଶୂନ୍ୟ ଶିକ୍ଷକ ଦ୍ୱନ୍ଦ୍ୱ (Zero Clashes)' : 'Zero Teacher Clashes',
                  detail: `${timetable.audit.clashCount} ${isOr ? 'ଦ୍ୱନ୍ଦ୍ୱ' : 'clashes'}`,
                },
                {
                  status:
                    liveValidation.errors.every(
                      (e) =>
                        e.code !== 'CLASS_TEACHER_P1_UNAVAILABLE' &&
                        e.code !== 'CLASS_TEACHER_INSUFFICIENT_PERIODS' &&
                        e.code !== 'DUPLICATE_CLASS_TEACHER_P1' &&
                        e.code !== 'CLASS_TEACHER_P1_PIN_CONFLICT'
                    ) && timetable.audit.classTeacherP1Violations === 0
                      ? config.enforceClassTeacherFirstPeriod
                        ? 'ok'
                        : 'off'
                      : 'error',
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
                  status: liveValidation.isValid && timetable.unplacedCount === 0 ? 'ok' : 'error',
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
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : row.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : row.status === 'off' ? (
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-900 truncate">{row.label}</span>
                  </div>
                  <span
                    className={`text-xs font-mono-tabular font-bold shrink-0 ${
                      row.status === 'ok'
                        ? 'text-emerald-800'
                        : row.status === 'warn'
                        ? 'text-amber-800'
                        : row.status === 'off'
                        ? 'text-slate-500'
                        : 'text-red-700'
                    }`}
                  >
                    {row.detail}
                  </span>
                </div>
              ))}
            </div>

            {/* Interactive Detected Grid Conflicts & Soft Notices Inspector */}
            {uniqueConflicts.length > 0 && (() => {
              const hasHardErrors = primaryConflicts.some((c) => c.severity === 'error');
              return (
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    hasHardErrors
                      ? 'border-red-200 bg-red-50/70'
                      : 'border-amber-200 bg-amber-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        hasHardErrors ? 'text-red-950' : 'text-amber-950'
                      }`}
                    >
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          hasHardErrors ? 'text-red-700' : 'text-amber-700'
                        }`}
                      />
                      <span>
                        {hasHardErrors
                          ? isOr
                            ? `ଚିହ୍ନିତ ଗ୍ରିଡ୍ ଦ୍ୱନ୍ଦ୍ୱ ଓ ସୂଚନା (${uniqueConflicts.length})`
                            : `Highlighted Grid Conflicts & Notices (${uniqueConflicts.length})`
                          : isOr
                          ? `କୋମଳ ନିୟମ ସୂଚନା (${uniqueConflicts.length})`
                          : `Soft Constraint Notices (${uniqueConflicts.length})`}
                      </span>
                    </p>
                  </div>
                  <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
                    {uniqueConflicts.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 flex items-start justify-between gap-2"
                      >
                        <span
                          className={
                            c.severity === 'error' ? 'text-red-900 font-medium' : 'text-amber-950'
                          }
                        >
                          {isOr ? c.messageOr : c.messageEn}
                        </span>
                        {(c.className || c.teacherId) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (c.type === 'TEACHER_BACK_TO_BACK' && c.day) {
                                setMasterDay(c.day);
                                setSubView('masterGrid');
                              } else if (c.type === 'TEACHER_ZERO_DAY' && c.teacherId) {
                                setSelectedTeacherId(c.teacherId);
                                setSubView('teacherGrid');
                              } else if (c.className) {
                                setSelectedClass(c.className);
                                setSubView('classGrid');
                              } else if (c.teacherId) {
                                setSelectedTeacherId(c.teacherId);
                                setSubView('teacherGrid');
                              }
                            }}
                            className="text-[11px] font-bold text-indigo-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isOr ? 'ଦେଖନ୍ତୁ' : 'Inspect'}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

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
                  ? 'ଯାଞ୍ଚ କରି ସମୟସାରଣୀ ତିଆରି କରନ୍ତୁ'
                  : 'Generate & Highlight Conflicts'}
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
                  className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                  required
                />
                <input
                  type="text"
                  value={newTeacherDesignation}
                  onChange={(e) => setNewTeacherDesignation(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ପଦବୀ / ଯୋଗ୍ୟତା (ଯଥା: TGT PCM, B.Ed)'
                      : 'Designation / Qual. (e.g., TGT PCM, B.Ed)'
                  }
                  className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                />
                <input
                  type="text"
                  value={newTeacherSubject}
                  onChange={(e) => setNewTeacherSubject(e.target.value)}
                  placeholder={isOr ? 'ମୁଖ୍ୟ ବିଷୟ (ଯଥା: ଗଣିତ)' : 'Primary Subject (e.g., Physics)'}
                  className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                  required
                />
                <div className="sm:col-span-1">
                  <input
                    type="number"
                    min={1}
                    max={54}
                    value={newTeacherMaxWeekly}
                    onChange={(e) => setNewTeacherMaxWeekly(Number(e.target.value))}
                    title={isOr ? 'ସର୍ବାଧିକ ସାପ୍ତାହିକ ପିରିୟଡ୍' : 'Max Weekly Periods'}
                    placeholder={isOr ? 'ସର୍ବାଧିକ' : 'Max'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-mono-tabular min-h-[44px]"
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
                          <span className="text-xs font-medium text-slate-600">
                            {getTeacherDesignation(teacher)}
                          </span>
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

                        <div className="md:col-span-12 space-y-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            {isOr
                              ? 'ପଦବୀ / ଯୋଗ୍ୟତା (ମାଷ୍ଟର୍ ସମୟସାରଣୀ ପାଇଁ)'
                              : 'Designation / Qualification (Shown on Master Timetable)'}
                          </label>
                          <input
                            type="text"
                            value={teacher.designation ?? ''}
                            onChange={(e) =>
                              handleUpdateTeacher(teacher.id, {
                                designation: e.target.value,
                              })
                            }
                            placeholder={
                              isOr
                                ? 'ଯଥା: TGT (PCM), B.Sc, B.Ed'
                                : 'e.g., TGT (PCM), B.Sc, B.Ed'
                            }
                            className="w-full sm:max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[38px]"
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

      {/* VIEW 5: DAILY ADJUSTMENT (MULTI-SELECT ABSENT TEACHERS + SINGLE-SCREEN SUBSTITUTION MODAL) */}
      {subView === 'adjustment' && (
        <div className="space-y-3 pb-20">
          {/* Immediate Top Card: Multi-Select Absent Teachers (no popup on click) */}
          <section className="max-w-5xl mx-auto rounded-3xl liquid-glass-elevated p-3.5 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-900/10 pb-2.5">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-orange-600 text-white inline-flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </span>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                    {isOr ? 'ଆଜି ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ ଚିହ୍ନଟ କରନ୍ତୁ' : 'Select Absent Teachers Today'}
                  </h3>
                </div>
                <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5 pl-10">
                  <Link2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="truncate">
                    {isOr
                      ? `${dayLabel(adjustmentDay, true)} · ${config.teachers.length} ଜଣ ଶିକ୍ଷକ · ଏକାଧିକ ବାଛି 'ଆଗକୁ ବଢ଼ନ୍ତୁ' ଦବାନ୍ତୁ`
                      : `${dayLabel(adjustmentDay, true)} · ${config.teachers.length} teachers · Tap to select one or more, then click Proceed`}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {absentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAbsentIds([]);
                      setManualOverrides({});
                      setDraftOverrides({});
                      setSavedNotice(null);
                      setShowSubstitutionModal(false);
                    }}
                    className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    {isOr ? 'ସଫା କରନ୍ତୁ' : 'Clear'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubView('classGrid')}
                  className="rounded-xl liquid-glass-control hover:bg-white text-slate-800 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  {isOr ? 'ପୂର୍ଣ୍ଣ ସମୟସାରଣୀ' : 'Full Timetable'}
                </button>
              </div>
            </div>

            {savedNotice && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {config.teachers.map((teacher) => {
                const isAbsent = absentIds.includes(teacher.id);
                const periodsToday =
                  timetable.teacherGrid[teacher.id]?.[adjustmentDay]?.filter(Boolean).length ?? 0;

                return (
                  <button
                    key={teacher.id}
                    type="button"
                    role="checkbox"
                    aria-checked={isAbsent}
                    onClick={() => handleToggleAbsent(teacher.id)}
                    className={`w-full text-left flex items-center justify-between gap-2.5 rounded-2xl border p-3 cursor-pointer transition-all select-none ${
                      isAbsent
                        ? 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20 text-rose-950 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isAbsent
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate leading-tight">{teacher.name}</p>
                        <p
                          className={`text-[11px] truncate leading-tight mt-0.5 ${
                            isAbsent ? 'text-rose-800 font-medium' : 'text-slate-600'
                          }`}
                        >
                          {teacher.subject} · {periodsToday}{' '}
                          {isOr ? 'ପିରିୟଡ୍' : periodsToday === 1 ? 'pd' : 'pds'}
                        </p>
                      </div>
                    </div>
                    {isAbsent && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-rose-700 bg-rose-100 border border-rose-200 px-1.5 py-0.5 rounded-md shrink-0">
                        {isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Sticky Bottom Proceed Bar showing selected teacher count */}
          <div className="sticky bottom-3 z-30 max-w-5xl mx-auto pt-1">
            <div className="rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-md shadow-xl px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  {absentIds.length === 0
                    ? isOr
                      ? 'କୌଣସି ଶିକ୍ଷକ ବଛାଯାଇନାହାଁନ୍ତି'
                      : 'No teachers selected'
                    : isOr
                    ? `${absentIds.length} ଜଣ ଅନୁପସ୍ଥିତ · ${adjustments.length} ପିରିୟଡ୍`
                    : `${absentIds.length} selected · ${adjustments.length} period${adjustments.length === 1 ? '' : 's'} to assign`}
                </p>
                {absentIds.length > 0 && (
                  <p className="text-[11px] text-slate-600 truncate">
                    {absentTeachersList.map((t) => t.name).join(', ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={absentIds.length === 0}
                onClick={handleOpenSubstitutionModal}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2.5 text-sm font-bold cursor-pointer shrink-0 transition-colors"
              >
                <span>
                  {isOr
                    ? `ଆଗକୁ ବଢ଼ନ୍ତୁ (${absentIds.length})`
                    : `Proceed (${absentIds.length})`}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* SINGLE-SCREEN SUBSTITUTION MODAL (FULL-SCREEN ON MOBILE, ZERO-SCROLL GRID ON DESKTOP) */}
          {showSubstitutionModal && absentIds.length > 0 && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isOr ? 'ସବ୍‌ଷ୍ଟିଚ୍ୟୁସନ୍ ପ୍ଲାନ୍' : 'Substitution Plan'}
              className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-3"
              onClick={(e) => {
                if (e.target === e.currentTarget) handleCancelSubstitutionModal();
              }}
            >
              <div className="w-full h-full sm:w-[96vw] sm:h-auto sm:max-w-7xl sm:max-h-[96vh] rounded-none sm:rounded-2xl bg-white border-0 sm:border sm:border-slate-300 shadow-2xl flex flex-col overflow-hidden">
                {/* Compact Modal Header */}
                <header className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:py-2 border-b border-slate-200 bg-slate-50 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg bg-orange-600 text-white inline-flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-tight">
                          {isOr ? 'ସବ୍‌ଷ୍ଟିଚ୍ୟୁସନ୍ ପ୍ଲାନ୍' : 'Substitution Assignment'}
                        </h3>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 whitespace-nowrap">
                          {absentIds.length} {isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent'} · {draftAdjustments.length}{' '}
                          {isOr ? 'ପିରିୟଡ୍' : 'Slots'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug mt-0.5 sm:truncate">
                        {dayLabel(adjustmentDay, true)} · {absentTeachersList.map((t) => t.name).join(', ')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelSubstitutionModal}
                    aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
                    className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </header>

                {/* Responsive Content Area: readable full-width cards on mobile, zero-scroll grid/table on desktop */}
                <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden p-3 sm:p-2.5 flex flex-col gap-2 bg-white">
                  {adjustmentSlipError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-900 flex items-center gap-1.5 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-700" />
                      <span>{adjustmentSlipError}</span>
                    </div>
                  )}

                  {draftAdjustments.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs sm:text-sm font-semibold text-emerald-950 text-center">
                      {isOr
                        ? `${dayLabel(adjustmentDay, true)} ଦିନ ବଛାଯାଇଥିବା ଶିକ୍ଷକଙ୍କର କୌଣସି ଶ୍ରେଣୀ ପିରିୟଡ୍ ନାହିଁ।`
                        : `Selected absent teacher(s) have no scheduled periods on ${dayLabel(adjustmentDay, true)}.`}
                    </div>
                  ) : (
                    <>
                      {/* Mobile Full-Width Stacked Cards — every teacher name & dropdown 100% visible */}
                      <div className="md:hidden space-y-2.5 pb-2">
                        {draftAdjustments.map((adj) => {
                          const chosenCand = adj.candidates.find(
                            (c) => c.teacherId === adj.assignedSubstituteId
                          );
                          return (
                            <div
                              key={`m-${adj.slotKey}`}
                              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono-tabular font-extrabold text-white bg-slate-900 px-2 py-0.5 rounded-md text-xs shrink-0">
                                    P{adj.periodIndex + 1}
                                  </span>
                                  <span className="font-extrabold text-sm text-slate-950">
                                    {adj.className}
                                  </span>
                                  <span className="text-xs font-medium text-slate-600">
                                    · {adj.subject}
                                  </span>
                                </div>
                              </div>

                              <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 leading-snug">
                                <span className="font-bold">{isOr ? 'ଅନୁପସ୍ଥିତ: ' : 'Absent: '}</span>
                                <span className="font-semibold break-words">{adj.absentTeacherName}</span>
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                                  {isOr ? 'ବିକଳ୍ପ ଶିକ୍ଷକ ବାଛନ୍ତୁ' : 'Substitute Teacher'}
                                </label>
                                {adj.candidates.length > 0 ? (
                                  <>
                                    <select
                                      value={adj.assignedSubstituteId ?? ''}
                                      onChange={(e) =>
                                        setDraftOverrides((prev) => ({
                                          ...prev,
                                          [adj.slotKey]: e.target.value || null,
                                        }))
                                      }
                                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                                    >
                                      {adj.candidates.map((cand) => (
                                        <option key={cand.teacherId} value={cand.teacherId}>
                                          {cand.teacherName} ({cand.subject}) · {cand.periodsOnDay}
                                          {isOr ? ' ପିରିୟଡ୍' : ' pds'}
                                          {cand.teachesSameClass
                                            ? isOr
                                              ? ' ★ ସମାନ ଶ୍ରେଣୀ'
                                              : ' ★ Same Class'
                                            : ''}
                                        </option>
                                      ))}
                                    </select>
                                    {chosenCand && (
                                      <p className="text-[11px] font-semibold text-emerald-800">
                                        {chosenCand.teachesSameClass
                                          ? isOr
                                            ? `ସମାନ ଶ୍ରେଣୀ ଶିକ୍ଷକ · ଆଜି ${chosenCand.periodsOnDay} ପିରିୟଡ୍`
                                            : `Teaches ${adj.className} · ${chosenCand.periodsOnDay} periods today`
                                          : isOr
                                          ? `ଆଜି ${chosenCand.periodsOnDay} ପିରିୟଡ୍`
                                          : `${chosenCand.periodsOnDay} periods today`}
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 w-full">
                                    <AlertTriangle className="w-4 h-4 shrink-0" />
                                    {isOr ? 'ଏହି ପିରିୟଡରେ ଖାଲି ଶିକ୍ଷକ ନାହାନ୍ତି' : 'No free teacher available'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Zero-Scroll Table (<=12 slots) or Multi-Column Grid (>12 slots) */}
                      {draftAdjustments.length <= 12 ? (
                        <div className="hidden md:block flex-1 min-h-0 overflow-hidden rounded-xl border border-slate-200">
                          <table className="w-full text-left border-collapse table-fixed">
                            <thead>
                              <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                                <th className="py-1.5 px-2 w-[62px]">{isOr ? 'ପିରି.' : 'Period'}</th>
                                <th className="py-1.5 px-2 w-[90px]">{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</th>
                                <th className="py-1.5 px-2 w-[17%]">{isOr ? 'ବିଷୟ' : 'Subject'}</th>
                                <th className="py-1.5 px-2 w-[23%]">{isOr ? 'ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ' : 'Absent Teacher'}</th>
                                <th className="py-1.5 px-2">{isOr ? 'ବିକଳ୍ପ ଶିକ୍ଷକ (Substitute)' : 'Substitute Teacher'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-xs">
                              {draftAdjustments.map((adj) => {
                                const chosenCand = adj.candidates.find(
                                  (c) => c.teacherId === adj.assignedSubstituteId
                                );
                                return (
                                  <tr key={adj.slotKey} className="bg-white hover:bg-slate-50/70">
                                    <td className="py-1 px-2 font-mono-tabular font-extrabold text-slate-900 whitespace-nowrap">
                                      P{adj.periodIndex + 1}
                                    </td>
                                    <td className="py-1 px-2 font-bold text-slate-900">
                                      {adj.className}
                                    </td>
                                    <td className="py-1 px-2 text-slate-700 font-medium break-words">
                                      {adj.subject}
                                    </td>
                                    <td className="py-1 px-2 text-rose-800 font-semibold break-words">
                                      {adj.absentTeacherName}
                                    </td>
                                    <td className="py-1 px-2">
                                      {adj.candidates.length > 0 ? (
                                        <div className="flex items-center gap-2 min-w-0">
                                          <select
                                            value={adj.assignedSubstituteId ?? ''}
                                            onChange={(e) =>
                                              setDraftOverrides((prev) => ({
                                                ...prev,
                                                [adj.slotKey]: e.target.value || null,
                                              }))
                                            }
                                            className="flex-1 min-w-0 h-7 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                                          >
                                            {adj.candidates.map((cand) => (
                                              <option key={cand.teacherId} value={cand.teacherId}>
                                                {cand.teacherName} ({cand.subject}) · {cand.periodsOnDay}
                                                {isOr ? 'ପିରି.' : 'p'}
                                                {cand.teachesSameClass ? ' ★' : ''}
                                              </option>
                                            ))}
                                          </select>
                                          {chosenCand && (
                                            <span className="hidden lg:inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap shrink-0">
                                              {chosenCand.teachesSameClass
                                                ? isOr
                                                  ? 'ସମାନ ଶ୍ରେଣୀ'
                                                  : 'Same Class'
                                                : `${chosenCand.periodsOnDay} ${isOr ? 'ପିରି.' : 'pds'}`}
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                          {isOr ? 'ଖାଲି ଶିକ୍ଷକ ନାହାନ୍ତି' : 'No free teacher'}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div
                          className={`hidden md:grid flex-1 min-h-0 overflow-hidden gap-1.5 content-start ${
                            draftAdjustments.length > 27
                              ? 'grid-cols-3 xl:grid-cols-4'
                              : draftAdjustments.length > 18
                              ? 'grid-cols-2 xl:grid-cols-3'
                              : 'grid-cols-2'
                          }`}
                        >
                          {draftAdjustments.map((adj) => (
                            <div
                              key={adj.slotKey}
                              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 flex flex-col gap-1 min-w-0"
                            >
                              <div className="flex items-center justify-between gap-1.5 text-[11px] leading-tight min-w-0">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="font-mono-tabular font-extrabold text-white bg-slate-900 px-1 py-0.5 rounded text-[10px] leading-none shrink-0">
                                    P{adj.periodIndex + 1}
                                  </span>
                                  <span className="font-extrabold text-slate-900 whitespace-nowrap">
                                    {adj.className}
                                  </span>
                                  <span className="text-slate-500 truncate">· {adj.subject}</span>
                                </div>
                                <span className="font-semibold text-rose-800 truncate max-w-[45%] shrink-0">
                                  {adj.absentTeacherName}
                                </span>
                              </div>
                              {adj.candidates.length > 0 ? (
                                <select
                                  value={adj.assignedSubstituteId ?? ''}
                                  onChange={(e) =>
                                    setDraftOverrides((prev) => ({
                                      ...prev,
                                      [adj.slotKey]: e.target.value || null,
                                    }))
                                  }
                                  className="w-full h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                                >
                                  {adj.candidates.map((cand) => (
                                    <option key={cand.teacherId} value={cand.teacherId}>
                                      {cand.teacherName} ({cand.periodsOnDay}p
                                      {cand.teachesSameClass ? ' ★' : ''})
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 h-7">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  {isOr ? 'ଖାଲି ଶିକ୍ଷକ ନାହାନ୍ତି' : 'No free teacher'}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Pinned Compact Modal Footer */}
                <footer className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
                  <div className="flex items-center gap-1.5">
                    {draftAdjustments.length > 0 && (
                      <>
                        <ReadAloudButton text={adjustmentSpeechSummary} lang={lang} />
                        <button
                          type="button"
                          disabled={adjustmentSlipBusy !== null}
                          onClick={async () => {
                            setAdjustmentSlipError(null);
                            setAdjustmentSlipBusy('share');
                            try {
                              await shareAdjustmentSlipPdfOnWhatsApp({
                                schoolName: config.schoolName,
                                day: adjustmentDay,
                                absentTeachers: absentTeachersList,
                                adjustments: draftAdjustments,
                                teachers: config.teachers,
                                lang,
                              });
                            } catch (err) {
                              setAdjustmentSlipError(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to share Adjustment Slip PDF.'
                              );
                            } finally {
                              setAdjustmentSlipBusy(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer h-8"
                        >
                          {adjustmentSlipBusy === 'share' ? (
                            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="hidden sm:inline">
                            {isOr ? 'WhatsApp PDF' : 'Share PDF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={adjustmentSlipBusy !== null}
                          onClick={async () => {
                            setAdjustmentSlipError(null);
                            setAdjustmentSlipBusy('download');
                            try {
                              await downloadAdjustmentSlipPdf({
                                schoolName: config.schoolName,
                                day: adjustmentDay,
                                absentTeachers: absentTeachersList,
                                adjustments: draftAdjustments,
                                teachers: config.teachers,
                                lang,
                              });
                            } catch (err) {
                              setAdjustmentSlipError(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to generate Adjustment Slip PDF.'
                              );
                            } finally {
                              setAdjustmentSlipBusy(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap cursor-pointer h-8"
                        >
                          {adjustmentSlipBusy === 'download' ? (
                            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="hidden sm:inline">
                            {isOr ? 'PDF' : 'Download PDF'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={handleCancelSubstitutionModal}
                      className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3.5 py-1.5 text-xs sm:text-sm font-bold cursor-pointer h-9"
                    >
                      {isOr ? 'ବାତିଲ୍ କରନ୍ତୁ' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSubstitutions}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-white px-4 py-1.5 text-xs sm:text-sm font-bold cursor-pointer h-9"
                    >
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Confirm / Save Substitutions'}
                      </span>
                    </button>
                  </div>
                </footer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 7: UPLOAD OR LINK EXISTING SCHOOL TIMETABLE */}
      {subView === 'import' && (
        <TimetableImportPanel
          lang={lang}
          currentConfig={config}
          onSynced={({ config: nextCfg, timetable: nextTable, source, hasGridEntries }) => {
            setConfig(nextCfg);
            if (hasGridEntries) {
              setTimetable(nextTable);
            }
            setSourceInfo(source);
            setAbsentIds([]);
            setManualOverrides({});
            if (nextCfg.classes[0]) {
              setSelectedClass(nextCfg.classes[0]);
              setSetupClassTab(nextCfg.classes[0]);
            }
            if (nextCfg.teachers[0]) {
              setSelectedTeacherId(nextCfg.teachers[0].id);
            }
          }}
          onOpenTimetable={() => setSubView('classGrid')}
          onOpenAdjustment={() => setSubView('adjustment')}
          onOpenSmartBell={() => setSubView('smartBell')}
        />
      )}

      {/* VIEW 8: AUTOMATED SMART BELL & BILINGUAL PA ANNOUNCEMENT SCHEDULER */}
      {subView === 'smartBell' && <SmartBellScheduler lang={lang} />}
    </div>
  );
}
