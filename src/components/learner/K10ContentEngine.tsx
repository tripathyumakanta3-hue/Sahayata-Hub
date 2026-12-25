import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Database,
  FileText,
  KeyRound,
  Layers,
  ListChecks,
  Loader2,
  Presentation,
  RefreshCw,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  K10AnswerKeyView,
  K10FlashcardsView,
  K10LessonPlanView,
  K10NotesView,
  K10QuestionPaperView,
  K10QuizView,
  K10SlidesView,
  type K10AnswerKeyContent,
  type K10ArtifactType,
  type K10FlashcardsContent,
  type K10LessonPlanContent,
  type K10Metadata,
  type K10NotesContent,
  type K10OutputLang,
  type K10QuestionPaperContent,
  type K10QuizContent,
  type K10Role,
  type K10SlidesContent,
} from './K10ArtifactViews';

interface K10ChapterItem {
  id: string;
  chapterNumber: number;
  titleEn: string;
  titleOr: string;
  topics: string[];
  vocabulary: Array<{ en: string; or: string }>;
  localExamples: string[];
  syllabusScope: string;
  source: 'syllabus' | 'indexed_pdf';
  indexedChunkCount?: number;
}

interface K10SubjectItem {
  id: string;
  nameEn: string;
  nameOr: string;
  textbookNameEn: string;
  textbookNameOr: string;
  chapters: K10ChapterItem[];
}

interface K10ClassItem {
  id: string;
  level: number;
  labelEn: string;
  labelOr: string;
  stage: string;
  stageOr: string;
  subjects: K10SubjectItem[];
}

interface K10TaxonomyResponse {
  board: string;
  range: string;
  totalClasses: number;
  totalChapters: number;
  indexedChaptersCount: number;
  classes: K10ClassItem[];
}

interface K10SynthesisResponse {
  ok: boolean;
  metadata: K10Metadata;
  grounding: {
    mode: 'google_sheet_cms' | 'vector_plus_syllabus' | 'syllabus_bound';
    indexedSourceCount: number;
    sources: Array<{
      id: string;
      className: string;
      subject: string;
      chapterName: string;
      topic: string;
      pageHint: string;
      similarityScore: number;
    }>;
    vocabularyUsed: Array<{ en: string; or: string }>;
    localExamples: string[];
  };
  content: Record<string, unknown>;
}

interface K10ContentEngineProps {
  lang: Language;
  role: K10Role;
  defaultClass?: string;
}

