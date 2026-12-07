import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  MapPin,
  Search,
  Thermometer,
  Droplets,
  Wind,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  Sprout,
  Shield,
} from 'lucide-react';
import type { Language, WeatherResponse } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { ReadAloudButton } from '../components/ReadAloudButton';

interface WeatherAlertProps {
  lang: Language;
}

const ODISHA_DISTRICTS = [
  { query: 'Sambalpur', en: 'Sambalpur', or: 'ସମ୍ବଲପୁର' },
  { query: 'Subarnapur', en: 'Subarnapur', or: 'ସୁବର୍ଣ୍ଣପୁର' },
  { query: 'Bhubaneswar', en: 'Bhubaneswar', or: 'ଭୁବନେଶ୍ୱର' },
  { query: 'Cuttack', en: 'Cuttack', or: 'କଟକ' },
  { query: 'Puri', en: 'Puri', or: 'ପୁରୀ' },
  { query: 'Balasore', en: 'Balasore', or: 'ବାଲେଶ୍ୱର' },
  { query: 'Bargarh', en: 'Bargarh', or: 'ବରଗଡ଼' },
  { query: 'Koraput', en: 'Koraput', or: 'କୋରାପୁଟ' },
];

const WEATHER_CACHE_KEY = 'sahayata_hub_last_weather_v1';

interface CachedWeather {
  data: WeatherResponse;
  savedAt: string;
}

function readCachedWeather(): CachedWeather | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedWeather;
  } catch {
    return null;
  }
}

