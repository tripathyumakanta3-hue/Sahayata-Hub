import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  KeyRound,
  Plus,
  Printer,
  Trash2,
  Users,
} from 'lucide-react';
import type { Language, OmrBatchRecord, OmrClassSection, OmrExam } from '../../types';
import {
  clampExamQuestionCount,
  countConfiguredSets,
  getTodayIsoDate,
  OMR_QUESTION_PRESETS,
  OMR_SET_CODES,
  parseAnswerKeyToMap,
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
    examDate: string;
    classSectionId: string;
    questionCount: number;
  }) => void;
  onUpdateExam: (
    examId: string,
    updates: {
      name: string;
      examDate: string;
      classSectionId: string;
      questionCount: number;
    }
  ) => void;
  onDeleteExam: (examId: string) => void;
  onOpenMasterKey: (examId: string) => void;
  onOpenScan: (examId: string) => void;
  onOpenResults: (examId: string) => void;
  onOpenPrintSheets: (examId: string) => void;
  onOpenManageClasses: () => void;
}

const EXAM_NAME_SUGGESTIONS = ['Unit Test 1', 'Half-Yearly', 'Pre-Board', 'Monthly Science Test'];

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
  onOpenMasterKey,
  onOpenScan,
  onOpenResults,
  onOpenPrintSheets,
  onOpenManageClasses,
}) => {
  const isOr = lang === 'or';

  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [examDate, setExamDate] = useState(getTodayIsoDate());
  const [classSectionId, setClassSectionId] = useState(rosters[0]?.id || '');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [customInput, setCustomInput] = useState<string>('20');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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

  const resetForm = () => {
    setEditingExamId(null);
    setName('');
    setExamDate(getTodayIsoDate());
    setClassSectionId(rosters[0]?.id || '');
    setQuestionCount(20);
    setCustomInput('20');
    setFormError(null);
  };

  const handleStartEdit = (exam: OmrExam) => {
    setEditingExamId(exam.id);
    setName(exam.name);
    setExamDate(exam.examDate);
    setClassSectionId(exam.classSectionId || rosters[0]?.id || '');
    setQuestionCount(exam.questionCount);
    setCustomInput(String(exam.questionCount));
    setFormError(null);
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
      setFormError(isOr ? 'ପରୀକ୍ଷାର ନାମ ଲେଖନ୍ତୁ।' : 'Please enter an Exam Name (e.g., Unit Test 1).');
      return;
    }
    if (!selectedClassIdValid) {
      setFormError(
        isOr
          ? 'ପ୍ରଥମେ Manage Classes ରେ ଗୋଟିଏ ଶ୍ରେଣୀ ଓ ବିଭାଗ ତିଆରି କରନ୍ତୁ।'
          : 'Please create at least one Class & Section in Manage Classes first.'
      );
      return;
    }
    const parsedQ = clampExamQuestionCount(Number(customInput) || questionCount);
    setFormError(null);

    if (editingExamId) {
      onUpdateExam(editingExamId, {
        name: trimmedName,
        examDate: examDate || getTodayIsoDate(),
        classSectionId: selectedClassIdValid,
        questionCount: parsedQ,
      });
    } else {
      onCreateExam({
        name: trimmedName,
        examDate: examDate || getTodayIsoDate(),
        classSectionId: selectedClassIdValid,
        questionCount: parsedQ,
      });
    }
    resetForm();
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT: Create / Edit Exam Form */}
      <section className="lg:col-span-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {editingExamId
                  ? isOr
                    ? 'ପରୀକ୍ଷା ସମ୍ପାଦନା କରନ୍ତୁ'
                    : 'Edit Exam'
                  : isOr
                  ? 'ନୂତନ ପରୀକ୍ଷା ତିଆରି କରନ୍ତୁ'
                  : 'Create New Exam'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {isOr
                  ? 'Master Key (Set A–D), OMR ପତ୍ର ଓ ସ୍କାନ୍ ଫଳାଫଳ ଏହି ପରୀକ୍ଷା ସହିତ ଯୋଡ଼ି ହେବ।'
                  : 'All Master Keys (Set A–D), printable OMR sheets, and scanned results link strictly to this Exam + Class.'}
              </p>
            </div>
            {editingExamId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              {formError}
            </div>
          )}

          {/* Exam Name */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              {isOr ? 'ପରୀକ୍ଷାର ନାମ' : 'Exam Name'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Unit Test 1, Half-Yearly, Pre-Board"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
              <span>{isOr ? 'ଶୀଘ୍ର ବାଛନ୍ତୁ:' : 'Quick:'}</span>
              {EXAM_NAME_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setName(s)}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Exam Date & Target Class */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'ପରୀକ୍ଷା ତାରିଖ' : 'Exam Date'}
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono-tabular text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {isOr ? 'ଶ୍ରେଣୀ ଓ ବିଭାଗ' : 'Target Class & Sec'}
                </label>
                <button
                  type="button"
                  onClick={onOpenManageClasses}
                  className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  {isOr ? '+ ଶ୍ରେଣୀ' : 'Manage'}
                </button>
              </div>
              {rosters.length > 0 ? (
                <select
                  value={selectedClassIdValid}
                  onChange={(e) => setClassSectionId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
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
                  className="w-full rounded-xl border border-dashed border-amber-400 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-900 cursor-pointer"
                >
                  {isOr ? 'ପ୍ରଥମେ ଶ୍ରେଣୀ ତିଆରି କରନ୍ତୁ →' : 'Add a Class in Manage Classes →'}
                </button>
              )}
            </div>
          </div>

          {/* Number of MCQ Questions (20 to 100) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'MCQ ପ୍ରଶ୍ନ ସଂଖ୍ୟା (20–100)' : 'Number of MCQ Questions (20–100)'}
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">
                  {isOr ? 'କଷ୍ଟମ୍:' : 'Custom:'}
                </span>
                <input
                  type="number"
                  min={20}
                  max={100}
                  value={customInput}
                  onChange={(e) => {
                    setCustomInput(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 20 && n <= 100) {
                      setQuestionCount(Math.round(n));
                    }
                  }}
                  onBlur={() => handleQuestionCountSelect(Number(customInput) || questionCount)}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono-tabular text-xs font-extrabold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {OMR_QUESTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleQuestionCountSelect(preset)}
                  className={`min-h-[38px] rounded-lg font-mono-tabular text-xs font-extrabold transition cursor-pointer ${
                    questionCount === preset
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset}Q
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {questionCount <= 50
                ? isOr
                  ? '20–50 ପ୍ରଶ୍ନ ପାଇଁ 2-Up A4 Landscape (2 ସିଟ୍/ପୃଷ୍ଠା) କାଗଜ ବଞ୍ଚାଇବା ପାଇଁ ଉପଯୁକ୍ତ।'
                  : 'Ideal for 2 Sheets per A4 Page (Landscape paper-saver) or 1-Up Portrait.'
                : isOr
                ? '60–100 ପ୍ରଶ୍ନ ପାଇଁ 1 Sheet per A4 Page (Portrait) ଉଚ୍ଚ ସଠିକତା ଦିଏ।'
                : 'Recommended: 1 Sheet per A4 Page (Portrait) for spacious 4-column bubbles.'}
            </p>
          </div>

          <button
            type="submit"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-800 transition cursor-pointer"
          >
            {editingExamId ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>{isOr ? 'ପରୀକ୍ଷା ଅପଡେଟ୍ କରନ୍ତୁ' : 'Save Exam Changes'}</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>{isOr ? 'ପରୀକ୍ଷା ସୃଷ୍ଟି କରନ୍ତୁ ଓ ବାଛନ୍ତୁ' : 'Create & Select Exam'}</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* RIGHT: Saved Exams List */}
      <section className="lg:col-span-7 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {isOr ? 'ସଂରକ୍ଷିତ ପରୀକ୍ଷା ତାଲିକା' : 'Scheduled & Saved Exams'}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଯେକୌଣସି ପରୀକ୍ଷା ବାଛନ୍ତୁ — Master Key, OMR ପ୍ରିଣ୍ଟ, ସ୍କାନ୍ ଓ ଫଳାଫଳ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସିଙ୍କ୍ ହେବ।'
                : 'Select an active exam to manage its Set A–D answer keys, print sheets, scan papers, and export results.'}
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-bold text-slate-600">
            {exams.length} {exams.length === 1 ? 'Exam' : 'Exams'}
          </span>
        </div>

        {exams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Calendar className="mx-auto h-9 w-9 text-slate-300 mb-2" />
            <p className="text-sm font-bold text-slate-800">
              {isOr ? 'କୌଣସି ପରୀକ୍ଷା ତିଆରି ହୋଇନାହିଁ' : 'No exams created yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {isOr
                ? 'ବାମ ପଟ ଫର୍ମ ବ୍ୟବହାର କରି ପ୍ରଥମ ପରୀକ୍ଷା ଯୋଡ଼ନ୍ତୁ।'
                : 'Use the form on the left to create your first Exam and link it to a Class & Section.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {exams.map((exam) => {
              const isActive = exam.id === activeExamId;
              const configuredSets = countConfiguredSets(exam);
              const scannedCount = scanCountByExam.get(exam.id) ?? 0;
              const linkedRoster = rosters.find((r) => r.id === exam.classSectionId);
              const classDisplay = linkedRoster
                ? formatClassSectionLabel(linkedRoster)
                : exam.classSectionLabel || 'Unassigned Class';

              return (
                <article
                  key={exam.id}
                  className={`rounded-2xl border p-4 transition shadow-xs ${
                    isActive
                      ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-slate-900 truncate">
                          {exam.name}
                        </h4>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isOr ? 'ସକ୍ରିୟ' : 'Active'}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono-tabular">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {exam.examDate}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 font-sans font-semibold text-slate-800">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {classDisplay}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-900">{exam.questionCount} MCQs</span>
                        <span className="text-slate-300">·</span>
                        <span>
                          {scannedCount} {isOr ? 'ସ୍କାନ୍' : 'scanned'}
                        </span>
                      </div>

                      {/* Set A / B / C / D Key Readiness Row */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] font-mono-tabular">
                        <span className="font-sans font-semibold text-slate-500">
                          {isOr ? 'Set Keys:' : 'Answer Keys:'}
                        </span>
                        {OMR_SET_CODES.map((code) => {
                          const count = parseAnswerKeyToMap(
                            exam.answerKeys[code] || '',
                            exam.questionCount
                          ).size;
                          const ready = count > 0;
                          return (
                            <span
                              key={code}
                              className={
                                ready
                                  ? 'font-bold text-emerald-800'
                                  : 'font-medium text-slate-400'
                              }
                            >
                              Set {code} ({count}/{exam.questionCount})
                            </span>
                          );
                        })}
                        {configuredSets === 0 && (
                          <span className="font-sans font-semibold text-amber-700">
                            {isOr ? '· Key ସେଟ୍ ହୋଇନାହିଁ' : '· No key configured'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Edit / Delete Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(exam)}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        title="Edit Exam"
                        aria-label={`Edit ${exam.name}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      {confirmDeleteId === exam.id ? (
                        <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteExam(exam.id);
                              setConfirmDeleteId(null);
                            }}
                            className="text-[11px] font-extrabold text-rose-700 hover:underline cursor-pointer"
                          >
                            {isOr ? 'ହଁ' : 'Delete'}
                          </button>
                          <span className="text-rose-300">/</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] font-semibold text-slate-600 hover:underline cursor-pointer"
                          >
                            {isOr ? 'ନା' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(exam.id)}
                          disabled={exams.length <= 1}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          title={
                            exams.length <= 1
                              ? 'Keep at least one active exam'
                              : 'Delete Exam'
                          }
                          aria-label={`Delete ${exam.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectExam(exam.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isOr ? 'ବାଛନ୍ତୁ' : 'Select Exam'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenMasterKey(exam.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-emerald-700" />
                      <span>{isOr ? 'Set A–D Key' : 'Master Keys (A–D)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenPrintSheets(exam.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-slate-700" />
                      <span>{isOr ? 'A4 PDF ପ୍ରିଣ୍ଟ' : 'Print OMR PDF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenScan(exam.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{isOr ? 'ସ୍କାନ୍ କରନ୍ତୁ' : 'Scan Sheets'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenResults(exam.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-slate-700" />
                      <span>
                        {isOr ? 'ଫଳାଫଳ' : 'Results'} ({scannedCount})
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
