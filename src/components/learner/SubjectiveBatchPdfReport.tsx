import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  buildMeritSortedBatchReport,
  computeCbseQualitativeFeedback,
  exportBatchEvaluationsCsv,
  exportBatchEvaluationsExcel,
  rankSubjectiveEvaluations,
  type FeedbackTier,
  type SubjectiveEvaluationRecord,
} from '../../utils/subjectiveExports';

interface SubjectiveBatchPdfReportProps {
  lang: Language;
  records: SubjectiveEvaluationRecord[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  classFilter: string;
  onClassFilterChange: (cls: string) => void;
  classOptions: string[];
  schoolName: string;
  defaultClassName: string;
  defaultSubject: string;
  defaultExamTitle: string;
  isCloudSynced: boolean;
  onAdjustMark: (recordId: string, questionIndex: number, rawValue: string) => void;
  onDeleteRecord: (record: SubjectiveEvaluationRecord) => void;
}

type PdfOrientation = 'landscape' | 'portrait';

const TIER_STYLES: Record<
  FeedbackTier,
  { textColor: string; bgColor: string; borderColor: string; rangeLabel: string }
> = {
  Outstanding: {
    textColor: 'text-emerald-900',
    bgColor: 'bg-emerald-50',
    borderColor: 'border-emerald-300',
    rangeLabel: '≥ 90%',
  },
  Excellent: {
    textColor: 'text-teal-900',
    bgColor: 'bg-teal-50',
    borderColor: 'border-teal-300',
    rangeLabel: '75–89%',
  },
  Good: {
    textColor: 'text-indigo-900',
    bgColor: 'bg-indigo-50',
    borderColor: 'border-indigo-300',
    rangeLabel: '60–74%',
  },
  Satisfactory: {
    textColor: 'text-amber-900',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    rangeLabel: '40–59%',
  },
  'Needs Improvement': {
    textColor: 'text-rose-900',
    bgColor: 'bg-rose-50',
    borderColor: 'border-rose-300',
    rangeLabel: '< 40%',
  },
};

function sanitizeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'evaluation-report'
  );
}

