import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  generateContentWithFallback,
  Type,
  parseJsonSafe,
  formatGeminiError,
} from './gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ASSEMBLY_DB_DIR = path.resolve(__dirname, '..', 'data');
const ASSEMBLY_DB_PATH = path.join(ASSEMBLY_DB_DIR, 'morning-assemblies.json');

export type AssemblyLanguage = 'en' | 'or' | 'bilingual';

export type QuizDomain = 'Science' | 'Sports' | 'Current Affairs' | 'GK';

export interface AssemblyQuizItem {
  id: string;
  category: QuizDomain;
  question: string;
  options: string[];
  correctIndex: number;
  answerText: string;
  funFact: string;
}

export interface AssemblyHeadlineItem {
  headline: string;
  detail: string;
}

export interface AssemblySourceLink {
  title: string;
  uri: string;
}

export interface MorningAssemblyScript {
  id: string;
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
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

export interface MorningAssemblyConfig {
  enabled: boolean;
  scheduleTime: '06:00';
  timezone: 'Asia/Kolkata';
  schoolName: string;
  defaultLang: AssemblyLanguage;
  lastAutoRunDateKey: string | null;
  lastAutoRunAt: string | null;
  lastAutoError: string | null;
}

interface MorningAssemblyStore {
  config: MorningAssemblyConfig;
  scripts: MorningAssemblyScript[];
}

const DEFAULT_CONFIG: MorningAssemblyConfig = {
  enabled: true,
  scheduleTime: '06:00',
  timezone: 'Asia/Kolkata',
  schoolName: 'Govt. High School, Odisha',
  defaultLang: 'bilingual',
  lastAutoRunDateKey: null,
  lastAutoRunAt: null,
  lastAutoError: null,
};

let autoGenInProgress = false;
let schedulerInterval: ReturnType<typeof setInterval> | null = null;
let nextAutoRetryAt = 0;
let autoFailureDateKey: string | null = null;
let autoFailureCount = 0;
const MAX_AUTO_RETRIES_PER_DAY = 3;

export function getIstDateParts(now = new Date()): {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  timeStr: string;
  humanDateEn: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const rawHour = Number(get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get('minute'));
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  const humanDateEn = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  return { dateKey, year, month, day, hour, minute, timeStr, humanDateEn };
}

export function formatHumanDateFromKey(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;
  const utcMidday = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 6, 30, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(utcMidday);
}

/**
 * Returns the ISO timestamp for the next 6:00 AM IST (UTC+05:30).
 */
export function getNext6AmIstIso(now = new Date()): string {
  const ist = getIstDateParts(now);
  // 06:00 IST == 00:30 UTC on the same calendar date
  const today6AmUtc = new Date(Date.UTC(ist.year, ist.month - 1, ist.day, 0, 30, 0));
  if (now.getTime() < today6AmUtc.getTime()) {
    return today6AmUtc.toISOString();
  }
  const tomorrow6AmUtc = new Date(today6AmUtc.getTime() + 24 * 60 * 60 * 1000);
  return tomorrow6AmUtc.toISOString();
}

export async function readAssemblyStore(): Promise<MorningAssemblyStore> {
  try {
    const raw = await fs.readFile(ASSEMBLY_DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MorningAssemblyStore>;
    const rawLastError = parsed.config?.lastAutoError ?? null;
    const cleanLastError =
      typeof rawLastError === 'string' &&
      (rawLastError.includes('RESOURCE_EXHAUSTED') || rawLastError.trim().startsWith('{'))
        ? formatGeminiError(new Error(rawLastError)).message
        : rawLastError;
    return {
      config: {
        ...DEFAULT_CONFIG,
        ...(parsed.config ?? {}),
        scheduleTime: '06:00',
        timezone: 'Asia/Kolkata',
        lastAutoError: cleanLastError,
      },
      scripts: Array.isArray(parsed.scripts) ? parsed.scripts : [],
    };
  } catch {
    return {
      config: { ...DEFAULT_CONFIG },
      scripts: [],
    };
  }
}

export async function writeAssemblyStore(store: MorningAssemblyStore): Promise<void> {
  await fs.mkdir(ASSEMBLY_DB_DIR, { recursive: true });
  const trimmed: MorningAssemblyStore = {
    config: store.config,
    scripts: store.scripts.slice(0, 30),
  };
  await fs.writeFile(ASSEMBLY_DB_PATH, JSON.stringify(trimmed, null, 2), 'utf-8');
}

function extractJsonText(raw: string | undefined): string {
  const text = (raw ?? '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function getAssemblyLangDirective(lang: AssemblyLanguage): string {
  if (lang === 'or') {
    return (
      'Write the ENTIRE assembly script in natural, dignified, school-ready Odia script (ଓଡ଼ିଆ), EXCEPT the Word of the Day target vocabulary word, its phonetic pronunciation, and meaningEn which should remain in English so students learn an English word with its Odia meaning.'
    );
  }
  if (lang === 'bilingual') {
    return (
      'Write in clear, dignified school-assembly English paired with natural Odia translations/highlights where helpful (especially in openingGreeting, thoughtOfTheDay meaning, wordOfTheDay.meaningOr, and Odisha news context) so both English and Odia medium students in Odisha follow effortlessly.'
    );
  }
  return (
    'Write in crisp, inspiring, student-friendly Indian school-assembly English (still providing accurate Odia meaning in wordOfTheDay.meaningOr).'
  );
}

function normalizeQuizCategory(raw: unknown, idx: number): QuizDomain {
  const val = String(raw || '').toLowerCase();
  if (val.includes('sci')) return 'Science';
  if (val.includes('sport')) return 'Sports';
  if (val.includes('current') || val.includes('affair') || val.includes('news')) {
    return 'Current Affairs';
  }
  if (val.includes('gk') || val.includes('general')) return 'GK';
  const fallback: QuizDomain[] = ['Science', 'Sports', 'Current Affairs', 'GK', 'GK'];
  return fallback[idx % fallback.length];
}

function normalizeHeadlines(raw: unknown): AssemblyHeadlineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === 'string' && item.trim()) {
        return { headline: item.trim(), detail: '' };
      }
      const obj = (item ?? {}) as Record<string, unknown>;
      return {
        headline: typeof obj.headline === 'string' ? obj.headline.trim() : '',
        detail: typeof obj.detail === 'string' ? obj.detail.trim() : '',
      };
    })
    .filter((h) => h.headline.length > 0)
    .slice(0, 4);
}

