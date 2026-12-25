import * as XLSX from 'xlsx-js-style';
import type {
  AttendanceDailyRecord,
  Language,
  OmrBatchRecord,
  OmrClassSection,
} from '../types';
import type { SubjectiveEvaluationRecord } from './subjectiveExports';
import type { HomeworkStatus } from './offlineRegisterScanner';
import { formatClassSectionLabel, formatRollDigits } from './omrRosterStore';

export type RiskTier = 'CRITICAL' | 'HIGH' | 'WATCH' | 'ON_TRACK';
export type InterventionStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type InterventionFocus = 'ATTENDANCE' | 'ACADEMICS' | 'HOMEWORK' | 'COMBINED';
export type AssessmentCategory = 'PERIODIC' | 'OMR' | 'SUBJECTIVE' | 'HALF_YEARLY' | 'ANNUAL';
export type ChecklistHomeworkStatus = 'SUBMITTED' | 'PARTIAL' | 'LATE' | 'MISSING';

export interface RegisterScanStudentEntry {
  studentId: string;
  rollNumber: string;
  studentName: string;
  homework: HomeworkStatus;
  periodicScore: number | null;
  maxScore: number;
}

export interface RegisterScanLog {
  id: string;
  classId: string;
  className: string;
  section: string;
  subject: string;
  assessmentTitle: string;
  date: string; // YYYY-MM-DD
  maxScore: number;
  scanMode: string;
  entries: RegisterScanStudentEntry[];
  updatedAt: string;
}

export interface HomeworkChecklistEntry {
  studentId: string;
  rollNumber: string;
  studentName: string;
  status: ChecklistHomeworkStatus;
  remark?: string;
}

export interface HomeworkChecklistRecord {
  id: string;
  classId: string;
  classLabel: string;
  subject: string;
  chapterName: string;
  topicTags: string[];
  assignmentTitle: string;
  dueDate: string; // YYYY-MM-DD
  entries: HomeworkChecklistEntry[];
  updatedAt: string;
}

export interface AssessmentTopicTag {
  id: string;
  assessmentKey: string; // e.g. omr:<examId> | subj:<examTitle> | reg:<logId> | annual:<id>
  assessmentTitle: string;
  assessmentCategory: AssessmentCategory;
  classId: string;
  classLabel: string;
  subject: string;
  chapterName: string;
  topics: string[];
  examDate: string; // YYYY-MM-DD
  maxMarks: number;
  /** Optional direct scores for Annual / Half-Yearly exams entered or imported */
  directScores?: Array<{
    studentId: string;
    rollNumber: string;
    studentName: string;
    marksObtained: number;
  }>;
  updatedAt: string;
}

export interface InterventionActionPlan {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  classId: string;
  classLabel: string;
  riskTier: RiskTier;
  riskScore: number;
  focusArea: InterventionFocus;
  actionSummary: string;
  status: InterventionStatus;
  followUpDate: string; // YYYY-MM-DD
  parentContacted: boolean;
  updatedAt: string;
}

export interface StudentScorePoint {
  date: string;
  title: string;
  subject: string;
  chapterName: string;
  topics: string[];
  percent: number;
  source: AssessmentCategory;
}

export interface StudentTopicMastery {
  topic: string;
  chapterName: string;
  subject: string;
  averagePercent: number;
  attempts: number;
  status: 'GAP' | 'DEVELOPING' | 'MASTERED';
}

export interface SubjectPerformanceTrend {
  subject: string;
  averagePercent: number;
  latestPercent: number;
  delta: number;
  attempts: number;
}

export interface DiscoveredAssessmentItem {
  key: string;
  title: string;
  source: AssessmentCategory;
  subject: string;
  date: string;
  studentCount: number;
}

export interface ClassTopicLearningGap {
  topic: string;
  chapterName: string;
  subject: string;
  classAveragePercent: number;
  studentsTested: number;
  studentsStrugglingCount: number; // < 55%
  strugglingStudentNames: string[];
  severity: 'CRITICAL_GAP' | 'MODERATE_GAP' | 'STRONG';
}

export interface AiTopicGapInsight {
  topic: string;
  chapterName: string;
  subject: string;
  averageMasteryPercent: number;
  affectedStudentsCount: number;
  rootCause: string;
  remedialStrategy: string;
}

export interface AiPredictedRiskAlert {
  studentName: string;
  rollNumber: string;
  predictedRiskLevel: 'CRITICAL' | 'HIGH' | 'WATCH';
  predictionBasis: string;
  recommendedAction: string;
}

export interface AiAnalyticsReport {
  generatedAt: string;
  classScope: string;
  executiveSummary: string;
  topicLearningGaps: AiTopicGapInsight[];
  predictedRiskAlerts: AiPredictedRiskAlert[];
  weeklyInterventionRoadmap: string[];
}

export interface UnifiedStudentRiskProfile {
  studentId: string;
  rollNumber: string;
  studentName: string;
  classId: string;
  className: string;
  section: string;
  classLabel: string;

  // Attendance metrics
  attendancePercent: number | null;
  daysAttended: number;
  totalDaysTracked: number;
  consecutiveAbsences: number;
  attendanceTrendDelta: number;

  // Academic scores (OMR + Subjective + Periodic Register + Annual/Half-Yearly)
  academicAveragePercent: number | null;
  omrAveragePercent: number | null;
  subjectiveAveragePercent: number | null;
  periodicTestAveragePercent: number | null;
  annualExamAveragePercent: number | null;
  totalAssessments: number;
  scoreTrendDelta: number;
  scoreHistory: StudentScorePoint[];
  subjectTrends: SubjectPerformanceTrend[];
  topicMastery: StudentTopicMastery[];
  weakTopics: string[];

  // Homework trends (Checklist + Register Scans combined)
  homeworkCompletionPercent: number | null;
  homeworkDoneCount: number;
  homeworkPartialCount: number;
  homeworkMissingCount: number;
  homeworkTotalTracked: number;
  missingHomeworkStreak: number;

  // Composite Risk & Predictive Trajectory
  riskScore: number; // 0 - 100
  riskTier: RiskTier;
  predictedTrajectory: 'AT_RISK_DROP' | 'DECLINING' | 'STABLE' | 'IMPROVING';
  attendanceRiskComponent: number;
  academicRiskComponent: number;
  homeworkRiskComponent: number;
  triggersEn: string[];
  triggersOr: string[];
  recommendedActionsEn: string[];
  recommendedActionsOr: string[];
  activePlan?: InterventionActionPlan;
}

