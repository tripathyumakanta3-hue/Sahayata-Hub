import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Upload,
  FileSpreadsheet,
  BarChart3,
  Printer,
  Download,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  AlertTriangle,
  Award,
  ImagePlus,
  Trash2,
  FileCheck2,
  Layers,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import {
  SUBJECT_LIST,
  buildSampleWorkbookData,
  buildWorkbookFromSavedOmrResults,
  computeClassAnalytics,
  deriveNextClass,
  getSavedOmrRecordsCount,
  loadReportCardState,
  parseSchoolWorkbook,
  saveReportCardState,
  type GradeCode,
  type ParsedWorkbookData,
  type SchoolMetadata,
} from '../utils/reportCardEngine';
import {
  downloadSchoolMarksheetTemplate,
  exportResultAnalysisExcel,
} from '../utils/reportCardExports';
import {
  exportReportCardsToPdf,
  printHtmlInCleanWindow,
  sanitizeRollFilename,
} from '../utils/reportCardPdf';
import { ReportCardSheet, type ReportCardMode } from '../components/ReportCardSheet';
import {
  SCHOOL_PROFILE_UPDATED_EVENT,
  loadMasterSchoolProfile,
  subscribeEcosystemSync,
  type MasterSchoolProfile,
} from '../utils/schoolMasterSync';

interface ReportCardAnalysisProps {
  lang: Language;
}

type SubTab = 'analysis' | 'reportcard';
type PrintTarget = 'none' | 'analysis' | 'single-card' | 'batch-cards';
type PdfJobType = 'single' | 'batch';

const GRADE_BAR_COLORS: Record<GradeCode, string> = {
  A1: '#047857',
  A2: '#059669',
  B1: '#0d9488',
  B2: '#0284c7',
  C: '#4f46e5',
  D: '#d97706',
  E: '#ea580c',
  F: '#dc2626',
};