function normalizeParsedAssembly(
  parsed: Record<string, unknown>,
  meta: {
    dateKey: string;
    displayDate: string;
    schoolName: string;
    lang: AssemblyLanguage;
    triggeredBy: 'auto_6am' | 'manual';
    sources: AssemblySourceLink[];
  }
): MorningAssemblyScript {
  const imp = (parsed.importanceOfTheDay ?? {}) as Record<string, unknown>;
  const thought = (parsed.thoughtOfTheDay ?? {}) as Record<string, unknown>;
  const word = (parsed.wordOfTheDay ?? {}) as Record<string, unknown>;
  const news = (parsed.newsHeadlines ?? {}) as Record<string, unknown>;
  const rawQuiz = Array.isArray(parsed.quizQuestions) ? parsed.quizQuestions : [];

  const quizQuestions: AssemblyQuizItem[] = rawQuiz.slice(0, 5).map((q, idx) => {
    const obj = (q ?? {}) as Record<string, unknown>;
    const rawOpts = Array.isArray(obj.options)
      ? obj.options
          .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
          .map((o) => o.trim())
          .slice(0, 4)
      : [];
    const options = rawOpts.length >= 2 ? rawOpts : ['Option A', 'Option B', 'Option C', 'Option D'];
    const rawIdx = Number(obj.correctIndex);
    const correctIndex =
      Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < options.length ? Math.round(rawIdx) : 0;

    return {
      id: `q_${idx + 1}`,
      category: normalizeQuizCategory(obj.category, idx),
      question: typeof obj.question === 'string' ? obj.question.trim() : '',
      options,
      correctIndex,
      answerText:
        typeof obj.answerText === 'string' && obj.answerText.trim()
          ? obj.answerText.trim()
          : options[correctIndex] || '',
      funFact: typeof obj.funFact === 'string' ? obj.funFact.trim() : '',
    };
  }).filter((q) => q.question.length > 0);

  return {
    id: `asm_${meta.dateKey}_${Date.now()}`,
    dateKey: meta.dateKey,
    displayDate: meta.displayDate,
    schoolName: meta.schoolName,
    lang: meta.lang,
    generatedAt: new Date().toISOString(),
    triggeredBy: meta.triggeredBy,
    openingGreeting:
      typeof parsed.openingGreeting === 'string' && parsed.openingGreeting.trim()
        ? parsed.openingGreeting.trim()
        : `Good morning respected Principal, teachers, and dear students of ${meta.schoolName}.`,
    importanceOfTheDay: {
      title: typeof imp.title === 'string' ? imp.title.trim() : `Special Significance of ${meta.displayDate}`,
      summary: typeof imp.summary === 'string' ? imp.summary.trim() : '',
      historicalHighlight: typeof imp.historicalHighlight === 'string' ? imp.historicalHighlight.trim() : '',
    },
    thoughtOfTheDay: {
      quote: typeof thought.quote === 'string' ? thought.quote.trim() : '',
      author: typeof thought.author === 'string' ? thought.author.trim() : 'Anonymous',
      meaning: typeof thought.meaning === 'string' ? thought.meaning.trim() : '',
    },
    wordOfTheDay: {
      word: typeof word.word === 'string' ? word.word.trim() : 'Perseverance',
      pronunciation: typeof word.pronunciation === 'string' ? word.pronunciation.trim() : '',
      partOfSpeech: typeof word.partOfSpeech === 'string' ? word.partOfSpeech.trim() : 'Noun',
      meaningEn: typeof word.meaningEn === 'string' ? word.meaningEn.trim() : '',
      meaningOr: typeof word.meaningOr === 'string' ? word.meaningOr.trim() : '',
      exampleSentence: typeof word.exampleSentence === 'string' ? word.exampleSentence.trim() : '',
    },
    quizQuestions,
    newsHeadlines: {
      odisha: normalizeHeadlines(news.odisha),
      india: normalizeHeadlines(news.india),
      world: normalizeHeadlines(news.world),
    },
    closingPledge:
      typeof parsed.closingPledge === 'string' && parsed.closingPledge.trim()
        ? parsed.closingPledge.trim()
        : 'Thank you everyone. Have a purposeful and joyful day ahead.',
    spokenScript: typeof parsed.spokenScript === 'string' ? parsed.spokenScript.trim() : '',
    sources: meta.sources,
  };
}

