import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileDown,
  FileJson,
  Loader2,
  Printer,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  buildMeritSortedBatchReport,
  exportBatchStructuredJson,
  type FeedbackTier,
  type SubjectiveEvaluationRecord,
} from '../../utils/subjectiveExports';

interface SubjectiveBatchPdfReportProps {
  lang: Language;
  selectedRecords: SubjectiveEvaluationRecord[];
  schoolName: string;
  onSchoolNameChange: (name: string) => void;
  defaultClassName: string;
  defaultSubject: string;
  defaultExamTitle: string;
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
      .slice(0, 48) || 'merit-report'
  );
}

export function SubjectiveBatchPdfReport({
  lang,
  selectedRecords,
  schoolName,
  onSchoolNameChange,
  defaultClassName,
  defaultSubject,
  defaultExamTitle,
}: SubjectiveBatchPdfReportProps) {
  const isOr = lang === 'or';
  const [orientation, setOrientation] = useState<PdfOrientation>('landscape');
  const [reportExamTitle, setReportExamTitle] = useState(
    () => selectedRecords[0]?.examTitle || defaultExamTitle || 'Subjective Evaluation'
  );
  const [reportClassName, setReportClassName] = useState(
    () => selectedRecords[0]?.className || defaultClassName || 'Class 10'
  );
  const [reportSubject, setReportSubject] = useState(
    () => selectedRecords[0]?.subject || defaultSubject || 'Science'
  );
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const reportRootRef = useRef<HTMLDivElement | null>(null);
  const reportHeaderRef = useRef<HTMLDivElement | null>(null);
  const reportFooterRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);

  // Sync default metadata when the selected batch changes from empty to populated
  useEffect(() => {
    const first = selectedRecords[0];
    if (!first) return;
    setReportExamTitle((prev) => (prev.trim() ? prev : first.examTitle || defaultExamTitle));
    setReportClassName((prev) => (prev.trim() ? prev : first.className || defaultClassName));
    setReportSubject((prev) => (prev.trim() ? prev : first.subject || defaultSubject));
  }, [selectedRecords, defaultClassName, defaultExamTitle, defaultSubject]);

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

  const structuredReport = useMemo(
    () =>
      buildMeritSortedBatchReport({
        records: selectedRecords,
        schoolName,
        subject: reportSubject,
        dateIso: reportDate,
      }),
    [selectedRecords, schoolName, reportSubject, reportDate]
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

  const jsonString = useMemo(
    () => JSON.stringify(structuredReport, null, 2),
    [structuredReport]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setPdfError(
        isOr ? 'JSON କପି କରିହେଲା ନାହିଁ।' : 'Could not copy JSON to clipboard.'
      );
    }
  };

  const handlePrintA4 = () => {
    if (structuredReport.evaluated_students.length === 0) return;
    document.body.classList.add('subjective-pdf-print-active');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  /**
   * Generates a crisp multi-page A4 PDF (Landscape or Portrait) using html2canvas-pro + jsPDF
   * by rendering Header, Table Header, each Student Row individually, and Footer onto canvas.
   * This preserves Odia (Noto Sans Oriya), Hindi (Noto Sans Devanagari), and English natively
   * while guaranteeing NO student row is ever cut mid-row across a page boundary.
   */
  const handleDownloadA4Pdf = async () => {
    if (structuredReport.evaluated_students.length === 0) return;
    const headerEl = reportHeaderRef.current;
    const tableEl = tableRef.current;
    const footerEl = reportFooterRef.current;
    if (!headerEl || !tableEl) return;

    setExportingPdf(true);
    setPdfError(null);

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);

      const isLandscape = orientation === 'landscape';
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

      // 1. Capture report header
      const headerCanvas = await captureCanvas(headerEl);
      let cursorY = marginMm;
      cursorY += stampCanvas(headerCanvas, cursorY) + 2;

      // 2. Capture reusable table header (thead) inside a temporary clone width-matched to table
      const theadEl = tableEl.querySelector('thead');
      let theadCanvas: HTMLCanvasElement | null = null;
      let theadHeightMm = 0;

      if (theadEl) {
        theadCanvas = await captureCanvas(theadEl as HTMLElement);
        theadHeightMm = (theadCanvas.height * contentWidthMm) / theadCanvas.width;
        cursorY += stampCanvas(theadCanvas, cursorY);
      }

      // 3. Capture each student row individually so rows never split mid-page
      const rowElements = Array.from(tableEl.querySelectorAll('tbody > tr')) as HTMLElement[];
      for (const rowEl of rowElements) {
        const rowCanvas = await captureCanvas(rowEl);
        const rowHeightMm = (rowCanvas.height * contentWidthMm) / rowCanvas.width;

        // If row overflows remaining page height, start a fresh page + re-stamp table header
        if (cursorY + rowHeightMm > maxContentY && cursorY > marginMm + theadHeightMm + 4) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
          cursorY = marginMm;
          if (theadCanvas) {
            cursorY += stampCanvas(theadCanvas, cursorY);
          }
        }

        // Handle an exceptionally tall single row (scale down gently to fit printable height)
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

      // 4. Capture footer summary + signature strip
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

      // 5. Add clean page numbers in bottom margin of every page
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
      )}-merit-report-A4-${orientation}.pdf`;
      pdf.save(fileName);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'A4 PDF ତିଆରି କରିବାରେ ତ୍ରୁଟି ହେଲା।'
            : 'Could not generate A4 PDF. Please try Print A4 Report instead.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  if (selectedRecords.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-950">
              {isOr
                ? 'ପ୍ରିଣ୍ଟ-ରେଡି A4 ମେରିଟ୍ PDF ରିପୋର୍ଟ (୫-ସ୍ତମ୍ଭ ସାରଣୀ)'
                : 'Printable A4 Merit PDF Report (5-Column Table)'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {isOr
                ? 'ଉପରେ ଥିବା ଛାତ୍ର ତାଲିକାରୁ ଅତି କମ୍‌ରେ ଜଣେ ଛାତ୍ରଙ୍କୁ ଚୟନ କରନ୍ତୁ (checkbox) — ସର୍ବାଧିକ ମାର୍କ ଅନୁସାରେ ର‍୍ୟାଙ୍କ୍ ହୋଇ A4 PDF ରିପୋର୍ଟ ତିଆରି ହେବ।'
                : 'Select one or more evaluated students using the checkboxes above to generate a merit-ranked A4 PDF report with mistakes and ideal full-marks guides.'}
            </p>
          </div>
        </div>
      </section>
    );
  }

  // Strictly constant @page rules (no user string interpolation)
  const dynamicPageCss =
    orientation === 'landscape'
      ? '@page { size: A4 landscape; margin: 8mm; }'
      : '@page { size: A4 portrait; margin: 8mm; }';

  return (
    <section
      id="subjective-batch-pdf-section"
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
    >
      {/* Dynamic @page rule strictly for Landscape vs Portrait print */}
      <style>{dynamicPageCss}</style>

      {/* CONTROL BAR (Hidden on Print) */}
      <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-indigo-800">
              {isOr
                ? `ମେରିଟ୍ କ୍ରମାନୁସାରେ ସଜାଯାଇଛି (ସର୍ବାଧିକ ମାର୍କ ପ୍ରଥମେ) · ${structuredReport.evaluated_students.length} ଜଣ ଛାତ୍ର ଚୟନିତ`
                : `Merit-Ranked (Highest Marks First) · ${structuredReport.evaluated_students.length} Selected Students`}
            </p>
            <h3 className="text-lg sm:text-xl font-bold text-slate-950 mt-0.5">
              {isOr
                ? 'A4 ପ୍ରିଣ୍ଟେବଲ୍ ବ୍ୟାଚ୍ ମୂଲ୍ୟାଙ୍କନ ରିପୋର୍ଟ (PDF)'
                : 'Printable A4 Batch Evaluation Report (PDF)'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {isOr
                ? 'ଓଡ଼ିଆ, ହିନ୍ଦୀ ଓ ଇଂରାଜୀ ଲିପି ସୁରକ୍ଷିତ ରଖି ୫-ସ୍ତମ୍ଭ ବିଶିଷ୍ଟ A4 ରିପୋର୍ଟ ଡାଉନଲୋଡ୍ ବା ପ୍ରିଣ୍ଟ କରନ୍ତୁ।'
                : 'Preserves Odia, Hindi, and English scripts verbatim in a clean 5-column A4 table with zero mid-row page splits.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Orientation Segmented Toggle */}
            <div
              role="group"
              aria-label={isOr ? 'ପୃଷ୍ଠା ଦିଗ' : 'Page orientation'}
              className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-0.5"
            >
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {isOr ? 'A4 Landscape (ସୁପାରିଶ)' : 'A4 Landscape'}
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {isOr ? 'A4 Portrait' : 'A4 Portrait'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadA4Pdf()}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <FileDown className="w-4 h-4 shrink-0" />
              )}
              <span>
                {exportingPdf
                  ? isOr
                    ? 'A4 PDF ତିଆରି ହେଉଛି...'
                    : 'Generating A4 PDF...'
                  : isOr
                    ? 'A4 PDF ଡାଉନଲୋଡ୍'
                    : 'Download A4 PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <Printer className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>{isOr ? 'A4 ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print A4'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowJsonPreview((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px] ${
                showJsonPreview
                  ? 'border-indigo-700 bg-indigo-50 text-indigo-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Code2 className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'JSON ଦେଖନ୍ତୁ' : 'Structured JSON'}</span>
            </button>
          </div>
        </div>

        {/* Report Header Customizer Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isOr ? 'ବିଦ୍ୟାଳୟ ନାମ' : 'School Name'}
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => onSchoolNameChange(e.target.value)}
              placeholder="Ichhapur High School"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isOr ? 'ପରୀକ୍ଷା ନାମ' : 'Exam Name'}
            </label>
            <input
              type="text"
              value={reportExamTitle}
              onChange={(e) => setReportExamTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isOr ? 'ଶ୍ରେଣୀ / ବିଭାଗ' : 'Class / Section'}
            </label>
            <input
              type="text"
              value={reportClassName}
              onChange={(e) => setReportClassName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isOr ? 'ବିଷୟ' : 'Subject'}
            </label>
            <input
              type="text"
              value={reportSubject}
              onChange={(e) => setReportSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isOr ? 'ତାରିଖ' : 'Exam Date'}
            </label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular text-slate-950"
            />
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

        {/* Optional Structured JSON Drawer */}
        {showJsonPreview && (
          <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 bg-slate-900">
              <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <FileJson className="w-4 h-4 text-emerald-400" />
                {isOr
                  ? 'ସଂରଚିତ JSON ରିପୋର୍ଟ (exam_metadata & evaluated_students)'
                  : 'Structured Merit Report JSON (exam_metadata & evaluated_students)'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  {copiedJson ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedJson ? (isOr ? 'କପି ହେଲା' : 'Copied') : isOr ? 'କପି' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportBatchStructuredJson(structuredReport)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isOr ? 'JSON ଡାଉନଲୋଡ୍' : 'Download .json'}</span>
                </button>
              </div>
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono-tabular overflow-x-auto max-h-72 text-emerald-100">
              {jsonString}
            </pre>
          </div>
        )}
      </div>

      {/* PRINTABLE A4 SHEET PREVIEW & PDF CAPTURE TARGET */}
      <div className="p-4 sm:p-6 bg-slate-100/80 print:p-0 print:bg-white">
        <div
          ref={reportRootRef}
          className={`subjective-pdf-sheet print-paper-sheet mx-auto bg-white border border-slate-300 shadow-sm p-5 sm:p-7 text-slate-950 ${
            orientation === 'landscape' ? 'max-w-[1220px]' : 'max-w-[820px]'
          }`}
        >
          {/* A4 REPORT HEADER */}
          <div
            ref={reportHeaderRef}
            className="pb-4 mb-3 border-b-2 border-slate-900 bg-white space-y-2.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {isOr
                    ? 'ବିଷୟଭିତ୍ତିକ ପରୀକ୍ଷା ମୂଲ୍ୟାଙ୍କନ ଓ ମେରିଟ୍ ରିପୋର୍ଟ'
                    : 'Subjective Answer Evaluation & Merit Report'}
                </p>
                <h4 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                  {structuredReport.exam_metadata.school_name}
                </h4>
              </div>
              <div className="text-xs sm:text-right space-y-0.5 text-slate-700">
                <p className="font-bold text-slate-950">{reportExamTitle}</p>
                <p className="font-mono-tabular">
                  {isOr ? 'ତାରିଖ:' : 'Date:'} {structuredReport.exam_metadata.date}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 font-semibold block">
                  {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
                </span>
                <span className="font-bold text-slate-950">{reportClassName}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">
                  {isOr ? 'ବିଷୟ' : 'Subject'}
                </span>
                <span className="font-bold text-slate-950">
                  {structuredReport.exam_metadata.subject}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">
                  {isOr ? 'ପୂର୍ଣ୍ଣ ମାର୍କ' : 'Total Max Marks'}
                </span>
                <span className="font-bold font-mono-tabular text-slate-950">
                  {structuredReport.exam_metadata.max_marks}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">
                  {isOr ? 'ମୂଲ୍ୟାଙ୍କିତ ଛାତ୍ର' : 'Students Evaluated'}
                </span>
                <span className="font-bold font-mono-tabular text-slate-950">
                  {structuredReport.evaluated_students.length}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">
                  {isOr ? 'ଶ୍ରେଣୀ ହାରାହାରି' : 'Class Average'}
                </span>
                <span className="font-bold font-mono-tabular text-emerald-900">
                  {summaryStats.avgMarks} ({summaryStats.avgPct}%)
                </span>
              </div>
            </div>
          </div>

          {/* 5-COLUMN MERIT TABLE */}
          <div className="overflow-x-auto">
            <table
              ref={tableRef}
              className="w-full border-collapse text-left text-[11px] sm:text-xs leading-snug"
            >
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="border border-slate-700 px-2.5 py-2 font-bold w-[15%] align-top">
                    {isOr ? '୧. ର‍୍ୟାଙ୍କ୍ ଓ ଛାତ୍ର ବିବରଣୀ' : '1. Rank & Student Details'}
                  </th>
                  <th className="border border-slate-700 px-2.5 py-2 font-bold w-[11%] text-center align-top">
                    {isOr ? '୨. ମାର୍କ ଓ %' : '2. Marks & %'}
                  </th>
                  <th className="border border-slate-700 px-2.5 py-2 font-bold w-[12%] text-center align-top">
                    {isOr ? '୩. ପ୍ରଦର୍ଶନ ସ୍ତର' : '3. Performance Grade / Feedback'}
                  </th>
                  <th className="border border-slate-700 px-2.5 py-2 font-bold w-[31%] align-top">
                    {isOr
                      ? '୪. ଚିହ୍ନିତ ତ୍ରୁଟି (ଛାତ୍ରଙ୍କ ଲିପିରେ)'
                      : "4. Highlighted Mistakes (In Student's Script)"}
                  </th>
                  <th className="border border-slate-700 px-2.5 py-2 font-bold w-[31%] align-top">
                    {isOr
                      ? '୫. ପୂର୍ଣ୍ଣ ମାର୍କ ପାଇଁ କିପରି ଲେଖିବେ (ଆଦର୍ଶ ଉତ୍ତର)'
                      : '5. How to Write for Full Marks (Ideal Answer Guide)'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {structuredReport.evaluated_students.map((stu, idx) => {
                  const tierStyle = TIER_STYLES[stu.feedback_tier];
                  return (
                    <tr
                      key={`${stu.roll_no}-${stu.student_name}-${idx}`}
                      className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                    >
                      {/* Col 1: Rank & Student Details */}
                      <td className="border border-slate-300 px-2.5 py-2.5 align-top">
                        <div className="font-mono-tabular text-sm font-extrabold text-slate-950">
                          Rank #{stu.rank}
                        </div>
                        <div className="font-bold text-slate-950 mt-0.5 break-words">
                          {stu.student_name}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
                          Roll: {stu.roll_no}
                        </div>
                        <div className="text-[10px] font-semibold text-indigo-800 mt-1">
                          Script: {stu.detected_script}
                        </div>
                      </td>

                      {/* Col 2: Marks & Percentage */}
                      <td className="border border-slate-300 px-2.5 py-2.5 align-top text-center font-mono-tabular">
                        <div className="text-sm font-extrabold text-slate-950 whitespace-nowrap">
                          {stu.marks_obtained} / {stu.max_marks}
                        </div>
                        <div className="text-xs font-bold text-emerald-900 mt-1">
                          {stu.percentage.toFixed(1)}%
                        </div>
                      </td>

                      {/* Col 3: Performance Grade / Feedback Tier */}
                      <td className="border border-slate-300 px-2.5 py-2.5 align-top text-center">
                        <div
                          className={`rounded-md border px-2 py-1.5 font-bold text-[11px] leading-tight ${tierStyle.bgColor} ${tierStyle.borderColor} ${tierStyle.textColor}`}
                        >
                          <div>{stu.feedback_tier}</div>
                          <div className="font-mono-tabular text-[10px] opacity-80 mt-0.5">
                            ({tierStyle.rangeLabel})
                          </div>
                        </div>
                      </td>

                      {/* Col 4: Highlighted Mistakes (in Student's Script) */}
                      <td className="border border-slate-300 px-2.5 py-2.5 align-top">
                        <ul className="space-y-1.5 list-none p-0 m-0">
                          {stu.question_breakdown.map((q, qIdx) => (
                            <li key={`${q.q_no}-m-${qIdx}`} className="text-slate-900">
                              <span className="font-mono-tabular font-bold text-rose-900">
                                {q.q_no} ({q.marks_awarded}/{q.q_max_marks}):
                              </span>{' '}
                              <span>{q.mistakes_highlighted}</span>
                            </li>
                          ))}
                        </ul>
                      </td>

                      {/* Col 5: How to Write for Full Marks (in Student's Script) */}
                      <td className="border border-slate-300 px-2.5 py-2.5 align-top">
                        <ul className="space-y-1.5 list-none p-0 m-0">
                          {stu.question_breakdown.map((q, qIdx) => (
                            <li key={`${q.q_no}-g-${qIdx}`} className="text-slate-900">
                              <span className="font-mono-tabular font-bold text-emerald-900">
                                {q.q_no}:
                              </span>{' '}
                              <span>{q.how_to_get_full_marks}</span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* A4 FOOTER SUMMARY & SIGNATURES */}
          <div
            ref={reportFooterRef}
            className="mt-4 pt-3 border-t border-slate-300 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-[11px] text-slate-700"
          >
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900">
                {isOr ? 'ପରୀକ୍ଷା ସାରାଂଶ:' : 'Batch Summary:'}{' '}
                <span className="font-mono-tabular">
                  Top Score: {summaryStats.highestMarks} / {structuredReport.exam_metadata.max_marks}{' '}
                  ({summaryStats.highestPct.toFixed(1)}%) · Class Avg: {summaryStats.avgMarks} (
                  {summaryStats.avgPct.toFixed(1)}%)
                </span>
              </p>
              <p className="text-[10px] text-slate-500">
                Grading Scale: ≥90% Outstanding · 75–89% Excellent · 60–74% Good · 40–59%
                Satisfactory · &lt;40% Needs Improvement
              </p>
            </div>

            <div className="flex items-end gap-8 shrink-0 pt-3 sm:pt-0">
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
      </div>
    </section>
  );
}
