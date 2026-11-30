import type { Language } from '../types';

export type WakeToneId = 'sunrise' | 'temple_bell' | 'gentle_harp';
export type AmbientTrackId = 'rain' | 'tanpura' | 'night_breeze' | 'evening_chimes';
export type AgendaCategory = 'main' | 'health' | 'family' | 'learning' | 'errand';

export interface WakeAlarmItem {
  id: string;
  label: string;
  time: string; // HH:MM
  enabled: boolean;
  days: number[]; // 0 = Sun ... 6 = Sat
  tone: WakeToneId;
  includeQuote: boolean;
  includeNews: boolean;
  includeDateSignificance: boolean;
}

export interface MorningBriefingData {
  greeting: string;
  dateLabel: string;
  dateSignificance: string;
  motivationalQuote: string;
  quoteAuthor: string;
  newsHeadlines: Array<{
    topic: string;
    headline: string;
  }>;
  spokenScript: string;
  source?: 'ai' | 'offline';
  generatedDate?: string;
}

export interface AgendaItem {
  id: string;
  title: string;
  time: string; // HH:MM
  category: AgendaCategory;
  isMainAgenda: boolean;
  alertEnabled: boolean;
  completed: boolean;
  notes?: string;
}

export interface BedtimeConfig {
  enabled: boolean;
  bedtime: string; // HH:MM
  windDownMinutesBefore: number;
  deviceOffPrompt: boolean;
  autoPlayMode: 'none' | 'ambient' | 'bhajan' | 'story';
  ambientTrack: AmbientTrackId;
  selectedContentId: string;
  sleepTimerMinutes: number;
}

export interface BedtimeAudioItem {
  id: string;
  mode: 'bhajan' | 'story';
  title: string;
  subtitle: string;
  paragraphs: string[];
  moralOrBlessing: string;
  spokenScript: string;
  isAiGenerated?: boolean;
}

const STORAGE_WAKE_ALARMS = 'sahayata_hub_routine_wake_v1';
const STORAGE_AGENDA = 'sahayata_hub_routine_agenda_v1';
const STORAGE_BEDTIME = 'sahayata_hub_routine_bedtime_v1';
const STORAGE_BRIEFING_CACHE = 'sahayata_hub_routine_briefing_v1';

export function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatHHMM12(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function subtractMinutesFromHHMM(hhmm: string, mins: number): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  let total = h * 60 + m - mins;
  while (total < 0) total += 24 * 60;
  total = total % (24 * 60);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

export const DEFAULT_WAKE_ALARMS: WakeAlarmItem[] = [
  {
    id: 'wake-default-1',
    label: 'Morning Rise & Daily Briefing',
    time: '06:00',
    enabled: true,
    days: [1, 2, 3, 4, 5, 6],
    tone: 'sunrise',
    includeQuote: true,
    includeNews: true,
    includeDateSignificance: true,
  },
  {
    id: 'wake-default-2',
    label: 'Sunday Relaxed Wake-Up',
    time: '07:00',
    enabled: false,
    days: [0],
    tone: 'temple_bell',
    includeQuote: true,
    includeNews: true,
    includeDateSignificance: true,
  },
];

export const DEFAULT_AGENDAS: AgendaItem[] = [
  {
    id: 'ag-default-1',
    title: 'Morning Walk, Pranayama & Hydration',
    time: '06:30',
    category: 'health',
    isMainAgenda: true,
    alertEnabled: true,
    completed: false,
    notes: '20 minutes brisk walk and 2 glasses of warm water.',
  },
  {
    id: 'ag-default-2',
    title: 'Primary Work / Farm / Study Deep Focus Block',
    time: '09:30',
    category: 'main',
    isMainAgenda: true,
    alertEnabled: true,
    completed: false,
    notes: 'Complete highest-priority task before midday.',
  },
  {
    id: 'ag-default-3',
    title: 'Family Check-in & Afternoon Planning Review',
    time: '16:30',
    category: 'family',
    isMainAgenda: false,
    alertEnabled: true,
    completed: false,
  },
];

export const DEFAULT_BEDTIME_CONFIG: BedtimeConfig = {
  enabled: true,
  bedtime: '22:00',
  windDownMinutesBefore: 30,
  deviceOffPrompt: true,
  autoPlayMode: 'ambient',
  ambientTrack: 'tanpura',
  selectedContentId: 'bhajan-jagannath',
  sleepTimerMinutes: 20,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore quota errors
  }
}

export function loadWakeAlarms(): WakeAlarmItem[] {
  const data = safeRead<WakeAlarmItem[] | null>(STORAGE_WAKE_ALARMS, null);
  return Array.isArray(data) && data.length > 0 ? data : DEFAULT_WAKE_ALARMS;
}

export function saveWakeAlarms(alarms: WakeAlarmItem[]): void {
  safeWrite(STORAGE_WAKE_ALARMS, alarms);
}

export function loadAgendas(): AgendaItem[] {
  const data = safeRead<AgendaItem[] | null>(STORAGE_AGENDA, null);
  return Array.isArray(data) ? data : DEFAULT_AGENDAS;
}

export function saveAgendas(items: AgendaItem[]): void {
  safeWrite(STORAGE_AGENDA, items);
}

