import { GraduationCap } from 'lucide-react';
import {
  GRADE_SCALE,
  SUBJECT_LIST,
  type SchoolMetadata,
  type StudentResult,
} from '../utils/reportCardEngine';
import '../styles/report-card-print.css';

export type ReportCardMode = 'cumulative' | 'half-yearly' | 'annual';

interface ReportCardSheetProps {
  student: StudentResult;
  metadata: SchoolMetadata;
  mode: ReportCardMode;
  promotedToOverride?: string;
  pageBreakBefore?: boolean;
  pageBreakAfter?: boolean;
  forPdfCapture?: boolean;
}

function formatMarkDisplay(val: number | null, absent: boolean): string {
  if (absent) return 'AB';
  if (val === null) return '0';
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function ReportCardSheet({
  student,
  metadata,
  mode,
  promotedToOverride,
  pageBreakBefore = false,
  pageBreakAfter = false,
  forPdfCapture = false,
}: ReportCardSheetProps) {
  const promotedText = (promotedToOverride ?? metadata.promotedToClass).trim() || 'Next Class';
  const workingDays = student.workingDaysTotal ?? metadata.totalWorkingDays ?? 210;

  const attendanceDisplay = (() => {
    if (mode === 'half-yearly') {
      const present = student.attendanceHy ?? student.attendanceTotal;
      const denom = metadata.hyWorkingDays || workingDays;
      return present !== null ? `${present} / ${denom}` : `— / ${denom}`;
    }
    if (mode === 'annual') {
      const present = student.attendanceAnnual ?? student.attendanceTotal;
      const denom = metadata.annualWorkingDays || workingDays;
      return present !== null ? `${present} / ${denom}` : `— / ${denom}`;
    }
    return student.attendanceTotal !== null
      ? `${student.attendanceTotal} / ${workingDays}`
      : `— / ${workingDays}`;
  })();

  const cardTitle =
    mode === 'cumulative'
      ? "STUDENT'S PROGRESS CARD"
      : mode === 'half-yearly'
      ? 'HALF YEARLY REPORT CARD'
      : 'ANNUAL REPORT CARD';

  const classSectionDisplay =
    student.classDiv?.trim() ||
    [metadata.className, metadata.section].filter(Boolean).join(' - ');

  return (
    <article
      data-report-card-page="true"
      className={`report-card-a4 box-border overflow-hidden bg-white text-slate-950 ${
        forPdfCapture
          ? 'w-[794px] max-w-[794px] p-0 border-0 shadow-none'
          : 'border border-slate-300 shadow-sm mx-auto max-w-[210mm] p-5 sm:p-6 print:border-0 print:shadow-none print:p-0'
      } ${pageBreakBefore ? 'print-page-break' : ''} ${pageBreakAfter ? 'print-page-after' : ''}`}
    >
      {/* Outer Official Institutional Double Border */}
      <div className="report-card-frame box-border overflow-hidden border-2 border-slate-900 p-1 bg-white">
        <div
          className={`box-border overflow-hidden border border-slate-800 space-y-3 bg-white ${
            forPdfCapture ? 'p-4' : 'p-3.5 sm:p-4'
          }`}
        >
          {/* 1. TOP HEADER: Logo Left + School Info Centered */}
          <header
            className={`report-card-section break-inside-avoid grid items-center gap-3 pb-2.5 border-b-2 border-slate-900 ${
              forPdfCapture
                ? 'grid-cols-[80px_1fr_80px]'
                : 'grid-cols-[68px_1fr_68px] sm:grid-cols-[80px_1fr_80px]'
            }`}
          >
            <div
              className={`border border-slate-400 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 ${
                forPdfCapture ? 'w-[78px] h-[78px]' : 'w-[68px] h-[68px] sm:w-[78px] sm:h-[78px]'
              }`}
            >
              {metadata.logoDataUrl ? (
                <img
                  src={metadata.logoDataUrl}
                  alt="School Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center px-1 text-emerald-900">
                  <GraduationCap className="w-7 h-7 stroke-[1.75]" />
                  <span className="text-[8px] font-bold tracking-wider uppercase mt-0.5 leading-tight">
                    School Seal
                  </span>
                </div>
              )}
            </div>

            <div className="text-center space-y-0.5">
              <h2
                className={`font-extrabold tracking-wide text-slate-950 uppercase leading-tight ${
                  forPdfCapture ? 'text-xl' : 'text-base sm:text-xl'
                }`}
              >
                {metadata.schoolName || 'SCHOOL NAME'}
              </h2>
              {metadata.address && (
                <p
                  className={`font-medium text-slate-800 leading-snug ${
                    forPdfCapture ? 'text-xs' : 'text-[11px] sm:text-xs'
                  }`}
                >
                  {metadata.address}
                </p>
              )}
              {(metadata.phone || metadata.email) && (
                <p
                  className={`text-slate-700 font-medium ${
                    forPdfCapture ? 'text-[11px]' : 'text-[10px] sm:text-[11px]'
                  }`}
                >
                  {[
                    metadata.phone ? `Phone: ${metadata.phone}` : '',
                    metadata.email ? `Email: ${metadata.email}` : '',
                  ]
                    .filter(Boolean)
                    .join('  |  ')}
                </p>
              )}
              <div className="pt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span className="inline-block border-y-2 border-slate-900 px-3 py-0.5 text-xs sm:text-sm font-extrabold tracking-wider text-slate-950 uppercase">
                  {cardTitle}
                </span>
              </div>
              <p className="text-[11px] font-bold text-slate-800 pt-0.5">
                Academic Session: <span className="font-mono-tabular">{metadata.academicYear || '2025–2026'}</span>
              </p>
            </div>

            {/* Right balance column (shows Rank / Roll reference on print cleanly) */}
            <div className="text-right self-start text-[10px] text-slate-700 font-mono-tabular leading-tight">
              {student.grNumber && (
                <div>
                  <span className="font-semibold text-slate-500 block">G.R. No.</span>
                  <span className="font-bold text-slate-900">{student.grNumber}</span>
                </div>
              )}
            </div>
          </header>

          {/* 2. STUDENT METADATA STRIP */}
          <section className="report-card-section break-inside-avoid grid grid-cols-12 border border-slate-800 bg-slate-50/70 text-[11px] sm:text-xs">
            <div className="col-span-3 px-2.5 py-1.5 border-r border-slate-800">
              <span className="text-[10px] font-semibold text-slate-600 block">Roll No.</span>
              <span className="font-bold text-slate-950 font-mono-tabular text-sm">{student.rollNo}</span>
            </div>
            <div className="col-span-6 px-2.5 py-1.5 border-r border-slate-800">
              <span className="text-[10px] font-semibold text-slate-600 block">Student&apos;s Name</span>
              <span className="font-extrabold text-slate-950 uppercase tracking-tight text-sm">
                {student.name}
              </span>
            </div>
            <div className="col-span-3 px-2.5 py-1.5">
              <span className="text-[10px] font-semibold text-slate-600 block">Class &amp; Sec.</span>
              <span className="font-bold text-slate-950 text-sm">{classSectionDisplay}</span>
            </div>
          </section>

          {/* 3. MAIN MARKS TABLE */}
          {mode === 'cumulative' ? (
            <section
              className={`report-card-section report-card-table-wrap break-inside-avoid ${
                forPdfCapture ? 'overflow-hidden' : 'overflow-x-auto print:overflow-hidden'
              }`}
            >
              <table
                className={`w-full border-collapse border border-slate-900 tabular-nums ${
                  forPdfCapture ? 'text-[11px]' : 'text-[10px] sm:text-[11px]'
                }`}
              >
                <thead>
                  <tr className="bg-slate-200/80 text-slate-950 font-bold">
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-1.5 text-center w-8">
                      Sl. No.
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-2 py-1.5 text-left min-w-[76px]">
                      Subject
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-1.5 py-1 text-center bg-slate-100">
                      HALF YEARLY EXAM
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-1.5 py-1 text-center bg-slate-200/70">
                      ANNUAL EXAM
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1.5 py-1 text-center bg-slate-100">
                      IA &amp; AC
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-1.5 py-1 text-center bg-emerald-100/70">
                      FINAL RESULT (ANNUAL 80% + IA 20%)
                    </th>
                  </tr>
                  <tr className="bg-slate-50 text-slate-900 font-semibold text-[9.5px] leading-tight">
                    <th className="border border-slate-900 px-1 py-1 text-center">Total Marks</th>
                    <th className="border border-slate-900 px-1 py-1 text-center">Marks Obt.</th>
                    <th className="border border-slate-900 px-1 py-1 text-center">Grade</th>

                    <th className="border border-slate-900 px-1 py-1 text-center">Total Marks</th>
                    <th className="border border-slate-900 px-1 py-1 text-center">Marks Obt.</th>
                    <th className="border border-slate-900 px-1 py-1 text-center">Grade</th>

                    <th className="border border-slate-900 px-1 py-1 text-center">Total Marks</th>
                    <th className="border border-slate-900 px-1 py-1 text-center">Marks Obt.</th>

                    <th className="border border-slate-900 px-1 py-1 text-center bg-emerald-50/70">
                      Marks Obt. (100)
                    </th>
                    <th className="border border-slate-900 px-1 py-1 text-center bg-emerald-50/70">Grade</th>
                    <th className="border border-slate-900 px-1.5 py-1 text-center bg-emerald-50/70">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {SUBJECT_LIST.map((subj, idx) => {
                    const m = student.subjects[subj.code];
                    const isFail = m.finalMarks < 33;
                    return (
                      <tr key={subj.code} className={idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'}>
                        <td className="border border-slate-900 px-1.5 py-1.5 text-center font-mono-tabular">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-900 px-2 py-1.5 font-bold text-slate-950">
                          <span>{subj.shortLabel}</span>
                          <span className="block text-[9px] font-normal text-slate-600 leading-tight">
                            {subj.fullName}
                          </span>
                        </td>

                        {/* Half-Yearly */}
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular text-slate-600">
                          100
                        </td>
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular font-semibold">
                          {formatMarkDisplay(m.hyMarks, m.hyAbsent)}
                        </td>
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular">
                          {m.hyGrade}
                        </td>

                        {/* Annual */}
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular text-slate-600">
                          100
                        </td>
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular font-semibold">
                          {formatMarkDisplay(m.annualMarks, m.annualAbsent)}
                        </td>
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular">
                          {m.annualGrade}
                        </td>

                        {/* IA & AC */}
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular text-slate-600">
                          20
                        </td>
                        <td className="border border-slate-900 px-1 py-1.5 text-center font-mono-tabular font-semibold">
                          {formatMarkDisplay(m.iaMarks, m.iaAbsent)}
                        </td>

                        {/* Final Result */}
                        <td
                          className={`border border-slate-900 px-1 py-1.5 text-center font-mono-tabular font-extrabold ${
                            isFail ? 'text-red-700 bg-red-50/70' : 'text-slate-950 bg-emerald-50/30'
                          }`}
                        >
                          {m.finalMarks}
                        </td>
                        <td
                          className={`border border-slate-900 px-1 py-1.5 text-center font-mono-tabular font-bold ${
                            isFail ? 'text-red-700 bg-red-50/70' : 'text-slate-950 bg-emerald-50/30'
                          }`}
                        >
                          {m.finalGrade}
                        </td>
                        <td
                          className={`border border-slate-900 px-1.5 py-1.5 text-center text-[10px] font-medium ${
                            isFail ? 'text-red-700 bg-red-50/70' : 'text-slate-800 bg-emerald-50/30'
                          }`}
                        >
                          {m.finalRemark}
                        </td>
                      </tr>
                    );
                  })}

                  {/* BOLD TOTAL ROW */}
                  <tr className="bg-slate-200/80 font-extrabold text-slate-950">
                    <td colSpan={2} className="border border-slate-900 px-2 py-2 text-right uppercase tracking-wide">
                      TOTAL
                    </td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">600</td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">
                      {student.hyTotal}
                    </td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">
                      {student.hyGrade}
                    </td>

                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">600</td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">
                      {student.annualTotal}
                    </td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">
                      {student.annualGrade}
                    </td>

                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">120</td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular">
                      {student.iaTotal}
                    </td>

                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular bg-emerald-100/80">
                      {student.finalTotal} / 600
                    </td>
                    <td className="border border-slate-900 px-1 py-2 text-center font-mono-tabular bg-emerald-100/80">
                      {student.finalGrade}
                    </td>
                    <td className="border border-slate-900 px-1.5 py-2 text-center text-[10px] bg-emerald-100/80">
                      {student.finalRemark}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          ) : (
            /* TERM-WISE REPORT CARD TABLE (HALF-YEARLY OR ANNUAL) */
            <section
              className={`report-card-section report-card-table-wrap break-inside-avoid ${
                forPdfCapture ? 'overflow-hidden' : 'overflow-x-auto print:overflow-hidden'
              }`}
            >
              <table className="w-full border-collapse border border-slate-900 text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-200/80 text-slate-950 font-bold">
                    <th className="border border-slate-900 px-2 py-2 text-center w-12">Sl. No.</th>
                    <th className="border border-slate-900 px-3 py-2 text-left">Subject</th>
                    <th className="border border-slate-900 px-2 py-2 text-center w-24">Total Marks</th>
                    <th className="border border-slate-900 px-2 py-2 text-center w-28">Marks Obtained</th>
                    <th className="border border-slate-900 px-2 py-2 text-center w-24">Subject Grade</th>
                    <th className="border border-slate-900 px-3 py-2 text-center w-36">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {SUBJECT_LIST.map((subj, idx) => {
                    const m = student.subjects[subj.code];
                    const isHy = mode === 'half-yearly';
                    const markVal = isHy ? m.hyMarks : m.annualMarks;
                    const isAbsent = isHy ? m.hyAbsent : m.annualAbsent;
                    const grade = isHy ? m.hyGrade : m.annualGrade;
                    const remark = isHy ? m.hyRemark : m.annualRemark;
                    const isLow = (markVal ?? 0) < 33;

                    return (
                      <tr key={subj.code} className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                        <td className="border border-slate-900 px-2 py-2 text-center font-mono-tabular">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-900 px-3 py-2 font-bold text-slate-950">
                          {subj.shortLabel}{' '}
                          <span className="font-normal text-slate-600">— {subj.fullName}</span>
                        </td>
                        <td className="border border-slate-900 px-2 py-2 text-center font-mono-tabular text-slate-600">
                          100
                        </td>
                        <td
                          className={`border border-slate-900 px-2 py-2 text-center font-mono-tabular font-bold ${
                            isLow ? 'text-red-700 bg-red-50/70' : 'text-slate-950'
                          }`}
                        >
                          {formatMarkDisplay(markVal, isAbsent)}
                        </td>
                        <td
                          className={`border border-slate-900 px-2 py-2 text-center font-mono-tabular font-bold ${
                            isLow ? 'text-red-700 bg-red-50/70' : 'text-slate-950'
                          }`}
                        >
                          {grade}
                        </td>
                        <td
                          className={`border border-slate-900 px-3 py-2 text-center text-[11px] ${
                            isLow ? 'text-red-700 bg-red-50/70 font-semibold' : 'text-slate-800'
                          }`}
                        >
                          {remark}
                        </td>
                      </tr>
                    );
                  })}

                  <tr className="bg-slate-200/80 font-extrabold text-slate-950">
                    <td colSpan={2} className="border border-slate-900 px-3 py-2 text-right uppercase">
                      TOTAL
                    </td>
                    <td className="border border-slate-900 px-2 py-2 text-center font-mono-tabular">600</td>
                    <td className="border border-slate-900 px-2 py-2 text-center font-mono-tabular">
                      {mode === 'half-yearly' ? student.hyTotal : student.annualTotal}
                    </td>
                    <td className="border border-slate-900 px-2 py-2 text-center font-mono-tabular">
                      {mode === 'half-yearly' ? student.hyGrade : student.annualGrade}
                    </td>
                    <td className="border border-slate-900 px-3 py-2 text-center">
                      {mode === 'half-yearly' ? student.hyRemark : student.annualRemark}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* 4. SUMMARY FOOTER BOX: Attendance, Conduct, Promotion & Term Comparison */}
          <section className="report-card-section break-inside-avoid grid grid-cols-12 gap-2.5 text-[11px]">
            <div
              className={`border border-slate-900 divide-y divide-slate-800 ${
                forPdfCapture ? 'col-span-6' : 'col-span-12 sm:col-span-6 print:col-span-6'
              }`}
            >
              <div className="grid grid-cols-2 px-2.5 py-1.5">
                <span className="font-semibold text-slate-700">Attendance (Present / Days)</span>
                <span className="font-bold font-mono-tabular text-right text-slate-950">
                  {attendanceDisplay}
                </span>
              </div>
              <div className="grid grid-cols-2 px-2.5 py-1.5">
                <span className="font-semibold text-slate-700">Code of Conduct</span>
                <span className="font-bold text-right text-slate-950">
                  {student.codeOfConduct || 'Good'}
                </span>
              </div>
              <div className="grid grid-cols-2 px-2.5 py-1.5">
                <span className="font-semibold text-slate-700">Result Status</span>
                <span
                  className={`font-extrabold text-right ${
                    student.isPass ? 'text-emerald-800' : 'text-red-700'
                  }`}
                >
                  {student.isPass ? 'PASSED' : 'NEEDS ATTENTION'}
                </span>
              </div>
              <div className="grid grid-cols-2 px-2.5 py-1.5 bg-slate-50">
                <span className="font-semibold text-slate-700">Promoted To Class</span>
                <span className="font-extrabold text-right text-slate-950">
                  {mode === 'half-yearly' ? '— (Mid-Session)' : promotedText}
                </span>
              </div>
            </div>

            <div
              className={`border border-slate-900 ${
                forPdfCapture ? 'col-span-6' : 'col-span-12 sm:col-span-6 print:col-span-6'
              }`}
            >
              <div className="bg-slate-200/80 px-2.5 py-1 font-bold text-slate-950 border-b border-slate-900 text-center text-[10.5px] uppercase tracking-wide">
                Term-Wise Overall Performance Summary
              </div>
              <table className="w-full border-collapse text-[10.5px] tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-800 text-slate-700 font-semibold">
                    <th className="px-2 py-1 text-left border-r border-slate-800">Term</th>
                    <th className="px-2 py-1 text-center border-r border-slate-800">Total</th>
                    <th className="px-2 py-1 text-center border-r border-slate-800">Percentage</th>
                    <th className="px-2 py-1 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  <tr>
                    <td className="px-2 py-1 font-semibold border-r border-slate-800">Half-Yearly</td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.hyTotal} / 600
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.hyPercent.toFixed(2)}%
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular font-bold">
                      {student.hyGrade}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-semibold border-r border-slate-800">Annual Exam</td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.annualTotal} / 600
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.annualPercent.toFixed(2)}%
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular font-bold">
                      {student.annualGrade}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50/70 font-extrabold">
                    <td className="px-2 py-1 border-r border-slate-800">Cumulative Final</td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.finalTotal} / 600
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular border-r border-slate-800">
                      {student.finalPercent.toFixed(2)}%
                    </td>
                    <td className="px-2 py-1 text-center font-mono-tabular">
                      {student.finalGrade}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. GRADING SYSTEM REFERENCE TABLE (A1 to F) */}
          <section className="report-card-section break-inside-avoid border border-slate-900">
            <div className="bg-slate-100 px-2.5 py-1 border-b border-slate-900 text-[10px] font-bold text-slate-900 uppercase tracking-wide text-center">
              Grading System Reference Scale
            </div>
            <table className="w-full border-collapse text-[9.5px] sm:text-[10px] tabular-nums">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-800 font-bold text-slate-800">
                  <th className="px-1.5 py-1 border-r border-slate-800 text-left">Marks (%)</th>
                  {GRADE_SCALE.map((g, i) => (
                    <th
                      key={g.grade}
                      className={`px-1 py-1 text-center font-mono-tabular ${
                        i < GRADE_SCALE.length - 1 ? 'border-r border-slate-800' : ''
                      }`}
                    >
                      {g.rangeLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-800 font-extrabold text-slate-950">
                  <td className="px-1.5 py-1 border-r border-slate-800 bg-slate-50 font-bold">Grade</td>
                  {GRADE_SCALE.map((g, i) => (
                    <td
                      key={g.grade}
                      className={`px-1 py-1 text-center font-mono-tabular ${
                        i < GRADE_SCALE.length - 1 ? 'border-r border-slate-800' : ''
                      }`}
                    >
                      {g.grade}
                    </td>
                  ))}
                </tr>
                <tr className="text-slate-700">
                  <td className="px-1.5 py-1 border-r border-slate-800 bg-slate-50 font-bold text-slate-800">
                    Remarks
                  </td>
                  {GRADE_SCALE.map((g, i) => (
                    <td
                      key={g.grade}
                      className={`px-1 py-1 text-center leading-tight ${
                        i < GRADE_SCALE.length - 1 ? 'border-r border-slate-800' : ''
                      }`}
                    >
                      {g.remark}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </section>

          {/* 6. SIGNATURE ROW */}
          <footer className="report-card-section break-inside-avoid grid grid-cols-3 gap-4 pt-9 pb-1 px-2 text-center text-[11px] text-slate-900">
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[170px] border-t border-slate-900 pt-1.5">
                <p className="font-bold leading-tight">Signature of Class Teacher</p>
                {metadata.classTeacher && (
                  <p className="text-[10px] text-slate-700 font-medium mt-0.5">
                    ({metadata.classTeacher})
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-full max-w-[180px] border-t border-slate-900 pt-1.5">
                <p className="font-bold leading-tight">Signature of the Headmaster</p>
                {metadata.principalName && (
                  <p className="text-[10px] text-slate-700 font-medium mt-0.5">
                    ({metadata.principalName})
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-full max-w-[160px] border-t border-slate-900 pt-1.5">
                <p className="font-bold leading-tight">Parents Signature</p>
                <p className="text-[10px] text-slate-500 mt-0.5">&nbsp;</p>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </article>
  );
}
