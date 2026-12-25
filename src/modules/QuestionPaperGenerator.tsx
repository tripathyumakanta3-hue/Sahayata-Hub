import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Loader2,
  Printer,
  CheckSquare,
  BookOpen,
  Share2,
  HardDriveDownload,
  Trash2,
} from 'lucide-react';
import type { Language, QuestionPaperResult } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import {
  buildWhatsAppShareUrl,
  deleteOfflineMaterial,
  formatQuestionPaperForWhatsApp,
  listOfflineMaterials,
  saveOfflineMaterial,
  type OfflineMaterialRecord,
} from '../utils/offlineMaterialsDb';
import { useAuthRbac } from '../context/AuthRbacContext';
import { subscribeVaultIndexUpdates } from '../utils/vaultIndexSync';
import { NumberedChapterTopicsList } from '../components/knowledge/NumberedChapterTopicsList';
import {
  cleanTopicList,
  filterRealChapters,
  formatNumberedChapterOption,
} from '../utils/chapterDisplay';

interface VaultChapterSummary {
  indexKey: string;
  className: string;
  subject: string;
  chapterName: string;
  chapterNumber?: number;
  chapter_number?: number;
  chapter_title?: string;
  chunkCount: number;
  topics: string[];
  pageRange?: string;
  ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
  isPartial?: boolean;
  locked?: boolean;
  topicsIndexed?: boolean;
  resources?: Array<{
    id: string;
    title: string;
    type: string;
    url: string;
    role: string;
    aiContext: boolean;
  }>;
}

interface QuestionPaperGeneratorProps {
  lang: Language;
}

function distributeMarksProportionally(targetMarks: number) {
  const safeTarget = Math.max(1, Math.min(200, Math.round(targetMarks)));
  const longMarks = 5;
  const shortMarks = 2;
  const fillMarks = 1;
  const mcqMarks = 1;

  const longCount = safeTarget >= 15 ? Math.min(20, Math.floor((safeTarget * 0.3) / longMarks)) : 0;
  const shortCount = safeTarget >= 8 ? Math.min(30, Math.floor((safeTarget * 0.25) / shortMarks)) : 0;
  const remaining = Math.max(0, safeTarget - longCount * longMarks - shortCount * shortMarks);
  const mcqCount = Math.ceil(remaining / 2);
  const fillCount = Math.floor(remaining / 2);

  return {
    mcqCount,
    mcqMarks,
    fillCount,
    fillMarks,
    shortCount,
    shortMarks,
    longCount,
    longMarks,
  };
}