export function loadBedtimeConfig(): BedtimeConfig {
  return {
    ...DEFAULT_BEDTIME_CONFIG,
    ...safeRead<Partial<BedtimeConfig>>(STORAGE_BEDTIME, {}),
  };
}

export function saveBedtimeConfig(cfg: BedtimeConfig): void {
  safeWrite(STORAGE_BEDTIME, cfg);
}

export function loadCachedBriefing(lang: Language): MorningBriefingData | null {
  const key = `${STORAGE_BRIEFING_CACHE}_${lang}`;
  const cached = safeRead<MorningBriefingData | null>(key, null);
  if (cached && cached.generatedDate === getTodayIsoDate()) {
    return cached;
  }
  return null;
}

export function saveCachedBriefing(lang: Language, data: MorningBriefingData): void {
  const key = `${STORAGE_BRIEFING_CACHE}_${lang}`;
  safeWrite(key, { ...data, generatedDate: getTodayIsoDate() });
}

// ============================================================================
// INSTANT OFFLINE MORNING BRIEFING BUILDER (FALLBACK & ZERO-LATENCY)
// ============================================================================

const OFFLINE_QUOTES_EN = [
  {
    quote: 'Arise, awake, and stop not till the goal is reached.',
    author: 'Swami Vivekananda',
  },
  {
    quote: 'Small disciplined actions every morning build an extraordinary life.',
    author: 'Daily Wisdom',
  },
  {
    quote: 'You must be the change you wish to see in the world.',
    author: 'Mahatma Gandhi',
  },
  {
    quote: 'Dream is not that which you see while sleeping; it is something that does not let you sleep.',
    author: 'Dr. A. P. J. Abdul Kalam',
  },
  {
    quote: 'Consistency is stronger than intensity when tending both fields and knowledge.',
    author: 'Rural Proverb',
  },
];

const OFFLINE_QUOTES_OR = [
  {
    quote: 'ଉଠ, ଜାଗ୍ରତ ହୁଅ ଏବଂ ଲକ୍ଷ୍ୟ ସ୍ଥଳରେ ପହଞ୍ଚିବା ପର୍ଯ୍ୟନ୍ତ ବିଶ୍ରାମ ନିଅ ନାହିଁ।',
    author: 'ସ୍ୱାମୀ ବିବେକାନନ୍ଦ',
  },
  {
    quote: 'ପ୍ରତିଦିନ ସକାଳର ଛୋଟ ଛୋଟ ନିୟମିତ ଅଭ୍ୟାସ ହିଁ ବଡ଼ ସଫଳତାର ମୂଳଦୁଆ।',
    author: 'ଦୈନିକ ସୁବିଚାର',
  },
  {
    quote: 'ସ୍ୱପ୍ନ ତାହା ନୁହେଁ ଯାହା ଆମେ ଶୋଇଲା ବେଳେ ଦେଖୁ, ସ୍ୱପ୍ନ ତାହା ଯାହା ଆମକୁ ଶୋଇବାକୁ ଦିଏ ନାହିଁ।',
    author: 'ଡଃ ଏ.ପି.ଜେ. ଅବଦୁଲ କଲାମ',
  },
];

const NOTABLE_DATES: Record<string, { en: string; or: string }> = {
  '01-26': {
    en: 'Republic Day of India — celebrating the adoption of the Indian Constitution in 1950.',
    or: 'ଭାରତର ସାଧାରଣତନ୍ତ୍ର ଦିବସ — ୧୯୫୦ ମସିହାରେ ଭାରତୀୟ ସମ୍ବିଧାନ ଲାଗୁ ହୋଇଥିଲା।',
  },
  '04-01': {
    en: 'Utkala Dibasa (Odisha Foundation Day) — commemorating the formation of Odisha as a separate state in 1936.',
    or: 'ଉତ୍କଳ ଦିବସ (ଓଡ଼ିଶା ପ୍ରତିଷ୍ଠା ଦିବସ) — ୧୯୩୬ ମସିହାରେ ସ୍ୱତନ୍ତ୍ର ଓଡ଼ିଶା ପ୍ରଦେଶ ଗଠନ ହୋଇଥିଲା।',
  },
  '08-15': {
    en: 'Independence Day of India — honoring freedom, unity, and national progress.',
    or: 'ଭାରତର ସ୍ୱାଧୀନତା ଦିବସ — ସ୍ୱାଧୀନତା, ଏକତା ଓ ଦେଶର ପ୍ରଗତିର ପର୍ବ।',
  },
  '09-05': {
    en: "Teachers' Day in India — marking the birth anniversary of Dr. Sarvepalli Radhakrishnan.",
    or: 'ଗୁରୁ ଦିବସ — ଡଃ ସର୍ବପଲ୍ଲୀ ରାଧାକୃଷ୍ଣନଙ୍କ ଜନ୍ମଜୟନ୍ତୀ।',
  },
  '10-02': {
    en: 'Gandhi Jayanti & International Day of Non-Violence.',
    or: 'ଗାନ୍ଧୀ ଜୟନ୍ତୀ ଓ ଅନ୍ତର୍ଜାତୀୟ ଅହିଂସା ଦିବସ।',
  },
  '11-14': {
    en: "Children's Day in India — celebrating education, curiosity, and child welfare.",
    or: 'ଶିଶୁ ଦିବସ — ଶିଶୁମାନଙ୍କ ଶିକ୍ଷା, କଲ୍ୟାଣ ଓ ଉଜ୍ଜ୍ୱଳ ଭବିଷ୍ୟତର ଦିବସ।',
  },
  '11-19': {
    en: 'World Toilet Day & International Men’s Day — promoting rural sanitation, clean villages, and family wellbeing across India.',
    or: 'ବିଶ୍ୱ ଶୌଚାଳୟ ଦିବସ (ସ୍ୱଚ୍ଛତା ଦିବସ) — ଗ୍ରାମୀଣ ପରିମଳ, ସ୍ୱଚ୍ଛ ଗ୍ରାମ ଓ ସୁସ୍ଥ ସମାଜ ପାଇଁ ସଚେତନତା ଦିବସ।',
  },
  '12-23': {
    en: 'Kisan Diwas (National Farmers’ Day) — honoring the backbone of India’s food security.',
    or: 'କିଷାନ ଦିବସ (ଜାତୀୟ କୃଷକ ଦିବସ) — ଅନ୍ନଦାତା ଚାଷୀ ଭାଇଭଉଣୀଙ୍କ ସମ୍ମାନାର୍ଥେ ଦିବସ।',
  },
};

