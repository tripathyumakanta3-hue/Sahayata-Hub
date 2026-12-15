import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Droplets,
  Loader2,
  MapPin,
  Sparkles,
  Sprout,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  computeOfflineCropRecommendation,
  type CropRecommendationResult,
} from '../../data/offlineAiDemoCache';
import { useOfflineDemoMode } from '../../utils/offlineDemoMode';
import { ReadAloudButton } from '../ReadAloudButton';
import { OfflineDemoModeBar } from '../OfflineDemoModeBar';

interface AiCropRecommendationPanelProps {
  lang: Language;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organicCarbon: number;
  landArea: number;
  areaUnit: string;
}

const SEASON_OPTIONS = [
  { id: 'Kharif (Monsoon)', labelEn: 'Kharif (Monsoon)', labelOr: 'ଖରିଫ୍ (ବର୍ଷା)' },
  { id: 'Rabi (Winter)', labelEn: 'Rabi (Winter)', labelOr: 'ରବି (ଶୀତ)' },
  { id: 'Summer / Zaid', labelEn: 'Summer / Zaid', labelOr: 'ଗ୍ରୀଷ୍ମ / ଜାୟଦ୍' },
];

const IRRIGATION_OPTIONS = [
  { id: 'Canal / Borewell', labelEn: 'Canal / Borewell', labelOr: 'କେନାଲ୍ / ବୋରୱେଲ୍' },
  { id: 'Rainfed / Upland', labelEn: 'Rainfed / Upland', labelOr: 'ବର୍ଷା ନିର୍ଭର / ଢିପ' },
  { id: 'Drip / Sprinkler', labelEn: 'Drip / Sprinkler', labelOr: 'ଡ୍ରିପ୍ / ସ୍ପ୍ରିଙ୍କଲର୍' },
];

const ODISHA_DISTRICTS = [
  'Subarnapur, Odisha',
  'Sambalpur, Odisha',
  'Bargarh, Odisha',
  'Cuttack, Odisha',
  'Balangir, Odisha',
  'Koraput, Odisha',
  'Puri, Odisha',
  'Ganjam, Odisha',
];

