import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Printer,
  ScanLine,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
  OmrSetCode,
} from '../../types';
import {
  clampExamQuestionCount,
  countConfiguredSets,
  getTodayIsoDate,
  OMR_SET_CODES,
  parseAnswerKeyToMap,
  sanitizeEnabledSetCodes,
} from '../../utils/omrExamStore';
import { formatClassSectionLabel } from '../../utils/omrRosterStore';

interface OmrExamsManagerProps {
  lang: Language;
  exams: OmrExam[];
  activeExamId: string;
  rosters: OmrClassSection[];
  batchRecords: OmrBatchRecord[];
  onSelectExam: (examId: string) => void;
  onCreateExam: (input: {
    name: string;
    subject: string;
    examDate: string;
    classSectionId: string;
    questionCount: number;
    useSetCodes: boolean;
    enabledSetCodes: OmrSetCode[];
  }) => void;
  onUpdateExam: (
    examId: string,
    updates: {
      name: string;
      subject: string;
      examDate: string;
      classSectionId: string;
      questionCount: number;
      useSetCodes: boolean;
      enabledSetCodes: OmrSetCode[];
    }
  ) => void;
  onDeleteExam: (examId: string) => void;
  onOpenScanner?: (examId: string) => void;
  onViewResults?: (examId: string) => void;
  onOpenPrintSheets?: (examId: string) => void;
  onExportCsv?: (examId: string) => void;
  onExportExcel?: (examId: string) => void;
  onExportPdf?: (examId: string) => void;
  onOpenManageClasses: () => void;
  /** Optional ID currently selected for review in Exam History (decoupled from active live scan) */
  selectedReviewId?: string | null;
}