export function buildOfflineBriefing(lang: Language): MorningBriefingData {
  const now = new Date();
  const mmdd = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(
    2,
    '0'
  )}`;
  const dayIndex = now.getDate();

  if (lang === 'or') {
    const q = OFFLINE_QUOTES_OR[dayIndex % OFFLINE_QUOTES_OR.length];
    const dateLabel = now.toLocaleDateString('or-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const dateSignificance =
      NOTABLE_DATES[mmdd]?.or ||
      `ଆଜି ${dateLabel} — ସକାରାତ୍ମକ ଚିନ୍ତାଧାରା, ସୁସ୍ଥ ଜୀବନଶୈଳୀ ଏବଂ ସମୟାନୁବର୍ତ୍ତିତା ସହ ଦିନଟି ଆରମ୍ଭ କରିବାର ଶୁଭ ଅବସର।`;

    const newsHeadlines = [
      {
        topic: 'କୃଷି ଓ ପାଣିପାଗ',
        headline: 'ସକାଳୁ ଜମି ପରିଦର୍ଶନ କରିବା ଏବଂ ପାଣିପାଗ ସୂଚନା ଦେଖି କୀଟନାଶକ ସିଞ୍ଚନ ନିଷ୍ପତ୍ତି ନେବା ଉଚିତ।',
      },
      {
        topic: 'ସ୍ୱାସ୍ଥ୍ୟ ସୂଚନା',
        headline: 'ଦିନରେ ଅତିକମ୍‌ରେ ୮ ଗ୍ଲାସ୍ ପାଣି ପିଅନ୍ତୁ ଏବଂ ନିୟମିତ ସମୟରେ ଔଷଧ ସେବନ କରନ୍ତୁ।',
      },
      {
        topic: 'ଶିକ୍ଷା ଓ ଦକ୍ଷତା',
        headline: 'ଛାତ୍ରଛାତ୍ରୀମାନେ ସକାଳର ଶାନ୍ତ ସମୟରେ କଠିନ ବିଷୟ ପୁନରାବୃତ୍ତି କଲେ ସ୍ମରଣଶକ୍ତି ବଢ଼େ।',
      },
      {
        topic: 'ଗ୍ରାମୀଣ ସଚେତନତା',
        headline: 'ସ୍ୱଚ୍ଛ ପାନୀୟ ଜଳ ଓ ପରିମଳ ଦ୍ୱାରା ଋତୁକାଳୀନ ରୋଗରୁ ପରିବାରକୁ ସୁରକ୍ଷିତ ରଖାଯାଇପାରିବ।',
      },
    ];

    const spokenScript = `ସୁପ୍ରଭାତ! ଆଜି ${dateLabel}। ଆଜିର ବିଶେଷତ୍ୱ: ${dateSignificance} ଆଜିର ପ୍ରେରଣାଦାୟକ ବାଣୀ: ${q.quote} — ${q.author}। ଆଜିର ମୁଖ୍ୟ ସୂଚନା: ${newsHeadlines
      .map((n) => `${n.topic}: ${n.headline}`)
      .join(' ')} ଆପଣଙ୍କ ଦିନ ଶୁଭମୟ ହେଉ।`;

    return {
      greeting: 'ସୁପ୍ରଭାତ! ଆପଣଙ୍କ ଦିନ ଶୁଭମୟ ହେଉ।',
      dateLabel,
      dateSignificance,
      motivationalQuote: q.quote,
      quoteAuthor: q.author,
      newsHeadlines,
      spokenScript,
      source: 'offline',
      generatedDate: getTodayIsoDate(),
    };
  }

  const q = OFFLINE_QUOTES_EN[dayIndex % OFFLINE_QUOTES_EN.length];
  const dateLabel = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const dateSignificance =
    NOTABLE_DATES[mmdd]?.en ||
    `${dateLabel} — a fresh opportunity to focus on your primary goals, community wellbeing, and mindful daily habits.`;

  const newsHeadlines = [
    {
      topic: 'Agriculture & Weather',
      headline:
        'Check your morning local rainfall and wind forecast before scheduling irrigation or fertilizer spraying.',
    },
    {
      topic: 'Health & Wellness',
      headline:
        'Starting the morning with warm water and 20 minutes of walking boosts focus and cardiovascular health.',
    },
    {
      topic: 'Education & Focus',
      headline:
        'Tackling your most important study or work agenda in the first 90 minutes improves daily completion rates.',
    },
    {
      topic: 'Community & Digital Safety',
      headline:
        'Keep emergency numbers and medical ID details updated offline for quick family access anytime.',
    },
  ];

  const spokenScript = `Good morning! Today is ${dateLabel}. Significance of the day: ${dateSignificance} Here is your morning inspiration: ${q.quote} — by ${q.author}. Today's briefing highlights: ${newsHeadlines
    .map((n) => `${n.topic}: ${n.headline}`)
    .join(' ')} Have a calm, productive day ahead.`;

  return {
    greeting: 'Good morning! Wishing you a focused and peaceful day.',
    dateLabel,
    dateSignificance,
    motivationalQuote: q.quote,
    quoteAuthor: q.author,
    newsHeadlines,
    spokenScript,
    source: 'offline',
    generatedDate: getTodayIsoDate(),
  };
}

export function composeCustomBriefingSpeech(
  briefing: MorningBriefingData,
  opts: { includeQuote: boolean; includeNews: boolean; includeDateSignificance: boolean },
  lang: Language
): string {
  const parts: string[] = [briefing.greeting];
  if (opts.includeDateSignificance) {
    parts.push(
      lang === 'or'
        ? `ଆଜିର ତାରିଖ ଓ ବିଶେଷତ୍ୱ: ${briefing.dateLabel}। ${briefing.dateSignificance}`
        : `Today is ${briefing.dateLabel}. ${briefing.dateSignificance}`
    );
  }
  if (opts.includeQuote) {
    parts.push(
      lang === 'or'
        ? `ଆଜିର ସୁବିଚାର: ${briefing.motivationalQuote} — ${briefing.quoteAuthor}।`
        : `Today's motivational quote: ${briefing.motivationalQuote} — by ${briefing.quoteAuthor}.`
    );
  }
  if (opts.includeNews && briefing.newsHeadlines.length > 0) {
    const headlineLine = briefing.newsHeadlines
      .map((h) => `${h.topic}: ${h.headline}`)
      .join(' ');
    parts.push(
      lang === 'or' ? `ଆଜିର ମୁଖ୍ୟ ଖବର ଓ ସୂଚନା: ${headlineLine}` : `Today's headlines: ${headlineLine}`
    );
  }
  return parts.join(' ');
}