export function QuestionPaperGenerator({ lang }: QuestionPaperGeneratorProps) {
  const isOr = lang === 'or';
  const { schoolConfig } = useAuthRbac();

  // Form state (strictly bound to live school config & Knowledge Engine Vault)
  const [schoolName, setSchoolName] = useState(
    () => schoolConfig?.nameEn || 'School Sahayak'
  );
  const [examTitle, setExamTitle] = useState('');
  const [vaultLoading, setVaultLoading] = useState(true);
  const [vaultChapters, setVaultChapters] = useState<VaultChapterSummary[]>([]);
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [outputLang, setOutputLang] = useState<Language>(lang);
  const [duration, setDuration] = useState('1 Hour 30 Minutes');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Standard' | 'Challenging'>('Standard');

  useEffect(() => {
    setOutputLang(lang);
  }, [lang]);

  useEffect(() => {
    if (schoolConfig?.nameEn && schoolName === 'School Sahayak') {
      setSchoolName(schoolConfig.nameEn);
    }
  }, [schoolConfig?.nameEn, schoolName]);

  const loadVaultChapters = useCallback(async (isInitial = false) => {
    if (isInitial) setVaultLoading(true);
    try {
      const res = await fetch('/api/practice/vault-chapters');
      const data: { chapters?: VaultChapterSummary[] } = res.ok
        ? await res.json()
        : { chapters: [] };
      const list = Array.isArray(data.chapters) ? data.chapters : [];
      setVaultChapters(list);
      if (list.length > 0) {
        setGrade((prevGrade) => {
          const validGrade = list.some((c) => c.className === prevGrade)
            ? prevGrade
            : list[0].className;
          const gradeRows = list.filter((c) => c.className === validGrade);
          setSubject((prevSubj) => {
            const validSubj = gradeRows.some((c) => c.subject === prevSubj)
              ? prevSubj
              : gradeRows[0]?.subject ?? '';
            const subjRows = gradeRows.filter((c) => c.subject === validSubj);
            setChapter((prevCh) =>
              subjRows.some((c) => c.chapterName === prevCh)
                ? prevCh
                : subjRows[0]?.chapterName ?? ''
            );
            return validSubj;
          });
          return validGrade;
        });
      } else {
        setGrade('');
        setSubject('');
        setChapter('');
      }
    } catch {
      if (isInitial) setVaultChapters([]);
    } finally {
      if (isInitial) setVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVaultChapters(true);
    return subscribeVaultIndexUpdates(() => {
      void loadVaultChapters(false);
    });
  }, [loadVaultChapters]);

  const hasIndexingChapter = useMemo(
    () => vaultChapters.some((c) => c.ingestionStatus === 'INDEXING'),
    [vaultChapters]
  );

  useEffect(() => {
    if (!hasIndexingChapter) return;
    const timer = window.setInterval(() => {
      void loadVaultChapters(false);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasIndexingChapter, loadVaultChapters]);

  const indexedClasses = useMemo(
    () =>
      Array.from(new Set(vaultChapters.map((c) => c.className))).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      ),
    [vaultChapters]
  );
  const indexedSubjects = useMemo(
    () =>
      Array.from(
        new Set(
          vaultChapters.filter((c) => c.className === grade).map((c) => c.subject)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [vaultChapters, grade]
  );
  const indexedChapters = useMemo(
    () =>
      filterRealChapters(
        vaultChapters.filter((c) => c.className === grade && c.subject === subject),
        subject
      ),
    [vaultChapters, grade, subject]
  );
  const selectedChapterObj = useMemo(
    () => indexedChapters.find((c) => c.chapterName === chapter) ?? null,
    [indexedChapters, chapter]
  );
  const availableTopics = useMemo(
    () => cleanTopicList(selectedChapterObj?.topics),
    [selectedChapterObj]
  );

  // Question distribution
  const [mcqCount, setMcqCount] = useState(5);
  const [mcqMarks, setMcqMarks] = useState(1);
  const [fillCount, setFillCount] = useState(5);
  const [fillMarks, setFillMarks] = useState(1);
  const [shortCount, setShortCount] = useState(5);
  const [shortMarks, setShortMarks] = useState(2);
  const [longCount, setLongCount] = useState(2);
  const [longMarks, setLongMarks] = useState(5);

  const [includeAnswerKeyInPrint, setIncludeAnswerKeyInPrint] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [paper, setPaper] = useState<QuestionPaperResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customMarksTarget, setCustomMarksTarget] = useState<number>(30);
  const [offlineSavedNotice, setOfflineSavedNotice] = useState(false);
  const [offlinePapers, setOfflinePapers] = useState<OfflineMaterialRecord<QuestionPaperResult>[]>([]);

  useEffect(() => {
    void listOfflineMaterials<QuestionPaperResult>('question_paper').then((items) => {
      setOfflinePapers(items);
    });
  }, []);

  const totalMarks = useMemo(
    () =>
      mcqCount * mcqMarks +
      fillCount * fillMarks +
      shortCount * shortMarks +
      longCount * longMarks,
    [mcqCount, mcqMarks, fillCount, fillMarks, shortCount, shortMarks, longCount, longMarks]
  );

  const applyCustomMarksTarget = (nextMarks: number) => {
    const safe = Math.max(1, Math.min(200, Math.round(nextMarks)));
    setCustomMarksTarget(safe);
    const dist = distributeMarksProportionally(safe);
    setMcqCount(dist.mcqCount);
    setMcqMarks(dist.mcqMarks);
    setFillCount(dist.fillCount);
    setFillMarks(dist.fillMarks);
    setShortCount(dist.shortCount);
    setShortMarks(dist.shortMarks);
    setLongCount(dist.longCount);
    setLongMarks(dist.longMarks);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chapter.trim() || totalMarks <= 0) return;

    setGenerating(true);
    setError(null);

    try {
      const resp = await fetch('/api/learner/question-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolName: schoolName.trim() || schoolConfig?.nameEn || 'School Sahayak',
          examTitle: examTitle.trim() || 'Examination Paper',
          grade,
          subject,
          chapter: chapter.trim(),
          topic: selectedTopic.trim(),
          duration: duration.trim() || '1 Hour 30 Minutes',
          difficulty,
          totalMarks,
          resourceLinks: (selectedChapterObj?.resources ?? [])
            .filter((r) => r.aiContext || selectedChapterObj?.resources?.length)
            .slice(0, 12)
            .map((r) => ({ title: r.title, type: r.type, url: r.url })),
          distribution: {
            mcqCount,
            mcqMarks,
            fillCount,
            fillMarks,
            shortCount,
            shortMarks,
            longCount,
            longMarks,
          },
          lang: outputLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate question paper.');
      }
      const generatedPaper = data as QuestionPaperResult;
      setPaper(generatedPaper);
      const recordId = `qp_${Date.now()}_${generatedPaper.subject.replace(/\s+/g, '_').toLowerCase()}`;
      const saved = await saveOfflineMaterial<QuestionPaperResult>({
        id: recordId,
        kind: 'question_paper',
        title: `${generatedPaper.examTitle} (${generatedPaper.totalMarks}M)`,
        subtitle: `${generatedPaper.grade} · ${generatedPaper.subject} · ${generatedPaper.chapter}`,
        payload: generatedPaper,
      });
      if (saved) {
        setOfflineSavedNotice(true);
        window.setTimeout(() => setOfflineSavedNotice(false), 3500);
        const updated = await listOfflineMaterials<QuestionPaperResult>('question_paper');
        setOfflinePapers(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate question paper.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteOfflinePaper = async (id: string) => {
    await deleteOfflineMaterial(id);
    setOfflinePapers((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePrintPdf = () => {
    window.print();
  };

  // Continuous numbering across sections
  const sectionOffsets = useMemo(() => {
    if (!paper) return { mcq: 1, fill: 1, short: 1, long: 1 };
    const mcqStart = 1;
    const fillStart = mcqStart + paper.mcqs.length;
    const shortStart = fillStart + paper.fillBlanks.length;
    const longStart = shortStart + paper.shortAnswers.length;
    return { mcq: mcqStart, fill: fillStart, short: shortStart, long: longStart };
  }, [paper]);

  const paperSpeechSummary = useMemo(() => {
    if (!paper) return '';
    const intro = isOr
      ? `${paper.schoolName}, ${paper.examTitle}। ଶ୍ରେଣୀ: ${paper.grade}, ବିଷୟ: ${paper.subject}, ଅଧ୍ୟାୟ: ${paper.chapter}। ମୋଟ ନମ୍ବର: ${paper.totalMarks}, ସମୟ: ${paper.duration}।`
      : `${paper.schoolName}, ${paper.examTitle}. ${paper.grade}, ${paper.subject}, Chapter: ${paper.chapter}. Full marks: ${paper.totalMarks}, Time: ${paper.duration}.`;
    const sampleQs = [
      ...paper.mcqs.slice(0, 3).map((q) => q.question),
      ...paper.shortAnswers.slice(0, 2).map((q) => q.question),
    ].join(' ');
    return `${intro} ${sampleQs}`;
  }, [paper, isOr]);

  const whatsappShareHref = useMemo(() => {
    if (!paper) return '#';
    return buildWhatsAppShareUrl(
      formatQuestionPaperForWhatsApp(paper, includeAnswerKeyInPrint, outputLang === 'or')
    );
  }, [paper, includeAnswerKeyInPrint, outputLang]);

  return (
    <div className="space-y-6">
      {/* CONFIGURATION PANEL (Hidden when printing) */}
      <form
        onSubmit={handleGenerate}
        className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-6 h-6 text-emerald-800 shrink-0" />
              <span>
                {isOr
                  ? 'ପ୍ରଶ୍ନପତ୍ର ନିର୍ମାତା (Printable A4 PDF)'
                  : 'Question Paper Generator (Printable A4 PDF)'}
              </span>
            </h2>
            <p className="text-sm text-slate-600">
              {isOr
                ? 'ଶ୍ରେଣୀ, ବିଷୟ, ଅଧ୍ୟାୟ ଓ ନମ୍ବର ବିଭାଜନ ବାଛି ଉତ୍ତର ସୂଚୀ (Answer Key) ସହ ପ୍ରିଣ୍ଟ ଯୋଗ୍ୟ ବିଦ୍ୟାଳୟ ପ୍ରଶ୍ନପତ୍ର ତିଆରି କରନ୍ତୁ।'
                : 'Generate a formal, print-ready A4 school exam paper with a separate Answer Key & Marking Scheme.'}
            </p>
          </div>

          {/* Custom Exam Marks Free-Text + Slider Control (replaces fixed 20/30/50/80 presets) */}
          <div className="w-full sm:w-80 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="qp-custom-marks"
                className="text-xs font-bold text-emerald-950"
              >
                {isOr ? 'କଷ୍ଟମ୍ ମୋଟ ନମ୍ବର (1–200):' : 'Custom Total Marks (1–200):'}
              </label>
              <input
                id="qp-custom-marks"
                type="number"
                min={1}
                max={200}
                value={customMarksTarget}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  applyCustomMarksTarget(val);
                }}
                aria-label="Custom total exam marks"
                className="w-20 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-center text-sm font-mono-tabular font-extrabold text-emerald-950 focus:border-emerald-700 focus:outline-none min-h-[34px]"
              />
            </div>
            <input
              type="range"
              min={5}
              max={150}
              step={1}
              value={Math.min(150, Math.max(5, customMarksTarget))}
              onChange={(e) => applyCustomMarksTarget(Number(e.target.value))}
              aria-label="Custom marks slider"
              className="w-full accent-emerald-800 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-900">
              <span>{isOr ? 'ସ୍ୱୟଂ ବିଭାଜିତ' : 'Auto-distributed'}</span>
              <span className="font-mono-tabular">
                {isOr ? `ମୋଟ: ${totalMarks}` : `Active Total: ${totalMarks}M`}
              </span>
            </div>
          </div>
        </div>

        {/* School & Exam Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ (School Name)' : 'School Name'}
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm sm:text-base text-slate-900 min-h-[46px]"
              required
            />
          </div>

          <div className="sm:col-span-6">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ପରୀକ୍ଷାର ନାମ (Exam Title)' : 'Examination Title'}
            </label>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder={isOr ? 'ଯଥା: ଅର୍ଦ୍ଧବାର୍ଷିକ ପରୀକ୍ଷା' : 'e.g., Half-Yearly Examination'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm sm:text-base text-slate-900 min-h-[46px]"
              required
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
            </label>
            <select
              value={grade}
              disabled={vaultLoading || indexedClasses.length === 0}
              onChange={(e) => {
                const nextGrade = e.target.value;
                setGrade(nextGrade);
                const firstSubj =
                  vaultChapters.find((c) => c.className === nextGrade)?.subject ?? '';
                setSubject(firstSubj);
                const firstCh =
                  vaultChapters.find(
                    (c) => c.className === nextGrade && c.subject === firstSubj
                  )?.chapterName ?? '';
                setChapter(firstCh);
                setSelectedTopic('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2.5 text-sm sm:text-base text-slate-900 min-h-[46px]"
            >
              {indexedClasses.length === 0 ? (
                <option value="">
                  {vaultLoading
                    ? isOr
                      ? 'ଲୋଡ୍ ହେଉଛି...'
                      : 'Loading vault...'
                    : isOr
                    ? 'ଭଲ୍ଟରେ ଶ୍ରେଣୀ ନାହିଁ'
                    : 'No indexed classes'}
                </option>
              ) : (
                indexedClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ବିଷୟ' : 'Subject'}
            </label>
            <select
              value={subject}
              disabled={vaultLoading || indexedSubjects.length === 0}
              onChange={(e) => {
                const nextSubj = e.target.value;
                setSubject(nextSubj);
                const firstCh =
                  vaultChapters.find(
                    (c) => c.className === grade && c.subject === nextSubj
                  )?.chapterName ?? '';
                setChapter(firstCh);
                setSelectedTopic('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2.5 text-sm sm:text-base text-slate-900 min-h-[46px]"
            >
              {indexedSubjects.length === 0 ? (
                <option value="">
                  {isOr ? 'ଗୁଗଲ୍ ସିଟ୍ CMS ରେ ବିଷୟ ନାହିଁ' : 'No synced subjects'}
                </option>
              ) : (
                indexedSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ଅଧ୍ୟାୟ (ଗୁଗଲ୍ ସିଟ୍ CMS)' : 'Chapter (Google Sheet CMS)'}
            </label>
            <select
              value={chapter}
              disabled={vaultLoading || indexedChapters.length === 0}
              onChange={(e) => {
                setChapter(e.target.value);
                setSelectedTopic('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 px-3.5 py-2.5 text-sm sm:text-base text-slate-900 min-h-[46px] font-odia"
              required
            >
              {indexedChapters.length === 0 ? (
                <option value="">
                  {isOr
                    ? 'ଗୁଗଲ୍ ସିଟ୍ CMS ରେ କୌଣସି ଅଧ୍ୟାୟ ନାହିଁ'
                    : 'No chapters linked yet — add syllabus resources in Digital Library / TLM'}
                </option>
              ) : (
                indexedChapters.map((ch, idx) => (
                  <option key={ch.indexKey} value={ch.chapterName}>
                    {formatNumberedChapterOption(
                      ch.chapter_number ?? ch.chapterNumber,
                      ch.chapter_title || ch.chapterName,
                      idx
                    )}
                  </option>
                ))
              )}
            </select>
            {selectedChapterObj?.resources && selectedChapterObj.resources.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedChapterObj.resources.slice(0, 6).map((res, rIdx) => (
                  <span
                    key={`${res.url || res.title}-${rIdx}`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900"
                    title={res.url || res.title}
                  >
                    <span className="font-bold uppercase text-[10px] text-emerald-700">{res.type}</span>
                    <span className="max-w-[140px] truncate">{res.title}</span>
                  </span>
                ))}
                {selectedChapterObj.resources.length > 6 && (
                  <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    +{selectedChapterObj.resources.length - 6} more
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ସମୟ (Duration)' : 'Duration'}
            </label>
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="1 Hr 30 Min"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[46px]"
              required
            />
          </div>

          {/* Topic Selection for Targeted Assessment */}
          <div className="sm:col-span-7">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ବିଷୟବସ୍ତୁ / ଟପିକ୍ (Topic - ଇଚ୍ଛାଧୀନ)' : 'Focus Topic (Optional)'}
            </label>
            {availableTopics.length > 0 ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={availableTopics.includes(selectedTopic) ? selectedTopic : ''}
                  onChange={(e) => setSelectedTopic(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[46px] font-odia"
                >
                  <option value="">
                    {isOr ? 'ସମସ୍ତ ଟପିକ୍ (ସମ୍ପୂର୍ଣ୍ଣ ଅଧ୍ୟାୟ)' : 'All Topics (Full Chapter)'}
                  </option>
                  {availableTopics.map((topicItem) => (
                    <option key={topicItem} value={topicItem}>
                      {topicItem}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={selectedTopic}
                  onChange={(e) => setSelectedTopic(e.target.value)}
                  placeholder={isOr ? 'କିମ୍ବା ନିଜେ ଟପିକ୍ ଲେଖନ୍ତୁ...' : 'Or type custom topic...'}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[46px]"
                />
              </div>
            ) : (
              <input
                type="text"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଯଥା: ପ୍ରତିଫଳନ ନିୟମ / ସମୀକରଣ ସମାଧାନ (ଖਾਲੀ ରହିଲେ ସମ୍ପୂର୍ଣ୍ଣ ଅଧ୍ୟାୟ)'
                    : 'e.g., Laws of Reflection / Quadratic Formula (leave blank for full chapter)'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[46px]"
              />
            )}
          </div>

          {/* Output Language Selector */}
          <div className="sm:col-span-5">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ଆଉଟପୁଟ୍ ଭାଷା (Output Language)' : 'Output Language'}
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 min-h-[46px]">
              {(
                [
                  { id: 'or', label: 'ଓଡ଼ିଆ' },
                  { id: 'en', label: 'English' },
                  { id: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((opt) => {
                const active = outputLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOutputLang(opt.id)}
                    className={`rounded-lg px-2 py-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-slate-950'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {grade && subject && indexedChapters.length > 0 && (
            <div className="sm:col-span-12">
              <NumberedChapterTopicsList
                chapters={indexedChapters.map((ch, idx) => ({
                  id: ch.chapterName,
                  chapterNumber: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                  chapter_number: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                  chapter_title: ch.chapter_title || ch.chapterName,
                  titleEn: ch.chapter_title || ch.chapterName,
                  titleOr: ch.chapter_title || ch.chapterName,
                  topics: cleanTopicList(ch.topics),
                  pageRange: ch.pageRange,
                  ingestionStatus: ch.ingestionStatus,
                  isPartial: ch.isPartial,
                  locked: ch.locked,
                  topicsIndexed: ch.topicsIndexed,
                }))}
                isOr={isOr}
                heading={
                  isOr
                    ? `${grade} · ${subject} — ଅଧ୍ୟାୟ ଓ ଟପିକ୍ ତାଲିକା (${indexedChapters.length})`
                    : `${grade} · ${subject} — Chapters & Topics (${indexedChapters.length})`
                }
                selectedChapterId={chapter}
                selectedTopic={selectedTopic}
                onSelectChapter={(ch) => {
                  setChapter(ch.id);
                  setSelectedTopic('');
                }}
                onSelectTopic={(ch, topic) => {
                  setChapter(ch.id);
                  setSelectedTopic(topic);
                }}
                maxHeightClass="max-h-60"
                compact
              />
            </div>
          )}

          <div className="sm:col-span-12">
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {isOr ? 'ପ୍ରଶ୍ନର କଠିନତା ସ୍ତର (Difficulty Level)' : 'Difficulty Level'}
            </label>
            <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'Easy', en: 'Easy (Foundational)', or: 'ସହଜ (ମୌଳିକ)' },
                  { id: 'Standard', en: 'Standard (Board Level)', or: 'ମଧ୍ୟମ (ବୋର୍ଡ ସ୍ତର)' },
                  { id: 'Challenging', en: 'Challenging (HOTS)', or: 'କଠିନ (ଉଚ୍ଚ ସ୍ତର)' },
                ] as const
              ).map((level) => {
                const active = difficulty === level.id;
                return (
                  <button
                    key={level.id}
                    type="button"
                    onClick={() => setDifficulty(level.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                      active
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {isOr ? level.or : level.en}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Question Distribution Table */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {isOr
                ? 'ପ୍ରଶ୍ନ ବିଭାଜନ ଓ ନମ୍ବର (Question Distribution)'
                : 'Question Distribution & Marks Allocation'}
            </h3>
            <span className="text-base font-mono-tabular font-bold text-emerald-900">
              {isOr ? 'ମୋଟ ନମ୍ବର:' : 'Total Full Marks:'} {totalMarks}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: isOr ? 'ବହୁବିକଳ୍ପ (MCQs)' : 'Section A · MCQs',
                count: mcqCount,
                setCount: setMcqCount,
                marks: mcqMarks,
                setMarks: setMcqMarks,
                maxCount: 60,
              },
              {
                label: isOr ? 'ଶୂନ୍ୟସ୍ଥାନ ପୂରଣ (Fill Blanks)' : 'Section B · Fill in Blanks',
                count: fillCount,
                setCount: setFillCount,
                marks: fillMarks,
                setMarks: setFillMarks,
                maxCount: 60,
              },
              {
                label: isOr ? 'ସଂକ୍ଷିପ୍ତ ଉତ୍ତର (Short Ans)' : 'Section C · Short Answer',
                count: shortCount,
                setCount: setShortCount,
                marks: shortMarks,
                setMarks: setShortMarks,
                maxCount: 40,
              },
              {
                label: isOr ? 'ଦୀର୍ଘ ଉତ୍ତର (Long Ans)' : 'Section D · Long Answer',
                count: longCount,
                setCount: setLongCount,
                marks: longMarks,
                setMarks: setLongMarks,
                maxCount: 25,
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-bold text-slate-900">{item.label}</p>
                  <span className="text-xs font-mono-tabular font-bold text-emerald-800">
                    = {item.count * item.marks}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {isOr ? 'ସଂଖ୍ୟା' : 'Questions'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={item.maxCount}
                      value={item.count}
                      onChange={(e) =>
                        item.setCount(
                          Math.max(0, Math.min(item.maxCount, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono-tabular font-bold min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {isOr ? 'ନମ୍ବର/ପ୍ରଶ୍ନ' : 'Marks/Q'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={item.marks}
                      onChange={(e) =>
                        item.setMarks(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono-tabular font-bold min-h-[38px]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={generating || totalMarks <= 0 || !chapter.trim() || vaultChapters.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed min-h-[52px]"
          >
            {generating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>
                  {isOr
                    ? 'ପ୍ରଶ୍ନପତ୍ର ଓ ଉତ୍ତର ସୂଚୀ ପ୍ରସ୍ତୁତ ହେଉଛି...'
                    : 'Generating Question Paper & Answer Key...'}
                </span>
              </>
            ) : (
              <>
                <FileText className="w-5 h-5" />
                <span>
                  {isOr ? 'ପ୍ରଶ୍ନପତ୍ର ତିଆରି କରନ୍ତୁ' : 'Generate Question Paper'}
                </span>
              </>
            )}
          </button>

          {paper && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={includeAnswerKeyInPrint}
                  onChange={(e) => setIncludeAnswerKeyInPrint(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-800 cursor-pointer"
                />
                <span>
                  {isOr ? 'ପ୍ରିଣ୍ଟରେ ଉତ୍ତର ସୂଚୀ ଯୋଡ଼ନ୍ତୁ' : 'Include Answer Key in Print'}
                </span>
              </label>

              <ReadAloudButton text={paperSpeechSummary} lang={outputLang} />

              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap min-h-[48px]"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap min-h-[48px]"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ପ୍ରିଣ୍ଟ / PDF ସେଭ୍ କରନ୍ତୁ' : 'Print / Save as PDF'}</span>
              </button>
            </div>
          )}
        </div>

        {offlineSavedNotice && (
          <div
            role="status"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900"
          >
            <HardDriveDownload className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ଅଫଲାଇନ୍ ଷ୍ଟୋରେଜ୍ (IndexedDB) ରେ ସେଭ୍ ହେଲା'
                : 'Saved offline locally (IndexedDB) for instant access anytime.'}
            </span>
          </div>
        )}

        {offlinePapers.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <HardDriveDownload className="w-3.5 h-3.5 text-emerald-800" />
              <span>
                {isOr
                  ? `ଅଫଲାଇନ୍ ସେଭ୍ ପ୍ରଶ୍ନପତ୍ର (${offlinePapers.length})`
                  : `Saved Offline Papers (${offlinePapers.length})`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {offlinePapers.slice(0, 6).map((rec) => (
                <div
                  key={rec.id}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPaper(rec.payload);
                      setCustomMarksTarget(rec.payload.totalMarks);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer truncate max-w-[220px]"
                  >
                    {rec.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteOfflinePaper(rec.id)}
                    aria-label="Delete offline paper"
                    className="px-2 py-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer border-l border-slate-200"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900"
          >
            {error}
          </div>
        )}
      </form>

      {/* PRINTABLE A4 QUESTION PAPER SHEET */}
      {paper ? (
        <article className="print-paper-sheet rounded-2xl border border-slate-300 bg-white p-6 sm:p-10 shadow-sm space-y-8 text-slate-950">
          {/* Official School Examination Header */}
          <header className="border-b-2 border-slate-900 pb-4 space-y-3">
            <div className="text-center space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight uppercase text-slate-950">
                {paper.schoolName}
              </h1>
              <p className="text-base sm:text-lg font-bold text-slate-800">{paper.examTitle}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-4 border-t border-b border-slate-400 py-2.5 text-sm">
              <div>
                <span className="font-bold">{isOr ? 'ଶ୍ରେଣୀ:' : 'Class:'}</span> {paper.grade}
              </div>
              <div>
                <span className="font-bold">{isOr ? 'ବିଷୟ:' : 'Subject:'}</span> {paper.subject}
              </div>
              <div>
                <span className="font-bold">{isOr ? 'ସମୟ:' : 'Time:'}</span> {paper.duration}
              </div>
              <div className="sm:text-right font-mono-tabular">
                <span className="font-sans font-bold">
                  {isOr ? 'ପୂର୍ଣ୍ଣ ନମ୍ବର:' : 'Full Marks:'}
                </span>{' '}
                {paper.totalMarks}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-700">
              <p>
                <span className="font-bold text-slate-900">
                  {isOr ? 'ଅଧ୍ୟାୟ / ବିଷୟବସ୍ତୁ:' : 'Chapter / Topic:'}
                </span>{' '}
                {paper.chapter}
              </p>
              <p className="font-mono-tabular text-slate-600">
                {isOr ? 'ନାମ: ______________________  ରୋଲ୍ ନଂ: _______' : 'Name: ______________________   Roll No.: _______'}
              </p>
            </div>

            {paper.instructions.length > 0 && (
              <div className="pt-1 text-xs sm:text-sm">
                <p className="font-bold text-slate-900 mb-1">
                  {isOr ? 'ସାଧାରଣ ନିର୍ଦ୍ଦେଶାବଳୀ (General Instructions):' : 'General Instructions:'}
                </p>
                <ol className="list-decimal pl-5 space-y-0.5 text-slate-800">
                  {paper.instructions.map((inst, idx) => (
                    <li key={idx}>{inst}</li>
                  ))}
                </ol>
              </div>
            )}
          </header>

          {/* SECTION A: MCQs */}
          {paper.mcqs.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ବିଭାଗ - କ: ବହୁବିକଳ୍ପ ପ୍ରଶ୍ନ (Multiple Choice Questions)'
                    : 'Section A — Multiple Choice Questions'}
                </h2>
                <span className="text-sm font-mono-tabular font-bold text-slate-800">
                  [{paper.mcqs.length} × {paper.marksPerQuestion.mcq} ={' '}
                  {paper.mcqs.length * paper.marksPerQuestion.mcq}]
                </span>
              </div>

              <div className="space-y-4">
                {paper.mcqs.map((q, idx) => (
                  <div key={idx} className="print-avoid-break space-y-1.5">
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-sm sm:text-base font-semibold text-slate-950">
                        <span className="font-mono-tabular mr-2">
                          Q{sectionOffsets.mcq + idx}.
                        </span>
                        {q.question}
                      </p>
                      <span className="text-xs font-mono-tabular font-bold text-slate-700 shrink-0">
                        [{paper.marksPerQuestion.mcq}]
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pl-7 text-sm text-slate-800">
                      {q.options.map((opt, oIdx) => (
                        <p key={oIdx}>
                          <span className="font-mono-tabular font-semibold mr-1.5">
                            ({String.fromCharCode(65 + oIdx)})
                          </span>
                          {opt}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION B: Fill in the Blanks */}
          {paper.fillBlanks.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ବିଭାଗ - ଖ: ଶୂନ୍ୟସ୍ଥାନ ପୂରଣ କରନ୍ତୁ (Fill in the Blanks)'
                    : 'Section B — Fill in the Blanks'}
                </h2>
                <span className="text-sm font-mono-tabular font-bold text-slate-800">
                  [{paper.fillBlanks.length} × {paper.marksPerQuestion.fill} ={' '}
                  {paper.fillBlanks.length * paper.marksPerQuestion.fill}]
                </span>
              </div>

              <div className="space-y-2.5">
                {paper.fillBlanks.map((q, idx) => (
                  <div
                    key={idx}
                    className="print-avoid-break flex items-start justify-between gap-4 text-sm sm:text-base"
                  >
                    <p className="text-slate-950">
                      <span className="font-mono-tabular font-semibold mr-2">
                        Q{sectionOffsets.fill + idx}.
                      </span>
                      {q.question}
                    </p>
                    <span className="text-xs font-mono-tabular font-bold text-slate-700 shrink-0">
                      [{paper.marksPerQuestion.fill}]
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION C: Short Answer */}
          {paper.shortAnswers.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ବିଭାଗ - ଗ: ସଂକ୍ଷିପ୍ତ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ (Short Answer Questions)'
                    : 'Section C — Short Answer Questions'}
                </h2>
                <span className="text-sm font-mono-tabular font-bold text-slate-800">
                  [{paper.shortAnswers.length} × {paper.marksPerQuestion.short} ={' '}
                  {paper.shortAnswers.length * paper.marksPerQuestion.short}]
                </span>
              </div>

              <div className="space-y-3">
                {paper.shortAnswers.map((q, idx) => (
                  <div
                    key={idx}
                    className="print-avoid-break flex items-start justify-between gap-4 text-sm sm:text-base"
                  >
                    <p className="text-slate-950">
                      <span className="font-mono-tabular font-semibold mr-2">
                        Q{sectionOffsets.short + idx}.
                      </span>
                      {q.question}
                    </p>
                    <span className="text-xs font-mono-tabular font-bold text-slate-700 shrink-0">
                      [{paper.marksPerQuestion.short}]
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION D: Long Answer */}
          {paper.longAnswers.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ବିଭାଗ - ଘ: ଦୀର୍ଘ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ (Long Answer Questions)'
                    : 'Section D — Long Answer Questions'}
                </h2>
                <span className="text-sm font-mono-tabular font-bold text-slate-800">
                  [{paper.longAnswers.length} × {paper.marksPerQuestion.long} ={' '}
                  {paper.longAnswers.length * paper.marksPerQuestion.long}]
                </span>
              </div>

              <div className="space-y-3">
                {paper.longAnswers.map((q, idx) => (
                  <div
                    key={idx}
                    className="print-avoid-break flex items-start justify-between gap-4 text-sm sm:text-base"
                  >
                    <p className="text-slate-950">
                      <span className="font-mono-tabular font-semibold mr-2">
                        Q{sectionOffsets.long + idx}.
                      </span>
                      {q.question}
                    </p>
                    <span className="text-xs font-mono-tabular font-bold text-slate-700 shrink-0">
                      [{paper.marksPerQuestion.long}]
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="text-center text-xs font-semibold tracking-widest uppercase text-slate-500 pt-2">
            {isOr ? '— ପ୍ରଶ୍ନପତ୍ର ସମାପ୍ତ —' : '— End of Question Paper —'}
          </div>

          {/* SEPARATE ANSWER KEY & MARKING SCHEME (Starts on new page when printed) */}
          <section
            className={`print-page-break border-t-2 border-dashed border-slate-400 pt-8 space-y-6 ${
              includeAnswerKeyInPrint ? '' : 'no-print print:hidden'
            }`}
          >
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-950 flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-emerald-800 no-print print:hidden shrink-0" />
                  <span>
                    {isOr
                      ? 'ଉତ୍ତର ସୂଚୀ ଓ ମୂଲ୍ୟାଙ୍କନ ଯୋଜନା (Answer Key & Marking Scheme)'
                      : 'Answer Key & Marking Scheme (For Teacher Use)'}
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {paper.schoolName} · {paper.grade} · {paper.subject} · {paper.chapter}
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-slate-900">
                {paper.totalMarks} {isOr ? 'ନମ୍ବର' : 'Marks'}
              </span>
            </div>

            {paper.mcqs.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  {isOr ? 'ବିଭାଗ - କ (MCQs)' : 'Section A — MCQ Answers'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                  {paper.mcqs.map((q, idx) => (
                    <div
                      key={idx}
                      className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <p className="font-bold text-slate-950">
                        <span className="font-mono-tabular mr-1.5">
                          Q{sectionOffsets.mcq + idx}:
                        </span>
                        ({q.correctOptionLabel}) {q.answer}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{q.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {paper.fillBlanks.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  {isOr ? 'ବିଭାଗ - ଖ (ଶୂନ୍ୟସ୍ଥାନ)' : 'Section B — Fill in the Blanks'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  {paper.fillBlanks.map((q, idx) => (
                    <p key={idx} className="print-avoid-break text-slate-900">
                      <span className="font-mono-tabular font-bold mr-1.5">
                        Q{sectionOffsets.fill + idx}:
                      </span>
                      <span className="font-semibold">{q.answer}</span>
                    </p>
                  ))}
                </div>
              </div>
            )}

            {paper.shortAnswers.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  {isOr ? 'ବିଭାଗ - ଗ (ସଂକ୍ଷିପ୍ତ ଉତ୍ତର ମୂଲ୍ୟାଙ୍କନ)' : 'Section C — Short Answer Rubric'}
                </h3>
                <div className="space-y-3 text-sm">
                  {paper.shortAnswers.map((q, idx) => (
                    <div
                      key={idx}
                      className="print-avoid-break rounded-lg border border-slate-200 p-3 space-y-1.5"
                    >
                      <p className="font-bold text-slate-950">
                        <span className="font-mono-tabular mr-1.5">
                          Q{sectionOffsets.short + idx} [{paper.marksPerQuestion.short}]:
                        </span>
                        {q.modelAnswer}
                      </p>
                      <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                        {q.markingPoints.map((pt, pIdx) => (
                          <li key={pIdx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {paper.longAnswers.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  {isOr ? 'ବିଭାଗ - ଘ (ଦୀର୍ଘ ଉତ୍ତର ମୂଲ୍ୟାଙ୍କନ)' : 'Section D — Long Answer Rubric'}
                </h3>
                <div className="space-y-3 text-sm">
                  {paper.longAnswers.map((q, idx) => (
                    <div
                      key={idx}
                      className="print-avoid-break rounded-lg border border-slate-200 p-3 space-y-1.5"
                    >
                      <p className="font-bold text-slate-950">
                        <span className="font-mono-tabular mr-1.5">
                          Q{sectionOffsets.long + idx} [{paper.marksPerQuestion.long}]:
                        </span>
                        {q.modelAnswer}
                      </p>
                      <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                        {q.markingPoints.map((pt, pIdx) => (
                          <li key={pIdx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </article>
      ) : (
        <div className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-emerald-800 mx-auto" />
          <h3 className="text-lg font-bold text-slate-900">
            {isOr
              ? 'ପ୍ରିଣ୍ଟ ଯୋଗ୍ୟ A4 ପ୍ରଶ୍ନପତ୍ର ଏଠାରେ ଦେଖାଯିବ'
              : 'Your Printable A4 Question Paper Preview'}
          </h3>
          <p className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto">
            {isOr
              ? 'ଉପରେ ବିଦ୍ୟାଳୟ ନାମ, ଶ୍ରେଣୀ, ବିଷୟ ଓ ପ୍ରଶ୍ନ ବିଭାଜନ ବାଛି "ପ୍ରଶ୍ନପତ୍ର ତିଆରି କରନ୍ତୁ" ଦବାନ୍ତୁ — ତୁରନ୍ତ ସରକାରୀ ବିଦ୍ୟାଳୟ ଶୈଳୀରେ A4 ପ୍ରଶ୍ନପତ୍ର ଓ ଉତ୍ତର ସୂଚୀ ମିଳିବ।'
              : 'Configure your Class, Subject, Chapter, and Question Distribution above, then click Generate Question Paper to create an A4 print-ready exam paper with Answer Key & Marking Scheme.'}
          </p>
        </div>
      )}
    </div>
  );
}