export function SubjectiveBatchPdfReport({
  lang,
  records,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  classFilter,
  onClassFilterChange,
  classOptions,
  schoolName,
  defaultClassName,
  defaultSubject,
  defaultExamTitle,
  isCloudSynced,
  onAdjustMark,
  onDeleteRecord,
}: SubjectiveBatchPdfReportProps) {
  const isOr = lang === 'or';
  const [orientation, setOrientation] = useState<PdfOrientation>('landscape');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);

  const reportHeaderRef = useRef<HTMLDivElement | null>(null);
  const tableWrapperRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const reportFooterRef = useRef<HTMLDivElement | null>(null);

  // Clean up isolated print body class on unmount or afterprint
  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('subjective-pdf-print-active');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('subjective-pdf-print-active');
    };
  }, []);

  const rankedVisible = useMemo(() => rankSubjectiveEvaluations(records), [records]);

  const exportTargetRecords = useMemo(() => {
    const checked = rankedVisible
      .filter((entry) => selectedIds.has(entry.record.id))
      .map((entry) => entry.record);
    return checked.length > 0 ? checked : rankedVisible.map((entry) => entry.record);
  }, [rankedVisible, selectedIds]);

  const allVisibleSelected =
    rankedVisible.length > 0 && rankedVisible.every((entry) => selectedIds.has(entry.record.id));

  const resolvedExamTitle =
    exportTargetRecords[0]?.examTitle || defaultExamTitle || 'Subjective Evaluation';
  const resolvedClassName =
    classFilter !== 'ALL'
      ? classFilter
      : exportTargetRecords[0]?.className || defaultClassName || 'Class 10';
  const resolvedSubject =
    exportTargetRecords[0]?.subject || defaultSubject || 'Science';
  const reportDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const structuredReport = useMemo(
    () =>
      buildMeritSortedBatchReport({
        records: exportTargetRecords,
        schoolName,
        subject: resolvedSubject,
        dateIso: reportDate,
      }),
    [exportTargetRecords, schoolName, resolvedSubject, reportDate]
  );

  const summaryStats = useMemo(() => {
    const students = structuredReport.evaluated_students;
    if (students.length === 0) {
      return { avgMarks: 0, avgPct: 0, highestMarks: 0, highestPct: 0 };
    }
    const totalMarks = students.reduce((acc, s) => acc + s.marks_obtained, 0);
    const totalPct = students.reduce((acc, s) => acc + s.percentage, 0);
    return {
      avgMarks: Math.round((totalMarks / students.length) * 10) / 10,
      avgPct: Math.round((totalPct / students.length) * 10) / 10,
      highestMarks: students[0].marks_obtained,
      highestPct: students[0].percentage,
    };
  }, [structuredReport]);

  const handlePrintA4 = () => {
    if (exportTargetRecords.length === 0) return;
    setEditingRecordId(null);
    document.body.classList.add('subjective-pdf-print-active');
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  /**
   * Generates a multi-page A4 PDF (Landscape or Portrait) from the single-pass report table
   * using html2canvas-pro + jsPDF. Preserves Odia, Hindi, and English scripts natively with
   * zero mid-row splits across pages. Works identically on mobile and desktop viewports.
   */
  const handleDownloadA4Pdf = async () => {
    if (exportTargetRecords.length === 0) return;
    const headerEl = reportHeaderRef.current;
    const tableEl = tableRef.current;
    const wrapperEl = tableWrapperRef.current;
    const footerEl = reportFooterRef.current;
    if (!headerEl || !tableEl || !wrapperEl) return;

    setExportingPdf(true);
    setPdfError(null);
    setEditingRecordId(null);

    const isLandscape = orientation === 'landscape';
    const captureWidthPx = isLandscape ? 1160 : 800;

    // Temporarily reveal the printable 5-column table when triggered from a mobile viewport
    const wasHidden = window.getComputedStyle(wrapperEl).display === 'none';
    const prevWrapperStyle = wrapperEl.getAttribute('style') || '';

    try {
      if (wasHidden) {
        wrapperEl.style.display = 'block';
        wrapperEl.style.position = 'fixed';
        wrapperEl.style.left = '-99999px';
        wrapperEl.style.top = '0';
        wrapperEl.style.width = `${captureWidthPx}px`;
        wrapperEl.style.background = '#ffffff';
        await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));
      }

      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);

      const pdf = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidthMm = isLandscape ? 297 : 210;
      const pageHeightMm = isLandscape ? 210 : 297;
      const marginMm = 8;
      const footerReserveMm = 7;
      const contentWidthMm = pageWidthMm - marginMm * 2;
      const maxContentY = pageHeightMm - marginMm - footerReserveMm;

      const captureCanvas = async (el: HTMLElement) => {
        return html2canvas(el, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          windowWidth: isLandscape ? 1280 : 900,
          ignoreElements: (node) =>
            node instanceof HTMLElement && node.classList.contains('no-print'),
        });
      };

      const stampCanvas = (
        canvas: HTMLCanvasElement,
        yMm: number,
        targetWidthMm = contentWidthMm
      ): number => {
        const imgHeightMm = (canvas.height * targetWidthMm) / canvas.width;
        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(imgData, 'JPEG', marginMm, yMm, targetWidthMm, imgHeightMm, undefined, 'FAST');
        return imgHeightMm;
      };

      // 1. Report header
      const headerCanvas = await captureCanvas(headerEl);
      let cursorY = marginMm;
      cursorY += stampCanvas(headerCanvas, cursorY) + 2;

      // 2. Reusable table header
      const theadEl = tableEl.querySelector('thead');
      let theadCanvas: HTMLCanvasElement | null = null;
      let theadHeightMm = 0;

      if (theadEl) {
        theadCanvas = await captureCanvas(theadEl as HTMLElement);
        theadHeightMm = (theadCanvas.height * contentWidthMm) / theadCanvas.width;
        cursorY += stampCanvas(theadCanvas, cursorY);
      }

      // 3. Individual student rows (skip unchecked rows when a subset is selected)
      const rowElements = Array.from(
        tableEl.querySelectorAll('tbody > tr[data-export-row="true"]')
      ) as HTMLElement[];

      for (const rowEl of rowElements) {
        const rowCanvas = await captureCanvas(rowEl);
        const rowHeightMm = (rowCanvas.height * contentWidthMm) / rowCanvas.width;

        if (cursorY + rowHeightMm > maxContentY && cursorY > marginMm + theadHeightMm + 4) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
          cursorY = marginMm;
          if (theadCanvas) {
            cursorY += stampCanvas(theadCanvas, cursorY);
          }
        }

        if (cursorY + rowHeightMm > maxContentY) {
          const availableH = Math.max(40, maxContentY - cursorY);
          const scaleFactor = availableH / rowHeightMm;
          const scaledW = contentWidthMm * scaleFactor;
          const xOffset = marginMm + (contentWidthMm - scaledW) / 2;
          const imgData = rowCanvas.toDataURL('image/jpeg', 0.92);
          pdf.addImage(imgData, 'JPEG', xOffset, cursorY, scaledW, availableH, undefined, 'FAST');
          cursorY += availableH;
        } else {
          cursorY += stampCanvas(rowCanvas, cursorY);
        }
      }

      // 4. Footer summary + signatures
      if (footerEl) {
        const footerCanvas = await captureCanvas(footerEl);
        const footerHeightMm = (footerCanvas.height * contentWidthMm) / footerCanvas.width;
        if (cursorY + footerHeightMm + 3 > maxContentY) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
          cursorY = marginMm;
        } else {
          cursorY += 3;
        }
        stampCanvas(footerCanvas, cursorY);
      }

      // 5. Page numbering
      const totalPages = pdf.getNumberOfPages();
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.text(
          `${structuredReport.exam_metadata.school_name} — ${structuredReport.exam_metadata.subject} (${structuredReport.exam_metadata.date})`,
          marginMm,
          pageHeightMm - 4
        );
        pdf.text(`Page ${p} of ${totalPages}`, pageWidthMm - marginMm, pageHeightMm - 4, {
          align: 'right',
        });
      }

      const fileName = `${sanitizeSlug(structuredReport.exam_metadata.school_name)}-${sanitizeSlug(
        structuredReport.exam_metadata.subject
      )}-evaluation-report-A4-${orientation}.pdf`;
      pdf.save(fileName);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'A4 PDF ତିଆରି କରିବାରେ ତ୍ରୁଟି ହେଲା।'
            : 'Could not generate A4 PDF. Please try Print A4 instead.'
      );
    } finally {
      if (wasHidden) {
        if (prevWrapperStyle) wrapperEl.setAttribute('style', prevWrapperStyle);
        else wrapperEl.removeAttribute('style');
      }
      setExportingPdf(false);
    }
  };

  if (records.length === 0) return null;

  const dynamicPageCss =
    orientation === 'landscape'
      ? '@page { size: A4 landscape; margin: 8mm; }'
      : '@page { size: A4 portrait; margin: 8mm; }';

  const hasCustomSelection =
    rankedVisible.some((e) => selectedIds.has(e.record.id)) &&
    !allVisibleSelected;

  return (
    <section
      id="subjective-batch-pdf-section"
      className="rounded-2xl border-2 border-slate-900 bg-white overflow-hidden"
    >
      <style>{dynamicPageCss}</style>

      {/* UNIFIED RESULTS HEADER & CONSOLIDATED DOWNLOAD DOCK (Hidden on Print) */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-3 no-print">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
              <span>{resolvedExamTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{resolvedClassName}</span>
              <span aria-hidden="true">·</span>
              <span>{resolvedSubject}</span>
              {isCloudSynced && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-800">
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    {isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Cloud Synced'}
                  </span>
                </>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-950">
              {isOr
                ? `ମୂଲ୍ୟାଙ୍କନ ରିପୋର୍ଟ (${exportTargetRecords.length})`
                : `Unified Evaluation Report (${exportTargetRecords.length}${
                    hasCustomSelection ? ` of ${rankedVisible.length} selected` : ''
                  })`}
            </h3>
          </div>

          {/* CONSOLIDATED PDF + EXCEL + CSV DOWNLOAD DOCK */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {classOptions.length > 1 && (
              <select
                value={classFilter}
                onChange={(e) => onClassFilterChange(e.target.value)}
                aria-label={isOr ? 'ଶ୍ରେଣୀ ଫିଲ୍ଟର' : 'Filter by class'}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[44px]"
              >
                <option value="ALL">
                  {isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ' : 'All Classes'}
                </option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}

            <div
              role="group"
              aria-label={isOr ? 'A4 ପୃଷ୍ଠା ଦିଗ' : 'A4 orientation'}
              className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 min-h-[44px] items-center"
            >
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {isOr ? 'Landscape' : 'Landscape'}
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Portrait
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadA4Pdf()}
              disabled={exportingPdf}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 text-white px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <FileDown className="w-4 h-4 shrink-0" />
              )}
              <span>
                {exportingPdf
                  ? isOr
                    ? 'PDF ତିଆରି ହେଉଛି...'
                    : 'Generating PDF...'
                  : isOr
                    ? 'PDF (A4)'
                    : 'Download PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Printer className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
            </button>

            <button
              type="button"
              onClick={() => exportBatchEvaluationsExcel(exportTargetRecords)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-emerald-900 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'Excel (.xlsx)' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={() => exportBatchEvaluationsCsv(exportTargetRecords)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-900 bg-white text-slate-950 px-3.5 py-2.5 text-xs sm:text-sm font-bold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Download className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {pdfError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            {pdfError}
          </div>
        )}
      </div>

      {/* SINGLE-PASS REPORT BODY (Serves BOTH on-screen view AND PDF/Print capture) */}
      <div className="subjective-pdf-sheet print-paper-sheet bg-white p-4 sm:p-6 print:p-0 text-slate-950">
        {/* Single Summary Header Strip */}
        <div
          ref={reportHeaderRef}
          className="pb-3.5 mb-4 border-b-2 border-slate-900 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-2"
        >
          <div>
            <h4 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
              {structuredReport.exam_metadata.school_name}
            </h4>
            <p className="text-xs text-slate-700 font-medium mt-0.5">
              {resolvedExamTitle} · {resolvedClassName} · {resolvedSubject} · {reportDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-tabular text-slate-800">
            <span>
              <strong className="font-sans text-slate-500 font-semibold">Students:</strong>{' '}
              {structuredReport.evaluated_students.length}
            </span>
            <span>
              <strong className="font-sans text-slate-500 font-semibold">Max:</strong>{' '}
              {structuredReport.exam_metadata.max_marks}
            </span>
            <span>
              <strong className="font-sans text-slate-500 font-semibold">Top:</strong>{' '}
              <span className="font-bold text-slate-950">
                {summaryStats.highestMarks} ({summaryStats.highestPct.toFixed(1)}%)
              </span>
            </span>
            <span>
              <strong className="font-sans text-slate-500 font-semibold">Avg:</strong>{' '}
              <span className="font-bold text-emerald-900">
                {summaryStats.avgMarks} ({summaryStats.avgPct.toFixed(1)}%)
              </span>
            </span>
          </div>
        </div>

        {/* MOBILE SINGLE-PASS CARDS (< sm, Hidden on Print) */}
        <div className="sm:hidden space-y-3 no-print">
          {rankedVisible.map(({ record: rec, rank, feedbackTier, qualitativeFeedback }) => {
            const isChecked = selectedIds.has(rec.id);
            const isEditing = editingRecordId === rec.id;
            const tierStyle = TIER_STYLES[feedbackTier];
            const cleanRemark = qualitativeFeedback.replace(/^[^—]+—\s*/, '');

            return (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-300 bg-white p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleSelect(rec.id)}
                      aria-label={`Select ${rec.studentName}`}
                      className="w-5 h-5 mt-0.5 rounded border-slate-300 text-indigo-700 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-950 leading-snug">
                        <span className="font-mono-tabular text-indigo-900 mr-1.5">#{rank}</span>
                        {rec.studentName}
                      </p>
                      <p className="text-xs text-slate-600 font-mono-tabular mt-0.5">
                        Roll {rec.rollNo} · {rec.className} · {rec.subject}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono-tabular">
                    <p className="text-sm font-extrabold text-slate-950">
                      {rec.totalMarksAwarded} / {rec.totalMaxMarks}
                    </p>
                    <p className="text-xs font-bold text-emerald-800">
                      {rec.percentage.toFixed(1)}% · {rec.grade}
                    </p>
                  </div>
                </div>

                <div
                  className={`rounded-lg border px-2.5 py-2 text-xs leading-snug ${tierStyle.bgColor} ${tierStyle.borderColor} ${tierStyle.textColor}`}
                >
                  <strong>{feedbackTier}:</strong> {cleanRemark}
                </div>

                <div className="space-y-2 text-xs text-slate-900 pt-1">
                  <div>
                    <p className="font-bold text-rose-900 mb-0.5">
                      {isOr ? 'ଚିହ୍ନିତ ତ୍ରୁଟି' : 'Highlighted Mistakes'}
                    </p>
                    <ul className="space-y-1 list-none p-0 m-0">
                      {rec.questions.map((q, qIdx) => (
                        <li key={`${q.questionNo}-mm-${qIdx}`}>
                          <span className="font-mono-tabular font-bold text-rose-900">
                            {q.questionNo} ({q.marksAwarded}/{q.maxMarks}):
                          </span>{' '}
                          {q.mistakesHighlighted ||
                            (q.missingPoints?.length
                              ? q.missingPoints.join('; ')
                              : q.detailedFeedback)}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="font-bold text-emerald-900 mb-0.5">
                      {isOr ? 'ଆଦର୍ଶ ଉତ୍ତର ପରାମର୍ଶ' : 'How to Write for Full Marks'}
                    </p>
                    <ul className="space-y-1 list-none p-0 m-0">
                      {rec.questions.map((q, qIdx) => (
                        <li key={`${q.questionNo}-mg-${qIdx}`}>
                          <span className="font-mono-tabular font-bold text-emerald-900">
                            {q.questionNo}:
                          </span>{' '}
                          {q.howToGetFullMarks || q.detailedFeedback}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditingRecordId(isEditing ? null : rec.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 cursor-pointer min-h-[40px]"
                  >
                    <Pencil className="w-3.5 h-3.5 text-indigo-700" />
                    <span>{isEditing ? (isOr ? 'ବନ୍ଦ' : 'Done Editing') : isOr ? 'ମାର୍କ ବଦଳାନ୍ତୁ' : 'Edit Marks'}</span>
                    {isEditing ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec)}
                    aria-label={`Delete evaluation for ${rec.studentName}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 cursor-pointer min-h-[40px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଡିଲିଟ୍' : 'Delete'}</span>
                  </button>
                </div>

                {isEditing && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    {rec.questions.map((q, qIdx) => (
                      <div
                        key={`edit-m-${rec.id}-${qIdx}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-slate-800 min-w-0">
                          <strong className="font-mono-tabular text-indigo-900">{q.questionNo}</strong>{' '}
                          {q.questionTopic}
                        </span>
                        <div className="flex items-center gap-1 shrink-0 font-mono-tabular">
                          <input
                            type="number"
                            min={0}
                            max={q.maxMarks}
                            step={0.5}
                            value={q.marksAwarded}
                            onChange={(e) => onAdjustMark(rec.id, qIdx, e.target.value)}
                            aria-label={`Marks for ${q.questionNo}`}
                            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right font-bold text-slate-950"
                          />
                          <span className="text-slate-500 font-semibold">/ {q.maxMarks}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* DESKTOP, TABLET & PRINT/PDF SINGLE-PASS 5-COLUMN TABLE */}
        <div ref={tableWrapperRef} className="hidden sm:block print:block">
          <table
            ref={tableRef}
            className="w-full border-collapse text-left text-[11px] sm:text-xs leading-snug"
          >
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="border border-slate-700 px-2.5 py-2 font-bold w-[17%] align-top">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={onToggleSelectAll}
                      aria-label={isOr ? 'ସବୁ ଛାତ୍ର ଚୟନ କରନ୍ତୁ' : 'Select all students'}
                      className="w-3.5 h-3.5 rounded border-slate-400 text-indigo-600 cursor-pointer no-print"
                    />
                    <span>{isOr ? '୧. ର‍୍ୟାଙ୍କ୍ ଓ ଛାତ୍ର ବିବରଣୀ' : '1. Rank & Student'}</span>
                  </div>
                </th>
                <th className="border border-slate-700 px-2.5 py-2 font-bold w-[12%] text-center align-top">
                  {isOr ? '୨. ମାର୍କ ଓ %' : '2. Marks & %'}
                </th>
                <th className="border border-slate-700 px-2.5 py-2 font-bold w-[19%] align-top">
                  {isOr ? '୩. CBSE ଗୁଣାତ୍ମକ ମନ୍ତବ୍ୟ' : '3. Qualitative Feedback'}
                </th>
                <th className="border border-slate-700 px-2.5 py-2 font-bold w-[26%] align-top">
                  {isOr
                    ? '୪. ଚିହ୍ନିତ ତ୍ରୁଟି'
                    : '4. Highlighted Mistakes'}
                </th>
                <th className="border border-slate-700 px-2.5 py-2 font-bold w-[26%] align-top">
                  {isOr
                    ? '୫. ପୂର୍ଣ୍ଣ ମାର୍କ ପାଇଁ ପରାମର୍ଶ'
                    : '5. How to Write for Full Marks'}
                </th>
              </tr>
            </thead>
            <tbody>
              {rankedVisible.map(({ record: rec, rank, feedbackTier, qualitativeFeedback }, idx) => {
                const isChecked = selectedIds.has(rec.id);
                const includeInExport =
                  hasCustomSelection ? isChecked : true;
                const isEditing = editingRecordId === rec.id;
                const fb = computeCbseQualitativeFeedback(rec.percentage);
                const tierStyle = TIER_STYLES[feedbackTier];
                const cleanRemark = qualitativeFeedback.replace(/^[^—]+—\s*/, '');

                return (
                  <FragmentRow
                    key={rec.id}
                    rec={rec}
                    rank={rank}
                    idx={idx}
                    isChecked={isChecked}
                    includeInExport={includeInExport}
                    isEditing={isEditing}
                    tierStyle={tierStyle}
                    feedbackTier={fb.tier}
                    cleanRemark={cleanRemark}
                    isOr={isOr}
                    onToggleSelect={() => onToggleSelect(rec.id)}
                    onToggleEdit={() => setEditingRecordId(isEditing ? null : rec.id)}
                    onAdjustMark={(qIdx, val) => onAdjustMark(rec.id, qIdx, val)}
                    onDelete={() => onDeleteRecord(rec)}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        {/* REPORT FOOTER SUMMARY & SIGNATURES */}
        <div
          ref={reportFooterRef}
          className="mt-4 pt-3 border-t border-slate-300 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-[11px] text-slate-700"
        >
          <p className="text-[10px] text-slate-500">
            Grading Scale: ≥90% Outstanding · 75–89% Excellent · 60–74% Good · 40–59%
            Satisfactory · &lt;40% Needs Improvement
          </p>

          <div className="hidden sm:flex print:flex items-end gap-8 shrink-0">
            <div className="text-center">
              <div className="w-32 border-b border-slate-500 mb-1" />
              <span className="text-[10px] font-semibold text-slate-700">
                {isOr ? 'ବିଷୟ ଶିକ୍ଷକଙ୍କ ଦସ୍ତଖତ' : 'Subject Teacher Signature'}
              </span>
            </div>
            <div className="text-center">
              <div className="w-32 border-b border-slate-500 mb-1" />
              <span className="text-[10px] font-semibold text-slate-700">
                {isOr ? 'ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ଦସ୍ତଖତ' : 'Headmaster / Principal'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface FragmentRowProps {
  rec: SubjectiveEvaluationRecord;
  rank: number;
  idx: number;
  isChecked: boolean;
  includeInExport: boolean;
  isEditing: boolean;
  tierStyle: { textColor: string; bgColor: string; borderColor: string; rangeLabel: string };
  feedbackTier: FeedbackTier;
  cleanRemark: string;
  isOr: boolean;
  onToggleSelect: () => void;
  onToggleEdit: () => void;
  onAdjustMark: (qIdx: number, val: string) => void;
  onDelete: () => void;
}

function FragmentRow({
  rec,
  rank,
  idx,
  isChecked,
  includeInExport,
  isEditing,
  tierStyle,
  feedbackTier,
  cleanRemark,
  isOr,
  onToggleSelect,
  onToggleEdit,
  onAdjustMark,
  onDelete,
}: FragmentRowProps) {
  return (
    <>
      <tr
        data-export-row={includeInExport ? 'true' : 'false'}
        className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} ${
          includeInExport ? '' : 'opacity-60 print:hidden'
        }`}
      >
        <td className="border border-slate-300 px-2.5 py-2.5 align-top">
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={onToggleSelect}
              aria-label={`Select ${rec.studentName} for export`}
              className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-indigo-700 cursor-pointer shrink-0 no-print"
            />
            <div className="min-w-0">
              <div className="font-mono-tabular text-sm font-extrabold text-slate-950">
                Rank #{rank}
              </div>
              <div className="font-bold text-slate-950 mt-0.5 break-words">{rec.studentName}</div>
              <div className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
                Roll: {rec.rollNo}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {rec.className} · {rec.subject}
              </div>
              <div className="flex items-center gap-2 mt-2 no-print">
                <button
                  type="button"
                  onClick={onToggleEdit}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <Pencil className="w-3 h-3 text-indigo-700" />
                  <span>{isEditing ? (isOr ? 'ବନ୍ଦ' : 'Done') : isOr ? 'ମାର୍କ' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label={`Delete evaluation for ${rec.studentName}`}
                  className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </td>

        <td className="border border-slate-300 px-2.5 py-2.5 align-top text-center font-mono-tabular">
          <div className="text-sm font-extrabold text-slate-950 whitespace-nowrap">
            {rec.totalMarksAwarded} / {rec.totalMaxMarks}
          </div>
          <div className="text-xs font-bold text-emerald-900 mt-1">
            {rec.percentage.toFixed(1)}%
          </div>
          <div className="text-[10px] font-bold text-slate-600 mt-0.5">
            Grade {rec.grade}
          </div>
        </td>

        <td className="border border-slate-300 px-2.5 py-2.5 align-top">
          <div
            className={`rounded-md border px-2 py-1.5 text-[11px] leading-snug ${tierStyle.bgColor} ${tierStyle.borderColor} ${tierStyle.textColor}`}
          >
            <div className="font-bold">
              {feedbackTier}{' '}
              <span className="font-mono-tabular text-[10px] opacity-80">
                ({tierStyle.rangeLabel})
              </span>
            </div>
            <p className="mt-1 font-medium text-slate-900">{cleanRemark}</p>
          </div>
        </td>

        <td className="border border-slate-300 px-2.5 py-2.5 align-top">
          <ul className="space-y-1.5 list-none p-0 m-0">
            {rec.questions.map((q, qIdx) => (
              <li key={`${q.questionNo}-m-${qIdx}`} className="text-slate-900">
                <span className="font-mono-tabular font-bold text-rose-900">
                  {q.questionNo} ({q.marksAwarded}/{q.maxMarks}):
                </span>{' '}
                <span>
                  {q.mistakesHighlighted ||
                    (q.missingPoints?.length ? q.missingPoints.join('; ') : q.detailedFeedback)}
                </span>
              </li>
            ))}
          </ul>
        </td>

        <td className="border border-slate-300 px-2.5 py-2.5 align-top">
          <ul className="space-y-1.5 list-none p-0 m-0">
            {rec.questions.map((q, qIdx) => (
              <li key={`${q.questionNo}-g-${qIdx}`} className="text-slate-900">
                <span className="font-mono-tabular font-bold text-emerald-900">
                  {q.questionNo}:
                </span>{' '}
                <span>{q.howToGetFullMarks || q.detailedFeedback}</span>
              </li>
            ))}
          </ul>
        </td>
      </tr>

      {isEditing && (
        <tr className="bg-indigo-50/40 no-print">
          <td colSpan={5} className="border border-slate-300 px-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-bold text-indigo-950">
                {isOr
                  ? `${rec.studentName} — ପ୍ରଶ୍ନ-ଭିତ୍ତିକ ମାର୍କ ସମ୍ପାଦନ (ଅଟୋ-ହିସାବ)`
                  : `Fine-tune marks for ${rec.studentName} — totals & rank recalculate automatically`}
              </p>
              <button
                type="button"
                onClick={onToggleEdit}
                className="text-xs font-semibold text-indigo-800 hover:underline cursor-pointer"
              >
                {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {rec.questions.map((q, qIdx) => (
                <div
                  key={`edit-d-${rec.id}-${qIdx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800 min-w-0">
                    <strong className="font-mono-tabular text-indigo-900">{q.questionNo}</strong>{' '}
                    {q.questionTopic}
                  </span>
                  <div className="flex items-center gap-1 shrink-0 font-mono-tabular">
                    <input
                      type="number"
                      min={0}
                      max={q.maxMarks}
                      step={0.5}
                      value={q.marksAwarded}
                      onChange={(e) => onAdjustMark(qIdx, e.target.value)}
                      aria-label={`Marks for ${q.questionNo}`}
                      className="w-16 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-right font-bold text-slate-950"
                    />
                    <span className="text-slate-500 font-semibold">/ {q.maxMarks}</span>
                  </div>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
