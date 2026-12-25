import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  MONTHS_META,
  SYLLABUS_CLASSES,
  SYLLABUS_SUBJECTS,
  createMasterSyllabusEntry,
  deleteMasterSyllabusEntry,
  getAcademicMonthOrder,
  getCurrentCalendarMonth,
  getMonthLabel,
  loadMasterSyllabus,
  updateMasterSyllabusEntry,
  type MasterSyllabusEntry,
} from '../../utils/masterSyllabusService';

interface MasterSyllabusManagerProps {
  lang: Language;
}

const SAMPLE_CLASS10_SEED: Array<{
  className: string;
  subject: string;
  chapterNumber: number;
  chapterTitle: string;
  topics: string;
  offsetMonthsFromNow: number;
}> = [
  {
    className: 'Class 10',
    subject: 'Science',
    chapterNumber: 1,
    chapterTitle: 'Chemical Reactions and Equations',
    topics: 'balancing equations, combination, decomposition, oxidation, reduction',
    offsetMonthsFromNow: 0,
  },
  {
    className: 'Class 10',
    subject: 'Mathematics',
    chapterNumber: 1,
    chapterTitle: 'Real Numbers',
    topics: 'Euclid division lemma, HCF, LCM, irrational numbers, decimal expansions',
    offsetMonthsFromNow: 0,
  },
  {
    className: 'Class 10',
    subject: 'English',
    chapterNumber: 1,
    chapterTitle: 'A Letter to God',
    topics: 'comprehension, Lencho, faith, irony, vocabulary',
    offsetMonthsFromNow: 0,
  },
  {
    className: 'Class 10',
    subject: 'Social Studies',
    chapterNumber: 1,
    chapterTitle: 'The Rise of Nationalism in Europe',
    topics: 'French Revolution, Unification of Germany and Italy, liberalism',
    offsetMonthsFromNow: 1,
  },
  {
    className: 'Class 10',
    subject: 'Science',
    chapterNumber: 2,
    chapterTitle: 'Acids, Bases and Salts',
    topics: 'pH scale, indicators, neutralization, baking soda, washing soda',
    offsetMonthsFromNow: 1,
  },
  {
    className: 'Class 10',
    subject: 'Mathematics',
    chapterNumber: 2,
    chapterTitle: 'Polynomials',
    topics: 'zeroes of a polynomial, quadratic coefficients, division algorithm',
    offsetMonthsFromNow: 2,
  },
];

