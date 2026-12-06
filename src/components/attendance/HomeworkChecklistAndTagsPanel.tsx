import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrExam } from '../../types';
import type { SubjectiveEvaluationRecord } from '../../utils/subjectiveExports';
import { formatClassSectionLabel, formatRollDigits } from '../../utils/omrRosterStore';
import { REGISTER_SUBJECT_CATALOG } from '../../utils/offlineRegisterScanner';
import type {
  AssessmentCategory,
  AssessmentTopicTag,
  ChecklistHomeworkStatus,
  HomeworkChecklistEntry,
  HomeworkChecklistRecord,
  RegisterScanLog,
} from '../../utils/earlyInterventionEngine';

interface HomeworkChecklistAndTagsPanelProps {
  lang: Language;
  selectedDate: string;
  rosters: OmrClassSection[];
  omrExams: OmrExam[];
  subjectiveEvals: SubjectiveEvaluationRecord[];
  registerScanLogs: RegisterScanLog[];
  homeworkChecklists: HomeworkChecklistRecord[];
  topicTags: AssessmentTopicTag[];
  onSaveHomeworkChecklist: (record: HomeworkChecklistRecord) => Promise<void> | void;
  onDeleteHomeworkChecklist: (id: string) => Promise<void> | void;
  onSaveTopicTag: (tag: AssessmentTopicTag) => Promise<void> | void;
  onDeleteTopicTag: (id: string) => Promise<void> | void;
}

const HW_STATUS_BTNS: Array<{
  value: ChecklistHomeworkStatus;
  en: string;
  or: string;
  activeClass: string;
}> = [
  { value: 'SUBMITTED', en: 'Done', or: 'ସମ୍ପୂର୍ଣ୍ଣ', activeClass: 'bg-emerald-700 text-white border-emerald-700' },
  { value: 'PARTIAL', en: 'Partial', or: 'ଅଧା', activeClass: 'bg-sky-700 text-white border-sky-700' },
  { value: 'LATE', en: 'Late', or: 'ବିଳମ୍ବ', activeClass: 'bg-amber-600 text-white border-amber-600' },
  { value: 'MISSING', en: 'Missing', or: 'ବାକି', activeClass: 'bg-rose-600 text-white border-rose-600' },
];