// ============================================================================
// BUILT-IN OFFLINE BHAJANS & MYTHOLOGICAL BEDTIME STORIES (EN & OR)
// ============================================================================

export function getBuiltInBedtimeLibrary(lang: Language): BedtimeAudioItem[] {
  if (lang === 'or') {
    return [
      {
        id: 'bhajan-jagannath',
        mode: 'bhajan',
        title: 'ଜୟ ଜଗନ୍ନାଥ ସନ୍ଧ୍ୟା ପ୍ରାର୍ଥନା ଓ ଭଜନ',
        subtitle: 'ଶାନ୍ତି ଓ ଭକ୍ତିପୂର୍ଣ୍ଣ ରାତ୍ରି ବନ୍ଦନା',
        paragraphs: [
          'ଆହେ ନୀଳଶୈଳ ପ୍ରବଳ ମତ୍ତ ବାରଣ, ମୋ ଆରତ ନଳିନୀ ବନକୁ କର ଦଳନ। ହେ ଚକାଡୋଳା, ଦିନର ସମସ୍ତ କ୍ଳାନ୍ତି ଓ ଚିନ୍ତା ତୁମ ଶ୍ରୀଚରଣରେ ସମର୍ପଣ କରୁଛି।',
          'ଶାନ୍ତ ମନ, ନିର୍ମଳ ହୃଦୟ ଏବଂ କୃତଜ୍ଞତା ସହ ଏହି ରାତ୍ରିକୁ ସ୍ୱାଗତ କରୁଛି। ପରିବାରର ସମସ୍ତ ସଦସ୍ୟ ସୁସ୍ଥ ଓ ନିରାପଦ ରୁହନ୍ତୁ।',
          'ଧୀରେ ଧୀରେ ଶ୍ୱାସ ନିଅନ୍ତୁ, ମନକୁ ଶାନ୍ତ କରନ୍ତୁ। ଜୟ ଜଗନ୍ନାଥ, ଓଁ ଶାନ୍ତି ଶାନ୍ତି ଶାନ୍ତିଃ।',
        ],
        moralOrBlessing: 'ମନର ଶାନ୍ତି ଓ କୃତଜ୍ଞତା ସୁଖନିଦ୍ରାର ସର୍ବୋତ୍ତମ ପଥ।',
        spokenScript:
          'ଜୟ ଜଗନ୍ନାଥ। ଆହେ ନୀଳଶୈଳ ପ୍ରବଳ ମତ୍ତ ବାରଣ, ମୋ ଆରତ ନଳିନୀ ବନକୁ କର ଦଳନ। ହେ ମହାପ୍ରଭୁ, ଆଜିର ସମସ୍ତ କାର୍ଯ୍ୟ ଓ ଚିନ୍ତା ତୁମ ଚରଣରେ ଅର୍ପଣ କରୁଛି। ଧୀରେ ଧୀରେ ଲମ୍ବା ଶ୍ୱାସ ନିଅନ୍ତୁ ଏବଂ ମନକୁ ସମ୍ପୂର୍ଣ୍ଣ ଶାନ୍ତ କରନ୍ତୁ। ଓଁ ଶାନ୍ତି, ଶାନ୍ତି, ଶାନ୍ତିଃ। ଶୁଭ ରାତ୍ରି।',
      },
      {
        id: 'bhajan-shanti',
        mode: 'bhajan',
        title: 'ଓଁ ଶାନ୍ତି ମନ୍ତ୍ର ଓ କୃତଜ୍ଞତା ଧ୍ୟାନ',
        subtitle: 'ଶୋଇବା ପୂର୍ବରୁ ମାନସିକ ଶାନ୍ତି ପାଇଁ',
        paragraphs: [
          'ସର୍ବେ ଭବନ୍ତୁ ସୁଖିନଃ, ସର୍ବେ ସନ୍ତୁ ନିରାମୟାଃ। ସର୍ବେ ଭଦ୍ରାଣି ପଶ୍ୟନ୍ତୁ, ମା କଶ୍ଚିଦ୍ ଦୁଃଖଭାଗ୍ ଭବେତ୍।',
          'ଆଜିର ଦିନରେ ମିଳିଥିବା ସମସ୍ତ ଭଲ ଅନୁଭୂତି, ଖାଦ୍ୟ, ଆଶ୍ରୟ ଓ ପ୍ରିୟଜନଙ୍କ ପାଇଁ ହୃଦୟରୁ କୃତଜ୍ଞତା ଜ୍ଞାପନ କରନ୍ତୁ।',
          'ଆଖି ବନ୍ଦ କରି ପ୍ରତ୍ୟେକ ନିଶ୍ୱାସ ସହ ଶରୀରକୁ ଶିଥିଳ କରନ୍ତୁ।',
        ],
        moralOrBlessing: 'ସମସ୍ତ ପ୍ରାଣୀ ସୁଖୀ ଓ ନିରୋଗ ରୁହନ୍ତୁ।',
        spokenScript:
          'ସର୍ବେ ଭବନ୍ତୁ ସୁଖିନଃ, ସର୍ବେ ସନ୍ତୁ ନିରାମୟାଃ। ସର୍ବେ ଭଦ୍ରାଣି ପଶ୍ୟନ୍ତୁ, ମା କଶ୍ଚିଦ୍ ଦୁଃଖଭାଗ୍ ଭବେତ୍। ଆଜିର ଦିନ ପାଇଁ କୃତଜ୍ଞ ହୁଅନ୍ତୁ, ଫୋନ୍ ଓ ଅନ୍ୟ ଯନ୍ତ୍ରପାତି ଦୂରରେ ରଖନ୍ତୁ ଏବଂ ଶାନ୍ତିରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ। ଓଁ ଶାନ୍ତିଃ।',
      },
      {
        id: 'story-dasia',
        mode: 'story',
        title: 'ଭକ୍ତ ଦାସିଆ ବାଉରୀ ଓ ଶ୍ରୀଜଗନ୍ନାଥଙ୍କ ନଡ଼ିଆ',
        subtitle: 'ଓଡ଼ିଶାର କାଳଜୟୀ ଭକ୍ତି କାହାଣୀ',
        paragraphs: [
          'ପୁରାକାଳରେ ବାଲିଗାଁରେ ଦାସିଆ ବାଉରୀ ନାମକ ଜଣେ ସରଳ ଓ ନିଷ୍ଠାପର ଭକ୍ତ ବାସ କରୁଥିଲେ। ସେ ମନେ ମନେ ମହାପ୍ରଭୁ ଶ୍ରୀଜଗନ୍ନାଥଙ୍କୁ ଗଭୀର ଭକ୍ତି କରୁଥିଲେ।',
          'ଦିନେ ଗାଁର ଜଣେ ବ୍ୟକ୍ତି ପୁରୀ ଯାଉଥିବା ଦେଖି ଦାସିଆ ତାଙ୍କୁ ଗୋଟିଏ ନଡ଼ିଆ ଦେଇ କହିଲେ — ଯଦି ପ୍ରଭୁ ନିଜେ ହାତ ବଢ଼ାଇ ନେବେ, ତେବେ ଦେବ।',
          'ବଡ଼ଦେଉଳ ଆଗରେ ପହଞ୍ଚି ଯେତେବେଳେ ସେହି ବ୍ୟକ୍ତି ଭକ୍ତି ସହ ଦାସିଆଙ୍କ କଥା କହିଲେ, ଆଶ୍ଚର୍ଯ୍ୟଜନକ ଭାବେ ରତ୍ନସିଂହାସନରୁ ଶ୍ରୀଜଗନ୍ନାଥଙ୍କ ହାତ ବଢ଼ି ଆସି ନଡ଼ିଆଟି ଗ୍ରହଣ କଲା।',
          'ସେହିଦିନଠାରୁ ପ୍ରମାଣିତ ହେଲା ଯେ ପ୍ରଭୁ ଧନସମ୍ପତ୍ତି ନୁହେଁ, କେବଳ ନିର୍ମଳ ଭକ୍ତି ଓ ସତ୍ୟ ହୃଦୟ ଦେଖନ୍ତି।',
        ],
        moralOrBlessing: 'ନିର୍ମଳ ଭକ୍ତି ଓ ସରଳ ହୃଦୟ ସବୁଠାରୁ ବଡ଼ ଶକ୍ତି।',
        spokenScript:
          'ଆଜିର ରାତ୍ରି କାହାଣୀ: ଭକ୍ତ ଦାସିଆ ବାଉରୀ ଓ ଶ୍ରୀଜଗନ୍ନାଥଙ୍କ ନଡ଼ିଆ। ପୁରାକାଳରେ ବାଲିଗାଁରେ ଦାସିଆ ବାଉରୀ ନାମକ ଜଣେ ସରଳ ଭକ୍ତ ଥିଲେ। ଦିନେ ପୁରୀ ଯାଉଥିବା ଜଣେ ଯାତ୍ରୀଙ୍କ ହାତରେ ସେ ମହାପ୍ରଭୁଙ୍କ ପାଇଁ ଗୋଟିଏ ନଡ଼ିଆ ପଠାଇଲେ। ବଡ଼ଦେଉଳରେ ପହଞ୍ଚି ଯେତେବେଳେ ଯାତ୍ରୀ ଜଣକ ଭକ୍ତିପୂର୍ବକ ନଡ଼ିଆ ଅର୍ପଣ କଲେ, ପ୍ରଭୁ ଶ୍ରୀଜଗନ୍ନାଥ ନିଜେ ହାତ ବଢ଼ାଇ ଭକ୍ତ ଦାସିଆଙ୍କ ନଡ଼ିଆ ଗ୍ରହଣ କଲେ। ଏହି କାହାଣୀ ଆମକୁ ଶିଖାଏ ଯେ ନିର୍ମଳ ମନ ଓ ସରଳ ଭକ୍ତି ହିଁ ଜୀବନର ଶ୍ରେଷ୍ଠ ସମ୍ପଦ। ଶୁଭ ରାତ୍ରି।',
      },
      {
        id: 'story-dhruva',
        mode: 'story',
        title: 'ବାଳକ ଧ୍ରୁବ ଓ ଧ୍ରୁବତାରାର କାହାଣୀ',
        subtitle: 'ପୁରାଣରୁ ଅଟଳ ସଂକଳ୍ପର କଥା',
        paragraphs: [
          'ପ୍ରାଚୀନ କାଳରେ ରାଜା ଉତ୍ତାନପାଦଙ୍କ ପୁତ୍ର ଧ୍ରୁବ ମାତ୍ର ପାଞ୍ଚ ବର୍ଷ ବୟସରେ ଅଟଳ ସଂକଳ୍ପ ଓ ଶାନ୍ତ ସାଧନାର ପଥ ବାଛିଥିଲେ।',
          'ଦେବର୍ଷି ନାରଦଙ୍କ ଉପଦେଶ ଅନୁସାରେ ଧ୍ରୁବ ମଧୁବନରେ ଏକାଗ୍ର ଚିତ୍ତରେ ଭଗବାନ ବିଷ୍ଣୁଙ୍କର ଧ୍ୟାନ କଲେ।',
          'ତାଙ୍କ ଶାନ୍ତି, ଧୈର୍ଯ୍ୟ ଓ ନିଷ୍ଠାରେ ପ୍ରସନ୍ନ ହୋଇ ଭଗବାନ ତାଙ୍କୁ ଆକାଶରେ ସବୁଠାରୁ ଉଜ୍ଜ୍ୱଳ ଓ ଅଚଳ ସ୍ଥାନ — ଧ୍ରୁବତାରାର ଆଶୀର୍ବାଦ ଦେଲେ।',
        ],
        moralOrBlessing: 'ଧୈର୍ଯ୍ୟ ଓ ଶାନ୍ତ ମନରେ ଅସମ୍ଭବ ମଧ୍ୟ ସମ୍ଭବ ହୁଏ।',
        spokenScript:
          'ଆଜିର ପୌରାଣିକ କାହାଣୀ: ବାଳକ ଧ୍ରୁବ ଓ ଧ୍ରୁବତାରା। ପ୍ରାଚୀନ କାଳରେ ପାଞ୍ଚ ବର୍ଷର ବାଳକ ଧ୍ରୁବ ଦେବର୍ଷି ନାରଦଙ୍କ ଉପଦେଶରେ ଶାନ୍ତ ମନରେ ତପସ୍ୟା କଲେ। ତାଙ୍କର ଅଟଳ ଧୈର୍ଯ୍ୟ ଓ ନିଷ୍ଠାରେ ପ୍ରସନ୍ନ ହୋଇ ଭଗବାନ ବିଷ୍ଣୁ ତାଙ୍କୁ ଆକାଶର ଅଚଳ ନକ୍ଷତ୍ର ଧ୍ରୁବତାରା ଭାବେ ଆଶୀର୍ବାଦ କଲେ। ଧୈର୍ଯ୍ୟ ଓ ଶାନ୍ତ ମନ ସହ ଆଜି ରାତିରେ ସୁଖନିଦ୍ରା ନିଅନ୍ତୁ। ଶୁଭ ରାତ୍ରି।',
      },
    ];
  }

  return [
    {
      id: 'bhajan-jagannath',
      mode: 'bhajan',
      title: 'Ahe Nila Saila — Evening Jagannath Prayer',
      subtitle: 'Peaceful Devotional Contemplation from Odisha',
      paragraphs: [
        'Ahe Nila Saila, O Lord of the Blue Mountain, calm the restless waves of the day and grant serenity to every weary heart.',
        'Release the worries of work, unfinished chores, and tomorrow’s uncertainties. Place them gently aside for the night.',
        'Take three slow, deep breaths. May peace abide in your home, your family, and your rest tonight. Jai Jagannath.',
      ],
      moralOrBlessing: 'Gratitude and surrender invite deep, restorative sleep.',
      spokenScript:
        'Evening Jagannath Prayer. Ahe Nila Saila, O Lord of the Blue Mountain, calm the restless waves of the day and bless every home with peace. Gently release all worries of the day. Breathe in slowly, and breathe out softly. May your mind rest in calm gratitude tonight. Jai Jagannath. Om Shanti, Shanti, Shanti.',
    },
    {
      id: 'bhajan-shanti',
      mode: 'bhajan',
      title: 'Sarve Bhavantu Sukhinah — Peace & Gratitude Chant',
      subtitle: 'Universal Vedic Bedtime Prayer',
      paragraphs: [
        'Sarve bhavantu sukhinah, sarve santu niramayah. May all beings everywhere be happy, healthy, and free from sorrow.',
        'As you prepare to sleep, recall three small blessings from today — a kind word, a meal shared, or a moment of quiet.',
        'Dim your lights, keep your phone away from your pillow, and let your shoulders relax completely.',
      ],
      moralOrBlessing: 'Wishing peace to all brings quietness to your own mind.',
      spokenScript:
        'Evening Peace Chant. Sarve bhavantu sukhinah, sarve santu niramayah. May all beings be happy, healthy, and peaceful. Recall three quiet blessings from your day, dim your screen, and let your breathing slow down gently. Om Shanti. Good night.',
    },
    {
      id: 'story-dasia',
      mode: 'story',
      title: 'Bhakta Dasia Bauri & The Offered Coconut',
      subtitle: 'Timeless Odisha Folk & Jagannath Lore',
      paragraphs: [
        'Long ago in Baligaon lived Dasia Bauri, a humble weaver whose heart overflowed with quiet devotion to Lord Jagannath of Puri.',
        'One day, seeing a villager leaving for Puri, Dasia handed him a single ripe coconut and softly asked: "Offer this only if the Lord Himself stretches out His hand to accept it."',
        'At the grand temple gates, when the villager spoke Dasia’s name with sincerity, a divine hand appeared from the sanctum and accepted the humble coconut in full view of all.',
        'The gentle lesson lived on across centuries: sincerity of heart matters far more than grandeur or wealth.',
      ],
      moralOrBlessing: 'A pure, humble heart always finds grace and peace.',
      spokenScript:
        'Bedtime Story: Bhakta Dasia Bauri and the Offered Coconut. Long ago in Baligaon lived Dasia Bauri, a humble weaver devoted to Lord Jagannath. One morning, he entrusted a simple coconut to a traveler bound for Puri, asking him to offer it only if the Lord reached out directly. At the temple, as the traveler spoke Dasia’s message, Lord Jagannath Himself accepted the offering. The tale reminds us that humility and warmth of heart are life’s greatest treasures. Rest peacefully tonight.',
    },
    {
      id: 'story-dhruva',
      mode: 'story',
      title: 'Young Dhruva & The Unwavering North Star',
      subtitle: 'Classic Puranic Tale of Calm Perseverance',
      paragraphs: [
        'In ancient times, five-year-old Prince Dhruva sought a place of lasting peace and steadiness that no passing storm could shake.',
        'Guided by the gentle sage Narada, Dhruva sat beneath the quiet stars of Madhuvana, calming his breath and focusing his thoughts with pure serenity.',
        'Touched by his unshakable calm and devotion, Lord Vishnu blessed Dhruva with the highest, steadiest place in the night sky — Dhruva Tara, the North Star that guides travelers home.',
      ],
      moralOrBlessing: 'Steadiness and quiet calm guide us through every dark night.',
      spokenScript:
        'Bedtime Mythological Story: Young Dhruva and the North Star. Long ago, young Dhruva walked into the serene forest of Madhuvana under the gentle guidance of Sage Narada. Through calm breathing, patience, and steadfast focus, Dhruva earned the eternal blessing of becoming Dhruva Tara, the unwavering North Star shining softly above every traveler. Like the quiet night sky, let your mind grow still and peaceful. Good night.',
    },
  ];
}