const STUDENT_TABS: Array<{
  id: K10ArtifactType;
  labelEn: string;
  labelOr: string;
  icon: typeof BookOpen;
}> = [
  { id: 'notes', labelEn: 'Notes', labelOr: 'ସରଳ ନୋଟ୍ସ', icon: BookOpen },
  { id: 'flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
  { id: 'quiz', labelEn: 'Chapter Quiz', labelOr: 'କୁଇଜ୍', icon: ListChecks },
  { id: 'slides', labelEn: 'Slide Deck', labelOr: 'ସ୍ଲାଇଡ୍ ଡେକ୍', icon: Presentation },
];

const TEACHER_TABS: Array<{
  id: K10ArtifactType;
  labelEn: string;
  labelOr: string;
  icon: typeof ClipboardList;
}> = [
  { id: 'lesson_plan', labelEn: 'Lesson Plan', labelOr: 'ପାଠ୍ୟ ଯୋଜନା', icon: ClipboardList },
  { id: 'question_paper', labelEn: 'Question Paper', labelOr: 'ପ୍ରଶ୍ନପତ୍ର', icon: FileText },
  { id: 'answer_key', labelEn: 'Answer Key', labelOr: 'ଉତ୍ତର ସୂଚୀ', icon: KeyRound },
  { id: 'slides', labelEn: 'Slide Deck', labelOr: 'ସ୍ଲାଇଡ୍ ଡେକ୍', icon: Presentation },
];

function summarizePaperForAnswerKey(paper: K10QuestionPaperContent): string {
  const lines: string[] = [];
  for (const sec of paper.sections ?? []) {
    lines.push(`${sec.sectionCode}: ${sec.sectionTitle} (${sec.sectionMarks} marks)`);
    for (const q of sec.questions ?? []) {
      const opts =
        q.options && q.options.length > 0
          ? ` Options: ${q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join(' | ')}`
          : '';
      lines.push(`  ${q.qNo} [${q.marks}m] ${q.questionText}${opts}`);
    }
  }
  return lines.join('\n').slice(0, 4800);
}

export function K10ContentEngine({
  lang,
  role,
  defaultClass,
}: K10ContentEngineProps) {
  const isOr = lang === 'or';
  const { apiFetch } = useAuthRbac();
  const roleTabs = role === 'teacher' ? TEACHER_TABS : STUDENT_TABS;

  // Taxonomy loading state
  const [taxonomy, setTaxonomy] = useState<K10TaxonomyResponse | null>(null);
  const [loadingTax, setLoadingTax] = useState(true);
  const [taxError, setTaxError] = useState<string | null>(null);

  // Strict 3-tier cascading selection state: Class (1-10) -> Subject -> Chapter/Topic
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [customTopic, setCustomTopic] = useState<string>('');

  // Generation settings
  const [activeArtifact, setActiveArtifact] = useState<K10ArtifactType>(roleTabs[0].id);
  const [outputLang, setOutputLang] = useState<K10OutputLang>(lang === 'or' ? 'or' : 'bilingual');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Board Standard'>('Medium');
  const [questionCount, setQuestionCount] = useState<number>(6);
  const [totalMarks, setTotalMarks] = useState<number>(40);

  // Synthesized content cache & async state
  const [cache, setCache] = useState<Record<string, K10SynthesisResponse>>({});
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Reset active tab cleanly when role flips
  useEffect(() => {
    setActiveArtifact(role === 'teacher' ? 'lesson_plan' : 'notes');
  }, [role]);

  // Load authoritative BSE Odisha K-10 taxonomy merged with live indexed PDF vectors
  const loadTaxonomy = useCallback(async () => {
    setLoadingTax(true);
    setTaxError(null);
    try {
      const resp = await fetch('/api/k10/taxonomy');
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not load K-10 syllabus index.');
      const parsed = data as K10TaxonomyResponse;
      setTaxonomy(parsed);

      const preferred =
        parsed.classes.find((c) => c.id === defaultClass) ??
        parsed.classes.find((c) => c.id === 'Class 10') ??
        parsed.classes[0];
      if (preferred) {
        setSelectedClassId(preferred.id);
        const firstSubj = preferred.subjects[0];
        if (firstSubj) {
          setSelectedSubjectId(firstSubj.id);
          setSelectedChapterId(firstSubj.chapters[0]?.id ?? '');
        }
      }
    } catch (err) {
      setTaxError(err instanceof Error ? err.message : 'Failed to load curriculum taxonomy.');
    } finally {
      setLoadingTax(false);
    }
  }, [defaultClass]);

  useEffect(() => {
    void loadTaxonomy();
  }, [loadTaxonomy]);

  // Derived tier options
  const activeClass = useMemo(
    () => taxonomy?.classes.find((c) => c.id === selectedClassId) ?? null,
    [taxonomy, selectedClassId]
  );

  const activeSubject = useMemo(
    () => activeClass?.subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [activeClass, selectedSubjectId]
  );

  const activeChapter = useMemo(
    () => activeSubject?.chapters.find((ch) => ch.id === selectedChapterId) ?? null,
    [activeSubject, selectedChapterId]
  );

  // Cascading reset handlers (strict hierarchy enforcement)
  const handleSelectClass = (classId: string) => {
    setSelectedClassId(classId);
    const cls = taxonomy?.classes.find((c) => c.id === classId);
    const firstSubj = cls?.subjects[0];
    setSelectedSubjectId(firstSubj?.id ?? '');
    setSelectedChapterId(firstSubj?.chapters[0]?.id ?? '');
    setCustomTopic('');
    setGenError(null);
  };

  const handleSelectSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    const subj = activeClass?.subjects.find((s) => s.id === subjectId);
    setSelectedChapterId(subj?.chapters[0]?.id ?? '');
    setCustomTopic('');
    setGenError(null);
  };

  const handleSelectChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setGenError(null);
  };

  const buildCacheKey = useCallback(
    (artifact: K10ArtifactType) =>
      [
        role,
        selectedClassId,
        selectedSubjectId,
        selectedChapterId,
        customTopic.trim().toLowerCase(),
        artifact,
        outputLang,
        difficulty,
        artifact === 'question_paper' || artifact === 'answer_key' ? totalMarks : questionCount,
      ].join('::'),
    [
      role,
      selectedClassId,
      selectedSubjectId,
      selectedChapterId,
      customTopic,
      outputLang,
      difficulty,
      totalMarks,
      questionCount,
    ]
  );

  const currentCacheKey = buildCacheKey(activeArtifact);
  const currentResult = cache[currentCacheKey] ?? null;

  const synthesizeArtifact = useCallback(
    async (
      targetArtifact: K10ArtifactType,
      opts?: { force?: boolean; paperContext?: string }
    ) => {
      if (!activeClass || !activeSubject || !activeChapter) return;
      const key = buildCacheKey(targetArtifact);
      if (!opts?.force && !opts?.paperContext && cache[key]) {
        setActiveArtifact(targetArtifact);
        return;
      }

      setActiveArtifact(targetArtifact);
      setGenerating(true);
      setGenError(null);

      try {
        const resp = await apiFetch('/api/k10/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            className: activeClass.id,
            subject: activeSubject.id,
            chapterId: activeChapter.id,
            chapterTitle: activeChapter.titleEn,
            customTopic: customTopic.trim() || undefined,
            role,
            artifactType: targetArtifact,
            lang: outputLang,
            difficulty,
            questionCount,
            totalMarks,
            ...(opts?.paperContext ? { paperContext: opts.paperContext } : {}),
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Synthesis failed.');
        setCache((prev) => ({ ...prev, [key]: data as K10SynthesisResponse }));
      } catch (err) {
        setGenError(err instanceof Error ? err.message : 'Could not synthesize content.');
      } finally {
        setGenerating(false);
      }
    },
    [
      activeClass,
      activeSubject,
      activeChapter,
      buildCacheKey,
      cache,
      customTopic,
      role,
      outputLang,
      difficulty,
      apiFetch,
      questionCount,
      totalMarks,
    ]
  );

  const handleGenerateMatchingAnswerKey = useCallback(() => {
    const paperKey = buildCacheKey('question_paper');
    const paperResult = cache[paperKey];
    if (!paperResult) return;
    const summary = summarizePaperForAnswerKey(
      paperResult.content as unknown as K10QuestionPaperContent
    );
    void synthesizeArtifact('answer_key', { force: true, paperContext: summary });
  }, [buildCacheKey, cache, synthesizeArtifact]);

  const activeTabMeta = roleTabs.find((t) => t.id === activeArtifact) ?? roleTabs[0];

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              BSE Odisha · Classes 1–10 ·{' '}
              {role === 'teacher'
                ? isOr
                  ? 'ଶିକ୍ଷକ ଦୃଶ୍ୟ'
                  : 'Teacher View'
                : isOr
                  ? 'ଛାତ୍ର ଦୃଶ୍ୟ'
                  : 'Student View'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
              {role === 'teacher'
                ? isOr
                  ? 'K-10 ଶିକ୍ଷଣ ଓ ପ୍ରଶ୍ନପତ୍ର ଇଞ୍ଜିନ୍'
                  : 'K-10 Teaching & Assessment Engine'
                : isOr
                  ? 'K-10 ଅଧ୍ୟୟନ ଓ ପାଠ୍ୟପୁସ୍ତକ ଇଞ୍ଜିନ୍'
                  : 'K-10 Chapter Study Engine'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              {role === 'teacher'
                ? isOr
                  ? 'ଶ୍ରେଣୀ (୧–୧୦) → ବିଷୟ → ଅଧ୍ୟାୟ ବାଛନ୍ତୁ ଏବଂ BSE ଓଡ଼ିଶା ପାଠ୍ୟକ୍ରମ ଭିତ୍ତିକ ପାଠ୍ୟ ଯୋଜନା, ପ୍ରଶ୍ନପତ୍ର, ଉତ୍ତର ସୂଚୀ ଓ ସ୍ଲାଇଡ୍ ତିଆରି କରନ୍ତୁ।'
                  : 'Select Class (1–10) → Subject → Chapter to generate syllabus-bound lesson plans, question papers, answer keys, and teaching slide decks.'
                : isOr
                  ? 'ଶ୍ରେଣୀ (୧–୧୦) → ବିଷୟ → ଅଧ୍ୟାୟ ବାଛନ୍ତୁ ଏବଂ ସରଳ ନୋଟ୍ସ, ଫ୍ଲାସ୍‌କାର୍ଡ, କୁଇଜ୍ ଓ ସ୍ଲାଇଡ୍ ସହିତ ପଢ଼ନ୍ତୁ।'
                  : 'Select Class (1–10) → Subject → Chapter to generate simplified notes, interactive flashcards, chapter quizzes, and study slide decks.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadTaxonomy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTax ? 'animate-spin' : ''}`} />
            <span>{isOr ? 'ସୂଚୀ ସତେଜ' : 'Refresh Index'}</span>
          </button>
        </div>

        {taxError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            {taxError}
          </div>
        )}

        {loadingTax && !taxonomy ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-800" />
            <span>{isOr ? 'BSE ଓଡ଼ିଶା ପାଠ୍ୟକ୍ରମ ଲୋଡ୍ ହେଉଛି...' : 'Loading BSE Odisha K-10 taxonomy...'}</span>
          </div>
        ) : taxonomy && taxonomy.classes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-900">
              {isOr ? 'ଗୁଗଲ୍ ସିଟ୍ CMS ରେ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ତଥ୍ୟ ନାହିଁ' : 'No data available yet in Google Sheet CMS'}
            </p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              {isOr
                ? 'ଡେଭଲପର୍ ମୋଡ୍‌ରେ ପବ୍ଲିକ୍ ଗୁଗଲ୍ ସିଟ୍ URL ସିଙ୍କ୍ ହେଲେ ଶ୍ରେଣୀ ଓ ଅଧ୍ୟାୟଗୁଡ଼ିକ ଏଠାରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦେଖାଯିବ।'
                : 'Classes, subjects, and chapters will appear here once a public Google Sheet is synced in Developer Mode.'}
            </p>
          </div>
        ) : taxonomy ? (
          <div className="space-y-5">
            {/* STEP 1: CLASS (1 to 10) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {isOr ? '1. ଶ୍ରେଣୀ ବାଛନ୍ତୁ (Class 1–10)' : '1. Select Class (1 to 10)'}
                </p>
                {activeClass && (
                  <p className="text-xs text-slate-500">
                    {isOr ? activeClass.stageOr : activeClass.stage} ·{' '}
                    {isOr ? activeClass.labelOr : activeClass.labelEn}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {taxonomy.classes.map((cls) => {
                  const isActive = cls.id === selectedClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleSelectClass(cls.id)}
                      className={`py-2.5 px-2 rounded-lg border text-center transition-colors cursor-pointer min-h-[44px] tabular-nums whitespace-nowrap ${
                        isActive
                          ? role === 'teacher'
                            ? 'bg-slate-950 text-white border-slate-950 font-bold'
                            : 'bg-emerald-800 text-white border-emerald-900 font-bold'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50 font-semibold'
                      }`}
                    >
                      <span className="block text-sm leading-none">{cls.level}</span>
                      <span
                        className={`block text-[10px] mt-1 leading-none ${
                          isActive ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        {isOr ? 'ଶ୍ରେ.' : 'Std'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2 & STEP 3: SUBJECT -> CHAPTER/TOPIC */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="k10-subject-select"
                  className="block text-sm font-bold text-slate-900"
                >
                  {isOr ? '2. ବିଷୟ ବାଛନ୍ତୁ (Subject)' : '2. Select Subject'}
                </label>
                <select
                  id="k10-subject-select"
                  value={selectedSubjectId}
                  onChange={(e) => handleSelectSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                >
                  {(activeClass?.subjects ?? []).map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {isOr ? `${subj.nameOr} (${subj.nameEn})` : `${subj.nameEn} · ${subj.nameOr}`}
                    </option>
                  ))}
                </select>
                {activeSubject && (
                  <p className="text-xs text-slate-500">
                    {isOr ? activeSubject.textbookNameOr : activeSubject.textbookNameEn} ·{' '}
                    {activeSubject.chapters.length}{' '}
                    {isOr ? 'ଅଧ୍ୟାୟ' : activeSubject.chapters.length === 1 ? 'chapter' : 'chapters'}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="k10-chapter-select"
                  className="block text-sm font-bold text-slate-900"
                >
                  {isOr ? '3. ଅଧ୍ୟାୟ / ବିଷୟବସ୍ତୁ (Chapter / Topic)' : '3. Select Chapter / Topic'}
                </label>
                <select
                  id="k10-chapter-select"
                  value={selectedChapterId}
                  onChange={(e) => handleSelectChapter(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                >
                  {(activeSubject?.chapters ?? []).map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Ch. {ch.chapterNumber} — {isOr ? ch.titleOr : ch.titleEn}
                      {ch.indexedChunkCount ? ` (${ch.indexedChunkCount} indexed chunks)` : ''}
                    </option>
                  ))}
                </select>
                {activeChapter && (
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    {activeChapter.indexedChunkCount ? (
                      <>
                        <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>
                          Indexed textbook PDF · {activeChapter.indexedChunkCount} chunks + BSE syllabus
                        </span>
                      </>
                    ) : (
                      <span>
                        BSE Odisha syllabus · {activeChapter.topics.length} core topics
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {/* Grounded Chapter Preview Strip (Unboxed Editorial Metadata) */}
            {activeChapter && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-xs sm:text-sm">
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-950">
                    {isOr ? 'ପାଠ୍ୟକ୍ରମ ସୀମା: ' : 'Syllabus Scope: '}
                  </span>
                  {activeChapter.syllabusScope}
                </p>
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-900">
                    {isOr ? 'ମୁଖ୍ୟ ପ୍ରସଙ୍ଗ: ' : 'Topics: '}
                  </span>
                  {activeChapter.topics.join(' · ')}
                </p>
                {activeChapter.vocabulary.length > 0 && (
                  <p className="text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {isOr ? 'ଶବ୍ଦକୋଷ: ' : 'Vocabulary: '}
                    </span>
                    {activeChapter.vocabulary.map((v) => `${v.en} (${v.or})`).join(' · ')}
                  </p>
                )}
              </div>
            )}

            {/* Optional Sub-Topic Focus + Output Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="lg:col-span-2 space-y-1">
                <label htmlFor="k10-topic-focus" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ଉପ-ପ୍ରସଙ୍ଗ (ଇଚ୍ଛାଧୀନ)' : 'Optional sub-topic focus'}
                </label>
                <input
                  id="k10-topic-focus"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯେପରି: ଓମ୍‌ଙ୍କ ନିୟମ ଉଦାହରଣ, ସମାସ ପ୍ରକାର...'
                      : 'e.g., Balancing redox equations, Ohm’s law numericals...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="k10-lang-select" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'ଭାଷା' : 'Output Language'}
                </label>
                <select
                  id="k10-lang-select"
                  value={outputLang}
                  onChange={(e) => setOutputLang(e.target.value as K10OutputLang)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 min-h-[42px]"
                >
                  <option value="bilingual">English + Odia (Bilingual)</option>
                  <option value="en">English only</option>
                  <option value="or">ଓଡ଼ିଆ (Odia only)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="k10-diff-select" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'କଠିନତା' : 'Difficulty'}
                </label>
                <select
                  id="k10-diff-select"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Board Standard')
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 min-h-[42px]"
                >
                  <option value="Easy">{isOr ? 'ସହଜ' : 'Easy'}</option>
                  <option value="Medium">{isOr ? 'ମଧ୍ୟମ' : 'Medium'}</option>
                  <option value="Hard">{isOr ? 'କଠିନ' : 'Hard'}</option>
                  <option value="Board Standard">{isOr ? 'ବୋର୍ଡ ସ୍ତର' : 'Board Standard'}</option>
                </select>
              </div>
            </div>

            {/* Role-Specific Artifact Tabs + Primary Generate Action */}
            <div className="pt-3 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 w-fit">
                {roleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeArtifact === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveArtifact(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                        active
                          ? 'bg-white text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{isOr ? tab.labelOr : tab.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {(activeArtifact === 'question_paper' || activeArtifact === 'answer_key') && (
                  <select
                    aria-label={isOr ? 'ମୋଟ ମାର୍କ' : 'Total marks'}
                    value={totalMarks}
                    onChange={(e) => setTotalMarks(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 min-h-[42px] tabular-nums"
                  >
                    <option value={20}>20 {isOr ? 'ମାର୍କ' : 'marks'}</option>
                    <option value={40}>40 {isOr ? 'ମାର୍କ' : 'marks'}</option>
                    <option value={50}>50 {isOr ? 'ମାର୍କ' : 'marks'}</option>
                    <option value={80}>80 {isOr ? 'ମାର୍କ' : 'marks'}</option>
                  </select>
                )}

                {(activeArtifact === 'quiz' || activeArtifact === 'flashcards') && (
                  <select
                    aria-label={isOr ? 'ସଂଖ୍ୟା' : 'Item count'}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 min-h-[42px] tabular-nums"
                  >
                    <option value={6}>6 {activeArtifact === 'quiz' ? 'Qs' : 'cards'}</option>
                    <option value={8}>8 {activeArtifact === 'quiz' ? 'Qs' : 'cards'}</option>
                    <option value={10}>10 {activeArtifact === 'quiz' ? 'Qs' : 'cards'}</option>
                  </select>
                )}

                <button
                  type="button"
                  disabled={generating || !activeChapter}
                  onClick={() => void synthesizeArtifact(activeArtifact, { force: Boolean(currentResult) })}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 min-h-[44px] cursor-pointer whitespace-nowrap shrink-0 ${
                    role === 'teacher'
                      ? 'bg-slate-950 hover:bg-slate-800'
                      : 'bg-emerald-800 hover:bg-emerald-900'
                  }`}
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isOr ? 'ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Generating...'}</span>
                    </>
                  ) : (
                    <span>
                      {currentResult
                        ? isOr
                          ? `ନୂଆ ${activeTabMeta.labelOr}`
                          : `Regenerate ${activeTabMeta.labelEn}`
                        : isOr
                          ? `${activeTabMeta.labelOr} ତିଆରି କରନ୍ତୁ`
                          : `Generate ${activeTabMeta.labelEn}`}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* ERROR BANNER */}
      {genError && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900">
          {genError}
        </div>
      )}

      {/* ACTIVE SYNTHESIS WORKSPACE */}
      {generating && (
        <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-slate-800 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            {isOr
              ? `${activeClass?.labelOr ?? ''} ${activeSubject?.nameOr ?? ''} ପାଇଁ ${activeTabMeta.labelOr} ତିଆରି ହେଉଛି...`
              : `Synthesizing BSE Odisha ${activeTabMeta.labelEn} for ${activeClass?.id ?? ''} ${activeSubject?.nameEn ?? ''}...`}
          </p>
          <p className="text-xs text-slate-500">
            {activeChapter?.titleEn}
          </p>
        </section>
      )}

      {!generating && !currentResult && activeChapter && (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-10 text-center space-y-3">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            {isOr
              ? `${activeClass?.labelOr} · ${activeSubject?.nameOr} · ${activeChapter.titleOr}`
              : `${activeClass?.id} · ${activeSubject?.nameEn} · ${activeChapter.titleEn}`}
          </h3>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            {isOr
              ? `ଏହି ଅଧ୍ୟାୟ ପାଇଁ ${activeTabMeta.labelOr} ପ୍ରସ୍ତୁତ କରିବାକୁ ଉପର ବଟନ୍ ଦବାନ୍ତୁ। ସମସ୍ତ ବିଷୟବସ୍ତୁ BSE ଓଡ଼ିଶା ପାଠ୍ୟକ୍ରମ ଓ ଶବ୍ଦକୋଷ ସହ ବନ୍ଧିତ ରହିବ।`
              : `Click "Generate ${activeTabMeta.labelEn}" above to synthesize content strictly bound to this chapter's BSE Odisha syllabus, vocabulary, and local examples.`}
          </p>
        </section>
      )}

      {!generating && currentResult && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 space-y-5">
          {/* Grounding Attribution Line (Unboxed) */}
          <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-b border-slate-100 pb-3">
            <span>
              {currentResult.metadata.board} · {currentResult.metadata.className} ·{' '}
              {currentResult.metadata.subject} · {currentResult.metadata.chapterTitle}
            </span>
            <span>
              {currentResult.grounding.mode === 'google_sheet_cms' ||
              currentResult.grounding.mode === 'vector_plus_syllabus'
                ? `Grounded in ${currentResult.grounding.indexedSourceCount} Google Sheet CMS resource(s) + syllabus`
                : 'Grounded in BSE Odisha syllabus & vocabulary'}
            </span>
          </div>

          {currentResult.metadata.artifactType === 'notes' && (
            <K10NotesView
              data={currentResult.content as unknown as K10NotesContent}
              lang={lang}
            />
          )}
          {currentResult.metadata.artifactType === 'flashcards' && (
            <K10FlashcardsView
              data={currentResult.content as unknown as K10FlashcardsContent}
              lang={lang}
            />
          )}
          {currentResult.metadata.artifactType === 'quiz' && (
            <K10QuizView
              data={currentResult.content as unknown as K10QuizContent}
              lang={lang}
            />
          )}
          {currentResult.metadata.artifactType === 'slides' && (
            <K10SlidesView
              data={currentResult.content as unknown as K10SlidesContent}
              meta={currentResult.metadata}
              lang={lang}
            />
          )}
          {currentResult.metadata.artifactType === 'lesson_plan' && (
            <K10LessonPlanView
              data={currentResult.content as unknown as K10LessonPlanContent}
              meta={currentResult.metadata}
              lang={lang}
            />
          )}
          {currentResult.metadata.artifactType === 'question_paper' && (
            <K10QuestionPaperView
              data={currentResult.content as unknown as K10QuestionPaperContent}
              meta={currentResult.metadata}
              lang={lang}
              onGenerateMatchingAnswerKey={handleGenerateMatchingAnswerKey}
              generatingAnswerKey={generating}
            />
          )}
          {currentResult.metadata.artifactType === 'answer_key' && (
            <K10AnswerKeyView
              data={currentResult.content as unknown as K10AnswerKeyContent}
              meta={currentResult.metadata}
              lang={lang}
            />
          )}
        </section>
      )}
    </div>
  );
}