const ASSEMBLY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    openingGreeting: { type: Type.STRING },
    importanceOfTheDay: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        historicalHighlight: { type: Type.STRING },
      },
      required: ['title', 'summary', 'historicalHighlight'],
    },
    thoughtOfTheDay: {
      type: Type.OBJECT,
      properties: {
        quote: { type: Type.STRING },
        author: { type: Type.STRING },
        meaning: { type: Type.STRING },
      },
      required: ['quote', 'author', 'meaning'],
    },
    wordOfTheDay: {
      type: Type.OBJECT,
      properties: {
        word: { type: Type.STRING },
        pronunciation: { type: Type.STRING },
        partOfSpeech: { type: Type.STRING },
        meaningEn: { type: Type.STRING },
        meaningOr: { type: Type.STRING },
        exampleSentence: { type: Type.STRING },
      },
      required: ['word', 'pronunciation', 'partOfSpeech', 'meaningEn', 'meaningOr', 'exampleSentence'],
    },
    quizQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          answerText: { type: Type.STRING },
          funFact: { type: Type.STRING },
        },
        required: ['category', 'question', 'options', 'correctIndex', 'answerText', 'funFact'],
      },
    },
    newsHeadlines: {
      type: Type.OBJECT,
      properties: {
        odisha: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['headline', 'detail'],
          },
        },
        india: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['headline', 'detail'],
          },
        },
        world: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['headline', 'detail'],
          },
        },
      },
      required: ['odisha', 'india', 'world'],
    },
    closingPledge: { type: Type.STRING },
    spokenScript: { type: Type.STRING },
  },
  required: [
    'openingGreeting',
    'importanceOfTheDay',
    'thoughtOfTheDay',
    'wordOfTheDay',
    'quizQuestions',
    'newsHeadlines',
    'closingPledge',
    'spokenScript',
  ],
};