export const STORAGE_KEY_REGISTER_SCAN_LOGS = 'sahayata_hub_register_scan_logs_v1';
export const STORAGE_KEY_INTERVENTION_PLANS = 'sahayata_hub_early_intervention_plans_v1';
export const STORAGE_KEY_OMR_BATCH = 'sahayata_hub_omr_batch_v1';
export const STORAGE_KEY_HOMEWORK_CHECKLISTS = 'sahayata_hub_homework_checklists_v1';
export const STORAGE_KEY_ASSESSMENT_TOPIC_TAGS = 'sahayata_hub_assessment_topic_tags_v1';
export const STORAGE_KEY_AI_ANALYTICS_REPORT = 'sahayata_hub_ai_analytics_report_v1';
export const STORAGE_KEY_EXCLUDED_ASSESSMENTS = 'sahayata_hub_excluded_assessments_v1';

export function loadExcludedAssessmentKeys(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXCLUDED_ASSESSMENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveExcludedAssessmentKeys(keys: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_EXCLUDED_ASSESSMENTS, JSON.stringify(keys));
  } catch {
    // Ignore storage overflow
  }
}

export function getOmrAssessmentKey(omr: Pick<OmrBatchRecord, 'examId' | 'examTitle'>): string {
  return `omr:${(omr.examId || omr.examTitle || 'OMR Test').trim()}`;
}

export function getSubjectiveAssessmentKey(
  ev: Pick<SubjectiveEvaluationRecord, 'examTitle' | 'subject'>
): string {
  return `subj:${(ev.examTitle || 'Subjective Exam').trim()}::${(ev.subject || 'General').trim()}`;
}

export function getRegisterAssessmentKey(log: Pick<RegisterScanLog, 'id'>): string {
  return `reg:${log.id}`;
}

export function getDirectTagAssessmentKey(tag: Pick<AssessmentTopicTag, 'id' | 'assessmentKey'>): string {
  return `tag:${tag.assessmentKey || tag.id}`;
}

/**
 * Discovers all synced tests from OMR Scan, Subjective Scan, Periodic Register, and Direct Annual/Chapter Tags
 * so teachers can include or exclude individual tests from AI Progress Analytics on the fly.
 */
export function extractDiscoveredAssessments(params: {
  omrResults: OmrBatchRecord[];
  subjectiveEvals: SubjectiveEvaluationRecord[];
  registerScanLogs: RegisterScanLog[];
  topicTags?: AssessmentTopicTag[];
}): DiscoveredAssessmentItem[] {
  const map = new Map<string, DiscoveredAssessmentItem>();
  const bump = (item: Omit<DiscoveredAssessmentItem, 'studentCount'>, inc = 1) => {
    const existing = map.get(item.key);
    if (existing) {
      existing.studentCount += inc;
      if (item.date > existing.date) existing.date = item.date;
    } else {
      map.set(item.key, { ...item, studentCount: inc });
    }
  };

  for (const omr of params.omrResults) {
    const key = getOmrAssessmentKey(omr);
    bump({
      key,
      title: omr.examTitle || 'OMR Test',
      source: 'OMR',
      subject: omr.examTitle || 'OMR',
      date: (omr.examDate || omr.scannedAt || '').slice(0, 10) || 'Recent',
    });
  }

  for (const ev of params.subjectiveEvals) {
    const key = getSubjectiveAssessmentKey(ev);
    bump({
      key,
      title: ev.examTitle || 'Subjective Exam',
      source: 'SUBJECTIVE',
      subject: ev.subject || 'Subjective',
      date: (ev.evaluatedAt || '').slice(0, 10) || 'Recent',
    });
  }

  for (const log of params.registerScanLogs) {
    const scoredCount = log.entries.filter((e) => typeof e.periodicScore === 'number').length;
    if (scoredCount === 0) continue;
    bump(
      {
        key: getRegisterAssessmentKey(log),
        title: log.assessmentTitle || `${log.subject} Periodic Test`,
        source: 'PERIODIC',
        subject: log.subject || 'Periodic',
        date: log.date || 'Recent',
      },
      scoredCount
    );
  }

  for (const tag of params.topicTags || []) {
    if (!Array.isArray(tag.directScores) || tag.directScores.length === 0) continue;
    bump(
      {
        key: getDirectTagAssessmentKey(tag),
        title: tag.assessmentTitle,
        source: tag.assessmentCategory,
        subject: tag.subject,
        date: tag.examDate || 'Recent',
      },
      tag.directScores.length
    );
  }

  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function loadLocalRegisterScanLogs(): RegisterScanLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REGISTER_SCAN_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RegisterScanLog[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRegisterScanLogs(logs: RegisterScanLog[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_REGISTER_SCAN_LOGS, JSON.stringify(logs.slice(0, 120)));
  } catch {
    // Ignore quota overflow
  }
}

export function loadLocalHomeworkChecklists(): HomeworkChecklistRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOMEWORK_CHECKLISTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HomeworkChecklistRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalHomeworkChecklists(records: HomeworkChecklistRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_HOMEWORK_CHECKLISTS, JSON.stringify(records.slice(0, 120)));
  } catch {
    // Ignore quota overflow
  }
}

export function loadLocalAssessmentTopicTags(): AssessmentTopicTag[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ASSESSMENT_TOPIC_TAGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AssessmentTopicTag[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAssessmentTopicTags(tags: AssessmentTopicTag[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ASSESSMENT_TOPIC_TAGS, JSON.stringify(tags.slice(0, 160)));
  } catch {
    // Ignore quota overflow
  }
}

export function loadLocalInterventionPlans(): InterventionActionPlan[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INTERVENTION_PLANS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InterventionActionPlan[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalInterventionPlans(plans: InterventionActionPlan[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_INTERVENTION_PLANS, JSON.stringify(plans.slice(0, 200)));
  } catch {
    // Ignore quota overflow
  }
}

export function loadLocalOmrBatchRecords(): OmrBatchRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_OMR_BATCH);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OmrBatchRecord[]) : [];
  } catch {
    return [];
  }
}

export function loadSavedAiAnalyticsReport(): AiAnalyticsReport | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AI_ANALYTICS_REPORT);
    if (!raw) return null;
    return JSON.parse(raw) as AiAnalyticsReport;
  } catch {
    return null;
  }
}

export function saveAiAnalyticsReport(report: AiAnalyticsReport): void {
  try {
    localStorage.setItem(STORAGE_KEY_AI_ANALYTICS_REPORT, JSON.stringify(report));
  } catch {
    // Ignore quota overflow
  }
}

