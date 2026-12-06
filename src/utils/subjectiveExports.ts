import * as XLSX from 'xlsx-js-style';

export type GradingStrictness = 'lenient' | 'balanced' | 'strict';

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
  detailedFeedback: string;
}

export interface SubjectiveEvaluationRecord {
  id: string;
  evaluatedAt: string;
  examTitle: string;
  subject: string;
  className: string;
  classSectionId?: string;
  studentId?: string;
  strictness: GradingStrictness;
  studentName: string;
  rollNo: string;
  totalMarksAwarded: number;
  totalMaxMarks: number;
  percentage: number;
  grade: string;
  overallSummary: string;
  strengths: string[];
  improvementPlan: string[];
  questions: EvaluatedQuestionItem[];
  answerCopyPurgedAt?: string;
  cleanupJobId?: string;
}

const STORAGE_SUBJECTIVE_KEY = 'sahayata_hub_subjective_evals_v1';

export function computeLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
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

  return {
    ...record,
    totalMarksAwarded,
    totalMaxMarks,
    percentage,
    grade: computeLetterGrade(percentage),
  };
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
export function exportSingleEvaluationCsv(record: SubjectiveEvaluationRecord): void {
  const headers = [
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
    'Student Response Summary',
    'Key Points Covered',
    'Missing Points',
    'Detailed Improvement Feedback',
  ];

  const rows: Array<Array<string | number>> = record.questions.map((q) => [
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
    q.studentResponseSummary,
    q.keyPointsCovered.join('; '),
    q.missingPoints.join('; '),
    q.detailedFeedback,
  ]);

  rows.push([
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
    record.grade,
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
export function exportSingleEvaluationExcel(record: SubjectiveEvaluationRecord): void {
  const wb = XLSX.utils.book_new();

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
    `Percentage: ${record.percentage}% | Grade: ${record.grade}`,
    '',
    record.totalMarksAwarded,
    record.totalMaxMarks,
    record.grade,
    sanitizeSpreadsheetText(record.overallSummary),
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
    { wch: 32 },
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

  // Sheet 2: Student Summary & Action Plan
  const summaryRows = [
    ['Field', 'Details'],
    ['Student Name', sanitizeSpreadsheetText(record.studentName)],
    ['Roll Number', sanitizeSpreadsheetText(record.rollNo)],
    ['Class', sanitizeSpreadsheetText(record.className)],
    ['Subject', sanitizeSpreadsheetText(record.subject)],
    ['Exam Title', sanitizeSpreadsheetText(record.examTitle)],
    ['Evaluated On', new Date(record.evaluatedAt).toLocaleString('en-IN')],
    ['Total Marks', `${record.totalMarksAwarded} / ${record.totalMaxMarks}`],
    ['Percentage', `${record.percentage}%`],
    ['Grade', record.grade],
    ['Overall Summary', sanitizeSpreadsheetText(record.overallSummary)],
    ['Key Strengths', sanitizeSpreadsheetText(record.strengths.join(' | '))],
    ['Improvement Plan', sanitizeSpreadsheetText(record.improvementPlan.join(' | '))],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 22 }, { wch: 68 }];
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
 * Export ALL evaluated students in the saved batch into one CSV register.
 */
export function exportBatchEvaluationsCsv(records: SubjectiveEvaluationRecord[]): void {
  if (records.length === 0) return;

  const headers = [
    'Student Name',
    'Roll No',
    'Class',
    'Subject',
    'Exam Title',
    'Question No',
    'Topic',
    'Marks Awarded',
    'Max Marks',
    'Status',
    'Detailed Feedback on Improvements',
    'Student Total',
    'Student Max',
    'Percentage (%)',
    'Grade',
  ];

  const rows: Array<Array<string | number>> = [];
  for (const rec of records) {
    for (const q of rec.questions) {
      rows.push([
        rec.studentName,
        rec.rollNo,
        rec.className,
        rec.subject,
        rec.examTitle,
        q.questionNo,
        q.questionTopic,
        q.marksAwarded,
        q.maxMarks,
        q.status,
        q.detailedFeedback,
        rec.totalMarksAwarded,
        rec.totalMaxMarks,
        rec.percentage,
        rec.grade,
      ]);
    }
  }

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `subjective-class-evaluation-batch-${records.length}-students.csv`);
}

/**
 * Export ALL evaluated students into a styled 2-sheet Excel (.xlsx) workbook:
 * Sheet 1: Class Marks Register (one row per student + question columns + total/grade/feedback)
 * Sheet 2: Detailed Per-Question Feedback (every question across all students)
 */
export function exportBatchEvaluationsExcel(records: SubjectiveEvaluationRecord[]): void {
  if (records.length === 0) return;

  const wb = XLSX.utils.book_new();
  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
    fill: { fgColor: { rgb: '1E293B' } },
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  };

  // Sheet 1: Class Marks Register
  const regHeaders = [
    'Roll No',
    'Student Name',
    'Class',
    'Subject',
    'Exam Title',
    'Marks Awarded',
    'Max Marks',
    'Percentage (%)',
    'Grade',
    'Overall Summary',
    'Priority Improvements',
  ];

  const regRows = records.map((rec) => [
    sanitizeSpreadsheetText(rec.rollNo),
    sanitizeSpreadsheetText(rec.studentName),
    sanitizeSpreadsheetText(rec.className),
    sanitizeSpreadsheetText(rec.subject),
    sanitizeSpreadsheetText(rec.examTitle),
    rec.totalMarksAwarded,
    rec.totalMaxMarks,
    rec.percentage,
    sanitizeSpreadsheetText(rec.grade),
    sanitizeSpreadsheetText(rec.overallSummary),
    sanitizeSpreadsheetText(rec.improvementPlan.join('; ')),
  ]);

  const wsReg = XLSX.utils.aoa_to_sheet([regHeaders, ...regRows]);
  wsReg['!cols'] = [
    { wch: 12 },
    { wch: 22 },
    { wch: 12 },
    { wch: 16 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 10 },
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
    'Roll No',
    'Student Name',
    'Exam Title',
    'Question No',
    'Topic',
    'Marks Awarded',
    'Max Marks',
    'Status',
    'Key Points Covered',
    'Missing Points',
    'Detailed Improvement Feedback',
  ];

  const detailRows: Array<Array<string | number>> = [];
  for (const rec of records) {
    for (const q of rec.questions) {
      detailRows.push([
        sanitizeSpreadsheetText(rec.rollNo),
        sanitizeSpreadsheetText(rec.studentName),
        sanitizeSpreadsheetText(rec.examTitle),
        sanitizeSpreadsheetText(q.questionNo),
        sanitizeSpreadsheetText(q.questionTopic),
        q.marksAwarded,
        q.maxMarks,
        sanitizeSpreadsheetText(q.status),
        sanitizeSpreadsheetText(q.keyPointsCovered.join('; ')),
        sanitizeSpreadsheetText(q.missingPoints.join('; ')),
        sanitizeSpreadsheetText(q.detailedFeedback),
      ]);
    }
  }

  const wsDetail = XLSX.utils.aoa_to_sheet([detailHeaders, ...detailRows]);
  wsDetail['!cols'] = [
    { wch: 12 },
    { wch: 22 },
    { wch: 22 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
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