export async function generateMorningAssemblyScript(options: {
  dateKey?: string;
  schoolName?: string;
  lang?: AssemblyLanguage;
  triggeredBy: 'auto_6am' | 'manual';
}): Promise<MorningAssemblyScript> {
  const ist = getIstDateParts();
  const dateKey =
    options.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(options.dateKey)
      ? options.dateKey
      : ist.dateKey;
  const displayDate = formatHumanDateFromKey(dateKey);
  const schoolName = (options.schoolName || DEFAULT_CONFIG.schoolName).trim().slice(0, 120);
  const lang: AssemblyLanguage =
    options.lang === 'or' || options.lang === 'bilingual' ? options.lang : 'en';

  const langDirective = getAssemblyLangDirective(lang);

  const prompt =
    `Create a complete, inspiring, stage-ready School Morning Assembly Script for ${displayDate} (${dateKey}) for "${schoolName}" (Odisha, India).\n\n` +
    `Include ALL 5 required segments with crisp, accurate, age-appropriate content for Class 6–12 students:\n` +
    `1. importanceOfTheDay: Identify any real national, international, cultural, or historical significance of ${displayDate} (Month/Day), plus a memorable historical highlight on this date.\n` +
    `2. thoughtOfTheDay: An inspiring quote with accurate author attribution and a 2-sentence practical student takeaway.\n` +
    `3. wordOfTheDay: One useful English vocabulary word for school students with phonetic pronunciation, part of speech, English meaning (meaningEn), accurate Odia meaning (meaningOr in ଓଡ଼ିଆ script), and a clear example sentence.\n` +
    `4. quizQuestions: EXACTLY 5 engaging, student-friendly multiple-choice quiz questions (4 options each, 0-based correctIndex, answerText, and a 1-sentence funFact) covering ALL four domains:\n` +
    `   - Q1 category: "Science"\n` +
    `   - Q2 category: "Sports"\n` +
    `   - Q3 category: "Current Affairs"\n` +
    `   - Q4 category: "GK" (Odisha/India General Knowledge)\n` +
    `   - Q5 category: "GK" (World/Geography/History GK)\n` +
    `5. newsHeadlines: Student-appropriate major news headlines (positive, civic, educational, sports, science, development — avoid graphic violence):\n` +
    `   - odisha: 3 major current headlines from Odisha (each with headline + concise 1-sentence detail)\n` +
    `   - india: 3 major current headlines from India (each with headline + concise 1-sentence detail)\n` +
    `   - world: 3 major current world headlines (each with headline + concise 1-sentence detail)\n` +
    `Also include:\n` +
    `- openingGreeting: Warm 2-sentence stage welcome mentioning ${displayDate}.\n` +
    `- closingPledge: Uplifting 1–2 sentence closing sign-off for the anchor.\n` +
    `- spokenScript: A smooth, cohesive 180–240 word spoken stage script combining the greeting, importance of the day, thought of the day, word of the day, and top headline highlights ready to be read aloud over a school microphone.\n\n` +
    `${langDirective}\n\n` +
    `Return ONLY a single valid JSON object matching this exact structure:\n` +
    `{"openingGreeting":"...","importanceOfTheDay":{"title":"...","summary":"...","historicalHighlight":"..."},"thoughtOfTheDay":{"quote":"...","author":"...","meaning":"..."},"wordOfTheDay":{"word":"...","pronunciation":"...","partOfSpeech":"...","meaningEn":"...","meaningOr":"...","exampleSentence":"..."},"quizQuestions":[{"category":"Science","question":"...","options":["...","...","...","..."],"correctIndex":0,"answerText":"...","funFact":"..."}],"newsHeadlines":{"odisha":[{"headline":"...","detail":"..."}],"india":[{"headline":"...","detail":"..."}],"world":[{"headline":"...","detail":"..."}]},"closingPledge":"...","spokenScript":"..."}`;

  const systemInstruction =
    'You are an experienced School Headmaster and Morning Assembly Coordinator in Odisha, India. You craft accurate, dignified, engaging daily school morning assembly scripts grounded in real calendar observances and verified recent news from Odisha, India, and the world. Always output strictly valid JSON.';

  const groundedModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  const structuredFallbackModels = [
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-4-hydrogen',
  ] as const;
  let parsed: Record<string, unknown> | null = null;
  const sources: AssemblySourceLink[] = [];

  // Primary attempt: Google Search grounded generation for fresh Odisha, India & World headlines + date significance
  try {
    const groundedResp = await generateContentWithFallback(
      {
        contents: prompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      },
      groundedModels
    );

    const chunks = groundedResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      const seen = new Set<string>();
      for (const chunk of chunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
        if (web?.uri && !seen.has(web.uri)) {
          seen.add(web.uri);
          sources.push({
            title: (web.title || 'News Source').trim(),
            uri: web.uri,
          });
          if (sources.length >= 8) break;
        }
      }
    }

    const jsonText = extractJsonText(groundedResp.text);
    parsed = parseJsonSafe<Record<string, unknown>>(
      jsonText,
      'Could not parse grounded morning assembly JSON.'
    );
  } catch (groundErr) {
    const { status } = formatGeminiError(groundErr);
    if (status === 403) {
      throw groundErr;
    }
    console.info(
      `[MorningAssembly] Grounded search unavailable (HTTP ${status}); falling back to standard structured generation.`
    );
  }

  // Fallback attempt: Strict responseSchema JSON generation without search grounding
  if (!parsed) {
    const structuredResp = await generateContentWithFallback(
      {
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: ASSEMBLY_RESPONSE_SCHEMA,
        },
      },
      structuredFallbackModels
    );

    parsed = parseJsonSafe<Record<string, unknown>>(
      structuredResp.text,
      'Could not generate morning assembly script.'
    );
  }

  const script = normalizeParsedAssembly(parsed, {
    dateKey,
    displayDate,
    schoolName,
    lang,
    triggeredBy: options.triggeredBy,
    sources,
  });

  // Persist into store (replace existing entry for same dateKey + lang, keep newest first)
  const store = await readAssemblyStore();
  const filtered = store.scripts.filter(
    (s) => !(s.dateKey === script.dateKey && s.lang === script.lang)
  );
  store.scripts = [script, ...filtered].slice(0, 30);

  if (options.triggeredBy === 'auto_6am') {
    store.config.lastAutoRunDateKey = script.dateKey;
    store.config.lastAutoRunAt = script.generatedAt;
  }
  store.config.lastAutoError = null;
  autoFailureCount = 0;
  nextAutoRetryAt = 0;

  await writeAssemblyStore(store);
  return script;
}

