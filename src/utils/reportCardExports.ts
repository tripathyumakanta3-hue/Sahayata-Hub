import XLSX from 'xlsx-js-style';
import {
  SUBJECT_LIST,
  computeClassAnalytics,
  buildSampleWorkbookData,
  type ParsedWorkbookData,
} from './reportCardEngine';

const BORDER_THIN = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

const HEADER_STYLE = {
  font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
  fill: { fgColor: { rgb: '0B6238' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: BORDER_THIN,
};

const SUBHEADER_STYLE = {
  font: { bold: true, color: { rgb: '0F172A' }, sz: 10 },
  fill: { fgColor: { rgb: 'E2E8F0' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: BORDER_THIN,
};

const TITLE_STYLE = {
  font: { bold: true, color: { rgb: '0B6238' }, sz: 13 },
  alignment: { horizontal: 'left', vertical: 'center' },
};

const CELL_LEFT = {
  font: { sz: 10, color: { rgb: '0F172A' } },
  alignment: { horizontal: 'left', vertical: 'center' },
  border: BORDER_THIN,
};

const CELL_CENTER = {
  font: { sz: 10, color: { rgb: '0F172A' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_THIN,
};

const CELL_FAIL = {
  font: { bold: true, sz: 10, color: { rgb: 'B91C1C' } },
  fill: { fgColor: { rgb: 'FEF2F2' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_THIN,
};

const CELL_PASS = {
  font: { bold: true, sz: 10, color: { rgb: '15803D' } },
  fill: { fgColor: { rgb: 'F0FDF4' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_THIN,
};

function styleRange(
  ws: XLSX.WorkSheet,
  startRow: number,
  endRow: number,
  startCol: number,
  endCol: number,
  styleObj: Record<string, unknown>
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) ws[addr] = { t: 's', v: '' };
      ws[addr].s = styleObj;
    }
  }
}

function sanitizeSlug(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'School'
  );
}

/**
 * Exports a comprehensive multi-sheet Result Analysis Excel workbook (.xlsx)
 */
export function exportResultAnalysisExcel(data: ParsedWorkbookData): void {
  const analytics = computeClassAnalytics(data.students);
  const { metadata } = data;
  const wb = XLSX.utils.book_new();

  // ---------------- Sheet 1: Summary & Grade Distribution ----------------
  const summaryRows: unknown[][] = [
    [`${metadata.schoolName} — RESULT ANALYSIS SUMMARY`],
    [`Class: ${metadata.className} (${metadata.section}) | Academic Year: ${metadata.academicYear} | Class Teacher: ${metadata.classTeacher}`],
    [],
    ['KEY PERFORMANCE METRIC', 'VALUE', 'DETAILS'],
    ['Total Students on Roll', analytics.totalStudents, ''],
    ['Students Appeared', analytics.appearedCount, ''],
    ['Passed (All Subjects >= 33)', analytics.passCount, `${analytics.passPercent}% Pass Rate`],
    ['Needs Attention / Remedial', analytics.failCount, 'Scored < 33 in one or more subjects'],
    ['Class Mean (Final Total / 600)', analytics.classMeanTotal, `${analytics.classMeanPercent}% Mean`],
    [
      'Highest Score (Final / 600)',
      analytics.highestStudent ? analytics.highestStudent.finalTotal : '-',
      analytics.highestStudent
        ? `${analytics.highestStudent.name} (Roll ${analytics.highestStudent.rollNo}, ${analytics.highestStudent.finalPercent}%, ${analytics.highestStudent.finalGrade})`
        : '',
    ],
    [
      'Lowest Score (Final / 600)',
      analytics.lowestStudent ? analytics.lowestStudent.finalTotal : '-',
      analytics.lowestStudent
        ? `${analytics.lowestStudent.name} (Roll ${analytics.lowestStudent.rollNo}, ${analytics.lowestStudent.finalPercent}%, ${analytics.lowestStudent.finalGrade})`
        : '',
    ],
    [],
    ['GRADE DISTRIBUTION (CUMULATIVE FINAL)', 'STUDENTS', 'SHARE (%)', 'REMARKS'],
    ...analytics.gradeDistribution.map((g) => [g.grade, g.count, `${g.percent}%`, g.remark]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 18 }, { wch: 44 }, { wch: 22 }];
  if (wsSummary['A1']) wsSummary['A1'].s = TITLE_STYLE;
  styleRange(wsSummary, 3, 3, 0, 2, HEADER_STYLE);
  styleRange(wsSummary, 4, 10, 0, 0, CELL_LEFT);
  styleRange(wsSummary, 4, 10, 1, 1, CELL_CENTER);
  styleRange(wsSummary, 4, 10, 2, 2, CELL_LEFT);
  styleRange(wsSummary, 12, 12, 0, 3, HEADER_STYLE);
  styleRange(wsSummary, 13, 13 + analytics.gradeDistribution.length - 1, 0, 2, CELL_CENTER);
  styleRange(wsSummary, 13, 13 + analytics.gradeDistribution.length - 1, 3, 3, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary & Grades');

  // ---------------- Sheet 2: Subject-Wise Performance ----------------
  const subjectRows: unknown[][] = [
    [`SUBJECT-WISE PERFORMANCE COMPARISON — ${metadata.className} (${metadata.section})`],
    [],
    [
      'Subject Code',
      'Subject Name',
      'Appeared',
      'H.Y Mean (/100)',
      'Annual Mean (/100)',
      'IA Mean (/20)',
      'Final Mean (/100)',
      'Highest Final',
      'Lowest Final',
      'Pass Count (>=33)',
      'Pass %',
    ],
    ...analytics.subjectStats.map((s) => [
      s.shortLabel,
      s.fullName,
      s.appearedCount,
      s.hyMean,
      s.annualMean,
      s.iaMean,
      s.finalMean,
      s.highestFinal,
      s.lowestFinal,
      s.passCount,
      `${s.passPercent}%`,
    ]),
  ];

  const wsSubj = XLSX.utils.aoa_to_sheet(subjectRows);
  wsSubj['!cols'] = [
    { wch: 14 },
    { wch: 30 },
    { wch: 10 },
    { wch: 15 },
    { wch: 17 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 11 },
  ];
  if (wsSubj['A1']) wsSubj['A1'].s = TITLE_STYLE;
  styleRange(wsSubj, 2, 2, 0, 10, HEADER_STYLE);
  styleRange(wsSubj, 3, 3 + analytics.subjectStats.length - 1, 0, 10, CELL_CENTER);
  styleRange(wsSubj, 3, 3 + analytics.subjectStats.length - 1, 1, 1, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsSubj, 'Subject Analysis');

  // ---------------- Sheet 3: Merit Rank List ----------------
  const meritRows: unknown[][] = [
    [`MERIT RANK LIST — ${metadata.className} (${metadata.section}) · ${metadata.academicYear}`],
    [],
    [
      'Rank',
      'Roll No.',
      'Student Name',
      'H.Y Total (/600)',
      'Annual Total (/600)',
      'IA Total (/120)',
      'Final Total (/600)',
      'Final %',
      'Grade',
      'Remarks',
      'Result',
    ],
    ...analytics.meritList.map((s) => [
      s.rank,
      s.rollNo,
      s.name,
      s.hyTotal,
      s.annualTotal,
      s.iaTotal,
      s.finalTotal,
      `${s.finalPercent}%`,
      s.finalGrade,
      s.finalRemark,
      s.isPass ? 'PASS' : `REMEDIAL (${s.failedSubjects.join(', ')})`,
    ]),
  ];

  const wsMerit = XLSX.utils.aoa_to_sheet(meritRows);
  wsMerit['!cols'] = [
    { wch: 8 },
    { wch: 10 },
    { wch: 28 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 17 },
    { wch: 11 },
    { wch: 9 },
    { wch: 18 },
    { wch: 24 },
  ];
  if (wsMerit['A1']) wsMerit['A1'].s = TITLE_STYLE;
  styleRange(wsMerit, 2, 2, 0, 10, HEADER_STYLE);
  analytics.meritList.forEach((s, idx) => {
    const r = 3 + idx;
    styleRange(wsMerit, r, r, 0, 10, CELL_CENTER);
    const nameAddr = XLSX.utils.encode_cell({ r, c: 2 });
    if (wsMerit[nameAddr]) wsMerit[nameAddr].s = CELL_LEFT;
    const statusAddr = XLSX.utils.encode_cell({ r, c: 10 });
    if (wsMerit[statusAddr]) wsMerit[statusAddr].s = s.isPass ? CELL_PASS : CELL_FAIL;
  });
  XLSX.utils.book_append_sheet(wb, wsMerit, 'Merit Rank List');

  // ---------------- Sheet 4: Remedial / Needs Attention List ----------------
  const remedialRows: unknown[][] = [
    [`NEEDS ATTENTION / REMEDIAL LIST (SUBJECT MARKS < 33)`],
    [],
    ['Roll No.', 'Student Name', 'Failed Count', 'Failed Subjects (Final Marks)', 'Final Total (/600)', 'Final %', 'Grade'],
    ...analytics.remedialList.map((s) => [
      s.rollNo,
      s.name,
      s.failedSubjects.length,
      s.failedSubjects
        .map((code) => {
          const meta = SUBJECT_LIST.find((m) => m.code === code);
          return `${meta?.shortLabel ?? code} (${s.subjects[code].finalMarks})`;
        })
        .join(', '),
      s.finalTotal,
      `${s.finalPercent}%`,
      s.finalGrade,
    ]),
  ];
  const wsRem = XLSX.utils.aoa_to_sheet(remedialRows);
  wsRem['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 14 }, { wch: 36 }, { wch: 18 }, { wch: 11 }, { wch: 9 }];
  if (wsRem['A1']) wsRem['A1'].s = TITLE_STYLE;
  styleRange(wsRem, 2, 2, 0, 6, HEADER_STYLE);
  if (analytics.remedialList.length > 0) {
    styleRange(wsRem, 3, 3 + analytics.remedialList.length - 1, 0, 6, CELL_CENTER);
    styleRange(wsRem, 3, 3 + analytics.remedialList.length - 1, 1, 1, CELL_LEFT);
    styleRange(wsRem, 3, 3 + analytics.remedialList.length - 1, 3, 3, CELL_FAIL);
  }
  XLSX.utils.book_append_sheet(wb, wsRem, 'Remedial List');

  // ---------------- Sheet 5: Complete Student Marksheet ----------------
  const fullHeaders: string[] = ['Roll No.', 'Student Name', 'Class & Div', 'Attendance'];
  for (const subj of SUBJECT_LIST) {
    fullHeaders.push(`${subj.shortLabel} HY`, `${subj.shortLabel} Ann`, `${subj.shortLabel} IA`, `${subj.shortLabel} Final`, `${subj.shortLabel} Gr`);
  }
  fullHeaders.push('HY Total', 'Ann Total', 'IA Total', 'Final Total', 'Final %', 'Grade');

  const fullRows: unknown[][] = [
    fullHeaders,
    ...data.students.map((s) => {
      const row: unknown[] = [
        s.rollNo,
        s.name,
        s.classDiv,
        s.attendanceTotal !== null ? `${s.attendanceTotal}/${s.workingDaysTotal ?? metadata.totalWorkingDays}` : '-',
      ];
      for (const subj of SUBJECT_LIST) {
        const d = s.subjects[subj.code];
        row.push(d.hyMarks ?? 0, d.annualMarks ?? 0, d.iaMarks ?? 0, d.finalMarks, d.finalGrade);
      }
      row.push(s.hyTotal, s.annualTotal, s.iaTotal, s.finalTotal, `${s.finalPercent}%`, s.finalGrade);
      return row;
    }),
  ];
  const wsFull = XLSX.utils.aoa_to_sheet(fullRows);
  wsFull['!cols'] = fullHeaders.map((_, idx) => ({ wch: idx === 1 ? 26 : idx === 2 ? 14 : 10 }));
  styleRange(wsFull, 0, 0, 0, fullHeaders.length - 1, HEADER_STYLE);
  styleRange(wsFull, 1, data.students.length, 0, fullHeaders.length - 1, CELL_CENTER);
  styleRange(wsFull, 1, data.students.length, 1, 1, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsFull, 'Complete Calculated Sheet');

  const slug = sanitizeSlug(`${metadata.className}_${metadata.section}_${metadata.academicYear}`);
  XLSX.writeFile(wb, `Result_Analysis_${slug}.xlsx`);
}

/**
 * Generates and downloads a school-compatible 3-tab Excel template ('Basic Information', 'Mark Sheet', 'ATTENDANCE')
 */
export function downloadSchoolMarksheetTemplate(): void {
  const sample = buildSampleWorkbookData();
  const { metadata, students } = sample;
  const wb = XLSX.utils.book_new();

  // Tab 1: Basic Information
  const basicRows: unknown[][] = [
    ['SCHOOL BASIC INFORMATION', ''],
    ['School Name', metadata.schoolName],
    ['Address', metadata.address],
    ['Phone', metadata.phone],
    ['Email', metadata.email],
    ['Academic Year', metadata.academicYear],
    ['Class', metadata.className],
    ['Section', metadata.section],
    ['Class Teacher', metadata.classTeacher],
    ['Principal / Headmaster', metadata.principalName],
    ['Total Working Days', metadata.totalWorkingDays],
    ['Promoted To Class', metadata.promotedToClass],
  ];
  const wsBasic = XLSX.utils.aoa_to_sheet(basicRows);
  wsBasic['!cols'] = [{ wch: 26 }, { wch: 48 }];
  styleRange(wsBasic, 0, 0, 0, 1, HEADER_STYLE);
  styleRange(wsBasic, 1, basicRows.length - 1, 0, 0, SUBHEADER_STYLE);
  styleRange(wsBasic, 1, basicRows.length - 1, 1, 1, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsBasic, 'Basic Information');

  // Tab 2: Mark Sheet (Multi-row merged header matching school workbook)
  const row0: string[] = ['Roll No.', 'Student Name', 'Class & Div', 'GR Number', 'Code of Conduct'];
  const row1: string[] = ['', '', '', '', ''];
  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
    { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
    { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
    { s: { r: 0, c: 3 }, e: { r: 1, c: 3 } },
    { s: { r: 0, c: 4 }, e: { r: 1, c: 4 } },
  ];

  let colCursor = 5;
  const blocks = [
    { title: 'HALF YEARLY EXAM (100)', suffix: 'H.Y' },
    { title: 'ANNUAL EXAM (100)', suffix: 'Annual' },
    { title: 'IA & AC (20)', suffix: 'IA' },
  ];

  for (const block of blocks) {
    const startCol = colCursor;
    for (const subj of SUBJECT_LIST) {
      row0.push(colCursor === startCol ? block.title : '');
      row1.push(`${subj.shortLabel} Marks`);
      colCursor++;
    }
    merges.push({ s: { r: 0, c: startCol }, e: { r: 0, c: colCursor - 1 } });
  }

  const markDataRows = students.map((s) => {
    const r: unknown[] = [s.rollNo, s.name, s.classDiv, s.grNumber, s.codeOfConduct];
    for (const subj of SUBJECT_LIST) r.push(s.subjects[subj.code].hyMarks ?? 0);
    for (const subj of SUBJECT_LIST) r.push(s.subjects[subj.code].annualMarks ?? 0);
    for (const subj of SUBJECT_LIST) r.push(s.subjects[subj.code].iaMarks ?? 0);
    return r;
  });

  const wsMark = XLSX.utils.aoa_to_sheet([row0, row1, ...markDataRows]);
  wsMark['!merges'] = merges;
  wsMark['!cols'] = row1.map((_, i) => ({ wch: i === 1 ? 26 : i < 5 ? 15 : 12 }));
  styleRange(wsMark, 0, 0, 0, colCursor - 1, HEADER_STYLE);
  styleRange(wsMark, 1, 1, 0, colCursor - 1, SUBHEADER_STYLE);
  styleRange(wsMark, 2, 2 + markDataRows.length - 1, 0, colCursor - 1, CELL_CENTER);
  styleRange(wsMark, 2, 2 + markDataRows.length - 1, 1, 1, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsMark, 'Mark Sheet');

  // Tab 3: ATTENDANCE
  const attRows: unknown[][] = [
    ['Roll No.', 'Student Name', 'Half-Yearly Present', 'Annual Present', 'Total Present', 'Working Days'],
    ...students.map((s) => [
      s.rollNo,
      s.name,
      s.attendanceHy ?? 0,
      s.attendanceAnnual ?? 0,
      s.attendanceTotal ?? 0,
      s.workingDaysTotal ?? metadata.totalWorkingDays,
    ]),
  ];
  const wsAtt = XLSX.utils.aoa_to_sheet(attRows);
  wsAtt['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 15 }, { wch: 15 }];
  styleRange(wsAtt, 0, 0, 0, 5, HEADER_STYLE);
  styleRange(wsAtt, 1, attRows.length - 1, 0, 5, CELL_CENTER);
  styleRange(wsAtt, 1, attRows.length - 1, 1, 1, CELL_LEFT);
  XLSX.utils.book_append_sheet(wb, wsAtt, 'ATTENDANCE');

  XLSX.writeFile(wb, 'Sahayata_Hub_School_Marksheet_Template.xlsx');
}