export const OmrExamsManager: React.FC<OmrExamsManagerProps> = ({
  lang,
  exams,
  activeExamId,
  rosters,
  batchRecords,
  onSelectExam,
  onCreateExam,
  onUpdateExam,
  onDeleteExam,
  onOpenScanner,
  onViewResults,
  onOpenPrintSheets,
  onExportCsv,
  onExportExcel,
  onExportPdf,
  onOpenManageClasses,
  selectedReviewId,
}) => {
  const isOr = lang === 'or';

  const [showForm, setShowForm] = useState<boolean>(exams.length === 0);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [examDate, setExamDate] = useState(getTodayIsoDate());
  const [classSectionId, setClassSectionId] = useState(rosters[0]?.id || '');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [customInput, setCustomInput] = useState<string>('20');
  const [enabledSetCodes, setEnabledSetCodes] = useState<OmrSetCode[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const selectedClassIdValid = useMemo(() => {
    if (rosters.some((r) => r.id === classSectionId)) return classSectionId;
    return rosters[0]?.id || '';
  }, [classSectionId, rosters]);

  const scanCountByExam = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of batchRecords) {
      if (rec.examId) {
        map.set(rec.examId, (map.get(rec.examId) ?? 0) + 1);
      }
    }
    return map;
  }, [batchRecords]);

  const sortedExams = useMemo(
    () =>
      [...exams].sort((a, b) => {
        const da = b.examDate.localeCompare(a.examDate);
        if (da !== 0) return da;
        return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
      }),
    [exams]
  );

  const resetForm = () => {
    setEditingExamId(null);
    setName('');
    setSubject('');
    setExamDate(getTodayIsoDate());
    setClassSectionId(rosters[0]?.id || '');
    setQuestionCount(20);
    setCustomInput('20');
    setEnabledSetCodes([]);
    setFormError(null);
  };

  const handleOpenCreateNew = () => {
    resetForm();
    setShowForm(true);
    window.setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const handleStartEdit = (exam: OmrExam) => {
    setEditingExamId(exam.id);
    setName(exam.name);
    setSubject(exam.subject || '');
    setExamDate(exam.examDate);
    setClassSectionId(exam.classSectionId || rosters[0]?.id || '');
    setQuestionCount(clampExamQuestionCount(exam.questionCount));
    setCustomInput(String(clampExamQuestionCount(exam.questionCount)));
    setEnabledSetCodes(sanitizeEnabledSetCodes(exam.enabledSetCodes, exam.useSetCodes === true));
    setFormError(null);
    setShowForm(true);
    window.setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const toggleFormSetCode = (code: OmrSetCode) => {
    setEnabledSetCodes((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : OMR_SET_CODES.filter((c) => c === code || prev.includes(c))
    );
  };

  const handleQuestionCountSelect = (val: number) => {
    const clamped = clampExamQuestionCount(val);
    setQuestionCount(clamped);
    setCustomInput(String(clamped));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError(isOr ? 'ପରୀକ୍ଷାର ନାମ ଲେଖନ୍ତୁ।' : 'Enter an exam name.');
      return;
    }
    const parsedQ = clampExamQuestionCount(Number(customInput) || questionCount);
    setFormError(null);

    const payload = {
      name: trimmedName,
      subject: subject.trim(),
      examDate: examDate || getTodayIsoDate(),
      classSectionId: selectedClassIdValid,
      questionCount: parsedQ,
      useSetCodes: enabledSetCodes.length > 0,
      enabledSetCodes,
    };

    if (editingExamId) {
      onUpdateExam(editingExamId, payload);
    } else {
      onCreateExam(payload);
    }
    resetForm();
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Archive Header + Prominent + Create New Exam button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
            {isOr ? 'ପରୀକ୍ଷା ଇତିହାସ / ସେଭ୍ ପରୀକ୍ଷା' : 'Exam History / Saved Exams'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            {exams.length}{' '}
            {isOr
              ? 'ଟି ସଂରକ୍ଷିତ ରେକର୍ଡ'
              : exams.length === 1
              ? 'saved exam record'
              : 'saved exam records'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateNew}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 active:scale-[0.98] text-white px-4 py-2.5 text-sm font-bold shadow-sm transition cursor-pointer min-h-[44px]"
        >
          <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          <span>{isOr ? '+ ନୂଆ ପରୀକ୍ଷା' : '+ Create New Exam'}</span>
        </button>
      </div>

      {/* Create / Edit Exam Form Card (never overwrites existing exam unless explicitly editing) */}
      {(showForm || exams.length === 0) && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm sm:text-base font-extrabold text-indigo-950">
              {editingExamId
                ? isOr
                  ? 'ପରୀକ୍ଷା ସମ୍ପାଦନା'
                  : 'Edit Saved Exam'
                : isOr
                ? 'ନୂତନ ପରୀକ୍ଷା ରେକର୍ଡ ତିଆରି'
                : 'New Exam Record'}
            </h4>
            {exams.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-white hover:text-slate-950 cursor-pointer min-h-[36px]"
              >
                <X className="w-4 h-4" />
                <span>{isOr ? 'ବନ୍ଦ' : 'Close'}</span>
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-800">
                {isOr ? 'ପରୀକ୍ଷାର ନାମ' : 'Exam Name'}
              </label>
              <input
                ref={nameInputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isOr ? 'ଉଦା: Unit Test 1' : 'e.g., Unit Test 1 — Term 2'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[44px]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-800">
                {isOr ? 'ବିଷୟ' : 'Subject'}
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={isOr ? 'ଉଦା: ବିଜ୍ଞାନ' : 'e.g., Science'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[44px]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-800">
                {isOr ? 'ପରୀକ୍ଷା ତାରିଖ' : 'Exam Date'}
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono tabular-nums text-sm text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[44px]"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800">
                  {isOr ? 'ଶ୍ରେଣୀ ତାଲିକା' : 'Class Roster'}
                </label>
                <button
                  type="button"
                  onClick={onOpenManageClasses}
                  className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  {isOr ? 'ପରିଚାଳନା' : 'Manage'}
                </button>
              </div>
              {rosters.length > 0 ? (
                <select
                  value={selectedClassIdValid}
                  onChange={(e) => setClassSectionId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[44px]"
                >
                  {rosters.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {formatClassSectionLabel(cls)} ({cls.students.length})
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={onOpenManageClasses}
                  className="w-full rounded-xl border border-dashed border-slate-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                >
                  {isOr ? '+ ଶ୍ରେଣୀ ଯୋଡ଼ନ୍ତୁ' : '+ Add Class Roster'}
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-800">
                {isOr ? 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା (1–100)' : 'MCQ Count (1–100)'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="omr-history-mcq-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={customInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, '').slice(0, 3);
                    setCustomInput(raw);
                    if (raw === '' || raw === '0') return;
                    const n = Number(raw);
                    if (Number.isInteger(n) && n >= 1 && n <= 100) {
                      setQuestionCount(n);
                    }
                  }}
                  onBlur={() => {
                    const n = Number(customInput);
                    if (customInput.trim() === '' || !Number.isFinite(n) || n < 1) {
                      setCustomInput(String(questionCount));
                      return;
                    }
                    handleQuestionCountSelect(clampExamQuestionCount(n));
                  }}
                  placeholder="1–100"
                  aria-label="Question count"
                  className="w-full rounded-xl border-2 border-slate-300 bg-white pl-3 pr-9 py-2.5 font-mono tabular-nums text-sm font-extrabold text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[44px]"
                />
                {customInput !== '' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomInput('');
                      const el = document.getElementById('omr-history-mcq-input');
                      if (el instanceof HTMLInputElement) el.focus();
                    }}
                    aria-label="Clear MCQ count"
                    className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-800">
                {isOr ? 'Set Codes (ଖାଲି କିମ୍ବା A–D)' : 'Set Codes (Blank or A–D)'}
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                <label
                  className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border-2 px-1 text-xs font-extrabold transition cursor-pointer ${
                    enabledSetCodes.length === 0
                      ? 'border-slate-900 bg-white text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={enabledSetCodes.length === 0}
                    onChange={() => setEnabledSetCodes([])}
                    className="h-3.5 w-3.5 accent-slate-900 cursor-pointer shrink-0"
                  />
                  <span>{isOr ? 'ଖାଲି' : 'Blank'}</span>
                </label>
                {OMR_SET_CODES.map((code) => {
                  const selected = enabledSetCodes.includes(code);
                  return (
                    <label
                      key={code}
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 font-mono text-xs font-extrabold transition cursor-pointer ${
                        selected
                          ? 'border-indigo-700 bg-indigo-50 text-indigo-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleFormSetCode(code)}
                        className="h-3.5 w-3.5 accent-indigo-700 cursor-pointer shrink-0"
                      />
                      <span>{code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {exams.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition cursor-pointer"
            >
              {editingExamId ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isOr ? 'ପରିବର୍ତ୍ତନ ସେଭ୍' : 'Save Changes'}</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{isOr ? 'ସେଭ୍ ଓ ଚୟନ କରନ୍ତୁ' : 'Save New Exam'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Saved Exams Grid */}
      {sortedExams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Calendar className="mx-auto h-8 w-8 text-slate-300 mb-2" />
          <p className="text-sm font-bold text-slate-800">
            {isOr ? 'କୌଣସି ସେଭ୍ ପରୀକ୍ଷା ନାହିଁ' : 'No saved exams yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isOr ? 'ଉପର ଫର୍ମରୁ ନୂଆ ପରୀକ୍ଷା ତିଆରି କରନ୍ତୁ।' : 'Create an exam above to start archiving.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sortedExams.map((exam) => {
            const isActive = exam.id === activeExamId;
            const isSelectedReview = selectedReviewId ? exam.id === selectedReviewId : isActive;
            const configuredSets = countConfiguredSets(exam);
            const scannedCount = scanCountByExam.get(exam.id) ?? 0;
            const graceCount = exam.examGraceQuestions?.length ?? 0;
            const linkedRoster = rosters.find((r) => r.id === exam.classSectionId);
            const classDisplay = linkedRoster
              ? formatClassSectionLabel(linkedRoster)
              : exam.classSectionLabel || (isOr ? 'ଶ୍ରେଣୀ ନାହିଁ' : 'Unassigned');

            return (
              <article
                key={exam.id}
                onClick={() => onSelectExam(exam.id)}
                className={`rounded-2xl border-2 p-4 transition cursor-pointer flex flex-col justify-between gap-3 shadow-xs hover:shadow-sm ${
                  isSelectedReview
                    ? 'border-indigo-700 bg-indigo-50/45'
                    : 'border-slate-200 bg-white hover:border-indigo-300'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-950 break-words">
                          {exam.name}
                        </h4>
                        {exam.isLocked && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{isOr ? 'ସେଭ୍' : 'Saved'}</span>
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-800">
                            <span>{isOr ? 'ସକ୍ରିୟ' : 'Active'}</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
                        {exam.examDate}
                      </p>
                    </div>
                  </div>

                  {/* Clean Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-slate-700">
                    {exam.subject && (
                      <>
                        <span className="font-bold text-slate-900">{exam.subject}</span>
                        <span className="text-slate-300">·</span>
                      </>
                    )}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {classDisplay}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {exam.questionCount} MCQs
                    </span>
                  </div>

                  {/* Key, Grace Marks & Scanned Status */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                    <span className="font-bold text-indigo-900">
                      {scannedCount} {isOr ? 'ସ୍କାନ୍' : 'scanned'}
                    </span>
                    <span className="text-slate-300">·</span>
                    {(() => {
                      const savedSets = sanitizeEnabledSetCodes(
                        exam.enabledSetCodes,
                        exam.useSetCodes === true
                      );
                      if (savedSets.length === 0) {
                        return (
                          <span className="font-semibold text-slate-600">
                            {isOr ? 'Set: ଖାଲି' : 'Set: Blank'}
                          </span>
                        );
                      }
                      const readyCount = savedSets.filter(
                        (code) =>
                          parseAnswerKeyToMap(exam.answerKeys[code] || '', exam.questionCount).size >
                          0
                      ).length;
                      return (
                        <span
                          className={
                            readyCount > 0 ? 'font-semibold text-emerald-800' : 'text-amber-700'
                          }
                        >
                          Set {savedSets.join(',')} ({readyCount}/{savedSets.length} ready)
                        </span>
                      );
                    })()}
                    {graceCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-amber-800">
                          Grace: {graceCount}Q
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Clear Mobile-Friendly Action Bar */}
                <div
                  className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80"
                  onClick={(e) => e.stopPropagation()}
                >
                  {onOpenScanner && (
                    <button
                      type="button"
                      onClick={() => onOpenScanner(exam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      <ScanLine className="h-3.5 w-3.5 shrink-0" />
                      <span>{isOr ? 'ସ୍କାନ୍' : 'Open Scanner'}</span>
                    </button>
                  )}

                  {onViewResults && (
                    <button
                      type="button"
                      onClick={() => onViewResults(exam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      <BarChart3 className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                      <span>{isOr ? 'ଫଳାଫଳ' : 'Results'}</span>
                    </button>
                  )}

                  {scannedCount > 0 && onExportCsv && (
                    <button
                      type="button"
                      onClick={() => onExportCsv(exam.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-2.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                      title="Export CSV"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>CSV</span>
                    </button>
                  )}

                  {scannedCount > 0 && onExportExcel && (
                    <button
                      type="button"
                      onClick={() => onExportExcel(exam.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-emerald-800 px-2.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                      title="Export Excel"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                      <span>Excel</span>
                    </button>
                  )}

                  {scannedCount > 0 && onExportPdf && (
                    <button
                      type="button"
                      onClick={() => onExportPdf(exam.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-indigo-800 px-2.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                      title="Export PDF"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0" />
                      <span>PDF</span>
                    </button>
                  )}

                  {onOpenPrintSheets && (
                    <button
                      type="button"
                      onClick={() => onOpenPrintSheets(exam.id)}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 p-2 cursor-pointer min-h-[40px] min-w-[40px]"
                      title={isOr ? 'OMR PDF ପ୍ରିଣ୍ଟ' : 'Print Sheets'}
                      aria-label={`Print ${exam.name}`}
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleStartEdit(exam)}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 p-2 cursor-pointer min-h-[40px] min-w-[40px]"
                    title={isOr ? 'ସମ୍ପାଦନା' : 'Edit'}
                    aria-label={`Edit ${exam.name}`}
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <div className="ml-auto">
                    {confirmDeleteId === exam.id ? (
                      <div className="flex items-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-2.5 py-1.5 min-h-[40px]">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteExam(exam.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-xs font-extrabold text-rose-700 hover:underline cursor-pointer px-1"
                        >
                          {isOr ? 'ଡିଲିଟ୍ ନିଶ୍ଚିତ' : 'Confirm Delete'}
                        </button>
                        <span className="text-rose-300">|</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs font-bold text-slate-700 hover:underline cursor-pointer px-1"
                        >
                          {isOr ? 'ନା' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(exam.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 px-2.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                        aria-label={`Delete ${exam.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{isOr ? 'ଡିଲିଟ୍' : 'Delete Exam'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
