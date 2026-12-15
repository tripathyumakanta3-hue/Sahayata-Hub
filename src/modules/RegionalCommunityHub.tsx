import { useState } from 'react';
import { CalendarDays, MessageCircle } from 'lucide-react';
import type { Language, ModuleId } from '../types';
import {
  CULTURAL_FESTIVALS,
  REGIONAL_UI_STRINGS,
  SAMBALPURI_DICTIONARY,
  type RegionalUiLang,
} from '../data/sambalpuriCultureData';
import { CulturalHeritageSection } from '../components/regional/CulturalHeritageSection';
import { RegionalWhatsAppChat } from '../components/regional/RegionalWhatsAppChat';

interface RegionalCommunityHubProps {
  lang: Language;
  onNavigateModule?: (moduleId: ModuleId) => void;
}

type RegionalPart = 'heritage' | 'chat';

export function RegionalCommunityHub({ lang, onNavigateModule }: RegionalCommunityHubProps) {
  // Default to authentic Sambalpuri interface so Sambalpuri pride shines immediately
  const [uiLang, setUiLang] = useState<RegionalUiLang>(() => (lang === 'en' ? 'sbp' : 'sbp'));
  const [activePart, setActivePart] = useState<RegionalPart>('chat');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [chatDraftFromHeritage, setChatDraftFromHeritage] = useState<string | null>(null);

  const copy = REGIONAL_UI_STRINGS[uiLang];

  const handleShareFromHeritage = (text: string) => {
    setChatDraftFromHeritage(text);
    setActivePart('chat');
  };

  return (
    <div className="space-y-6">
      {/* SAMBALPURI PRIDE HERO BANNER WITH PASAPALLI HERITAGE PHOTOGRAPHY */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="relative h-52 sm:h-60 w-full bg-gradient-to-br from-[#5C1016] via-[#8B1E24] to-slate-950 overflow-hidden">
          {!heroImgFailed && (
            <img
              src="/src/assets/images/sambalpuri_pasapalli_hero_1797256212821.jpg"
              alt={copy.heroTitle}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/50 to-slate-950/20" />

          <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-between">
            {/* Top row: Sambalpuri Kicker + Interface Language Switcher (Sambalpuri / Odia / English) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold text-amber-200">{copy.juharKicker}</p>

              <div
                role="group"
                aria-label="Regional interface language"
                className="inline-flex items-center p-1 rounded-xl bg-slate-950/75 backdrop-blur-sm border border-white/20"
              >
                {(
                  [
                    { id: 'sbp', label: 'ସମ୍ବଲପୁରୀ' },
                    { id: 'or', label: 'ଓଡ଼ିଆ' },
                    { id: 'en', label: 'English' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setUiLang(item.id)}
                    aria-pressed={uiLang === item.id}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer min-h-[34px] whitespace-nowrap ${
                      uiLang === item.id
                        ? 'bg-[#8B1E24] text-white shadow-xs'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 max-w-3xl">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {copy.heroTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {copy.heroSubtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Authentic Pasapalli Woven Accent Strip */}
        <div
          aria-hidden="true"
          className="h-2 w-full bg-[repeating-linear-gradient(90deg,#8B1E24_0_14px,#0F172A_14px_24px,#FFFFFF_24px_28px,#D97706_28px_32px)]"
        />

        {/* Clean Unboxed Cultural Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-200 bg-slate-50/70">
          <div className="px-4 sm:px-5 py-3">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
              {uiLang === 'en' ? 'Cultural Calendar' : 'ତିହାର୍ କ୍ୟାଲେଣ୍ଡର୍'}
            </p>
            <p className="text-base sm:text-lg font-extrabold text-[#8B1E24] font-mono-tabular mt-0.5">
              {CULTURAL_FESTIVALS.length} {uiLang === 'en' ? 'Festivals' : 'ଗଣପର୍ବ'}
            </p>
          </div>
          <div className="px-4 sm:px-5 py-3">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
              {uiLang === 'en' ? 'Sambalpuri–Odia Lexicon' : 'ସମ୍ବଲପୁରୀ ଶବ୍ଦକୋଷ'}
            </p>
            <p className="text-base sm:text-lg font-extrabold text-slate-950 font-mono-tabular mt-0.5">
              {SAMBALPURI_DICTIONARY.length}+ {uiLang === 'en' ? 'Words & Proverbs' : 'ଶବ୍ଦ ଓ ଢଗ'}
            </p>
          </div>
          <div className="px-4 sm:px-5 py-3">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
              {uiLang === 'en' ? 'Voice Auto-Translate' : 'ଭଏସ୍ ଅଟୋ-ଅନୁବାଦ'}
            </p>
            <p className="text-base sm:text-lg font-extrabold text-[#075E54] mt-0.5 truncate">
              {uiLang === 'en' ? '5 Dialects & Langs' : '୫ ଭାଷା ଓ ଉପଭାଷା'}
            </p>
          </div>
        </div>
      </section>

      {/* TWO-PART PRIMARY WORKSPACE SWITCHER */}
      <div
        role="tablist"
        aria-label={copy.heroTitle}
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activePart === 'heritage'}
          onClick={() => setActivePart('heritage')}
          className={`text-left rounded-2xl border p-4 sm:p-5 transition cursor-pointer flex items-start gap-3.5 min-h-[76px] ${
            activePart === 'heritage'
              ? 'bg-[#8B1E24] text-white border-[#8B1E24] shadow-sm'
              : 'bg-white text-slate-900 border-slate-200 hover:border-[#8B1E24]/50 hover:bg-slate-50'
          }`}
        >
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              activePart === 'heritage'
                ? 'bg-white/15 text-amber-200'
                : 'bg-rose-50 text-[#8B1E24]'
            }`}
          >
            <CalendarDays className="w-6 h-6" />
          </span>
          <div className="min-w-0">
            <span className="block text-sm sm:text-base font-extrabold leading-snug">
              {copy.part1Tab}
            </span>
            <span
              className={`block text-xs mt-1 leading-snug ${
                activePart === 'heritage' ? 'text-rose-100' : 'text-slate-500'
              }`}
            >
              {copy.part1Sub}
            </span>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePart === 'chat'}
          onClick={() => setActivePart('chat')}
          className={`text-left rounded-2xl border p-4 sm:p-5 transition cursor-pointer flex items-start gap-3.5 min-h-[76px] ${
            activePart === 'chat'
              ? 'bg-[#075E54] text-white border-[#075E54] shadow-sm'
              : 'bg-white text-slate-900 border-slate-200 hover:border-[#075E54]/50 hover:bg-slate-50'
          }`}
        >
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              activePart === 'chat'
                ? 'bg-white/15 text-emerald-200'
                : 'bg-emerald-50 text-[#075E54]'
            }`}
          >
            <MessageCircle className="w-6 h-6" />
          </span>
          <div className="min-w-0">
            <span className="block text-sm sm:text-base font-extrabold leading-snug">
              {copy.part2Tab}
            </span>
            <span
              className={`block text-xs mt-1 leading-snug ${
                activePart === 'chat' ? 'text-emerald-100' : 'text-slate-500'
              }`}
            >
              {copy.part2Sub}
            </span>
          </div>
        </button>
      </div>

      {/* ACTIVE PART WORKSPACE */}
      {activePart === 'heritage' ? (
        <CulturalHeritageSection
          uiLang={uiLang}
          appLang={lang}
          onShareToChat={handleShareFromHeritage}
        />
      ) : (
        <RegionalWhatsAppChat
          uiLang={uiLang}
          initialDraftText={chatDraftFromHeritage}
          onDraftConsumed={() => setChatDraftFromHeritage(null)}
          onNavigateModule={onNavigateModule}
        />
      )}
    </div>
  );
}
