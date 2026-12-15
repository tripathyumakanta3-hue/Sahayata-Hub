import { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Languages,
  Loader2,
  MapPin,
  Search,
  Send,
  Sparkles,
  Utensils,
  Volume2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  CULTURAL_FESTIVALS,
  REGIONAL_UI_STRINGS,
  SAMBALPURI_DICTIONARY,
  type CulturalFestival,
  type DictionaryCategory,
  type RegionalUiLang,
} from '../../data/sambalpuriCultureData';
import { ReadAloudButton } from '../ReadAloudButton';
import { speakText } from '../../utils/speech';

interface CulturalHeritageSectionProps {
  uiLang: RegionalUiLang;
  appLang: Language;
  onShareToChat: (text: string) => void;
}

const SEASON_FILTERS: Array<{
  id: 'all' | CulturalFestival['season'];
  labelKey: 'allSeasons' | 'monsoon' | 'autumn' | 'winter' | 'summer';
}> = [
  { id: 'all', labelKey: 'allSeasons' },
  { id: 'monsoon', labelKey: 'monsoon' },
  { id: 'autumn', labelKey: 'autumn' },
  { id: 'winter', labelKey: 'winter' },
  { id: 'summer', labelKey: 'summer' },
];

const DICT_CATEGORIES: Array<{
  id: DictionaryCategory;
  sbp: string;
  or: string;
  en: string;
}> = [
  { id: 'all', sbp: 'ସବୁ ଶବ୍ଦ', or: 'ସବୁ ଶବ୍ଦ', en: 'All Words' },
  { id: 'greetings', sbp: 'ଜୁହାର୍ ଓ ସ୍ୱାଭିମାନ୍', or: 'ଅଭିବାଦନ ଓ ଗର୍ବ', en: 'Greetings & Pride' },
  { id: 'family', sbp: 'ପରିବାର୍ ଓ ସମାଜ୍', or: 'ପରିବାର ଓ ସମାଜ', en: 'Family & Society' },
  { id: 'farming', sbp: 'ଚାଷ୍ ଓ ଗାଁ ଜୀବନ୍', or: 'କୃଷି ଓ ଗ୍ରାମ୍ୟ', en: 'Farming & Village' },
  { id: 'home', sbp: 'ଖାଦ୍ୟ ଓ ବାନ୍ଧକଳା', or: 'ଖାଦ୍ୟ ଓ ହସ୍ତତନ୍ତ', en: 'Food & Handloom' },
  { id: 'daily', sbp: 'ଦୈନନ୍ଦିନ୍ କଥା', or: 'ଦୈନନ୍ଦିନ କଥା', en: 'Daily Words' },
  { id: 'proverbs', sbp: 'ଢଗଢମାଳି', or: 'ଲୋକବାଣୀ', en: 'Proverbs' },
];

