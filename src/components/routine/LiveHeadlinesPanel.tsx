import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Newspaper,
  RefreshCw,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import type { Language } from '../../types';
import { speakText, stopSpeaking } from '../../utils/speech';
import {
  formatRelativeNewsTime,
  type LiveHeadlineItem,
  type LiveHeadlinesPayload,
  type NewsSourceFilter,
} from '../../utils/routineEngine';

interface LiveHeadlinesPanelProps {
  lang: Language;
  payload: LiveHeadlinesPayload | null;
  loading: boolean;
  isOfflineCache: boolean;
  error: string | null;
  onRefresh: () => void;
}

const SOURCE_FILTERS: Array<{
  id: NewsSourceFilter;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'all', labelEn: 'All', labelOr: 'ସମସ୍ତ' },
  { id: 'odisha', labelEn: 'OTV / Sambad', labelOr: 'OTV / ସମ୍ବାଦ' },
  { id: 'aajtak', labelEn: 'Aaj Tak', labelOr: 'ଆଜ୍ ତକ୍' },
  { id: 'indianexpress', labelEn: 'Indian Express', labelOr: 'ଇଣ୍ଡିଆନ୍ ଏକ୍ସପ୍ରେସ୍' },
];

function safeExternalHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function LiveHeadlinesPanel({
  lang,
  payload,
  loading,
  isOfflineCache,
  error,
  onRefresh,
}: LiveHeadlinesPanelProps) {
  const isOr = lang === 'or';
  const [sourceFilter, setSourceFilter] = useState<NewsSourceFilter>('all');
  const [speakingBulletin, setSpeakingBulletin] = useState(false);
  const [speakingHeadlineId, setSpeakingHeadlineId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const visibleHeadlines = useMemo<LiveHeadlineItem[]>(() => {
    const all = payload?.headlines ?? [];
    if (all.length === 0) return [];

    if (sourceFilter === 'odisha') {
      const odishaItems = all.filter((h) => h.sourceGroup === 'odisha');
      // Prioritize user's UI language first while showing both OTV and Sambad (max 6)
      const preferred = odishaItems.filter((h) => (isOr ? h.lang === 'or' : h.lang === 'en'));
      const secondary = odishaItems.filter((h) => (isOr ? h.lang !== 'or' : h.lang !== 'en'));
      return [...preferred.slice(0, 4), ...secondary].slice(0, 6);
    }

    if (sourceFilter === 'aajtak') {
      return all.filter((h) => h.sourceGroup === 'aajtak').slice(0, 6);
    }

    if (sourceFilter === 'indianexpress') {
      return all.filter((h) => h.sourceGroup === 'indianexpress').slice(0, 6);
    }

    // "All": curated balanced top mix — max 4 Odisha (OTV + Sambad), 3 Aaj Tak, 3 Indian Express
    const odisha = all.filter((h) => h.sourceGroup === 'odisha');
    const odishaSorted = [
      ...odisha.filter((h) => (isOr ? h.lang === 'or' : h.lang === 'en')),
      ...odisha.filter((h) => (isOr ? h.lang !== 'or' : h.lang !== 'en')),
    ].slice(0, 4);
    const aajtak = all.filter((h) => h.sourceGroup === 'aajtak').slice(0, 3);
    const ie = all.filter((h) => h.sourceGroup === 'indianexpress').slice(0, 3);

    // Interleave cleanly so all 3 groups appear above the fold
    const mixed: LiveHeadlineItem[] = [];
    const maxLen = Math.max(odishaSorted.length, aajtak.length, ie.length);
    for (let i = 0; i < maxLen; i++) {
      if (odishaSorted[i]) mixed.push(odishaSorted[i]);
      if (ie[i]) mixed.push(ie[i]);
      if (aajtak[i]) mixed.push(aajtak[i]);
    }
    return mixed.slice(0, 10);
  }, [payload, sourceFilter, isOr]);

  const handleToggleBulletin = () => {
    if (speakingBulletin) {
      stopSpeaking();
      setSpeakingBulletin(false);
      setSpeakingHeadlineId(null);
      return;
    }

    if (visibleHeadlines.length === 0) return;

    const intro = isOr
      ? 'ଆଜିର ମୁଖ୍ୟ ସମ୍ବାଦ ବୁଲେଟିନ୍।'
      : 'Top news headlines bulletin.';

    const lines = visibleHeadlines.slice(0, 6).map((item, idx) => {
      if (item.lang === 'or') {
        return `${item.sourceName}: ${item.title}।`;
      }
      if (item.lang === 'hi') {
        return `${item.sourceName} समाचार: ${item.title}।`;
      }
      return `Headline ${idx + 1} from ${item.sourceName}. ${item.title}.`;
    });

    const script = `${intro} ${lines.join(' ')}`;
    setSpeakingHeadlineId(null);
    setSpeakingBulletin(true);

    speakText(script, lang, {
      onEnd: () => setSpeakingBulletin(false),
      onError: () => setSpeakingBulletin(false),
    });
  };

  const handleSpeakSingle = (item: LiveHeadlineItem) => {
    if (speakingHeadlineId === item.id) {
      stopSpeaking();
      setSpeakingHeadlineId(null);
      return;
    }
    setSpeakingBulletin(false);
    setSpeakingHeadlineId(item.id);
    speakText(item.title, item.lang === 'or' ? 'or' : lang, {
      onEnd: () => setSpeakingHeadlineId(null),
      onError: () => setSpeakingHeadlineId(null),
    });
  };

  const lastSyncedLabel = useMemo(() => {
    if (!payload?.fetchedAt) return null;
    const d = new Date(payload.fetchedAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [payload?.fetchedAt]);

  const langTagLabel = (code: LiveHeadlineItem['lang']) => {
    if (code === 'or') return isOr ? 'ଓଡ଼ିଆ' : 'Odia';
    if (code === 'hi') return isOr ? 'ହିନ୍ଦୀ' : 'Hindi';
    return isOr ? 'ଇଂରାଜୀ' : 'English';
  };

  const sourceAccentClass = (group: LiveHeadlineItem['sourceGroup']) => {
    if (group === 'odisha') return 'text-emerald-800';
    if (group === 'aajtak') return 'text-red-700';
    return 'text-slate-900';
  };

  return (
    <section
      aria-label={isOr ? 'ଆଜିର ମୁଖ୍ୟ ସମ୍ବାଦ' : 'Live Top Headlines'}
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-emerald-800 shrink-0" />
              <h2 className="text-lg font-bold tracking-tight text-slate-950">
                {isOr ? 'ଆଜିର ମୁଖ୍ୟ ସମ୍ବାଦ' : 'Top Headlines'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 font-mono-tabular">
              <span>OTV · Sambad · Aaj Tak · Indian Express</span>
              {lastSyncedLabel && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {isOr ? `ଅପଡେଟ୍ ${lastSyncedLabel}` : `Synced ${lastSyncedLabel}`}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleBulletin}
              disabled={visibleHeadlines.length === 0}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] disabled:opacity-50 ${
                speakingBulletin
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-emerald-800 text-white hover:bg-emerald-900'
              }`}
            >
              {speakingBulletin ? (
                <>
                  <Square className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ବୁଲେଟିନ୍ ବନ୍ଦ' : 'Stop Bulletin'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ଖବର ଶୁଣନ୍ତୁ' : 'Listen to Headlines'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label={isOr ? 'ଖବର ଡାଟା ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sync headlines data'}
              className="inline-flex items-center justify-center gap-1.5 px-3 h-10 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-800' : ''}`} />
              <span>{isOr ? 'ଡାଟା ସିଙ୍କ୍' : 'Sync Data'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Source Filter Segmented Bar */}
        <div
          role="tablist"
          aria-label={isOr ? 'ଖବର ଉତ୍ସ ଫିଲ୍ଟର୍' : 'Headline news sources'}
          className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 overflow-x-auto no-scrollbar"
        >
          {SOURCE_FILTERS.map((f) => {
            const active = sourceFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSourceFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                  active
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? f.labelOr : f.labelEn}
              </button>
            );
          })}
        </div>

        {/* Offline / Fallback Notice */}
        {(isOfflineCache || error) && (
          <div className="flex items-center justify-between gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOfflineCache
                  ? isOr
                    ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍: ଶେଷ ସଞ୍ଚିତ ଖବର ଦେଖାଯାଉଛି।'
                    : 'Offline cache: showing last synced headlines.'
                  : error}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Headline List */}
      <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
        {loading && visibleHeadlines.length === 0 ? (
          <div className="p-5 space-y-4 animate-pulse" aria-label="Loading headlines">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2 pb-4 border-b border-slate-100 last:border-b-0">
                <div className="h-3 w-40 rounded bg-slate-200" />
                <div className="h-4 w-full rounded bg-slate-200" />
                <div className="h-4 w-4/5 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visibleHeadlines.length > 0 ? (
          visibleHeadlines.map((item) => {
            const safeHref = safeExternalHref(item.link);
            const isSpeakingThis = speakingHeadlineId === item.id;
            return (
              <article
                key={item.id}
                className="px-5 py-4 hover:bg-slate-50/70 transition-colors space-y-2"
              >
                {/* Unboxed Metadata Line */}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className={`font-bold ${sourceAccentClass(item.sourceGroup)}`}>
                      {item.sourceName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {formatRelativeNewsTime(item.publishedAt, isOr)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{langTagLabel(item.lang)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSpeakSingle(item)}
                    aria-label={
                      isSpeakingThis
                        ? isOr
                          ? 'ପଠନ ବନ୍ଦ କରନ୍ତୁ'
                          : 'Stop reading headline'
                        : isOr
                        ? 'ଏହି ଖବର ଶୁଣନ୍ତୁ'
                        : 'Listen to this headline'
                    }
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors shrink-0 cursor-pointer ${
                      isSpeakingThis
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-500 hover:text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    {isSpeakingThis ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Crisp Scannable Headline */}
                <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                  {item.title}
                </h3>

                {/* Read Full Story Link */}
                {safeHref && (
                  <div className="pt-0.5">
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 hover:underline"
                    >
                      <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ଖବର ପଢ଼ନ୍ତୁ' : 'Read Full Story'}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <div className="p-8 text-center space-y-3">
            <Newspaper className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">
              {isOr
                ? 'ସଦ୍ୟତମ ଖବର ଆଣିବା ପାଇଁ ତଳେ "Sync Data" ବଟନ୍ କ୍ଲିକ୍ କରନ୍ତୁ।'
                : 'Click "Sync Data" below to fetch the latest headlines on demand.'}
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଡାଟା ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sync Data'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