export function AiCropRecommendationPanel({
  lang,
  nitrogen,
  phosphorus,
  potassium,
  ph,
  organicCarbon,
  landArea,
  areaUnit,
}: AiCropRecommendationPanelProps) {
  const isOr = lang === 'or';
  const { isOfflineDemoActive } = useOfflineDemoMode();

  const [season, setSeason] = useState<string>('Kharif (Monsoon)');
  const [irrigationType, setIrrigationType] = useState<string>('Canal / Borewell');
  const [district, setDistrict] = useState<string>('Subarnapur, Odisha');

  const [liveResult, setLiveResult] = useState<CropRecommendationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const safeN = Number.isFinite(nitrogen) ? nitrogen : 210;
  const safeP = Number.isFinite(phosphorus) ? phosphorus : 16;
  const safeK = Number.isFinite(potassium) ? potassium : 145;
  const safePh = Number.isFinite(ph) ? ph : 5.8;
  const safeOc = Number.isFinite(organicCarbon) ? organicCarbon : 0.42;
  const safeArea = Number.isFinite(landArea) && landArea > 0 ? landArea : 2;

  const cachedResult = useMemo(
    () =>
      computeOfflineCropRecommendation({
        nitrogen: safeN,
        phosphorus: safeP,
        potassium: safeK,
        ph: safePh,
        organicCarbon: safeOc,
        landArea: safeArea,
        areaUnit,
        season,
        irrigationType,
        district,
        lang,
      }),
    [safeN, safeP, safeK, safePh, safeOc, safeArea, areaUnit, season, irrigationType, district, lang]
  );

  // Clear stale live result when inputs or language change so the displayed plan always matches live soil report
  useEffect(() => {
    setLiveResult(null);
    setFallbackNotice(null);
  }, [safeN, safeP, safeK, safePh, safeOc, safeArea, areaUnit, season, irrigationType, district, lang]);

  const activeResult: CropRecommendationResult =
    isOfflineDemoActive || !liveResult ? cachedResult : liveResult;

  const handleGenerateLive = async () => {
    setFallbackNotice(null);
    if (isOfflineDemoActive) {
      setLiveResult(null);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai-modules/crop-recommendation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nitrogen: safeN,
          phosphorus: safeP,
          potassium: safeK,
          ph: safePh,
          organicCarbon: safeOc,
          landArea: safeArea,
          areaUnit,
          season,
          irrigationType,
          district,
          lang,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || 'Live crop recommendation request failed');
      }

      const data = (await response.json()) as CropRecommendationResult;
      setLiveResult({ ...data, source: 'live_ai' });
    } catch {
      setLiveResult(null);
      setFallbackNotice(
        isOr
          ? 'ଲାଇଭ୍ ସର୍ଭର୍ ସହ ଯୋଗାଯୋଗ ହୋଇପାରିଲା ନାହିଁ — ପୂର୍ବ-ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ AI ଫସଲ ପରାମର୍ଶ ଦେଖାଯାଉଛି।'
          : 'Live AI connection unavailable — displaying pre-loaded Offline Demo crop recommendation.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <article className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 space-y-6">
      {/* Header synced directly to the Soil Test Report above */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
            <Sprout className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ମାଟି ପରୀକ୍ଷା ରିପୋର୍ଟ ସହ ସଂଯୁକ୍ତ · AI ଫସଲ ପରାମର୍ଶ ଇଞ୍ଜିନ୍'
                : 'Synced with Soil Test Report · AI Crop Recommendation Engine'}
            </span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-950">
            {isOr ? 'ଆପଣଙ୍କ ମାଟି ପାଇଁ ସର୍ବୋତ୍ତମ ଫସଲ ଯୋଜନା' : 'AI Best-Fit Crop Plan for This Soil'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
            N: {safeN} · P: {safeP} · K: {safeK} kg/ha · pH: {safePh} · OC: {safeOc}% · {safeArea}{' '}
            {areaUnit}
          </p>
        </div>

        <ReadAloudButton text={activeResult.spokenSummary} lang={lang} />
      </div>

      {/* Offline Demo Mode Control */}
      <OfflineDemoModeBar lang={lang} compact />

      {/* Quick Season / Irrigation / District Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label
            htmlFor="crop-rec-season"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            {isOr ? 'ଋତୁ (Season)' : 'Cropping Season'}
          </label>
          <select
            id="crop-rec-season"
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
          >
            {SEASON_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isOr ? opt.labelOr : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="crop-rec-irrigation"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            {isOr ? 'ଜଳସେଚନ ବ୍ୟବସ୍ଥା' : 'Irrigation Source'}
          </label>
          <select
            id="crop-rec-irrigation"
            value={irrigationType}
            onChange={(e) => setIrrigationType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
          >
            {IRRIGATION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isOr ? opt.labelOr : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="crop-rec-district"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            {isOr ? 'ଜିଲ୍ଲା (ଓଡ଼ିଶା)' : 'District (Odisha)'}
          </label>
          <select
            id="crop-rec-district"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
          >
            {ODISHA_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Generate / Refresh Live AI Button + Mode Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGenerateLive}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-bold hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer min-h-[46px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isOr ? 'AI ଫସଲ ବିଶ୍ଳେଷଣ ଚାଲିଛି...' : 'Generating Live AI Plan...'}</span>
            </>
          ) : isOfflineDemoActive ? (
            <>
              <CloudOff className="w-4 h-4" />
              <span>
                {isOr ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍ ତତ୍‌କ୍ଷଣାତ୍ ସକ୍ରିୟ' : 'Instant Offline Cache Active'}
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>
                {isOr
                  ? 'ଲାଇଭ୍ AI ଫସଲ ପରାମର୍ଶ ଅପଡେଟ୍ କରନ୍ତୁ'
                  : 'Refresh with Live Gemini AI'}
              </span>
            </>
          )}
        </button>

        <p className="text-xs font-semibold text-slate-500">
          {activeResult.source === 'live_ai'
            ? isOr
              ? 'ଉତ୍ସ: ଲାଇଭ୍ AI ବିଶ୍ଳେଷଣ'
              : 'Source: Live Gemini AI Analysis'
            : isOr
              ? 'ଉତ୍ସ: ପୂର୍ବ-ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ ଡେମୋ ଡାଟା'
              : 'Source: Pre-Loaded Offline Demo Cache'}
        </p>
      </div>

      {fallbackNotice && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm text-amber-950 font-medium">
          {fallbackNotice}
        </p>
      )}

      {/* Soil Profile Summary & Correction Tip */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
        <p className="text-sm text-slate-800 leading-relaxed font-medium">
          {activeResult.soilProfileSummary}
        </p>
        <p className="text-xs sm:text-sm text-emerald-900 font-semibold">
          {activeResult.soilCorrectionTip}
        </p>
      </div>

      {/* Top 3 Recommended Crops */}
      <div className="space-y-4">
        {activeResult.recommendedCrops.map((crop, idx) => (
          <div
            key={`${crop.cropName}-${idx}`}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5 hover:border-emerald-300 transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <span className="font-mono-tabular">#{idx + 1}</span>
                  <span>·</span>
                  <span>{crop.localVariety}</span>
                </div>
                <h4 className="text-lg font-bold text-slate-950">{crop.cropName}</h4>
              </div>

              <div className="flex items-baseline gap-4 shrink-0 font-mono-tabular">
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-sans font-semibold text-slate-500">
                    {isOr ? 'ଉପଯୁକ୍ତତା' : 'Suitability'}
                  </p>
                  <p className="text-lg font-extrabold text-emerald-800">
                    {crop.suitabilityPercent}%
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-sans font-semibold text-slate-500">
                    {isOr ? 'ଆନୁମାନିକ ନିଟ୍ ଲାଭ' : 'Est. Net Profit'}
                  </p>
                  <p className="text-lg font-extrabold text-slate-950">
                    ₹{Math.round(crop.estimatedNetProfitInr).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Clean inline metadata row (no static pill clutter) */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1 border-t border-slate-100">
              <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                {crop.expectedYieldPerAcre}
              </span>
              <span className="inline-flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                {crop.waterRequirement}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                {crop.durationDays}
              </span>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{crop.soilMatchReason}</p>

            {crop.cultivationTips.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {crop.cultivationTips.map((tip, tIdx) => (
                  <li
                    key={tIdx}
                    className="flex items-start gap-2 text-xs sm:text-sm text-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {/* Bund Intercrop Bonus */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-2.5">
        <MapPin className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
        <p className="text-sm font-semibold text-emerald-950 leading-relaxed">
          {activeResult.intercropSuggestion}
        </p>
      </div>
    </article>
  );
}
