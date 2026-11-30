import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileCode2,
  FileText,
  Printer,
  Scissors,
  Square,
  UserCheck,
  Users,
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
  OMR_PERIMETER_DOTS,
  OMR_ROLL_DIGITS,
  OMR_SHEET_SPEC,
  type CanonicalOmrLayout,
} from '../../utils/omrLayout';
import { formatClassSectionLabel, formatRollDigits } from '../../utils/omrRosterStore';
import { clampExamQuestionCount, OMR_QUESTION_PRESETS, OMR_SET_CODES } from '../../utils/omrExamStore';
import { downloadOmrSheetsPdf, downloadPrintableOmrSheet } from '../../utils/learnerExports';

interface OmrSheetGeneratorPanelProps {
  lang: Language;
  examTitle: string;
  onChangeExamTitle: (val: string) => void;
  examDate?: string;
  questionCount: number;
  onChangeQuestionCount: (count: number) => void;
  rollDigits: RollDigitCount;
  onChangeRollDigits: (digits: RollDigitCount) => void;
  rosters: OmrClassSection[];
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  onOpenRosterManager: () => void;
}

const ROLL_DIGIT_OPTIONS: Array<{ digits: RollDigitCount; range: string }> = [
  { digits: 2, range: '00–99' },
  { digits: 3, range: '000–999' },
  { digits: 4, range: '0000–9999' },
  { digits: 5, range: '00000–99999' },
];

interface SingleOmrSvgContentProps {
  layout: CanonicalOmrLayout;
  examTitle: string;
  examDate: string;
  questionCount: number;
  rollDigits: RollDigitCount;
  printMode: OmrPrintMode;
  classLabel: string;
  questionSetCode: OmrSetCode | 'BLANK';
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
  questionSetCode,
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

      {/* 8-Point Perimeter Registration Marks */}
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
      {OMR_PERIMETER_DOTS.filter((d) => d.kind === 'midpoint').map((dot) => (
        <circle
          key={dot.slot}
          cx={dot.xMm}
          cy={dot.yMm}
          r={OMR_SHEET_SPEC.perimeterDotRadiusMm}
          fill="#000000"
        />
      ))}

