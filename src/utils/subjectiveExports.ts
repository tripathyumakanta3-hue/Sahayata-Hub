import * as XLSX from 'xlsx-js-style';
import { broadcastEcosystemSync } from './schoolMasterSync';

export type GradingStrictness = 'lenient' | 'balanced' | 'strict';
export type DetectedScript = 'Odia' | 'Hindi' | 'English';
export type FeedbackTier =
  | 'Outstanding'
  | 'Excellent'
  | 'Good'
  | 'Satisfactory'
  | 'Needs Improvement';

export interface EvaluatedQuestionItem {
  questionNo: string;
  questionTopic: string;
  matchedLocation?: string;
  studentResponseSummary: string;
  marksAwarded: number;
  maxMarks: number;
  status: string;
  keyPointsCovered: string[];
  missingPoints: string[];
  mistakesHighlighted?: string;
  howToGetFullMarks?: string;
  detailedFeedback: string;
}

export interface StructuredQuestionBreakdownJson {
  q_no: string;
  marks_awarded: number;
  q_max_marks: number;
  mistakes_highlighted: string;
  how_to_get_full_marks: string;
}

export interface StructuredEvaluatedStudentJson {
  rank: number;
  student_name: string;
  roll_no: string;
  detected_script: DetectedScript;
  marks_obtained: number;
  max_marks: number;
  percentage: number;
  feedback_tier: FeedbackTier;
  qualitative_feedback: string;
  question_breakdown: StructuredQuestionBreakdownJson[];
}

export interface StructuredBatchReportJson {
  exam_metadata: {
    school_name: string;
    subject: string;
    max_marks: number;
    date: string;
  };
  evaluated_students: StructuredEvaluatedStudentJson[];
}

export interface SubjectiveEvaluationRecord {
  id: string;
  evaluatedAt: string;
  schoolName?: string;
  examTitle: string;
  subject: string;
  className: string;
  classSectionId?: string;
  studentId?: string;
  strictness: GradingStrictness;
  studentName: string;
  rollNo: string;
  detectedScript?: DetectedScript;
  feedbackTier?: FeedbackTier;
  qualitativeFeedback?: string;
  totalMarksAwarded: number;
  totalMaxMarks: number;
  percentage: number;
  grade: string;
  overallSummary: string;
  strengths: string[];
  improvementPlan: string[];
  questions: EvaluatedQuestionItem[];
  structured_report?: StructuredBatchReportJson;
  answerCopyPurgedAt?: string;
  cleanupJobId?: string;
}

const STORAGE_SUBJECTIVE_KEY = 'sahayata_hub_subjective_evals_v1';
const STORAGE_SCHOOL_NAME_KEY = 'sahayata_hub_subjective_school_name_v1';

export const DEFAULT_SCHOOL_NAME = 'School Sahayak';

export function loadSavedSchoolName(): string {
  try {
    const val = localStorage.getItem(STORAGE_SCHOOL_NAME_KEY);
    return val && val.trim() ? val.trim().slice(0, 120) : DEFAULT_SCHOOL_NAME;
  } catch {
    return DEFAULT_SCHOOL_NAME;
  }
}