export function CulturalHeritageSection({
  uiLang,
  appLang,
  onShareToChat,
}: CulturalHeritageSectionProps) {
  const copy = REGIONAL_UI_STRINGS[uiLang];
  const [seasonFilter, setSeasonFilter] = useState<'all' | CulturalFestival['season']>('all');
  const [selectedFestivalId, setSelectedFestivalId] = useState<string>('nuakhai');
  const [nuakhaiImgFailed, setNuakhaiImgFailed] = useState(false);

  // Dictionary search & category state
  const [dictQuery, setDictQuery] = useState('');
  const [dictCategory, setDictCategory] = useState<DictionaryCategory>('all');

  // Instant Sambalpuri <-> Odia live phrase translator (for any word outside the built-in glossary)
  const [livePhrase, setLivePhrase] = useState('');
  const [translatingPhrase, setTranslatingPhrase] = useState(false);
  const [livePhraseError, setLivePhraseError] = useState<string | null>(null);
  const [livePhraseResult, setLivePhraseResult] = useState<{
    sbp: string;
    or: string;
    hi: string;
    en: string;
  } | null>(null);

  const filteredFestivals = useMemo(() => {
    if (seasonFilter === 'all') return CULTURAL_FESTIVALS;
    return CULTURAL_FESTIVALS.filter((f) => f.season === seasonFilter);
  }, [seasonFilter]);

  const activeFestival =
    CULTURAL_FESTIVALS.find((f) => f.id === selectedFestivalId) ?? CULTURAL_FESTIVALS[0];

  const filteredDictionary = useMemo(() => {
    const q = dictQuery.trim().toLowerCase();
    return SAMBALPURI_DICTIONARY.filter((entry) => {
      if (dictCategory !== 'all' && entry.category !== dictCategory) return false;
      if (!q) return true;
      return (
        entry.sambalpuri.toLowerCase().includes(q) ||
        entry.pronunciation.toLowerCase().includes(q) ||
        entry.odia.toLowerCase().includes(q) ||
        entry.english.toLowerCase().includes(q) ||
        entry.exampleSbp.toLowerCase().includes(q)
      );
    });
  }, [dictQuery, dictCategory]);

  const handleLiveTranslatePhrase = async () => {
    const trimmed = livePhrase.trim();
    if (!trimmed || translatingPhrase) return;
    setTranslatingPhrase(true);
    setLivePhraseError(null);
    try {
      const res = await fetch('/api/regional/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, sourceLang: 'auto' }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        translations?: { sbp: string; or: string; hi: string; en: string };
        error?: string;
      };
      if (!res.ok || !data.translations) {
        setLivePhraseError(
          data.error ||
            (uiLang === 'en'
              ? 'Could not translate this phrase right now.'
              : 'ଏହି ବାକ୍ୟ ଅନୁବାଦ ହୋଇପାରିଲା ନାହିଁ।')
        );
        return;
      }
      setLivePhraseResult(data.translations);
    } catch {
      setLivePhraseError(
        uiLang === 'en'
          ? 'Unable to connect to translation service.'
          : 'ଅନୁବାଦ ସେବା ସହ ସଂଯୋଗ ହୋଇପାରିଲା ନାହିଁ।'
      );
    } finally {
      setTranslatingPhrase(false);
    }
  };

  const getFestivalTitle = (f: CulturalFestival) =>
    uiLang === 'sbp' ? f.nameSbp : uiLang === 'or' ? f.nameOr : f.nameEn;

  const getFestivalTithi = (f: CulturalFestival) =>
    uiLang === 'sbp' ? f.tithiSbp : uiLang === 'or' ? f.tithiOr : f.tithiEn;

  const getFestivalSummary = (f: CulturalFestival) =>
    uiLang === 'sbp' ? f.summarySbp : uiLang === 'or' ? f.summaryOr : f.summaryEn;

  const activeSpeechSummary = `${getFestivalTitle(activeFestival)}. ${getFestivalTithi(activeFestival)}. ${getFestivalSummary(activeFestival)} ${
    uiLang === 'sbp' ? activeFestival.greetingSbp : activeFestival.greetingOr
  }`;

  return (
    <div className="space-y-8">
      {/* ===================================================================== */}
      {/* SUB-SECTION 1: SAMBALPURI & ODIA CULTURAL CALENDAR                    */}
      {/* ===================================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#8B1E24] inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4" />
              <span>
                {uiLang === 'sbp'
                  ? 'ପଶ୍ଚିମ ଓଡ଼ିଶା ଆର୍ ଓଡ଼ିଶା ପଞ୍ଜିକା'
                  : uiLang === 'or'
                    ? 'ପଶ୍ଚିମ ଓଡ଼ିଶା ଓ ଓଡ଼ିଶା ପର୍ବପର୍ବାଣୀ'
                    : 'Western Odisha & Odisha Heritage Almanac'}
              </span>
            </p>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
              {copy.calendarTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">{copy.calendarSub}</p>
          </div>

          <div
            role="group"
            aria-label="Filter festivals by season"
            className="flex flex-wrap items-center gap-1.5"
          >
            {SEASON_FILTERS.map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => setSeasonFilter(sf.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer min-h-[40px] whitespace-nowrap ${
                  seasonFilter === sf.id
                    ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {copy[sf.labelKey]}
              </button>
            ))}
          </div>
        </div>

        {/* Featured Festival Spotlight + Cultural Grid */}
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 5 cols: Editorial Spotlight Card for Selected Festival */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <div className="relative h-48 sm:h-52 w-full bg-gradient-to-br from-[#6B1218] via-[#8B1E24] to-slate-900 overflow-hidden">
              {!nuakhaiImgFailed && (
                <img
                  src="/src/assets/images/nuakhai_cultural_celebration_1797256213820.jpg"
                  alt={getFestivalTitle(activeFestival)}
                  referrerPolicy="no-referrer"
                  onError={() => setNuakhaiImgFailed(true)}
                  className="w-full h-full object-cover object-center opacity-85"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white space-y-1">
                <p className="text-xs font-semibold text-amber-200">
                  {getFestivalTithi(activeFestival)}
                </p>
                <h4 className="text-lg sm:text-xl font-extrabold leading-snug">
                  {getFestivalTitle(activeFestival)}
                </h4>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-sm text-slate-800 leading-relaxed">
                {getFestivalSummary(activeFestival)}
              </p>

              <div className="space-y-2.5 text-xs sm:text-sm border-t border-slate-200 pt-3.5">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#8B1E24] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">{copy.ritualsLabel}: </span>
                    <span className="text-slate-700">
                      {uiLang === 'sbp' ? activeFestival.ritualsSbp : activeFestival.ritualsOr}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Utensils className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">{copy.dishesLabel}: </span>
                    <span className="text-slate-700">
                      {uiLang === 'sbp' ? activeFestival.dishesSbp : activeFestival.dishesOr}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">{copy.regionLabel}: </span>
                    <span className="text-slate-700">{activeFestival.regionHighlight}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 pt-1">
                  <span className="font-bold text-slate-800">{copy.folkArtLabel}: </span>
                  {activeFestival.folkArt}
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">{copy.greetingLabel}</p>
                  <p className="text-base font-extrabold text-[#8B1E24] mt-0.5">
                    “{uiLang === 'sbp' ? activeFestival.greetingSbp : activeFestival.greetingOr}”
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ReadAloudButton
                    text={activeSpeechSummary}
                    lang={uiLang === 'en' ? 'en' : 'or'}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onShareToChat(
                        `${uiLang === 'sbp' ? activeFestival.greetingSbp : activeFestival.greetingOr} (${getFestivalTitle(activeFestival)} — ${getFestivalTithi(activeFestival)})`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#8B1E24] hover:bg-[#70161B] text-white text-xs sm:text-sm font-bold cursor-pointer min-h-[42px]"
                  >
                    <Send className="w-4 h-4" />
                    <span>{copy.shareToChat}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right 7 cols: All Festivals Interactive Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredFestivals.map((fest) => {
              const isSelected = fest.id === activeFestival.id;
              return (
                <button
                  key={fest.id}
                  type="button"
                  onClick={() => setSelectedFestivalId(fest.id)}
                  className={`text-left rounded-2xl border p-4 transition cursor-pointer flex flex-col justify-between gap-2 min-h-[116px] ${
                    isSelected
                      ? 'bg-[#8B1E24] text-white border-[#8B1E24] shadow-sm'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-[#8B1E24]/50 hover:bg-slate-50'
                  }`}
                >
                  <div className="space-y-1">
                    <p
                      className={`text-xs font-semibold ${
                        isSelected ? 'text-amber-200' : 'text-[#8B1E24]'
                      }`}
                    >
                      {getFestivalTithi(fest)}
                    </p>
                    <h4 className="text-sm sm:text-base font-extrabold leading-snug">
                      {getFestivalTitle(fest)}
                    </h4>
                  </div>

                  <p
                    className={`text-xs line-clamp-2 leading-relaxed ${
                      isSelected ? 'text-rose-100' : 'text-slate-600'
                    }`}
                  >
                    {getFestivalSummary(fest)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SUB-SECTION 2: SAMBALPURI - ODIA DICTIONARY & LIVE TRANSLATOR         */}
      {/* ===================================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-emerald-800 inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                <span>
                  {uiLang === 'sbp'
                    ? 'ଭାଷା ସ୍ୱାଭିମାନ୍ ଶବ୍ଦକୋଷ'
                    : uiLang === 'or'
                      ? 'ସମ୍ବଲପୁରୀ ଓ ଓଡ଼ିଆ ଶବ୍ଦ ଭଣ୍ଡାର'
                      : 'Sambalpuri – Odia Living Lexicon'}
                </span>
              </p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                {copy.dictionaryTitle}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">{copy.dictionarySub}</p>
            </div>
            <p className="text-xs font-bold text-slate-500 font-mono-tabular">
              {filteredDictionary.length} / {SAMBALPURI_DICTIONARY.length}{' '}
              {uiLang === 'en' ? 'entries' : 'ଶବ୍ଦ'}
            </p>
          </div>

          {/* Search Bar + Category Filter Buttons */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DICT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setDictCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer min-h-[38px] whitespace-nowrap ${
                  dictCategory === cat.id
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {uiLang === 'sbp' ? cat.sbp : uiLang === 'or' ? cat.or : cat.en}
              </button>
            ))}
          </div>

          {/* Instant Live Sambalpuri <-> Odia Sentence Translator */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Languages className="w-4 h-4 text-[#8B1E24]" />
              <span>
                {uiLang === 'sbp'
                  ? 'ଯେ କୌଣସି ବାକ୍ୟ ସମ୍ବଲପୁରୀ ↔ ଓଡ଼ିଆ ↔ ହିନ୍ଦୀ ↔ English ଅନୁବାଦ୍ କରୁନ୍:'
                  : uiLang === 'or'
                    ? 'ଯେ କୌଣସି ଶବ୍ଦ ବା ବାକ୍ୟ ସମ୍ବଲପୁରୀ ↔ ଓଡ଼ିଆ ↔ ହିନ୍ଦୀ ↔ English ଅନୁବାଦ କରନ୍ତୁ:'
                    : 'Instant Sambalpuri ↔ Odia ↔ Hindi ↔ English Sentence Translator:'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={livePhrase}
                onChange={(e) => setLivePhrase(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleLiveTranslatePhrase();
                }}
                placeholder={
                  uiLang === 'en'
                    ? 'Type any sentence (e.g., How is the paddy harvest this year?)'
                    : 'ଯେ କୌଣସି ବାକ୍ୟ ଲେଖନ୍ତୁ (ଯଥା: ଆଜି ଗାଁ ମଣ୍ଡିରେ ଧାନ ବିକ୍ରି କେମିତି ଚାଲିଛି?)'
                }
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[44px]"
              />
              <button
                type="button"
                onClick={handleLiveTranslatePhrase}
                disabled={!livePhrase.trim() || translatingPhrase}
                className="px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                {translatingPhrase ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Languages className="w-4 h-4" />
                )}
                <span>
                  {uiLang === 'sbp'
                    ? 'ଅନୁବାଦ୍ କରୁନ୍'
                    : uiLang === 'or'
                      ? 'ଅନୁବାଦ କରନ୍ତୁ'
                      : 'Translate'}
                </span>
              </button>
            </div>

            {livePhraseError && (
              <p className="text-xs font-semibold text-rose-700">{livePhraseError}</p>
            )}

            {livePhraseResult && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {(
                  [
                    { label: 'ସମ୍ବଲପୁରୀ (Sambalpuri)', val: livePhraseResult.sbp, tts: 'or' as Language },
                    { label: 'ଓଡ଼ିଆ (Odia)', val: livePhraseResult.or, tts: 'or' as Language },
                    { label: 'हिन्दी (Hindi)', val: livePhraseResult.hi, tts: 'en' as Language },
                    { label: 'English', val: livePhraseResult.en, tts: 'en' as Language },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-white border border-slate-200 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-500">{item.label}</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{item.val}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(item.val, item.tts)}
                      aria-label={`Listen to ${item.label}`}
                      className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Dictionary Entries Grid */}
        <div className="p-5 sm:p-6">
          {filteredDictionary.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-800">
                {uiLang === 'en'
                  ? 'No matching dictionary word found — try the live translator box above!'
                  : 'ଏହି ଶବ୍ଦ ତାଲିକାରେ ମିଳିଲା ନାହିଁ — ଉପରର ଲାଇଭ୍ ଅନୁବାଦକରେ ଅନୁବାଦ କରନ୍ତୁ!'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDictionary.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-base sm:text-lg font-extrabold text-[#8B1E24] leading-snug">
                          {entry.sambalpuri}
                        </h4>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          {entry.pronunciation} · {entry.english}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(`${entry.sambalpuri}। ${entry.odia}। ${entry.exampleSbp}`, 'or')
                        }
                        aria-label={`${copy.listenLabel}: ${entry.sambalpuri}`}
                        className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-[#8B1E24] hover:text-white text-slate-700 inline-flex items-center justify-center shrink-0 transition cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm font-bold text-slate-900">
                      <span className="text-xs font-semibold text-slate-500">
                        {uiLang === 'en' ? 'Odia: ' : 'ଓଡ଼ିଆ: '}
                      </span>
                      {entry.odia}
                    </p>

                    <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1 border border-slate-100">
                      <p className="font-semibold text-slate-900">{entry.exampleSbp}</p>
                      <p className="text-slate-600">{entry.exampleOr}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-semibold text-slate-400">
                      {appLang === 'or' ? 'ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ' : 'Sambalpuri–Odia'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onShareToChat(`${entry.sambalpuri} — ${entry.exampleSbp}`)
                      }
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{copy.shareToChat}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
