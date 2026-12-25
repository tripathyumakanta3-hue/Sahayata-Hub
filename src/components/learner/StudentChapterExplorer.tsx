import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Theater,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { ReadAloudButton } from '../ReadAloudButton';
import {
  extractRetryAfterSeconds,
  isRateLimitError,
  waitWithCountdown,
} from '../../utils/rateLimit';

interface TaxonomyChapter {
  id: string;
  chapterNumber: number;
  titleEn: string;
  titleOr: string;
  topics: string[];
  indexedChunkCount?: number;
}

interface TaxonomySubject {
  id: string;
  nameEn: string;
  nameOr: string;
  chapters: TaxonomyChapter[];
}

interface TaxonomyClass {
  id: string;
  level: number;
  labelEn: string;
  labelOr: string;
  subjects: TaxonomySubject[];
}

interface PublishedStepSummary {
  stepKey: string;
  titleEn: string;
  titleOr: string;
  minutes: number;
  summary: string;
  studentActivities: string[];
}

interface PublishedSchoolChapter {
  id: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitleEn: string;
  chapterTitleOr: string;
  totalMinutes: number;
  publishedAt: string | null;
  steps: PublishedStepSummary[];
}

interface MergedChapter {
  id: string;
  chapterNumber: number;
  titleEn: string;
  titleOr: string;
  topics: string[];
  publishedPlan?: PublishedSchoolChapter;
}

interface JoyfulQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
  explanation: string;
}

interface JoyfulPack {
  chapterTitle: string;
  quizzes: JoyfulQuizItem[];
  story: {
    title: string;
    setting: string;
    narrative: string;
    analogy: string;
    takeaway: string;
  };
  flashcards: Array<{ front: string; back: string; memoryTrick: string }>;
  roleplay: {
    title: string;
    characters: string[];
    scenario: string;
    steps: string[];
    reflectionQuestion: string;
  };
}

interface CachedJoyfulEntry {
  cacheKey: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  language: 'or' | 'en' | 'bilingual';
  generatedAt: string;
  pack: JoyfulPack;
}

const IDB_NAME = 'sahayata_joyful_cache_v1';
const IDB_STORE = 'packs';

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'cacheKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function readCachedPack(cacheKey: string): Promise<CachedJoyfulEntry | null> {
  try {
    const db = await openCacheDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_STORE).get(cacheKey);
      getReq.onsuccess = () => resolve((getReq.result as CachedJoyfulEntry) || null);
      getReq.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeCachedPack(entry: CachedJoyfulEntry): Promise<void> {
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal offline cache failure
  }
}