function normalizeMatchKey(val: string): string {
  return val.toLowerCase().replace(/[^a-z0-9]+/g, '').trim();
}

function normalizeRollNumeric(roll: string): string {
  const digits = roll.replace(/\D/g, '');
  if (!digits) return roll.trim().toLowerCase();
  return String(Number(digits));
}

function matchesStudent(
  candidate: {
    studentId?: string;
    rollNumber?: string;
    studentName?: string;
    classSectionId?: string;
    className?: string;
  },
  student: { id: string; rollNumber: string; name: string },
  roster: OmrClassSection
): boolean {
  if (candidate.studentId && candidate.studentId === student.id) return true;

  const sameClass =
    !candidate.classSectionId ||
    candidate.classSectionId === roster.id ||
    (candidate.className
      ? normalizeMatchKey(candidate.className).includes(normalizeMatchKey(roster.className))
      : false);

  if (!sameClass) return false;

  if (
    candidate.rollNumber &&
    normalizeRollNumeric(candidate.rollNumber) === normalizeRollNumeric(student.rollNumber)
  ) {
    return true;
  }

  if (
    candidate.studentName &&
    normalizeMatchKey(candidate.studentName) === normalizeMatchKey(student.name)
  ) {
    return true;
  }

  return false;
}

/**
 * Finds matching Chapter & Topic Metadata Tag for an OMR, Subjective, or Register assessment.
 */
function resolveTopicTag(
  tags: AssessmentTopicTag[],
  keys: string[],
  fallbackTitle: string,
  fallbackSubject: string
): { chapterName: string; topics: string[]; subject: string } {
  for (const key of keys) {
    const exact = tags.find((t) => t.assessmentKey === key);
    if (exact) {
      return {
        chapterName: exact.chapterName || fallbackTitle,
        topics: exact.topics.length > 0 ? exact.topics : [exact.chapterName || fallbackSubject],
        subject: exact.subject || fallbackSubject,
      };
    }
  }
  const titleNorm = normalizeMatchKey(fallbackTitle);
  const byTitle = tags.find(
    (t) => titleNorm && normalizeMatchKey(t.assessmentTitle) === titleNorm
  );
  if (byTitle) {
    return {
      chapterName: byTitle.chapterName || fallbackTitle,
      topics: byTitle.topics.length > 0 ? byTitle.topics : [byTitle.chapterName || fallbackSubject],
      subject: byTitle.subject || fallbackSubject,
    };
  }
  return {
    chapterName: fallbackTitle,
    topics: [fallbackSubject || 'General'],
    subject: fallbackSubject || 'General',
  };
}

/**
 * Aggregates longitudinal Attendance + OMR + Subjective + Register Periodic Tests + Annual Exams
 * + Chapter/Topic Metadata + Homework Submission Checklists into Comprehensive Student Profiles.
 */