/**
 * Checks whether the daily 6:00 AM IST automated script is due and generates it if missing.
 * Uses smart exponential cooldown and a daily retry cap to avoid burning API quota on 429 errors.
 */
export async function checkAndRunDaily6AmAssembly(): Promise<void> {
  if (autoGenInProgress) return;
  if (!process.env.GEMINI_API_KEY) return;
  if (Date.now() < nextAutoRetryAt) return;

  const ist = getIstDateParts();
  if (autoFailureDateKey !== ist.dateKey) {
    autoFailureDateKey = ist.dateKey;
    autoFailureCount = 0;
  }
  if (autoFailureCount >= MAX_AUTO_RETRIES_PER_DAY) return;

  try {
    const store = await readAssemblyStore();
    if (!store.config.enabled) return;

    // Only trigger at or after 06:00 AM IST for today's date
    if (ist.hour < 6) return;

    const alreadyRanToday = store.config.lastAutoRunDateKey === ist.dateKey;
    const hasTodayScript = store.scripts.some((s) => s.dateKey === ist.dateKey);
    if (alreadyRanToday || hasTodayScript) return;

    autoGenInProgress = true;
    console.log(
      `[MorningAssembly] Auto-generating daily 6:00 AM IST script for ${ist.dateKey} (${store.config.defaultLang})...`
    );

    await generateMorningAssemblyScript({
      dateKey: ist.dateKey,
      schoolName: store.config.schoolName,
      lang: store.config.defaultLang,
      triggeredBy: 'auto_6am',
    });

    console.log(`[MorningAssembly] Daily 6:00 AM script ready for ${ist.dateKey}.`);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    autoFailureDateKey = ist.dateKey;
    autoFailureCount += 1;

    // Back off generously on quota/auth errors (60 min) or progressively on transient failures (5/15/30 min)
    const cooldownMs =
      status === 429 || status === 403
        ? 60 * 60_000
        : autoFailureCount === 1
        ? 5 * 60_000
        : autoFailureCount === 2
        ? 15 * 60_000
        : 30 * 60_000;
    nextAutoRetryAt = Date.now() + cooldownMs;

    console.info(
      `[MorningAssembly] Scheduled 6:00 AM attempt ${autoFailureCount}/${MAX_AUTO_RETRIES_PER_DAY} deferred (${Math.round(cooldownMs / 60_000)}m cooldown): ${message}`
    );

    try {
      const store = await readAssemblyStore();
      store.config.lastAutoError = message;
      await writeAssemblyStore(store);
    } catch {
      // ignore disk write error
    }
  } finally {
    autoGenInProgress = false;
  }
}

export function startMorningAssemblyScheduler(): void {
  if (schedulerInterval) return;

  // Check shortly after startup (in case server booted after 6:00 AM IST)
  setTimeout(() => {
    void checkAndRunDaily6AmAssembly();
  }, 6000);

  // Poll every 60 seconds to catch 6:00 AM IST reliably every day
  schedulerInterval = setInterval(() => {
    void checkAndRunDaily6AmAssembly();
  }, 60_000);
}

export function isAutoAssemblyRunning(): boolean {
  return autoGenInProgress;
}