export function ReportCardAnalysis({ lang }: ReportCardAnalysisProps) {
  const isOr = lang === 'or';

  const [workbook, setWorkbook] = useState<ParsedWorkbookData | null>(() => loadReportCardState());
  const [subTab, setSubTab] = useState<SubTab>('analysis');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showMetaEditor, setShowMetaEditor] = useState(false);
  const [showAllMerit, setShowAllMerit] = useState(false);

  // Report Card Generator controls
  const [selectedRoll, setSelectedRoll] = useState<string>('');
  const [rollSearch, setRollSearch] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [reportMode, setReportMode] = useState<ReportCardMode>('cumulative');
  const [printTarget, setPrintTarget] = useState<PrintTarget>('none');

  // Direct PDF generation & clean print window state
  const [pdfJob, setPdfJob] = useState<{ type: PdfJobType } | null>(null);
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number } | null>(null);
  const [printStageMode, setPrintStageMode] = useState<'none' | 'single' | 'batch'>('none');
  const [exportFeedback, setExportFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownContainerRef = useRef<HTMLDivElement | null>(null);
  const captureStageRef = useRef<HTMLDivElement | null>(null);
  const printStageRef = useRef<HTMLDivElement | null>(null);
  const analysisPrintRef = useRef<HTMLDivElement | null>(null);

  // Persist workbook changes to localStorage
  useEffect(() => {
    saveReportCardState(workbook);
  }, [workbook]);

  // Real-time sync of School Name, UDISE Code & Academic Year from Master Roster
  useEffect(() => {
    const applyProfile = (profile: MasterSchoolProfile) => {
      setWorkbook((prev) => {
        if (!prev) return prev;
        const nextName = profile.schoolName || prev.metadata.schoolName;
        const nextYear = profile.academicYear || prev.metadata.academicYear;
        if (
          prev.metadata.schoolName === nextName &&
          prev.metadata.academicYear === nextYear
        ) {
          return prev;
        }
        return {
          ...prev,
          metadata: {
            ...prev.metadata,
            schoolName: nextName,
            academicYear: nextYear,
          },
        };
      });
    };
    const onProfile = (ev: Event) => {
      const detail = (ev as CustomEvent<MasterSchoolProfile>).detail;
      applyProfile(detail ?? loadMasterSchoolProfile());
    };
    window.addEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfile);
    const unsub = subscribeEcosystemSync(['roster', 'all'], () => applyProfile(loadMasterSchoolProfile()));
    return () => {
      window.removeEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfile);
      unsub();
    };
  }, []);

  // Ensure a valid roll number is selected whenever workbook updates
  useEffect(() => {
    if (!workbook || workbook.students.length === 0) {
      setSelectedRoll('');
      return;
    }
    const exists = workbook.students.some((s) => s.rollNo === selectedRoll);
    if (!exists) {
      setSelectedRoll(workbook.students[0].rollNo);
    }
  }, [workbook, selectedRoll]);

  // Close roll autocomplete dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Reset print target after native printing completes
  useEffect(() => {
    const handleAfterPrint = () => setPrintTarget('none');
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  // Auto-dismiss success banner after a few seconds
  useEffect(() => {
    if (!exportFeedback || exportFeedback.kind !== 'success') return;
    const timer = window.setTimeout(() => setExportFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [exportFeedback]);

  const analytics = useMemo(
    () => (workbook ? computeClassAnalytics(workbook.students) : null),
    [workbook]
  );

  const selectedIndex = useMemo(() => {
    if (!workbook) return -1;
    return workbook.students.findIndex((s) => s.rollNo === selectedRoll);
  }, [workbook, selectedRoll]);

  const selectedStudent = useMemo(() => {
    if (!workbook || workbook.students.length === 0) return null;
    if (selectedIndex >= 0) return workbook.students[selectedIndex];
    return workbook.students[0];
  }, [workbook, selectedIndex]);

  // Execute queued direct PDF export once the offscreen A4 capture stage mounts
  useEffect(() => {
    if (!pdfJob || !workbook || !selectedStudent) return;

    let cancelled = false;

    const runExport = async () => {
      // Wait two frames so offscreen A4 nodes are fully laid out and painted
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
      );

      if (cancelled) return;

      const stage = captureStageRef.current;
      const cards = stage
        ? Array.from(stage.querySelectorAll<HTMLElement>('[data-report-card-page="true"]'))
        : [];

      if (cards.length === 0) {
        throw new Error('Could not prepare report card layout for PDF export.');
      }

      const modePrefix =
        reportMode === 'half-yearly'
          ? 'Half_Yearly_Report_Card'
          : reportMode === 'annual'
          ? 'Annual_Report_Card'
          : 'Report_Card';
      const filename =
        pdfJob.type === 'single'
          ? `${modePrefix}_Roll_${sanitizeRollFilename(selectedStudent.rollNo)}.pdf`
          : `All_${modePrefix}s_Batch.pdf`;

      await exportReportCardsToPdf(cards, {
        filename,
        onProgress: (current, total) => {
          if (!cancelled) {
            setPdfProgress({ current, total });
          }
        },
      });

      if (!cancelled) {
        setExportFeedback({
          kind: 'success',
          message:
            pdfJob.type === 'single'
              ? `Downloaded ${filename}`
              : `Downloaded ${filename} (${cards.length} A4 pages — 1 student per page)`,
        });
      }
    };

    runExport()
      .catch((err) => {
        if (!cancelled) {
          setExportFeedback({
            kind: 'error',
            message:
              err instanceof Error
                ? `PDF generation failed: ${err.message}`
                : 'Failed to generate PDF. Please try again.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPdfJob(null);
          setPdfProgress(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfJob, workbook, selectedStudent]);

  const startPdfDownload = (type: PdfJobType) => {
    if (!workbook || !selectedStudent || pdfJob) return;
    setExportFeedback(null);
    const total = type === 'single' ? 1 : workbook.students.length;
    setPdfProgress({ current: 1, total });
    setPdfJob({ type });
  };

  const handlePrintReportCards = (scope: 'single' | 'batch') => {
    if (!workbook || !selectedStudent) return;
    setExportFeedback(null);

    // Open clean print pop-up synchronously inside click gesture so popup blockers allow it
    let preOpenedPopup: Window | null = null;
    try {
      preOpenedPopup = window.open(
        '',
        '_blank',
        'width=960,height=1120,scrollbars=yes,resizable=yes'
      );
    } catch {
      preOpenedPopup = null;
    }

    // Mount A4-formatted report card(s) into hidden print stage, grab HTML, then unmount immediately
    flushSync(() => {
      setPrintStageMode(scope);
    });
    const html = printStageRef.current?.innerHTML ?? '';
    flushSync(() => {
      setPrintStageMode('none');
    });

    if (!html.trim()) {
      preOpenedPopup?.close();
      setExportFeedback({
        kind: 'error',
        message: 'Unable to prepare report card print view. Use Download PDF instead.',
      });
      return;
    }

    const title =
      scope === 'single'
        ? `Report Card - Roll ${selectedStudent.rollNo} (${selectedStudent.name})`
        : `All Report Cards (${workbook.students.length} Students) - ${workbook.metadata.className}`;

    const result = printHtmlInCleanWindow(html, title, 'report-card', preOpenedPopup);
    if (!result.success) {
      setExportFeedback({
        kind: 'error',
        message: 'Printing was blocked by this preview window. Click Download PDF to save directly.',
      });
    }
  };

  const handlePrintAnalysis = () => {
    if (!workbook) return;

    let preOpenedPopup: Window | null = null;
    try {
      preOpenedPopup = window.open(
        '',
        '_blank',
        'width=1024,height=1120,scrollbars=yes,resizable=yes'
      );
    } catch {
      preOpenedPopup = null;
    }

    const html = analysisPrintRef.current?.innerHTML ?? '';
    if (!html.trim()) {
      preOpenedPopup?.close();
      setPrintTarget('analysis');
      window.requestAnimationFrame(() => window.setTimeout(() => window.print(), 90));
      return;
    }

    const title = `Result Analysis - ${workbook.metadata.className} (${workbook.metadata.section})`;
    printHtmlInCleanWindow(html, title, 'analysis', preOpenedPopup);
  };

  const filteredRollOptions = useMemo(() => {
    if (!workbook) return [];
    const q = rollSearch.trim().toLowerCase();
    if (!q) return workbook.students;
    return workbook.students.filter(
      (s) =>
        s.rollNo.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.grNumber.toLowerCase().includes(q)
    );
  }, [workbook, rollSearch]);

  const handleExcelFile = async (file: File) => {
    setParseError(null);
    if (!/\.(xlsx|xls|xlsm|csv)$/i.test(file.name)) {
      setParseError(
        isOr
          ? 'ଦୟାକରି ଏକ ବୈଧ Excel ଫାଇଲ୍ (.xlsx କିମ୍ବା .xls) ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Please upload a valid Excel marksheet (.xlsx or .xls).'
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseSchoolWorkbook(buffer, file.name);
      // Preserve previously uploaded school logo if user already added one
      if (workbook?.metadata.logoDataUrl) {
        parsed.metadata.logoDataUrl = workbook.metadata.logoDataUrl;
      }
      setWorkbook(parsed);
      setSelectedRoll(parsed.students[0]?.rollNo ?? '');
      setRollSearch('');
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Failed to parse Excel workbook.'
      );
    }
  };

  const savedOmrCount = useMemo(() => getSavedOmrRecordsCount(), [workbook]);

  const handleLoadSample = () => {
    setParseError(null);
    const sample = buildSampleWorkbookData();
    if (workbook?.metadata.logoDataUrl) {
      sample.metadata.logoDataUrl = workbook.metadata.logoDataUrl;
    }
    setWorkbook(sample);
    setSelectedRoll(sample.students[0]?.rollNo ?? '');
    setRollSearch('');
  };

  const handleImportFromOmr = () => {
    setParseError(null);
    const omrWorkbook = buildWorkbookFromSavedOmrResults();
    if (!omrWorkbook) {
      setParseError(
        isOr
          ? 'କୌଣସି ସଂରକ୍ଷିତ OMR ଫଳାଫଳ ମିଳିଲା ନାହିଁ। ପ୍ରଥମେ OMR ସ୍କାନର୍‌ରେ ଖାତା ସ୍କାନ୍ କରନ୍ତୁ।'
          : 'No saved OMR scanned results found yet. Scan sheets in the OMR Scanner first, or upload an Excel marksheet.'
      );
      return;
    }
    if (workbook?.metadata.logoDataUrl) {
      omrWorkbook.metadata.logoDataUrl = workbook.metadata.logoDataUrl;
    }
    setWorkbook(omrWorkbook);
    setSelectedRoll(omrWorkbook.students[0]?.rollNo ?? '');
    setRollSearch('');
    setSubTab('reportcard');
    setExportFeedback({
      kind: 'success',
      message: isOr
        ? `${omrWorkbook.students.length} ଜଣ ଛାତ୍ରଛାତ୍ରୀଙ୍କ OMR ଫଳାଫଳ ରିପୋର୍ଟ କାର୍ଡ ପାଇଁ ଲୋଡ୍ ହେଲା।`
        : `Imported OMR results for ${omrWorkbook.students.length} student(s) — ready for A4 Progress Card PDF.`,
    });
  };

  const updateMetaField = <K extends keyof SchoolMetadata>(key: K, value: SchoolMetadata[K]) => {
    setWorkbook((prev) => {
      if (!prev) return prev;
      const nextMeta: SchoolMetadata = { ...prev.metadata, [key]: value };
      if (key === 'className' && typeof value === 'string') {
        nextMeta.promotedToClass = deriveNextClass(value);
      }
      return { ...prev, metadata: nextMeta };
    });
  };

  const handleLogoUpload = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateMetaField('logoDataUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const goPrevRoll = () => {
    if (!workbook || workbook.students.length === 0) return;
    const idx = selectedIndex > 0 ? selectedIndex - 1 : workbook.students.length - 1;
    setSelectedRoll(workbook.students[idx].rollNo);
    setRollSearch('');
  };

  const goNextRoll = () => {
    if (!workbook || workbook.students.length === 0) return;
    const idx = selectedIndex >= 0 && selectedIndex < workbook.students.length - 1 ? selectedIndex + 1 : 0;
    setSelectedRoll(workbook.students[idx].rollNo);
    setRollSearch('');
  };

  const jumpToStudentCard = (rollNo: string) => {
    setSelectedRoll(rollNo);
    setRollSearch('');
    setSubTab('reportcard');
  };

  const maxGradeCount = useMemo(() => {
    if (!analytics) return 1;
    return Math.max(1, ...analytics.gradeDistribution.map((g) => g.count));
  }, [analytics]);

  // Determine print visibility classes cleanly
  const analysisVisibleOnPrint =
    printTarget === 'analysis' || (printTarget === 'none' && subTab === 'analysis');
  const singleCardVisibleOnPrint =
    printTarget === 'single-card' || (printTarget === 'none' && subTab === 'reportcard');
  const batchCardsVisibleOnPrint = printTarget === 'batch-cards';

  return (
    <div className="space-y-6">
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleExcelFile(file);
          e.target.value = '';
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLogoUpload(file);
          e.target.value = '';
        }}
      />

      {/* TOP WORKSPACE HEADER & UPLOAD BAR (hidden in print) */}
      <div className="no-print print:hidden rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {isOr ? 'ରିପୋର୍ଟ କାର୍ଡ ଓ ଫଳାଫଳ ବିଶ୍ଳେଷଣ' : 'Report Card & Result Analysis'}
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              {isOr
                ? 'ବିଦ୍ୟାଳୟ Excel ମାର୍କସିଟ୍ (.xlsx/.xls) ଅପଲୋଡ୍ କରି ବିଷୟଭିତ୍ତିକ ଫଳାଫଳ ବିଶ୍ଳେଷଣ ଏବଂ ପ୍ରିଣ୍ଟ-ଯୋଗ୍ୟ A4 ରିପୋର୍ଟ କାର୍ଡ ତିଆରି କରନ୍ତୁ।'
                : 'Upload your school marksheet workbook (.xlsx / .xls) with Basic Information, Mark Sheet, and Attendance tabs to analyze class results and print A4 Progress Cards.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{workbook ? (isOr ? 'ନୂତନ Excel ଅପଲୋଡ୍' : 'Upload New Excel') : (isOr ? 'Excel ଅପଲୋଡ୍ କରନ୍ତୁ' : 'Upload Excel Marksheet')}</span>
            </button>

            <button
              type="button"
              onClick={downloadSchoolMarksheetTemplate}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{isOr ? 'Excel ଟେମ୍ପଲେଟ୍' : 'Download Template'}</span>
            </button>

            <button
              type="button"
              onClick={handleImportFromOmr}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2.5 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Layers className="w-4 h-4 shrink-0 text-indigo-700" />
              <span>
                {isOr ? 'OMR ଫଳାଫଳ ଆଣନ୍ତୁ' : 'Import OMR Results'}
                {savedOmrCount > 0 ? ` (${savedOmrCount})` : ''}
              </span>
            </button>

            {!workbook && (
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                <FileCheck2 className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ନମୁନା ଡାଟା ଲୋଡ୍' : 'Load Sample Class IX'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Active workbook metadata bar + Sub-tab Switcher */}
        {workbook && (
          <div className="pt-4 border-t border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{workbook.fileName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{workbook.students.length} students</span>
              <span aria-hidden="true">·</span>
              <span>
                {workbook.metadata.className} ({workbook.metadata.section}) · {workbook.metadata.academicYear}
              </span>
              <span aria-hidden="true">·</span>
              <span>Tabs: {workbook.detectedSheets.join(', ')}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Sub-tab Segmented Control */}
              <div
                role="tablist"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={subTab === 'analysis'}
                  onClick={() => setSubTab('analysis')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                    subTab === 'analysis'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span>{isOr ? '୧. ଫଳାଫଳ ବିଶ୍ଳେଷଣ' : '1. Result Analysis'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={subTab === 'reportcard'}
                  onClick={() => setSubTab('reportcard')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                    subTab === 'reportcard'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{isOr ? '୨. ରିପୋର୍ଟ କାର୍ଡ (PDF)' : '2. Report Card Generator (Printable PDF)'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowMetaEditor((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
                  showMetaEditor
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ବିଦ୍ୟାଳୟ ବିବରଣୀ' : 'School Details'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWorkbook(null);
                  setParseError(null);
                  setShowMetaEditor(false);
                }}
                title="Clear loaded marksheet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:text-red-700 hover:border-red-300 transition-colors cursor-pointer min-h-[40px]"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="sr-only sm:not-sr-only">{isOr ? 'ସଫା' : 'Clear'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Parse Error / Warnings */}
        {parseError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {workbook && workbook.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 space-y-1">
            {workbook.warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        )}

        {/* Editable School Metadata Override Panel */}
        {workbook && showMetaEditor && (
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isOr ? 'ବିଦ୍ୟାଳୟ ଓ ଅଧିବେଶନ ବିବରଣୀ ସମ୍ପାଦନା' : 'School & Academic Session Overrides'}
                </h3>
                <p className="text-xs text-slate-500">
                  Parsed from &lsquo;Basic Information&rsquo;. Changes immediately update all printable report cards and exports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMetaEditor(false)}
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                aria-label="Close school details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">School Name</label>
                <input
                  type="text"
                  value={workbook.metadata.schoolName}
                  onChange={(e) => updateMetaField('schoolName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={workbook.metadata.address}
                  onChange={(e) => updateMetaField('address', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={workbook.metadata.phone}
                  onChange={(e) => updateMetaField('phone', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="text"
                  value={workbook.metadata.email}
                  onChange={(e) => updateMetaField('email', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
                <input
                  type="text"
                  value={workbook.metadata.academicYear}
                  onChange={(e) => updateMetaField('academicYear', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 font-mono-tabular"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <input
                    type="text"
                    value={workbook.metadata.className}
                    onChange={(e) => updateMetaField('className', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Section / Div</label>
                  <input
                    type="text"
                    value={workbook.metadata.section}
                    onChange={(e) => updateMetaField('section', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class Teacher</label>
                <input
                  type="text"
                  value={workbook.metadata.classTeacher}
                  onChange={(e) => updateMetaField('classTeacher', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Principal / Headmaster</label>
                <input
                  type="text"
                  value={workbook.metadata.principalName}
                  onChange={(e) => updateMetaField('principalName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Promoted To Class</label>
                <input
                  type="text"
                  value={workbook.metadata.promotedToClass}
                  onChange={(e) => updateMetaField('promotedToClass', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total Working Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={workbook.metadata.totalWorkingDays}
                  onChange={(e) =>
                    updateMetaField('totalWorkingDays', Math.max(1, Number(e.target.value) || 200))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 font-mono-tabular"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* EMPTY STATE: DRAG & DROP UPLOAD ZONE */}
      {!workbook && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleExcelFile(file);
          }}
          className={`no-print print:hidden rounded-xl border-2 border-dashed p-10 sm:p-14 text-center transition-colors ${
            isDragging
              ? 'border-emerald-700 bg-emerald-50/70'
              : 'border-slate-300 bg-white hover:border-slate-400'
          }`}
        >
          <div className="max-w-xl mx-auto space-y-4">
            <div className="w-14 h-14 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-800">
              <FileSpreadsheet className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-bold text-slate-900">
                {isOr ? 'ବିଦ୍ୟାଳୟ Excel ମାର୍କସିଟ୍ ଏଠାରେ ଅପଲୋଡ୍ କରନ୍ତୁ' : 'Drop your school Excel workbook (.xlsx / .xls) here'}
              </h3>
              <p className="text-sm text-slate-600">
                Automatically parses <strong className="text-slate-800">Basic Information</strong>,{' '}
                <strong className="text-slate-800">Mark Sheet</strong> (FLO, SLE, TLH/S, MTH, GSC, SSC across Half-Yearly, Annual &amp; IA), and{' '}
                <strong className="text-slate-800">ATTENDANCE</strong> tabs.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors cursor-pointer min-h-[44px]"
              >
                <Upload className="w-4 h-4" />
                <span>{isOr ? 'ଫାଇଲ୍ ବାଛନ୍ତୁ (.xlsx / .xls)' : 'Select Marksheet File'}</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer min-h-[44px]"
              >
                <FileCheck2 className="w-4 h-4 text-emerald-700" />
                <span>{isOr ? '୨୦ ଛାତ୍ରଙ୍କ ନମୁନା ଲୋଡ୍ କରନ୍ତୁ' : 'Try with Sample Class IX (20 Students)'}</span>
              </button>
            </div>

            <p className="text-xs text-slate-500 pt-2">
              Formula applied: Final Marks (100) = ceil((Annual / 100) × 80 + IA) · Grading Scale: A1 (90–100) to F (&lt;33) · 100% offline processing.
            </p>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 1: RESULT ANALYSIS DASHBOARD                                 */}
      {/* ==================================================================== */}
      {workbook && analytics && (subTab === 'analysis' || printTarget === 'analysis') && (
        <div
          ref={analysisPrintRef}
          className={`space-y-6 ${analysisVisibleOnPrint ? 'print:block' : 'print:hidden'}`}
        >
          {/* Print-only Header for Result Analysis */}
          <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
            <h1 className="text-lg font-extrabold uppercase text-slate-950">
              {workbook.metadata.schoolName}
            </h1>
            <p className="text-xs text-slate-700">
              Result Analysis Report · {workbook.metadata.className} ({workbook.metadata.section}) · Academic Session {workbook.metadata.academicYear}
            </p>
          </div>

          {/* Export Action Strip */}
          <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-600">
              Final score formula: <span className="font-mono-tabular font-semibold text-slate-900">ceil((Annual / 100) × 80 + IA)</span> · Passing mark: <span className="font-mono-tabular font-semibold text-slate-900">33 / 100</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => exportResultAnalysisExcel(workbook)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ବିଶ୍ଳେଷଣ Excel ଡାଉନଲୋଡ୍' : 'Download Analysis Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrintAnalysis}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ବିଶ୍ଳେଷଣ ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Analysis Report'}</span>
              </button>
            </div>
          </div>

          {/* 1. SUMMARY KPI CARDS (6-column responsive grid, single-elevation, tabular figures) */}
          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Total Students</p>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {analytics.totalStudents}
              </p>
              <p className="text-xs text-slate-500">
                {workbook.metadata.className} · Sec {workbook.metadata.section}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Appeared Count</p>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {analytics.appearedCount}
              </p>
              <p className="text-xs text-slate-500 font-mono-tabular">
                {analytics.passCount} Passed · {analytics.failCount} Remedial
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Overall Pass %</p>
              <p
                className={`text-2xl font-bold font-mono-tabular ${
                  analytics.passPercent >= 85
                    ? 'text-emerald-700'
                    : analytics.passPercent >= 65
                    ? 'text-amber-700'
                    : 'text-red-700'
                }`}
              >
                {analytics.passPercent.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500">All 6 subjects ≥ 33</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Class Mean %</p>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {analytics.classMeanPercent.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 font-mono-tabular">
                Avg {analytics.classMeanTotal} / 600
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Highest Score</p>
              <p className="text-2xl font-bold text-emerald-800 font-mono-tabular">
                {analytics.highestStudent ? `${analytics.highestStudent.finalTotal}` : '—'}
                <span className="text-xs font-semibold text-slate-500"> / 600</span>
              </p>
              <p className="text-xs text-slate-700 font-medium truncate" title={analytics.highestStudent?.name}>
                {analytics.highestStudent
                  ? `${analytics.highestStudent.name} (${analytics.highestStudent.finalPercent}%)`
                  : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Lowest Score</p>
              <p className="text-2xl font-bold text-red-700 font-mono-tabular">
                {analytics.lowestStudent ? `${analytics.lowestStudent.finalTotal}` : '—'}
                <span className="text-xs font-semibold text-slate-500"> / 600</span>
              </p>
              <p className="text-xs text-slate-700 font-medium truncate" title={analytics.lowestStudent?.name}>
                {analytics.lowestStudent
                  ? `${analytics.lowestStudent.name} (${analytics.lowestStudent.finalPercent}%)`
                  : '—'}
              </p>
            </div>
          </section>

          {/* 2. SUBJECT-WISE PERFORMANCE CHART + GRADE DISTRIBUTION CHART */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 print-avoid-break">
            {/* Subject-Wise Grouped Bar Chart */}
            <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Subject-Wise Mean Comparison
                  </h3>
                  <p className="text-xs text-slate-500">
                    Half-Yearly (/100), Annual (/100), IA scaled to %, and Cumulative Final Mean (/100)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
                    H.Y Mean
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-sky-600 inline-block" />
                    Annual Mean
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-amber-500 inline-block" />
                    IA (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-emerald-700 inline-block" />
                    Final Mean
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 640 245"
                  className="w-full min-w-[460px] h-auto"
                  role="img"
                  aria-label="Subject-wise mean marks grouped bar chart"
                >
                  {/* Horizontal gridlines */}
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = 205 - tick * 1.8;
                    return (
                      <g key={tick}>
                        <line
                          x1={38}
                          y1={y}
                          x2={624}
                          y2={y}
                          stroke={tick === 0 ? '#94a3b8' : '#e2e8f0'}
                          strokeDasharray={tick === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={30}
                          y={y + 4}
                          textAnchor="end"
                          fontSize={10}
                          fill="#64748b"
                          fontFamily="var(--font-mono)"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {/* Pass threshold line at 33 */}
                  <line
                    x1={38}
                    y1={205 - 33 * 1.8}
                    x2={624}
                    y2={205 - 33 * 1.8}
                    stroke="#dc2626"
                    strokeOpacity={0.45}
                    strokeDasharray="4 3"
                  />

                  {/* Subject groups */}
                  {analytics.subjectStats.map((subj, idx) => {
                    const groupX = 54 + idx * 95;
                    const barW = 16;
                    const iaPct = Number(((subj.iaMean / 20) * 100).toFixed(1));
                    const bars = [
                      { val: subj.hyMean, color: '#94a3b8', label: `H.Y ${subj.hyMean}` },
                      { val: subj.annualMean, color: '#0284c7', label: `Ann ${subj.annualMean}` },
                      { val: iaPct, color: '#f59e0b', label: `IA ${subj.iaMean}/20` },
                      { val: subj.finalMean, color: '#047857', label: `Final ${subj.finalMean}` },
                    ];

                    return (
                      <g key={subj.code}>
                        {bars.map((b, bIdx) => {
                          const h = Math.max(2, b.val * 1.8);
                          const x = groupX + bIdx * (barW + 3);
                          const y = 205 - h;
                          return (
                            <g key={bIdx}>
                              <rect x={x} y={y} width={barW} height={h} rx={2} fill={b.color}>
                                <title>{`${subj.shortLabel} · ${b.label}`}</title>
                              </rect>
                              {bIdx === 3 && (
                                <text
                                  x={x + barW / 2}
                                  y={y - 5}
                                  textAnchor="middle"
                                  fontSize={9.5}
                                  fontWeight={700}
                                  fill="#065f46"
                                  fontFamily="var(--font-mono)"
                                >
                                  {subj.finalMean.toFixed(0)}
                                </text>
                              )}
                            </g>
                          );
                        })}
                        <text
                          x={groupX + 36}
                          y={224}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={700}
                          fill="#0f172a"
                        >
                          {subj.shortLabel}
                        </text>
                        <text
                          x={groupX + 36}
                          y={238}
                          textAnchor="middle"
                          fontSize={9.5}
                          fill="#64748b"
                          fontFamily="var(--font-mono)"
                        >
                          {subj.passPercent}% pass
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Grade Distribution Visual Breakdown (A1 to F) */}
            <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Grade Distribution (A1 – F)</h3>
                <p className="text-xs text-slate-500">
                  Student breakdown by Cumulative Final overall percentage
                </p>
              </div>

              <div className="space-y-2.5">
                {analytics.gradeDistribution.map((g) => {
                  const widthPct = g.count > 0 ? Math.max(4, (g.count / maxGradeCount) * 100) : 0;
                  return (
                    <div key={g.grade} className="grid grid-cols-[36px_1fr_90px] items-center gap-3 text-sm">
                      <span className="font-mono-tabular font-bold text-slate-900">{g.grade}</span>
                      <div className="space-y-0.5">
                        <div className="h-5 w-full rounded bg-slate-100 overflow-hidden flex items-center">
                          {g.count > 0 && (
                            <div
                              className="h-full rounded transition-all duration-200"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: GRADE_BAR_COLORS[g.grade],
                              }}
                            />
                          )}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                        <span className="font-bold text-slate-950">{g.count}</span>{' '}
                        <span className="text-slate-500">({g.percent}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
                <span>A1–B2 (60%+): {analytics.gradeDistribution.slice(0, 4).reduce((a, b) => a + b.count, 0)} students</span>
                <span>E &amp; F (≤40%): {analytics.gradeDistribution.slice(6).reduce((a, b) => a + b.count, 0)} students</span>
              </div>
            </div>
          </section>

          {/* 3. SUBJECT-WISE PERFORMANCE TABLE */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden print-avoid-break">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Subject-Wise Performance Breakdown
              </h3>
              <p className="text-xs text-slate-500">
                Comparison of Half-Yearly, Annual, Internal Assessment (out of 20), and Cumulative Final results
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left tabular-nums">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3 text-right">H.Y Mean (/100)</th>
                    <th className="px-4 py-3 text-right">Annual Mean (/100)</th>
                    <th className="px-4 py-3 text-right">IA Mean (/20)</th>
                    <th className="px-4 py-3 text-right">Final Mean (/100)</th>
                    <th className="px-4 py-3 text-right">Highest</th>
                    <th className="px-4 py-3 text-right">Lowest</th>
                    <th className="px-4 py-3 text-right">Pass Count (≥33)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analytics.subjectStats.map((s) => (
                    <tr key={s.code} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-950">{s.shortLabel}</span>
                        <span className="text-slate-500 text-xs ml-2">{s.fullName}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                        {s.hyMean.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                        {s.annualMean.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                        {s.iaMean.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-emerald-800">
                        {s.finalMean.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-900">
                        {s.highestFinal}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono-tabular font-semibold ${
                          s.lowestFinal < 33 ? 'text-red-700' : 'text-slate-800'
                        }`}
                      >
                        {s.lowestFinal}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <span className="font-bold text-slate-950">
                          {s.passCount} / {s.appearedCount}
                        </span>{' '}
                        <span className="text-xs text-slate-500">({s.passPercent}%)</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. MERIT RANK LIST & NEEDS ATTENTION / REMEDIAL LIST */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Merit Rank List */}
            <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {showAllMerit ? 'Complete Class Merit Rank List' : 'Top 5 Merit Rank List'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Sorted by Cumulative Final Total (out of 600)
                    </p>
                  </div>
                </div>
                {analytics.meritList.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllMerit((v) => !v)}
                    className="no-print print:hidden text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2 cursor-pointer"
                  >
                    {showAllMerit
                      ? 'Show Top 5 Only'
                      : `Show All ${analytics.meritList.length} Students`}
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left tabular-nums">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <tr>
                      <th className="px-3.5 py-2.5 text-center">Rank</th>
                      <th className="px-3.5 py-2.5 text-center">Roll</th>
                      <th className="px-3.5 py-2.5">Student Name</th>
                      <th className="px-3.5 py-2.5 text-right">H.Y</th>
                      <th className="px-3.5 py-2.5 text-right">Annual</th>
                      <th className="px-3.5 py-2.5 text-right">Final</th>
                      <th className="px-3.5 py-2.5 text-right">Final %</th>
                      <th className="px-3.5 py-2.5 text-center">Grade</th>
                      <th className="px-3 py-2.5 text-right no-print print:hidden">Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(showAllMerit ? analytics.meritList : analytics.meritList.slice(0, 5)).map(
                      (student) => (
                        <tr key={student.rollNo} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 text-center font-mono-tabular font-bold text-slate-900">
                            #{student.rank}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono-tabular text-slate-700">
                            {student.rollNo}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-950">
                            {student.name}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-600">
                            {student.hyTotal}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-600">
                            {student.annualTotal}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono-tabular font-bold text-emerald-800">
                            {student.finalTotal}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                            {student.finalPercent.toFixed(1)}%
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono-tabular font-bold text-slate-900">
                            {student.finalGrade}
                          </td>
                          <td className="px-3 py-2.5 text-right no-print print:hidden">
                            <button
                              type="button"
                              onClick={() => jumpToStudentCard(student.rollNo)}
                              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              View Card
                            </button>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Needs Attention / Remedial List */}
            <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Needs Attention / Remedial List
                    </h3>
                    <p className="text-xs text-slate-500">
                      Students scoring below 33 in one or more subjects
                    </p>
                  </div>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-red-700">
                  {analytics.remedialList.length}
                </span>
              </div>

              {analytics.remedialList.length === 0 ? (
                <div className="p-8 text-center space-y-1">
                  <p className="text-sm font-semibold text-emerald-800">
                    100% Pass Across All Subjects
                  </p>
                  <p className="text-xs text-slate-500">
                    Every appeared student scored 33 or above in all six subjects.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {analytics.remedialList.map((student) => (
                    <div
                      key={student.rollNo}
                      className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-red-50/30"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-sm">
                          <span className="font-mono-tabular font-bold text-slate-700">
                            Roll {student.rollNo}
                          </span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-bold text-slate-950">{student.name}</span>
                        </div>
                        <p className="text-xs text-red-700 font-semibold font-mono-tabular">
                          Failed:{' '}
                          {student.failedSubjects
                            .map((code) => {
                              const label =
                                SUBJECT_LIST.find((s) => s.code === code)?.shortLabel ?? code;
                              return `${label} (${student.subjects[code].finalMarks})`;
                            })
                            .join(', ')}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          Final Total: {student.finalTotal} / 600 ({student.finalPercent.toFixed(1)}% · Grade {student.finalGrade})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToStudentCard(student.rollNo)}
                        className="no-print print:hidden text-xs font-semibold text-emerald-800 hover:underline shrink-0 cursor-pointer pt-0.5"
                      >
                        View Card
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 2: REPORT CARD GENERATOR (BY ROLL NUMBER -> PRINTABLE PDF)   */}
      {/* ==================================================================== */}
      {workbook && selectedStudent && (subTab === 'reportcard' || printTarget === 'single-card' || printTarget === 'batch-cards') && (
        <div className="space-y-6">
          {/* Interactive Controls Bar (always hidden when printing) */}
          <div className="no-print print:hidden rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              {/* Roll Number Search / Autocomplete + Prev/Next */}
              <div className="lg:col-span-5 space-y-1.5" ref={dropdownContainerRef}>
                <label className="block text-xs font-semibold text-slate-700">
                  Select Student by Roll Number or Name ({selectedIndex + 1} of {workbook.students.length})
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrevRoll}
                    title="Previous Roll Number"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs font-semibold ml-0.5">Prev</span>
                  </button>

                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={
                        dropdownOpen
                          ? rollSearch
                          : `Roll ${selectedStudent.rollNo} — ${selectedStudent.name}`
                      }
                      onFocus={() => {
                        setRollSearch('');
                        setDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        setRollSearch(e.target.value);
                        setDropdownOpen(true);
                      }}
                      placeholder="Type Roll No. or Student Name..."
                      className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm font-medium text-slate-900 min-h-[42px]"
                    />

                    {dropdownOpen && (
                      <div className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                        {filteredRollOptions.length === 0 ? (
                          <div className="px-3.5 py-3 text-xs text-slate-500">
                            No student matching &ldquo;{rollSearch}&rdquo;
                          </div>
                        ) : (
                          filteredRollOptions.map((s) => (
                            <button
                              key={s.rollNo}
                              type="button"
                              onClick={() => {
                                setSelectedRoll(s.rollNo);
                                setRollSearch('');
                                setDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 hover:bg-emerald-50 cursor-pointer ${
                                s.rollNo === selectedStudent.rollNo
                                  ? 'bg-emerald-50/70 font-bold text-emerald-950'
                                  : 'text-slate-800'
                              }`}
                            >
                              <span className="truncate">
                                <span className="font-mono-tabular font-bold mr-2">
                                  Roll {s.rollNo}
                                </span>
                                {s.name}
                              </span>
                              <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                                {s.finalPercent.toFixed(1)}% · {s.finalGrade}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={goNextRoll}
                    title="Next Roll Number"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
                  >
                    <span className="hidden sm:inline text-xs font-semibold mr-0.5">Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Report Type Selector — with dedicated Half-Yearly Exam Progress Card option */}
              <div className="lg:col-span-4 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  {isOr ? 'ପ୍ରୋଗ୍ରେସ୍ କାର୍ଡ ପ୍ରକାର' : 'Report Card Type'}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                  {(
                    [
                      { id: 'cumulative', label: isOr ? 'ବାର୍ଷିକ + ସଞ୍ଚିତ' : 'Cumulative Final' },
                      { id: 'annual', label: isOr ? 'ବାର୍ଷିକ (Annual)' : 'Annual Exam' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReportMode(opt.id)}
                      className={`px-2 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[34px] ${
                        reportMode === opt.id
                          ? 'bg-white text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setReportMode('half-yearly')}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-colors cursor-pointer min-h-[36px] ${
                    reportMode === 'half-yearly'
                      ? 'bg-amber-600 border-amber-700 text-white shadow-sm'
                      : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  <span>
                    {isOr
                      ? 'ହାଫ୍ ଇୟରଲି ପ୍ରୋଗ୍ରେସ୍ କାର୍ଡ (Half-Yearly Exam)'
                      : 'Separate Half-Yearly Exam Progress Card'}
                  </span>
                </button>
              </div>

              {/* Promoted To Class */}
              <div className="lg:col-span-3 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Promoted To Class
                </label>
                <input
                  type="text"
                  value={workbook.metadata.promotedToClass}
                  onChange={(e) => updateMetaField('promotedToClass', e.target.value)}
                  placeholder="e.g., Class X"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 min-h-[42px]"
                />
              </div>
            </div>

            {/* Secondary row: Optional School Logo + Print Single & Batch Print All */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                >
                  <ImagePlus className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    {workbook.metadata.logoDataUrl ? 'Change School Logo' : 'Upload School Logo (Optional)'}
                  </span>
                </button>
                {workbook.metadata.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateMetaField('logoDataUrl', null)}
                    className="text-xs font-semibold text-slate-500 hover:text-red-700 cursor-pointer"
                  >
                    Remove Logo
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={pdfJob !== null}
                  onClick={() => startPdfDownload('single')}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                >
                  {pdfJob?.type === 'single' ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {pdfJob?.type === 'single'
                      ? 'Generating PDF...'
                      : `Download PDF (Roll ${selectedStudent.rollNo})`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={pdfJob !== null}
                  onClick={() => handlePrintReportCards('single')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                >
                  <Printer className="w-4 h-4 shrink-0 text-slate-700" />
                  <span>Print / Save as PDF (Roll {selectedStudent.rollNo})</span>
                </button>

                <button
                  type="button"
                  disabled={pdfJob !== null}
                  onClick={() => startPdfDownload('batch')}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                >
                  {pdfJob?.type === 'batch' ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin text-emerald-800" />
                  ) : (
                    <Layers className="w-4 h-4 shrink-0 text-emerald-800" />
                  )}
                  <span>
                    {pdfJob?.type === 'batch' && pdfProgress
                      ? `Generating PDF... (${pdfProgress.current}/${pdfProgress.total})`
                      : `Batch Download All PDF (${workbook.students.length})`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={pdfJob !== null}
                  onClick={() => handlePrintReportCards('batch')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                >
                  <Printer className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>Batch Print All ({workbook.students.length} Roll Nos.)</span>
                </button>
              </div>
            </div>

            {/* Live PDF Generation Progress / Export Feedback */}
            {pdfJob && pdfProgress && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-emerald-950"
              >
                <div className="flex items-center gap-2.5 font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-800 shrink-0" />
                  <span>
                    {pdfJob.type === 'batch'
                      ? `Generating PDF... Processing student ${pdfProgress.current} of ${pdfProgress.total} (A4 Portrait)`
                      : `Generating A4 PDF for Roll ${selectedStudent.rollNo}...`}
                  </span>
                </div>
                {pdfJob.type === 'batch' && (
                  <div className="w-full sm:w-44 h-2 rounded-full bg-emerald-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-800 transition-all duration-150"
                      style={{
                        width: `${Math.round((pdfProgress.current / Math.max(1, pdfProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {exportFeedback && !pdfJob && (
              <div
                role="status"
                className={`rounded-lg border px-4 py-2.5 text-sm flex items-center justify-between gap-3 ${
                  exportFeedback.kind === 'success'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  {exportFeedback.kind === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  )}
                  <span>{exportFeedback.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setExportFeedback(null)}
                  className="p-1 rounded hover:bg-black/5 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* LIVE SINGLE REPORT CARD PREVIEW (shown on screen; printed when single-card mode active) */}
          <div className={singleCardVisibleOnPrint ? 'block print:block' : 'block print:hidden'}>
            <ReportCardSheet
              student={selectedStudent}
              metadata={workbook.metadata}
              mode={reportMode}
              promotedToOverride={workbook.metadata.promotedToClass}
            />
          </div>

          {/* OFFSCREEN FIXED-A4 STAGE FOR DIRECT PDF GENERATION (mounted only while generating) */}
          {pdfJob && (
            <div
              ref={captureStageRef}
              data-pdf-capture-stage="true"
              aria-hidden="true"
              className="no-print fixed top-0 -left-[12000px] w-[794px] bg-white pointer-events-none -z-10"
            >
              {pdfJob.type === 'single' ? (
                <ReportCardSheet
                  student={selectedStudent}
                  metadata={workbook.metadata}
                  mode={reportMode}
                  promotedToOverride={workbook.metadata.promotedToClass}
                  forPdfCapture
                />
              ) : (
                workbook.students.map((student) => (
                  <ReportCardSheet
                    key={student.rollNo}
                    student={student}
                    metadata={workbook.metadata}
                    mode={reportMode}
                    promotedToOverride={workbook.metadata.promotedToClass}
                    forPdfCapture
                  />
                ))
              )}
            </div>
          )}

          {/* SYNCHRONOUS HIDDEN STAGE FOR DEDICATED PRINT POP-UP WINDOW / IFRAME */}
          {printStageMode !== 'none' && (
            <div
              ref={printStageRef}
              aria-hidden="true"
              className="no-print fixed top-0 -left-[12000px] w-[794px] bg-white pointer-events-none -z-10"
            >
              {printStageMode === 'single' ? (
                <ReportCardSheet
                  student={selectedStudent}
                  metadata={workbook.metadata}
                  mode={reportMode}
                  promotedToOverride={workbook.metadata.promotedToClass}
                  forPdfCapture
                />
              ) : (
                workbook.students.map((student) => (
                  <ReportCardSheet
                    key={student.rollNo}
                    student={student}
                    metadata={workbook.metadata}
                    mode={reportMode}
                    promotedToOverride={workbook.metadata.promotedToClass}
                    forPdfCapture
                    pageBreakAfter
                  />
                ))
              )}
            </div>
          )}

          {/* BATCH PRINT CONTAINER (only mounted/printed when native print fallback is triggered) */}
          {batchCardsVisibleOnPrint && (
            <div className="hidden print:block">
              {workbook.students.map((student, idx) => (
                <ReportCardSheet
                  key={student.rollNo}
                  student={student}
                  metadata={workbook.metadata}
                  mode={reportMode}
                  promotedToOverride={workbook.metadata.promotedToClass}
                  pageBreakBefore={idx > 0}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