function writeCachedWeather(data: WeatherResponse) {
  try {
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({ data, savedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function WeatherAlert({ lang }: WeatherAlertProps) {
  const t = TRANSLATIONS[lang];
  const [query, setQuery] = useState('Sambalpur');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(
    () => readCachedWeather()?.data ?? null
  );
  const [showingOfflineCache, setShowingOfflineCache] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<{ query?: string; lat?: number; lon?: number }>({
    query: 'Sambalpur',
  });

  const fetchWeather = useCallback(
    async (params: { query?: string; lat?: number; lon?: number }, targetLang: Language) => {
      setLoading(true);
      setError(null);
      lastQueryRef.current = params;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cached = readCachedWeather();
        if (cached) {
          setWeather(cached.data);
          setShowingOfflineCache(true);
          setLoading(false);
          return;
        }
      }

      try {
        const resp = await fetch('/api/weather', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, lang: targetLang }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Unable to fetch weather');
        const nextWeather = data as WeatherResponse;
        setWeather(nextWeather);
        setShowingOfflineCache(false);
        writeCachedWeather(nextWeather);
      } catch (err) {
        const cached = readCachedWeather();
        if (cached) {
          setWeather(cached.data);
          setShowingOfflineCache(true);
        } else {
          setError(err instanceof Error ? err.message : 'Weather fetch failed.');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Hydrate previously cached weather locally without auto-fetching on mount;
  // live weather is fetched strictly when the user clicks Search, selects a district, or taps GPS.
  useEffect(() => {
    const cached = readCachedWeather();
    if (cached) {
      setWeather(cached.data);
      setShowingOfflineCache(true);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setCoords(null);
    fetchWeather({ query: query.trim() }, lang);
  };

  const handleQuickSelect = (district: string) => {
    setQuery(district);
    setCoords(null);
    fetchWeather({ query: district }, lang);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError(
        lang === 'or'
          ? 'ଏହି ବ୍ରାଉଜରରେ GPS ଉପଲବ୍ଧ ନାହିଁ।'
          : 'Geolocation is not supported by your browser.'
      );
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const nextCoords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(nextCoords);
        fetchWeather(nextCoords, lang);
      },
      () => {
        setLocating(false);
        setError(
          lang === 'or'
            ? 'ସ୍ଥାନ ଅନୁମତି ମିଳିଲା ନାହିଁ। ଦୟାକରି ଜିଲ୍ଲାର ନାମ ଲେଖନ୍ତୁ।'
            : 'Location access denied. Please enter your District or Block name manually.'
        );
      },
      { timeout: 10000 }
    );
  };

  const alertStyles = (level: WeatherResponse['advisory']['alertLevel']) => {
    switch (level) {
      case 'SEVERE':
        return {
          box: 'bg-red-700 text-white border-red-900',
          label: t.weather.alertSevere,
          icon: ShieldAlert,
        };
      case 'WARNING':
        return {
          box: 'bg-amber-50 text-amber-950 border-amber-500',
          label: t.weather.alertWarning,
          icon: AlertTriangle,
        };
      case 'ADVISORY':
        return {
          box: 'bg-sky-50 text-sky-950 border-sky-400',
          label: t.weather.alertAdvisory,
          icon: CloudRain,
        };
      default:
        return {
          box: 'bg-emerald-50 text-emerald-950 border-emerald-400',
          label: t.weather.alertNormal,
          icon: CheckCircle2,
        };
    }
  };

  const sprayBadge = (status: WeatherResponse['advisory']['pesticideSprayStatus']) => {
    if (status === 'AVOID') {
      return {
        box: 'border-red-300 bg-red-50 text-red-950',
        title: t.weather.sprayAvoid,
        icon: ShieldAlert,
        iconColor: 'text-red-700',
      };
    }
    if (status === 'CAUTION') {
      return {
        box: 'border-amber-300 bg-amber-50 text-amber-950',
        title: t.weather.sprayCaution,
        icon: AlertTriangle,
        iconColor: 'text-amber-700',
      };
    }
    return {
      box: 'border-emerald-300 bg-emerald-50 text-emerald-950',
      title: t.weather.spraySafe,
      icon: CheckCircle2,
      iconColor: 'text-emerald-700',
    };
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-slate-200 pb-6 space-y-1.5">
        <p className="text-sm font-semibold text-emerald-800">{t.modules.weather.subtitle}</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          {t.modules.weather.title}
        </h1>
        <p className="text-base text-slate-600 max-w-3xl">{t.modules.weather.desc}</p>
      </div>

      {/* Search + Quick Odisha Districts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="weather-district-input" className="sr-only">
              {t.weather.searchLabel}
            </label>
            <input
              id="weather-district-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.weather.searchPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-base text-slate-900 min-h-[50px]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap cursor-pointer min-h-[50px]"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            <span>{t.weather.checkWeatherBtn}</span>
          </button>

          <button
            type="button"
            disabled={locating || loading}
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-900 px-5 py-3.5 text-base font-semibold hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer min-h-[50px]"
          >
            {locating ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <MapPin className="w-5 h-5 text-emerald-800" />
            )}
            <span>{locating ? t.weather.locating : t.weather.useLocationBtn}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-slate-500 mr-1">
            {t.weather.quickDistricts}:
          </span>
          {ODISHA_DISTRICTS.map((d) => (
            <button
              key={d.query}
              type="button"
              onClick={() => handleQuickSelect(d.query)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                !coords && query.toLowerCase() === d.query.toLowerCase()
                  ? 'bg-emerald-800 text-white border-emerald-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {lang === 'or' ? d.or : d.en}
            </button>
          ))}
        </div>

        {showingOfflineCache && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm font-medium text-amber-950"
          >
            {lang === 'or'
              ? 'ଅଫଲାଇନ୍ ଥିବାରୁ ଶେଷ ଥର ସଂରକ୍ଷିତ ହୋଇଥିବା ପାଣିପାଗ ଓ କୃଷି ପରାମର୍ଶ ଦେଖାଯାଉଛି।'
              : 'Showing your last saved offline weather report and farming advisory because the network is currently unavailable.'}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900"
          >
            {t.errorPrefix} {error}
          </div>
        )}
      </section>

      {loading && !weather && (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 flex items-center justify-center gap-3 text-base font-semibold text-slate-700">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-800" />
          <span>{t.weather.fetchingWeather}</span>
        </div>
      )}

      {weather && (
        <div className="space-y-6">
          {/* Alert Banner & Read Aloud */}
          {(() => {
            const style = alertStyles(weather.advisory.alertLevel);
            const Icon = style.icon;
            return (
              <div
                className={`rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${style.box}`}
              >
                <div className="flex items-start gap-4">
                  <Icon className="w-8 h-8 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold opacity-90">
                      {weather.location.name} · {style.label}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold mt-0.5">
                      {weather.advisory.headline}
                    </h2>
                  </div>
                </div>
                <ReadAloudButton
                  text={`${weather.location.name}. ${weather.advisory.headline}. ${weather.advisory.spokenSummary}`}
                  lang={lang}
                  className={
                    weather.advisory.alertLevel === 'SEVERE'
                      ? 'bg-slate-950 border-white hover:bg-slate-800'
                      : ''
                  }
                />
              </div>
            );
          })()}

          {/* Current Telemetry Strip (4-column KPI row) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <Thermometer className="w-4 h-4 text-emerald-800" />
                <span>{t.weather.temperature}</span>
              </div>
              <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-2">
                {weather.current.temperature}°C
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
                {t.weather.feelsLike}: {weather.current.feelsLike}°C · {weather.current.condition}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <Droplets className="w-4 h-4 text-sky-700" />
                <span>{t.weather.humidity}</span>
              </div>
              <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-2">
                {weather.current.humidity}%
              </p>
              <p className="text-xs text-slate-500 mt-1">Open-Meteo Live</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <Wind className="w-4 h-4 text-slate-700" />
                <span>{t.weather.windSpeed}</span>
              </div>
              <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-2">
                {weather.current.windSpeed}{' '}
                <span className="text-base font-medium text-slate-600">km/h</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">10m surface wind</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <CloudRain className="w-4 h-4 text-sky-700" />
                <span>{t.weather.rainToday}</span>
              </div>
              <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-2">
                {weather.current.precipitation}{' '}
                <span className="text-base font-medium text-slate-600">mm</span>
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
                {weather.forecast[0]?.rainChance ?? 0}% {t.weather.rainChance}
              </p>
            </div>
          </div>

          {/* Main 2-column content: 3-Day Forecast + Pesticide & Advisories */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* 3-Day Forecast Card */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="relative h-36 bg-slate-900">
                <img
                  src="/src/assets/images/module_weather_monsoon_1795049034534.jpg"
                  alt="Monsoon sky over rural farmland"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent flex items-end p-5">
                  <h3 className="text-lg font-bold text-white">{t.weather.forecast3Day}</h3>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {weather.forecast.map((day) => (
                  <div
                    key={day.date}
                    className="p-4 sm:p-5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-base font-bold text-slate-900 font-mono-tabular">
                        {day.date}
                      </p>
                      <p className="text-sm text-slate-600">{day.condition}</p>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <p className="text-base font-bold text-slate-900">
                        {day.tempMax}° / <span className="text-slate-500">{day.tempMin}°C</span>
                      </p>
                      <p className="text-sm font-semibold text-sky-800">
                        {day.rainMm} mm · {day.rainChance}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* AI Farming & Safety Advisories */}
            <section className="lg:col-span-7 space-y-6">
              {/* Pesticide Spray Card */}
              {(() => {
                const spray = sprayBadge(weather.advisory.pesticideSprayStatus);
                const Icon = spray.icon;
                return (
                  <div className={`rounded-2xl border p-6 space-y-2 ${spray.box}`}>
                    <div className="flex items-center gap-2.5">
                      <Icon className={`w-6 h-6 shrink-0 ${spray.iconColor}`} />
                      <p className="text-sm font-bold">{t.weather.pesticideAdvice}</p>
                    </div>
                    <h3 className="text-xl font-bold">{spray.title}</h3>
                    <p className="text-base leading-relaxed">
                      {weather.advisory.pesticideSprayReason}
                    </p>
                  </div>
                );
              })()}

              {/* Farming Advisories + Safety Precautions */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-3">
                    <Sprout className="w-5 h-5 text-emerald-800" />
                    <span>{t.weather.farmingAdvisories}</span>
                  </h3>
                  <ul className="space-y-2.5 text-base text-slate-800">
                    {weather.advisory.farmingAdvisories.map((tip, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="font-mono-tabular font-bold text-emerald-800">
                          {i + 1}.
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-3">
                    <Shield className="w-5 h-5 text-amber-700" />
                    <span>{t.weather.safetyPrecautions}</span>
                  </h3>
                  <ul className="space-y-2.5 text-base text-slate-800">
                    {weather.advisory.safetyPrecautions.map((item, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="text-amber-700 font-bold">—</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
