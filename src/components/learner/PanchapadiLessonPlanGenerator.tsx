import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Edit3,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  extractRetryAfterSeconds,
  isRateLimitError,
  waitWithCountdown,
} from '../../utils/rateLimit';
import { saveOfflineMaterial } from '../../utils/offlineMaterialsDb';
import {
  filterRealChapters,
  formatNumberedChapterOption,
} from '../../utils/chapterDisplay';

interface TaxonomyChapter {
  id: string;
  chapterNumber: number;
  chapter_number?: number;
  chapter_title?: string;
  titleEn: string;
  titleOr: string;
  topics: string[];
  indexedChunkCount?: number;
  locked?: boolean;
  topicsIndexed?: boolean;
}

interface TaxonomySubject {
  id: string;
  nameEn: string;
  nameOr: string;
  textbookNameOr: string;
  chapters: TaxonomyChapter[];
}

interface TaxonomyClass {
  id: string;
  level: number;
  labelEn: string;
  labelOr: string;
  stageOr: string;
  subjects: TaxonomySubject[];
}

export type PanchapadiStepKey = 'adhiti' | 'bodha' | 'abhyasa' | 'prayoga' | 'prasara';

export interface PanchapadiStepV11 {
  stepKey: PanchapadiStepKey;
  titleEn: string;
  titleOr: string;
  minutes: number;
  summary: string;
  teacherPrompts: string[];
  studentActivities: string[];
  resources: string[];
}