// ============================================================================
// WEB AUDIO API: ALARM CHIMES & CONTINUOUS RELAXING AMBIENT SOUNDSCAPES
// ============================================================================

let chimeCtx: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!chimeCtx || chimeCtx.state === 'closed') {
    chimeCtx = new Ctx();
  }
  if (chimeCtx.state === 'suspended') {
    chimeCtx.resume().catch(() => {});
  }
  return chimeCtx;
}

export function playWakeAlarmTone(tone: WakeToneId = 'sunrise'): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (tone === 'temple_bell') {
    const partials = [440, 882, 1325];
    for (let strike = 0; strike < 2; strike++) {
      const start = now + strike * 1.1;
      partials.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        const amp = 0.22 / (idx + 1);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(amp, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.0);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 1.05);
      });
    }
    return;
  }

  // Sunrise or Gentle Harp rising pentatonic notes (C5, D5, E5, G5, A5, C6)
  const notes =
    tone === 'gentle_harp'
      ? [392.0, 493.88, 587.33, 783.99, 987.77]
      : [523.25, 587.33, 659.25, 783.99, 1046.5];

  notes.forEach((freq, i) => {
    const start = now + i * 0.17;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tone === 'gentle_harp' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.6);
  });
}

export function playAgendaAlertChime(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [659.25, 880].forEach((freq, i) => {
    const start = now + i * 0.2;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.4);
  });
}