export function buildUnifiedStudentRiskProfiles(params: {
  rosters: OmrClassSection[];
  attendanceRecords: AttendanceDailyRecord[];
  omrResults: OmrBatchRecord[];
  subjectiveEvals: SubjectiveEvaluationRecord[];
  registerScanLogs: RegisterScanLog[];
  homeworkChecklists?: HomeworkChecklistRecord[];
  topicTags?: AssessmentTopicTag[];
  interventionPlans: InterventionActionPlan[];
  excludedAssessmentKeys?: Set<string>;
}): UnifiedStudentRiskProfile[] {
  const {
    rosters,
    attendanceRecords,
    omrResults,
    subjectiveEvals,
    registerScanLogs,
    homeworkChecklists = [],
    topicTags = [],
    interventionPlans,
    excludedAssessmentKeys,
  } = params;

  const sortedAttRecords = [...attendanceRecords].sort((a, b) => a.date.localeCompare(b.date));
  const sortedScanLogs = [...registerScanLogs].sort((a, b) => a.date.localeCompare(b.date));
  const sortedChecklists = [...homeworkChecklists].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
  );
  const planByStudentId = new Map<string, InterventionActionPlan>();
  for (const plan of interventionPlans) {
    const existing = planByStudentId.get(plan.studentId);
    if (!existing || plan.updatedAt > existing.updatedAt) {
      planByStudentId.set(plan.studentId, plan);
    }
  }

  const profiles: UnifiedStudentRiskProfile[] = [];

  for (const roster of rosters) {
    const classLabel = formatClassSectionLabel(roster);
    const classAttRecords = sortedAttRecords.filter((r) => r.classId === roster.id);
    const classScanLogs = sortedScanLogs.filter((l) => l.classId === roster.id);
    const classChecklists = sortedChecklists.filter((c) => c.classId === roster.id);
    const classDirectTagExams = topicTags.filter(
      (t) =>
        (t.classId === roster.id || !t.classId) &&
        Array.isArray(t.directScores) &&
        t.directScores.length > 0
    );

    for (const student of roster.students) {
      const formattedRoll = formatRollDigits(student.rollNumber, roster.rollDigits || 2);

      // 1. Attendance Aggregation & Consecutive Absence Streak
      const attSequence: boolean[] = [];
      for (const rec of classAttRecords) {
        const entry = rec.entries.find(
          (e) =>
            e.studentId === student.id ||
            normalizeRollNumeric(e.rollNumber) === normalizeRollNumeric(student.rollNumber)
        );
        if (entry) {
          attSequence.push(entry.status === 'PRESENT' || entry.status === 'LATE');
        }
      }

      const totalDaysTracked = attSequence.length;
      const daysAttended = attSequence.filter(Boolean).length;
      const attendancePercent =
        totalDaysTracked > 0 ? Math.round((daysAttended / totalDaysTracked) * 1000) / 10 : null;

      let consecutiveAbsences = 0;
      for (let i = attSequence.length - 1; i >= 0; i--) {
        if (!attSequence[i]) consecutiveAbsences++;
        else break;
      }

      let attendanceTrendDelta = 0;
      if (attSequence.length >= 6) {
        const half = Math.floor(attSequence.length / 2);
        const priorSlice = attSequence.slice(0, half);
        const recentSlice = attSequence.slice(half);
        const priorRate = (priorSlice.filter(Boolean).length / priorSlice.length) * 100;
        const recentRate = (recentSlice.filter(Boolean).length / recentSlice.length) * 100;
        attendanceTrendDelta = Math.round((recentRate - priorRate) * 10) / 10;
      }

      // 2. Longitudinal Academic Score Aggregation with Chapter & Topic Mapping
      const scoreHistory: StudentScorePoint[] = [];

      const omrPercents: number[] = [];
      for (const omr of omrResults) {
        if (excludedAssessmentKeys?.has(getOmrAssessmentKey(omr))) continue;
        if (
          matchesStudent(
            {
              rollNumber: omr.rollNumber,
              studentName: omr.studentName,
              classSectionId: omr.classSectionId,
              className: omr.classSectionLabel,
            },
            student,
            roster
          )
        ) {
          const pct = Math.max(0, Math.min(100, Number(omr.result?.accuracyPercent) || 0));
          omrPercents.push(pct);
          const tagMeta = resolveTopicTag(
            topicTags,
            [omr.examId ? `omr:${omr.examId}` : '', `omr:${omr.examTitle || ''}`],
            omr.examTitle || 'OMR Test',
            omr.examTitle || 'OMR'
          );
          scoreHistory.push({
            date: (omr.examDate || omr.scannedAt || '').slice(0, 10) || 'Recent',
            title: omr.examTitle || 'OMR Test',
            subject: tagMeta.subject,
            chapterName: tagMeta.chapterName,
            topics: tagMeta.topics,
            percent: Math.round(pct * 10) / 10,
            source: 'OMR',
          });
        }
      }

      const subjPercents: number[] = [];
      for (const ev of subjectiveEvals) {
        if (excludedAssessmentKeys?.has(getSubjectiveAssessmentKey(ev))) continue;
        if (
          matchesStudent(
            {
              studentId: ev.studentId,
              rollNumber: ev.rollNo,
              studentName: ev.studentName,
              classSectionId: ev.classSectionId,
              className: ev.className,
            },
            student,
            roster
          )
        ) {
          const pct = Math.max(0, Math.min(100, Number(ev.percentage) || 0));
          subjPercents.push(pct);
          const qTopics = ev.questions
            .map((q) => q.questionTopic?.trim())
            .filter((t): t is string => Boolean(t))
            .slice(0, 4);
          const tagMeta = resolveTopicTag(
            topicTags,
            [`subj:${ev.examTitle || ''}`],
            ev.examTitle || 'Subjective Exam',
            ev.subject || 'Subjective'
          );
          const mergedTopics =
            tagMeta.topics.length > 0 && tagMeta.topics[0] !== ev.subject
              ? tagMeta.topics
              : qTopics.length > 0
              ? qTopics
              : [ev.subject || 'Subjective'];

          scoreHistory.push({
            date: (ev.evaluatedAt || '').slice(0, 10) || 'Recent',
            title: ev.examTitle || 'Subjective Exam',
            subject: tagMeta.subject || ev.subject,
            chapterName: tagMeta.chapterName,
            topics: mergedTopics,
            percent: Math.round(pct * 10) / 10,
            source: 'SUBJECTIVE',
          });
        }
      }

      // 3. Register Scanned Periodic Tests + Homework
      const periodicPercents: number[] = [];
      const hwSequence: Array<{ date: string; status: HomeworkStatus }> = [];

      for (const log of classScanLogs) {
        const entry = log.entries.find(
          (e) =>
            e.studentId === student.id ||
            normalizeRollNumeric(e.rollNumber) === normalizeRollNumeric(student.rollNumber)
        );
        if (!entry) continue;
        hwSequence.push({ date: log.date, status: entry.homework });
        if (
          !excludedAssessmentKeys?.has(getRegisterAssessmentKey(log)) &&
          typeof entry.periodicScore === 'number' &&
          entry.maxScore > 0
        ) {
          const pct = Math.max(
            0,
            Math.min(100, Math.round((entry.periodicScore / entry.maxScore) * 1000) / 10)
          );
          periodicPercents.push(pct);
          const tagMeta = resolveTopicTag(
            topicTags,
            [`reg:${log.id}`],
            log.assessmentTitle,
            log.subject
          );
          scoreHistory.push({
            date: log.date,
            title: log.assessmentTitle,
            subject: tagMeta.subject,
            chapterName: tagMeta.chapterName,
            topics: tagMeta.topics,
            percent: pct,
            source: 'PERIODIC',
          });
        }
      }

      // 4. Direct Annual / Half-Yearly / Tagged Chapter Exams
      const annualPercents: number[] = [];
      for (const taggedExam of classDirectTagExams) {
        if (excludedAssessmentKeys?.has(getDirectTagAssessmentKey(taggedExam))) continue;
        const hit = taggedExam.directScores?.find(
          (s) =>
            s.studentId === student.id ||
            normalizeRollNumeric(s.rollNumber) === normalizeRollNumeric(student.rollNumber)
        );
        if (!hit || taggedExam.maxMarks <= 0) continue;
        const pct = Math.max(
          0,
          Math.min(100, Math.round((hit.marksObtained / taggedExam.maxMarks) * 1000) / 10)
        );
        if (taggedExam.assessmentCategory === 'ANNUAL' || taggedExam.assessmentCategory === 'HALF_YEARLY') {
          annualPercents.push(pct);
        } else {
          periodicPercents.push(pct);
        }
        scoreHistory.push({
          date: taggedExam.examDate || 'Recent',
          title: taggedExam.assessmentTitle,
          subject: taggedExam.subject,
          chapterName: taggedExam.chapterName || taggedExam.assessmentTitle,
          topics:
            taggedExam.topics.length > 0
              ? taggedExam.topics
              : [taggedExam.chapterName || taggedExam.subject],
          percent: pct,
          source: taggedExam.assessmentCategory,
        });
      }

      // 5. Homework Submission Checklists merged longitudinally with Register Homework
      for (const chk of classChecklists) {
        const entry = chk.entries.find(
          (e) =>
            e.studentId === student.id ||
            normalizeRollNumeric(e.rollNumber) === normalizeRollNumeric(student.rollNumber)
        );
        if (!entry) continue;
        const mapped: HomeworkStatus =
          entry.status === 'SUBMITTED'
            ? 'DONE'
            : entry.status === 'PARTIAL' || entry.status === 'LATE'
            ? 'PARTIAL'
            : 'MISSING';
        hwSequence.push({ date: chk.dueDate, status: mapped });
      }

      hwSequence.sort((a, b) => a.date.localeCompare(b.date));
      scoreHistory.sort((a, b) => a.date.localeCompare(b.date));

      // Topic-by-Topic Mastery Map per Student
      const topicAgg = new Map<
        string,
        { topic: string; chapterName: string; subject: string; sum: number; count: number }
      >();
      for (const pt of scoreHistory) {
        const list = pt.topics.length > 0 ? pt.topics : [pt.chapterName || pt.subject];
        for (const rawTopic of list) {
          const cleanTopic = rawTopic.trim();
          if (!cleanTopic) continue;
          const mapKey = `${pt.subject.toLowerCase()}::${cleanTopic.toLowerCase()}`;
          const prev = topicAgg.get(mapKey);
          if (prev) {
            prev.sum += pt.percent;
            prev.count += 1;
          } else {
            topicAgg.set(mapKey, {
              topic: cleanTopic,
              chapterName: pt.chapterName,
              subject: pt.subject,
              sum: pt.percent,
              count: 1,
            });
          }
        }
      }

      // Subject-Wise Performance Trends per Student
      const subjectAgg = new Map<string, { subject: string; percents: number[] }>();
      for (const pt of scoreHistory) {
        const cleanSub = (pt.subject || 'General').trim();
        const key = cleanSub.toLowerCase();
        const prev = subjectAgg.get(key);
        if (prev) {
          prev.percents.push(pt.percent);
        } else {
          subjectAgg.set(key, { subject: cleanSub, percents: [pt.percent] });
        }
      }
      const subjectTrends: SubjectPerformanceTrend[] = Array.from(subjectAgg.values())
        .map((item) => {
          const averagePercent =
            Math.round(
              (item.percents.reduce((s, v) => s + v, 0) / Math.max(1, item.percents.length)) * 10
            ) / 10;
          const latestPercent = item.percents[item.percents.length - 1] ?? averagePercent;
          const delta =
            item.percents.length >= 2
              ? Math.round((latestPercent - item.percents[0]) * 10) / 10
              : 0;
          return {
            subject: item.subject,
            averagePercent,
            latestPercent,
            delta,
            attempts: item.percents.length,
          };
        })
        .sort((a, b) => a.averagePercent - b.averagePercent);

      const topicMastery: StudentTopicMastery[] = Array.from(topicAgg.values())
        .map((item) => {
          const avgPct = Math.round((item.sum / Math.max(1, item.count)) * 10) / 10;
          const status: StudentTopicMastery['status'] =
            avgPct < 55 ? 'GAP' : avgPct < 75 ? 'DEVELOPING' : 'MASTERED';
          return {
            topic: item.topic,
            chapterName: item.chapterName,
            subject: item.subject,
            averagePercent: avgPct,
            attempts: item.count,
            status,
          };
        })
        .sort((a, b) => a.averagePercent - b.averagePercent);

      const weakTopics = topicMastery
        .filter((t) => t.status === 'GAP')
        .map((t) => `${t.topic} (${t.averagePercent.toFixed(0)}%)`);

      const avg = (arr: number[]): number | null =>
        arr.length > 0
          ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10
          : null;

      const omrAveragePercent = avg(omrPercents);
      const subjectiveAveragePercent = avg(subjPercents);
      const periodicTestAveragePercent = avg(periodicPercents);
      const annualExamAveragePercent = avg(annualPercents);
      const allScores = scoreHistory.map((s) => s.percent);
      const academicAveragePercent = avg(allScores);

      let scoreTrendDelta = 0;
      if (allScores.length >= 2) {
        const latest = allScores[allScores.length - 1];
        const priorAvg =
          allScores.slice(0, -1).reduce((s, v) => s + v, 0) / Math.max(1, allScores.length - 1);
        scoreTrendDelta = Math.round((latest - priorAvg) * 10) / 10;
      }

      const homeworkDoneCount = hwSequence.filter((h) => h.status === 'DONE').length;
      const homeworkPartialCount = hwSequence.filter((h) => h.status === 'PARTIAL').length;
      const homeworkMissingCount = hwSequence.filter((h) => h.status === 'MISSING').length;
      const homeworkTotalTracked = hwSequence.length;
      const homeworkCompletionPercent =
        homeworkTotalTracked > 0
          ? Math.round(
              ((homeworkDoneCount + homeworkPartialCount * 0.5) / homeworkTotalTracked) * 1000
            ) / 10
          : null;

      let missingHomeworkStreak = 0;
      for (let i = hwSequence.length - 1; i >= 0; i--) {
        if (hwSequence[i].status === 'MISSING') missingHomeworkStreak++;
        else break;
      }

      // 6. Composite Multi-Factor Risk Scoring (0 - 100) + Predictive Trajectory
      let attRisk = 0;
      if (attendancePercent !== null) {
        if (attendancePercent < 60) attRisk = 92;
        else if (attendancePercent < 70) attRisk = 78;
        else if (attendancePercent < 75) attRisk = 62;
        else if (attendancePercent < 82) attRisk = 34;
        else attRisk = Math.max(0, Math.round((95 - attendancePercent) * 1.4));

        if (consecutiveAbsences >= 3) attRisk = Math.min(100, attRisk + 18);
        else if (consecutiveAbsences === 2) attRisk = Math.min(100, attRisk + 10);
        if (attendanceTrendDelta <= -12) attRisk = Math.min(100, attRisk + 10);
      }

      let acadRisk = 0;
      if (academicAveragePercent !== null) {
        if (academicAveragePercent < 35) acadRisk = 94;
        else if (academicAveragePercent < 48) acadRisk = 76;
        else if (academicAveragePercent < 60) acadRisk = 50;
        else if (academicAveragePercent < 72) acadRisk = 25;
        else acadRisk = 8;

        if (scoreTrendDelta <= -15) acadRisk = Math.min(100, acadRisk + 16);
        else if (scoreTrendDelta <= -8) acadRisk = Math.min(100, acadRisk + 8);
        if (weakTopics.length >= 2) acadRisk = Math.min(100, acadRisk + 8);
      }

      let hwRisk = 0;
      if (homeworkCompletionPercent !== null) {
        if (homeworkCompletionPercent < 40) hwRisk = 92;
        else if (homeworkCompletionPercent < 60) hwRisk = 72;
        else if (homeworkCompletionPercent < 75) hwRisk = 46;
        else if (homeworkCompletionPercent < 85) hwRisk = 22;
        else hwRisk = 6;

        if (missingHomeworkStreak >= 2) hwRisk = Math.min(100, hwRisk + 15);
      }

      let weightedSum = 0;
      let totalWeight = 0;
      if (attendancePercent !== null) {
        weightedSum += attRisk * 0.4;
        totalWeight += 0.4;
      }
      if (academicAveragePercent !== null) {
        weightedSum += acadRisk * 0.38;
        totalWeight += 0.38;
      }
      if (homeworkCompletionPercent !== null) {
        weightedSum += hwRisk * 0.22;
        totalWeight += 0.22;
      }

      const riskScore = totalWeight > 0 ? Math.min(100, Math.round(weightedSum / totalWeight)) : 0;

      let predictedTrajectory: UnifiedStudentRiskProfile['predictedTrajectory'] = 'STABLE';
      if (
        (attendanceTrendDelta <= -10 && (homeworkCompletionPercent ?? 100) < 65) ||
        scoreTrendDelta <= -14 ||
        riskScore >= 68
      ) {
        predictedTrajectory = 'AT_RISK_DROP';
      } else if (scoreTrendDelta <= -6 || attendanceTrendDelta <= -8 || missingHomeworkStreak >= 2) {
        predictedTrajectory = 'DECLINING';
      } else if (scoreTrendDelta >= 6 || attendanceTrendDelta >= 6) {
        predictedTrajectory = 'IMPROVING';
      }

      const triggersEn: string[] = [];
      const triggersOr: string[] = [];
      const recommendedActionsEn: string[] = [];
      const recommendedActionsOr: string[] = [];

      if (attendancePercent !== null && attendancePercent < 75) {
        triggersEn.push(`Attendance ${attendancePercent.toFixed(1)}% (<75%)`);
        triggersOr.push(`ଉପସ୍ଥାନ ${attendancePercent.toFixed(1)}% (75% ରୁ କମ୍)`);
        recommendedActionsEn.push(
          'Call parent/guardian today to address daily attendance barriers before exam eligibility is impacted.'
        );
        recommendedActionsOr.push(
          'ଆଜି ଅଭିଭାବକଙ୍କୁ ଫୋନ୍ କରି ନିୟମିତ ବିଦ୍ୟାଳୟ ଅନୁପସ୍ଥିତିର କାରଣ ସମାଧାନ କରନ୍ତୁ।'
        );
      }
      if (consecutiveAbsences >= 2) {
        triggersEn.push(`${consecutiveAbsences} consecutive days absent`);
        triggersOr.push(`ଲଗାତାର ${consecutiveAbsences} ଦିନ ଅନୁପସ୍ଥିତ`);
      }

      if (academicAveragePercent !== null && academicAveragePercent < 50) {
        triggersEn.push(`Test avg ${academicAveragePercent.toFixed(1)}% (<50%)`);
        triggersOr.push(`ପରୀକ୍ଷା ହାରାହାରି ${academicAveragePercent.toFixed(1)}% (50% ରୁ କମ୍)`);
        recommendedActionsEn.push(
          weakTopics.length > 0
            ? `Schedule focused remedial practice on weak topics: ${weakTopics.slice(0, 2).join(', ')}.`
            : 'Assign a 15-minute remedial concept bridge session and peer study buddy before next periodic test.'
        );
        recommendedActionsOr.push(
          'ଦୁର୍ବଳ ଅଧ୍ୟାୟ ପାଇଁ ୧୫ ମିନିଟ୍ ପ୍ରତିକାରାତ୍ମକ ଶିକ୍ଷା ଓ ସହପାଠୀ ଅଧ୍ୟୟନ ସାଥୀ ନିଯୁକ୍ତ କରନ୍ତୁ।'
        );
      }
      if (scoreTrendDelta <= -12) {
        triggersEn.push(`Score dropped ${Math.abs(scoreTrendDelta).toFixed(0)}% recently`);
        triggersOr.push(`ଶେଷ ପରୀକ୍ଷାରେ ମାର୍କ ${Math.abs(scoreTrendDelta).toFixed(0)}% ଖସିଛି`);
      }

      if (homeworkCompletionPercent !== null && homeworkCompletionPercent < 65) {
        triggersEn.push(`Homework ${homeworkCompletionPercent.toFixed(0)}% (<65%)`);
        triggersOr.push(`ଗୃହକାର୍ଯ୍ୟ ${homeworkCompletionPercent.toFixed(0)}% (65% ରୁ କମ୍)`);
        recommendedActionsEn.push(
          'Use daily checklist bite-sized homework check-ins and share brief parent task reminders.'
        );
        recommendedActionsOr.push(
          'ଦୈନିକ ଗୃହକାର୍ଯ୍ୟ ଯାଞ୍ଚ ଆରମ୍ଭ କରନ୍ତୁ ଓ ଅଭିଭାବକଙ୍କୁ SMS/WhatsApp ରେ ସୂଚନା ପଠାନ୍ତୁ।'
        );
      }
      if (missingHomeworkStreak >= 2) {
        triggersEn.push(`${missingHomeworkStreak} missed homeworks in a row`);
        triggersOr.push(`ଲଗାତାର ${missingHomeworkStreak} ଟି ଗୃହକାର୍ଯ୍ୟ ବାକି`);
      }

      let riskTier: RiskTier = 'ON_TRACK';
      if (
        riskScore >= 68 ||
        (attendancePercent !== null &&
          attendancePercent < 65 &&
          academicAveragePercent !== null &&
          academicAveragePercent < 45)
      ) {
        riskTier = 'CRITICAL';
      } else if (riskScore >= 48 || triggersEn.length >= 2) {
        riskTier = 'HIGH';
      } else if (riskScore >= 28 || triggersEn.length === 1) {
        riskTier = 'WATCH';
      }

      if (recommendedActionsEn.length === 0) {
        recommendedActionsEn.push(
          'Student is on track across attendance, homework, and tagged chapters. Reinforce with stretch practice.'
        );
        recommendedActionsOr.push(
          'ଛାତ୍ରଙ୍କ ପ୍ରଗତି ସନ୍ତୋଷଜନକ ଅଛି। ପ୍ରଶଂସା ଓ ଅତିରିକ୍ତ ଅଭ୍ୟାସ ମାଧ୍ୟମରେ ଉତ୍ସାହିତ କରନ୍ତୁ।'
        );
      }

      profiles.push({
        studentId: student.id,
        rollNumber: formattedRoll,
        studentName: student.name,
        classId: roster.id,
        className: roster.className,
        section: roster.section,
        classLabel,
        attendancePercent,
        daysAttended,
        totalDaysTracked,
        consecutiveAbsences,
        attendanceTrendDelta,
        academicAveragePercent,
        omrAveragePercent,
        subjectiveAveragePercent,
        periodicTestAveragePercent,
        annualExamAveragePercent,
        totalAssessments: scoreHistory.length,
        scoreTrendDelta,
        scoreHistory,
        subjectTrends,
        topicMastery,
        weakTopics,
        homeworkCompletionPercent,
        homeworkDoneCount,
        homeworkPartialCount,
        homeworkMissingCount,
        homeworkTotalTracked,
        missingHomeworkStreak,
        riskScore,
        riskTier,
        predictedTrajectory,
        attendanceRiskComponent: attRisk,
        academicRiskComponent: acadRisk,
        homeworkRiskComponent: hwRisk,
        triggersEn,
        triggersOr,
        recommendedActionsEn,
        recommendedActionsOr,
        activePlan: planByStudentId.get(student.id),
      });
    }
  }

  return profiles.sort(
    (a, b) =>
      b.riskScore - a.riskScore ||
      a.classLabel.localeCompare(b.classLabel) ||
      a.rollNumber.localeCompare(b.rollNumber)
  );
}