export function saveSchoolName(name: string): void {
  try {
    const clean = name.trim().slice(0, 120) || DEFAULT_SCHOOL_NAME;
    localStorage.setItem(STORAGE_SCHOOL_NAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

export function computeLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

export function computeFeedbackTier(pct: number): FeedbackTier {
  if (pct >= 90) return 'Outstanding';
  if (pct >= 75) return 'Excellent';
  if (pct >= 60) return 'Good';
  if (pct >= 40) return 'Satisfactory';
  return 'Needs Improvement';
}

export function computeCbseQualitativeFeedback(pct: number): {
  tier: FeedbackTier;
  remark: string;
} {
  if (pct >= 90) {
    return {
      tier: 'Outstanding',
      remark:
        'Outstanding — Exemplary, board-compliant structured answer with accurate steps, terminology, and presentation.',
    };
  }
  if (pct >= 75) {
    return {
      tier: 'Excellent',
      remark:
        'Excellent — Board-compliant structured answer demonstrating strong conceptual clarity and complete steps.',
    };
  }
  if (pct >= 60) {
    return {
      tier: 'Good',
      remark:
        'Good — Well-attempted structured answer; refine key definitions, equations, and presentation for full marks.',
    };
  }
  if (pct >= 40) {
    return {
      tier: 'Satisfactory',
      remark:
        'Satisfactory — Core concepts addressed; expand step-by-step explanations and highlight key board terms.',
    };
  }
  return {
    tier: 'Needs Improvement',
    remark:
      'Needs Improvement — Revisit core concepts, formulas, and board-compliant structured answer formatting.',
  };
}

export interface RankedSubjectiveEvaluation {
  record: SubjectiveEvaluationRecord;
  rank: number;
  feedbackTier: FeedbackTier;
  qualitativeFeedback: string;
}

/**
 * Sorts subjective evaluations in merit order (Total Marks desc, Percentage desc, Roll No asc)
 * and assigns standard competition ranks (1, 1, 3) plus CBSE-style qualitative remarks.
 */
export function rankSubjectiveEvaluations(
  records: SubjectiveEvaluationRecord[]
): RankedSubjectiveEvaluation[] {
  const sorted = [...records].sort((a, b) => {
    if (b.totalMarksAwarded !== a.totalMarksAwarded) {
      return b.totalMarksAwarded - a.totalMarksAwarded;
    }
    if (b.percentage !== a.percentage) {
      return b.percentage - a.percentage;
    }
    return a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true });
  });

  let prevMarks: number | null = null;
  let prevPct: number | null = null;
  let currentRank = 0;

  return sorted.map((record, idx) => {
    const pct =
      record.totalMaxMarks > 0
        ? Math.round((record.totalMarksAwarded / record.totalMaxMarks) * 1000) / 10
        : record.percentage;

    if (prevMarks === null || record.totalMarksAwarded !== prevMarks || pct !== prevPct) {
      currentRank = idx + 1;
      prevMarks = record.totalMarksAwarded;
      prevPct = pct;
    }

    const fb = computeCbseQualitativeFeedback(pct);
    return {
      record,
      rank: currentRank,
      feedbackTier: fb.tier,
      qualitativeFeedback: fb.remark,
    };
  });
}

export function inferDetectedScript(record: Pick<SubjectiveEvaluationRecord, 'detectedScript' | 'overallSummary' | 'questions'>): DetectedScript {
  if (
    record.detectedScript === 'Odia' ||
    record.detectedScript === 'Hindi' ||
    record.detectedScript === 'English'
  ) {
    return record.detectedScript;
  }
  const sample = [
    record.overallSummary || '',
    ...(record.questions || []).slice(0, 4).map((q) => `${q.mistakesHighlighted || ''} ${q.howToGetFullMarks || ''} ${q.detailedFeedback || ''}`),
  ].join(' ');
  if (/[\u0B00-\u0B7F]/.test(sample)) return 'Odia';
  if (/[\u0900-\u097F]/.test(sample)) return 'Hindi';
  return 'English';
}

export function recalculateEvaluationTotals(
  record: SubjectiveEvaluationRecord
): SubjectiveEvaluationRecord {
  const totalMaxMarks = record.questions.reduce((sum, q) => sum + (Number(q.maxMarks) || 0), 0);
  const totalMarksAwarded =
    Math.round(
      record.questions.reduce((sum, q) => sum + (Number(q.marksAwarded) || 0), 0) * 2
    ) / 2;
  const percentage =
    totalMaxMarks > 0 ? Math.round((totalMarksAwarded / totalMaxMarks) * 1000) / 10 : 0;
  const fb = computeCbseQualitativeFeedback(percentage);

  return {
    ...record,
    totalMarksAwarded,
    totalMaxMarks,
    percentage,
    grade: computeLetterGrade(percentage),
    feedbackTier: fb.tier,
    qualitativeFeedback: fb.remark,
  };
}

/**
 * Sorts selected evaluated students in descending order of Total Marks Obtained
 * (breaking ties by Percentage desc, then Roll Number asc), assigns Rank 1..N,
 * and returns the exact structured JSON report required for preview & A4 PDF export.
 */
export function buildMeritSortedBatchReport(params: {
  records: SubjectiveEvaluationRecord[];
  schoolName?: string;
  subject?: string;
  maxMarksOverride?: number;
  dateIso?: string;
}): StructuredBatchReportJson {
  const ranked = rankSubjectiveEvaluations(params.records);
  const first = ranked[0]?.record;
  const resolvedSchool =
    params.schoolName?.trim() || first?.schoolName?.trim() || DEFAULT_SCHOOL_NAME;
  const resolvedSubject = params.subject?.trim() || first?.subject?.trim() || 'Science';
  const resolvedMaxMarks =
    params.maxMarksOverride && params.maxMarksOverride > 0
      ? params.maxMarksOverride
      : first?.totalMaxMarks || 40;
  const resolvedDate =
    params.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(params.dateIso)
      ? params.dateIso
      : new Date().toISOString().slice(0, 10);

  const evaluated_students: StructuredEvaluatedStudentJson[] = ranked.map(
    ({ record: rec, rank, feedbackTier, qualitativeFeedback }) => {
      const pct =
        rec.totalMaxMarks > 0
          ? Math.round((rec.totalMarksAwarded / rec.totalMaxMarks) * 1000) / 10
          : rec.percentage;
      const detectedScript = inferDetectedScript(rec);

      return {
        rank,
        student_name: rec.studentName,
        roll_no: rec.rollNo,
        detected_script: detectedScript,
        marks_obtained: rec.totalMarksAwarded,
        max_marks: rec.totalMaxMarks,
        percentage: pct,
        feedback_tier: feedbackTier,
        qualitative_feedback: qualitativeFeedback,
        question_breakdown: rec.questions.map((q) => {
        const mistakes =
          (q.mistakesHighlighted || '').trim() ||
          (q.missingPoints && q.missingPoints.length > 0
            ? q.missingPoints.join('; ')
            : q.marksAwarded >= q.maxMarks
              ? detectedScript === 'Odia'
                ? 'କୌଣସି ତ୍ରୁଟି ନାହିଁ — ସମ୍ପୂର୍ଣ୍ଣ ସଠିକ୍ ଉତ୍ତର।'
                : detectedScript === 'Hindi'
                  ? 'कोई त्रुटि नहीं — पूर्ण एवं सटीक उत्तर।'
                  : 'No mistakes — complete answer.'
              : q.detailedFeedback || 'Incomplete steps.');
        const idealGuide =
          (q.howToGetFullMarks || '').trim() ||
          (q.detailedFeedback || '').trim() ||
          (q.keyPointsCovered.length > 0 ? q.keyPointsCovered.join('; ') : 'Include all key steps and formulas.');

        return {
          q_no: q.questionNo,
          marks_awarded: q.marksAwarded,
          q_max_marks: q.maxMarks,
          mistakes_highlighted: mistakes,
          how_to_get_full_marks: idealGuide,
        };
      }),
      };
    }
  );

  return {
    exam_metadata: {
      school_name: resolvedSchool,
      subject: resolvedSubject,
      max_marks: resolvedMaxMarks,
      date: resolvedDate,
    },
    evaluated_students,
  };
}

export function exportBatchStructuredJson(report: StructuredBatchReportJson): void {
  const jsonText = JSON.stringify(report, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
  triggerBlobDownload(
    blob,
    `${slugifyFileName(report.exam_metadata.school_name)}-${slugifyFileName(report.exam_metadata.subject)}-merit-report.json`
  );
}

/**
 * Generates a realistic 4-student multilingual (Odia, Hindi, English) evaluated demo batch
 * so teachers can immediately test batch selection, merit ranking, and A4 PDF export.
 */
export function buildMultilingualDemoBatch(
  className: string,
  schoolName = DEFAULT_SCHOOL_NAME
): SubjectiveEvaluationRecord[] {
  const now = new Date().toISOString();
  const baseMeta = {
    evaluatedAt: now,
    schoolName,
    examTitle: 'Mid-Term Subjective Evaluation',
    subject: 'Science (ବିଜ୍ଞାନ / विज्ञान)',
    className: className || 'Class 10 - Sec A',
    strictness: 'balanced' as GradingStrictness,
  };

  return [
    {
      ...baseMeta,
      id: `demo-subj-odia-1`,
      studentName: 'ସୁଭଶ୍ରୀ ମହାନ୍ତି (Subhashree Mohanty)',
      rollNo: '01',
      detectedScript: 'Odia',
      totalMarksAwarded: 37,
      totalMaxMarks: 40,
      percentage: 92.5,
      grade: 'A+',
      feedbackTier: 'Outstanding',
      overallSummary: 'ଅତ୍ୟନ୍ତ ଉତ୍ତମ ଉପସ୍ଥାପନା; ରାସାୟନିକ ସମୀକରଣ ଓ ଗାଣିତିକ ସୋପାନ ସ୍ପଷ୍ଟ ଭାବରେ ଲେଖାଯାଇଛି।',
      strengths: ['ସନ୍ତୁଳିତ ରାସାୟନିକ ସମୀକରଣ ସଠିକ୍ ଅଛି', 'ସୂତ୍ର ଓ ଏକକ ସ୍ପଷ୍ଟ ଭାବେ ଲେଖାଯାଇଛି'],
      improvementPlan: ['ଚିତ୍ରରେ ଅଂଶଗୁଡ଼ିକର ନାମକରଣ ଆଉ ଟିକେ ସ୍ପଷ୍ଟ କରନ୍ତୁ'],
      questions: [
        {
          questionNo: 'Q1',
          questionTopic: 'ଆଲୋକ ସଂଶ୍ଳେଷଣ',
          studentResponseSummary: 'ସଂଜ୍ଞା ଓ ସନ୍ତୁଳିତ ସମୀକରଣ 6CO2 + 6H2O → C6H12O6 + 6O2 ସଠିକ୍ ଲେଖିଛନ୍ତି।',
          marksAwarded: 10,
          maxMarks: 10,
          status: 'Full Marks',
          keyPointsCovered: ['ସୂର୍ଯ୍ୟାଲୋକ ଓ କ୍ଲୋରୋଫିଲ୍ ଉଲ୍ଲେଖ', 'ସନ୍ତୁଳିତ ସମୀକରଣ'],
          missingPoints: [],
          mistakesHighlighted: 'କୌଣସି ତ୍ରୁଟି ନାହିଁ — ସଂଜ୍ଞା ଓ ସନ୍ତୁଳିତ ସମୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ ସଠିକ୍ ଅଛି।',
          howToGetFullMarks: 'ପୂର୍ଣ୍ଣ ମାର୍କ ମିଳିଛି। ଏହିପରି ସୂର୍ଯ୍ୟାଲୋକ/କ୍ଲୋରୋଫିଲ୍ ତୀର ଉପରେ ଲେଖି ଉପସ୍ଥାପନ କରନ୍ତୁ।',
          detailedFeedback: 'ଉତ୍ତମ ଓ ସଠିକ୍ ଉତ୍ତର।',
        },
        {
          questionNo: 'Q2',
          questionTopic: 'ଓମ୍‌ଙ୍କ ନିୟମ ଓ ଗଣିତ',
          studentResponseSummary: 'V = IR ଲେଖି I = 12/4 = 3 A ବାହାର କରିଛନ୍ତି, କିନ୍ତୁ ସ୍ଥିର ତାପମାତ୍ରା ଉଲ୍ଲେଖ ନାହିଁ।',
          marksAwarded: 13.5,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['ସୂତ୍ର V = IR', 'ସଠିକ୍ ଉତ୍ତର 3 A'],
          missingPoints: ['ସ୍ଥିର ତାପମାତ୍ରା (Constant Temperature) ସର୍ତ୍ତ'],
          mistakesHighlighted: 'ଓମ୍‌ଙ୍କ ନିୟମର ସଂଜ୍ଞାରେ "ସ୍ଥିର ତାପମାତ୍ରା ଓ ଭୌତିକ ଅବସ୍ଥାରେ" ସର୍ତ୍ତଟି ଲେଖିନାହାନ୍ତି।',
          howToGetFullMarks: 'ପ୍ରଥମେ "ସ୍ଥିର ତାପମାତ୍ରାରେ ପରିବାହୀ ମଧ୍ୟ ଦେଇ ପ୍ରବାହିତ ବିଦ୍ୟୁତ୍ ସ୍ରୋତ (I) ବିଭବାନ୍ତର (V) ସହ ସମାନୁପାତୀ" ଲେଖି ତାପରେ V = IR ଓ I = 3 A ଗଣନା କରନ୍ତୁ।',
          detailedFeedback: 'ସଂଜ୍ଞାରେ ସ୍ଥିର ତାପମାତ୍ରା ଯୋଡ଼ିଲେ ପୂର୍ଣ୍ଣ ମାର୍କ ମିଳିବ।',
        },
        {
          questionNo: 'Q3',
          questionTopic: 'ନବୀକରଣଯୋଗ୍ୟ ଶକ୍ତି',
          studentResponseSummary: '୩ଟି ପାର୍ଥକ୍ୟ ଓ ଉଦାହରଣ ସଠିକ୍ ସାରଣୀରେ ଲେଖିଛନ୍ତି।',
          marksAwarded: 13.5,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['ସାରଣୀ ଉପସ୍ଥାପନା', 'ସୌର ଓ ବାୟୁ ଶକ୍ତି ଉଦାହରଣ'],
          missingPoints: ['ପରିବେଶ ପ୍ରଦୂଷଣ ତୁଳନା'],
          mistakesHighlighted: 'ଜୀବାଶ୍ମ ଇନ୍ଧନ ଦ୍ୱାରା ସବୁଜଗୃହ ଗ୍ୟାସ୍ (CO2) ନିର୍ଗମନ ବିନ୍ଦୁଟି ସଂକ୍ଷିପ୍ତ ଥିଲା।',
          howToGetFullMarks: 'ସାରଣୀରେ ୩ଟି ସ୍ପଷ୍ଟ ସ୍ତମ୍ଭ (ଉପଲବ୍ଧତା, ପରିବେଶ ପ୍ରଭାବ/CO2, ଉଦାହରଣ) ଲେଖି ଶେଷରେ ଉଦାହରଣ ଦିଅନ୍ତୁ।',
          detailedFeedback: 'ପରିବେଶ ପ୍ରଭାବ ବିନ୍ଦୁ ବିସ୍ତାର କରନ୍ତୁ।',
        },
      ],
    },
    {
      ...baseMeta,
      id: `demo-subj-english-2`,
      studentName: 'Ananya Mohanty',
      rollNo: '04',
      detectedScript: 'English',
      totalMarksAwarded: 33,
      totalMaxMarks: 40,
      percentage: 82.5,
      grade: 'A',
      feedbackTier: 'Excellent',
      overallSummary: 'Strong conceptual understanding with minor omissions in balancing and SI units.',
      strengths: ['Clear structure and definitions', 'Correct numerical method'],
      improvementPlan: ['Always balance chemical equations', 'Write final SI units (Ampere)'],
      questions: [
        {
          questionNo: 'Q1',
          questionTopic: 'Photosynthesis',
          studentResponseSummary: 'Defined photosynthesis accurately but wrote unbalanced equation CO2 + H2O -> C6H12O6 + O2.',
          marksAwarded: 8,
          maxMarks: 10,
          status: 'Partial Marks',
          keyPointsCovered: ['Sunlight and chlorophyll', 'Correct reactants & products'],
          missingPoints: ['Stoichiometric coefficients (6CO2, 6H2O, 6O2)'],
          mistakesHighlighted: 'Chemical equation is unbalanced (missing coefficients 6 before CO2, H2O, and O2).',
          howToGetFullMarks: 'Write the balanced equation: 6CO2 + 6H2O —(Sunlight / Chlorophyll)→ C6H12O6 + 6O2 and state glucose as the stored food product.',
          detailedFeedback: 'Balance the chemical equation for full marks.',
        },
        {
          questionNo: 'Q2',
          questionTopic: "Ohm's Law & Numerical",
          studentResponseSummary: 'Stated V = IR and computed I = 12/4 = 3 without writing Ampere unit.',
          marksAwarded: 12,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['Formula I = V/R', 'Correct numerical value 3'],
          missingPoints: ['Constant temperature condition', 'SI unit Ampere (A)'],
          mistakesHighlighted: 'Omitted "at constant temperature" in Ohm’s Law statement and missed the SI unit "A" (Ampere) in the final answer.',
          howToGetFullMarks: 'State "At constant temperature, I ∝ V (V = I × R)", write Given data clearly, show I = 12 / 4 = 3 A, and box the answer with unit.',
          detailedFeedback: 'Include constant temperature clause and SI unit.',
        },
        {
          questionNo: 'Q3',
          questionTopic: 'Renewable vs Non-Renewable Energy',
          studentResponseSummary: 'Wrote 3 valid differences in paragraph form with examples.',
          marksAwarded: 13,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['Replenishability', 'Examples given'],
          missingPoints: ['Tabular comparison format'],
          mistakesHighlighted: 'Written as a dense paragraph; third comparison point on long-term sustainability is brief.',
          howToGetFullMarks: 'Present 3 distinct points in a clean 2-column comparison table covering Availability, Environmental Impact, and 2 examples each.',
          detailedFeedback: 'Use a clean 2-column table for Board full marks.',
        },
      ],
    },
    {
      ...baseMeta,
      id: `demo-subj-hindi-3`,
      studentName: 'रोहित कुमार साहू (Rohit Kumar Sahu)',
      rollNo: '09',
      detectedScript: 'Hindi',
      totalMarksAwarded: 27,
      totalMaxMarks: 40,
      percentage: 67.5,
      grade: 'B',
      feedbackTier: 'Good',
      overallSummary: 'मूल अवधारणाएँ समझी हैं, लेकिन सूत्र, संतुलित समीकरण और बिंदुवार प्रस्तुति में सुधार आवश्यक है।',
      strengths: ['प्रकाश संश्लेषण की सामान्य परिभाषा सही है', 'ऊर्जा के उदाहरण सही लिखे हैं'],
      improvementPlan: ['रासायनिक समीकरण संतुलित करें', 'आंकिक प्रश्नों में सूत्र व मात्रक लिखें'],
      questions: [
        {
          questionNo: 'Q1',
          questionTopic: 'प्रकाश संश्लेषण',
          studentResponseSummary: 'परिभाषा सही है लेकिन क्लोरोफिल और रासायनिक समीकरण नहीं लिखा।',
          marksAwarded: 6,
          maxMarks: 10,
          status: 'Partial Marks',
          keyPointsCovered: ['सूर्य का प्रकाश और जल का उल्लेख'],
          missingPoints: ['क्लोरोफिल वर्णक', 'संतुलित रासायनिक समीकरण'],
          mistakesHighlighted: 'उत्तर में "क्लोरोफिल" शब्द और संतुलित रासायनिक समीकरण (6CO2 + 6H2O → C6H12O6 + 6O2) छूट गया है।',
          howToGetFullMarks: 'परिभाषा में सूर्य का प्रकाश, क्लोरोफिल, CO2 व H2O लिखें और नीचे संतुलित समीकरण 6CO2 + 6H2O → C6H12O6 + 6O2 स्पष्ट रूप से दर्शाएँ।',
          detailedFeedback: 'क्लोरोफिल और समीकरण जोड़ें।',
        },
        {
          questionNo: 'Q2',
          questionTopic: 'ओम का नियम एवं आंकिक प्रश्न',
          studentResponseSummary: 'V = IR लिखा, पर I = V × R करके गलत गणना (48) लिख दी।',
          marksAwarded: 9,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['V = IR का उल्लेख'],
          missingPoints: ['सही रूपांतरण I = V/R', 'सही उत्तर 3 एम्पियर (A)'],
          mistakesHighlighted: 'सूत्र रूपांतरण में त्रुटि: I = V/R के स्थान पर I = V × R (12 × 4 = 48) गणना कर दी गई।',
          howToGetFullMarks: 'दिया गया है: V = 12V, R = 4Ω लिखें; फिर सही सूत्र I = V / R = 12 / 4 = 3 A (एम्पियर) चरणबद्ध हल करें।',
          detailedFeedback: 'सूत्र रूपांतरण का अभ्यास करें।',
        },
        {
          questionNo: 'Q3',
          questionTopic: 'नवीकरणीय एवं अनवीकरणीय ऊर्जा',
          studentResponseSummary: 'दो अंतर और उदाहरण सही लिखे हैं।',
          marksAwarded: 12,
          maxMarks: 15,
          status: 'Partial Marks',
          keyPointsCovered: ['सौर/पवन ऊर्जा व कोयला/पेट्रोल उदाहरण'],
          missingPoints: ['प्रदूषण और पुनः पूर्ति का तीसरा अंतर'],
          mistakesHighlighted: 'केवल 2 अंतर लिखे गए हैं जबकि प्रश्न में 3 स्पष्ट अंतर पूछे गए थे।',
          howToGetFullMarks: 'दो कॉलम की तालिका बनाकर 3 पूर्ण बिंदु लिखें: (1) पुनः पूर्ति, (2) पर्यावरण प्रदूषण, (3) प्रत्येक के 2 उदाहरण।',
          detailedFeedback: 'तालिका में तीसरा अंतर जोड़ें।',
        },
      ],
    },
    {
      ...baseMeta,
      id: `demo-subj-odia-4`,
      studentName: 'ଦୀପକ ବେହେରା (Deepak Behera)',
      rollNo: '15',
      detectedScript: 'Odia',
      totalMarksAwarded: 15,
      totalMaxMarks: 40,
      percentage: 37.5,
      grade: 'F',
      feedbackTier: 'Needs Improvement',
      overallSummary: 'ମୌଳିକ ଧାରଣା ଓ ସୂତ୍ର ଅଭ୍ୟାସ ଆବଶ୍ୟକ; ପ୍ରଶ୍ନ ୩ ଅସମ୍ପୂର୍ଣ୍ଣ ରହିଛି।',
      strengths: ['ପ୍ରଶ୍ନ ୧ ର ଆଂଶିକ ଧାରଣା ଠିକ୍ ଅଛି'],
      improvementPlan: ['ସମସ୍ତ ପ୍ରଶ୍ନ ଉତ୍ତର ଦେବାକୁ ଚେଷ୍ଟା କରନ୍ତୁ', 'ମୁଖ୍ୟ ସୂତ୍ର ଓ ସଂଜ୍ଞା ଅଭ୍ୟାସ କରନ୍ତୁ'],
      questions: [
        {
          questionNo: 'Q1',
          questionTopic: 'ଆଲୋକ ସଂଶ୍ଳେଷଣ',
          studentResponseSummary: 'ଗଛ ଖାଦ୍ୟ ତିଆରି କରେ ବୋଲି ଗୋଟିଏ ଧାଡ଼ି ଲେଖିଛନ୍ତି; ସମୀକରଣ ନାହିଁ।',
          marksAwarded: 4,
          maxMarks: 10,
          status: 'Needs Improvement',
          keyPointsCovered: ['ସବୁଜ ଉଦ୍ଭିଦ ଖାଦ୍ୟ ପ୍ରସ୍ତୁତି'],
          missingPoints: ['CO2, H2O, ସୂର୍ଯ୍ୟାଲୋକ, କ୍ଲୋରୋଫିଲ୍ ଓ ସମୀକରଣ'],
          mistakesHighlighted: 'କେବଳ ଏକ ଧାଡ଼ି ସଂକ୍ଷିପ୍ତ ଉତ୍ତର ଲେଖାଯାଇଛି; କଞ୍ଚାମାଲ (CO2, H2O) ଓ ରାସାୟନିକ ସମୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ ଅନୁପସ୍ଥିତ।',
          howToGetFullMarks: 'ସଂଜ୍ଞାରେ CO2, ଜଳ, ସୂର୍ଯ୍ୟାଲୋକ ଓ କ୍ଲୋରୋଫିଲ୍ ଉଲ୍ଲେଖ କରି ସନ୍ତୁଳିତ ସମୀକରଣ 6CO2 + 6H2O → C6H12O6 + 6O2 ଲେଖନ୍ତୁ।',
          detailedFeedback: 'ସମ୍ପୂର୍ଣ୍ଣ ସଂଜ୍ଞା ଓ ସମୀକରଣ ଲେଖନ୍ତୁ।',
        },
        {
          questionNo: 'Q2',
          questionTopic: 'ଓମ୍‌ଙ୍କ ନିୟମ ଓ ଗଣିତ',
          studentResponseSummary: 'କେବଳ V = 12V, R = 4Ω ଲେଖିଛନ୍ତି, ସୂତ୍ର ଓ ଗଣନା ନାହିଁ।',
          marksAwarded: 5,
          maxMarks: 15,
          status: 'Needs Improvement',
          keyPointsCovered: ['ଦତ୍ତ ତଥ୍ୟ ଲେଖିଛନ୍ତି'],
          missingPoints: ['ଓମ୍‌ଙ୍କ ନିୟମ ସଂଜ୍ଞା', 'ସୂତ୍ର I = V/R ଓ ଗଣନା'],
          mistakesHighlighted: 'ଓମ୍‌ଙ୍କ ନିୟମର ସଂଜ୍ଞା ଲେଖାଯାଇନାହିଁ ଏବଂ ବିଦ୍ୟୁତ୍ ସ୍ରୋତ I = V/R ଗଣନା କରାଯାଇନାହିଁ।',
          howToGetFullMarks: 'ସ୍ଥିର ତାପମାତ୍ରାରେ V = I × R ନିୟମ ଲେଖି, I = 12 / 4 = 3 A ସୋପାନ କ୍ରମେ ସମାଧାନ କରନ୍ତୁ।',
          detailedFeedback: 'ସୂତ୍ର ଓ ଗଣନା ଅଭ୍ୟାସ କରନ୍ତୁ।',
        },
        {
          questionNo: 'Q3',
          questionTopic: 'ନବୀକରଣଯୋଗ୍ୟ ଶକ୍ତି',
          studentResponseSummary: 'କେବଳ ସୌର ଶକ୍ତି ଓ କୋଇଲା ନାମ ଲେଖିଛନ୍ତି।',
          marksAwarded: 6,
          maxMarks: 15,
          status: 'Needs Improvement',
          keyPointsCovered: ['ଦୁଇଟି ଉଦାହରଣ'],
          missingPoints: ['ପାର୍ଥକ୍ୟ ବିନ୍ଦୁଗୁଡ଼ିକ'],
          mistakesHighlighted: 'କେବଳ ଉଦାହରଣ ଦିଆଯାଇଛି; ନବୀକରଣଯୋଗ୍ୟ ଓ ଅନବୀକରଣଯୋଗ୍ୟ ଶକ୍ତି ମଧ୍ୟରେ ପାର୍ଥକ୍ୟ ଲେଖାଯାଇନାହିଁ।',
          howToGetFullMarks: 'ଦୁଇ ସ୍ତମ୍ଭ ବିଶିଷ୍ଟ ସାରଣୀରେ (୧) ସରିଯିବା/ନସରିବା, (୨) ପ୍ରଦୂଷଣ ସ୍ତର, (୩) ଉଦାହରଣ ଲେଖନ୍ତୁ।',
          detailedFeedback: '୩ଟି ପାର୍ଥକ୍ୟ ସାରଣୀରେ ଲେଖନ୍ତୁ।',
        },
      ],
    },
  ];
}

export function loadSavedSubjectiveEvaluations(): SubjectiveEvaluationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_SUBJECTIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SubjectiveEvaluationRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSubjectiveEvaluations(records: SubjectiveEvaluationRecord[]): void {
  try {
    localStorage.setItem(STORAGE_SUBJECTIVE_KEY, JSON.stringify(records.slice(0, 60)));
    broadcastEcosystemSync('subjective', { source: 'subjective-evaluator' });
  } catch {
    // Ignore storage quota overflow
  }
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR) on text cells.
 */
function sanitizeSpreadsheetText(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function escapeCsvCell(val: string | number): string {
  const str = typeof val === 'number' ? String(val) : sanitizeSpreadsheetText(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugifyFileName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'subjective-evaluation';
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export a single student's question-by-question subjective evaluation to CSV.
 */
export function exportSingleEvaluationCsv(
  record: SubjectiveEvaluationRecord,
  rank?: number
): void {
  const fb = computeCbseQualitativeFeedback(record.percentage);
  const rankDisplay = rank && rank > 0 ? rank : '-';

  const headers = [
    'Rank',
    'Student Name',
    'Roll No',
    'Class',
    'Subject',
    'Exam Title',
    'Question No',
    'Topic',
    'Mapped Location',
    'Marks Awarded',
    'Max Marks',
    'Status',
    'CBSE Qualitative Feedback',
    'Student Response Summary',
    'Key Points Covered',
    'Missing Points',
    'Detailed Improvement Feedback',
  ];

  const rows: Array<Array<string | number>> = record.questions.map((q) => [
    rankDisplay,
    record.studentName,
    record.rollNo,
    record.className,
    record.subject,
    record.examTitle,
    q.questionNo,
    q.questionTopic,
    q.matchedLocation || '-',
    q.marksAwarded,
    q.maxMarks,
    q.status,
    fb.remark,
    q.studentResponseSummary,
    q.keyPointsCovered.join('; '),
    q.missingPoints.join('; '),
    q.detailedFeedback,
  ]);

  rows.push([
    rankDisplay,
    record.studentName,
    record.rollNo,
    record.className,
    record.subject,
    record.examTitle,
    'TOTAL',
    `Grade: ${record.grade} (${record.percentage}%)`,
    '',
    record.totalMarksAwarded,
    record.totalMaxMarks,
    fb.tier,
    fb.remark,
    record.overallSummary,
    record.strengths.join('; '),
    '',
    record.improvementPlan.join('; '),
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(
    blob,
    `${slugifyFileName(record.studentName)}-${slugifyFileName(record.examTitle)}-evaluation.csv`
  );
}

/**
 * Export a single student's detailed subjective evaluation to a styled multi-sheet Excel (.xlsx) workbook.
 */
export function exportSingleEvaluationExcel(
  record: SubjectiveEvaluationRecord,
  rank?: number
): void {
  const wb = XLSX.utils.book_new();
  const fb = computeCbseQualitativeFeedback(record.percentage);
  const rankDisplay = rank && rank > 0 ? `#${rank}` : '-';

  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
    fill: { fgColor: { rgb: '065F46' } },
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  };

  const totalStyle = {
    font: { bold: true, color: { rgb: '0F172A' }, sz: 11 },
    fill: { fgColor: { rgb: 'ECFDF5' } },
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  };

  // Sheet 1: Question-Wise Marking & Detailed Feedback
  const qHeaders = [
    'Question No',
    'Topic',
    'Mapped Location',
    'Marks Awarded',
    'Max Marks',
    'Status',
    'Student Response Summary',
    'Key Points Covered',
    'Missing Points',
    'Detailed Feedback on Improvements',
  ];

  const qRows = record.questions.map((q) => [
    sanitizeSpreadsheetText(q.questionNo),
    sanitizeSpreadsheetText(q.questionTopic),
    sanitizeSpreadsheetText(q.matchedLocation || '-'),
    q.marksAwarded,
    q.maxMarks,
    sanitizeSpreadsheetText(q.status),
    sanitizeSpreadsheetText(q.studentResponseSummary),
    sanitizeSpreadsheetText(q.keyPointsCovered.join('; ')),
    sanitizeSpreadsheetText(q.missingPoints.join('; ')),
    sanitizeSpreadsheetText(q.detailedFeedback),
  ]);

  qRows.push([
    'TOTAL',
    `Rank: ${rankDisplay} | ${record.percentage}% | Grade: ${record.grade}`,
    fb.tier,
    record.totalMarksAwarded,
    record.totalMaxMarks,
    record.grade,
    sanitizeSpreadsheetText(fb.remark),
    sanitizeSpreadsheetText(record.strengths.join('; ')),
    '',
    sanitizeSpreadsheetText(record.improvementPlan.join('; ')),
  ]);

  const wsQuestions = XLSX.utils.aoa_to_sheet([qHeaders, ...qRows]);
  wsQuestions['!cols'] = [
    { wch: 13 },
    { wch: 24 },
    { wch: 24 },
    { wch: 15 },
    { wch: 12 },
    { wch: 18 },
    { wch: 36 },
    { wch: 28 },
    { wch: 28 },
    { wch: 44 },
  ];

  for (let c = 0; c < qHeaders.length; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (wsQuestions[ref]) wsQuestions[ref].s = headerStyle;
    const totalRef = XLSX.utils.encode_cell({ r: qRows.length, c });
    if (wsQuestions[totalRef]) wsQuestions[totalRef].s = totalStyle;
  }

  XLSX.utils.book_append_sheet(wb, wsQuestions, 'Question Evaluation');

  // Sheet 2: Student Summary & CBSE Qualitative Feedback
  const summaryRows = [
    ['Field', 'Details'],
    ['Rank', rankDisplay],
    ['Student Name', sanitizeSpreadsheetText(record.studentName)],
    ['Roll Number', sanitizeSpreadsheetText(record.rollNo)],
    ['Class', sanitizeSpreadsheetText(record.className)],
    ['Subject', sanitizeSpreadsheetText(record.subject)],
    ['Exam Title', sanitizeSpreadsheetText(record.examTitle)],
    ['Evaluated On', new Date(record.evaluatedAt).toLocaleString('en-IN')],
    ['Total Marks', `${record.totalMarksAwarded} / ${record.totalMaxMarks}`],
    ['Percentage', `${record.percentage}%`],
    ['Grade', record.grade],
    ['Feedback Tier', fb.tier],
    ['CBSE Qualitative Feedback', sanitizeSpreadsheetText(fb.remark)],
    ['Overall Summary', sanitizeSpreadsheetText(record.overallSummary)],
    ['Key Strengths', sanitizeSpreadsheetText(record.strengths.join(' | '))],
    ['Improvement Plan', sanitizeSpreadsheetText(record.improvementPlan.join(' | '))],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 26 }, { wch: 72 }];
  for (let c = 0; c < 2; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (wsSummary[ref]) wsSummary[ref].s = headerStyle;
  }
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  XLSX.writeFile(
    wb,
    `${slugifyFileName(record.studentName)}-${slugifyFileName(record.examTitle)}-evaluation.xlsx`
  );
}

/**
 * Export ALL evaluated students in merit rank order into one live CSV register
 * including Rank, Roll No, Student Name, Marks, Percentage, Grade, and CBSE Qualitative Feedback.
 */
export function exportBatchEvaluationsCsv(records: SubjectiveEvaluationRecord[]): void {
  if (records.length === 0) return;

  const ranked = rankSubjectiveEvaluations(records);
  const headers = [
    'Rank',
    'Roll No',
    'Student Name',
    'Class',
    'Subject',
    'Exam Title',
    'Marks Obtained',
    'Max Marks',
    'Percentage (%)',
    'Grade',
    'Feedback Tier',
    'CBSE Qualitative Feedback',
    'Overall Summary',
    'Priority Improvements',
  ];

  const rows: Array<Array<string | number>> = ranked.map(
    ({ record: rec, rank, feedbackTier, qualitativeFeedback }) => [
      rank,
      rec.rollNo,
      rec.studentName,
      rec.className,
      rec.subject,
      rec.examTitle,
      rec.totalMarksAwarded,
      rec.totalMaxMarks,
      rec.percentage,
      rec.grade,
      feedbackTier,
      qualitativeFeedback,
      rec.overallSummary,
      rec.improvementPlan.join('; '),
    ]
  );

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `subjective-class-evaluation-batch-${records.length}-students.csv`);
}

/**
 * Export ALL evaluated students in merit rank order into a styled 2-sheet Excel (.xlsx) workbook:
 * Sheet 1: Class Marks Register (Rank, Roll No, Student Name, Marks, Percentage, Grade, CBSE Qualitative Feedback)
 * Sheet 2: Detailed Per-Question Feedback (every question across all students)
 */
export function exportBatchEvaluationsExcel(records: SubjectiveEvaluationRecord[]): void {
  if (records.length === 0) return;

  const ranked = rankSubjectiveEvaluations(records);
  const wb = XLSX.utils.book_new();
  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
    fill: { fgColor: { rgb: '1E293B' } },
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  };

  // Sheet 1: Class Marks Register (Merit-Ranked)
  const regHeaders = [
    'Rank',
    'Roll No',
    'Student Name',
    'Class',
    'Subject',
    'Exam Title',
    'Marks Obtained',
    'Max Marks',
    'Percentage (%)',
    'Grade',
    'Feedback Tier',
    'CBSE Qualitative Feedback',
    'Overall Summary',
    'Priority Improvements',
  ];

  const regRows = ranked.map(({ record: rec, rank, feedbackTier, qualitativeFeedback }) => [
    rank,
    sanitizeSpreadsheetText(rec.rollNo),
    sanitizeSpreadsheetText(rec.studentName),
    sanitizeSpreadsheetText(rec.className),
    sanitizeSpreadsheetText(rec.subject),
    sanitizeSpreadsheetText(rec.examTitle),
    rec.totalMarksAwarded,
    rec.totalMaxMarks,
    rec.percentage,
    sanitizeSpreadsheetText(rec.grade),
    sanitizeSpreadsheetText(feedbackTier),
    sanitizeSpreadsheetText(qualitativeFeedback),
    sanitizeSpreadsheetText(rec.overallSummary),
    sanitizeSpreadsheetText(rec.improvementPlan.join('; ')),
  ]);

  const wsReg = XLSX.utils.aoa_to_sheet([regHeaders, ...regRows]);
  wsReg['!cols'] = [
    { wch: 8 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 10 },
    { wch: 18 },
    { wch: 52 },
    { wch: 36 },
    { wch: 42 },
  ];
  for (let c = 0; c < regHeaders.length; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (wsReg[ref]) wsReg[ref].s = headerStyle;
  }
  XLSX.utils.book_append_sheet(wb, wsReg, 'Class Marks Register');

  // Sheet 2: Detailed Question Feedback
  const detailHeaders = [
    'Rank',
    'Roll No',
    'Student Name',
    'Exam Title',
    'Question No',
    'Topic',
    'Marks Awarded',
    'Max Marks',
    'Status',
    'CBSE Qualitative Feedback',
    'Key Points Covered',
    'Missing Points',
    'Detailed Improvement Feedback',
  ];

  const detailRows: Array<Array<string | number>> = [];
  for (const { record: rec, rank, qualitativeFeedback } of ranked) {
    for (const q of rec.questions) {
      detailRows.push([
        rank,
        sanitizeSpreadsheetText(rec.rollNo),
        sanitizeSpreadsheetText(rec.studentName),
        sanitizeSpreadsheetText(rec.examTitle),
        sanitizeSpreadsheetText(q.questionNo),
        sanitizeSpreadsheetText(q.questionTopic),
        q.marksAwarded,
        q.maxMarks,
        sanitizeSpreadsheetText(q.status),
        sanitizeSpreadsheetText(qualitativeFeedback),
        sanitizeSpreadsheetText(q.keyPointsCovered.join('; ')),
        sanitizeSpreadsheetText(q.missingPoints.join('; ')),
        sanitizeSpreadsheetText(q.detailedFeedback),
      ]);
    }
  }

  const wsDetail = XLSX.utils.aoa_to_sheet([detailHeaders, ...detailRows]);
  wsDetail['!cols'] = [
    { wch: 8 },
    { wch: 12 },
    { wch: 22 },
    { wch: 22 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 44 },
    { wch: 28 },
    { wch: 28 },
    { wch: 44 },
  ];
  for (let c = 0; c < detailHeaders.length; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (wsDetail[ref]) wsDetail[ref].s = headerStyle;
  }
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Question-Wise Feedback');

  XLSX.writeFile(wb, `subjective-class-evaluation-batch-${records.length}-students.xlsx`);
}
