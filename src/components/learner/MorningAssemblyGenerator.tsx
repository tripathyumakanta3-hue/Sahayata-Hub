import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sunrise,
  Clock,
  Calendar,
  RefreshCw,
  Printer,
  Copy,
  Check,
  Download,
  BookOpen,
  Quote,
  Sparkles,
  HelpCircle,
  Newspaper,
  Globe,
  MapPin,
  Flag,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  RotateCcw,
  Trash2,
  ExternalLink,
  Loader2,
  AlertTriangle,
  Archive,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

type AssemblyLanguage = 'en' | 'or' | 'bilingual';
type QuizDomain = 'Science' | 'Sports' | 'Current Affairs' | 'GK';

interface AssemblyQuizItem {
  id: string;
  category: QuizDomain;
  question: string;
  options: string[];
  correctIndex: number;
  answerText: string;
  funFact: string;
}

interface AssemblyHeadlineItem {
  headline: string;
  detail: string;
}

interface AssemblySourceLink {
  title: string;
  uri: string;
}

interface MorningAssemblyScript {
  id: string;
  dateKey: string;
  displayDate: string;
  schoolName: string;
  lang: AssemblyLanguage;
  generatedAt: string;
  triggeredBy: 'auto_6am' | 'manual';
  openingGreeting: string;
  importanceOfTheDay: {
    title: string;
    summary: string;
    historicalHighlight: string;
  };
  thoughtOfTheDay: {
    quote: string;
    author: string;
    meaning: string;
  };
  wordOfTheDay: {
    word: string;
    pronunciation: string;
    partOfSpeech: string;
    meaningEn: string;
    meaningOr: string;
    exampleSentence: string;
  };
  quizQuestions: AssemblyQuizItem[];
  newsHeadlines: {
    odisha: AssemblyHeadlineItem[];
    india: AssemblyHeadlineItem[];
    world: AssemblyHeadlineItem[];
  };
  closingPledge: string;
  spokenScript: string;
  sources: AssemblySourceLink[];
}

interface MorningAssemblyConfig {
  enabled: boolean;
  scheduleTime: '06:00';
  timezone: 'Asia/Kolkata';
  schoolName: string;
  defaultLang: AssemblyLanguage;
  lastAutoRunDateKey: string | null;
  lastAutoRunAt: string | null;
  lastAutoError: string | null;
}

interface MorningAssemblyGeneratorProps {
  lang: Language;
}

function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '--:--:--';
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function formatIstNow(nowMs: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(nowMs));
  } catch {
    return '';
  }
}

function buildPlainTextScript(script: MorningAssemblyScript): string {
  const lines: string[] = [
    `MORNING ASSEMBLY SCRIPT — ${script.schoolName}`,
    `Date: ${script.displayDate} (${script.dateKey})`,
    `============================================================`,
    ``,
    `OPENING GREETING`,
    script.openingGreeting,
    ``,
    `1. IMPORTANCE OF THE DAY`,
    `${script.importanceOfTheDay.title}`,
    script.importanceOfTheDay.summary,
    script.importanceOfTheDay.historicalHighlight
      ? `Historical Highlight: ${script.importanceOfTheDay.historicalHighlight}`
      : '',
    ``,
    `2. THOUGHT OF THE DAY`,
    `"${script.thoughtOfTheDay.quote}" — ${script.thoughtOfTheDay.author}`,
    `Takeaway: ${script.thoughtOfTheDay.meaning}`,
    ``,
    `3. WORD OF THE DAY`,
    `${script.wordOfTheDay.word} (${script.wordOfTheDay.partOfSpeech}) ${
      script.wordOfTheDay.pronunciation ? `[${script.wordOfTheDay.pronunciation}]` : ''
    }`,
    `English Meaning: ${script.wordOfTheDay.meaningEn}`,
    `Odia Meaning: ${script.wordOfTheDay.meaningOr}`,
    `Example: ${script.wordOfTheDay.exampleSentence}`,
    ``,
    `4. INTERACTIVE ASSEMBLY QUIZ (5 QUESTIONS)`,
    ...script.quizQuestions.flatMap((q, i) => [
      `Q${i + 1} [${q.category}]: ${q.question}`,
      ...q.options.map((o, oi) => `   ${String.fromCharCode(65 + oi)}. ${o}`),
      `   Answer: ${String.fromCharCode(65 + q.correctIndex)} — ${q.answerText}`,
      q.funFact ? `   Fact: ${q.funFact}` : '',
      ``,
    ]),
    `5. MAJOR NEWS HEADLINES`,
    `-- ODISHA --`,
    ...script.newsHeadlines.odisha.map((h, i) => `${i + 1}. ${h.headline}${h.detail ? ` — ${h.detail}` : ''}`),
    ``,
    `-- INDIA --`,
    ...script.newsHeadlines.india.map((h, i) => `${i + 1}. ${h.headline}${h.detail ? ` — ${h.detail}` : ''}`),
    ``,
    `-- WORLD --`,
    ...script.newsHeadlines.world.map((h, i) => `${i + 1}. ${h.headline}${h.detail ? ` — ${h.detail}` : ''}`),
    ``,
    `CLOSING`,
    script.closingPledge,
  ];
  return lines.filter((l) => l !== undefined).join('\n');
}