export interface PanchapadiPlanV11 {
  id: string;
  schoolId: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitleEn: string;
  chapterTitleOr: string;
  sourceFileId: string | null;
  language: 'or' | 'en' | 'bilingual';
  loCodes: string[];
  totalMinutes: number;
  steps: PanchapadiStepV11[];
  status: 'draft' | 'review' | 'published';
  authorUid: string;
  authorName: string;
  reviewedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface GroundingSource {
  topic: string;
  pageHint: string;
}

const OFFICIAL_STEPS: Array<{
  stepKey: PanchapadiStepKey;
  heading: string;
  shortOdia: string;
}> = [
  {
    stepKey: 'adhiti',
    heading: '୧. ଅଧିତି (Adhiti / Introduction & Prior Knowledge)',
    shortOdia: '୧. ଅଧିତି',
  },
  {
    stepKey: 'bodha',
    heading: '୨. ବୋଧ (Bodha / Conceptual Understanding)',
    shortOdia: '୨. ବୋଧ',
  },
  {
    stepKey: 'abhyasa',
    heading: '୩. ଅଭ୍ୟାସ (Abhyasa / Practice)',
    shortOdia: '୩. ଅଭ୍ୟାସ',
  },
  {
    stepKey: 'prayoga',
    heading: '୪. ପ୍ରୟୋଗ (Prayoga / Application)',
    shortOdia: '୪. ପ୍ରୟୋଗ',
  },
  {
    stepKey: 'prasara',
    heading: '୫. ପ୍ରସାର (Prasara / Expansion & Reflection)',
    shortOdia: '୫. ପ୍ରସାର',
  },
];

const STATUS_BADGE: Record<PanchapadiPlanV11['status'], { labelEn: string; labelOr: string; cls: string }> = {
  draft: { labelEn: 'Draft', labelOr: 'ଡ୍ରାଫ୍ଟ', cls: 'border-slate-300 bg-slate-100 text-slate-700' },
  review: { labelEn: 'In Review', labelOr: 'ସମୀକ୍ଷାରେ', cls: 'border-amber-300 bg-amber-50 text-amber-900' },
  published: {
    labelEn: 'Published',
    labelOr: 'ପ୍ରକାଶିତ',
    cls: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
};

function normalizePlanToOfficialFormat(raw: PanchapadiPlanV11): PanchapadiPlanV11 {
  const steps: PanchapadiStepV11[] = OFFICIAL_STEPS.map((official, idx) => {
    const existing = raw.steps?.[idx];
    const points =
      existing?.teacherPrompts && existing.teacherPrompts.length > 0
        ? existing.teacherPrompts.slice(0, 3)
        : existing?.summary
          ? existing.summary
              .split(/\s*•\s*|\n+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 3)
          : [];
    return {
      stepKey: official.stepKey,
      titleEn: official.heading,
      titleOr: official.heading,
      minutes: existing?.minutes || 8,
      summary: points.join(' • '),
      teacherPrompts: points,
      studentActivities: [],
      resources: existing?.resources?.slice(0, 1) ?? [],
    };
  });
  return {
    ...raw,
    steps,
    totalMinutes: steps.reduce((sum, st) => sum + (Number(st.minutes) || 0), 0),
  };
}

function formatPlanText(plan: PanchapadiPlanV11, schoolName: string): string {
  const lines = [
    `${schoolName} — SCERT ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଟୀକା (${plan.totalMinutes} min)`,
    `Class: ${plan.className} | Subject: ${plan.subject}`,
    `Chapter: ${plan.chapterTitleOr} (${plan.chapterTitleEn})`,
    `LO Code: ${plan.loCodes.join(' | ')}`,
    '',
  ];
  plan.steps.forEach((step, idx) => {
    const heading = OFFICIAL_STEPS[idx]?.heading ?? step.titleOr;
    lines.push(`${heading} [${step.minutes} min]`);
    step.teacherPrompts.forEach((p) => lines.push(`  • ${p}`));
    if (step.resources[0]) lines.push(`  TLM: ${step.resources[0]}`);
  });
  return lines.join('\n').trim();
}

interface CachedPanchapadiEntry {
  cacheKey: string;
  cachedAt: string;
  groundingMode: 'google_sheet_cms' | 'vector_plus_syllabus' | 'syllabus_bound' | null;
  groundingChunks: number;
  groundingSources: GroundingSource[];
  plan: PanchapadiPlanV11;
}

const PLAN_IDB_NAME = 'sahayata_panchapadi_cache_v1';
const PLAN_IDB_STORE = 'plans';

function buildPlanCacheKey(
  className: string,
  subject: string,
  chapterId: string,
  language: 'or' | 'en' | 'bilingual',
  durationMinutes: number,
  customTopic: string
): string {
  const topicNorm = customTopic.trim().toLowerCase();
  const chapterPart = chapterId || topicNorm || 'default';
  return `${className}::${subject}::${chapterPart}::${language}::${durationMinutes}::${topicNorm}`;
}

function openPlanCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(PLAN_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PLAN_IDB_STORE)) {
        db.createObjectStore(PLAN_IDB_STORE, { keyPath: 'cacheKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function readCachedPlan(cacheKey: string): Promise<CachedPanchapadiEntry | null> {
  try {
    const db = await openPlanCacheDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(PLAN_IDB_STORE, 'readonly');
      const getReq = tx.objectStore(PLAN_IDB_STORE).get(cacheKey);
      getReq.onsuccess = () => resolve((getReq.result as CachedPanchapadiEntry) || null);
      getReq.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeCachedPlan(entry: CachedPanchapadiEntry): Promise<void> {
  try {
    const db = await openPlanCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PLAN_IDB_STORE, 'readwrite');
      tx.objectStore(PLAN_IDB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal offline cache failure
  }
}

export function PanchapadiLessonPlanGenerator({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const { apiFetch, schoolConfig } = useAuthRbac();
  const schoolNameDisplay = isOr
    ? schoolConfig?.nameOr || 'ସ୍କୁଲ୍ ସହାୟକ'
    : schoolConfig?.nameEn || 'School Sahayak';

  // Taxonomy
  const [classes, setClasses] = useState<TaxonomyClass[]>([]);
  const [loadingTax, setLoadingTax] = useState(true);
  const [taxError, setTaxError] = useState<string | null>(null);

  // Saved school drafts/published plans
  const [schoolPlans, setSchoolPlans] = useState<PanchapadiPlanV11[]>([]);

  // Form controls
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [customTopic, setCustomTopic] = useState('');
  const [planLanguage, setPlanLanguage] = useState<'or' | 'en' | 'bilingual'>(
    lang === 'or' ? 'or' : 'bilingual'
  );
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [loInput, setLoInput] = useState('');
  const [loDraftList, setLoDraftList] = useState<string[]>([]);

  // Sync default output language when global language toggle changes
  useEffect(() => {
    setPlanLanguage(lang === 'or' ? 'or' : 'bilingual');
  }, [lang]);

  // Active plan state
  const [plan, setPlan] = useState<PanchapadiPlanV11 | null>(null);

  useEffect(() => {
    if (!plan) return;
    void saveOfflineMaterial<PanchapadiPlanV11>({
      id: `panchapadi_${plan.id}`,
      kind: 'panchapadi',
      title: `${plan.chapterTitleEn || plan.chapterTitleOr} (${plan.className})`,
      subtitle: `${plan.subject} · ${plan.totalMinutes} min`,
      payload: plan,
    });
  }, [plan]);
  const [groundingMode, setGroundingMode] = useState<'google_sheet_cms' | 'vector_plus_syllabus' | 'syllabus_bound' | null>(null);
  const [groundingChunks, setGroundingChunks] = useState(0);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);
  const [editing, setEditing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regenStepKey, setRegenStepKey] = useState<string | null>(null);
  const [publishingStatus, setPublishingStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [planFromCache, setPlanFromCache] = useState(false);
  const [rateLimitWait, setRateLimitWait] = useState<{
    secondsLeft: number;
    attempt: number;
    maxAttempts: number;
    action: 'generate' | 'step';
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const memoryCacheRef = useRef<Map<string, CachedPanchapadiEntry>>(new Map());
  const skipRateLimitWaitRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const loadSchoolPlans = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/school/chapters');
      if (!resp.ok) return;
      const data = (await resp.json()) as { chapters?: PanchapadiPlanV11[] };
      if (Array.isArray(data.chapters)) {
        setSchoolPlans(data.chapters.map(normalizePlanToOfficialFormat));
      }
    } catch {
      // Transient offline state
    }
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingTax(true);
      setTaxError(null);
      try {
        const resp = await fetch('/api/k10/taxonomy');
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Could not load K-10 syllabus.');
        if (!active) return;
        const list = Array.isArray(data.classes) ? (data.classes as TaxonomyClass[]) : [];
        setClasses(list);
        const preferred = list.find((c) => c.id === 'Class 10') ?? list[0];
        if (preferred) {
          setClassId(preferred.id);
          const firstSubj = preferred.subjects[0];
          if (firstSubj) {
            setSubjectId(firstSubj.id);
            setChapterId(firstSubj.chapters[0]?.id ?? '');
          }
        }
      } catch (err) {
        if (!active) return;
        setTaxError(err instanceof Error ? err.message : 'Syllabus load failed.');
      } finally {
        if (active) setLoadingTax(false);
      }
    };
    void load();
    void loadSchoolPlans();
    return () => {
      active = false;
    };
  }, [loadSchoolPlans]);

  const activeClass = useMemo(() => classes.find((c) => c.id === classId) ?? null, [classes, classId]);
  const activeSubject = useMemo(
    () => activeClass?.subjects.find((s) => s.id === subjectId) ?? null,
    [activeClass, subjectId]
  );
  const activeChapter = useMemo(
    () => activeSubject?.chapters.find((ch) => ch.id === chapterId) ?? null,
    [activeSubject, chapterId]
  );

  const activeCacheKey = useMemo(() => {
    if (!activeClass || !activeSubject) return '';
    return buildPlanCacheKey(
      activeClass.id,
      activeSubject.id,
      activeChapter?.id || '',
      planLanguage,
      durationMinutes,
      customTopic
    );
  }, [activeClass, activeSubject, activeChapter, planLanguage, durationMinutes, customTopic]);

  const persistPlanToCache = useCallback(
    (
      targetPlan: PanchapadiPlanV11,
      meta?: {
        cacheKey?: string;
        groundingMode?: 'google_sheet_cms' | 'vector_plus_syllabus' | 'syllabus_bound' | null;
        groundingChunks?: number;
        groundingSources?: GroundingSource[];
      }
    ) => {
      const key =
        meta?.cacheKey ||
        buildPlanCacheKey(
          targetPlan.className,
          targetPlan.subject,
          targetPlan.chapterId || '',
          targetPlan.language,
          targetPlan.totalMinutes || durationMinutes,
          customTopic
        );
      const entry: CachedPanchapadiEntry = {
        cacheKey: key,
        cachedAt: new Date().toISOString(),
        groundingMode: meta?.groundingMode !== undefined ? meta.groundingMode : groundingMode,
        groundingChunks: meta?.groundingChunks !== undefined ? meta.groundingChunks : groundingChunks,
        groundingSources:
          meta?.groundingSources !== undefined ? meta.groundingSources : groundingSources,
        plan: normalizePlanToOfficialFormat(targetPlan),
      };
      memoryCacheRef.current.set(key, entry);
      void writeCachedPlan(entry);
    },
    [customTopic, durationMinutes, groundingChunks, groundingMode, groundingSources]
  );

  // Auto-restore cached lesson plan on (class, subject, chapter, language, duration) revisit
  useEffect(() => {
    if (!activeClass || !activeSubject || !activeCacheKey) return;
    let alive = true;

    const applyEntry = (entry: CachedPanchapadiEntry) => {
      setPlan(normalizePlanToOfficialFormat(entry.plan));
      setGroundingMode(entry.groundingMode);
      setGroundingChunks(entry.groundingChunks);
      setGroundingSources(entry.groundingSources);
      setPlanFromCache(true);
      setEditing(false);
    };

    const memHit = memoryCacheRef.current.get(activeCacheKey);
    if (memHit) {
      applyEntry(memHit);
      return;
    }

    void readCachedPlan(activeCacheKey).then((idbHit) => {
      if (!alive) return;
      if (idbHit) {
        memoryCacheRef.current.set(activeCacheKey, idbHit);
        applyEntry(idbHit);
        return;
      }
      if (!customTopic.trim() && activeChapter) {
        const serverMatch = schoolPlans.find(
          (sp) =>
            sp.className === activeClass.id &&
            sp.subject === activeSubject.id &&
            sp.language === planLanguage &&
            (sp.chapterId === activeChapter.id ||
              sp.chapterTitleEn.toLowerCase() === activeChapter.titleEn.toLowerCase())
        );
        if (serverMatch) {
          const entry: CachedPanchapadiEntry = {
            cacheKey: activeCacheKey,
            cachedAt: serverMatch.updatedAt,
            groundingMode: null,
            groundingChunks: 0,
            groundingSources: [],
            plan: normalizePlanToOfficialFormat(serverMatch),
          };
          memoryCacheRef.current.set(activeCacheKey, entry);
          void writeCachedPlan(entry);
          applyEntry(entry);
          return;
        }
      }
      setPlanFromCache(false);
    });

    return () => {
      alive = false;
    };
  }, [activeCacheKey, activeClass, activeSubject, activeChapter, customTopic, planLanguage, schoolPlans]);

  const handleClassChange = (nextClassId: string) => {
    setClassId(nextClassId);
    const cls = classes.find((c) => c.id === nextClassId);
    const firstSubj = cls?.subjects[0];
    setSubjectId(firstSubj?.id ?? '');
    setChapterId(firstSubj?.chapters[0]?.id ?? '');
    setCustomTopic('');
  };

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    const subj = activeClass?.subjects.find((s) => s.id === nextSubjectId);
    setChapterId(subj?.chapters[0]?.id ?? '');
    setCustomTopic('');
  };

  const addLoCode = (targetPlan: boolean) => {
    const val = loInput.trim();
    if (!val) return;
    if (targetPlan && plan) {
      if (plan.loCodes.length >= 3) return;
      setPlan({ ...plan, loCodes: [...plan.loCodes, val] });
    } else {
      if (loDraftList.length >= 3) return;
      setLoDraftList((prev) => [...prev, val]);
    }
    setLoInput('');
  };

  const handleGenerate = async (forceRefresh = false) => {
    if (!activeClass || !activeSubject) return;
    const cacheKey = buildPlanCacheKey(
      activeClass.id,
      activeSubject.id,
      activeChapter?.id || '',
      planLanguage,
      durationMinutes,
      customTopic
    );

    setErrorMsg(null);
    setNoticeMsg(null);
    setEditing(false);

    if (!forceRefresh) {
      const memHit = memoryCacheRef.current.get(cacheKey);
      const cached = memHit || (await readCachedPlan(cacheKey));
      if (cached) {
        memoryCacheRef.current.set(cacheKey, cached);
        setPlan(normalizePlanToOfficialFormat(cached.plan));
        setGroundingMode(cached.groundingMode);
        setGroundingChunks(cached.groundingChunks);
        setGroundingSources(cached.groundingSources);
        setPlanFromCache(true);
        setNoticeMsg(
          isOr
            ? 'ସଂରକ୍ଷିତ କ୍ୟାଚ୍‌ରୁ ପାଠ୍ୟ ଟୀକା ଖୋଲିଲା (କୌଣସି ନୂଆ AI କଲ୍ ହେଲା ନାହିଁ)।'
            : 'Loaded instantly from local cache (no Gemini API quota used).'
        );
        return;
      }
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setGenerating(true);
    setRateLimitWait(null);
    skipRateLimitWaitRef.current = false;

    const maxRateLimitRetries = 3;
    try {
      for (let attempt = 0; attempt <= maxRateLimitRetries; attempt += 1) {
        const resp = await apiFetch('/api/k10/panchapadi', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            className: activeClass.id,
            subject: activeSubject.id,
            chapterId: activeChapter?.id || undefined,
            chapterTitle: activeChapter?.titleEn || customTopic.trim(),
            customTopic: customTopic.trim() || undefined,
            language: planLanguage,
            durationMinutes,
            loCodesInput: loDraftList.length > 0 ? loDraftList : undefined,
          }),
        });
        const data = await resp.json().catch(() => ({}));

        if (isRateLimitError(resp.status, String(data?.error || ''))) {
          if (attempt < maxRateLimitRetries) {
            const waitSec = extractRetryAfterSeconds(resp, data, Math.min(30, 8 * 2 ** attempt));
            await waitWithCountdown(
              waitSec,
              (secondsLeft) =>
                setRateLimitWait(
                  secondsLeft > 0
                    ? {
                        secondsLeft,
                        attempt: attempt + 1,
                        maxAttempts: maxRateLimitRetries,
                        action: 'generate',
                      }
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

        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Could not generate Panchapadi lesson note.');
        }

        const normalized = normalizePlanToOfficialFormat(data.plan as PanchapadiPlanV11);
        const nextMode: 'google_sheet_cms' | 'vector_plus_syllabus' | 'syllabus_bound' =
          data.grounding?.mode ?? 'syllabus_bound';
        const nextChunkCount = Number(data.grounding?.indexedSourceCount ?? 0);
        const nextSources: GroundingSource[] = Array.isArray(data.grounding?.sources)
          ? data.grounding.sources
          : [];

        setPlan(normalized);
        setGroundingMode(nextMode);
        setGroundingChunks(nextChunkCount);
        setGroundingSources(nextSources);
        setPlanFromCache(false);
        persistPlanToCache(normalized, {
          cacheKey,
          groundingMode: nextMode,
          groundingChunks: nextChunkCount,
          groundingSources: nextSources,
        });
        setNoticeMsg(
          isOr
            ? 'SCERT ପଞ୍ଚପଦୀ ସଂକ୍ଷିପ୍ତ ପାଠ୍ୟ ଟୀକା ପ୍ରସ୍ତୁତ ହୋଇଛି (କ୍ୟାଚ୍‌ରେ ସଞ୍ଚିତ)।'
            : 'Compact SCERT 5-step Panchapadi lesson note ready and cached locally.'
        );
        await loadSchoolPlans();
        break;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setRateLimitWait(null);
      setGenerating(false);
    }
  };

  const handleRegenerateStep = async (step: PanchapadiStepV11) => {
    if (!plan) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setRegenStepKey(step.stepKey);
    setErrorMsg(null);
    setRateLimitWait(null);
    skipRateLimitWaitRef.current = false;

    const maxRateLimitRetries = 3;
    try {
      for (let attempt = 0; attempt <= maxRateLimitRetries; attempt += 1) {
        const resp = await apiFetch('/api/k10/panchapadi/step', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            className: plan.className,
            subject: plan.subject,
            chapterTitle: plan.chapterTitleEn,
            stepKey: step.stepKey,
            minutes: step.minutes,
            language: plan.language,
            loCodes: plan.loCodes,
          }),
        });
        const data = await resp.json().catch(() => ({}));

        if (isRateLimitError(resp.status, String(data?.error || ''))) {
          if (attempt < maxRateLimitRetries) {
            const waitSec = extractRetryAfterSeconds(resp, data, Math.min(30, 8 * 2 ** attempt));
            await waitWithCountdown(
              waitSec,
              (secondsLeft) =>
                setRateLimitWait(
                  secondsLeft > 0
                    ? {
                        secondsLeft,
                        attempt: attempt + 1,
                        maxAttempts: maxRateLimitRetries,
                        action: 'step',
                      }
                    : null
                ),
              { signal: controller.signal, skipRef: skipRateLimitWaitRef }
            );
            continue;
          }
          throw new Error(
            isOr
              ? 'AI କୋଟା ସାମୟିକ ଭାବେ ପୂର୍ଣ୍ଣ ଅଛି। କିଛି ସମୟ ପରେ ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'AI quota is temporarily reached. Please retry in a moment.'
          );
        }

        if (!resp.ok || !data.ok) throw new Error(data.error || 'Could not regenerate step.');
        const nextStep = data.step as PanchapadiStepV11;
        const updatedPlan: PanchapadiPlanV11 = {
          ...plan,
          steps: plan.steps.map((s) => (s.stepKey === step.stepKey ? nextStep : s)),
        };
        setPlan(updatedPlan);
        persistPlanToCache(updatedPlan, { cacheKey: activeCacheKey || undefined });
        setNoticeMsg(
          isOr ? `"${step.titleOr}" ପୁନଃ ପ୍ରସ୍ତୁତ ହେଲା।` : `Refreshed "${step.titleOr}".`
        );
        break;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : 'Step refresh failed.');
    } finally {
      setRateLimitWait(null);
      setRegenStepKey(null);
    }
  };

  const handleTransitionStatus = async (nextStatus: PanchapadiPlanV11['status']) => {
    if (!plan) return;
    setPublishingStatus(nextStatus);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const resp = await apiFetch('/api/k10/panchapadi/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: plan.id,
          status: nextStatus,
          loCodes: plan.loCodes,
          steps: plan.steps,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Could not update status.');
      const normalized = normalizePlanToOfficialFormat(data.plan as PanchapadiPlanV11);
      setPlan(normalized);
      persistPlanToCache(normalized, { cacheKey: activeCacheKey || undefined });
      setEditing(false);
      setNoticeMsg(
        nextStatus === 'published'
          ? isOr
            ? 'ପ୍ରକାଶିତ ହେଲା — ଛାତ୍ରମାନେ ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀରେ ଦେଖିପାରିବେ (LO କୋଡ୍ ବିନା)।'
            : 'Published — visible read-only in Student Library (LO codes remain teacher-only).'
          : isOr
            ? `ସ୍ଥିତି: ${STATUS_BADGE[nextStatus].labelOr}`
            : `Saved as ${STATUS_BADGE[nextStatus].labelEn}.`
      );
      await loadSchoolPlans();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setPublishingStatus(null);
    }
  };

  const updateStepField = (stepKey: PanchapadiStepKey, patch: Partial<PanchapadiStepV11>) => {
    if (!plan) return;
    const nextSteps = plan.steps.map((s) => {
      if (s.stepKey !== stepKey) return s;
      const merged = { ...s, ...patch };
      return {
        ...merged,
        summary: merged.teacherPrompts.join(' • '),
      };
    });
    const totalMinutes = nextSteps.reduce((acc, s) => acc + (Number(s.minutes) || 0), 0);
    const updatedPlan = { ...plan, steps: nextSteps, totalMinutes };
    setPlan(updatedPlan);
    persistPlanToCache(updatedPlan, { cacheKey: activeCacheKey || undefined });
  };

  const handleCopy = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(formatPlanText(plan, schoolNameDisplay));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const whatsappHref = useMemo(() => {
    if (!plan) return '';
    return `https://wa.me/?text=${encodeURIComponent(
      formatPlanText(plan, schoolNameDisplay).slice(0, 1700)
    )}`;
  }, [plan, schoolNameDisplay]);

  const readAloudText = useMemo(() => {
    if (!plan) return '';
    return [
      `${schoolNameDisplay}. ${plan.className} ${plan.subject}, ${plan.chapterTitleOr}.`,
      ...plan.steps.map((s) => `${s.titleOr}: ${s.teacherPrompts.join('. ')}`),
    ].join(' ');
  }, [plan, schoolNameDisplay]);

  return (
    <div className="space-y-5">
      {/* CONFIGURATION PANEL */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3.5 space-y-1">
          <p className="text-xs font-semibold text-emerald-800">
            Odisha SCERT Official Format · 1-Page A4 Lesson Note (40–45 min)
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
            {isOr ? 'ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଯୋଜନା ନିର୍ମାତା' : 'Panchapadi Lesson Plan Generator'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            {OFFICIAL_STEPS.map((s) => s.shortOdia).join(' · ')} —{' '}
            {isOr
              ? 'ସଂକ୍ଷିପ୍ତ, ସାରଣୀ-ଆଧାରିତ, ଶ୍ରେଣୀଗୃହ ଉପଯୋଗୀ ଓ ଅପଲୋଡ୍ PDF ସହ ସଂଯୁକ୍ତ।'
              : 'Concise, tabular, classroom-ready, grounded in your uploaded PDF chunks.'}
          </p>
        </div>

        {taxError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            {taxError}
          </div>
        )}

        {loadingTax && classes.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-800" />
            <span>{isOr ? 'ପାଠ୍ୟକ୍ରମ ଲୋଡ୍ ହେଉଛି...' : 'Loading BSE Odisha syllabus...'}</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="pp-class" className="block text-xs font-bold text-slate-800">
                  {isOr ? 'ଶ୍ରେଣୀ (Class)' : 'Class'}
                </label>
                <select
                  id="pp-class"
                  value={classId}
                  disabled={classes.length === 0}
                  onChange={(e) => handleClassChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {classes.length === 0 ? (
                    <option value="">
                      {isOr ? 'ଗୁଗଲ୍ ସିଟ୍ CMS ରେ କୌଣସି ତଥ୍ୟ ନାହିଁ' : 'No chapters synced yet in Google Sheet CMS'}
                    </option>
                  ) : (
                    classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isOr ? `${c.labelOr} (${c.labelEn})` : `${c.labelEn} (${c.labelOr})`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="pp-subject" className="block text-xs font-bold text-slate-800">
                  {isOr ? 'ବିଷୟ (Subject)' : 'Subject'}
                </label>
                <select
                  id="pp-subject"
                  value={subjectId}
                  disabled={!activeClass || activeClass.subjects.length === 0}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {(activeClass?.subjects ?? []).length === 0 ? (
                    <option value="">
                      {isOr ? 'କୌଣସି ବିଷୟ ନାହିଁ' : 'No subjects indexed yet'}
                    </option>
                  ) : (
                    (activeClass?.subjects ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {isOr ? `${s.nameOr} (${s.nameEn})` : `${s.nameEn} (${s.nameOr})`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="pp-chapter" className="block text-xs font-bold text-slate-800">
                  {isOr ? 'ଅଧ୍ୟାୟ (Chapter)' : 'Chapter'}
                </label>
                <select
                  id="pp-chapter"
                  value={chapterId}
                  disabled={!activeSubject || activeSubject.chapters.length === 0}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] disabled:bg-slate-100 disabled:text-slate-500 font-odia"
                >
                  {(activeSubject?.chapters ?? []).length === 0 ? (
                    <option value="">
                      {isOr ? 'କୌଣସି ଅଧ୍ୟାୟ ନାହିଁ' : 'No chapters indexed yet'}
                    </option>
                  ) : (
                    filterRealChapters(activeSubject?.chapters ?? [], activeSubject?.nameEn).map((ch, idx) => (
                      <option key={ch.id} value={ch.id}>
                        {formatNumberedChapterOption(
                          ch.chapter_number ?? ch.chapterNumber,
                          isOr ? ch.titleOr || ch.chapter_title || ch.titleEn : ch.chapter_title || ch.titleEn || ch.titleOr,
                          idx,
                          ch.titleOr
                        )}
                      </option>
                    ))
                  )}
                </select>
                {activeChapter?.indexedChunkCount ? (
                  <p className="text-[11px] font-medium text-emerald-800 flex items-center gap-1">
                    <Database className="w-3 h-3 shrink-0" />
                    <span>
                      {isOr
                        ? `ଅପଲୋଡ୍ PDF ସହ ସଂଯୁକ୍ତ (${activeChapter.indexedChunkCount} ଖଣ୍ଡ)`
                        : `Grounded in ${activeChapter.indexedChunkCount} indexed PDF chunk(s)`}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="lg:col-span-2 space-y-1">
                <label htmlFor="pp-custom" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'ଉପ-ପ୍ରସଙ୍ଗ (ଇଚ୍ଛାଧୀନ)' : 'Focus sub-topic (optional)'}
                </label>
                <input
                  id="pp-custom"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder={isOr ? 'ଯେପରି: ଓମ୍‌ଙ୍କ ନିୟମ...' : 'e.g. Ohm’s law, photosynthesis...'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[40px]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="pp-lang" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'ଭାଷା' : 'Note Language'}
                </label>
                <select
                  id="pp-lang"
                  value={planLanguage}
                  onChange={(e) => setPlanLanguage(e.target.value as 'or' | 'en' | 'bilingual')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[40px]"
                >
                  <option value="or">ଓଡ଼ିଆ (Odia)</option>
                  <option value="bilingual">Bilingual (Odia + EN)</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="pp-duration" className="block text-xs font-semibold text-slate-600">
                  {isOr ? 'କାଳ / ସମୟ (ମିନିଟ୍)' : 'Period (min)'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="pp-duration"
                    type="number"
                    min={30}
                    max={60}
                    value={durationMinutes}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) setDurationMinutes(v);
                    }}
                    className="w-16 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-900 min-h-[40px] tabular-nums"
                  />
                  {[40, 45].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMinutes(m)}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer min-h-[40px] ${
                        durationMinutes === m
                          ? 'bg-slate-950 text-white border-slate-950'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scoped LO Code Input (ONLY inside Panchapadi module) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="pp-lo-input" className="text-xs font-bold text-slate-800">
                  {isOr
                    ? 'ଶିକ୍ଷଣ ଫଳାଫଳ କୋଡ୍ (LO Code — କେବଳ ପଞ୍ଚପଦୀ ହେଡର୍ ପାଇଁ)'
                    : 'Learning Outcome (LO) Code — scoped strictly to this Panchapadi note'}
                </label>
                <span className="text-[11px] text-slate-500">
                  {isOr ? 'ଖਾਲੀ ଛାଡ଼ିଲେ AI ପ୍ରସ୍ତୁତ କରିବ' : 'Auto-assigned if left blank'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  id="pp-lo-input"
                  type="text"
                  value={loInput}
                  onChange={(e) => setLoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addLoCode(Boolean(plan));
                    }
                  }}
                  placeholder="e.g. SCERT-LO-10-SCI-01"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={() => addLoCode(Boolean(plan))}
                  className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଯୋଗ' : 'Add'}</span>
                </button>
              </div>
              {loDraftList.length > 0 && !plan && (
                <div className="flex flex-wrap gap-1.5">
                  {loDraftList.map((code, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-800"
                    >
                      <span>{code}</span>
                      <button
                        type="button"
                        aria-label="Remove LO code"
                        onClick={() => setLoDraftList((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {planFromCache && (
                <button
                  type="button"
                  disabled={generating || !activeClass || !activeSubject}
                  onClick={() => void handleGenerate(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-[44px] cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
                  <span>{isOr ? 'ନୂଆକରି ତିଆରି' : 'Regenerate Fresh'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={generating || !activeClass || !activeSubject}
                onClick={() => void handleGenerate(false)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {rateLimitWait
                        ? isOr
                          ? `ପୁନଃ ଚେଷ୍ଟା ${rateLimitWait.secondsLeft}s...`
                          : `Retrying in ${rateLimitWait.secondsLeft}s...`
                        : isOr
                          ? 'ପ୍ରସ୍ତୁତ ହେଉଛି...'
                          : 'Generating...'}
                    </span>
                  </>
                ) : (
                  <span>
                    {planFromCache
                      ? isOr
                        ? 'କ୍ୟାଚ୍‌ରୁ ଖୋଲନ୍ତୁ'
                        : 'Open Cached Note'
                      : isOr
                        ? 'ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଟୀକା ତିଆରି କରନ୍ତୁ'
                        : 'Generate Panchapadi Note'}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {rateLimitWait && (
        <div
          role="status"
          aria-live="polite"
          className="no-print print:hidden rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-950"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="text-xs sm:text-sm">
              <p className="font-bold">
                {isOr
                  ? `AI କୋଟା ସାମୟିକ ଭାବେ ପୂର୍ଣ୍ଣ — ${rateLimitWait.secondsLeft} ସେକେଣ୍ଡ୍ ପରେ ସ୍ୱୟଂଚାଳିତ ପୁନଃ ଚେଷ୍ଟା`
                  : `Rate limit reached — retrying automatically in ${rateLimitWait.secondsLeft}s`}
              </p>
              <p className="text-amber-800 tabular-nums">
                {isOr
                  ? `ପ୍ରୟାସ ${rateLimitWait.attempt}/${rateLimitWait.maxAttempts}। ପୂର୍ବରୁ ତିଆରି ହୋଇଥିବା ଅଧ୍ୟାୟଗୁଡ଼ିକ କ୍ୟାଚ୍‌ରୁ ତୁରନ୍ତ ଖୋଲିବ।`
                  : `Attempt ${rateLimitWait.attempt}/${rateLimitWait.maxAttempts}. Previously generated chapters stay available from cache.`}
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

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div className="no-print print:hidden rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* COMPACT 1-PAGE A4 PRINTABLE PANCHAPADI NOTE */}
      {plan && (
        <article className="print-paper-sheet rounded-2xl border border-slate-300 bg-white p-4 sm:p-6 space-y-3.5 print:p-0 print:space-y-2.5 print:border-0">
          {/* Toolbar (Screen Only) */}
          <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-bold ${STATUS_BADGE[plan.status].cls}`}
              >
                {isOr ? STATUS_BADGE[plan.status].labelOr : STATUS_BADGE[plan.status].labelEn}
              </span>
              {planFromCache && (
                <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {isOr ? 'କ୍ୟାଚ୍‌ରୁ ଲୋଡ୍' : 'Cached'}
                </span>
              )}
              {groundingMode && (
                <span className="text-xs text-slate-600 inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {groundingMode === 'google_sheet_cms' || groundingMode === 'vector_plus_syllabus'
                      ? `${groundingChunks} Google Sheet CMS resource(s)`
                      : 'SCERT syllabus bound'}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReadAloudButton text={readAloudText} lang={lang} />
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer ${
                  editing
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{editing ? (isOr ? 'ସମ୍ପାଦନା ବନ୍ଦ' : 'Done') : isOr ? 'ସମ୍ପାଦନା' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[36px] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isOr ? 'କପି ହେଲା' : 'Copied') : isOr ? 'କପି' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white min-h-[36px] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isOr ? 'ପ୍ରିଣ୍ଟ / PDF ସେଭ୍' : 'Print / Save as PDF'}</span>
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-semibold min-h-[36px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Workflow Buttons (Screen Only) */}
          <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <p className="text-[11px] sm:text-xs text-slate-600">
              {groundingSources.length > 0
                ? `${isOr ? 'ସଂଯୁକ୍ତ PDF ଉତ୍ସ:' : 'PDF Sources:'} ${groundingSources
                    .slice(0, 3)
                    .map((s) => `${s.topic} (${s.pageHint})`)
                    .join(' · ')}`
                : isOr
                  ? 'ପ୍ରକାଶ କଲେ ଛାତ୍ରମାନେ ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀରେ ଦେଖିପାରିବେ (LO କୋଡ୍ ବିନା)।'
                  : 'Publish to share read-only summary with students (LO code stays teacher-only).'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={publishingStatus !== null}
                onClick={() => void handleTransitionStatus('draft')}
                className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                {publishingStatus === 'draft' ? '...' : isOr ? 'ଡ୍ରାଫ୍ଟ' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={publishingStatus !== null}
                onClick={() => void handleTransitionStatus('review')}
                className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 cursor-pointer"
              >
                {publishingStatus === 'review' ? '...' : isOr ? 'ସମୀକ୍ଷା' : 'Review'}
              </button>
              <button
                type="button"
                disabled={publishingStatus !== null}
                onClick={() => void handleTransitionStatus('published')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 px-3 py-1 text-xs font-bold text-white cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>{publishingStatus === 'published' ? '...' : isOr ? 'ପ୍ରକାଶ' : 'Publish'}</span>
              </button>
            </div>
          </div>

          {/* 1-PAGE A4 PRINTABLE OFFICIAL SCERT PANCHAPADI HEADER */}
          <div className="border-2 border-slate-900 rounded-lg overflow-hidden print:rounded-none">
            <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 print:py-2 print:px-3">
              <div>
                <p className="text-[11px] font-medium text-slate-200 leading-tight">
                  ଓଡ଼ିଶା ସରକାର / SCERT — ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଯୋଜନା (Panchapadi Lesson Note)
                </p>
                <h3 className="text-base sm:text-lg font-bold tracking-tight leading-tight print:text-[13pt]">
                  {schoolConfig?.nameEn || 'School Sahayak'}
                  {schoolConfig?.nameOr && schoolConfig.nameOr !== schoolConfig.nameEn
                    ? ` (${schoolConfig.nameOr})`
                    : ''}
                </h3>
              </div>
              <span className="text-xs font-semibold tabular-nums text-slate-100">
                {plan.totalMinutes} {isOr ? 'ମିନିଟ୍' : 'min'} · {plan.language.toUpperCase()}
              </span>
            </div>

            {/* Compact Metadata Grid */}
            <table className="w-full border-collapse text-xs sm:text-[13px] print:text-[9.5pt]">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 w-[18%]">
                    {isOr ? 'ଶ୍ରେଣୀ (Class)' : 'Class'}
                  </td>
                  <td className="border-r border-slate-300 px-3 py-1.5 font-semibold text-slate-950 w-[32%]">
                    {plan.className}
                  </td>
                  <td className="border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 w-[18%]">
                    {isOr ? 'ବିଷୟ (Subject)' : 'Subject'}
                  </td>
                  <td className="px-3 py-1.5 font-semibold text-slate-950 w-[32%]">
                    {plan.subject}
                  </td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800">
                    {isOr ? 'ଅଧ୍ୟାୟ / ପ୍ରସଙ୍ଗ' : 'Chapter / Topic'}
                  </td>
                  <td className="border-r border-slate-300 px-3 py-1.5 font-semibold text-slate-950">
                    {plan.chapterTitleOr !== plan.chapterTitleEn
                      ? `${plan.chapterTitleOr} (${plan.chapterTitleEn})`
                      : plan.chapterTitleOr}
                  </td>
                  <td className="border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800">
                    {isOr ? 'କାଳ / ସମୟ' : 'Period / Duration'}
                  </td>
                  <td className="px-3 py-1.5 font-semibold text-slate-950 tabular-nums">
                    1 Period · {plan.totalMinutes} {isOr ? 'ମିନିଟ୍' : 'mins'}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-300 bg-emerald-50/70 px-3 py-1.5 font-bold text-emerald-950 align-top">
                    {isOr ? 'ଶିକ୍ଷଣ ଫଳାଫଳ କୋଡ୍ (LO Code)' : 'LO Code (ଶିକ୍ଷଣ ଫଳାଫଳ କୋଡ୍)'}
                  </td>
                  <td colSpan={3} className="bg-emerald-50/30 px-3 py-1.5 text-slate-950">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {plan.loCodes.map((code, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 font-semibold">
                          <span>{code}</span>
                          {editing && (
                            <button
                              type="button"
                              onClick={() =>
                                setPlan({ ...plan, loCodes: plan.loCodes.filter((_, i) => i !== idx) })
                              }
                              className="no-print print:hidden text-slate-400 hover:text-rose-700 cursor-pointer"
                              aria-label="Remove LO code"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* COMPACT 5-STEP OFFICIAL SCERT PANCHAPADI TABLE */}
          <div className="overflow-x-auto border-2 border-slate-900 rounded-lg print:rounded-none">
            <table className="w-full border-collapse text-xs sm:text-[13px] print:text-[9.5pt]">
              <thead>
                <tr className="bg-slate-100 border-b-2 border-slate-900 text-left">
                  <th className="border-r border-slate-400 px-3 py-2 font-bold text-slate-950 w-[30%]">
                    {isOr ? 'ପଞ୍ଚପଦୀ ସୋପାନ ଓ ସମୟ' : 'Panchapadi Step & Time'}
                  </th>
                  <th className="border-r border-slate-400 px-3 py-2 font-bold text-slate-950 w-[52%]">
                    {isOr
                      ? 'ମୁଖ୍ୟ ଶ୍ରେଣୀଗୃହ କାର୍ଯ୍ୟ (୨–୩ ସଂକ୍ଷିପ୍ତ ବିନ୍ଦୁ)'
                      : 'Classroom Actions (2–3 Concise Points)'}
                  </th>
                  <th className="px-3 py-2 font-bold text-slate-950 w-[18%]">
                    {isOr ? 'ଶିକ୍ଷଣ ସାମଗ୍ରୀ (TLM)' : 'TLM / Aid'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400">
                {plan.steps.map((step, idx) => {
                  const official = OFFICIAL_STEPS[idx];
                  const heading = official?.heading ?? step.titleOr;
                  const tlmText = step.resources[0] ?? '';

                  return (
                    <tr key={step.stepKey} className="align-top break-inside-avoid">
                      <td className="border-r border-slate-400 bg-slate-50/70 px-3 py-2.5 print:py-2">
                        <p className="font-bold text-slate-950 leading-snug">{heading}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          {editing ? (
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                              <input
                                type="number"
                                min={1}
                                max={45}
                                value={step.minutes}
                                onChange={(e) =>
                                  updateStepField(step.stepKey, {
                                    minutes: Math.max(1, Math.min(45, Number(e.target.value) || 5)),
                                  })
                                }
                                className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-bold tabular-nums"
                              />
                              {isOr ? 'ମି.' : 'min'}
                            </label>
                          ) : (
                            <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                              {step.minutes} {isOr ? 'ମିନିଟ୍' : 'min'}
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={regenStepKey !== null}
                            onClick={() => void handleRegenerateStep(step)}
                            className="no-print print:hidden inline-flex items-center gap-1 rounded border border-slate-300 bg-white hover:bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`w-2.5 h-2.5 ${regenStepKey === step.stepKey ? 'animate-spin' : ''}`}
                            />
                            <span>{isOr ? 'ପୁନଃ' : 'Refresh'}</span>
                          </button>
                        </div>
                      </td>

                      <td className="border-r border-slate-400 px-3 py-2.5 print:py-2">
                        {editing ? (
                          <textarea
                            rows={3}
                            value={step.teacherPrompts.join('\n')}
                            onChange={(e) =>
                              updateStepField(step.stepKey, {
                                teacherPrompts: e.target.value
                                  .split('\n')
                                  .map((l) => l.trim())
                                  .filter(Boolean)
                                  .slice(0, 4),
                              })
                            }
                            placeholder={isOr ? 'ପ୍ରତି ଧାଡ଼ିରେ ଗୋଟିଏ ସଂକ୍ଷିପ୍ତ ବିନ୍ଦୁ...' : 'One concise bullet per line...'}
                            className="w-full rounded border border-slate-300 bg-white p-2 text-xs text-slate-900"
                          />
                        ) : (
                          <ul className="list-disc pl-4 space-y-1 text-slate-900 leading-snug print:space-y-0.5">
                            {step.teacherPrompts.map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                        )}
                      </td>

                      <td className="px-3 py-2.5 print:py-2 text-slate-800">
                        {editing ? (
                          <input
                            type="text"
                            value={tlmText}
                            onChange={(e) =>
                              updateStepField(step.stepKey, {
                                resources: e.target.value.trim() ? [e.target.value] : [],
                              })
                            }
                            placeholder="TLM / Aid"
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          />
                        ) : (
                          <p className="leading-snug">{tlmText || '—'}</p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Compact Official Sign-off Footer Row */}
          <div className="pt-3 flex items-end justify-between text-xs text-slate-700 print:pt-4 print:text-[9pt]">
            <div>
              <p>
                <strong>{isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ:' : 'Teacher:'}</strong> {plan.authorName}
              </p>
              <p>
                <strong>{isOr ? 'ତାରିଖ:' : 'Date:'}</strong>{' '}
                {new Date(plan.updatedAt).toLocaleDateString('en-IN')}
              </p>
            </div>
            <div className="text-right">
              <div className="w-40 border-b border-slate-400 mb-1" />
              <p className="font-semibold">
                {isOr ? 'ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ସ୍ୱାକ୍ଷର' : 'Headmaster Signature'}
              </p>
            </div>
          </div>
        </article>
      )}

      {/* SAVED SCHOOL PLANS */}
      {schoolPlans.length > 0 && (
        <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            {isOr
              ? `ବିଦ୍ୟାଳୟ ପଞ୍ଚପଦୀ ଟୀକା (${schoolPlans.length})`
              : `Saved School Panchapadi Notes (${schoolPlans.length})`}
          </h3>
          <div className="divide-y divide-slate-200">
            {schoolPlans.map((entry) => (
              <div key={entry.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950 truncate">
                    {entry.className} · {entry.subject} — {isOr ? entry.chapterTitleOr : entry.chapterTitleEn}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {entry.totalMinutes} min · {entry.language.toUpperCase()} · {entry.authorName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${STATUS_BADGE[entry.status].cls}`}
                  >
                    {isOr ? STATUS_BADGE[entry.status].labelOr : STATUS_BADGE[entry.status].labelEn}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const normalized = normalizePlanToOfficialFormat(entry);
                      setPlan(normalized);
                      setPlanFromCache(true);
                      persistPlanToCache(normalized);
                      setEditing(false);
                      setNoticeMsg(null);
                    }}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {isOr ? 'ଖୋଲନ୍ତୁ' : 'Open'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
