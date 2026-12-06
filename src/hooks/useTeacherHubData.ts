import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AttendanceDailyRecord,
  AttendanceStudentEntry,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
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
  loadLocalAttendanceRecords,
  saveLocalAttendanceRecords,
} from '../utils/attendanceStore';
import {
  saveAttendanceRecordToFirestore,
  subscribeTeacherAttendanceRecords,
} from '../utils/attendanceFirestoreService';
import type { OfflineRegisterScanResult } from '../utils/offlineRegisterScanner';
import type { MultiDayRegisterScanResult } from '../utils/multiDayRegisterScanner';
import {
  buildUnifiedStudentRiskProfiles,
  loadLocalAssessmentTopicTags,
  loadLocalHomeworkChecklists,
  loadLocalInterventionPlans,
  loadLocalOmrBatchRecords,
  loadLocalRegisterScanLogs,
  saveLocalAssessmentTopicTags,
  saveLocalHomeworkChecklists,
  saveLocalInterventionPlans,
  saveLocalRegisterScanLogs,
  type AssessmentTopicTag,
  type HomeworkChecklistRecord,
  type InterventionActionPlan,
  type RegisterScanLog,
} from '../utils/earlyInterventionEngine';
import {
  deleteAssessmentTopicTagFromFirestore,
  deleteHomeworkChecklistFromFirestore,
  saveAssessmentTopicTagToFirestore,
  saveHomeworkChecklistToFirestore,
  saveRegisterScanLogToFirestore,
  subscribeTeacherAssessmentTopicTags,
  subscribeTeacherHomeworkChecklists,
  subscribeTeacherInterventionActions,
  subscribeTeacherRegisterScanLogs,
  upsertInterventionActionToFirestore,
} from '../utils/earlyInterventionFirestoreService';
import {
  deleteParentAlertLogFromFirestore,
  loadAlertSenderIdentity,
  loadLocalParentAlertLogs,
  loadStudentParentContacts,
  saveAlertSenderIdentity,
  saveLocalParentAlertLogs,
  saveStudentParentContacts,
  subscribeTeacherParentAlertLogs,
  upsertParentAlertLogToFirestore,
  type AlertSenderIdentity,
  type ParentAlertLogRecord,
  type StudentParentContact,
} from '../utils/alertMessagingService';

/**
 * Deduplicates Master Class Rosters so no duplicate student profiles exist across modules.
 */
function deduplicateRosters(rosters: OmrClassSection[]): OmrClassSection[] {
  const seenClassIds = new Set<string>();
  const clean: OmrClassSection[] = [];
  for (const r of rosters) {
    if (seenClassIds.has(r.id)) continue;
    seenClassIds.add(r.id);
    const seenStudentIds = new Set<string>();
    const seenRolls = new Set<string>();
    const uniqueStudents = r.students.filter((st) => {
      const rollKey = st.rollNumber.replace(/\D/g, '') || st.rollNumber.trim().toLowerCase();
      if (seenStudentIds.has(st.id) || (rollKey && seenRolls.has(rollKey))) {
        return false;
      }
      seenStudentIds.add(st.id);
      if (rollKey) seenRolls.add(rollKey);
      return true;
    });
    clean.push({ ...r, students: uniqueStudents });
  }
  return clean;
}