export function MorningAssemblyGenerator({ lang }: MorningAssemblyGeneratorProps) {
  const isOr = lang === 'or';

  const [config, setConfig] = useState<MorningAssemblyConfig>({
    enabled: true,
    scheduleTime: '06:00',
    timezone: 'Asia/Kolkata',
    schoolName: 'Govt. High School, Odisha',
    defaultLang: lang === 'or' ? 'or' : 'bilingual',
    lastAutoRunDateKey: null,
    lastAutoRunAt: null,
    lastAutoError: null,
  });
  const [schoolNameDraft, setSchoolNameDraft] = useState('Govt. High School, Odisha');
  const [scriptLang, setScriptLang] = useState<AssemblyLanguage>(
    lang === 'or' ? 'or' : 'bilingual'
  );
  const [todayDateKey, setTodayDateKey] = useState<string>('');
  const [targetDateKey, setTargetDateKey] = useState<string>('');
  const [nextRunIso, setNextRunIso] = useState<string | null>(null);
  const [scripts, setScripts] = useState<MorningAssemblyScript[]>([]);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);

  const [isLoadingStore, setIsLoadingStore] = useState(true);
  const [isAutoGenerating, setIsAutoGenerating] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configSavedNotice, setConfigSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Interactive Quiz & News Region states
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [revealedQuizIds, setRevealedQuizIds] = useState<Record<string, boolean>>({});
  const [newsRegionTab, setNewsRegionTab] = useState<'all' | 'odisha' | 'india' | 'world'>('all');

  const fetchAssemblyState = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingStore(true);
    try {
      const resp = await fetch('/api/teacher/morning-assembly');
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not load morning assembly scheduler.');
      }
      if (data.config) {
        setConfig(data.config);
        setSchoolNameDraft((prev) =>
          silent && prev.trim() ? prev : data.config.schoolName || prev
        );
        if (!silent) {
          setScriptLang(data.config.defaultLang || 'bilingual');
        }
      }
      if (data.todayDateKey) {
        setTodayDateKey(data.todayDateKey);
        setTargetDateKey((prev) => prev || data.todayDateKey);
      }
      if (data.nextRunIso) setNextRunIso(data.nextRunIso);
      setIsAutoGenerating(Boolean(data.isAutoGenerating));
      const fetchedScripts: MorningAssemblyScript[] = Array.isArray(data.scripts)
        ? data.scripts
        : [];
      setScripts(fetchedScripts);
      setActiveScriptId((prev) => {
        if (prev && fetchedScripts.some((s) => s.id === prev)) return prev;
        return fetchedScripts[0]?.id ?? null;
      });
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to connect to assembly scheduler.'
        );
      }
    } finally {
      if (!silent) setIsLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    void fetchAssemblyState(false);
  }, [fetchAssemblyState]);

  // Live 1-second clock & countdown to next 6:00 AM IST
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Poll cleanly while automated 6:00 AM generation is running on the server
  useEffect(() => {
    if (!isAutoGenerating) return;
    const poller = window.setInterval(() => {
      void fetchAssemblyState(true);
    }, 4000);
    return () => window.clearInterval(poller);
  }, [isAutoGenerating, fetchAssemblyState]);

  const activeScript = useMemo(
    () => scripts.find((s) => s.id === activeScriptId) ?? scripts[0] ?? null,
    [scripts, activeScriptId]
  );

  // Reset quiz interaction when switching scripts
  useEffect(() => {
    setSelectedOptions({});
    setRevealedQuizIds({});
  }, [activeScript?.id]);

  const handleSaveScheduleConfig = async (
    nextOverrides?: Partial<Pick<MorningAssemblyConfig, 'enabled' | 'schoolName' | 'defaultLang'>>
  ) => {
    setIsSavingConfig(true);
    setErrorMsg(null);
    try {
      const payload = {
        enabled: nextOverrides?.enabled ?? config.enabled,
        schoolName: (nextOverrides?.schoolName ?? schoolNameDraft).trim() || config.schoolName,
        defaultLang: nextOverrides?.defaultLang ?? scriptLang,
      };
      const resp = await fetch('/api/teacher/morning-assembly/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not update schedule settings.');
      }
      setConfig(data.config);
      if (data.nextRunIso) setNextRunIso(data.nextRunIso);
      setConfigSavedNotice(true);
      window.setTimeout(() => setConfigSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save schedule settings.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleGenerateNow = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/teacher/morning-assembly/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: targetDateKey || todayDateKey || undefined,
          schoolName: schoolNameDraft.trim() || config.schoolName,
          lang: scriptLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate morning assembly script.');
      }
      const nextScripts: MorningAssemblyScript[] = Array.isArray(data.scripts)
        ? data.scripts
        : data.script
        ? [data.script, ...scripts]
        : scripts;
      setScripts(nextScripts);
      if (data.script?.id) {
        setActiveScriptId(data.script.id);
      }
      if (data.config) setConfig(data.config);
      if (data.nextRunIso) setNextRunIso(data.nextRunIso);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ପ୍ରାର୍ଥନା ସଭା ସ୍କ୍ରିପ୍ଟ ତିଆରି କରିବାରେ ଅସୁବିଧା ହେଲା।'
          : 'Failed to generate morning assembly script.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteScript = async (id: string) => {
    try {
      const resp = await fetch(`/api/teacher/morning-assembly/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.scripts)) {
        setScripts(data.scripts);
        if (activeScriptId === id) {
          setActiveScriptId(data.scripts[0]?.id ?? null);
        }
      }
    } catch {
      // ignore transient delete failure
    }
  };

  const handleCopyScript = async () => {
    if (!activeScript) return;
    try {
      await navigator.clipboard.writeText(buildPlainTextScript(activeScript));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadTxt = () => {
    if (!activeScript) return;
    const blob = new Blob([buildPlainTextScript(activeScript)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Morning_Assembly_${activeScript.dateKey}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRevealAllQuiz = () => {
    if (!activeScript) return;
    const all: Record<string, boolean> = {};
    for (const q of activeScript.quizQuestions) {
      all[q.id] = true;
    }
    setRevealedQuizIds(all);
  };

  const handleResetQuiz = () => {
    setSelectedOptions({});
    setRevealedQuizIds({});
  };

  const quizStats = useMemo(() => {
    if (!activeScript) return { answered: 0, correct: 0, total: 0 };
    let answered = 0;
    let correct = 0;
    for (const q of activeScript.quizQuestions) {
      if (selectedOptions[q.id] !== undefined) {
        answered++;
        if (selectedOptions[q.id] === q.correctIndex) correct++;
      }
    }
    return { answered, correct, total: activeScript.quizQuestions.length };
  }, [activeScript, selectedOptions]);

  const hasTodayScript = Boolean(
    todayDateKey && scripts.some((s) => s.dateKey === todayDateKey)
  );

  const ttsLang: Language = activeScript?.lang === 'or' ? 'or' : lang;

  return (
    <div className="space-y-6">
      {/* AUTOMATED 6:00 AM DAILY SCHEDULE CONTROL PANEL (Hidden in Print) */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center shrink-0">
              <Sunrise className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-950">
                {isOr
                  ? 'ସ୍ୱୟଂଚାଳିତ ପ୍ରାତଃ ପ୍ରାର୍ଥନା ସଭା ନିର୍ମାତା'
                  : 'Automated Morning Assembly Generator'}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-500 mt-0.5">
                <span>
                  {isOr ? 'ପ୍ରତିଦିନ ସକାଳ ୬:୦୦ (IST) ସ୍ୱୟଂଚାଳିତ' : 'Daily 6:00 AM IST Schedule'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-700 font-semibold">
                  {isOr ? 'IST ସମୟ' : 'IST Now'}: {formatIstNow(nowMs)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-indigo-700 font-semibold">
                  {isOr ? 'ପରବର୍ତ୍ତୀ ୬:୦୦ AM' : 'Next 6:00 AM Run'}:{' '}
                  {formatCountdown(nextRunIso, nowMs)}
                </span>
              </div>
            </div>
          </div>

          {/* 6:00 AM Automation Toggle */}
          <div className="flex items-center gap-3 self-start lg:self-center">
            <button
              type="button"
              role="switch"
              aria-checked={config.enabled}
              disabled={isSavingConfig}
              onClick={() => void handleSaveScheduleConfig({ enabled: !config.enabled })}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap ${
                config.enabled
                  ? 'bg-emerald-800 text-white border-emerald-900 hover:bg-emerald-900'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {config.enabled
                  ? isOr
                    ? 'ସକାଳ ୬:୦୦ ଅଟୋ-ଜେନେରେଟ୍: ଚାଲୁ'
                    : '6:00 AM Auto-Generate: ON'
                  : isOr
                  ? 'ସକାଳ ୬:୦୦ ଅଟୋ-ଜେନେରେଟ୍: ବନ୍ଦ'
                  : '6:00 AM Auto-Generate: OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* School Name, Script Language, Date & Generate Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="assembly-school-name"
              className="block text-xs font-bold text-slate-700"
            >
              {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ' : 'School Name'}
            </label>
            <input
              id="assembly-school-name"
              type="text"
              value={schoolNameDraft}
              onChange={(e) => setSchoolNameDraft(e.target.value)}
              onBlur={() => {
                if (schoolNameDraft.trim() && schoolNameDraft.trim() !== config.schoolName) {
                  void handleSaveScheduleConfig({ schoolName: schoolNameDraft.trim() });
                }
              }}
              placeholder={isOr ? 'ବିଦ୍ୟାଳୟର ନାମ ଲେଖନ୍ତୁ...' : 'Enter school name...'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[44px]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="assembly-lang" className="block text-xs font-bold text-slate-700">
              {isOr ? 'ସ୍କ୍ରିପ୍ଟ ଭାଷା (୬:୦୦ AM ଡିଫଲ୍ଟ)' : 'Script Language (6:00 AM Default)'}
            </label>
            <select
              id="assembly-lang"
              value={scriptLang}
              onChange={(e) => {
                const nextLang = e.target.value as AssemblyLanguage;
                setScriptLang(nextLang);
                void handleSaveScheduleConfig({ defaultLang: nextLang });
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[44px]"
            >
              <option value="bilingual">
                {isOr ? 'ଦ୍ୱିଭାଷୀ (English + ଓଡ଼ିଆ)' : 'Bilingual (English + Odia)'}
              </option>
              <option value="en">{isOr ? 'ଇଂରାଜୀ (English)' : 'English'}</option>
              <option value="or">{isOr ? 'ଓଡ଼ିଆ (Odia)' : 'Odia (ଓଡ଼ିଆ)'}</option>
            </select>
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="assembly-date" className="block text-xs font-bold text-slate-700">
              {isOr ? 'ତାରିଖ' : 'Assembly Date'}
            </label>
            <input
              id="assembly-date"
              type="date"
              value={targetDateKey}
              onChange={(e) => setTargetDateKey(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[44px]"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateNow}
              disabled={isGenerating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap min-h-[44px]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isOr ? 'ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Generating...'}</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>
                    {hasTodayScript && targetDateKey === todayDateKey
                      ? isOr
                        ? 'ଆଜିର ସ୍କ୍ରିପ୍ଟ ପୁନଃ ତିଆରି'
                        : 'Regenerate Script'
                      : isOr
                      ? 'ଏବେ ସ୍କ୍ରିପ୍ଟ ତିଆରି କରନ୍ତୁ'
                      : 'Generate Script Now'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quiet status line for 6:00 AM automation */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {hasTodayScript
                ? isOr
                  ? `ଆଜି (${todayDateKey}) ର ପ୍ରାର୍ଥନା ସଭା ସ୍କ୍ରିପ୍ଟ ପ୍ରସ୍ତୁତ ଅଛି`
                  : `Today's assembly script (${todayDateKey}) is ready`
                : isAutoGenerating
                ? isOr
                  ? 'ସକାଳ ୬:୦୦ ସ୍ୱୟଂଚାଳିତ ସ୍କ୍ରିପ୍ଟ ପ୍ରସ୍ତୁତ ହେଉଛି...'
                  : 'Running scheduled 6:00 AM script generation...'
                : isOr
                ? 'ପ୍ରତିଦିନ ସକାଳ ୬:୦୦ (IST) ରେ ସ୍ୱୟଂଚାଳିତ ନୂଆ ସ୍କ୍ରିପ୍ଟ ତିଆରି ହେବ'
                : 'Automatically prepares a fresh 5-part assembly script every morning at 6:00 AM IST'}
            </span>
            {config.lastAutoRunDateKey && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {isOr ? 'ଶେଷ ଅଟୋ-ରନ୍' : 'Last 6:00 AM Auto-Run'}: {config.lastAutoRunDateKey}
                </span>
              </>
            )}
          </div>
          {configSavedNotice && (
            <span className="text-emerald-700 font-semibold">
              {isOr ? 'ସେଟିଂ ସଞ୍ଚିତ ହେଲା' : 'Schedule settings saved'}
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* LOADING STATE */}
      {(isLoadingStore || (isGenerating && !activeScript) || (isAutoGenerating && !activeScript)) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-5">
          <div className="flex items-center gap-3 text-slate-700">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-700" />
            <span className="text-sm font-semibold">
              {isGenerating || isAutoGenerating
                ? isOr
                  ? 'ଦିନର ମହତ୍ତ୍ୱ, ଚିନ୍ତାଧାରା, ଶବ୍ଦ, ୫ଟି କୁଇଜ୍ ଓ ଓଡ଼ିଶା-ଭାରତ-ବିଶ୍ୱ ଖବର ପ୍ରସ୍ତୁତ ହେଉଛି...'
                  : 'Generating Importance of the Day, Thought, Word of the Day, 5 Quiz Questions & Odisha/India/World Headlines...'
                : isOr
                ? 'ପ୍ରାର୍ଥନା ସଭା ବିବରଣୀ ଲୋଡ୍ ହେଉଛି...'
                : 'Loading morning assembly archive...'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
          </div>
          <div className="h-44 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      )}

      {/* EMPTY STATE */}
      {!isLoadingStore && !isGenerating && !isAutoGenerating && !activeScript && (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto">
            <Sunrise className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-slate-950">
              {isOr
                ? 'ଆଜିର ପ୍ରାତଃ ପ୍ରାର୍ଥନା ସଭା ସ୍କ୍ରିପ୍ଟ ପ୍ରସ୍ତୁତ କରନ୍ତୁ'
                : 'Ready to Prepare Today’s Morning Assembly Script'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'ପ୍ରତିଦିନ ସକାଳ ୬:୦୦ ରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦିନର ମହତ୍ତ୍ୱ, ଆଜିର ଚିନ୍ତାଧାରା, ଆଜିର ଶବ୍ଦ, ୫ଟି କୁଇଜ୍ ପ୍ରଶ୍ନ ଓ ଓଡ଼ିଶା, ଭାରତ ଏବଂ ବିଶ୍ୱର ମୁଖ୍ୟ ଖବର ପ୍ରସ୍ତୁତ ହେବ।'
                : 'Every morning at 6:00 AM IST, the scheduler automatically builds a stage-ready assembly script covering Importance of the Day, Thought of the Day, Word of the Day, 5 Interactive Quiz Questions, and Odisha, India & World Headlines.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateNow}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 cursor-pointer min-h-[48px]"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isOr ? 'ଆଜିର ସ୍କ୍ରିପ୍ଟ ତିଆରି କରନ୍ତୁ' : 'Generate Today’s Assembly Script'}</span>
          </button>
        </section>
      )}

      {/* ACTIVE STAGE-READY ASSEMBLY SCRIPT */}
      {activeScript && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* MAIN ASSEMBLY SCRIPT DOCUMENT (9 cols on xl) */}
          <article className="xl:col-span-9 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {/* Script Header + Action Bar */}
            <header className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500">
                    <span className="text-indigo-700 font-bold">
                      {activeScript.triggeredBy === 'auto_6am'
                        ? isOr
                          ? 'ସକାଳ ୬:୦୦ ସ୍ୱୟଂଚାଳିତ'
                          : 'Auto-Generated 6:00 AM'
                        : isOr
                        ? 'ଶିକ୍ଷକଙ୍କ ଦ୍ୱାରା ପ୍ରସ୍ତୁତ'
                        : 'Generated On Demand'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{activeScript.dateKey}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeScript.lang === 'or'
                        ? 'ଓଡ଼ିଆ'
                        : activeScript.lang === 'bilingual'
                        ? 'Bilingual'
                        : 'English'}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                    {activeScript.schoolName}
                  </h3>
                  <p className="text-sm font-semibold text-slate-600 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span>{activeScript.displayDate}</span>
                  </p>
                </div>

                {/* Stage Controls (Hidden in Print) */}
                <div className="no-print print:hidden flex flex-wrap items-center gap-2">
                  {activeScript.spokenScript && (
                    <ReadAloudButton
                      text={activeScript.spokenScript}
                      lang={ttsLang}
                      labelOverride={isOr ? 'ସ୍କ୍ରିପ୍ଟ ଶୁଣନ୍ତୁ' : 'Read Script'}
                    />
                  )}
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>{isOr ? 'କପି ହେଲା' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{isOr ? 'କପି' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>.txt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-indigo-700 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-800 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
                  </button>
                </div>
              </div>

              {/* Opening Stage Greeting */}
              <div className="pt-3 border-t border-slate-200/80 text-sm sm:text-base text-slate-800 leading-relaxed">
                <span className="font-bold text-slate-950 mr-1.5">
                  {isOr ? 'ଆରମ୍ଭ ସମ୍ବୋଧନ:' : 'Anchor Opening:'}
                </span>
                {activeScript.openingGreeting}
              </div>
            </header>

            <div className="p-5 sm:p-6 space-y-8 divide-y divide-slate-200/80">
              {/* SECTION 1: IMPORTANCE OF THE DAY */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-indigo-700 shrink-0" />
                    <span>
                      01. {isOr ? 'ଦିନର ମହତ୍ତ୍ୱ (Importance of the Day)' : 'Importance of the Day'}
                    </span>
                  </h4>
                </div>
                <div className="space-y-2.5">
                  <h5 className="text-base sm:text-lg font-bold text-indigo-950">
                    {activeScript.importanceOfTheDay.title}
                  </h5>
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                    {activeScript.importanceOfTheDay.summary}
                  </p>
                  {activeScript.importanceOfTheDay.historicalHighlight && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:text-sm text-slate-700">
                      <span className="font-bold text-slate-900">
                        {isOr ? 'ଇତିହାସର ଏହି ଦିନ: ' : 'On This Day in History: '}
                      </span>
                      {activeScript.importanceOfTheDay.historicalHighlight}
                    </div>
                  )}
                </div>
              </section>

              {/* SECTION 2 & 3: THOUGHT OF THE DAY & WORD OF THE DAY */}
              <div className="pt-7 grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* SECTION 2: THOUGHT OF THE DAY */}
                <section className="space-y-3">
                  <h4 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
                    <Quote className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>
                      02. {isOr ? 'ଆଜିର ଚିନ୍ତାଧାରା (Thought of the Day)' : 'Thought of the Day'}
                    </span>
                  </h4>
                  <blockquote className="rounded-xl border border-amber-200/90 bg-amber-50/50 p-4 space-y-2">
                    <p className="text-base sm:text-lg font-bold text-slate-950 leading-snug">
                      “{activeScript.thoughtOfTheDay.quote}”
                    </p>
                    <footer className="text-xs sm:text-sm font-semibold text-amber-900">
                      — {activeScript.thoughtOfTheDay.author}
                    </footer>
                  </blockquote>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    <span className="font-bold text-slate-900">
                      {isOr ? 'ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ଶିକ୍ଷା: ' : 'Student Takeaway: '}
                    </span>
                    {activeScript.thoughtOfTheDay.meaning}
                  </p>
                </section>

                {/* SECTION 3: WORD OF THE DAY */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-emerald-700 shrink-0" />
                      <span>
                        03. {isOr ? 'ଆଜିର ଶବ୍ଦ (Word of the Day)' : 'Word of the Day'}
                      </span>
                    </h4>
                    <div className="no-print print:hidden">
                      <ReadAloudButton
                        text={`${activeScript.wordOfTheDay.word}. ${activeScript.wordOfTheDay.meaningEn}. Example: ${activeScript.wordOfTheDay.exampleSentence}`}
                        lang="en"
                        labelOverride={isOr ? 'ଉଚ୍ଚାରଣ' : 'Pronounce'}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <span className="text-xl sm:text-2xl font-extrabold text-emerald-950">
                        {activeScript.wordOfTheDay.word}
                      </span>
                      {activeScript.wordOfTheDay.pronunciation && (
                        <span className="text-xs sm:text-sm font-mono-tabular text-slate-600">
                          /{activeScript.wordOfTheDay.pronunciation}/
                        </span>
                      )}
                      <span className="text-xs font-semibold text-emerald-800">
                        {activeScript.wordOfTheDay.partOfSpeech}
                      </span>
                    </div>
                    <div className="space-y-1 text-sm text-slate-800">
                      <p>
                        <span className="font-bold text-slate-900">
                          {isOr ? 'ଇଂରାଜୀ ଅର୍ଥ: ' : 'Meaning: '}
                        </span>
                        {activeScript.wordOfTheDay.meaningEn}
                      </p>
                      {activeScript.wordOfTheDay.meaningOr && (
                        <p>
                          <span className="font-bold text-slate-900">ଓଡ଼ିଆ ଅର୍ଥ: </span>
                          {activeScript.wordOfTheDay.meaningOr}
                        </p>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 pt-2 border-t border-emerald-200/70">
                      <span className="font-bold text-slate-900">
                        {isOr ? 'ବାକ୍ୟରେ ପ୍ରୟୋଗ: ' : 'Example: '}
                      </span>
                      “{activeScript.wordOfTheDay.exampleSentence}”
                    </p>
                  </div>
                </section>
              </div>

              {/* SECTION 4: FIVE INTERACTIVE QUIZ QUESTIONS */}
              <section className="pt-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
                      <HelpCircle className="w-5 h-5 text-indigo-700 shrink-0" />
                      <span>
                        04.{' '}
                        {isOr
                          ? '୫ଟି ଇଣ୍ଟରାକ୍ଟିଭ୍ କୁଇଜ୍ ପ୍ରଶ୍ନ (ବିଜ୍ଞାନ, କ୍ରୀଡ଼ା, ସାମ୍ପ୍ରତିକ ଘଟଣା ଓ GK)'
                          : 'Five Interactive Assembly Quiz Questions'}
                      </span>
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 mt-0.5">
                      <span>Science</span>
                      <span aria-hidden="true">·</span>
                      <span>Sports</span>
                      <span aria-hidden="true">·</span>
                      <span>Current Affairs</span>
                      <span aria-hidden="true">·</span>
                      <span>GK</span>
                      {quizStats.answered > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular font-bold text-emerald-800">
                            {isOr ? 'ସ୍କୋର୍' : 'Live Score'}: {quizStats.correct}/{quizStats.total}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="no-print print:hidden flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRevealAllQuiz}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[38px] whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ସବୁ ଉତ୍ତର ଦେଖାନ୍ତୁ' : 'Reveal All'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetQuiz}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[38px] whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ରିସେଟ୍' : 'Reset'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {activeScript.quizQuestions.map((q, idx) => {
                    const picked = selectedOptions[q.id];
                    const isRevealed = Boolean(revealedQuizIds[q.id]) || picked !== undefined;
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono-tabular font-bold text-indigo-700">
                                Q{idx + 1}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-700">{q.category}</span>
                            </div>
                            <p className="text-sm sm:text-base font-bold text-slate-950 leading-snug">
                              {q.question}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setRevealedQuizIds((prev) => ({
                                ...prev,
                                [q.id]: !prev[q.id],
                              }))
                            }
                            className="no-print print:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[36px] whitespace-nowrap shrink-0"
                          >
                            {isRevealed ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ଲୁଚାନ୍ତୁ' : 'Hide'}</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ଉତ୍ତର ଦେଖନ୍ତୁ' : 'Answer'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isCorrectOpt = oIdx === q.correctIndex;
                            const isPicked = picked === oIdx;
                            let optStyle =
                              'bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40';
                            if (isRevealed && isCorrectOpt) {
                              optStyle =
                                'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold';
                            } else if (isRevealed && isPicked && !isCorrectOpt) {
                              optStyle = 'bg-red-50 border-red-400 text-red-950 font-semibold';
                            }

                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() =>
                                  setSelectedOptions((prev) => ({ ...prev, [q.id]: oIdx }))
                                }
                                className={`flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer min-h-[42px] ${optStyle}`}
                              >
                                <span>
                                  <span className="font-mono-tabular font-bold mr-1.5">
                                    {String.fromCharCode(65 + oIdx)}.
                                  </span>
                                  {opt}
                                </span>
                                {isRevealed && isCorrectOpt && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                )}
                                {isRevealed && isPicked && !isCorrectOpt && (
                                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {isRevealed && (
                          <div className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 space-y-0.5">
                            <p className="font-bold text-emerald-900">
                              {isOr ? 'ସଠିକ୍ ଉତ୍ତର: ' : 'Answer: '}
                              {String.fromCharCode(65 + q.correctIndex)} — {q.answerText}
                            </p>
                            {q.funFact && <p className="text-slate-600">{q.funFact}</p>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* SECTION 5: MAJOR NEWS HEADLINES (ODISHA, INDIA, WORLD) */}
              <section className="pt-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-indigo-700 shrink-0" />
                    <span>
                      05.{' '}
                      {isOr
                        ? 'ମୁଖ୍ୟ ସମ୍ବାଦ ଶିରୋନାମା (ଓଡ଼ିଶା, ଭାରତ ଓ ବିଶ୍ୱ)'
                        : 'Major News Headlines (Odisha, India & World)'}
                    </span>
                  </h4>

                  <div className="no-print print:hidden flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        { id: 'all', en: 'All', or: 'ସବୁ' },
                        { id: 'odisha', en: 'Odisha', or: 'ଓଡ଼ିଶା' },
                        { id: 'india', en: 'India', or: 'ଭାରତ' },
                        { id: 'world', en: 'World', or: 'ବିଶ୍ୱ' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setNewsRegionTab(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[34px] ${
                          newsRegionTab === tab.id
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {isOr ? tab.or : tab.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 ${
                    newsRegionTab === 'all' ? 'md:grid-cols-3' : 'md:grid-cols-1'
                  } gap-4`}
                >
                  {(newsRegionTab === 'all' || newsRegionTab === 'odisha') && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <h5 className="text-sm font-bold text-slate-950 flex items-center gap-1.5 pb-2 border-b border-slate-200">
                        <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>{isOr ? 'ଓଡ଼ିଶା ଖବର (Odisha)' : 'Odisha'}</span>
                      </h5>
                      <ul className="space-y-3">
                        {activeScript.newsHeadlines.odisha.map((item, i) => (
                          <li key={i} className="space-y-0.5 text-xs sm:text-sm">
                            <p className="font-bold text-slate-900 leading-snug">
                              {item.headline}
                            </p>
                            {item.detail && (
                              <p className="text-slate-600 leading-relaxed">{item.detail}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(newsRegionTab === 'all' || newsRegionTab === 'india') && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <h5 className="text-sm font-bold text-slate-950 flex items-center gap-1.5 pb-2 border-b border-slate-200">
                        <Flag className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>{isOr ? 'ଭାରତ ଖବର (India)' : 'India'}</span>
                      </h5>
                      <ul className="space-y-3">
                        {activeScript.newsHeadlines.india.map((item, i) => (
                          <li key={i} className="space-y-0.5 text-xs sm:text-sm">
                            <p className="font-bold text-slate-900 leading-snug">
                              {item.headline}
                            </p>
                            {item.detail && (
                              <p className="text-slate-600 leading-relaxed">{item.detail}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(newsRegionTab === 'all' || newsRegionTab === 'world') && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <h5 className="text-sm font-bold text-slate-950 flex items-center gap-1.5 pb-2 border-b border-slate-200">
                        <Globe className="w-4 h-4 text-indigo-700 shrink-0" />
                        <span>{isOr ? 'ବିଶ୍ୱ ଖବର (World)' : 'World'}</span>
                      </h5>
                      <ul className="space-y-3">
                        {activeScript.newsHeadlines.world.map((item, i) => (
                          <li key={i} className="space-y-0.5 text-xs sm:text-sm">
                            <p className="font-bold text-slate-900 leading-snug">
                              {item.headline}
                            </p>
                            {item.detail && (
                              <p className="text-slate-600 leading-relaxed">{item.detail}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Grounded News Source Citations */}
                {activeScript.sources && activeScript.sources.length > 0 && (
                  <div className="no-print print:hidden pt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                    <span className="font-semibold text-slate-600">
                      {isOr ? 'ସମ୍ବାଦ ସ୍ରୋତ:' : 'Sources:'}
                    </span>
                    {activeScript.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-700 hover:text-indigo-900 hover:underline max-w-[220px] truncate"
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </section>

              {/* CLOSING PLEDGE */}
              <footer className="pt-6 text-sm sm:text-base text-slate-800">
                <span className="font-bold text-slate-950 mr-1.5">
                  {isOr ? 'ସମାପନ:' : 'Closing:'}
                </span>
                {activeScript.closingPledge}
              </footer>
            </div>
          </article>

          {/* RIGHT SIDEBAR: DAILY ASSEMBLY ARCHIVE (3 cols on xl, Hidden in Print) */}
          <aside className="no-print print:hidden xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Archive className="w-4 h-4 text-indigo-700" />
                <h4 className="text-sm font-bold text-slate-950">
                  {isOr ? 'ଦୈନିକ ସ୍କ୍ରିପ୍ଟ ସଂଗ୍ରହ' : 'Daily Script Archive'}
                </h4>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {scripts.length}
              </span>
            </div>

            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
              {scripts.map((item) => {
                const selected = activeScript?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveScriptId(item.id)}
                        className="text-left flex-1 min-w-0 cursor-pointer space-y-1"
                      >
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono-tabular font-bold text-slate-900">
                            {item.dateKey}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.triggeredBy === 'auto_6am' ? '6:00 AM' : isOr ? 'ମାନୁଆଲ୍' : 'Manual'}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-indigo-950 line-clamp-2">
                          {item.importanceOfTheDay.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.wordOfTheDay.word} · {item.lang.toUpperCase()}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteScript(item.id)}
                        aria-label={isOr ? 'ବିଲୋପ କରନ୍ତୁ' : 'Delete script'}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
