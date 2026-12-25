import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileCode2,
  FileText,
  Printer,
  Scissors,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  Language,
  OmrClassSection,
  OmrPdfLayoutMode,
  OmrPrintMode,
  OmrRosterStudent,
  OmrSetCode,
  RollDigitCount,
} from '../../types';
import {
  getCanonicalOmrLayout,
  OMR_16_POINT_FIDUCIALS,
  OMR_ROLL_DIGITS,
  OMR_SHEET_SPEC,
  type CanonicalOmrLayout,
} from '../../utils/omrLayout';
import { formatClassSectionLabel, formatRollDigits } from '../../utils/omrRosterStore';
import { OMR_SET_CODES } from '../../utils/omrExamStore';
import { sortStudentsByRollAndName } from '../../utils/evaluationSyncService';
import {
  downloadOmrSheetsPdf,
  downloadPrintableOmrSheet,
  printOmrSheetsDirect,
} from '../../utils/learnerExports';

interface OmrSheetGeneratorPanelProps {
  lang: Language;
  examTitle: string;
  examDate?: string;
  questionCount: number;
  rollDigits: RollDigitCount;
  /** Exact enabled set codes synced strictly from Setup (empty = blank set code block) */
  enabledSetCodes?: OmrSetCode[];
  /** Legacy boolean fallback if enabledSetCodes is omitted */
  useSetCodes?: boolean;
  rosters: OmrClassSection[];
  selectedClassId: string;
  onSelectClassId?: (classId: string) => void;
  /** Optional close handler; renders as an immediate non-scrolling modal overlay */
  onClose?: () => void;
}

interface SingleOmrSvgContentProps {
  layout: CanonicalOmrLayout;
  examTitle: string;
  examDate: string;
  questionCount: number;
  rollDigits: RollDigitCount;
  printMode: OmrPrintMode;
  classLabel: string;
  enabledSetCodes: OmrSetCode[];
  student?: OmrRosterStudent;
}