export function useTeacherHubData(excludedAssessmentKeys?: Set<string>) {
  const { user, authReady, profileReady, isOnline } = useFirebaseAuth();
  const { rosters: sharedRosters, updateRosters } = useSharedClassRosters();

  const rosters = useMemo(() => deduplicateRosters(sharedRosters), [sharedRosters]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceDailyRecord[]>(() =>
    loadLocalAttendanceRecords(sharedRosters)
  );
  const [omrExams, setOmrExams] = useState<OmrExam[]>(() =>
    loadLocalOmrExams(sharedRosters)
  );
  const [omrResults, setOmrResults] = useState<OmrBatchRecord[]>(() => loadLocalOmrBatchRecords());
  const [subjectiveKeys] = useState(() => loadSavedSubjectiveAnswerKeysSync());
  const [subjectiveEvals, setSubjectiveEvals] = useState<SubjectiveEvaluationRecord[]>(() =>
    loadSavedSubjectiveEvaluations()
  );
  const [registerScanLogs, setRegisterScanLogs] = useState<RegisterScanLog[]>(() =>
    loadLocalRegisterScanLogs()
  );
  const [homeworkChecklists, setHomeworkChecklists] = useState<HomeworkChecklistRecord[]>(() =>
    loadLocalHomeworkChecklists()
  );
  const [topicTags, setTopicTags] = useState<AssessmentTopicTag[]>(() =>
    loadLocalAssessmentTopicTags()
  );
  const [interventionPlans, setInterventionPlans] = useState<InterventionActionPlan[]>(() =>
    loadLocalInterventionPlans()
  );
  const [alertLogs, setAlertLogs] = useState<ParentAlertLogRecord[]>(() =>
    loadLocalParentAlertLogs()
  );
  const [senderIdentity, setSenderIdentity] = useState<AlertSenderIdentity>(() =>
    loadAlertSenderIdentity()
  );
  const [localParentContacts, setLocalParentContacts] = useState<Record<string, StudentParentContact>>(() =>
    loadStudentParentContacts()
  );

  // Merge Master Roster parentContact directly into parentContacts so Master Roster is Single Source of Truth
  const parentContacts = useMemo<Record<string, StudentParentContact>>(() => {
    const merged: Record<string, StudentParentContact> = { ...localParentContacts };
    for (const cls of rosters) {
      for (const stu of cls.students) {
        const existing = merged[stu.id];
        const rosterPhone = (stu.parentContact || '').trim();
        const rosterGuardian = (stu.guardianName || '').trim();
        if (rosterPhone || rosterGuardian) {
          merged[stu.id] = {
            parentPhone: rosterPhone || existing?.parentPhone || '',
            parentName: rosterGuardian || existing?.parentName || undefined,
          };
        }
      }
    }
    return merged;
  }, [localParentContacts, rosters]);

  // Real-time Firestore subscriptions when signed in
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;

    const unsubs = [
      subscribeTeacherAttendanceRecords(
        user.uid,
        (recs) => {
          if (recs.length > 0) {
            setAttendanceRecords(recs);
            saveLocalAttendanceRecords(recs);
          }
        },
        () => {}
      ),
      subscribeTeacherExams(
        user.uid,
        (ex) => {
          if (ex.length > 0) setOmrExams(ex);
        },
        () => {}
      ),
      subscribeTeacherOmrResults(
        user.uid,
        (res) => {
          if (res.length > 0) setOmrResults(res);
        },
        () => {}
      ),
      subscribeTeacherSubjectiveEvaluations(
        user.uid,
        (ev) => {
          if (ev.length > 0) setSubjectiveEvals(ev);
        },
        () => {}
      ),
      subscribeTeacherRegisterScanLogs(
        user.uid,
        (logs) => {
          if (logs.length > 0) {
            setRegisterScanLogs(logs);
            saveLocalRegisterScanLogs(logs);
          }
        },
        () => {}
      ),
      subscribeTeacherHomeworkChecklists(
        user.uid,
        (chk) => {
          if (chk.length > 0) {
            setHomeworkChecklists(chk);
            saveLocalHomeworkChecklists(chk);
          }
        },
        () => {}
      ),
      subscribeTeacherAssessmentTopicTags(
        user.uid,
        (tags) => {
          if (tags.length > 0) {
            setTopicTags(tags);
            saveLocalAssessmentTopicTags(tags);
          }
        },
        () => {}
      ),
      subscribeTeacherInterventionActions(
        user.uid,
        (plans) => {
          if (plans.length > 0) {
            setInterventionPlans(plans);
            saveLocalInterventionPlans(plans);
          }
        },
        () => {}
      ),
      subscribeTeacherParentAlertLogs(
        user.uid,
        (logs) => {
          if (logs.length > 0) {
            setAlertLogs(logs);
            saveLocalParentAlertLogs(logs);
          }
        },
        () => {}
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, profileReady]);

  // Pre-fill sender name from signed-in teacher profile if still generic
  useEffect(() => {
    if (user?.displayName && senderIdentity.senderName === 'Class Teacher') {
      const next = { ...senderIdentity, senderName: user.displayName };
      setSenderIdentity(next);
      saveAlertSenderIdentity(next);
    }
  }, [user, senderIdentity]);

  const unifiedProfiles = useMemo(
    () =>
      buildUnifiedStudentRiskProfiles({
        rosters,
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
      rosters,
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

  const commitDailyRegisterScan = useCallback(
    async (scan: OfflineRegisterScanResult) => {
      const targetRoster = rosters.find((r) => r.id === scan.context.classId);
      if (targetRoster) {
        const entries: AttendanceStudentEntry[] = scan.rows.map((r) => ({
          studentId: r.studentId,
          rollNumber: r.rollNumber,
          studentName: r.studentName,
          status: r.attendance,
        }));
        const dailyRecord = buildDailyRecordFromEntries(targetRoster, scan.date, entries);
        setAttendanceRecords((prev) => {
          const next = [dailyRecord, ...prev.filter((rec) => rec.id !== dailyRecord.id)];
          saveLocalAttendanceRecords(next);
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
    },
    [rosters, user]
  );

  const commitMultiDayRegisterScan = useCallback(
    async (scan: MultiDayRegisterScanResult) => {
      const targetRoster = rosters.find((r) => r.id === scan.classId);
      if (!targetRoster) return;

      const builtRecords: AttendanceDailyRecord[] = scan.dates.map((isoDate) => {
        const entries: AttendanceStudentEntry[] = scan.rows.map((r) => ({
          studentId: r.studentId,
          rollNumber: r.rollNumber,
          studentName: r.studentName,
          status: r.dayStatuses[isoDate] || 'PRESENT',
        }));
        return buildDailyRecordFromEntries(targetRoster, isoDate, entries);
      });

      const builtIds = new Set(builtRecords.map((r) => r.id));
      setAttendanceRecords((prev) => {
        const next = [...builtRecords, ...prev.filter((rec) => !builtIds.has(rec.id))];
        saveLocalAttendanceRecords(next);
        return next;
      });

      if (user) {
        for (const rec of builtRecords) {
          void saveAttendanceRecordToFirestore(user.uid, rec).catch(() => {});
        }
      }
    },
    [rosters, user]
  );

  const saveHomeworkChecklist = useCallback(
    async (record: HomeworkChecklistRecord) => {
      setHomeworkChecklists((prev) => {
        const next = [record, ...prev.filter((c) => c.id !== record.id)];
        saveLocalHomeworkChecklists(next);
        return next;
      });
      if (user) {
        void saveHomeworkChecklistToFirestore(user.uid, record).catch(() => {});
      }
    },
    [user]
  );

  const deleteHomeworkChecklist = useCallback(
    async (id: string) => {
      setHomeworkChecklists((prev) => {
        const next = prev.filter((c) => c.id !== id);
        saveLocalHomeworkChecklists(next);
        return next;
      });
      if (user) {
        void deleteHomeworkChecklistFromFirestore(user.uid, id).catch(() => {});
      }
    },
    [user]
  );

  const saveTopicTag = useCallback(
    async (tag: AssessmentTopicTag) => {
      setTopicTags((prev) => {
        const next = [
          tag,
          ...prev.filter((t) => t.id !== tag.id && t.assessmentKey !== tag.assessmentKey),
        ];
        saveLocalAssessmentTopicTags(next);
        return next;
      });
      if (user) {
        void saveAssessmentTopicTagToFirestore(user.uid, tag).catch(() => {});
      }
    },
    [user]
  );

  const deleteTopicTag = useCallback(
    async (id: string) => {
      setTopicTags((prev) => {
        const next = prev.filter((t) => t.id !== id);
        saveLocalAssessmentTopicTags(next);
        return next;
      });
      if (user) {
        void deleteAssessmentTopicTagFromFirestore(user.uid, id).catch(() => {});
      }
    },
    [user]
  );

  const saveInterventionPlan = useCallback(
    async (plan: InterventionActionPlan) => {
      setInterventionPlans((prev) => {
        const next = [
          plan,
          ...prev.filter((p) => p.id !== plan.id && p.studentId !== plan.studentId),
        ];
        saveLocalInterventionPlans(next);
        return next;
      });
      if (user) {
        void upsertInterventionActionToFirestore(user.uid, plan).catch(() => {});
      }
    },
    [user]
  );

  const upsertParentAlertLog = useCallback(
    async (log: ParentAlertLogRecord) => {
      setAlertLogs((prev) => {
        const next = [log, ...prev.filter((a) => a.id !== log.id)];
        saveLocalParentAlertLogs(next);
        return next;
      });
      if (user) {
        void upsertParentAlertLogToFirestore(user.uid, log).catch(() => {});
      }
    },
    [user]
  );

  const deleteParentAlertLog = useCallback(
    async (alertId: string) => {
      setAlertLogs((prev) => {
        const next = prev.filter((a) => a.id !== alertId);
        saveLocalParentAlertLogs(next);
        return next;
      });
      if (user) {
        void deleteParentAlertLogFromFirestore(user.uid, alertId).catch(() => {});
      }
    },
    [user]
  );

  const updateSenderIdentity = useCallback((next: AlertSenderIdentity) => {
    setSenderIdentity(next);
    saveAlertSenderIdentity(next);
  }, []);

  const updateStudentParentContact = useCallback(
    (studentId: string, contact: StudentParentContact) => {
      setLocalParentContacts((prev) => {
        const next = { ...prev, [studentId]: contact };
        saveStudentParentContacts(next);
        return next;
      });

      // Also write back directly into the Shared Master Student Roster (Single Source of Truth)
      const cleanPhone = (contact.parentPhone || '').trim().slice(0, 24);
      const cleanGuardian = (contact.parentName || '').trim().slice(0, 120);
      let changed = false;
      const nextRosters = sharedRosters.map((cls) => {
        if (!cls.students.some((s) => s.id === studentId)) return cls;
        changed = true;
        return {
          ...cls,
          updatedAt: new Date().toISOString(),
          students: cls.students.map((s) =>
            s.id === studentId
              ? {
                  ...s,
                  parentContact: cleanPhone || undefined,
                  guardianName: cleanGuardian || s.guardianName,
                }
              : s
          ),
        };
      });
      if (changed) {
        updateRosters(nextRosters);
      }
    },
    [sharedRosters, updateRosters]
  );

  return {
    user,
    isOnline,
    rosters,
    updateRosters,
    attendanceRecords,
    omrExams,
    omrResults,
    subjectiveKeys,
    subjectiveEvals,
    registerScanLogs,
    homeworkChecklists,
    topicTags,
    interventionPlans,
    alertLogs,
    senderIdentity,
    parentContacts,
    unifiedProfiles,
    commitDailyRegisterScan,
    commitMultiDayRegisterScan,
    saveHomeworkChecklist,
    deleteHomeworkChecklist,
    saveTopicTag,
    deleteTopicTag,
    saveInterventionPlan,
    upsertParentAlertLog,
    deleteParentAlertLog,
    updateSenderIdentity,
    updateStudentParentContact,
  };
}