/**
 * Computes live Topic-Level Learning Gaps across all students in the current filtered scope.
 */
export function computeClassTopicLearningGaps(
  profiles: UnifiedStudentRiskProfile[]
): ClassTopicLearningGap[] {
  const map = new Map<
    string,
    {
      topic: string;
      chapterName: string;
      subject: string;
      sum: number;
      count: number;
      struggling: string[];
    }
  >();

  for (const p of profiles) {
    for (const tm of p.topicMastery) {
      const key = `${tm.subject.toLowerCase()}::${tm.topic.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.sum += tm.averagePercent;
        existing.count += 1;
        if (tm.averagePercent < 55) existing.struggling.push(p.studentName);
      } else {
        map.set(key, {
          topic: tm.topic,
          chapterName: tm.chapterName,
          subject: tm.subject,
          sum: tm.averagePercent,
          count: 1,
          struggling: tm.averagePercent < 55 ? [p.studentName] : [],
        });
      }
    }
  }

  return Array.from(map.values())
    .map((item) => {
      const avgPct = Math.round((item.sum / Math.max(1, item.count)) * 10) / 10;
      const severity: ClassTopicLearningGap['severity'] =
        avgPct < 55 || item.struggling.length >= Math.max(2, Math.ceil(item.count * 0.4))
          ? 'CRITICAL_GAP'
          : avgPct < 72
          ? 'MODERATE_GAP'
          : 'STRONG';
      return {
        topic: item.topic,
        chapterName: item.chapterName,
        subject: item.subject,
        classAveragePercent: avgPct,
        studentsTested: item.count,
        studentsStrugglingCount: item.struggling.length,
        strugglingStudentNames: item.struggling,
        severity,
      };
    })
    .sort((a, b) => a.classAveragePercent - b.classAveragePercent);
}

export function buildBilingualInterventionMessage(
  profile: UnifiedStudentRiskProfile,
  lang: Language
): string {
  const attStr =
    profile.attendancePercent !== null ? `${profile.attendancePercent.toFixed(1)}%` : 'N/A';
  const scoreStr =
    profile.academicAveragePercent !== null
      ? `${profile.academicAveragePercent.toFixed(1)}%`
      : 'N/A';
  const hwStr =
    profile.homeworkCompletionPercent !== null
      ? `${profile.homeworkCompletionPercent.toFixed(0)}%`
      : 'N/A';
  const topicNote =
    profile.weakTopics.length > 0 ? ` | Focus Topics: ${profile.weakTopics.slice(0, 2).join(', ')}` : '';

  if (lang === 'or') {
    return (
      `ନମସ୍କାର ଅଭିଭାବକ, ${profile.studentName} (${profile.classLabel}, ରୋଲ୍ ${profile.rollNumber}) ଙ୍କ ବିଦ୍ୟାଳୟ ପ୍ରଗତି ସୂଚନା:\n` +
      `• ଉପସ୍ଥାନ: ${attStr} | ପରୀକ୍ଷା ହାରାହାରି: ${scoreStr} | ଗୃହକାର୍ଯ୍ୟ: ${hwStr}\n` +
      `• ପରାମର୍ଶ: ${profile.recommendedActionsOr[0]}\n` +
      `ଦୟାକରି ଶ୍ରେଣୀ ଶିକ୍ଷକଙ୍କ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ। — ସ୍କୁଲ୍ ସହାୟକ`
    );
  }
  return (
    `Dear Parent/Guardian, Early Support Update for ${profile.studentName} (${profile.classLabel}, Roll ${profile.rollNumber}):\n` +
    `• Attendance: ${attStr} | Test Avg: ${scoreStr} | Homework: ${hwStr}${topicNote}\n` +
    `• Next Step: ${profile.recommendedActionsEn[0]}\n` +
    `Please connect with the class teacher this week so we can support your child together. — School Sahayak`
  );
}

/**
 * Exports an actionable Early Intervention & Topic Learning Gap Risk Report workbook (.xlsx).
 */
export function exportEarlyInterventionExcel(params: {
  profiles: UnifiedStudentRiskProfile[];
  topicGaps?: ClassTopicLearningGap[];
  classLabelFilter: string;
}): void {
  const { profiles, topicGaps = [], classLabelFilter } = params;
  const wb = XLSX.utils.book_new();

  const rows = profiles.map((p) => ({
    'Risk Tier': p.riskTier,
    'Risk Score (0-100)': p.riskScore,
    'Predicted Trend': p.predictedTrajectory,
    'Class & Section': p.classLabel,
    'Roll No': p.rollNumber,
    'Student Name': p.studentName,
    'Attendance %': p.attendancePercent !== null ? p.attendancePercent : 'N/A',
    'Academic Avg %': p.academicAveragePercent !== null ? p.academicAveragePercent : 'N/A',
    'OMR Avg %': p.omrAveragePercent !== null ? p.omrAveragePercent : 'N/A',
    'Subjective Avg %': p.subjectiveAveragePercent !== null ? p.subjectiveAveragePercent : 'N/A',
    'Periodic Avg %': p.periodicTestAveragePercent !== null ? p.periodicTestAveragePercent : 'N/A',
    'Annual Avg %': p.annualExamAveragePercent !== null ? p.annualExamAveragePercent : 'N/A',
    'Homework %': p.homeworkCompletionPercent !== null ? p.homeworkCompletionPercent : 'N/A',
    'Weak Topics (<55%)': p.weakTopics.join('; ') || 'None',
    'Risk Drivers': p.triggersEn.join('; ') || 'On Track',
    'Recommended Action': p.recommendedActionsEn[0] || '',
    'Intervention Status': p.activePlan?.status || 'NONE',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 15 },
    { wch: 9 },
    { wch: 24 },
    { wch: 13 },
    { wch: 14 },
    { wch: 11 },
    { wch: 14 },
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
    { wch: 30 },
    { wch: 34 },
    { wch: 40 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Student Risk Profiles');

  if (topicGaps.length > 0) {
    const gapRows = topicGaps.map((g) => ({
      Severity: g.severity,
      Subject: g.subject,
      Chapter: g.chapterName,
      Topic: g.topic,
      'Class Mastery Avg %': g.classAveragePercent,
      'Students Tested': g.studentsTested,
      'Students Struggling (<55%)': g.studentsStrugglingCount,
      'Struggling Students': g.strugglingStudentNames.join(', '),
    }));
    const wsGap = XLSX.utils.json_to_sheet(gapRows);
    wsGap['!cols'] = [
      { wch: 15 },
      { wch: 16 },
      { wch: 22 },
      { wch: 24 },
      { wch: 18 },
      { wch: 15 },
      { wch: 22 },
      { wch: 42 },
    ];
    XLSX.utils.book_append_sheet(wb, wsGap, 'Topic Learning Gaps');
  }

  const slug = classLabelFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'all-classes';
  XLSX.writeFile(wb, `sahayata-early-intervention-${slug}.xlsx`);
}

/**
 * Prints a formatted A4 Early Intervention & Topic Learning Gap Risk Report without popups.
 */
export function printEarlyInterventionReport(params: {
  profiles: UnifiedStudentRiskProfile[];
  topicGaps?: ClassTopicLearningGap[];
  aiReport?: AiAnalyticsReport | null;
  classLabelFilter: string;
}): void {
  const { profiles, topicGaps = [], aiReport = null, classLabelFilter } = params;
  const atRisk = profiles.filter((p) => p.riskTier !== 'ON_TRACK');
  const criticalCount = profiles.filter((p) => p.riskTier === 'CRITICAL').length;
  const highCount = profiles.filter((p) => p.riskTier === 'HIGH').length;
  const watchCount = profiles.filter((p) => p.riskTier === 'WATCH').length;

  const rowsHtml = (atRisk.length > 0 ? atRisk : profiles)
    .map(
      (p) => `
      <tr>
        <td style="font-weight:700;color:${
          p.riskTier === 'CRITICAL'
            ? '#b91c1c'
            : p.riskTier === 'HIGH'
            ? '#c2410c'
            : p.riskTier === 'WATCH'
            ? '#a16207'
            : '#047857'
        };">${p.riskTier} (${p.riskScore})</td>
        <td><strong>${p.studentName}</strong><br/><span style="color:#64748b;font-size:10px;">${p.classLabel} · Roll ${p.rollNumber}</span></td>
        <td style="font-family:monospace;">${p.attendancePercent !== null ? `${p.attendancePercent.toFixed(1)}%` : '--'}</td>
        <td style="font-family:monospace;">${p.academicAveragePercent !== null ? `${p.academicAveragePercent.toFixed(1)}%` : '--'}</td>
        <td style="font-family:monospace;">${p.homeworkCompletionPercent !== null ? `${p.homeworkCompletionPercent.toFixed(0)}%` : '--'}</td>
        <td>${p.weakTopics.slice(0, 2).join(', ') || '--'}</td>
        <td>${p.triggersEn.join('; ') || 'On Track'}</td>
        <td>${p.recommendedActionsEn[0] || ''}</td>
      </tr>
    `
    )
    .join('');

  const gapSectionHtml =
    topicGaps.length > 0
      ? `
      <h2 style="font-size:14px;margin:14px 0 6px 0;">Topic-Level Learning Gaps</h2>
      <table>
        <thead>
          <tr><th>Subject</th><th>Chapter / Topic</th><th>Class Mastery</th><th>Struggling (&lt;55%)</th><th>Affected Students</th></tr>
        </thead>
        <tbody>
          ${topicGaps
            .slice(0, 8)
            .map(
              (g) => `<tr>
              <td>${g.subject}</td>
              <td><strong>${g.topic}</strong> <span style="color:#64748b;">(${g.chapterName})</span></td>
              <td style="font-family:monospace;font-weight:700;color:${g.classAveragePercent < 55 ? '#b91c1c' : '#0f172a'};">${g.classAveragePercent.toFixed(1)}%</td>
              <td style="font-family:monospace;">${g.studentsStrugglingCount}/${g.studentsTested}</td>
              <td>${g.strugglingStudentNames.slice(0, 5).join(', ') || '--'}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `
      : '';

  const aiSummaryHtml = aiReport
    ? `<div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:11px;">
        <strong>AI Analytics Executive Summary:</strong> ${aiReport.executiveSummary}
      </div>`
    : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Early Intervention & Learning Gap Risk Report</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; }
    h1 { font-size: 18px; margin: 0 0 4px 0; }
    .meta { font-size: 11px; color: #475569; margin-bottom: 10px; }
    .kpis { display: flex; gap: 10px; margin-bottom: 12px; }
    .kpi { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 19px; font-weight: 800; font-family: monospace; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #f1f5f9; text-align: left; padding: 6px; border-bottom: 1.5px solid #94a3b8; }
    td { padding: 5.5px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  </style>
</head>
<body>
  <h1>School Sahayak · Early Intervention & AI Learning Gap Report</h1>
  <div class="meta">Scope: ${classLabelFilter} · Generated: ${new Date().toLocaleDateString('en-IN')} · Synced: Attendance, OMR, Subjective, Periodic/Annual Tests & Homework Checklists</div>
  ${aiSummaryHtml}
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Monitored Profiles</div><div class="kpi-val">${profiles.length}</div></div>
    <div class="kpi"><div class="kpi-label">Critical Risk</div><div class="kpi-val" style="color:#b91c1c;">${criticalCount}</div></div>
    <div class="kpi"><div class="kpi-label">High Risk</div><div class="kpi-val" style="color:#c2410c;">${highCount}</div></div>
    <div class="kpi"><div class="kpi-label">Watch List</div><div class="kpi-val" style="color:#a16207;">${watchCount}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Tier (Score)</th>
        <th>Student</th>
        <th>Attendance</th>
        <th>Test Avg</th>
        <th>Homework</th>
        <th>Weak Topics</th>
        <th>Risk Drivers</th>
        <th>Recommended Action</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${gapSectionHtml}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60_000);
    }
  };
}
