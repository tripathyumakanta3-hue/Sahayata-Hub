import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudRain,
  Droplets,
  FlaskConical,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ODISHA_WEATHER_PRESETS,
  computeOfflineDiseasePrediction,
  type DiseasePredictionResult,
} from '../../data/offlineAiDemoCache';
import { useOfflineDemoMode } from '../../utils/offlineDemoMode';
import { ReadAloudButton } from '../ReadAloudButton';
import { OfflineDemoModeBar } from '../OfflineDemoModeBar';

interface AiDiseasePredictorPanelProps {
  lang: Language;
  cropLabel: string;
  soil: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organicCarbon: number;
  };
  leafImage: string | null;
  onLoadDemoLeaf: () => void;
}

export function AiDiseasePredictorPanel({
  lang,
  cropLabel,
  soil,
  leafImage,
  onLoadDemoLeaf,
}: AiDiseasePredictorPanelProps) {
  const isOr = lang === 'or';
  const { isOfflineDemoActive } = useOfflineDemoMode();

  const [presetId, setPresetId] = useState<string>(ODISHA_WEATHER_PRESETS[0].id);
  const [district, setDistrict] = useState<string>(ODISHA_WEATHER_PRESETS[0].district);
  const [tempC, setTempC] = useState<number>(ODISHA_WEATHER_PRESETS[0].tempC);
  const [humidityPct, setHumidityPct] = useState<number>(ODISHA_WEATHER_PRESETS[0].humidityPct);
  const [rainfallMm, setRainfallMm] = useState<number>(ODISHA_WEATHER_PRESETS[0].rainfallMm);
  const [windKph, setWindKph] = useState<number>(ODISHA_WEATHER_PRESETS[0].windKph);
  const [leafWetnessHours, setLeafWetnessHours] = useState<number>(
    ODISHA_WEATHER_PRESETS[0].leafWetnessHours
  );

  const [liveForecast, setLiveForecast] = useState<DiseasePredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const applyPreset = (id: string) => {
    const found = ODISHA_WEATHER_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setDistrict(found.district);
    setTempC(found.tempC);
    setHumidityPct(found.humidityPct);
    setRainfallMm(found.rainfallMm);
    setWindKph(found.windKph);
    setLeafWetnessHours(found.leafWetnessHours);
  };

  // Continuous real-time multi-factor risk model (Weather + Soil + Image)
  const continuousResult = useMemo(
    () =>
      computeOfflineDiseasePrediction({
        crop: cropLabel,
        district,
        weather: {
          tempC,
          humidityPct,
          rainfallMm,
          windKph,
          leafWetnessHours,
        },
        soil,
        hasImage: Boolean(leafImage),
        lang,
      }),
    [
      cropLabel,
      district,
      tempC,
      humidityPct,
      rainfallMm,
      windKph,
      leafWetnessHours,
      soil,
      leafImage,
      lang,
    ]
  );

  // Reset live result whenever any sensor/soil/image signal updates so live forecast stays accurate
  useEffect(() => {
    setLiveForecast(null);
    setFallbackNotice(null);
  }, [
    cropLabel,
    district,
    tempC,
    humidityPct,
    rainfallMm,
    windKph,
    leafWetnessHours,
    soil.nitrogen,
    soil.phosphorus,
    soil.potassium,
    soil.ph,
    soil.organicCarbon,
    leafImage,
    lang,
  ]);

  const activeResult: DiseasePredictionResult =
    isOfflineDemoActive || !liveForecast ? continuousResult : liveForecast;

  const handleRunLiveForecast = async () => {
    setFallbackNotice(null);
    if (isOfflineDemoActive) {
      setLiveForecast(null);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai-modules/disease-predictor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop: cropLabel,
          district,
          weather: {
            tempC,
            humidityPct,
            rainfallMm,
            windKph,
            leafWetnessHours,
          },
          soil,
          imageDataUrl: leafImage && leafImage.startsWith('data:image/') ? leafImage : undefined,
          lang,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || 'Live disease prediction failed');
      }

      const data = (await response.json()) as DiseasePredictionResult;
      setLiveForecast({ ...data, source: 'live_ai' });
    } catch {
      setLiveForecast(null);
      setFallbackNotice(
        isOr
          ? 'ଲାଇଭ୍ AI ଯୋଗାଯୋଗ ବିଚ୍ଛିନ୍ନ — ଅଫଲାଇନ୍ ପାଣିପାଗ + ମାଟି ରୋଗ ପୂର୍ବାନୁମାନ କ୍ୟାସ୍ ଦେଖାଯାଉଛି।'
          : 'Live AI unavailable — displaying continuous Offline Demo epidemiological forecast.'
      );
    } finally {
      setLoading(false);
    }
  };

  const riskLevelNormalized = activeResult.overallRiskLevel.toLowerCase();
  const riskMeta = riskLevelNormalized.includes('critical')
    ? {
        icon: AlertOctagon,
        barColor: 'bg-red-700',
        textColor: 'text-red-900',
        boxClass: 'border-red-300 bg-red-50',
        label: isOr ? 'ଅତ୍ୟଧିକ ବିପଦ (Critical)' : 'Critical Outbreak Risk',
      }
    : riskLevelNormalized.includes('high')
      ? {
          icon: ShieldAlert,
          barColor: 'bg-amber-600',
          textColor: 'text-amber-950',
          boxClass: 'border-amber-300 bg-amber-50',
          label: isOr ? 'ଅଧିକ ବିପଦ (High)' : 'High Outbreak Risk',
        }
      : riskLevelNormalized.includes('moderate')
        ? {
            icon: AlertTriangle,
            barColor: 'bg-yellow-600',
            textColor: 'text-yellow-950',
            boxClass: 'border-yellow-300 bg-yellow-50/80',
            label: isOr ? 'ମଧ୍ୟମ ବିପଦ (Moderate)' : 'Moderate Risk',
          }
        : {
            icon: ShieldCheck,
            barColor: 'bg-emerald-700',
            textColor: 'text-emerald-950',
            boxClass: 'border-emerald-300 bg-emerald-50',
            label: isOr ? 'କମ୍ ବିପଦ (Low)' : 'Low Outbreak Risk',
          };

  const RiskIcon = riskMeta.icon;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <CloudRain className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ପାଣିପାଗ + ମାଟି ପରୀକ୍ଷା + ଫସଲ ଫଟୋ · ଆଗୁଆ ରୋଗ ପୂର୍ବାନୁମାନ ଇଞ୍ଜିନ୍'
                : 'Weather + Soil Parameters + Crop Image · Continuous Outbreak Predictor'}
            </span>
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
            {isOr ? 'AI ଫସଲ ରୋଗ ପୂର୍ବାନୁମାନ (Early Warning)' : 'AI Crop Disease Predictor'}
          </h2>
          <p className="text-sm text-slate-600">
            {isOr
              ? 'ତାପମାତ୍ରା, ଆର୍ଦ୍ରତା, ବର୍ଷା, ଆପଣଙ୍କ ମାଟି ରିପୋର୍ଟ ଓ ପତ୍ର ଫଟୋ ମିଶାଇ ଆଗାମୀ ରୋଗ ପ୍ରକୋପ ପୂର୍ବରୁ ସତର୍କ କରାଏ।'
              : 'Continuously fuses local weather data, your Soil Test NPK/pH values, and uploaded crop imagery to forecast outbreaks before lesions spread.'}
          </p>
        </div>

        <ReadAloudButton text={activeResult.spokenSummary} lang={lang} />
      </div>

      {/* Shared Offline Demo Mode Bar */}
      <OfflineDemoModeBar lang={lang} compact />

      {/* 3 Live Input Signals Strip: Weather Presets + Soil Sync + Image Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Signal 1: Weather Data Controls */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Thermometer className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                {isOr ? '୧. ପାଣିପାଗ ତଥ୍ୟ (ଓଡ଼ିଶା ପ୍ରିସେଟ୍)' : '1. Weather Telemetry (Odisha Presets)'}
              </span>
            </h3>
            <span className="text-xs font-semibold text-slate-500">{district}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ODISHA_WEATHER_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`text-left rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer min-h-[42px] ${
                    active
                      ? 'border-emerald-800 bg-emerald-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400'
                  }`}
                >
                  {isOr ? preset.labelOr : preset.labelEn}
                </button>
              );
            })}
          </div>

          {/* Continuous Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-rose-700" />
                  {isOr ? 'ତାପମାତ୍ରା' : 'Temperature'}
                </span>
                <span className="font-mono-tabular font-bold text-slate-950">{tempC}°C</span>
              </div>
              <input
                type="range"
                min={16}
                max={42}
                value={tempC}
                onChange={(e) => setTempC(Number(e.target.value))}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-700" />
                  {isOr ? 'ଆର୍ଦ୍ରତା (Humidity)' : 'Relative Humidity'}
                </span>
                <span className="font-mono-tabular font-bold text-slate-950">{humidityPct}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={98}
                value={humidityPct}
                onChange={(e) => setHumidityPct(Number(e.target.value))}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <CloudRain className="w-3.5 h-3.5 text-indigo-700" />
                  {isOr ? '୭୨ ଘଣ୍ଟା ବର୍ଷା' : '72h Rainfall'}
                </span>
                <span className="font-mono-tabular font-bold text-slate-950">{rainfallMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                value={rainfallMm}
                onChange={(e) => setRainfallMm(Number(e.target.value))}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-teal-700" />
                  {isOr ? 'ପତ୍ର ଓଦା ସମୟ' : 'Leaf Wetness / Day'}
                </span>
                <span className="font-mono-tabular font-bold text-slate-950">
                  {leafWetnessHours} hrs
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={leafWetnessHours}
                onChange={(e) => setLeafWetnessHours(Number(e.target.value))}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Signal 2 & 3: Synced Soil Parameters + Crop Image Status */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {isOr ? '୨. ସିଙ୍କ୍ ହୋଇଥିବା ମାଟି ତଥ୍ୟ' : '2. Synced Soil Test Parameters'}
              </span>
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <p className="font-sans text-[11px] text-slate-500">N (kg/ha)</p>
                <p className="font-bold text-slate-950">{soil.nitrogen}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <p className="font-sans text-[11px] text-slate-500">P (kg/ha)</p>
                <p className="font-bold text-slate-950">{soil.phosphorus}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <p className="font-sans text-[11px] text-slate-500">K (kg/ha)</p>
                <p className="font-bold text-slate-950">{soil.potassium}</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular">
              pH: {soil.ph} · OC: {soil.organicCarbon}% ·{' '}
              <span className="font-sans">
                {isOr ? 'ମାଟି ପରୀକ୍ଷା ଟ୍ୟାବ୍ ରୁ ସ୍ୱୟଂ ସିଙ୍କ୍' : 'Auto-synced from Soil Health tab'}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                {isOr ? '୩. ଫସଲ ପତ୍ର ଫଟୋ ସିଗ୍ନାଲ୍' : '3. Uploaded Crop Image Signal'}
              </span>
            </h3>

            {leafImage ? (
              <div className="flex items-center gap-3">
                <img
                  src={leafImage}
                  alt="Synced crop leaf preview"
                  className="w-16 h-16 rounded-lg object-cover border border-emerald-300 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-900">
                    {isOr ? 'ଫଟୋ ସଂଯୁକ୍ତ ହୋଇଛି (Visual Fusion ON)' : 'Crop Photo Linked (Visual Fusion ON)'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {isOr
                      ? 'ପାଣିପାଗ ଓ ମାଟି ସହ ପତ୍ର ଫଟୋ ମିଶି ରୋଗ ପୂର୍ବାନୁମାନ ଗଣନା ହେଉଛି।'
                      : 'Fusing visual leaf cues with weather & soil parameters.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ଉପରେ ପତ୍ର ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ନମୁନା ଫଟୋ ବ୍ୟବହାର କରନ୍ତୁ।'
                    : 'Upload a crop leaf photo above or attach the sample Rice Blast leaf.'}
                </p>
                <button
                  type="button"
                  onClick={onLoadDemoLeaf}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer shrink-0 min-h-[40px]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ନମୁନା ଫଟୋ ଯୋଡ଼ନ୍ତୁ' : 'Attach Demo Leaf'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Trigger Live Deep AI Forecast */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleRunLiveForecast}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[46px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isOr ? 'AI ରୋଗ ପୂର୍ବାନୁମାନ ଚାଲିଛି...' : 'Running Multimodal Outbreak Forecast...'}</span>
            </>
          ) : isOfflineDemoActive ? (
            <>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {isOr
                  ? 'ଅଫଲାଇନ୍ ନିରନ୍ତର ପୂର୍ବାନୁମାନ ସକ୍ରିୟ'
                  : 'Continuous Offline Forecast Active'}
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>
                {isOr
                  ? 'ଲାଇଭ୍ Gemini AI ଗଭୀର ପୂର୍ବାନୁମାନ ଚଲାନ୍ତୁ'
                  : 'Run Live Gemini Deep Forecast'}
              </span>
            </>
          )}
        </button>

        <p className="text-xs font-semibold text-slate-500">
          {activeResult.source === 'live_ai'
            ? isOr
              ? 'ଉତ୍ସ: ଲାଇଭ୍ Gemini AI ମଲ୍ଟିମୋଡାଲ୍ ପୂର୍ବାନୁମାନ'
              : 'Source: Live Gemini Multimodal Forecast'
            : isOr
              ? 'ଉତ୍ସ: ଅଫଲାଇନ୍ ପାଣିପାଗ + ମାଟି ପୂର୍ବାନୁମାନ କ୍ୟାସ୍'
              : 'Source: Pre-Loaded Offline Outbreak Model'}
        </p>
      </div>

      {fallbackNotice && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm text-amber-950 font-medium">
          {fallbackNotice}
        </p>
      )}

      {/* Primary Risk Assessment Banner */}
      <div className={`rounded-xl border p-5 space-y-3 ${riskMeta.boxClass}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <RiskIcon className={`w-6 h-6 shrink-0 mt-0.5 ${riskMeta.textColor}`} />
            <div>
              <p className={`text-xs font-bold uppercase tracking-wide ${riskMeta.textColor}`}>
                {riskMeta.label} · {activeResult.outbreakWindowDays}
              </p>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 mt-0.5">
                {activeResult.primaryThreat}
              </h3>
              <p className="text-xs italic text-slate-600">{activeResult.scientificName}</p>
            </div>
          </div>

          <div className="sm:text-right font-mono-tabular shrink-0">
            <p className="text-xs font-sans font-semibold text-slate-600">
              {isOr ? 'ପ୍ରକୋପ ସମ୍ଭାବନା' : 'Outbreak Risk Score'}
            </p>
            <p className={`text-3xl font-extrabold ${riskMeta.textColor}`}>
              {activeResult.riskScorePercent}%
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-white/80 overflow-hidden border border-black/10">
          <div
            className={`h-full rounded-full transition-all duration-300 ${riskMeta.barColor}`}
            style={{ width: `${Math.min(100, Math.max(6, activeResult.riskScorePercent))}%` }}
          />
        </div>
      </div>

      {/* 3-Factor Fusion Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
          <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-sky-700" />
            {isOr ? 'ପାଣିପାଗ ପ୍ରଭାବ' : 'Weather Driver'}
          </p>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {activeResult.weatherFactorAnalysis}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
          <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 text-amber-700" />
            {isOr ? 'ମାଟି ପ୍ରଭାବ' : 'Soil Predisposition'}
          </p>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {activeResult.soilFactorAnalysis}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
          <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-emerald-700" />
            {isOr ? 'ଫସଲ ଫଟୋ ସୂଚନା' : 'Crop Image Findings'}
          </p>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {activeResult.imageFindings}
          </p>
        </div>
      </div>

      {/* Ranked Early-Warning Disease Forecasts */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold text-slate-900">
          {isOr ? 'ଆଗାମୀ ରୋଗ ପୂର୍ବାନୁମାନ ତାଲିକା' : 'Ranked Early-Warning Disease Forecasts'}
        </h3>
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
          {activeResult.earlyWarningForecasts.map((item, idx) => (
            <div
              key={`${item.diseaseName}-${idx}`}
              className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-slate-950">{item.diseaseName}</p>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {isOr ? 'କାରଣ: ' : 'Trigger: '}
                  </span>
                  {item.triggerCondition}
                </p>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {isOr ? 'ପ୍ରଥମ ଲକ୍ଷଣ: ' : 'Watch for: '}
                  </span>
                  {item.earlySymptomToWatch}
                </p>
              </div>
              <div className="sm:text-right shrink-0 font-mono-tabular">
                <p className="text-lg font-extrabold text-slate-950">{item.probabilityPercent}%</p>
                <p className="text-[11px] font-sans text-slate-500">
                  {isOr ? 'ସମ୍ଭାବନା' : 'Probability'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preventive Actions + Organic/Chemical Shield */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-emerald-950">
            {isOr ? 'ତୁରନ୍ତ ପ୍ରତିରୋଧକ ପଦକ୍ଷେପ' : 'Immediate Preventive Actions'}
          </h4>
          <ul className="space-y-2">
            {activeResult.immediatePreventiveActions.map((step, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ଜୈବିକ ଓ ରାସାୟନିକ ସୁରକ୍ଷା' : 'Organic & Targeted Chemical Shield'}
          </h4>
          <ul className="space-y-2">
            {activeResult.organicAndChemicalShield.map((shield, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <span>{shield}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