      {/* Left Header & Student Info Card */}
      <text x={16} y={21.8} fontSize={4.6} fontWeight={800} fill="#0f172a">
        {(examTitle || 'Sahayata Hub OMR Exam').slice(0, 34)}
      </text>
      <text x={16} y={26.6} fontSize={2.6} fontWeight={700} fill="#475569">
        {`SAHAYATA HUB · ${questionCount}Q · ${rollDigits}-DIGIT ROLL${examDate ? ` · ${examDate}` : ''}`}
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
        <text x={36} y={46.6} fontSize={3.2} fontWeight={700} fill="#0f172a">
          {classLabel.slice(0, 28)}
        </text>
      ) : (
        <line x1={36} y1={47.4} x2={107} y2={47.4} stroke="#94a3b8" strokeWidth={0.3} />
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

      {/* Question Set Code Bubble Row (A, B, C, D) */}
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
        {questionSetCode !== 'BLANK' ? `SET ${questionSetCode} LOCKED` : 'DARKEN SET CODE'}
      </text>
      {sc.bubbles.map((sb) => {
        const isFilled = questionSetCode === sb.code;
        return (
          <g key={`sc-${sb.code}`}>
            <circle
              cx={sb.xMm}
              cy={sb.yMm}
              r={sb.radiusMm}
              fill={isFilled ? '#000000' : '#ffffff'}
              stroke="#0f172a"
              strokeWidth={0.4}
            />
            <text
              x={sb.xMm}
              y={sb.yMm + sb.radiusMm * 0.34}
              textAnchor="middle"
              fontSize={2.8}
              fontWeight={800}
              fill={isFilled ? '#ffffff' : '#334155'}
            >
              {sb.code}
            </text>
          </g>
        );
      })}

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
  onChangeExamTitle,
  examDate = '',
  questionCount,
  onChangeQuestionCount,
  rollDigits,
  onChangeRollDigits,
  rosters,
  selectedClassId,
  onSelectClassId,
  onOpenRosterManager,
}) => {
  const isOr = lang === 'or';
  const [printMode, setPrintMode] = useState<OmrPrintMode>('personalized');
  const [layoutMode, setLayoutMode] = useState<OmrPdfLayoutMode>(() =>
    questionCount <= 50 ? '2-up-landscape' : '1-up-portrait'
  );
  const [questionSetCode, setQuestionSetCode] = useState<OmrSetCode | 'BLANK'>('BLANK');
  const [selectAllStudents, setSelectAllStudents] = useState(true);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === selectedClassId) || rosters[0] || null,
    [rosters, selectedClassId]
  );

  const sortedClassStudents = useMemo(() => {
    if (!activeClass) return [];
    return [...activeClass.students].sort((a, b) =>
      a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
    );
  }, [activeClass]);

  const studentsToPrint: OmrRosterStudent[] = useMemo(() => {
    if (printMode !== 'personalized') return [];
    if (selectAllStudents) return sortedClassStudents;
    const picked = new Set(selectedStudentIds);
    return sortedClassStudents.filter((s) => picked.has(s.id));
  }, [printMode, selectAllStudents, selectedStudentIds, sortedClassStudents]);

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

  const totalSheetsCount =
    printMode === 'personalized' ? studentsToPrint.length : isTwoUp ? 2 : 1;
  const totalA4Pages = isTwoUp
    ? Math.max(1, Math.ceil(totalSheetsCount / 2))
    : Math.max(1, totalSheetsCount);

  const handleToggleStudent = (id: string) => {
    setSelectAllStudents(false);
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleClassChange = (id: string) => {
    onSelectClassId(id);
    const chosen = rosters.find((r) => r.id === id);
    if (chosen) {
      onChangeRollDigits(chosen.rollDigits);
    }
    setSelectAllStudents(true);
    setSelectedStudentIds([]);
    setPreviewIdx(0);
  };

  const handleDownloadPdf = () => {
    if (printMode === 'personalized' && studentsToPrint.length === 0) return;
    setIsGeneratingPdf(true);
    window.setTimeout(() => {
      try {
        downloadOmrSheetsPdf({
          questionCount,
          rollDigits,
          mode: printMode,
          layoutMode,
          examTitle,
          examDate,
          questionSetCode,
          classSectionLabel: classLabel || undefined,
          students: printMode === 'personalized' ? studentsToPrint : undefined,
          lang,
        });
      } finally {
        setIsGeneratingPdf(false);
      }
    }, 30);
  };

  const handleDownloadHtml = () => {
    if (printMode === 'personalized' && studentsToPrint.length === 0) return;
    downloadPrintableOmrSheet({
      questionCount,
      rollDigits,
      mode: printMode,
      layoutMode,
      examTitle,
      examDate,
      questionSetCode,
      classSectionLabel: classLabel || undefined,
      students: printMode === 'personalized' ? studentsToPrint : undefined,
      lang,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Configuration Column */}
      <section className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 space-y-5">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {isOr ? 'A4 OMR ପତ୍ର ପ୍ରିଣ୍ଟ ଓ PDF ଜେନେରେଟର' : 'A4 OMR Sheet & PDF Generator'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {isOr
                ? '୮-ଡଟ୍ ପେରିମିଟର ଆଲାଇନମେଣ୍ଟ, Question Set (A–D) ଓ 20–100 ପ୍ରଶ୍ନ ସହିତ ସଠିକ୍ A4 PDF।'
                : '8-point perimeter dots, Question Set Code (A–D), and 20–100 MCQs calibrated 1:1 with the camera scanner.'}
            </p>
          </div>

          {/* Exam Title */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'ପରୀକ୍ଷାର ଶୀର୍ଷକ' : 'Exam / Test Title'}
              </label>
              {examDate && (
                <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                  {examDate}
                </span>
              )}
            </div>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => onChangeExamTitle(e.target.value)}
              placeholder="Unit Test 1 — Science"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {/* Flexible Question Count (20 to 100) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'MCQ ପ୍ରଶ୍ନ ସଂଖ୍ୟା (20–100)' : 'MCQ Questions (20–100)'}
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                  {layout.numCols} {isOr ? 'ସ୍ତମ୍ଭ' : 'Cols'}
                </span>
                <input
                  type="number"
                  min={20}
                  max={100}
                  value={questionCount}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) onChangeQuestionCount(clampExamQuestionCount(v));
                  }}
                  aria-label="Custom MCQ count"
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono-tabular text-xs font-extrabold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {OMR_QUESTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeQuestionCount(preset)}
                  className={`min-h-[38px] rounded-lg font-mono-tabular text-xs font-extrabold transition cursor-pointer ${
                    questionCount === preset
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset}Q
                </button>
              ))}
            </div>
            <input
              type="range"
              min={20}
              max={100}
              step={1}
              value={questionCount}
              onChange={(e) => onChangeQuestionCount(clampExamQuestionCount(Number(e.target.value)))}
              className="mt-2.5 w-full accent-emerald-700"
            />
          </div>

          {/* Dual A4 PDF Layout Selector (1-Up Portrait vs 2-Up Landscape) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'A4 PDF ପେପର ଲେଆଉଟ୍' : 'A4 PDF Page Layout'}
              </label>
              <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                {totalA4Pages} A4 {totalA4Pages === 1 ? 'page' : 'pages'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLayoutMode('1-up-portrait')}
                className={`flex min-h-[72px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                  layoutMode === '1-up-portrait'
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>{isOr ? '1 ସିଟ୍ / A4 (Portrait)' : '1 Sheet / A4 Page'}</span>
                </div>
                <span
                  className={`mt-1 text-[11px] leading-snug ${
                    layoutMode === '1-up-portrait' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {isOr ? 'ଫୁଲ୍ A4 ପୋର୍ଟ୍ରେଟ୍ (60–100Q ପାଇଁ ଉତ୍ତମ)' : 'Full A4 Portrait · ideal for 60–100Q'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLayoutMode('2-up-landscape')}
                className={`flex min-h-[72px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                  layoutMode === '2-up-landscape'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Columns2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{isOr ? '2 ସିଟ୍ / A4 (Landscape)' : '2 Sheets / A4 Page'}</span>
                </div>
                <span className="mt-1 text-[11px] leading-snug text-slate-600">
                  {isOr
                    ? '୫୦% କାଗଜ ବଞ୍ଚାନ୍ତୁ · ମଝିରେ କଟ୍ ଲାଇନ୍ (20–50Q)'
                    : 'A4 Landscape + dashed cut line · saves 50% paper'}
                </span>
              </button>
            </div>
          </div>

          {/* Question Set Code Bubble Option */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'Question Set Code ବବଲ୍' : 'Question Set Code (A–D)'}
              </label>
              <span className="text-[11px] font-semibold text-slate-500">
                {questionSetCode === 'BLANK'
                  ? isOr
                    ? 'ଛାତ୍ର ଗାଢ଼ କରିବେ'
                    : 'Student darkens bubble'
                  : isOr
                  ? `Set ${questionSetCode} ପୂର୍ବ-ଗାଢ଼`
                  : `Set ${questionSetCode} pre-darkened`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => setQuestionSetCode('BLANK')}
                className={`min-h-[38px] rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  questionSetCode === 'BLANK'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isOr ? 'ଖାଲି' : 'Blank'}
              </button>
              {OMR_SET_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setQuestionSetCode(code)}
                  className={`min-h-[38px] rounded-lg font-mono-tabular text-xs font-extrabold transition cursor-pointer ${
                    questionSetCode === code
                      ? 'bg-emerald-700 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Set {code}
                </button>
              ))}
            </div>
          </div>

          {/* Configurable Roll Number Grid (2-5 Digits) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'ରୋଲ୍ ନମ୍ବର ଗ୍ରିଡ୍ ଅଙ୍କ' : 'Roll Number Bubbling Grid'}
              </label>
              <span className="font-mono-tabular text-xs font-bold text-slate-500">
                {rollDigits} × 0–9
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {ROLL_DIGIT_OPTIONS.map((opt) => {
                const active = rollDigits === opt.digits;
                return (
                  <button
                    key={opt.digits}
                    type="button"
                    onClick={() => onChangeRollDigits(opt.digits)}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition cursor-pointer ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono-tabular text-sm font-extrabold">
                      {opt.digits} {isOr ? 'ଅଙ୍କ' : 'Digits'}
                    </span>
                    <span
                      className={`font-mono-tabular text-[10px] font-medium ${
                        active ? 'text-emerald-100' : 'text-slate-400'
                      }`}
                    >
                      {opt.range}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dual Printing Mode Toggle */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              {isOr ? 'ପ୍ରିଣ୍ଟିଂ ମୋଡ୍' : 'Student Details Mode'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPrintMode('personalized')}
                className={`flex min-h-[64px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                  printMode === 'personalized'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <UserCheck className="h-4 w-4 text-emerald-700" />
                  {isOr ? 'ପୂର୍ବ-ପୂରିତ (Pre-filled)' : 'Pre-filled Student Mode'}
                </div>
                <span className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  {isOr
                    ? 'ନାମ, ରୋଲ୍ ଓ ରୋଲ୍ ଗୋଲ ଗାଢ଼ ହୋଇ ପ୍ରିଣ୍ଟ ହେବ'
                    : 'Pre-fills Name, Roll & darkened Roll bubbles'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPrintMode('blank')}
                className={`flex min-h-[64px] flex-col items-start justify-center rounded-xl border p-3 text-left transition cursor-pointer ${
                  printMode === 'blank'
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <FileText className="h-4 w-4" />
                  {isOr ? 'ଖାଲି OMR (Blank)' : 'Blank Mode'}
                </div>
                <span
                  className={`mt-0.5 text-[11px] leading-snug ${
                    printMode === 'blank' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {isOr
                    ? 'ଛାତ୍ର ନିଜେ ନାମ ଓ ରୋଲ୍ ଗୋଲ ପୂରଣ କରିବେ'
                    : 'Students write Name & bubble Roll manually'}
                </span>
              </button>
            </div>
          </div>

          {/* Personalized Mode: Class & Student Selector */}
          {printMode === 'personalized' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {isOr ? 'ଶ୍ରେଣୀ ଓ ବିଭାଗ ବାଛନ୍ତୁ' : 'Class & Section Roster'}
                </label>
                <button
                  type="button"
                  onClick={onOpenRosterManager}
                  className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  {isOr ? 'ତାଲିକା ପରିଚାଳନା →' : 'Manage Classes →'}
                </button>
              </div>

              {rosters.length > 0 ? (
                <>
                  <select
                    value={activeClass?.id || ''}
                    onChange={(e) => handleClassChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {rosters.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {formatClassSectionLabel(cls)} ({cls.students.length} students ·{' '}
                        {cls.rollDigits}-Digit)
                      </option>
                    ))}
                  </select>

                  {sortedClassStudents.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectAllStudents(true);
                            setSelectedStudentIds([]);
                          }}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer"
                        >
                          {selectAllStudents ? (
                            <CheckSquare className="h-4 w-4 text-emerald-700" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-400" />
                          )}
                          {isOr
                            ? `ସମସ୍ତ ଛାତ୍ର (${sortedClassStudents.length})`
                            : `All Students (${sortedClassStudents.length} sheets)`}
                        </button>
                        <span className="font-mono-tabular font-bold text-emerald-700">
                          {studentsToPrint.length} → {totalA4Pages} A4 {totalA4Pages === 1 ? 'pg' : 'pgs'}
                        </span>
                      </div>

                      <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5">
                        {sortedClassStudents.map((stu) => {
                          const checked =
                            selectAllStudents || selectedStudentIds.includes(stu.id);
                          return (
                            <label
                              key={stu.id}
                              className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs hover:bg-slate-50"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    if (selectAllStudents) {
                                      setSelectAllStudents(false);
                                      setSelectedStudentIds(
                                        sortedClassStudents
                                          .filter((s) => s.id !== stu.id)
                                          .map((s) => s.id)
                                      );
                                    } else {
                                      handleToggleStudent(stu.id);
                                    }
                                  }}
                                  className="h-4 w-4 rounded accent-emerald-700"
                                />
                                <span className="font-mono-tabular font-bold text-slate-900">
                                  {formatRollDigits(stu.rollNumber, rollDigits)}
                                </span>
                                <span className="truncate font-medium text-slate-700">
                                  {stu.name}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                      {isOr
                        ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି। ପ୍ରଥମେ ତାଲିକା ଯୋଗ କରନ୍ତୁ।'
                        : 'This class has no students yet. Add students in Manage Classes to print pre-filled sheets.'}
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenRosterManager}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 bg-white px-3 py-3 text-xs font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <Users className="h-4 w-4" />
                  Create a Class Roster First
                </button>
              )}
            </div>
          )}

          {/* Download / Print Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={
                isGeneratingPdf ||
                (printMode === 'personalized' && studentsToPrint.length === 0)
              }
              onClick={handleDownloadPdf}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" />
              {isGeneratingPdf
                ? isOr
                  ? 'A4 PDF ପ୍ରସ୍ତୁତ ହେଉଛି...'
                  : 'Generating A4 PDF...'
                : printMode === 'personalized'
                ? isOr
                  ? `${studentsToPrint.length} ସିଟ୍ (${totalA4Pages} A4 ପୃଷ୍ଠା) PDF ଡାଉନଲୋଡ୍`
                  : `Download ${studentsToPrint.length} Pre-filled Sheets (${totalA4Pages} A4 ${
                      totalA4Pages === 1 ? 'Page' : 'Pages'
                    } PDF)`
                : isTwoUp
                ? isOr
                  ? '2-Up ଖାଲି A4 Landscape PDF ଡାଉନଲୋଡ୍'
                  : 'Download 2-Up Blank OMR (A4 Landscape PDF)'
                : isOr
                ? '1-Up ଖାଲି A4 Portrait PDF ଡାଉନଲୋଡ୍'
                : 'Download 1-Up Blank OMR (A4 Portrait PDF)'}
            </button>

            <button
              type="button"
              disabled={printMode === 'personalized' && studentsToPrint.length === 0}
              onClick={handleDownloadHtml}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <FileCode2 className="h-4 w-4 text-slate-600" />
              {isOr
                ? `ପ୍ରିଣ୍ଟ-ଯୋଗ୍ୟ HTML ବୁକଲେଟ୍ (${isTwoUp ? '2-Up' : '1-Up'})`
                : `Download Printable HTML (${isTwoUp ? '2-Up A4 Landscape' : '1-Up A4 Portrait'})`}
            </button>
          </div>
        </div>
      </section>

      {/* Right Live Millimeter-Locked SVG Preview Column */}
      <section className="lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Printer className="h-4 w-4 text-emerald-700" />
                {isTwoUp
                  ? isOr
                    ? 'ଲାଇଭ୍ 2-Up A4 Landscape ପ୍ରିଭ୍ୟୁ'
                    : 'Live 2-Up A4 Landscape Preview'
                  : isOr
                  ? 'ଲାଇଭ୍ 1-Up A4 Portrait ପ୍ରିଭ୍ୟୁ'
                  : 'Live 1-Up A4 Portrait Preview'}
              </h3>
              <p className="font-mono-tabular text-xs text-slate-500">
                {isTwoUp ? '297×210mm · 2 Sheets + Cut Line' : '210×297mm · Full Portrait'} ·{' '}
                {questionCount}Q · Set {questionSetCode === 'BLANK' ? 'A–D' : questionSetCode} ·{' '}
                {rollDigits}D Roll
              </p>
            </div>

            {printMode === 'personalized' && studentsToPrint.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => {
                    const step = isTwoUp ? 2 : 1;
                    setPreviewIdx((i) =>
                      i - step >= 0 ? i - step : Math.max(0, studentsToPrint.length - step)
                    );
                  }}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
                  aria-label="Previous student preview"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="max-w-[190px] truncate px-1.5 text-xs font-bold text-slate-800">
                  <span className="font-mono-tabular text-emerald-700">
                    {formattedPreviewRoll}
                  </span>{' '}
                  · {previewStudent?.name}
                  {isTwoUp && secondPreviewStudent ? ` + ${secondPreviewStudent.name.split(' ')[0]}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const step = isTwoUp ? 2 : 1;
                    setPreviewIdx((i) => (i + step < studentsToPrint.length ? i + step : 0));
                  }}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
                  aria-label="Next student preview"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Exact Coordinate SVG Preview (1-Up Portrait OR 2-Up Landscape with Cut Line) */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
            {!isTwoUp ? (
              <svg
                viewBox={`0 0 ${OMR_SHEET_SPEC.sheetWidthMm} ${OMR_SHEET_SPEC.sheetHeightMm}`}
                className="w-full max-w-[460px] rounded-md bg-white shadow-md"
                role="img"
                aria-label="Live 1-Up A4 Portrait OMR Sheet Preview"
              >
                <SingleOmrSvgContent
                  layout={layout}
                  examTitle={examTitle}
                  examDate={examDate}
                  questionCount={questionCount}
                  rollDigits={rollDigits}
                  printMode={printMode}
                  classLabel={classLabel}
                  questionSetCode={questionSetCode}
                  student={previewStudent}
                />
              </svg>
            ) : (
              <div className="w-full space-y-2">
                <svg
                  viewBox="0 0 297 210"
                  className="w-full rounded-md bg-white shadow-md"
                  role="img"
                  aria-label="Live 2-Up A4 Landscape OMR Sheet Preview"
                >
                  <rect x={0} y={0} width={297} height={210} fill="#ffffff" />

                  {/* Left Sheet (uniform scale 0.725) */}
                  <g transform="translate(6.6, 7.125) scale(0.725)">
                    <SingleOmrSvgContent
                      layout={layout}
                      examTitle={examTitle}
                      examDate={examDate}
                      questionCount={questionCount}
                      rollDigits={rollDigits}
                      printMode={printMode}
                      classLabel={classLabel}
                      questionSetCode={questionSetCode}
                      student={previewStudent}
                    />
                  </g>

                  {/* Center Dashed Cut Line */}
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

                  {/* Right Sheet (second student in personalized mode, or second blank sheet in blank mode) */}
                  {(printMode === 'blank' || secondPreviewStudent) && (
                    <g transform="translate(152.65, 7.125) scale(0.725)">
                      <SingleOmrSvgContent
                        layout={layout}
                        examTitle={examTitle}
                        examDate={examDate}
                        questionCount={questionCount}
                        rollDigits={rollDigits}
                        printMode={printMode}
                        classLabel={classLabel}
                        questionSetCode={questionSetCode}
                        student={printMode === 'personalized' ? secondPreviewStudent : undefined}
                      />
                    </g>
                  )}
                </svg>

                <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600">
                  <Scissors className="h-3.5 w-3.5 text-slate-500" />
                  <span>
                    {isOr
                      ? 'ମଝିରେ ଥିବା ଡ୍ୟାସ୍ ଲାଇନରୁ କାଟିଲେ ପ୍ରତ୍ୟେକ ଅର୍ଦ୍ଧେକ ସିଟ୍ 8-ଡଟ୍ କ୍ୟାମେରାରେ ୧୦୦% ସ୍କାନ୍ ହେବ।'
                      : 'Cut along the center dashed line — each half-sheet preserves the exact 8-point fiducial ratio for instant scanning.'}
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