export function playBedtimeLullabyChime(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  // Soft descending notes: G4 -> E4 -> D4 -> C4
  [392.0, 329.63, 293.66, 261.63].forEach((freq, i) => {
    const start = now + i * 0.28;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.9);
  });
}

/**
 * Continuous 100% offline Web Audio API Ambient Soundscape synthesizer.
 * Generates genuine Rain, Tanpura Drone, Night Breeze, or Evening Chimes with volume control.
 */
export class AmbientSoundPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private chimeIntervalId: number | null = null;
  private currentTrack: AmbientTrackId | null = null;

  public start(track: AmbientTrackId, volume = 0.35): void {
    this.stop();
    if (typeof window === 'undefined') return;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(Math.max(0.02, Math.min(1, volume)), ctx.currentTime + 1.2);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.currentTrack = track;

    if (track === 'rain' || track === 'night_breeze') {
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Brown/pink smoothing for warm natural rain or breeze
        output[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = output[i];
        output[i] *= track === 'rain' ? 2.4 : 3.2;
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = track === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = track === 'rain' ? 950 : 280;
      filter.Q.value = track === 'rain' ? 0.65 : 0.9;

      // Subtle breathing LFO modulation
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = track === 'rain' ? 0.14 : 0.09;
      lfoGain.gain.value = track === 'rain' ? 180 : 95;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      source.connect(filter);
      filter.connect(master);
      source.start();
      this.activeNodes.push(source, filter, lfo, lfoGain);
      return;
    }

    if (track === 'tanpura') {
      // Warm Sa (C3) - Pa (G3) - Sa (C4) meditative Indian classical drone
      const freqs = [130.81, 196.0, 261.63, 262.1];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;

        filter.type = 'lowpass';
        filter.frequency.value = 520;

        // Gentle slow pulse mimicking plucked tanpura strings
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.22 + idx * 0.07;
        lfoGain.gain.value = 0.04;
        g.gain.value = idx === 0 ? 0.14 : 0.11;

        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        osc.connect(filter);
        filter.connect(g);
        g.connect(master);

        osc.start();
        lfo.start();
        this.activeNodes.push(osc, filter, g, lfo, lfoGain);
      });
      return;
    }

    if (track === 'evening_chimes') {
      // Soft ambient pad + gentle spaced pentatonic wind chimes
      const pad = ctx.createOscillator();
      const padGain = ctx.createGain();
      pad.type = 'sine';
      pad.frequency.value = 174.61; // F3 warm harmonic base
      padGain.gain.value = 0.11;
      pad.connect(padGain);
      padGain.connect(master);
      pad.start();
      this.activeNodes.push(pad, padGain);

      const chimeScale = [523.25, 587.33, 659.25, 783.99, 880.0];
      const strikeBell = () => {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const freq = chimeScale[Math.floor(Math.random() * chimeScale.length)];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.18, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.5);
      };

      strikeBell();
      this.chimeIntervalId = window.setInterval(strikeBell, 2800);
    }
  }

  public setVolume(volume: number): void {
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.01, Math.min(1, volume)),
        this.ctx.currentTime,
        0.1
      );
    }
  }

  public stop(): void {
    if (this.chimeIntervalId !== null) {
      window.clearInterval(this.chimeIntervalId);
      this.chimeIntervalId = null;
    }
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
        n.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.currentTrack = null;
  }

  public getActiveTrack(): AmbientTrackId | null {
    return this.currentTrack;
  }
}