export function HomeworkChecklistAndTagsPanel({
  lang,
  selectedDate,
  rosters,
  omrExams,
  subjectiveEvals,
  registerScanLogs,
  homeworkChecklists,
  topicTags,
  onSaveHomeworkChecklist,
  onDeleteHomeworkChecklist,
  onSaveTopicTag,
  onDeleteTopicTag,
}: HomeworkChecklistAndTagsPanelProps) {
  const isOr = lang === 'or';
  const [subMode, setSubMode] = useState<'homework' | 'tags'>('homework');

  // Homework Checklist Editor State
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [hwClassId, setHwClassId] = useState<string>(() => rosters[0]?.id || '');
  const [hwSubject, setHwSubject] = useState<string>('Mathematics');
  const [hwChapter, setHwChapter] = useState<string>('Chapter 1 · Core Practice');
  const [hwTopicsInput, setHwTopicsInput] = useState<string>('Quadratic Equations, Factorization');
  const [hwTitle, setHwTitle] = useState<string>('Daily Homework Set');
  const [hwDueDate, setHwDueDate] = useState<string>(selectedDate);
  const [hwEntries, setHwEntries] = useState<Record<string, { status: ChecklistHomeworkStatus; remark: string }>>({});
  const [savingHw, setSavingHw] = useState(false);
  const [hwBanner, setHwBanner] = useState<string | null>(null);

  // Chapter / Topic Metadata Tagging State (supports tagging OMR/Subjective/Periodic OR adding Annual Exam scores)
  const [tagCategory, setTagCategory] = useState<AssessmentCategory>('OMR');
  const [tagAssessmentKey, setTagAssessmentKey] = useState<string>('');
  const [tagAssessmentTitle, setTagAssessmentTitle] = useState<string>('');
  const [tagClassId, setTagClassId] = useState<string>(() => rosters[0]?.id || '');
  const [tagSubject, setTagSubject] = useState<string>('Mathematics');
  const [tagChapterName, setTagChapterName] = useState<string>('');
  const [tagTopicsInput, setTagTopicsInput] = useState<string>('');
  const [tagExamDate, setTagExamDate] = useState<string>(selectedDate);
  const [tagMaxMarks, setTagMaxMarks] = useState<number>(100);
  const [directScoresMap, setDirectScoresMap] = useState<Record<string, string>>({});
  const [savingTag, setSavingTag] = useState(false);
  const [tagBanner, setTagBanner] = useState<string | null>(null);

  useEffect(() => {
    if (rosters.length > 0 && !rosters.some((r) => r.id === hwClassId)) {
      setHwClassId(rosters[0].id);
    }
    if (rosters.length > 0 && !rosters.some((r) => r.id === tagClassId)) {
      setTagClassId(rosters[0].id);
    }
  }, [rosters, hwClassId, tagClassId]);

  const activeHwRoster = useMemo(
    () => rosters.find((r) => r.id === hwClassId) || rosters[0],
    [rosters, hwClassId]
  );

  const activeTagRoster = useMemo(
    () => rosters.find((r) => r.id === tagClassId) || rosters[0],
    [rosters, tagClassId]
  );

  // Sync default checklist entries when class changes (unless editing a saved record)
  useEffect(() => {
    if (!activeHwRoster || editingChecklistId) return;
    const defaults: Record<string, { status: ChecklistHomeworkStatus; remark: string }> = {};
    for (const st of activeHwRoster.students) {
      defaults[st.id] = { status: 'SUBMITTED', remark: '' };
    }
    setHwEntries(defaults);
  }, [activeHwRoster, editingChecklistId]);

  // Discover all existing OMR, Subjective, and Register assessments for 1-click metadata tagging
  const discoveredAssessments = useMemo(() => {
    const items: Array<{
      key: string;
      title: string;
      category: AssessmentCategory;
      classId: string;
      subject: string;
      date: string;
      maxMarks: number;
    }> = [];

    for (const exam of omrExams) {
      items.push({
        key: `omr:${exam.id}`,
        title: exam.name,
        category: 'OMR',
        classId: exam.classSectionId || rosters[0]?.id || '',
        subject: 'Mathematics',
        date: exam.examDate || selectedDate,
        maxMarks: exam.questionCount || 50,
      });
    }

    const seenSubj = new Set<string>();
    for (const ev of subjectiveEvals) {
      const k = `subj:${ev.examTitle}`;
      if (seenSubj.has(k)) continue;
      seenSubj.add(k);
      items.push({
        key: k,
        title: ev.examTitle,
        category: 'SUBJECTIVE',
        classId: ev.classSectionId || rosters[0]?.id || '',
        subject: ev.subject || 'Science',
        date: (ev.evaluatedAt || selectedDate).slice(0, 10),
        maxMarks: ev.totalMaxMarks || 50,
      });
    }

    for (const log of registerScanLogs) {
      items.push({
        key: `reg:${log.id}`,
        title: log.assessmentTitle,
        category: 'PERIODIC',
        classId: log.classId,
        subject: log.subject,
        date: log.date,
        maxMarks: log.maxScore || 20,
      });
    }

    return items;
  }, [omrExams, subjectiveEvals, registerScanLogs, rosters, selectedDate]);

  const handleLoadSavedChecklist = (rec: HomeworkChecklistRecord) => {
    setEditingChecklistId(rec.id);
    setHwClassId(rec.classId);
    setHwSubject(rec.subject);
    setHwChapter(rec.chapterName);
    setHwTopicsInput(rec.topicTags.join(', '));
    setHwTitle(rec.assignmentTitle);
    setHwDueDate(rec.dueDate);
    const map: Record<string, { status: ChecklistHomeworkStatus; remark: string }> = {};
    for (const e of rec.entries) {
      map[e.studentId] = { status: e.status, remark: e.remark || '' };
    }
    setHwEntries(map);
    setHwBanner(null);
  };

  const handleResetChecklistForm = () => {
    setEditingChecklistId(null);
    setHwTitle('Daily Homework Set');
    setHwDueDate(selectedDate);
    if (activeHwRoster) {
      const defaults: Record<string, { status: ChecklistHomeworkStatus; remark: string }> = {};
      for (const st of activeHwRoster.students) {
        defaults[st.id] = { status: 'SUBMITTED', remark: '' };
      }
      setHwEntries(defaults);
    }
  };

  const handleMarkAllHw = (status: ChecklistHomeworkStatus) => {
    if (!activeHwRoster) return;
    setHwEntries((prev) => {
      const next = { ...prev };
      for (const st of activeHwRoster.students) {
        next[st.id] = { status, remark: prev[st.id]?.remark || '' };
      }
      return next;
    });
  };

  const handleSaveChecklist = async () => {
    if (!activeHwRoster || !hwTitle.trim()) return;
    setSavingHw(true);
    setHwBanner(null);
    try {
      const entries: HomeworkChecklistEntry[] = [...activeHwRoster.students]
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
        .map((st) => ({
          studentId: st.id,
          rollNumber: formatRollDigits(st.rollNumber, activeHwRoster.rollDigits || 2),
          studentName: st.name,
          status: hwEntries[st.id]?.status || 'MISSING',
          remark: hwEntries[st.id]?.remark?.trim() || '',
        }));

      const record: HomeworkChecklistRecord = {
        id: editingChecklistId || `hwchk_${activeHwRoster.id}_${Date.now().toString(36)}`,
        classId: activeHwRoster.id,
        classLabel: formatClassSectionLabel(activeHwRoster),
        subject: hwSubject,
        chapterName: hwChapter.trim() || 'General Chapter',
        topicTags: hwTopicsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        assignmentTitle: hwTitle.trim(),
        dueDate: hwDueDate || selectedDate,
        entries,
        updatedAt: new Date().toISOString(),
      };

      await onSaveHomeworkChecklist(record);
      setEditingChecklistId(record.id);
      setHwBanner(
        isOr
          ? `${record.classLabel} ପାଇଁ "${record.assignmentTitle}" ଗୃହକାର୍ଯ୍ୟ ତାଲିକା ସଂରକ୍ଷିତ ଓ ପ୍ରୋଫାଇଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା।`
          : `Saved "${record.assignmentTitle}" checklist for ${record.classLabel} and synced to student risk profiles.`
      );
    } finally {
      setSavingHw(false);
    }
  };

  const handlePickDiscoveredAssessment = (item: (typeof discoveredAssessments)[number]) => {
    const existing = topicTags.find((t) => t.assessmentKey === item.key);
    setTagAssessmentKey(item.key);
    setTagAssessmentTitle(existing?.assessmentTitle || item.title);
    setTagCategory(existing?.assessmentCategory || item.category);
    setTagClassId(existing?.classId || item.classId || rosters[0]?.id || '');
    setTagSubject(existing?.subject || item.subject);
    setTagChapterName(existing?.chapterName || '');
    setTagTopicsInput(existing?.topics.join(', ') || '');
    setTagExamDate(existing?.examDate || item.date);
    setTagMaxMarks(existing?.maxMarks || item.maxMarks);
    setDirectScoresMap({});
    setTagBanner(null);
  };

  const handleSaveTopicMetadata = async () => {
    if (!tagAssessmentTitle.trim() || !tagChapterName.trim()) return;
    setSavingTag(true);
    setTagBanner(null);
    try {
      const roster = activeTagRoster;
      const isDirectScoreCategory = tagCategory === 'ANNUAL' || tagCategory === 'HALF_YEARLY';
      const directScores =
        isDirectScoreCategory && roster
          ? roster.students
              .map((st) => {
                const raw = directScoresMap[st.id];
                if (raw === undefined || raw.trim() === '') return null;
                const val = Number(raw);
                if (!Number.isFinite(val)) return null;
                return {
                  studentId: st.id,
                  rollNumber: formatRollDigits(st.rollNumber, roster.rollDigits || 2),
                  studentName: st.name,
                  marksObtained: Math.max(0, Math.min(tagMaxMarks, val)),
                };
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x))
          : [];

      const safeKey =
        tagAssessmentKey ||
        `${tagCategory.toLowerCase()}:${tagAssessmentTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 48)}:${tagExamDate}`;
      const existing = topicTags.find((t) => t.assessmentKey === safeKey);

      const tag: AssessmentTopicTag = {
        id: existing?.id || `topictag_${Date.now().toString(36)}`,
        assessmentKey: safeKey,
        assessmentTitle: tagAssessmentTitle.trim(),
        assessmentCategory: tagCategory,
        classId: roster?.id || '',
        classLabel: roster ? formatClassSectionLabel(roster) : 'All Classes',
        subject: tagSubject,
        chapterName: tagChapterName.trim(),
        topics: tagTopicsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        examDate: tagExamDate || selectedDate,
        maxMarks: Math.max(1, Number(tagMaxMarks) || 100),
        directScores: directScores.length > 0 ? directScores : existing?.directScores || [],
        updatedAt: new Date().toISOString(),
      };

      await onSaveTopicTag(tag);
      setTagBanner(
        isOr
          ? `"${tag.assessmentTitle}" କୁ ଅଧ୍ୟାୟ "${tag.chapterName}" ସହ ଟ୍ୟାଗ୍ କରାଗଲା — AI ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ଇଞ୍ଜିନ୍ ଅପଡେଟ୍ ହେଲା।`
          : `Tagged "${tag.assessmentTitle}" to chapter "${tag.chapterName}" (${tag.topics.length || 1} topics) — topic learning gaps updated.`
      );
    } finally {
      setSavingTag(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* SUB-MODE SWITCHER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              {isOr
                ? 'ଗୃହକାର୍ଯ୍ୟ ଯାଞ୍ଚ ତାଲିକା ଓ ଅଧ୍ୟାୟ-ବିଷୟ ପରୀକ୍ଷା ଟ୍ୟାଗିଂ'
                : 'Homework Submission Checklist & Chapter/Topic Test Tagging'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଦୈନିକ ଗୃହକାର୍ଯ୍ୟ ସମାପ୍ତି ରେକର୍ଡ କରନ୍ତୁ ଏବଂ OMR, ବିଷୟଗତ, ପିରିଅଡିକ୍ ଓ ବାର୍ଷିକ ପରୀକ୍ଷାକୁ ଅଧ୍ୟାୟ-ବିଷୟ ସହ ସଂଯୁକ୍ତ କରନ୍ତୁ।'
                : 'Track daily homework completion per chapter and map OMR, Subjective, Periodic, and Annual exam scores to syllabus chapters & topics.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setSubMode('homework')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap ${
                subMode === 'homework'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଗୃହକାର୍ଯ୍ୟ ତାଲିକା' : 'Homework Checklist'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubMode('tags')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap ${
                subMode === 'tags'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଅଧ୍ୟାୟ/ବିଷୟ ଟ୍ୟାଗିଂ' : 'Chapter & Annual Tags'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* PANEL A: HOMEWORK SUBMISSION CHECKLIST */}
      {subMode === 'homework' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    {isOr ? 'ଶ୍ରେଣୀ' : 'Class & Section'}
                  </label>
                  <select
                    value={hwClassId}
                    onChange={(e) => {
                      setEditingChecklistId(null);
                      setHwClassId(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
                  >
                    {rosters.map((r) => (
                      <option key={r.id} value={r.id}>
                        {formatClassSectionLabel(r)} ({r.students.length})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    {isOr ? 'ବିଷୟ' : 'Subject'}
                  </label>
                  <select
                    value={hwSubject}
                    onChange={(e) => setHwSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
                  >
                    {REGISTER_SUBJECT_CATALOG.map((s) => (
                      <option key={s.code} value={s.label}>
                        {isOr ? s.orLabel : s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    {isOr ? 'ତାରିଖ' : 'Due Date'}
                  </label>
                  <input
                    type="date"
                    value={hwDueDate}
                    onChange={(e) => setHwDueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  placeholder={isOr ? 'ଗୃହକାର୍ଯ୍ୟ ଶୀର୍ଷକ' : 'Assignment Title'}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
                <input
                  type="text"
                  value={hwChapter}
                  onChange={(e) => setHwChapter(e.target.value)}
                  placeholder={isOr ? 'ଅଧ୍ୟାୟ ନାମ' : 'Chapter Name'}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
                <input
                  type="text"
                  value={hwTopicsInput}
                  onChange={(e) => setHwTopicsInput(e.target.value)}
                  placeholder={isOr ? 'ବିଷୟ ଟ୍ୟାଗ୍ (କମା ଦ୍ୱାରା)' : 'Topics (comma-separated)'}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleMarkAllHw('SUBMITTED')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-bold cursor-pointer min-h-[36px]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ସମସ୍ତଙ୍କୁ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ' : 'Mark All Done'}</span>
                  </button>
                  {editingChecklistId && (
                    <button
                      type="button"
                      onClick={handleResetChecklistForm}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[36px]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ନୂଆ ତାଲିକା' : 'New Checklist'}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={savingHw || !hwTitle.trim()}
                  onClick={() => void handleSaveChecklist()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {savingHw
                      ? isOr
                        ? 'ସଂରକ୍ଷଣ ହେଉଛି...'
                        : 'Saving...'
                      : isOr
                      ? 'ଗୃହକାର୍ଯ୍ୟ ତାଲିକା ସଂରକ୍ଷଣ'
                      : 'Save & Sync Checklist'}
                  </span>
                </button>
              </div>

              {hwBanner && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-950">
                  {hwBanner}
                </div>
              )}
            </div>

            {/* STUDENT CHECKLIST TABLE */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Roll</th>
                    <th className="py-2.5 px-3">{isOr ? 'ଛାତ୍ରଙ୍କ ନାମ' : 'Student'}</th>
                    <th className="py-2.5 px-3">{isOr ? 'ଗୃହକାର୍ଯ୍ୟ ସ୍ଥିତି' : 'Submission Status'}</th>
                    <th className="py-2.5 px-4">{isOr ? 'ଟିପ୍ପଣୀ' : 'Remark'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(activeHwRoster?.students || [])
                    .slice()
                    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
                    .map((st) => {
                      const entry = hwEntries[st.id] || { status: 'SUBMITTED' as ChecklistHomeworkStatus, remark: '' };
                      return (
                        <tr key={st.id} className={entry.status === 'MISSING' ? 'bg-rose-50/40' : ''}>
                          <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-700">
                            {formatRollDigits(st.rollNumber, activeHwRoster?.rollDigits || 2)}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{st.name}</td>
                          <td className="py-2.5 px-3">
                            <div className="inline-flex items-center gap-1">
                              {HW_STATUS_BTNS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setHwEntries((prev) => ({
                                      ...prev,
                                      [st.id]: { ...entry, status: opt.value },
                                    }))
                                  }
                                  className={`px-2.5 h-9 rounded-lg border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                    entry.status === opt.value
                                      ? opt.activeClass
                                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {isOr ? opt.or : opt.en}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              value={entry.remark}
                              onChange={(e) =>
                                setHwEntries((prev) => ({
                                  ...prev,
                                  [st.id]: { ...entry, remark: e.target.value },
                                }))
                              }
                              placeholder={isOr ? 'ସଂକ୍ଷିପ୍ତ ଟିପ୍ପଣୀ...' : 'Optional note...'}
                              className="w-full min-w-[120px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                            />
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* SAVED CHECKLISTS HISTORY SIDEBAR */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h4 className="text-sm font-extrabold text-slate-900">
              {isOr ? 'ସଂରକ୍ଷିତ ଗୃହକାର୍ଯ୍ୟ ତାଲିକା' : 'Recent Homework Checklists'} (
              {homeworkChecklists.length})
            </h4>
            {homeworkChecklists.length === 0 ? (
              <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 p-4">
                {isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଗୃହକାର୍ଯ୍ୟ ତାଲିକା ସଂରକ୍ଷିତ ହୋଇନାହିଁ। ବାମ ପାଖରେ ପ୍ରଥମ ତାଲିକା ସଂରକ୍ଷଣ କରନ୍ତୁ।'
                  : 'No checklists saved yet. Mark student statuses on the left and save to feed longitudinal homework trends.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {homeworkChecklists.map((rec) => {
                  const doneCount = rec.entries.filter((e) => e.status === 'SUBMITTED').length;
                  const pct =
                    rec.entries.length > 0 ? Math.round((doneCount / rec.entries.length) * 100) : 0;
                  return (
                    <div
                      key={rec.id}
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        editingChecklistId === rec.id
                          ? 'border-emerald-600 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedChecklist(rec)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-xs font-extrabold text-slate-900 truncate">
                            {rec.assignmentTitle}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {rec.classLabel} · {rec.subject} · {rec.dueDate}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {rec.chapterName}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteHomeworkChecklist(rec.id)}
                          aria-label="Delete checklist"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs font-mono-tabular font-bold text-emerald-800">
                        {doneCount}/{rec.entries.length} {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'done'} ({pct}%)
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL B: CHAPTER & TOPIC METADATA TAGGING + ANNUAL/TERM SCORE ENTRY */}
      {subMode === 'tags' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Existing OMR / Subjective / Register Assessments Ready to Tag */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <BookMarked className="w-4 h-4 text-indigo-700" />
                <span>
                  {isOr ? 'ସିଙ୍କ୍ ହୋଇଥିବା ପରୀକ୍ଷା (ଟ୍ୟାଗ୍ ପାଇଁ ବାଛନ୍ତୁ)' : 'Synced Assessments to Tag'}
                </span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ଅଧ୍ୟାୟ ଓ ବିଷୟ ଟ୍ୟାଗ୍ ଯୋଡ଼ିବା ପାଇଁ ଯେକୌଣସି OMR, ବିଷୟଗତ ବା ରେଜିଷ୍ଟର୍ ପରୀକ୍ଷା ବାଛନ୍ତୁ।'
                  : 'Click any OMR exam, Subjective evaluation, or scanned Periodic test to attach chapter/topic metadata.'}
              </p>
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {discoveredAssessments.map((item) => {
                const tagged = topicTags.find((t) => t.assessmentKey === item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handlePickDiscoveredAssessment(item)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      tagAssessmentKey === item.key
                        ? 'border-indigo-600 bg-indigo-50/50'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{item.title}</p>
                      <span className="text-[10px] font-mono-tabular font-bold text-indigo-700 shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {item.date} · Max /{item.maxMarks}
                      {tagged ? ` · Tagged: ${tagged.chapterName}` : ' · Untapped'}
                    </p>
                  </button>
                );
              })}

              {discoveredAssessments.length === 0 && (
                <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 p-3">
                  {isOr
                    ? 'ଡାହାଣ ପାଖ ଫର୍ମରେ ସିଧାସଳଖ ବାର୍ଷିକ / ଅର୍ଦ୍ଧ-ବାର୍ଷିକ ପରୀକ୍ଷା ଓ ଅଧ୍ୟାୟ ଟ୍ୟାଗ୍ ଯୋଡ଼ନ୍ତୁ।'
                    : 'Use the form on the right to tag or record Periodic, Half-Yearly, or Annual exams with syllabus chapters.'}
                </p>
              )}
            </div>

            {/* Saved Chapter Tags List */}
            {topicTags.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs font-extrabold text-slate-700">
                  {isOr ? 'ସକ୍ରିୟ ଅଧ୍ୟାୟ ଟ୍ୟାଗ୍' : 'Active Chapter & Topic Tags'} ({topicTags.length})
                </p>
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {topicTags.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {t.assessmentTitle} · <span className="text-indigo-700">{t.assessmentCategory}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {t.subject} · {t.chapterName} ({t.topics.join(', ')})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteTopicTag(t.id)}
                        aria-label="Delete tag"
                        className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Tag Editor + Optional Annual/Half-Yearly Direct Marks Entry */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                {isOr ? 'ପରୀକ୍ଷା ଅଧ୍ୟାୟ ଓ ବିଷୟ ମେଟାଡାଟା ଫର୍ମ' : 'Tag Test to Chapters & Topics (or Log Annual Exam)'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setTagAssessmentKey('');
                  setTagCategory('ANNUAL');
                  setTagAssessmentTitle('Annual Examination 2026');
                  setTagChapterName('Full Syllabus Core Chapters');
                  setTagTopicsInput('Algebra, Geometry, Mensuration');
                  setTagMaxMarks(100);
                  setTagBanner(null);
                }}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                {isOr ? '+ ବାର୍ଷିକ ପରୀକ୍ଷା ଯୋଡ଼ନ୍ତୁ' : '+ New Annual / Term Exam'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ପରୀକ୍ଷା ପ୍ରକାର' : 'Assessment Type'}
                </label>
                <select
                  value={tagCategory}
                  onChange={(e) => setTagCategory(e.target.value as AssessmentCategory)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
                >
                  <option value="OMR">OMR Test</option>
                  <option value="SUBJECTIVE">Subjective Paper</option>
                  <option value="PERIODIC">Periodic Test</option>
                  <option value="HALF_YEARLY">Half-Yearly Exam</option>
                  <option value="ANNUAL">Annual Exam</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
                </label>
                <select
                  value={tagClassId}
                  onChange={(e) => setTagClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
                >
                  {rosters.map((r) => (
                    <option key={r.id} value={r.id}>
                      {formatClassSectionLabel(r)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ବିଷୟ' : 'Subject'}
                </label>
                <select
                  value={tagSubject}
                  onChange={(e) => setTagSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
                >
                  {REGISTER_SUBJECT_CATALOG.map((s) => (
                    <option key={s.code} value={s.label}>
                      {isOr ? s.orLabel : s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ପରୀକ୍ଷା ଶୀର୍ଷକ' : 'Assessment Title'}
                </label>
                <input
                  type="text"
                  value={tagAssessmentTitle}
                  onChange={(e) => setTagAssessmentTitle(e.target.value)}
                  placeholder="e.g., Unit Test 2 · Quadratic Equations"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ଅଧ୍ୟାୟ ନାମ' : 'Chapter Name'}
                </label>
                <input
                  type="text"
                  value={tagChapterName}
                  onChange={(e) => setTagChapterName(e.target.value)}
                  placeholder="e.g., Chapter 4: Quadratic Equations"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ବିଷୟ (କମା ଦ୍ୱାରା ପୃଥକ)' : 'Specific Topics (comma-separated)'}
                </label>
                <input
                  type="text"
                  value={tagTopicsInput}
                  onChange={(e) => setTagTopicsInput(e.target.value)}
                  placeholder="Factorization, Quadratic Formula, Word Problems"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ତାରିଖ' : 'Exam Date'}
                </label>
                <input
                  type="date"
                  value={tagExamDate}
                  onChange={(e) => setTagExamDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-900 min-h-[42px]"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ପୂର୍ଣ୍ଣ ମାର୍କ' : 'Max Marks'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={tagMaxMarks}
                  onChange={(e) => setTagMaxMarks(Number(e.target.value) || 100)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-900 min-h-[42px]"
                />
              </div>
            </div>

            {/* Direct Score Grid for Annual / Half-Yearly Exams */}
            {(tagCategory === 'ANNUAL' || tagCategory === 'HALF_YEARLY') && activeTagRoster && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <p className="text-xs font-extrabold text-slate-800">
                  {isOr
                    ? `ବାର୍ଷିକ / ଅର୍ଦ୍ଧ-ବାର୍ଷିକ ମାର୍କ (/${tagMaxMarks}) — ଛାତ୍ର ପ୍ରୋଫାଇଲ୍‌ରେ ସିଧା ସିଙ୍କ୍ ହେବ`
                    : `Direct ${tagCategory === 'ANNUAL' ? 'Annual' : 'Half-Yearly'} Exam Scores (/${tagMaxMarks})`}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-1">
                  {activeTagRoster.students.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5"
                    >
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        <span className="font-mono-tabular text-slate-500 mr-1.5">
                          {formatRollDigits(st.rollNumber, activeTagRoster.rollDigits || 2)}
                        </span>
                        {st.name}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={tagMaxMarks}
                        placeholder="--"
                        value={directScoresMap[st.id] ?? ''}
                        onChange={(e) =>
                          setDirectScoresMap((prev) => ({ ...prev, [st.id]: e.target.value }))
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-xs font-mono-tabular font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tagBanner && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-950">
                {tagBanner}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingTag || !tagAssessmentTitle.trim() || !tagChapterName.trim()}
                onClick={() => void handleSaveTopicMetadata()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-5 py-2.5 text-xs font-bold min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Tag className="w-4 h-4 shrink-0" />
                <span>
                  {savingTag
                    ? isOr
                      ? 'ସଂରକ୍ଷଣ ହେଉଛି...'
                      : 'Saving Tag...'
                    : isOr
                    ? 'ଅଧ୍ୟାୟ ଟ୍ୟାଗ୍ ସଂରକ୍ଷଣ କରନ୍ତୁ'
                    : 'Save Chapter & Topic Tag'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