export function StudentChapterExplorer({
  lang,
  grade,
  subject,
  onGradeChange,
  onSubjectChange,
}: {
  lang: Language;
  grade: string;
  subject: string;
  onGradeChange: (nextGrade: string) => void;
  onSubjectChange: (nextSubject: string) => void;
}) {
  const isOr = lang === 'or';
  const { apiFetch, featureFlags } = useAuthRbac();

  const [classes, setClasses] = useState<TaxonomyClass[]>([]);
  const [publishedChapters, setPublishedChapters] = useState<PublishedSchoolChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [joyfulLang, setJoyfulLang] = useState<'or' | 'en' | 'bilingual'>(
    lang === 'or' ? 'or' : 'bilingual'
  );
  const [generatingPack, setGeneratingPack] = useState(false);
  const [packEntry, setPackEntry] = useState<CachedJoyfulEntry | null>(null);
  const [packFromCache, setPackFromCache] = useState(false);
  const [rateLimitWait, setRateLimitWait] = useState<{
    secondsLeft: number;
    attempt: number;
    maxAttempts: number;
  } | null>(null);
  const [packSection, setPackSection] = useState<'quiz' | 'story' | 'flashcards' | 'roleplay'>('quiz');

  const memoryCacheRef = useRef<Map<string, CachedJoyfulEntry>>(new Map());
  const skipRateLimitWaitRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Interactive quiz & flashcard states
  const [quizPicks, setQuizPicks] = useState<Record<number, number>>({});
  const [quizHintsOpen, setQuizHintsOpen] = useState<Record<number, boolean>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  // Auto-load taxonomy + published school chapters whenever Class or Subject changes
  const loadChapters = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [taxRes, schoolRes] = await Promise.all([
        fetch('/api/k10/taxonomy'),
        apiFetch(
          `/api/school/chapters?className=${encodeURIComponent(grade)}&subject=${encodeURIComponent(subject)}`
        ),
      ]);
      if (taxRes.ok) {
        const taxData = (await taxRes.json()) as { classes?: TaxonomyClass[] };
        if (Array.isArray(taxData.classes)) {
          setClasses(taxData.classes);
        }
      }
      if (schoolRes.ok) {
        const schoolData = (await schoolRes.json()) as { chapters?: PublishedSchoolChapter[] };
        setPublishedChapters(Array.isArray(schoolData.chapters) ? schoolData.chapters : []);
      }
    } catch {
      setErrorMsg(
        isOr
          ? 'ଅଧ୍ୟାୟ ତାଲିକା ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ। ଅଫଲାଇନ୍ ଥିଲେ ସଂରକ୍ଷିତ ପ୍ୟାକ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Could not refresh chapters right now. Cached packs remain available offline.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, grade, subject, isOr]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === grade) ?? classes.find((c) => c.id === 'Class 10') ?? classes[0] ?? null,
    [classes, grade]
  );

  const availableSubjects = activeClass?.subjects ?? [];
  const activeSubject = useMemo(
    () =>
      availableSubjects.find((s) => s.id === subject) ??
      availableSubjects.find((s) => s.nameEn.toLowerCase().includes(subject.toLowerCase())) ??
      availableSubjects[0] ??
      null,
    [availableSubjects, subject]
  );

  // Merge syllabus chapters with school-published Panchapadi summaries (strictly NO LO codes)
  const mergedChapters = useMemo<MergedChapter[]>(() => {
    const pubMap = new Map<string, PublishedSchoolChapter>();
    for (const pub of publishedChapters) {
      pubMap.set(pub.chapterId, pub);
      pubMap.set(pub.chapterTitleEn.toLowerCase(), pub);
    }

    const base: MergedChapter[] = (activeSubject?.chapters ?? []).map((ch) => ({
      id: ch.id,
      chapterNumber: ch.chapterNumber,
      titleEn: ch.titleEn,
      titleOr: ch.titleOr,
      topics: ch.topics,
      publishedPlan: pubMap.get(ch.id) ?? pubMap.get(ch.titleEn.toLowerCase()),
    }));

    // Also include teacher-published custom chapters not in base list
    for (const pub of publishedChapters) {
      const exists = base.some(
        (b) => b.id === pub.chapterId || b.titleEn.toLowerCase() === pub.chapterTitleEn.toLowerCase()
      );
      if (!exists) {
        base.push({
          id: pub.chapterId,
          chapterNumber: base.length + 1,
          titleEn: pub.chapterTitleEn,
          titleOr: pub.chapterTitleOr,
          topics: [],
          publishedPlan: pub,
        });
      }
    }

    return base;
  }, [activeSubject, publishedChapters]);

  useEffect(() => {
    if (mergedChapters.length > 0 && !mergedChapters.some((c) => c.id === activeChapterId)) {
      setActiveChapterId(mergedChapters[0].id);
    }
  }, [mergedChapters, activeChapterId]);

  const activeChapter = useMemo(
    () => mergedChapters.find((c) => c.id === activeChapterId) ?? mergedChapters[0] ?? null,
    [mergedChapters, activeChapterId]
  );

  // Check in-memory + IndexedDB cache whenever active chapter or language changes
  useEffect(() => {
    if (!activeChapter) {
      setPackEntry(null);
      return;
    }
    const key = `${grade}::${subject}::${activeChapter.id}::${joyfulLang}`;
    const memHit = memoryCacheRef.current.get(key);
    if (memHit) {
      setPackEntry(memHit);
      setPackFromCache(true);
      setQuizPicks({});
      setQuizHintsOpen({});
      setQuizSubmitted(false);
      setFlippedCards({});
      return;
    }
    let alive = true;
    void readCachedPack(key).then((cached) => {
      if (!alive) return;
      if (cached) {
        memoryCacheRef.current.set(key, cached);
      }
      setPackEntry(cached);
      setPackFromCache(Boolean(cached));
      setQuizPicks({});
      setQuizHintsOpen({});
      setQuizSubmitted(false);
      setFlippedCards({});
    });
    return () => {
      alive = false;
    };
  }, [grade, subject, activeChapter, joyfulLang]);

  const handleGenerateJoyful = async (chapter: MergedChapter, forceRefresh = false) => {
    const cacheKey = `${grade}::${subject}::${chapter.id}::${joyfulLang}`;
    setActiveChapterId(chapter.id);
    setErrorMsg(null);
    setQuizPicks({});
    setQuizHintsOpen({});
    setQuizSubmitted(false);
    setFlippedCards({});

    if (!forceRefresh) {
      const memHit = memoryCacheRef.current.get(cacheKey);
      const cached = memHit || (await readCachedPack(cacheKey));
      if (cached) {
        memoryCacheRef.current.set(cacheKey, cached);
        setPackEntry(cached);
        setPackFromCache(true);
        setPackSection('quiz');
        return;
      }
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setGeneratingPack(true);
    setRateLimitWait(null);
    skipRateLimitWaitRef.current = false;

    const maxRateLimitRetries = 3;
    try {
      for (let attempt = 0; attempt <= maxRateLimitRetries; attempt += 1) {
        const res = await apiFetch('/api/joyful/chapter-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            className: grade,
            subject,
            chapterId: chapter.id,
            chapterTitle: chapter.titleEn,
            language: joyfulLang,
          }),
        });
        const data = await res.json().catch(() => ({}));

        if (isRateLimitError(res.status, String(data?.error || ''))) {
          if (attempt < maxRateLimitRetries) {
            const waitSec = extractRetryAfterSeconds(res, data, Math.min(30, 8 * 2 ** attempt));
            await waitWithCountdown(
              waitSec,
              (secondsLeft) =>
                setRateLimitWait(
                  secondsLeft > 0
                    ? { secondsLeft, attempt: attempt + 1, maxAttempts: maxRateLimitRetries }
                    : null
                ),
              { signal: controller.signal, skipRef: skipRateLimitWaitRef }
            );
            continue;
          }
          throw new Error(
            isOr
              ? 'AI କୋଟା ସାମୟିକ ଭାବେ ପୂର୍ଣ୍ଣ ଅଛି। ଦୟାକରି କିଛି ସେକେଣ୍ଡ୍ ପରେ ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'AI quota is temporarily reached. Please wait a moment and try again.'
          );
        }

        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Could not generate Joyful Learning pack.');
        }

        const entry: CachedJoyfulEntry = {
          cacheKey: data.cacheKey || cacheKey,
          className: grade,
          subject,
          chapterId: chapter.id,
          chapterTitle: data.chapterTitle || chapter.titleEn,
          language: joyfulLang,
          generatedAt: data.generatedAt || new Date().toISOString(),
          pack: data.pack as JoyfulPack,
        };
        memoryCacheRef.current.set(cacheKey, entry);
        memoryCacheRef.current.set(entry.cacheKey, entry);
        await writeCachedPack(entry);
        setPackEntry(entry);
        setPackFromCache(false);
        setPackSection('quiz');
        break;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isOr
            ? 'ଆନନ୍ଦଦାୟକ ପ୍ୟାକ୍ ତିଆରି ହୋଇପାରିଲା ନାହିଁ।'
            : 'Could not generate joyful learning pack.'
      );
    } finally {
      setRateLimitWait(null);
      setGeneratingPack(false);
    }
  };

  const quizScore = packEntry
    ? packEntry.pack.quizzes.reduce(
        (acc, q, idx) => (quizPicks[idx] === q.correctIndex ? acc + 1 : acc),
        0
      )
    : 0;

  return (
    <div className="space-y-5">
      {/* Auto-Load Class & Subject Selector Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-800">
              {isOr ? 'ଛାତ୍ର ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ · ସ୍ୱୟଂଚାଳିତ ଅଧ୍ୟାୟ ତାଲିକା' : 'Student Digital Library · Auto-Loaded Chapters'}
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-slate-950">
              {isOr ? 'ଅଧ୍ୟାୟ ପଢ଼ନ୍ତୁ ଓ ଆନନ୍ଦଦାୟକ ଶିକ୍ଷା ତିଆରି କରନ୍ତୁ' : 'Chapters & AI Joyful Learning'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadChapters()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[38px] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isOr ? 'ସତେଜ' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</span>
            <select
              value={classes.length ? grade : ''}
              disabled={classes.length === 0}
              onChange={(e) => onGradeChange(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {classes.length === 0 ? (
                <option value="">
                  {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ତଥ୍ୟ ନାହିଁ' : 'No data available yet'}
                </option>
              ) : (
                classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isOr ? c.labelOr : c.labelEn}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>{isOr ? 'ବିଷୟ' : 'Subject'}</span>
            <select
              value={activeSubject?.id || subject}
              onChange={(e) => onSubjectChange(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {availableSubjects.length > 0 ? (
                availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isOr ? `${s.nameOr} (${s.nameEn})` : `${s.nameEn} (${s.nameOr})`}
                  </option>
                ))
              ) : (
                <option value={subject}>{subject}</option>
              )}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>{isOr ? 'AI ଭାଷା' : 'AI Content Language'}</span>
            <select
              value={joyfulLang}
              onChange={(e) => setJoyfulLang(e.target.value as 'or' | 'en' | 'bilingual')}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              <option value="bilingual">English + ଓଡ଼ିଆ (Bilingual)</option>
              <option value="or">ଓଡ଼ିଆ (Odia)</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            {errorMsg}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Auto-Loaded Chapters List */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-950">
              {isOr ? 'ଅଧ୍ୟାୟ ତାଲିକା' : 'Chapters'} ({mergedChapters.length})
            </span>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
          </div>
          <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
            {mergedChapters.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">
                {isOr
                  ? 'ଏହି ବିଷୟ ପାଇଁ କୌଣସି ଅଧ୍ୟାୟ ମିଳିଲା ନାହିଁ।'
                  : 'No chapters found for this subject yet.'}
              </p>
            ) : (
              mergedChapters.map((ch) => {
                const isSelected = activeChapter?.id === ch.id;
                return (
                  <div
                    key={ch.id}
                    className={`p-3.5 space-y-2 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveChapterId(ch.id)}
                      className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-500 tabular-nums">
                          {isOr ? `ଅଧ୍ୟାୟ ${ch.chapterNumber}` : `Chapter ${ch.chapterNumber}`}
                          {ch.publishedPlan ? (
                            <span className="ml-2 text-emerald-800 font-bold">
                              · {isOr ? 'ଶିକ୍ଷକ ପ୍ରକାଶିତ' : 'Published by Teacher'}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-sm font-bold text-slate-950 leading-snug">
                          {isOr ? ch.titleOr : ch.titleEn}
                        </p>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 mt-1 ${
                          isSelected ? 'text-emerald-800' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {featureFlags.joyfulLearning && (
                      <button
                        type="button"
                        disabled={generatingPack}
                        onClick={() => void handleGenerateJoyful(ch)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-300 text-white px-3 py-1.5 text-xs font-bold cursor-pointer min-h-[34px]"
                      >
                        {generatingPack && isSelected ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isOr ? 'ଆନନ୍ଦଦାୟକ ଶିକ୍ଷା ତିଆରି କରନ୍ତୁ' : 'Generate Joyful Learning'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Read-Only Chapter Summary (No LO Codes!) + On-Demand AI Joyful Pack */}
        <div className="lg:col-span-7 space-y-5">
          {activeChapter && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    {grade} · {activeSubject?.nameEn || subject}
                  </p>
                  <h3 className="text-lg font-bold text-slate-950">
                    {isOr ? activeChapter.titleOr : activeChapter.titleEn}
                  </h3>
                </div>
                {featureFlags.joyfulLearning && (
                  <button
                    type="button"
                    disabled={generatingPack}
                    onClick={() => void handleGenerateJoyful(activeChapter, Boolean(packEntry))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-300 text-white px-4 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                  >
                    {generatingPack ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {packEntry
                        ? isOr
                          ? 'ନୂଆ ପ୍ୟାକ୍'
                          : 'Regenerate Pack'
                        : isOr
                          ? 'ଆନନ୍ଦଦାୟକ ପ୍ୟାକ୍'
                          : 'Generate Joyful Learning'}
                    </span>
                  </button>
                )}
              </div>

              {activeChapter.publishedPlan ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-emerald-900">
                    {isOr
                      ? 'ଶିକ୍ଷକଙ୍କ ଦ୍ୱାରା ପ୍ରକାଶିତ ୫-ସୋପାନ ସାରାଂଶ (କେବଳ ପଢ଼ିବା ପାଇଁ)'
                      : 'Teacher-Published 5-Step Lesson Summary (Read-Only)'}
                  </p>
                  <div className="space-y-2">
                    {activeChapter.publishedPlan.steps.map((step, i) => (
                      <div key={step.stepKey} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-bold text-slate-900">
                          {i + 1}. {isOr ? step.titleOr : step.titleEn}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-700 mt-1">{step.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : activeChapter.topics.length > 0 ? (
                <p className="text-xs sm:text-sm text-slate-600">
                  <strong className="text-slate-900">
                    {isOr ? 'ମୁଖ୍ୟ ପ୍ରସଙ୍ଗ: ' : 'Topics: '}
                  </strong>
                  {activeChapter.topics.join(' · ')}
                </p>
              ) : null}
            </section>
          )}

          {rateLimitWait && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-950"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="text-xs sm:text-sm">
                  <p className="font-bold">
                    {isOr
                      ? `AI କୋଟା ସାମୟିକ ଭାବେ ପୂର୍ଣ୍ଣ — ${rateLimitWait.secondsLeft} ସେକେଣ୍ଡ୍ ପରେ ପୁନଃ ଚେଷ୍ଟା`
                      : `Rate limit reached — retrying automatically in ${rateLimitWait.secondsLeft}s`}
                  </p>
                  <p className="text-amber-800 tabular-nums">
                    {isOr
                      ? `ପ୍ରୟାସ ${rateLimitWait.attempt}/${rateLimitWait.maxAttempts}। ପୂର୍ବରୁ ସଞ୍ଚିତ ପ୍ୟାକ୍ ଅଫଲାଇନ୍‌ରେ ଉପଲବ୍ଧ ଅଛି।`
                      : `Attempt ${rateLimitWait.attempt}/${rateLimitWait.maxAttempts}. Previously generated packs remain cached offline.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  skipRateLimitWaitRef.current = true;
                }}
                className="rounded-lg border border-amber-400 bg-white hover:bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950 cursor-pointer shrink-0"
              >
                {isOr ? 'ଏବେ ଚେଷ୍ଟା କରନ୍ତୁ' : 'Retry Now'}
              </button>
            </div>
          )}

          {generatingPack && !rateLimitWait && (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-800 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                {isOr
                  ? 'କୁଇଜ୍, ଓଡ଼ିଶା ଗଳ୍ପ, ଫ୍ଲାସ୍‌କାର୍ଡ ଓ ଅଭିନୟ କାର୍ଯ୍ୟକଳାପ ତିଆରି ହେଉଛି...'
                  : 'Crafting adaptive quizzes, Odisha story, flashcards & safe roleplay...'}
              </p>
            </div>
          )}

          {!generatingPack && packEntry && (
            <section className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'quiz' as const, en: 'Quiz', or: 'କୁଇଜ୍', icon: CheckCircle2 },
                    { id: 'story' as const, en: 'Story & Analogy', or: 'ଗଳ୍ପ ଓ ଉପମା', icon: BookOpen },
                    { id: 'flashcards' as const, en: 'Flashcards', or: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
                    { id: 'roleplay' as const, en: 'Roleplay', or: 'ଅଭିନୟ', icon: Theater },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = packSection === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPackSection(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer min-h-[36px] ${
                          active
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{isOr ? tab.or : tab.en}</span>
                      </button>
                    );
                  })}
                </div>
                {packFromCache && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <WifiOff className="w-3.5 h-3.5" />
                    {isOr ? 'ଅଫଲାଇନ୍ କ୍ୟାଚ୍' : 'Cached Offline'}
                  </span>
                )}
              </div>

              {/* QUIZ */}
              {packSection === 'quiz' && (
                <div className="space-y-4">
                  {quizSubmitted && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 flex items-center justify-between">
                      <p className="text-sm font-bold text-emerald-950 tabular-nums">
                        {isOr ? 'ଆପଣଙ୍କ ସ୍କୋର୍:' : 'Your Score:'} {quizScore} /{' '}
                        {packEntry.pack.quizzes.length}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizPicks({});
                          setQuizSubmitted(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {isOr ? 'ପୁନଃ' : 'Retry'}
                      </button>
                    </div>
                  )}

                  {packEntry.pack.quizzes.map((q, qIdx) => {
                    const picked = quizPicks[qIdx];
                    return (
                      <div key={qIdx} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold text-slate-950">
                            {qIdx + 1}. {q.question}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setQuizHintsOpen((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline shrink-0 cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            {isOr ? 'ସଙ୍କେତ' : 'Hint'}
                          </button>
                        </div>

                        {quizHintsOpen[qIdx] && (
                          <p className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
                            {q.hint}
                          </p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isPicked = picked === oIdx;
                            const isRight = quizSubmitted && oIdx === q.correctIndex;
                            const isWrong = quizSubmitted && isPicked && oIdx !== q.correctIndex;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() => setQuizPicks((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                className={`text-left rounded-lg border px-3 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${
                                  isRight
                                    ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950'
                                    : isWrong
                                      ? 'border-rose-500 bg-rose-50 font-bold text-rose-950'
                                      : isPicked
                                        ? 'border-emerald-700 bg-emerald-50/70 font-semibold text-slate-950'
                                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                                }`}
                              >
                                <span>{opt}</span>
                                {isRight && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                                {isWrong && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-2.5">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {!quizSubmitted && packEntry.pack.quizzes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuizSubmitted(true)}
                      className="rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      {isOr ? 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ' : 'Check Answers'}
                    </button>
                  )}
                </div>
              )}

              {/* STORY */}
              {packSection === 'story' && (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">{packEntry.pack.story.setting}</p>
                      <h4 className="text-base font-bold text-slate-950">{packEntry.pack.story.title}</h4>
                    </div>
                    <ReadAloudButton
                      text={`${packEntry.pack.story.title}. ${packEntry.pack.story.narrative}`}
                      lang={lang}
                    />
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {packEntry.pack.story.narrative}
                  </p>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm text-amber-950">
                    <strong>{isOr ? 'ସହଜ ଉପମା: ' : 'Everyday Analogy: '}</strong>
                    {packEntry.pack.story.analogy}
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs sm:text-sm text-emerald-950">
                    <strong>{isOr ? 'ମନେ ରଖନ୍ତୁ: ' : 'Key Takeaway: '}</strong>
                    {packEntry.pack.story.takeaway}
                  </div>
                </div>
              )}

              {/* FLASHCARDS */}
              {packSection === 'flashcards' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {packEntry.pack.flashcards.map((card, idx) => {
                    const flipped = Boolean(flippedCards[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className={`text-left rounded-xl border p-4 min-h-[120px] flex flex-col justify-between transition-colors cursor-pointer ${
                          flipped
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                            : 'border-slate-300 bg-slate-50 text-slate-950 hover:bg-white'
                        }`}
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          {flipped ? (isOr ? 'ଉତ୍ତର' : 'Answer') : isOr ? 'ପ୍ରଶ୍ନ' : 'Prompt'} #{idx + 1}
                        </p>
                        <p className="text-sm font-semibold my-2">
                          {flipped ? card.back : card.front}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {flipped
                            ? `💡 ${card.memoryTrick}`
                            : isOr
                              ? 'ଉଲଟାଇବା ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ'
                              : 'Tap to flip'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ROLEPLAY */}
              {packSection === 'roleplay' && (
                <div className="space-y-3">
                  <h4 className="text-base font-bold text-slate-950">{packEntry.pack.roleplay.title}</h4>
                  <p className="text-xs font-semibold text-slate-600">
                    {isOr ? 'ଚରିତ୍ର: ' : 'Characters: '}
                    {packEntry.pack.roleplay.characters.join(' · ')}
                  </p>
                  <p className="text-sm text-slate-800">{packEntry.pack.roleplay.scenario}</p>
                  <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-800">
                    {packEntry.pack.roleplay.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs sm:text-sm text-sky-950">
                    <strong>{isOr ? 'ଚିନ୍ତନ ପ୍ରଶ୍ନ: ' : 'Reflection Question: '}</strong>
                    {packEntry.pack.roleplay.reflectionQuestion}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