export function MasterSyllabusManager({ lang }: MasterSyllabusManagerProps) {
  const isOr = lang === 'or';
  const currentMonth = getCurrentCalendarMonth();

  const [entries, setEntries] = useState<MasterSyllabusEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [filterClass, setFilterClass] = useState<string>('All');
  const [filterSubject, setFilterSubject] = useState<string>('All');
  const [filterMonth, setFilterMonth] = useState<string>('All');

  // Form state (supports both create & edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [className, setClassName] = useState('Class 10');
  const [subject, setSubject] = useState('Science');
  const [chapterNumber, setChapterNumber] = useState<number>(1);
  const [chapterTitle, setChapterTitle] = useState('');
  const [topics, setTopics] = useState('');
  const [allottedMonth, setAllottedMonth] = useState<number>(currentMonth);
  const [academicYear, setAcademicYear] = useState('2026-27');

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await loadMasterSyllabus();
      setEntries(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load master syllabus.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const resetForm = () => {
    setEditingId(null);
    setChapterTitle('');
    setTopics('');
    setChapterNumber(1);
    setAllottedMonth(currentMonth);
  };

  const handleEdit = (entry: MasterSyllabusEntry) => {
    setEditingId(entry.id);
    setClassName(entry.className);
    setSubject(entry.subject);
    setChapterNumber(entry.chapterNumber);
    setChapterTitle(entry.chapterTitle);
    setTopics(entry.topics || '');
    setAllottedMonth(entry.allottedMonth);
    setAcademicYear(entry.academicYear || '2026-27');
    setFeedback(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = chapterTitle.trim();
    if (!cleanTitle) {
      setErrorMsg(isOr ? 'ଅଧ୍ୟାୟର ନାମ ଲେଖନ୍ତୁ।' : 'Please enter a chapter title.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (editingId) {
        await updateMasterSyllabusEntry(editingId, {
          className,
          subject,
          chapterNumber,
          chapterTitle: cleanTitle,
          topics: topics.trim(),
          allottedMonth,
          academicYear: academicYear.trim() || '2026-27',
        });
        setFeedback(
          isOr
            ? 'ମାଷ୍ଟର ସିଲାବସ୍ ଅପଡେଟ୍ ହେଲା ଏବଂ ଛାତ୍ର କେନ୍ଦ୍ରରେ ସିଙ୍କ୍ ହେଲା।'
            : 'Master syllabus chapter updated and synced to students.'
        );
      } else {
        await createMasterSyllabusEntry({
          className,
          subject,
          chapterNumber,
          chapterTitle: cleanTitle,
          topics: topics.trim(),
          allottedMonth,
          academicYear: academicYear.trim() || '2026-27',
        });
        setFeedback(
          isOr
            ? 'ନୂଆ ଅଧ୍ୟାୟ ଯୋଡାଗଲା ଏବଂ ଛାତ୍ର କେନ୍ଦ୍ରରେ ସିଙ୍କ୍ ହେଲା।'
            : 'Chapter published to Master Syllabus and synced class-wise.'
        );
      }
      resetForm();
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save chapter.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      await deleteMasterSyllabusEntry(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
      setFeedback(isOr ? 'ଅଧ୍ୟାୟ ହଟାଗଲା।' : 'Chapter removed from Master Syllabus.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete chapter.');
    }
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const existingKeys = new Set(
        entries.map((e) => `${e.className}|${e.subject}|${e.chapterTitle.toLowerCase()}`)
      );
      let createdCount = 0;
      for (const sample of SAMPLE_CLASS10_SEED) {
        const key = `${sample.className}|${sample.subject}|${sample.chapterTitle.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        const month = ((currentMonth - 1 + sample.offsetMonthsFromNow) % 12) + 1;
        await createMasterSyllabusEntry({
          className: sample.className,
          subject: sample.subject,
          chapterNumber: sample.chapterNumber,
          chapterTitle: sample.chapterTitle,
          topics: sample.topics,
          allottedMonth: month,
          academicYear: '2026-27',
        });
        createdCount += 1;
      }
      await refresh();
      setFeedback(
        createdCount > 0
          ? `Added ${createdCount} sample Class 10 chapters across allotted months.`
          : 'Sample Class 10 chapters are already present.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not seed sample syllabus.');
    } finally {
      setSeeding(false);
    }
  };

  const filtered = useMemo(() => {
    return entries
      .filter((e) => filterClass === 'All' || e.className === filterClass)
      .filter((e) => filterSubject === 'All' || e.subject === filterSubject)
      .filter((e) => filterMonth === 'All' || String(e.allottedMonth) === filterMonth)
      .sort(
        (a, b) =>
          getAcademicMonthOrder(a.allottedMonth) - getAcademicMonthOrder(b.allottedMonth) ||
          a.className.localeCompare(b.className) ||
          a.subject.localeCompare(b.subject) ||
          a.chapterNumber - b.chapterNumber
      );
  }, [entries, filterClass, filterMonth, filterSubject]);

  const thisMonthCount = useMemo(
    () => entries.filter((e) => e.allottedMonth === currentMonth).length,
    [entries, currentMonth]
  );

  return (
    <div className="space-y-5">
      {/* Header / Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-emerald-800">
            <BookOpenCheck className="w-5 h-5 shrink-0" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
              {isOr ? 'ମାଷ୍ଟର ସିଲାବସ୍ (ଡେଭଲପର୍ ସିଙ୍କ୍)' : 'Master Syllabus Schedule'}
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {isOr
              ? 'ଏଠାରେ ଶ୍ରେଣୀ, ବିଷୟ ଓ ନିର୍ଦ୍ଧାରିତ ମାସ ଅନୁସାରେ ଅଧ୍ୟାୟ ଯୋଡନ୍ତୁ। ଏହା ସ୍ୱୟଂଚାଳିତ ଭାବେ ଛାତ୍ରମାନଙ୍କ ଟ୍ୟାବ୍ ଓ ଦୈନିକ ଟେଷ୍ଟ୍ ସହ ସିଙ୍କ୍ ହେବ।'
              : 'Publish class-wise and subject-wise chapters mapped to their allotted completion month. The Student Module syncs directly from this schedule for pacing and daily tests.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {getMonthLabel(currentMonth, lang)} Active
            </p>
            <p className="text-lg font-extrabold text-slate-950 font-mono tabular-nums leading-tight">
              {thisMonthCount}{' '}
              <span className="text-xs font-semibold text-slate-500">/ {entries.length} total</span>
            </p>
          </div>

          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedSamples()}
            className="min-h-[42px] rounded-xl border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isOr ? 'ନମୁନା ସିଲାବସ୍ ଯୋଡନ୍ତୁ' : 'Seed Sample Class 10 Schedule'}</span>
          </button>
        </div>
      </section>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h4 className="text-sm font-extrabold text-slate-950">
            {editingId
              ? isOr
                ? 'ଅଧ୍ୟାୟ ସମ୍ପାଦନା କରନ୍ତୁ'
                : 'Edit Master Syllabus Chapter'
              : isOr
                ? 'ନୂଆ ଅଧ୍ୟାୟ ଯୋଡନ୍ତୁ'
                : 'Add Master Syllabus Chapter'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 inline-flex items-center gap-2 w-full"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <label className="lg:col-span-2 space-y-1">
            <span className="text-xs font-bold text-slate-700">{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</span>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-950"
            >
              {SYLLABUS_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="lg:col-span-3 space-y-1">
            <span className="text-xs font-bold text-slate-700">{isOr ? 'ବିଷୟ' : 'Subject'}</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-950"
            >
              {SYLLABUS_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="lg:col-span-2 space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {isOr ? 'ଅଧ୍ୟାୟ ନଂ' : 'Chapter #'}
            </span>
            <input
              type="number"
              min={1}
              max={200}
              value={chapterNumber}
              onChange={(e) =>
                setChapterNumber(Math.max(1, Math.min(200, Number(e.target.value) || 1)))
              }
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono font-bold text-slate-950 tabular-nums"
              required
            />
          </label>

          <label className="lg:col-span-3 space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {isOr ? 'ନିର୍ଦ୍ଧାରିତ ମାସ' : 'Allotted Month'}
            </span>
            <select
              value={allottedMonth}
              onChange={(e) => setAllottedMonth(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-950"
            >
              {MONTHS_META.map((m) => (
                <option key={m.num} value={m.num}>
                  {isOr ? m.or : m.en}
                  {m.num === currentMonth ? ' (Current Month)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="lg:col-span-2 space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {isOr ? 'ଶିକ୍ଷାବର୍ଷ' : 'Academic Year'}
            </span>
            <input
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="2026-27"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono text-slate-950"
            />
          </label>

          <label className="sm:col-span-2 lg:col-span-5 space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {isOr ? 'ଅଧ୍ୟାୟର ନାମ' : 'Chapter Title'}
            </span>
            <input
              type="text"
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder={
                isOr ? 'ଉଦା: ଆଲୋକ - ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ' : 'e.g., Light - Reflection & Refraction'
              }
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-950"
              required
            />
          </label>

          <label className="sm:col-span-2 lg:col-span-5 space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {isOr ? 'ମୁଖ୍ୟ ବିଷୟବସ୍ତୁ (ଇଚ୍ଛାଧୀନ)' : 'Key Topics (comma-separated, optional)'}
            </span>
            <input
              type="text"
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder={isOr ? 'ଉଦା: ଦର୍ପଣ, ପ୍ରତିବିମ୍ବ, ସୂତ୍ର' : 'e.g., spherical mirrors, lens formula'}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[42px] rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-white px-4 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : editingId ? (
                <Pencil className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{editingId ? 'Update' : isOr ? 'ଯୋଡନ୍ତୁ' : 'Publish'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filters & Published Chapters List */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-emerald-800" />
            <h4 className="text-sm font-extrabold text-slate-950">
              {isOr ? 'ପ୍ରକାଶିତ ସିଲାବସ୍ ତାଲିକା' : 'Published Master Chapters'} ({filtered.length})
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by class"
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
            >
              <option value="All">All Classes</option>
              {SYLLABUS_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by subject"
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
            >
              <option value="All">All Subjects</option>
              {SYLLABUS_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by allotted month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
            >
              <option value="All">All Months</option>
              {MONTHS_META.map((m) => (
                <option key={m.num} value={String(m.num)}>
                  {isOr ? m.or : m.en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
            <span>Loading Master Syllabus...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800">
              No syllabus chapters match the current filter.
            </p>
            <p className="text-xs text-slate-500">
              Add chapters above or click &ldquo;Seed Sample Class 10 Schedule&rdquo; to populate an
              initial academic schedule.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Chapter</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 text-xs sm:text-sm">
                {filtered.map((entry) => {
                  const isCurrent = entry.allottedMonth === currentMonth;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-900">
                        <span className={isCurrent ? 'text-emerald-800 font-extrabold' : ''}>
                          {getMonthLabel(entry.allottedMonth, lang)}
                        </span>
                        {isCurrent && (
                          <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Now
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-800">
                        {entry.className}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">{entry.subject}</td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <p className="font-bold text-slate-950">
                          <span className="font-mono text-slate-500 mr-1.5 tabular-nums">
                            Ch {entry.chapterNumber}.
                          </span>
                          {entry.chapterTitle}
                        </p>
                        {entry.topics && (
                          <p className="text-xs text-slate-500 truncate max-w-md">{entry.topics}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(entry)}
                            className="p-2 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
                            aria-label={`Edit ${entry.chapterTitle}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(entry.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            aria-label={`Delete ${entry.chapterTitle}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
