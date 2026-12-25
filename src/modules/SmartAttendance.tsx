import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  LogIn,
  LogOut,
  ScanLine,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  AttendanceDailyRecord,
  AttendanceFollowUpNotification,
  AttendanceNotificationChannel,
  AttendanceStatus,
  AttendanceStudentEntry,
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
  StudentAttendanceSummary,
} from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { useSharedClassRosters } from '../contexts/SharedClassRosterContext';
import { loadLocalOmrExams } from '../utils/omrExamStore';
import {
  subscribeTeacherExams,
  subscribeTeacherOmrResults,
} from '../utils/omrFirestoreService';
import { loadSavedSubjectiveAnswerKeysSync } from '../utils/subjectiveAnswerKeyStore';
import {
  loadSavedSubjectiveEvaluations,
  type SubjectiveEvaluationRecord,
} from '../utils/subjectiveExports';
import { subscribeTeacherSubjectiveEvaluations } from '../utils/subjectiveFirestoreService';
import {
  buildDailyRecordFromEntries,
  buildStarterAttendanceRecords,
  computeDailyTrendSeries,
  computeSectionBreakdown,
  computeStudentSummaries,
  createAutoNotificationRecord,
  exportAttendanceExcel,
  filterAttendanceRecords,
  formatLongDateLabel,
  getTodayIsoDate,
  loadLocalAttendanceNotifications,
  loadLocalAttendanceRecords,
  LOW_ATTENDANCE_THRESHOLD,
  makeAttendanceRecordId,
  makeAutoNotificationId,
  saveLocalAttendanceNotifications,
  saveLocalAttendanceRecords,
  shiftIsoDate,
} from '../utils/attendanceStore';
import {
  deleteAttendanceNotificationFromFirestore,
  saveAttendanceRecordToFirestore,
  subscribeTeacherAttendanceNotifications,
  subscribeTeacherAttendanceRecords,
  syncAttendanceSeedBatchToFirestore,
  updateAttendanceNotificationStatusInFirestore,
  upsertAttendanceNotificationToFirestore,
} from '../utils/attendanceFirestoreService';
import {
  AttendanceBreakdownD3Chart,
  AttendanceStatusDonutD3Chart,
  AttendanceTrendD3Chart,
} from '../components/attendance/AttendanceD3Charts';
import { OfflineRegisterScannerPanel } from '../components/attendance/OfflineRegisterScannerPanel';
import type { OfflineRegisterScanResult } from '../utils/offlineRegisterScanner';
import type { MultiDayRegisterScanResult } from '../utils/multiDayRegisterScanner';
import {
  loadLocalOmrBatchRecords,
  loadLocalRegisterScanLogs,
  saveLocalRegisterScanLogs,
  type RegisterScanLog,
} from '../utils/earlyInterventionEngine';
import {
  saveRegisterScanLogToFirestore,
  subscribeTeacherRegisterScanLogs,
} from '../utils/earlyInterventionFirestoreService';
import {
  buildWhatsAppHandoffUrl,
  formatAlertMessageWithSender,
  isValidPhoneNumber,
  loadAlertSenderIdentity,
  loadStudentParentContacts,
  normalizeIndianPhone,
} from '../utils/alertMessagingService';

import {
  syncClassRecordsAttendanceToMdm,
} from '../utils/smartGateEngine';

export type SmartAttendanceWorkspaceMode = 'live' | 'scanner';

interface SmartAttendanceProps {
  lang: Language;
  initialMode?: SmartAttendanceWorkspaceMode;
  embeddedMode?: SmartAttendanceWorkspaceMode;
  onOpenParentAlerts?: (studentId?: string) => void;
  onOpenAnalytics?: () => void;
  onOpenMdmToday?: () => void;
}

const ATTENDANCE_HOLIDAYS_KEY = 'sahayata_attendance_holidays_v1';
const MDM_STATE_STORAGE_KEY = 'sahayata_hub_mdm_v2';

function readHolidayMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(ATTENDANCE_HOLIDAYS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeHolidayMap(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(ATTENDANCE_HOLIDAYS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function readMdmHolidayForDate(dateIso: string): boolean {
  try {
    const raw = localStorage.getItem(MDM_STATE_STORAGE_KEY);
    if (!raw) return false;
    const mdm = JSON.parse(raw) as { days?: Array<{ date?: string; isHoliday?: boolean }> };
    const dayRow = mdm?.days?.find((d) => d.date === dateIso);
    return Boolean(dayRow?.isHoliday);
  } catch {
    return false;
  }
}

function syncHolidayToMdmStore(dateIso: string, isHoliday: boolean): void {
  try {
    const raw = localStorage.getItem(MDM_STATE_STORAGE_KEY);
    if (raw) {
      const mdm = JSON.parse(raw) as {
        days?: Array<{ date?: string; isHoliday?: boolean }>;
      };
      const dayRow = mdm?.days?.find((d) => d.date === dateIso);
      if (dayRow) {
        dayRow.isHoliday = isHoliday;
        localStorage.setItem(MDM_STATE_STORAGE_KEY, JSON.stringify(mdm));
      }
    }
    window.dispatchEvent(new CustomEvent('sahayata-mdm-updated'));
  } catch {
    // ignore if MDM store not yet created
  }
}

const STATUS_OPTIONS: Array<{
  value: AttendanceStatus;
  shortEn: string;
  shortOr: string;
  labelEn: string;
  labelOr: string;
  activeClass: string;
}> = [
  {
    value: 'PRESENT',
    shortEn: 'Present',
    shortOr: 'ଉପସ୍ଥିତ',
    labelEn: 'Present',
    labelOr: 'ଉପସ୍ଥିତ',
    activeClass: 'bg-emerald-700 text-white border-emerald-700',
  },
  {
    value: 'ABSENT',
    shortEn: 'Absent',
    shortOr: 'ଅନୁପସ୍ଥିତ',
    labelEn: 'Absent',
    labelOr: 'ଅନୁପସ୍ଥିତ',
    activeClass: 'bg-rose-600 text-white border-rose-600',
  },
];

export function SmartAttendance({
  lang,
  initialMode = 'live',
  embeddedMode,
  onOpenParentAlerts,
  onOpenAnalytics,
  onOpenMdmToday,
}: SmartAttendanceProps) {
  const isOr = lang === 'or';
  const { user, authReady, profileReady, isOnline, signingIn, signIn, signOut } = useFirebaseAuth();
  const { rosters } = useSharedClassRosters();

  // Dedicated Attendance Tab Modes: Online Roll Call vs. Offline Handwritten Register AI Vision Scanner
  const [workspaceMode, setWorkspaceMode] = useState<SmartAttendanceWorkspaceMode>(
    embeddedMode ?? initialMode
  );

  useEffect(() => {
    setWorkspaceMode(embeddedMode ?? initialMode);
  }, [embeddedMode, initialMode]);

  const activeWorkspaceMode: SmartAttendanceWorkspaceMode = embeddedMode ?? workspaceMode;

  // Attendance records & notifications synced with Shared Master Student Roster (Single Source of Truth)
  const [records, setRecords] = useState<AttendanceDailyRecord[]>(() =>
    loadLocalAttendanceRecords(rosters)
  );
  const [notifications, setNotifications] = useState<AttendanceFollowUpNotification[]>(() =>
    loadLocalAttendanceNotifications()
  );

  // Linked OMR, Subjective & Register Scan databases for auto-identifying Class & Subject
  const [omrExams, setOmrExams] = useState<OmrExam[]>(() =>
    loadLocalOmrExams(rosters)
  );
  const [omrResults, setOmrResults] = useState<OmrBatchRecord[]>(() => loadLocalOmrBatchRecords());
  const [subjectiveKeys] = useState(() => loadSavedSubjectiveAnswerKeysSync());
  const [subjectiveEvals, setSubjectiveEvals] = useState<SubjectiveEvaluationRecord[]>(() =>
    loadSavedSubjectiveEvaluations()
  );
  const [, setRegisterScanLogs] = useState<RegisterScanLog[]>(() => loadLocalRegisterScanLogs());

  // Cloud sync metadata
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudHasRecords, setCloudHasRecords] = useState(false);
  const [syncingStarter, setSyncingStarter] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Filters: Date, Rolling Window, Grade, Section
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoDate());
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14);
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [holidayMap, setHolidayMap] = useState<Record<string, boolean>>(() => readHolidayMap());

  // Operational panel tab
  const [activePanel, setActivePanel] = useState<'rollcall' | 'followups'>('rollcall');

  const isSelectedDateHoliday = Boolean(
    holidayMap[selectedDate] ?? readMdmHolidayForDate(selectedDate)
  );

  const handleToggleHolidayMode = useCallback(() => {
    const nextVal = !(holidayMap[selectedDate] ?? readMdmHolidayForDate(selectedDate));
    const nextMap = { ...holidayMap, [selectedDate]: nextVal };
    setHolidayMap(nextMap);
    writeHolidayMap(nextMap);
    syncHolidayToMdmStore(selectedDate, nextVal);
  }, [holidayMap, selectedDate]);

  useEffect(() => {
    const refreshHoliday = () => setHolidayMap(readHolidayMap());
    window.addEventListener('sahayata-mdm-updated', refreshHoliday);
    return () => window.removeEventListener('sahayata-mdm-updated', refreshHoliday);
  }, []);

  // Auto-Follow-Up Engine configuration (defaults to direct WhatsApp deep-link invocation)
  const [autoFollowUpEnabled, setAutoFollowUpEnabled] = useState<boolean>(true);
  const [defaultChannel, setDefaultChannel] = useState<AttendanceNotificationChannel>('WHATSAPP');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Resolve parent mobile numbers from Shared Master Student Roster + saved local contacts
  const studentParentPhoneMap = useMemo(() => {
    const saved = loadStudentParentContacts();
    const map: Record<string, string> = {};
    for (const [sid, contact] of Object.entries(saved)) {
      if (contact?.parentPhone?.trim()) {
        map[sid] = contact.parentPhone.trim();
      }
    }
    for (const cls of rosters) {
      for (const stu of cls.students) {
        if (stu.parentContact?.trim()) {
          map[stu.id] = stu.parentContact.trim();
        }
      }
    }
    return map;
  }, [rosters]);

  const senderIdentity = useMemo(() => loadAlertSenderIdentity(), []);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActionToast(null), 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const rostersRef = useRef(rosters);
  useEffect(() => {
    rostersRef.current = rosters;
  }, [rosters]);

  // Subscribe to Teacher's Firestore Attendance Records & Notifications when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setRecords(loadLocalAttendanceRecords(rostersRef.current));
      setNotifications(loadLocalAttendanceNotifications());
      setCloudSynced(false);
      setCloudHasRecords(false);
      return;
    }
    if (!profileReady) return;

    const unsubscribers: Array<() => void> = [];
    const safeSubscribe = (register: () => () => void) => {
      try {
        const unsub = register();
        if (typeof unsub === 'function') {
          unsubscribers.push(unsub);
        }
      } catch (err) {
        setSyncNotice(
          err instanceof Error ? err.message : 'Working in offline mode with local records.'
        );
      }
    };

    safeSubscribe(() =>
      subscribeTeacherAttendanceRecords(
        user.uid,
        (cloudRecords) => {
          setCloudSynced(true);
          if (cloudRecords.length > 0) {
            setCloudHasRecords(true);
            setRecords(cloudRecords);
            saveLocalAttendanceRecords(cloudRecords);
          } else {
            setCloudHasRecords(false);
            setRecords(loadLocalAttendanceRecords(rostersRef.current));
          }
        },
        (err) => setSyncNotice(err.message)
      )
    );

    safeSubscribe(() =>
      subscribeTeacherAttendanceNotifications(
        user.uid,
        (cloudNotifs) => {
          if (cloudNotifs.length > 0) {
            setNotifications(cloudNotifs);
            saveLocalAttendanceNotifications(cloudNotifs);
          }
        },
        (err) => setSyncNotice(err.message)
      )
    );

    safeSubscribe(() =>
      subscribeTeacherExams(
        user.uid,
        (cloudExams) => {
          if (cloudExams.length > 0) setOmrExams(cloudExams);
        },
        () => {}
      )
    );

    safeSubscribe(() =>
      subscribeTeacherOmrResults(
        user.uid,
        (cloudResults) => {
          if (cloudResults.length > 0) setOmrResults(cloudResults);
        },
        () => {}
      )
    );

    safeSubscribe(() =>
      subscribeTeacherSubjectiveEvaluations(
        user.uid,
        (cloudEvals) => {
          if (cloudEvals.length > 0) setSubjectiveEvals(cloudEvals);
        },
        () => {}
      )
    );

    safeSubscribe(() =>
      subscribeTeacherRegisterScanLogs(
        user.uid,
        (cloudLogs) => {
          if (cloudLogs.length > 0) {
            setRegisterScanLogs(cloudLogs);
            saveLocalRegisterScanLogs(cloudLogs);
          }
        },
        () => {}
      )
    );

    return () => {
      unsubscribers.forEach((unsub) => {
        try {
          unsub();
        } catch {
          // Ignore listener teardown errors offline
        }
      });
    };
  }, [authReady, user, profileReady]);

  // Unique Grades & matching Sections derived from saved rosters
  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    rosters.forEach((c) => {
      if (c.className.trim()) set.add(c.className.trim());
    });
    records.forEach((r) => {
      if (r.grade.trim()) set.add(r.grade.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [rosters, records]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    rosters.forEach((c) => {
      if (gradeFilter !== 'ALL' && c.className.trim() !== gradeFilter) return;
      set.add(c.section.trim() || 'A');
    });
    records.forEach((r) => {
      if (gradeFilter !== 'ALL' && r.grade.trim() !== gradeFilter) return;
      set.add(r.section.trim() || 'A');
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rosters, records, gradeFilter]);

  // Reset section filter if it's no longer valid for the newly chosen grade
  useEffect(() => {
    if (sectionFilter !== 'ALL' && !availableSections.includes(sectionFilter)) {
      setSectionFilter('ALL');
    }
  }, [sectionFilter, availableSections]);

  // Filtered classes matching current Grade + Section filters
  const filteredClasses = useMemo(() => {
    return rosters.filter((c) => {
      if (gradeFilter !== 'ALL' && c.className.trim() !== gradeFilter) return false;
      if (sectionFilter !== 'ALL' && (c.section.trim() || 'A') !== sectionFilter) return false;
      return true;
    });
  }, [rosters, gradeFilter, sectionFilter]);

  const handleCommitRegisterScan = useCallback(
    async (scan: OfflineRegisterScanResult) => {
      const targetRoster = rosters.find((r) => r.id === scan.context.classId);
      if (targetRoster) {
        const attEntries: AttendanceStudentEntry[] = scan.rows.map((r) => ({
          studentId: r.studentId,
          rollNumber: r.rollNumber,
          studentName: r.studentName,
          status: r.attendance,
        }));
        const dailyRecord = buildDailyRecordFromEntries(targetRoster, scan.date, attEntries);
        setRecords((prev) => {
          const filtered = prev.filter((rec) => rec.id !== dailyRecord.id);
          const next = [dailyRecord, ...filtered];
          saveLocalAttendanceRecords(next);
          syncClassRecordsAttendanceToMdm(next, scan.date, 'register-ocr');
          return next;
        });
        if (user) {
          void saveAttendanceRecordToFirestore(user.uid, dailyRecord).catch(() => {});
        }
      }

      const scanLog: RegisterScanLog = {
        id: scan.scanId,
        classId: scan.context.classId,
        className: scan.context.className,
        section: scan.context.section,
        subject: scan.context.subject,
        assessmentTitle: scan.context.assessmentTitle,
        date: scan.date,
        maxScore: scan.context.maxTestScore,
        scanMode: scan.mode,
        entries: scan.rows.map((r) => ({
          studentId: r.studentId,
          rollNumber: r.rollNumber,
          studentName: r.studentName,
          homework: r.homework,
          periodicScore: r.periodicScore,
          maxScore: r.maxScore,
        })),
        updatedAt: new Date().toISOString(),
      };

      setRegisterScanLogs((prev) => {
        const next = [scanLog, ...prev.filter((l) => l.id !== scanLog.id)];
        saveLocalRegisterScanLogs(next);
        return next;
      });

      if (user) {
        void saveRegisterScanLogToFirestore(user.uid, scanLog).catch(() => {});
      }

      showToast(
        isOr
          ? `${scan.context.classLabel} (${scan.context.subject}) ର ଖାତା ସ୍କାନ୍ ତଥ୍ୟ ଉପସ୍ଥାନ ଓ MDM ବିଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା`
          : `Synced ${scan.rows.length} students for ${scan.context.classLabel} to daily attendance & MDM Bill`
      );
    },
    [rosters, user, showToast, isOr]
  );

  const handleCommitMultiDayScan = useCallback(
    async (scan: MultiDayRegisterScanResult) => {
      const targetRoster = rosters.find((r) => r.id === scan.classId);
      if (!targetRoster) return;

      const builtRecords: AttendanceDailyRecord[] = scan.dates.map((isoDate) => {
        const attEntries: AttendanceStudentEntry[] = scan.rows.map((r) => ({
          studentId: r.studentId,
          rollNumber: r.rollNumber,
          studentName: r.studentName,
          status: r.dayStatuses[isoDate] || 'PRESENT',
        }));
        return buildDailyRecordFromEntries(targetRoster, isoDate, attEntries);
      });

      const builtIds = new Set(builtRecords.map((r) => r.id));
      const todayIso = getTodayIsoDate();
      const mdmSyncDate = scan.dates.includes(todayIso)
        ? todayIso
        : scan.dates[scan.dates.length - 1] || todayIso;

      setRecords((prev) => {
        const next = [...builtRecords, ...prev.filter((rec) => !builtIds.has(rec.id))];
        saveLocalAttendanceRecords(next);
        syncClassRecordsAttendanceToMdm(next, mdmSyncDate, 'register-ocr');
        return next;
      });

      if (user) {
        for (const rec of builtRecords) {
          void saveAttendanceRecordToFirestore(user.uid, rec).catch(() => {});
        }
      }

      showToast(
        isOr
          ? `${scan.classLabel} ର ${scan.templateDays} ଦିନର ଉପସ୍ଥାନ ଓ MDM ବିଲ୍ ସିଙ୍କ୍ ହେଲା (0 ଡୁପ୍ଲିକେଟ୍)`
          : `Synced ${scan.templateDays} days for ${scan.classLabel} to Attendance & MDM Bill (0 duplicates)`
      );
    },
    [rosters, user, showToast, isOr]
  );

  // Window-filtered attendance records for D3 charts & cumulative student analytics
  const windowRecords = useMemo(
    () =>
      filterAttendanceRecords({
        records,
        endDate: selectedDate,
        windowDays,
        gradeFilter,
        sectionFilter,
      }),
    [records, selectedDate, windowDays, gradeFilter, sectionFilter]
  );

  // All-classes window records (ignoring grade/section filter) for the Grade/Section comparison bar chart
  const allSectionsWindowRecords = useMemo(
    () =>
      filterAttendanceRecords({
        records,
        endDate: selectedDate,
        windowDays,
        gradeFilter: 'ALL',
        sectionFilter: 'ALL',
      }),
    [records, selectedDate, windowDays]
  );

  // Real-Time D3 Data Series
  const dailyTrendSeries = useMemo(
    () => computeDailyTrendSeries(windowRecords, lang),
    [windowRecords, lang]
  );

  const studentSummaries = useMemo(
    () =>
      computeStudentSummaries({
        rosters,
        records: windowRecords,
        gradeFilter,
        sectionFilter,
        threshold: LOW_ATTENDANCE_THRESHOLD,
      }),
    [rosters, windowRecords, gradeFilter, sectionFilter]
  );

  const allStudentSummaries = useMemo(
    () =>
      computeStudentSummaries({
        rosters,
        records: allSectionsWindowRecords,
        gradeFilter: 'ALL',
        sectionFilter: 'ALL',
        threshold: LOW_ATTENDANCE_THRESHOLD,
      }),
    [rosters, allSectionsWindowRecords]
  );

  const sectionBreakdownSeries = useMemo(
    () => computeSectionBreakdown(allSectionsWindowRecords, allStudentSummaries),
    [allSectionsWindowRecords, allStudentSummaries]
  );

  const summaryByStudentKey = useMemo(() => {
    const map = new Map<string, StudentAttendanceSummary>();
    studentSummaries.forEach((s) => map.set(`${s.classId}::${s.studentId}`, s));
    return map;
  }, [studentSummaries]);

  const flaggedStudents = useMemo(
    () => studentSummaries.filter((s) => s.isLowAttendance),
    [studentSummaries]
  );

  // Selected date totals across filtered classes
  const selectedDateRecords = useMemo(
    () => windowRecords.filter((r) => r.date === selectedDate),
    [windowRecords, selectedDate]
  );

  const selectedDateTotals = useMemo(() => {
    let presentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;
    let absentCount = 0;
    let totalStudents = 0;

    selectedDateRecords.forEach((r) => {
      presentCount += r.presentCount;
      lateCount += r.lateCount;
      excusedCount += r.excusedCount;
      absentCount += r.absentCount;
      totalStudents += r.totalStudents;
    });

    const attended = presentCount + lateCount;
    const attendanceRate =
      totalStudents > 0 ? Math.round((attended / totalStudents) * 1000) / 10 : 0;

    return {
      presentCount,
      lateCount,
      excusedCount,
      absentCount,
      attended,
      totalStudents,
      attendanceRate,
    };
  }, [selectedDateRecords]);

  // Rolling period average attendance %
  const rollingAverageRate = useMemo(() => {
    let attended = 0;
    let total = 0;
    windowRecords.forEach((r) => {
      attended += r.presentCount + r.lateCount;
      total += r.totalStudents;
    });
    return total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
  }, [windowRecords]);

  // Automatic < 75% Follow-Up Notification Queueing Engine
  useEffect(() => {
    if (!autoFollowUpEnabled) return;
    const allFlagged = allStudentSummaries.filter((s) => s.isLowAttendance);
    if (allFlagged.length === 0) return;

    setNotifications((prev) => {
      const existingById = new Map(prev.map((n) => [n.id, n]));
      let changed = false;
      const next = [...prev];
      const newlyCreated: AttendanceFollowUpNotification[] = [];

      for (const stu of allFlagged) {
        const autoId = makeAutoNotificationId(stu.studentId, stu.classId);
        const existing = existingById.get(autoId);
        if (!existing) {
          const created = createAutoNotificationRecord(
            stu,
            defaultChannel,
            selectedDate,
            lang,
            'AUTO'
          );
          next.unshift(created);
          existingById.set(autoId, created);
          newlyCreated.push(created);
          changed = true;
        } else if (
          existing.status === 'QUEUED' &&
          Math.abs(existing.attendancePercent - stu.attendancePercent) >= 0.2
        ) {
          const idx = next.findIndex((n) => n.id === autoId);
          if (idx >= 0) {
            const updated: AttendanceFollowUpNotification = {
              ...existing,
              attendancePercent: stu.attendancePercent,
              daysPresent: stu.daysPresent,
              totalDays: Math.max(1, stu.totalDays),
              triggeredDate: selectedDate,
              updatedAt: new Date().toISOString(),
            };
            next[idx] = updated;
            changed = true;
          }
        }
      }

      if (changed) {
        saveLocalAttendanceNotifications(next);
        if (user && profileReady && cloudHasRecords && newlyCreated.length > 0) {
          newlyCreated.forEach((n) => {
            void upsertAttendanceNotificationToFirestore(user.uid, n).catch(() => {});
          });
        }
        return next;
      }
      return prev;
    });
  }, [
    autoFollowUpEnabled,
    allStudentSummaries,
    defaultChannel,
    selectedDate,
    lang,
    user,
    profileReady,
    cloudHasRecords,
  ]);

  // Helper: persist a single updated daily class record locally, sync to MDM Tab 2, & save to Firestore
  const commitClassRecord = useCallback(
    (nextRecord: AttendanceDailyRecord) => {
      setRecords((prev) => {
        const idx = prev.findIndex((r) => r.id === nextRecord.id);
        const updated =
          idx >= 0
            ? prev.map((r, i) => (i === idx ? nextRecord : r))
            : [...prev, nextRecord];
        saveLocalAttendanceRecords(updated);
        syncClassRecordsAttendanceToMdm(updated, nextRecord.date, 'manual');
        return updated;
      });

      if (user && profileReady) {
        void saveAttendanceRecordToFirestore(user.uid, nextRecord).catch((err) => {
          setSyncNotice(err instanceof Error ? err.message : 'Cloud save deferred offline.');
        });
      }
    },
    [user, profileReady]
  );

  const handleManualPushToMdm = useCallback(() => {
    const meta = syncClassRecordsAttendanceToMdm(records, selectedDate, 'manual');
    showToast(
      embeddedMode === 'live'
        ? isOr
          ? `${selectedDate} ପାଇଁ ଉପସ୍ଥାନ ସଂରକ୍ଷିତ ହେଲା (${meta.totalPresent} ଜଣ ଉପସ୍ଥିତ)`
          : `Attendance saved for ${selectedDate} (${meta.totalPresent} Present)`
        : isOr
        ? `${selectedDate} ପାଇଁ ${meta.totalPresent} ଜଣ ଉପସ୍ଥିତ ଛାତ୍ର MDM ବିଲ୍ (ଟ୍ୟାବ୍ ୨) ରେ ସିଙ୍କ୍ ହେଲେ!`
        : `Synced ${meta.totalPresent} Present students for ${selectedDate} directly to MDM Bill (Tab 2)!`
    );
  }, [embeddedMode, isOr, records, selectedDate, showToast]);

  // Get or build editable entries for a class on the selected date
  const getEntriesForClassDate = useCallback(
    (cls: OmrClassSection, date: string): AttendanceStudentEntry[] => {
      const recId = makeAttendanceRecordId(cls.id, date);
      const existing = records.find((r) => r.id === recId || (r.classId === cls.id && r.date === date));
      const existingStatusMap = new Map(existing?.entries.map((e) => [e.studentId, e.status]) || []);

      return cls.students.map((stu) => ({
        studentId: stu.id,
        rollNumber: stu.rollNumber,
        studentName: stu.name,
        guardianName: stu.guardianName,
        status: existingStatusMap.get(stu.id) ?? 'PRESENT',
      }));
    },
    [records]
  );

  // Toggle single student status on selectedDate -> triggers instant real-time D3 & <75% recalculation
  const handleMarkStudentStatus = (
    cls: OmrClassSection,
    studentId: string,
    status: AttendanceStatus
  ) => {
    const currentEntries = getEntriesForClassDate(cls, selectedDate);
    const updatedEntries = currentEntries.map((entry) =>
      entry.studentId === studentId ? { ...entry, status } : entry
    );
    const nextRecord = buildDailyRecordFromEntries(cls, selectedDate, updatedEntries);
    commitClassRecord(nextRecord);
  };

  // Mark all students in a class as PRESENT for selectedDate
  const handleMarkClassAllStatus = (cls: OmrClassSection, status: AttendanceStatus) => {
    const currentEntries = getEntriesForClassDate(cls, selectedDate);
    const updatedEntries = currentEntries.map((entry) => ({ ...entry, status }));
    const nextRecord = buildDailyRecordFromEntries(cls, selectedDate, updatedEntries);
    commitClassRecord(nextRecord);
    showToast(
      isOr
        ? `${cls.className} (ସେକ୍ସନ୍ ${cls.section}) ସବୁ ଛାତ୍ରଙ୍କୁ ଅପଡେଟ୍ କରାଗଲା`
        : `Updated ${cls.className} · Sec ${cls.section} (${updatedEntries.length} students)`
    );
  };

  // Follow-up notification actions
  const handleUpdateNotificationStatus = (
    notif: AttendanceFollowUpNotification,
    status: 'SENT' | 'ACKNOWLEDGED',
    channelOverride?: AttendanceNotificationChannel
  ) => {
    const channel = channelOverride ?? notif.channel;
    const now = new Date().toISOString();
    setNotifications((prev) => {
      const updated = prev.map((n) =>
        n.id === notif.id ? { ...n, status, channel, updatedAt: now } : n
      );
      saveLocalAttendanceNotifications(updated);
      return updated;
    });

    if (user && profileReady) {
      void updateAttendanceNotificationStatusInFirestore(user.uid, notif.id, status, channel).catch(
        () => {}
      );
    }

    showToast(
      status === 'SENT'
        ? isOr
          ? `${notif.studentName} ଙ୍କ ଅଭିଭାବକଙ୍କୁ ${channel} ସତର୍କତା ପଠାଗଲା`
          : `Dispatched ${channel} follow-up alert for ${notif.studentName}`
        : isOr
        ? `${notif.studentName} ଙ୍କ ଫଲୋ-ଅପ୍ ସମାପ୍ତ ଚିହ୍ନିତ ହେଲା`
        : `Marked ${notif.studentName} follow-up as acknowledged`
    );
  };

  const handleSendAllQueued = () => {
    const queued = filteredNotifications.filter((n) => n.status === 'QUEUED');
    if (queued.length === 0) return;
    const queuedIds = new Set(queued.map((n) => n.id));
    const now = new Date().toISOString();

    setNotifications((prev) => {
      const updated = prev.map((n) =>
        queuedIds.has(n.id)
          ? { ...n, status: 'SENT' as const, channel: defaultChannel, updatedAt: now }
          : n
      );
      saveLocalAttendanceNotifications(updated);
      return updated;
    });

    if (user && profileReady) {
      queued.forEach((n) => {
        void updateAttendanceNotificationStatusInFirestore(
          user.uid,
          n.id,
          'SENT',
          defaultChannel
        ).catch(() => {});
      });
    }

    showToast(
      isOr
        ? `${queued.length} ଜଣ ଅଭିଭାବକଙ୍କୁ ${defaultChannel} ସତର୍କତା ପଠାଗଲା`
        : `Dispatched ${queued.length} queued ${defaultChannel} follow-up alerts`
    );
  };

  const handleQueueManualFollowUp = (stu: StudentAttendanceSummary) => {
    const notif = createAutoNotificationRecord(stu, defaultChannel, selectedDate, lang, 'MANUAL');
    setNotifications((prev) => {
      const updated = [notif, ...prev];
      saveLocalAttendanceNotifications(updated);
      return updated;
    });
    if (user && profileReady) {
      void upsertAttendanceNotificationToFirestore(user.uid, notif).catch(() => {});
    }
    showToast(
      isOr
        ? `${stu.studentName} ଙ୍କ ପାଇଁ ଫଲୋ-ଅପ୍ ସତର୍କତା ଯୋଡ଼ାଗଲା`
        : `Queued follow-up alert for ${stu.studentName}`
    );
  };

  const handleDeleteNotification = (notifId: string) => {
    setNotifications((prev) => {
      const updated = prev.filter((n) => n.id !== notifId);
      saveLocalAttendanceNotifications(updated);
      return updated;
    });
    if (user && profileReady) {
      void deleteAttendanceNotificationFromFirestore(user.uid, notifId).catch(() => {});
    }
  };

  const handleCopyMessage = async (notif: AttendanceFollowUpNotification) => {
    try {
      await navigator.clipboard.writeText(notif.message);
      setCopiedId(notif.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === notif.id ? null : prev)), 2000);
    } catch {
      showToast(isOr ? 'କପି ହୋଇପାରିଲା ନାହିଁ' : 'Could not access clipboard');
    }
  };

  const handleSyncStarterToCloud = async () => {
    if (!user || !profileReady) return;
    setSyncingStarter(true);
    setSyncNotice(null);
    try {
      const seedRecords = records.length > 0 ? records : buildStarterAttendanceRecords(rosters);
      await syncAttendanceSeedBatchToFirestore(
        user.uid,
        seedRecords,
        notifications,
        new Set(),
        new Set()
      );
      setCloudHasRecords(true);
      showToast(
        isOr
          ? 'ସମସ୍ତ ଉପସ୍ଥାନ ତଥ୍ୟ କ୍ଲାଉଡ୍‌ରେ ସୁରକ୍ଷିତ ଭାବେ ସିଙ୍କ୍ ହେଲା'
          : 'Synced attendance history & alerts to your cloud account'
      );
    } catch (err) {
      setSyncNotice(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncingStarter(false);
    }
  };

  // Filtered notifications matching current Grade + Section
  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (gradeFilter !== 'ALL' && n.grade !== gradeFilter) return false;
      if (sectionFilter !== 'ALL' && n.section !== sectionFilter) return false;
      return true;
    });
  }, [notifications, gradeFilter, sectionFilter]);

  const queuedNotifCount = useMemo(
    () => filteredNotifications.filter((n) => n.status === 'QUEUED').length,
    [filteredNotifications]
  );

  const handleSelectSectionFromChart = useCallback((grade: string, section: string) => {
    setGradeFilter((prevGrade) => {
      if (prevGrade === grade) {
        setSectionFilter((prevSec) => {
          if (prevSec === section) {
            return 'ALL';
          }
          return section;
        });
        return prevGrade === grade && sectionFilter === section ? 'ALL' : grade;
      }
      setSectionFilter(section);
      return grade;
    });
  }, [sectionFilter]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const activeClassRoster = selectedClassId
    ? rosters.find((cls) => cls.id === selectedClassId) ?? null
    : null;

  if (embeddedMode === 'live') {
    const sortedSchoolClasses = [...rosters].sort((a, b) =>
      `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
        numeric: true,
      })
    );

    return (
      <div className="space-y-4">
        {/* Clean Date & Holiday Mode Strip (Holiday Mode at the start) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={isSelectedDateHoliday}
            onClick={handleToggleHolidayMode}
            className={`inline-flex items-center justify-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition-colors cursor-pointer min-h-[44px] shrink-0 ${
              isSelectedDateHoliday
                ? 'bg-amber-500 text-slate-950 border-amber-600'
                : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>
              {isSelectedDateHoliday
                ? isOr
                  ? 'ଛୁଟି ଦିନ: ଚାଲୁ (Holiday ON)'
                  : 'Holiday Mode: ON'
                : isOr
                ? 'ଛୁଟି ଦିନ (Holiday)'
                : 'Holiday Mode'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 w-11 h-11 shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              max={getTodayIsoDate()}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Select attendance date"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[44px]"
            />
            <button
              type="button"
              aria-label="Next day"
              disabled={selectedDate >= getTodayIsoDate()}
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 w-11 h-11 shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {selectedDate !== getTodayIsoDate() && (
              <button
                type="button"
                onClick={() => setSelectedDate(getTodayIsoDate())}
                className="rounded-xl border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                {isOr ? 'ଆଜି' : 'Today'}
              </button>
            )}
          </div>
        </section>

        {actionToast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900">
            {actionToast}
          </div>
        )}

        {/* Holiday Disabled State */}
        {isSelectedDateHoliday ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-2">
            <p className="text-base font-extrabold text-amber-950">
              {isOr
                ? `${selectedDate} ଛୁଟି ଦିନ — ଉପସ୍ଥାନ ବନ୍ଦ`
                : `Holiday on ${selectedDate} — Attendance Disabled`}
            </p>
            <p className="text-xs text-amber-900">
              {isOr
                ? 'MDM ସହିତ ସିଙ୍କ୍ ହୋଇଛି। ଉପସ୍ଥାନ ଭରିବା ପାଇଁ Holiday Mode ବନ୍ଦ କରନ୍ତୁ।'
                : 'Synced with MDM. Turn off Holiday Mode above to record attendance.'}
            </p>
          </section>
        ) : !activeClassRoster ? (
          /* School Setup Synced Class Cards Grid */
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                {isOr ? 'ଶ୍ରେଣୀ ବାଛନ୍ତୁ' : 'Select Class'}
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500">
                {sortedSchoolClasses.length} {isOr ? 'ଶ୍ରେଣୀ' : 'classes'}
              </span>
            </div>

            {sortedSchoolClasses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                {isOr
                  ? 'କୌଣସି ଶ୍ରେଣୀ ମିଳିଲା ନାହିଁ।'
                  : 'No classes configured in School Setup yet.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sortedSchoolClasses.map((cls) => {
                  const existingRec = records.find(
                    (r) => r.date === selectedDate && r.classId === cls.id
                  );
                  const presentTotal = existingRec
                    ? existingRec.presentCount + existingRec.lateCount
                    : 0;
                  const absentTotal = existingRec ? existingRec.absentCount : 0;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setSearchQuery('');
                      }}
                      className="text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50 hover:border-emerald-300 transition-colors p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-base font-extrabold text-slate-950 truncate">
                          {cls.className}
                          {cls.section ? ` - ${cls.section}` : ''}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                          {cls.students.length} {isOr ? 'ଛାତ୍ର' : 'students'}
                        </p>
                      </div>

                      <div className="text-right font-mono-tabular shrink-0">
                        {existingRec ? (
                          <div className="text-xs space-y-0.5">
                            <p className="font-extrabold text-emerald-700">
                              {presentTotal} P
                            </p>
                            <p className="font-bold text-rose-600">{absentTotal} A</p>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-slate-400">
                            {isOr ? 'ବାକି' : 'Mark'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* Selected Class Student List: Present & Absent Only */
          (() => {
            const entries = getEntriesForClassDate(activeClassRoster, selectedDate);
            const visibleEntries = normalizedSearch
              ? entries.filter(
                  (e) =>
                    e.studentName.toLowerCase().includes(normalizedSearch) ||
                    e.rollNumber.toLowerCase().includes(normalizedSearch)
                )
              : entries;
            const classRec = buildDailyRecordFromEntries(
              activeClassRoster,
              selectedDate,
              entries
            );

            return (
              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassId(null);
                        setSearchQuery('');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px] shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>{isOr ? 'ଶ୍ରେଣୀ' : 'Classes'}</span>
                    </button>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                        {activeClassRoster.className}
                        {activeClassRoster.section ? ` - ${activeClassRoster.section}` : ''}
                      </h3>
                      <p className="text-xs font-mono-tabular text-slate-600">
                        <span className="font-bold text-emerald-700">
                          {classRec.presentCount + classRec.lateCount} {isOr ? 'ଉପସ୍ଥିତ' : 'Present'}
                        </span>
                        {' · '}
                        <span className="font-bold text-rose-600">
                          {classRec.absentCount} {isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-52">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={isOr ? 'ନାମ / ରୋଲ୍...' : 'Search student...'}
                        className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 min-h-[40px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkClassAllStatus(activeClassRoster, 'PRESENT')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px] whitespace-nowrap"
                    >
                      <CheckCheck className="w-4 h-4 shrink-0" />
                      <span>{isOr ? 'ସମସ୍ତେ ଉପସ୍ଥିତ' : 'All Present'}</span>
                    </button>
                  </div>
                </div>

                {visibleEntries.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {isOr ? 'କୌଣସି ଛାତ୍ର ମିଳିଲେ ନାହିଁ।' : 'No students found in this class.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {visibleEntries.map((entry) => {
                      const isPresent =
                        entry.status === 'PRESENT' || entry.status === 'LATE';
                      const isAbsent = entry.status === 'ABSENT';

                      return (
                        <div
                          key={entry.studentId}
                          className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 text-xs font-mono-tabular font-bold text-slate-500 shrink-0">
                              {entry.rollNumber}
                            </span>
                            <span className="text-sm font-semibold text-slate-950 truncate">
                              {entry.studentName}
                            </span>
                          </div>

                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-pressed={isPresent}
                              onClick={() =>
                                handleMarkStudentStatus(
                                  activeClassRoster,
                                  entry.studentId,
                                  'PRESENT'
                                )
                              }
                              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                                isPresent
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                              }`}
                            >
                              {isOr ? 'ଉପସ୍ଥିତ' : 'Present'}
                            </button>
                            <button
                              type="button"
                              aria-pressed={isAbsent}
                              onClick={() =>
                                handleMarkStudentStatus(
                                  activeClassRoster,
                                  entry.studentId,
                                  'ABSENT'
                                )
                              }
                              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                                isAbsent
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white border-slate-300 text-slate-700 hover:bg-rose-50'
                              }`}
                            >
                              {isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* TOP HEADER & FILTERS (Standalone Full Analytics Mode) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              {activeWorkspaceMode === 'scanner' ? (
                <ScanLine className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : (
                <UserCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
              <span>
                {activeWorkspaceMode === 'scanner'
                  ? isOr
                    ? 'ଖାତା ସ୍କାନ୍ (Register OCR) — ଅଫଲାଇନ୍ 7/30-ଦିନ ରେଜିଷ୍ଟର୍'
                    : 'Register OCR Scan — Offline Handwritten Register'
                  : isOr
                  ? 'ଅନଲାଇନ୍ ଛାତ୍ର ଉପସ୍ଥାନ'
                  : 'Online Attendance of Students'}
              </span>
            </h3>
            {!embeddedMode && (
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {activeWorkspaceMode === 'scanner'
                  ? isOr
                    ? 'ହସ୍ତଲିଖିତ ଉପସ୍ଥାନ ଖାତା ଫଟୋରୁ ସ୍କାନ୍ କରି ସିଧାସଳଖ ଦୈନିକ ଉପସ୍ଥାନ ଓ PM POSHAN (MDM) ବିଲ୍ ଅପଡେଟ୍ କରନ୍ତୁ।'
                    : 'Scan handwritten attendance registers to auto-update the shared daily attendance count and PM POSHAN (MDM) bill.'
                  : isOr
                  ? 'ଶ୍ରେଣୀ-ଭିତ୍ତିକ ଉପସ୍ଥିତ / ଅନୁପସ୍ଥିତ / ଛୁଟି ଚିହ୍ନଟ କରନ୍ତୁ — ପ୍ରତ୍ୟେକ ପରିବର୍ତ୍ତନ ସ୍ୱୟଂଚାଳିତ ଭାବେ MDM ବିଲ୍ (ଟ୍ୟାବ୍ ୨) ରେ ସିଙ୍କ୍ ହେବ।'
                  : 'Mark class-wise Present / Absent / Leave manually — every change automatically syncs to the shared daily count and MDM Bill.'}
              </p>
            )}
          </div>

          {/* Auth, MDM Sync & Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {activeWorkspaceMode === 'live' && !embeddedMode && (
              <button
                type="button"
                onClick={handleManualPushToMdm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
              >
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isOr ? 'MDM ବିଲ୍‌ରେ ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sync Count to MDM Bill'}
                </span>
              </button>
            )}

            {user ? (
              <>
                <div className="text-xs text-slate-600 mr-1 flex items-center gap-1.5 font-medium">
                  {isOnline ? (
                    <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span className="truncate max-w-[140px] font-semibold text-slate-800">
                    {user.displayName || user.email}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span>
                    {!isOnline
                      ? isOr
                        ? 'ଅଫଲାଇନ୍'
                        : 'Offline'
                      : cloudSynced && cloudHasRecords
                      ? isOr
                        ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍'
                        : 'Cloud Synced'
                      : isOr
                      ? 'ସ୍ଥାନୀୟ'
                      : 'Local'}
                  </span>
                </div>

                {!cloudHasRecords && cloudSynced && (
                  <button
                    type="button"
                    disabled={syncingStarter}
                    onClick={() => void handleSyncStarterToCloud()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                  >
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {syncingStarter
                        ? isOr
                          ? 'ସିଙ୍କ୍ ହେଉଛି...'
                          : 'Syncing...'
                        : isOr
                        ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍'
                        : 'Sync Cloud'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-semibold cursor-pointer min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ସାଇନ୍ ଆଉଟ୍' : 'Sign Out'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signIn()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {signingIn
                    ? isOr
                      ? 'ସାଇନ୍ ଇନ୍...'
                      : 'Signing in...'
                    : isOr
                    ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍'
                    : 'Cloud Sync'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                exportAttendanceExcel({
                  records: windowRecords,
                  studentSummaries,
                  notifications: filteredNotifications,
                  selectedDate,
                  gradeFilter,
                  sectionFilter,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ଏକ୍ସେଲ୍' : 'Export Excel'}</span>
            </button>
          </div>
        </div>

        {/* FILTER TOOLBAR: DATE · TREND WINDOW · GRADE · SECTION */}
        <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {/* Date Picker with Prev / Today / Next */}
          <div className="lg:col-span-4 space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ତାରିଖ ବାଛନ୍ତୁ' : 'Attendance Date'}
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 w-11 h-11 shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={selectedDate}
                  max={getTodayIsoDate()}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  aria-label="Select attendance date"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[44px]"
                />
              </div>
              <button
                type="button"
                aria-label="Next day"
                disabled={selectedDate >= getTodayIsoDate()}
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 w-11 h-11 shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedDate !== getTodayIsoDate() && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(getTodayIsoDate())}
                  className="rounded-xl border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
                >
                  {isOr ? 'ଆଜି' : 'Today'}
                </button>
              )}
            </div>
          </div>

          {/* Grade Filter */}
          <div className="lg:col-span-3 space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ଶ୍ରେଣୀ (Grade)' : 'Grade / Class'}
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

          {/* Section Filter */}
          <div className="lg:col-span-2 space-y-1">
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

          {/* Rolling Trend Range Selector */}
          <div className="lg:col-span-3 space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ଧାରା ଅବଧି (Trend)' : 'Trend Window'}
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 min-h-[44px]">
              {([7, 14, 30] as const).map((days) => {
                const active = windowDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setWindowDays(days)}
                    className={`rounded-lg text-xs font-bold font-mono-tabular transition-colors cursor-pointer min-h-[34px] ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {days}D
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {(syncNotice || actionToast) && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-3 ${
              syncNotice
                ? 'bg-amber-50 border border-amber-200 text-amber-900'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
            }`}
          >
            <span>{syncNotice || actionToast}</span>
            <div className="flex items-center gap-2">
              {!syncNotice && onOpenMdmToday && !embeddedMode && (
                <button
                  type="button"
                  onClick={onOpenMdmToday}
                  className="text-xs font-extrabold underline cursor-pointer"
                >
                  {isOr ? 'MDM ଟ୍ୟାବ୍ ୨ ଦେଖନ୍ତୁ' : 'View MDM Tab 2'}
                </button>
              )}
              {syncNotice && (
                <button
                  type="button"
                  onClick={() => setSyncNotice(null)}
                  className="text-xs font-bold underline cursor-pointer"
                >
                  {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* STANDALONE 2-MODE SWITCHER (Only shown if SmartAttendance is rendered standalone outside Unified Hub) */}
        {!embeddedMode && (
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  {
                    id: 'live' as SmartAttendanceWorkspaceMode,
                    icon: Users,
                    label: isOr
                      ? 'ଅନଲାଇନ୍ ଛାତ୍ର ଉପସ୍ଥାନ (Present / Absent / Leave)'
                      : 'Online Attendance of Students (Present / Absent / Leave)',
                  },
                  {
                    id: 'scanner' as SmartAttendanceWorkspaceMode,
                    icon: ScanLine,
                    label: isOr
                      ? 'ଖାତା ସ୍କାନ୍ (Register OCR)'
                      : 'Register OCR Scan (AI Vision)',
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeWorkspaceMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWorkspaceMode(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] border transition-colors ${
                      active
                        ? 'bg-slate-950 text-white border-slate-950'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {onOpenParentAlerts && flaggedStudents.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenParentAlerts()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px] whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isOr
                    ? `SMS/WhatsApp ଅଭିଭାବକ ସତର୍କତା (${flaggedStudents.length})`
                    : `Send Parent Alerts (${flaggedStudents.length} <75%)`}
                </span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* MODE 2: OFFLINE 7-DAY / 30-DAY / 1-DAY REGISTER SCANNER & OCR */}
      {activeWorkspaceMode === 'scanner' && (
        <OfflineRegisterScannerPanel
          lang={lang}
          selectedDate={selectedDate}
          isOnline={isOnline}
          rosters={rosters}
          omrExams={omrExams}
          omrResults={omrResults}
          subjectiveKeys={subjectiveKeys}
          subjectiveEvals={subjectiveEvals}
          onCommitScan={handleCommitRegisterScan}
          onCommitMultiDayScan={handleCommitMultiDayScan}
          onOpenAnalytics={onOpenAnalytics}
        />
      )}

      {/* MODE 1: LIVE ONLINE MARKING, D3 ATTENDANCE TRENDS & <75% FLAGS */}
      {activeWorkspaceMode === 'live' && (
        <>
      {/* 4-COLUMN KPI SUMMARY STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ବଛା ତାରିଖ ଉପସ୍ଥାନ' : 'Selected Date Rate'}
          </p>
          <p
            className={`text-2xl sm:text-3xl font-extrabold font-mono-tabular mt-1 ${
              selectedDateTotals.totalStudents === 0
                ? 'text-slate-400'
                : selectedDateTotals.attendanceRate < LOW_ATTENDANCE_THRESHOLD
                ? 'text-rose-600'
                : selectedDateTotals.attendanceRate < 85
                ? 'text-amber-600'
                : 'text-emerald-700'
            }`}
          >
            {selectedDateTotals.totalStudents > 0
              ? `${selectedDateTotals.attendanceRate.toFixed(1)}%`
              : '--'}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {formatLongDateLabel(selectedDate, lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ଉପସ୍ଥିତ / ମୋଟ ଛାତ୍ର' : 'Attended Today'}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-slate-900 mt-1">
            {selectedDateTotals.attended}
            <span className="text-base font-semibold text-slate-400">
              {' '}
              / {selectedDateTotals.totalStudents}
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            {selectedDateTotals.absentCount} {isOr ? 'ଅନୁପସ୍ଥିତ' : 'absent'} ·{' '}
            {selectedDateTotals.lateCount} {isOr ? 'ବିଳମ୍ବ' : 'late'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? `${windowDays} ଦିନ ହାରାହାରି` : `${windowDays}-Day Rolling Avg`}
          </p>
          <p
            className={`text-2xl sm:text-3xl font-extrabold font-mono-tabular mt-1 ${
              rollingAverageRate < LOW_ATTENDANCE_THRESHOLD
                ? 'text-rose-600'
                : rollingAverageRate < 85
                ? 'text-amber-600'
                : 'text-emerald-700'
            }`}
          >
            {dailyTrendSeries.length > 0 ? `${rollingAverageRate.toFixed(1)}%` : '--'}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            {dailyTrendSeries.length} {isOr ? 'ବିଦ୍ୟାଳୟ ଦିବସ' : 'school days tracked'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActivePanel('followups')}
          className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
            flaggedStudents.length > 0
              ? 'border-rose-300 bg-rose-50/70 hover:bg-rose-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-semibold text-rose-800 flex items-center justify-between gap-1">
            <span>{isOr ? '75% ରୁ କମ୍ (ସତର୍କତା)' : 'Flagged Below 75%'}</span>
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-rose-700 mt-1">
            {flaggedStudents.length}
          </p>
          <p className="text-xs text-rose-800/80 mt-1 font-medium">
            {queuedNotifCount > 0
              ? isOr
                ? `${queuedNotifCount} ଟି ଅଟୋ-ସତର୍କତା ପଠାଇବାକୁ ବାକି`
                : `${queuedNotifCount} auto-alerts queued · View`
              : isOr
              ? 'ଫଲୋ-ଅପ୍ କେନ୍ଦ୍ର ଦେଖନ୍ତୁ'
              : 'Open follow-up center'}
          </p>
        </button>
      </section>

      {/* REAL-TIME D3 CHARTS GRID */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Primary D3 Multi-Day Attendance Trend Chart */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {isOr ? 'ରିଅଲ୍-ଟାଇମ୍ ଉପସ୍ଥାନ ଧାରା (D3)' : 'Real-Time Attendance Trend'}
              </h3>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଯେକୌଣସି ତାରିଖ ବିନ୍ଦୁରେ କ୍ଲିକ୍ କରି ସେହି ଦିନର ରୋଲ୍ କଲ୍ ଦେଖନ୍ତୁ · ଲାଲ୍ ରେଖା = 75% ସୀମା'
                  : 'Click any date point to inspect roll call · Dashed red line marks the 75% alert threshold'}
              </p>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-slate-500">
              {gradeFilter === 'ALL' ? (isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ' : 'All Grades') : gradeFilter} ·{' '}
              {sectionFilter === 'ALL'
                ? isOr
                  ? 'ସମସ୍ତ ସେକ୍ସନ୍'
                  : 'All Sections'
                : `Sec ${sectionFilter}`}
            </span>
          </div>

          <AttendanceTrendD3Chart
            data={dailyTrendSeries}
            selectedDate={selectedDate}
            threshold={LOW_ATTENDANCE_THRESHOLD}
            lang={lang}
            onSelectDate={(iso) => setSelectedDate(iso)}
          />
        </div>

        {/* Right Column: Selected Date D3 Donut + Grade/Section D3 Bar Breakdown */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {isOr ? 'ବଛା ଦିନର ବିଭାଜନ' : 'Selected Date Breakdown'}
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500">{selectedDate}</span>
            </div>
            <AttendanceStatusDonutD3Chart
              presentCount={selectedDateTotals.presentCount}
              lateCount={selectedDateTotals.lateCount}
              excusedCount={selectedDateTotals.excusedCount}
              absentCount={selectedDateTotals.absentCount}
              attendanceRate={selectedDateTotals.attendanceRate}
              threshold={LOW_ATTENDANCE_THRESHOLD}
              lang={lang}
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {isOr ? 'ଶ୍ରେଣୀ ଓ ସେକ୍ସନ୍ ତୁଳନା' : 'By Grade & Section'}
              </h3>
              <span className="text-[11px] text-slate-500">
                {isOr ? 'ଫିଲ୍ଟର୍ ପାଇଁ କ୍ଲିକ୍ କରନ୍ତୁ' : 'Click bar to filter'}
              </span>
            </div>
            <AttendanceBreakdownD3Chart
              data={sectionBreakdownSeries}
              activeGrade={gradeFilter}
              activeSection={sectionFilter}
              threshold={LOW_ATTENDANCE_THRESHOLD}
              lang={lang}
              onSelectClass={handleSelectSectionFromChart}
            />
          </div>
        </div>
      </section>

      {/* OPERATIONAL SWITCHER: DAILY ROLL CALL vs. LOW ATTENDANCE (<75%) AUTO FOLLOW-UP */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePanel('rollcall')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[44px] transition-colors ${
                activePanel === 'rollcall'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଦୈନିକ ରୋଲ୍ କଲ୍' : 'Daily Roll Call'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel('followups')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[44px] transition-colors ${
                activePanel === 'followups'
                  ? 'bg-rose-700 text-white'
                  : 'bg-white border border-rose-300 text-rose-800 hover:bg-rose-50'
              }`}
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? `<75% ଫଲୋ-ଅପ୍ (${flaggedStudents.length})`
                  : `<75% Follow-Ups (${flaggedStudents.length})`}
              </span>
            </button>
          </div>

          {activePanel === 'rollcall' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isOr ? 'ନାମ କିମ୍ବା ରୋଲ୍ ଖୋଜନ୍ତୁ...' : 'Search student or roll...'}
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 min-h-[42px]"
              />
            </div>
          )}
        </div>

        {/* PANEL A: INTERACTIVE DAILY ROLL CALL SHEET */}
        {activePanel === 'rollcall' && (
          <div className="divide-y divide-slate-200">
            {filteredClasses.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isOr
                  ? 'ଏହି ଫିଲ୍ଟର୍ ପାଇଁ କୌଣସି ଶ୍ରେଣୀ ରୋଷ୍ଟର୍ ମିଳିଲା ନାହିଁ।'
                  : 'No class rosters match the active grade and section filter.'}
              </div>
            ) : (
              filteredClasses.map((cls) => {
                const entries = getEntriesForClassDate(cls, selectedDate);
                const visibleEntries = normalizedSearch
                  ? entries.filter(
                      (e) =>
                        e.studentName.toLowerCase().includes(normalizedSearch) ||
                        e.rollNumber.toLowerCase().includes(normalizedSearch)
                    )
                  : entries;

                const classRec = buildDailyRecordFromEntries(cls, selectedDate, entries);

                return (
                  <div key={cls.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">
                          {cls.className} · {isOr ? `ସେକ୍ସନ୍ ${cls.section}` : `Section ${cls.section}`}
                        </h4>
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          {classRec.presentCount + classRec.lateCount}/{classRec.totalStudents}{' '}
                          {isOr ? 'ଉପସ୍ଥିତ' : 'attended'} ({classRec.attendanceRate.toFixed(1)}%) ·{' '}
                          {selectedDate}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleMarkClassAllStatus(cls, 'PRESENT')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                        >
                          <CheckCheck className="w-4 h-4 shrink-0" />
                          <span>{isOr ? 'ସମସ୍ତଙ୍କୁ ଉପସ୍ଥିତ' : 'Mark All Present'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            <th className="py-2 pr-3 w-16">{isOr ? 'ରୋଲ୍' : 'Roll'}</th>
                            <th className="py-2 pr-3">{isOr ? 'ଛାତ୍ର / ଛାତ୍ରୀ' : 'Student'}</th>
                            <th className="py-2 pr-3 text-right w-28">
                              {isOr ? `${windowDays}D ହାର` : `${windowDays}D Rate`}
                            </th>
                            <th className="py-2 text-right min-w-[208px]">
                              {isOr ? 'ଆଜିର ସ୍ଥିତି' : 'Mark Status'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {visibleEntries.map((entry) => {
                            const stuSummary = summaryByStudentKey.get(
                              `${cls.id}::${entry.studentId}`
                            );
                            const pct = stuSummary?.attendancePercent ?? 100;
                            const isAtRisk = stuSummary?.isLowAttendance ?? false;

                            return (
                              <tr
                                key={entry.studentId}
                                className={isAtRisk ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}
                              >
                                <td className="py-3 pr-3 font-mono-tabular font-bold text-slate-700">
                                  {entry.rollNumber}
                                </td>
                                <td className="py-3 pr-3">
                                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                                    <span>{entry.studentName}</span>
                                    {isAtRisk && (
                                      <span className="text-[11px] font-bold text-rose-700 inline-flex items-center gap-1">
                                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                        {isOr ? '75% ରୁ କମ୍' : '<75% Flag'}
                                      </span>
                                    )}
                                  </div>
                                  {(() => {
                                    const rosterStu = cls.students.find((s) => s.id === entry.studentId);
                                    const contact = rosterStu?.parentContact;
                                    if (!entry.guardianName && !contact) return null;
                                    return (
                                      <p className="text-xs text-slate-500 font-mono-tabular">
                                        {entry.guardianName ? `${isOr ? 'ଅଭିଭାବକ:' : 'Parent:'} ${entry.guardianName}` : ''}
                                        {entry.guardianName && contact ? ' · ' : ''}
                                        {contact || ''}
                                      </p>
                                    );
                                  })()}
                                </td>
                                <td className="py-3 pr-3 text-right font-mono-tabular">
                                  <span
                                    className={`font-extrabold ${
                                      isAtRisk
                                        ? 'text-rose-700'
                                        : pct < 85
                                        ? 'text-amber-700'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    {pct.toFixed(1)}%
                                  </span>
                                  {stuSummary && (
                                    <span className="block text-[11px] text-slate-500">
                                      {stuSummary.daysPresent}/{stuSummary.totalDays}d
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {STATUS_OPTIONS.map((opt) => {
                                      const active =
                                        entry.status === opt.value ||
                                        (opt.value === 'PRESENT' && entry.status === 'LATE');
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          title={isOr ? opt.labelOr : opt.labelEn}
                                          aria-pressed={active}
                                          onClick={() =>
                                            handleMarkStudentStatus(cls, entry.studentId, opt.value)
                                          }
                                          className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                                            active
                                              ? opt.activeClass
                                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          {isOr ? opt.shortOr : opt.shortEn}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* PANEL B: LOW ATTENDANCE (<75%) FLAG LIST & AUTOMATIC FOLLOW-UP NOTIFICATIONS */}
        {activePanel === 'followups' && (
          <div className="p-4 sm:p-5 space-y-5">
            {/* Auto-Notification Engine Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoFollowUpEnabled}
                  onClick={() => setAutoFollowUpEnabled((v) => !v)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[44px] ${
                    autoFollowUpEnabled
                      ? 'bg-emerald-50 border-emerald-700/40 text-emerald-950'
                      : 'bg-slate-100 border-slate-300 text-slate-600'
                  }`}
                >
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>
                    {autoFollowUpEnabled
                      ? isOr
                        ? 'ଅଟୋ-ଫ୍ଲାଗ୍ (<75%): ଚାଲୁ'
                        : 'Auto-Flag & Queue (<75%): ON'
                      : isOr
                      ? 'ଅଟୋ-ଫ୍ଲାଗ୍ (<75%): ବନ୍ଦ'
                      : 'Auto-Flag & Queue (<75%): OFF'}
                  </span>
                </button>

                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {(['SMS', 'WHATSAPP', 'IN_APP'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setDefaultChannel(ch)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer min-h-[34px] ${
                        defaultChannel === ch
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ch === 'IN_APP' ? 'In-App' : ch}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={queuedNotifCount === 0}
                onClick={handleSendAllQueued}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[44px]"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  {isOr
                    ? `ସମସ୍ତ ${queuedNotifCount} ଟି ସତର୍କତା ପଠାନ୍ତୁ`
                    : `Send All Queued Alerts (${queuedNotifCount})`}
                </span>
              </button>
            </div>

            {/* Flagged Students Under 75% Table */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-bold text-slate-900">
                {isOr
                  ? `75% ରୁ କମ୍ ଉପସ୍ଥାନ ଥିବା ଛାତ୍ରଛାତ୍ରୀ (${flaggedStudents.length})`
                  : `Flagged At-Risk Students Below 75% (${flaggedStudents.length})`}
              </h4>

              {flaggedStudents.length === 0 ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-sm font-semibold text-emerald-900">
                  {isOr
                    ? 'ଏହି ଫିଲ୍ଟର୍ ଅଧୀନରେ ସମସ୍ତ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ଉପସ୍ଥାନ 75% କିମ୍ବା ଅଧିକ ଅଛି।'
                    : 'All students in the selected scope are currently at or above the 75% attendance threshold.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {flaggedStudents.map((stu) => {
                    const existingNotif = filteredNotifications.find(
                      (n) => n.studentId === stu.studentId && n.classId === stu.classId
                    );
                    return (
                      <div
                        key={`${stu.classId}-${stu.studentId}`}
                        className="p-4 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-mono-tabular text-xs font-bold text-slate-500">
                              #{stu.rollNumber}
                            </span>
                            <span className="text-sm sm:text-base font-bold text-slate-900">
                              {stu.studentName}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {stu.grade} · Sec {stu.section}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 font-mono-tabular">
                            <strong className="text-rose-700">
                              {stu.attendancePercent.toFixed(1)}%
                            </strong>{' '}
                            ({stu.daysPresent}/{stu.totalDays} {isOr ? 'ଦିନ' : 'days'}) ·{' '}
                            {stu.daysAbsent} {isOr ? 'ଅନୁପସ୍ଥିତ' : 'absent'}
                            {stu.guardianName ? ` · ${stu.guardianName}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {existingNotif ? (
                            <span
                              className={`text-xs font-bold font-mono-tabular ${
                                existingNotif.status === 'ACKNOWLEDGED'
                                  ? 'text-emerald-700'
                                  : existingNotif.status === 'SENT'
                                  ? 'text-blue-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {existingNotif.triggerMode} · {existingNotif.status} (
                              {existingNotif.channel})
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleQueueManualFollowUp(stu)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                            >
                              <BellRing className="w-3.5 h-3.5 shrink-0" />
                              <span>{isOr ? 'ସତର୍କତା ଯୋଡ଼ନ୍ତୁ' : 'Queue Follow-Up'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Automatic Follow-Up Notification Dispatch Queue & Audit Log */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-bold text-slate-900">
                {isOr
                  ? `ସ୍ୱୟଂଚାଳିତ ଫଲୋ-ଅପ୍ ସୂଚନା ତାଲିକା (${filteredNotifications.length})`
                  : `Automated Follow-Up Notification Queue & Log (${filteredNotifications.length})`}
              </h4>

              {filteredNotifications.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'କୌଣସି ଫଲୋ-ଅପ୍ ସୂଚନା ଏପର୍ଯ୍ୟନ୍ତ ସୃଷ୍ଟି ହୋଇନାହିଁ।'
                    : 'No follow-up notifications have been queued yet.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredNotifications.map((notif) => {
                    const isCopied = copiedId === notif.id;
                    const rawParentPhone = studentParentPhoneMap[notif.studentId] || '';
                    const hasValidPhone = isValidPhoneNumber(rawParentPhone);
                    const normalizedParentPhone = hasValidPhone
                      ? normalizeIndianPhone(rawParentPhone)
                      : '';
                    const stampedMessage = formatAlertMessageWithSender(
                      notif.message,
                      senderIdentity
                    );
                    const whatsappHref = hasValidPhone
                      ? buildWhatsAppHandoffUrl(normalizedParentPhone, stampedMessage)
                      : '';
                    const usesWhatsApp =
                      defaultChannel === 'WHATSAPP' || notif.channel === 'WHATSAPP';

                    return (
                      <div key={notif.id} className="p-4 bg-white space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                              <span className="font-bold text-slate-900">{notif.studentName}</span>
                              <span className="text-xs font-mono-tabular text-slate-500">
                                #{notif.rollNumber} · {notif.grade} Sec {notif.section}
                              </span>
                              <span className="text-xs font-mono-tabular font-bold text-rose-700">
                                {notif.attendancePercent.toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {notif.triggerMode === 'AUTO'
                                ? isOr
                                  ? 'ଅଟୋ-ଟ୍ରିଗର୍ (<75%)'
                                  : 'Auto-Triggered (<75%)'
                                : isOr
                                ? 'ମାନୁଆଲ୍ ଫଲୋ-ଅପ୍'
                                : 'Manual Follow-Up'}{' '}
                              · {notif.channel} · {notif.triggeredDate}
                              {normalizedParentPhone ? ` · ${normalizedParentPhone}` : ''} ·{' '}
                              <span
                                className={
                                  notif.status === 'ACKNOWLEDGED'
                                    ? 'text-emerald-700 font-bold'
                                    : notif.status === 'SENT'
                                    ? 'text-blue-700 font-bold'
                                    : 'text-amber-700 font-bold'
                                }
                              >
                                {notif.status}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {notif.status === 'QUEUED' &&
                              (usesWhatsApp && whatsappHref ? (
                                <a
                                  href={whatsappHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() =>
                                    handleUpdateNotificationStatus(notif, 'SENT', 'WHATSAPP')
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                                >
                                  <Send className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {isOr ? 'ସତର୍କତା ପଠାନ୍ତୁ (WhatsApp)' : 'Send Alert (WhatsApp)'}
                                  </span>
                                  <ExternalLink className="w-3 h-3 shrink-0 opacity-90" />
                                </a>
                              ) : usesWhatsApp && !hasValidPhone && onOpenParentAlerts ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenParentAlerts(notif.studentId)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                                >
                                  <Send className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {isOr ? 'ଫୋନ୍ ଯୋଡ଼ି WhatsApp ପଠାନ୍ତୁ' : 'Add Phone & Send'}
                                  </span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateNotificationStatus(notif, 'SENT', defaultChannel)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                                >
                                  <Send className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isOr ? 'ସତର୍କତା ପଠାନ୍ତୁ' : 'Send Alert'}</span>
                                </button>
                              ))}

                            {notif.status !== 'QUEUED' && whatsappHref && (
                              <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={isOr ? 'WhatsApp ରେ ପୁନଃଖୋଲନ୍ତୁ' : 'Open again in WhatsApp'}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2.5 py-2 text-xs font-bold min-h-[38px]"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span>WhatsApp</span>
                              </a>
                            )}

                            {notif.status === 'SENT' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateNotificationStatus(notif, 'ACKNOWLEDGED')
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>{isOr ? 'ଅଭିଭାବକ ପ୍ରତିକ୍ରିୟା' : 'Mark Acknowledged'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(notif)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-semibold cursor-pointer min-h-[38px]"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>
                                {isCopied
                                  ? isOr
                                    ? 'କପି ହେଲା'
                                    : 'Copied'
                                  : isOr
                                  ? 'ସନ୍ଦେଶ କପି'
                                  : 'Copy'}
                              </span>
                            </button>

                            <button
                              type="button"
                              aria-label="Delete notification"
                              onClick={() => handleDeleteNotification(notif.id)}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-500 hover:text-rose-700 w-9 h-9 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 rounded-xl px-3.5 py-2.5 leading-relaxed">
                          {notif.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