const SingleOmrSvgContent: React.FC<SingleOmrSvgContentProps> = ({
  layout,
  examTitle,
  examDate,
  questionCount,
  rollDigits,
  printMode,
  classLabel,
  enabledSetCodes,
  student,
}) => {
  const rg = layout.rollGrid;
  const sc = layout.setCodeGrid;
  const formattedRoll = student ? formatRollDigits(student.rollNumber, rollDigits) : '';

  return (
    <g>
      {/* White sheet canvas */}
      <rect
        x={0}
        y={0}
        width={OMR_SHEET_SPEC.sheetWidthMm}
        height={OMR_SHEET_SPEC.sheetHeightMm}
        fill="#ffffff"
      />

      {/* Silent 16-Point Perimeter Registration Marks */}
      <rect
        x={OMR_SHEET_SPEC.markOffsetMm}
        y={OMR_SHEET_SPEC.markOffsetMm}
        width={OMR_SHEET_SPEC.markSizeMm}
        height={OMR_SHEET_SPEC.markSizeMm}
        fill="#000000"
      />
      <rect
        x={OMR_SHEET_SPEC.sheetWidthMm - OMR_SHEET_SPEC.markOffsetMm - OMR_SHEET_SPEC.markSizeMm}
        y={OMR_SHEET_SPEC.markOffsetMm}
        width={OMR_SHEET_SPEC.markSizeMm}
        height={OMR_SHEET_SPEC.markSizeMm}
        fill="#000000"
      />
      <rect
        x={OMR_SHEET_SPEC.markOffsetMm}
        y={OMR_SHEET_SPEC.sheetHeightMm - OMR_SHEET_SPEC.markOffsetMm - OMR_SHEET_SPEC.markSizeMm}
        width={OMR_SHEET_SPEC.markSizeMm}
        height={OMR_SHEET_SPEC.markSizeMm}
        fill="#000000"
      />
      <rect
        x={OMR_SHEET_SPEC.sheetWidthMm - OMR_SHEET_SPEC.markOffsetMm - OMR_SHEET_SPEC.markSizeMm}
        y={OMR_SHEET_SPEC.sheetHeightMm - OMR_SHEET_SPEC.markOffsetMm - OMR_SHEET_SPEC.markSizeMm}
        width={OMR_SHEET_SPEC.markSizeMm}
        height={OMR_SHEET_SPEC.markSizeMm}
        fill="#000000"
      />
      {OMR_16_POINT_FIDUCIALS.filter((d) => d.kind !== 'corner').map((dot) => (
        <circle
          key={dot.id}
          cx={dot.xMm}
          cy={dot.yMm}
          r={dot.radiusMm}
          fill="#000000"
        />
      ))}

      {/* Left Header & Student Info Card */}
      <text x={16} y={21.8} fontSize={4.6} fontWeight={800} fill="#0f172a">
        {(examTitle || 'School Sahayak OMR Exam').slice(0, 34)}
      </text>
      <text x={16} y={26.6} fontSize={2.6} fontWeight={700} fill="#475569">
        {`SAHAYATA SMART SCHOOL · ${questionCount}Q · ${rollDigits}-DIGIT ROLL${examDate ? ` · ${examDate}` : ''}`}
      </text>

      <rect
        x={16}
        y={29.8}
        width={95}
        height={31.2}
        rx={1.5}
        fill="#f8fafc"
        stroke="#475569"
        strokeWidth={0.4}
      />

      <text x={19} y={37.2} fontSize={2.8} fontWeight={800} fill="#334155">
        NAME:
      </text>
      {student ? (
        <text x={36} y={37.2} fontSize={3.5} fontWeight={800} fill="#0f172a">
          {student.name.slice(0, 28)}
        </text>
      ) : (
        <line x1={36} y1={38} x2={107} y2={38} stroke="#94a3b8" strokeWidth={0.3} />
      )}

      <text x={19} y={46.6} fontSize={2.8} fontWeight={800} fill="#334155">
        CLASS:
      </text>
      {classLabel ? (
        <text x={36} y={46.6} fontSize={3.1} fontWeight={700} fill="#0f172a">
          {classLabel.slice(0, 18)}
        </text>
      ) : (
        <line x1={36} y1={47.4} x2={69} y2={47.4} stroke="#94a3b8" strokeWidth={0.3} />
      )}
      <text x={71} y={46.6} fontSize={2.6} fontWeight={800} fill="#334155">
        ID:
      </text>
      {student && (student.userId || student.admissionNo) ? (
        <text x={77} y={46.6} fontSize={2.85} fontWeight={800} fontFamily="monospace" fill="#065f46">
          {(student.userId || student.admissionNo || '').slice(0, 14)}
        </text>
      ) : (
        <line x1={77} y1={47.4} x2={107} y2={47.4} stroke="#94a3b8" strokeWidth={0.3} />
      )}

      <text x={19} y={56} fontSize={2.8} fontWeight={800} fill="#334155">
        ROLL NO:
      </text>
      {student ? (
        <text x={39} y={56} fontSize={3.8} fontWeight={800} fontFamily="monospace" fill="#0f172a">
          {formattedRoll}
        </text>
      ) : (
        <line x1={39} y1={56.8} x2={71} y2={56.8} stroke="#94a3b8" strokeWidth={0.3} />
      )}

      <text x={74} y={56} fontSize={2.8} fontWeight={800} fill="#334155">
        DATE:
      </text>
      {examDate ? (
        <text x={85} y={56} fontSize={2.9} fontWeight={700} fontFamily="monospace" fill="#0f172a">
          {examDate}
        </text>
      ) : (
        <line x1={85} y1={56.8} x2={107} y2={56.8} stroke="#94a3b8" strokeWidth={0.3} />
      )}

      {/* Question Set Code Bubble Row — completely blank when no set code option (A–D) is selected */}
      {enabledSetCodes.length > 0 && (
        <g>
          <rect
            x={sc.leftMm}
            y={sc.topMm}
            width={sc.widthMm}
            height={sc.heightMm}
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth={0.42}
          />
          <rect
            x={sc.leftMm}
            y={sc.topMm}
            width={sc.labelWidthMm}
            height={sc.heightMm}
            fill="#0f172a"
          />
          <text
            x={sc.leftMm + sc.labelWidthMm / 2}
            y={sc.topMm + 4.8}
            textAnchor="middle"
            fontSize={2.5}
            fontWeight={800}
            fill="#ffffff"
          >
            QUESTION SET
          </text>
          <text
            x={sc.leftMm + sc.labelWidthMm / 2}
            y={sc.topMm + 8.8}
            textAnchor="middle"
            fontSize={1.95}
            fontWeight={600}
            fill="#cbd5e1"
          >
            {enabledSetCodes.length === 1 ? `SET ${enabledSetCodes[0]}` : 'DARKEN SET CODE'}
          </text>
          {sc.bubbles
            .filter((sb) => enabledSetCodes.includes(sb.code))
            .map((sb) => (
              <g key={`sc-${sb.code}`}>
                <circle
                  cx={sb.xMm}
                  cy={sb.yMm}
                  r={sb.radiusMm}
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth={0.4}
                />
                <text
                  x={sb.xMm}
                  y={sb.yMm + sb.radiusMm * 0.34}
                  textAnchor="middle"
                  fontSize={2.8}
                  fontWeight={800}
                  fill="#334155"
                >
                  {sb.code}
                </text>
              </g>
            ))}
        </g>
      )}

      {/* Top-Right Roll Number Bubbling Grid */}
      <rect
        x={rg.leftMm}
        y={rg.topMm}
        width={rg.widthMm}
        height={rg.heightMm}
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth={0.45}
      />
      <rect
        x={rg.leftMm}
        y={rg.topMm}
        width={rg.widthMm}
        height={rg.titleHeightMm}
        fill="#0f172a"
      />
      <text
        x={rg.leftMm + rg.widthMm / 2}
        y={rg.topMm + rg.titleHeightMm * 0.72}
        textAnchor="middle"
        fontSize={2.5}
        fontWeight={800}
        fill="#ffffff"
      >
        {`ROLL NUMBER (${rollDigits} DIGITS)`}
      </text>

      <rect
        x={rg.leftMm + 0.2}
        y={rg.topMm + rg.titleHeightMm}
        width={rg.widthMm - 0.4}
        height={rg.digitBoxRowHeightMm}
        fill="#f8fafc"
      />
      <line
        x1={rg.leftMm}
        y1={rg.topMm + rg.titleHeightMm + rg.digitBoxRowHeightMm}
        x2={rg.leftMm + rg.widthMm}
        y2={rg.topMm + rg.titleHeightMm + rg.digitBoxRowHeightMm}
        stroke="#94a3b8"
        strokeWidth={0.28}
      />

      {rg.columns.map((col) => (
        <g key={`roll-box-${col.colIndex}`}>
          <rect
            x={col.boxLeftMm}
            y={col.boxTopMm}
            width={col.boxWidthMm}
            height={col.boxHeightMm}
            fill="#ffffff"
            stroke="#1e293b"
            strokeWidth={0.32}
          />
          {student && (
            <text
              x={col.centerXMm}
              y={col.boxTopMm + col.boxHeightMm * 0.78}
              textAnchor="middle"
              fontSize={3.8}
              fontWeight={800}
              fontFamily="monospace"
              fill="#0f172a"
            >
              {formattedRoll[col.colIndex] || ''}
            </text>
          )}
        </g>
      ))}

      <line
        x1={rg.leftMm + rg.labelRailWidthMm}
        y1={rg.bubblesTopMm - 0.4}
        x2={rg.leftMm + rg.labelRailWidthMm}
        y2={rg.topMm + rg.heightMm}
        stroke="#cbd5e1"
        strokeWidth={0.22}
      />

      {OMR_ROLL_DIGITS.map((d) => (
        <text
          key={`rail-${d}`}
          x={rg.leftMm + rg.labelRailWidthMm / 2}
          y={rg.bubblesTopMm + (d + 0.5) * rg.rowHeightMm + 0.85}
          textAnchor="middle"
          fontSize={2.4}
          fontWeight={800}
          fontFamily="monospace"
          fill="#475569"
        >
          {d}
        </text>
      ))}

      {rg.bubbles.map((rb) => {
        const isDarkened =
          Boolean(student) &&
          printMode === 'personalized' &&
          formattedRoll.length === rollDigits &&
          Number(formattedRoll[rb.colIndex]) === rb.digit;
        return (
          <g key={`rb-${rb.colIndex}-${rb.digit}`}>
            <circle
              cx={rb.xMm}
              cy={rb.yMm}
              r={rb.radiusMm}
              fill={isDarkened ? '#000000' : '#ffffff'}
              stroke={isDarkened ? '#000000' : '#1e293b'}
              strokeWidth={0.32}
            />
            {!isDarkened && (
              <text
                x={rb.xMm}
                y={rb.yMm + 0.72}
                textAnchor="middle"
                fontSize={1.95}
                fontWeight={700}
                fontFamily="monospace"
                fill="#64748b"
              >
                {rb.digit}
              </text>
            )}
          </g>
        );
      })}

      {/* Canonical Answer Columns & Bubbles */}
      {layout.columns.map((col) => {
        const firstRow = layout.bubblesByQuestion.get(col.startQ) || [];
        const qList: number[] = [];
        for (let q = col.startQ; q <= col.endQ; q++) qList.push(q);

        return (
          <g key={`col-${col.colIndex}`}>
            <rect
              x={col.leftMm}
              y={col.topMm}
              width={col.widthMm}
              height={col.heightMm}
              fill="#ffffff"
              stroke="#334155"
              strokeWidth={0.4}
            />
            <rect
              x={col.leftMm + 0.2}
              y={col.topMm + 0.2}
              width={col.widthMm - 0.4}
              height={col.headerHeightMm}
              fill="#e2e8f0"
            />
            <text
              x={col.leftMm + col.qNumColWidthMm / 2}
              y={col.topMm + col.headerHeightMm * 0.72}
              textAnchor="middle"
              fontSize={layout.numCols >= 4 ? 2.5 : 3}
              fontWeight={800}
              fontFamily="monospace"
              fill="#0f172a"
            >
              Q#
            </text>
            {firstRow.map((b) => (
              <text
                key={`hdr-${col.colIndex}-${b.option}`}
                x={b.xMm}
                y={col.topMm + col.headerHeightMm * 0.72}
                textAnchor="middle"
                fontSize={layout.numCols >= 4 ? 2.5 : 3}
                fontWeight={800}
                fontFamily="monospace"
                fill="#0f172a"
              >
                {b.option}
              </text>
            ))}

            {qList.map((q, rIdx) => {
              const qBubbles = layout.bubblesByQuestion.get(q) || [];
              if (qBubbles.length === 0) return null;
              const cy = qBubbles[0].yMm;
              const rowTop = cy - col.rowHeightMm / 2;
              return (
                <g key={`q-${q}`}>
                  {rIdx % 2 === 1 && (
                    <rect
                      x={col.leftMm + 0.25}
                      y={rowTop}
                      width={col.widthMm - 0.5}
                      height={col.rowHeightMm}
                      fill="#f8fafc"
                    />
                  )}
                  <text
                    x={col.leftMm + col.qNumColWidthMm / 2}
                    y={cy + 0.9}
                    textAnchor="middle"
                    fontSize={layout.numCols >= 4 ? 2.35 : 2.85}
                    fontWeight={800}
                    fontFamily="monospace"
                    fill="#0f172a"
                  >
                    {String(q).padStart(2, '0')}
                  </text>
                  {qBubbles.map((b) => (
                    <g key={`b-${q}-${b.option}`}>
                      <circle
                        cx={b.xMm}
                        cy={b.yMm}
                        r={b.radiusMm}
                        fill="#ffffff"
                        stroke="#0f172a"
                        strokeWidth={0.34}
                      />
                      <text
                        x={b.xMm}
                        y={b.yMm + b.radiusMm * 0.34}
                        textAnchor="middle"
                        fontSize={Math.max(1.7, b.radiusMm * 0.82)}
                        fontWeight={700}
                        fill="#64748b"
                      >
                        {b.option}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
};

export const OmrSheetGeneratorPanel: React.FC<OmrSheetGeneratorPanelProps> = ({
  lang,
  examTitle,
  examDate = '',
  questionCount,
  rollDigits,
  enabledSetCodes: enabledSetCodesProp,
  useSetCodes = false,
  rosters,
  selectedClassId,
  onSelectClassId,
  onClose,
}) => {
  const isOr = lang === 'or';
  const [localClassId, setLocalClassId] = useState(selectedClassId || rosters[0]?.id || '');

  useEffect(() => {
    if (selectedClassId) {
      setLocalClassId(selectedClassId);
    } else if (rosters.length > 0 && !rosters.some((c) => c.id === localClassId)) {
      setLocalClassId(rosters[0].id);
    }
  }, [localClassId, rosters, selectedClassId]);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === localClassId) || rosters[0] || null,
    [rosters, localClassId]
  );

  const sortedClassStudents = useMemo(() => {
    if (!activeClass) return [];
    return sortStudentsByRollAndName(activeClass.students);
  }, [activeClass]);

  const [printMode, setPrintMode] = useState<OmrPrintMode>(() =>
    sortedClassStudents.length > 0 ? 'personalized' : 'blank'
  );
  const [layoutMode, setLayoutMode] = useState<OmrPdfLayoutMode>(() =>
    questionCount <= 50 ? '2-up-landscape' : '1-up-portrait'
  );
  const [previewIdx, setPreviewIdx] = useState(0);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Synced strictly from Setup — never mutated in Print View
  const enabledSetCodes = useMemo<OmrSetCode[]>(() => {
    if (Array.isArray(enabledSetCodesProp)) {
      return OMR_SET_CODES.filter((c) => enabledSetCodesProp.includes(c));
    }
    return useSetCodes ? [...OMR_SET_CODES] : [];
  }, [enabledSetCodesProp, useSetCodes]);

  useEffect(() => {
    if (!onClose) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const studentsToPrint: OmrRosterStudent[] = useMemo(
    () => (printMode === 'personalized' ? sortedClassStudents : []),
    [printMode, sortedClassStudents]
  );

  const isTwoUp = layoutMode === '2-up-landscape';

  const safePreviewIdx =
    studentsToPrint.length > 0 ? Math.min(previewIdx, studentsToPrint.length - 1) : 0;
  const previewStudent = printMode === 'personalized' ? studentsToPrint[safePreviewIdx] : undefined;
  const secondPreviewStudent =
    isTwoUp && printMode === 'personalized'
      ? studentsToPrint[safePreviewIdx + 1]
      : undefined;

  const layout = useMemo(
    () => getCanonicalOmrLayout(questionCount, rollDigits),
    [questionCount, rollDigits]
  );

  const formattedPreviewRoll = previewStudent
    ? formatRollDigits(previewStudent.rollNumber, rollDigits)
    : '';

  const classLabel = activeClass ? formatClassSectionLabel(activeClass) : '';
  const hasRosterStudents = sortedClassStudents.length > 0;
  const totalSheetsCount =
    printMode === 'personalized' && hasRosterStudents
      ? studentsToPrint.length
      : isTwoUp
      ? 2
      : 1;
  const totalA4Pages = isTwoUp
    ? Math.max(1, Math.ceil(totalSheetsCount / 2))
    : Math.max(1, totalSheetsCount);

  const buildSheetOptions = () => ({
    questionCount,
    rollDigits,
    mode: printMode === 'personalized' && hasRosterStudents ? ('personalized' as const) : ('blank' as const),
    layoutMode,
    examTitle,
    examDate,
    questionSetCode: 'BLANK' as const,
    enabledSetCodes,
    classSectionLabel: classLabel || undefined,
    students: printMode === 'personalized' && hasRosterStudents ? studentsToPrint : undefined,
    lang,
  });

  const handleDownloadPdf = () => {
    setIsGeneratingPdf(true);
    window.setTimeout(() => {
      try {
        downloadOmrSheetsPdf(buildSheetOptions());
      } finally {
        setIsGeneratingPdf(false);
      }
    }, 30);
  };

  const handleDownloadHtml = () => {
    downloadPrintableOmrSheet(buildSheetOptions());
  };

  const handlePrintNow = () => {
    printOmrSheetsDirect(buildSheetOptions());
  };

  const setSummaryLabel =
    enabledSetCodes.length === 0
      ? isOr
        ? 'Blank Set'
        : 'Blank Set'
      : `Set ${enabledSetCodes.join(', ')}`;

  const printViewContent = (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-white">
      {/* Compact Header */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-slate-950 truncate">
            <Printer className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>{isOr ? 'OMR ସିଟ୍ ପ୍ରିଣ୍ଟ' : 'Print Sheet'}</span>
          </h3>
          <p className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 truncate">
            {(examTitle || 'OMR Exam').slice(0, 32)} · {questionCount} MCQs · {setSummaryLabel} · {rollDigits}D
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 cursor-pointer"
            aria-label="Close Print Sheet Modal"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Minimal Print Toolbar with Synced Class & Section Dropdown */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2 sm:px-5">
        {/* Synced Master Class & Section Dropdown */}
        {rosters.length > 0 && (
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-extrabold text-slate-800">
            <span className="text-slate-500">{isOr ? 'ଶ୍ରେଣୀ:' : 'Class:'}</span>
            <select
              value={activeClass?.id || ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setLocalClassId(nextId);
                setPreviewIdx(0);
                onSelectClassId?.(nextId);
              }}
              className="bg-transparent text-xs font-extrabold text-slate-900 focus:outline-none cursor-pointer"
            >
              {rosters.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {formatClassSectionLabel(cls)} ({cls.students.length})
                </option>
              ))}
            </select>
          </label>
        )}
        {/* A4 Single-Page vs Two-Page */}
        <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setLayoutMode('1-up-portrait')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              layoutMode === '1-up-portrait'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>{isOr ? 'A4 1-ପୃଷ୍ଠା' : 'Single-Page'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('2-up-landscape')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              layoutMode === '2-up-landscape'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 shrink-0" />
            <span>{isOr ? 'A4 2-ସିଟ୍' : 'Two-Page (2/A4)'}</span>
          </button>
        </div>

        {/* Student Name/Roll Details: Blank vs Fields */}
        <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => {
              setPrintMode('blank');
              setPreviewIdx(0);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              printMode === 'blank'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>{isOr ? 'ଖାଲି' : 'Blank'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintMode('personalized');
              setPreviewIdx(0);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              printMode === 'personalized'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isOr
                ? 'ନାମ / ରୋଲ୍'
                : hasRosterStudents
                ? `Name / Roll (${sortedClassStudents.length})`
                : 'Name / Roll Fields'}
            </span>
          </button>
        </div>

        {/* Student stepper only when pre-filled roster sheets are active */}
        {printMode === 'personalized' && studentsToPrint.length > 0 && (
          <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => {
                const step = isTwoUp ? 2 : 1;
                setPreviewIdx((i) =>
                  i - step >= 0 ? i - step : Math.max(0, studentsToPrint.length - step)
                );
              }}
              className="rounded-lg p-1 text-slate-700 hover:bg-white cursor-pointer"
              aria-label="Previous student preview"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="max-w-[160px] truncate px-1 text-[11px] font-bold text-slate-800">
              <span className="font-mono tabular-nums text-emerald-700">{formattedPreviewRoll}</span>{' '}
              {previewStudent?.name}
            </span>
            <button
              type="button"
              onClick={() => {
                const step = isTwoUp ? 2 : 1;
                setPreviewIdx((i) => (i + step < studentsToPrint.length ? i + step : 0));
              }}
              className="rounded-lg p-1 text-slate-700 hover:bg-white cursor-pointer"
              aria-label="Next student preview"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Full-Fit Non-Scrolling SVG Sheet Preview */}
      <div className="flex flex-1 min-h-0 flex-col items-center justify-center overflow-hidden bg-slate-200/75 p-2.5 sm:p-4">
        {!isTwoUp ? (
          <svg
            viewBox={`0 0 ${OMR_SHEET_SPEC.sheetWidthMm} ${OMR_SHEET_SPEC.sheetHeightMm}`}
            className="max-h-full max-w-full h-full w-auto rounded bg-white shadow-lg"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Live Single-Page A4 OMR Sheet Preview"
          >
            <SingleOmrSvgContent
              layout={layout}
              examTitle={examTitle}
              examDate={examDate}
              questionCount={questionCount}
              rollDigits={rollDigits}
              printMode={printMode === 'personalized' && hasRosterStudents ? 'personalized' : 'blank'}
              classLabel={classLabel}
              enabledSetCodes={enabledSetCodes}
              student={printMode === 'personalized' && hasRosterStudents ? previewStudent : undefined}
            />
          </svg>
        ) : (
          <svg
            viewBox="0 0 297 210"
            className="max-h-full max-w-full w-auto h-auto rounded bg-white shadow-lg"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Live Two-Page A4 Landscape OMR Sheet Preview"
          >
            <rect x={0} y={0} width={297} height={210} fill="#ffffff" />
            <g transform="translate(6.6, 7.125) scale(0.725)">
              <SingleOmrSvgContent
                layout={layout}
                examTitle={examTitle}
                examDate={examDate}
                questionCount={questionCount}
                rollDigits={rollDigits}
                printMode={printMode === 'personalized' && hasRosterStudents ? 'personalized' : 'blank'}
                classLabel={classLabel}
                enabledSetCodes={enabledSetCodes}
                student={printMode === 'personalized' && hasRosterStudents ? previewStudent : undefined}
              />
            </g>
            <line
              x1={148.5}
              y1={4}
              x2={148.5}
              y2={206}
              stroke="#64748b"
              strokeWidth={0.45}
              strokeDasharray="2.5 2.2"
            />
            <text
              x={148.5}
              y={3.2}
              textAnchor="middle"
              fontSize={2.4}
              fontWeight={800}
              fill="#64748b"
            >
              CUT
            </text>
            {(printMode === 'blank' || !hasRosterStudents || secondPreviewStudent) && (
              <g transform="translate(152.65, 7.125) scale(0.725)">
                <SingleOmrSvgContent
                  layout={layout}
                  examTitle={examTitle}
                  examDate={examDate}
                  questionCount={questionCount}
                  rollDigits={rollDigits}
                  printMode={printMode === 'personalized' && hasRosterStudents ? 'personalized' : 'blank'}
                  classLabel={classLabel}
                  enabledSetCodes={enabledSetCodes}
                  student={
                    printMode === 'personalized' && hasRosterStudents
                      ? secondPreviewStudent
                      : undefined
                  }
                />
              </g>
            )}
          </svg>
        )}

        {isTwoUp && (
          <p className="mt-1.5 flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-slate-600">
            <Scissors className="h-3 w-3 text-slate-500 shrink-0" />
            <span>
              {isOr ? 'ଡ୍ୟାସ୍ ଲାଇନରୁ କାଟି ବ୍ୟବହାର କରନ୍ତୁ' : 'Cut along center dashed line'}
            </span>
          </p>
        )}
      </div>

      {/* Fixed Direct Download / Print Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-slate-200 bg-white px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span className="font-mono tabular-nums font-extrabold text-slate-900">
            {totalSheetsCount} {totalSheetsCount === 1 ? 'Sheet' : 'Sheets'}
          </span>
          <span>·</span>
          <span className="font-mono tabular-nums font-bold text-emerald-700">
            {totalA4Pages} A4 {totalA4Pages === 1 ? 'Page' : 'Pages'}
          </span>
          {printMode === 'personalized' && !hasRosterStudents && (
            <>
              <span>·</span>
              <span className="text-slate-500">
                {isOr ? 'ଖାଲି ନାମ/ରୋଲ୍ ଧାଡ଼ି' : 'Write-in Name/Roll lines'}
              </span>
            </>
          )}
        </div>
        <div className="flex w-full sm:w-auto items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <FileCode2 className="h-4 w-4 text-slate-600 shrink-0" />
            <span>HTML</span>
          </button>
          <button
            type="button"
            onClick={handlePrintNow}
            className="inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-extrabold text-white cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>{isOr ? 'ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Now'}</span>
          </button>
          <button
            type="button"
            disabled={isGeneratingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs sm:text-sm font-extrabold text-white shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>
              {isGeneratingPdf
                ? isOr
                  ? 'PDF...'
                  : 'Building...'
                : isOr
                ? `PDF (${totalA4Pages})`
                : 'Download PDF'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  if (onClose) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={isOr ? 'OMR ସିଟ୍ ପ୍ରିଣ୍ଟ' : 'Print Sheet'}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex h-[calc(100dvh-16px)] sm:h-[min(92dvh,820px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-slate-900 shadow-2xl">
          {printViewContent}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-slate-900 shadow-sm h-[min(82dvh,760px)]">
      {printViewContent}
    </div>
  );
};
