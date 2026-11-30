import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types';
import { calculateDistanceKm, getTodayIso } from '../../utils/rojgarStorage';
import {
  estimateArrivalMinutes,
  findGeoMatchedProviders,
  getTradeMeta,
  KAUSHAL_LOCALITY_PRESETS,
  resolveLocalityCoords,
  TRADE_CATEGORIES,
  type KaushalProfile,
  type KaushalRequestMode,
  type KaushalUrgency,
  type TradeCategory,
} from '../../utils/kaushalStorage';

interface ServiceDispatchModalProps {
  lang: Language;
  isOpen: boolean;
  mode: KaushalRequestMode;
  targetProvider: KaushalProfile | null;
  activeUser: KaushalProfile;
  allProfiles: KaushalProfile[];
  onClose: () => void;
  onSubmitDispatch: (payload: {
    requestMode: KaushalRequestMode;
    urgency: KaushalUrgency;
    tradeCategory: TradeCategory;
    title: string;
    description: string;
    locality: string;
    latitude: number;
    longitude: number;
    preferredDate: string;
    targetProvider: KaushalProfile | null;
    notifiedProviderIds: string[];
    estimatedArrivalMins: number;
    quotedAmount: number;
  }) => void;
}

export function ServiceDispatchModal({
  lang,
  isOpen,
  mode,
  targetProvider,
  activeUser,
  allProfiles,
  onClose,
  onSubmitDispatch,
}: ServiceDispatchModalProps) {
  const isOr = lang === 'or';

  const [tradeCategory, setTradeCategory] = useState<TradeCategory>(
    targetProvider?.tradeCategory ?? 'plumbing'
  );
  const [urgency, setUrgency] = useState<KaushalUrgency>(
    mode === 'emergency_broadcast' ? 'emergency' : 'same_day'
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locality, setLocality] = useState(activeUser.locality);
  const [latitude, setLatitude] = useState(activeUser.latitude);
  const [longitude, setLongitude] = useState(activeUser.longitude);
  const [preferredDate, setPreferredDate] = useState(() => getTodayIso());
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const nextTrade = targetProvider?.tradeCategory ?? 'plumbing';
    setTradeCategory(nextTrade);
    setUrgency(mode === 'emergency_broadcast' ? 'emergency' : 'same_day');
    setLocality(activeUser.locality);
    setLatitude(activeUser.latitude);
    setLongitude(activeUser.longitude);
    setPreferredDate(getTodayIso());
    setTitle(
      mode === 'emergency_broadcast'
        ? isOr
          ? `${activeUser.locality} ରେ ଜରୁରୀ ${getTradeMeta(nextTrade).labelOr} ଆବଶ୍ୟକ`
          : `Need emergency ${getTradeMeta(nextTrade).labelEn.toLowerCase()} in ${activeUser.locality.split(',')[0]}`
        : ''
    );
    setDescription('');
  }, [isOpen, mode, targetProvider, activeUser, isOr]);

  const geoMatchedProviders = useMemo(() => {
    if (targetProvider) {
      const dist = calculateDistanceKm(
        latitude,
        longitude,
        targetProvider.latitude,
        targetProvider.longitude
      );
      return [{ provider: targetProvider, distanceKm: dist }];
    }
    return findGeoMatchedProviders(allProfiles, tradeCategory, latitude, longitude);
  }, [allProfiles, tradeCategory, latitude, longitude, targetProvider]);

  if (!isOpen) return null;

  const nearestDistKm =
    geoMatchedProviders.length > 0 ? geoMatchedProviders[0].distanceKm : 4.5;
  const computedEta = estimateArrivalMinutes(nearestDistKm, urgency);

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Math.round(pos.coords.latitude * 10000) / 10000);
        setLongitude(Math.round(pos.coords.longitude * 10000) / 10000);
        setGpsLoading(false);
      },
      () => setGpsLoading(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tradeLabel = getTradeMeta(tradeCategory)[isOr ? 'labelOr' : 'labelEn'];
    const finalLocality = locality.trim() || activeUser.locality;
    const finalTitle =
      title.trim() ||
      (isOr
        ? `${finalLocality} ରେ ${tradeLabel} ସେବା`
        : `${tradeLabel} service in ${finalLocality}`);

    onSubmitDispatch({
      requestMode: mode,
      urgency,
      tradeCategory,
      title: finalTitle,
      description:
        description.trim() ||
        (isOr
          ? `${finalTitle} · ତୁରନ୍ତ ଯୋଗାଯୋଗ ଓ ଯାଞ୍ଚ ଆବଶ୍ୟକ।`
          : `Requesting skilled ${tradeLabel.toLowerCase()} inspection and service at ${finalLocality}.`),
      locality: finalLocality,
      latitude,
      longitude,
      preferredDate,
      targetProvider,
      notifiedProviderIds: geoMatchedProviders.map((m) => m.provider.id),
      estimatedArrivalMins: computedEta,
      quotedAmount:
        mode === 'direct_booking' && targetProvider ? targetProvider.dailyRate : 0,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ସେବା ବୁକିଂ ଓ ଡିସପ୍ୟାଚ୍' : 'Service Booking and Dispatch'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 app-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white ${
                mode === 'emergency_broadcast' ? 'bg-rose-700' : 'bg-emerald-900'
              }`}
            >
              {mode === 'emergency_broadcast' ? (
                <Zap className="w-5 h-5" />
              ) : (
                <Wrench className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-950 truncate">
                {mode === 'emergency_broadcast'
                  ? isOr
                    ? 'ଜିଓ-ଫେନ୍ସ ସେବା ଅନୁରୋଧ ପୋଷ୍ଟ'
                    : 'Broadcast Geo-Fenced Job Request'
                  : mode === 'quote_request'
                  ? isOr
                    ? 'ମୂଲ୍ୟ କୋଟ୍ ଅନୁରୋଧ (Request Quote)'
                    : 'Request Service Quote'
                  : isOr
                  ? 'ତୁରନ୍ତ ବୁକ୍ କରନ୍ତୁ (Book Now)'
                  : 'Direct Instant Booking'}
              </h2>
              <p className="text-xs font-semibold text-slate-600 truncate">
                {targetProvider
                  ? `${targetProvider.name} · ${targetProvider.locality} · ~${computedEta} ${
                      isOr ? 'ମିନିଟ୍ ETA' : 'min ETA'
                    }`
                  : isOr
                  ? 'ପରିସର ଭିତରେ ଥିବା ପଞ୍ଜୀକୃତ କାରିଗରଙ୍କୁ ତୁରନ୍ତ ସୂଚନା ମିଳିବ'
                  : 'Instantly notifies registered tradespeople covering your area'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile w-10 h-10 rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Trade Category Selector (when broadcasting) */}
        {!targetProvider && (
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">
              {isOr ? '୧. କେଉଁ କାରିଗର ଆବଶ୍ୟକ?' : '1. Which trade do you need?'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TRADE_CATEGORIES.map((tc) => {
                const selected = tradeCategory === tc.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setTradeCategory(tc.id)}
                    className={`app-tactile rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                      selected
                        ? 'bg-slate-950 text-white border-slate-950'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-amber-600'
                    }`}
                  >
                    {isOr ? tc.labelOr : tc.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Urgency & ETA */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'emergency', en: 'Emergency', or: 'ଜରୁରୀ' },
              { id: 'same_day', en: 'Today', or: 'ଆଜି' },
              { id: 'scheduled', en: 'Schedule', or: 'ତାରିଖ ବାଛନ୍ତୁ' },
            ] as const
          ).map((u) => {
            const active = urgency === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setUrgency(u.id)}
                className={`app-tactile rounded-xl border px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px] ${
                  active
                    ? u.id === 'emergency'
                      ? 'bg-rose-700 text-white border-rose-800'
                      : 'bg-emerald-900 text-white border-emerald-950'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                {isOr ? u.or : u.en}
              </button>
            );
          })}
        </div>

        {/* Service Location & Geofence Match Preview */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-800" />
              {isOr ? 'ସେବା ସ୍ଥାନ (Location)' : 'Service Location'}
            </span>
            <button
              type="button"
              onClick={handleUseGps}
              className="app-tactile inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-[11px] font-extrabold text-slate-800 cursor-pointer min-h-[32px]"
            >
              {gpsLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Compass className="w-3 h-3 text-emerald-800" />
              )}
              <span>GPS</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={locality}
              onChange={(e) => {
                setLocality(e.target.value);
                const coords = resolveLocalityCoords(e.target.value);
                setLatitude(coords.latitude);
                setLongitude(coords.longitude);
              }}
              placeholder={isOr ? 'ଯଥା: ଇଚ୍ଛାପୁର, ସମ୍ବଲପୁର' : 'e.g. Ichhapur, Sambalpur'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 min-h-[42px]"
            />
            <select
              aria-label={isOr ? 'ସ୍ଥାନ ବାଛନ୍ତୁ' : 'Select locality'}
              defaultValue=""
              onChange={(e) => {
                const found = KAUSHAL_LOCALITY_PRESETS.find((l) => l.id === e.target.value);
                if (!found) return;
                setLocality(isOr ? found.nameOr : found.nameEn);
                setLatitude(found.latitude);
                setLongitude(found.longitude);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 min-h-[42px]"
            >
              <option value="" disabled>
                {isOr ? 'ନିକଟସ୍ଥ ଅଞ୍ଚଳ ବାଛନ୍ତୁ...' : 'Select local hub...'}
              </option>
              {KAUSHAL_LOCALITY_PRESETS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {isOr ? loc.nameOr : loc.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* Live Geo-Fenced Dispatch Preview */}
          <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2.5 space-y-1">
            <p className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5 font-mono-tabular">
              <BellRing className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              {targetProvider ? (
                <span>
                  {targetProvider.name} · {nearestDistKm} km · ETA ~{computedEta}{' '}
                  {isOr ? 'ମିନିଟ୍' : 'mins'}
                </span>
              ) : geoMatchedProviders.length > 0 ? (
                <span>
                  {isOr
                    ? `ପରିସର ଭିତରେ ${geoMatchedProviders.length} ଜଣ କାରିଗରଙ୍କୁ ତୁରନ୍ତ ସୂଚନା ଯିବ · ନିକଟତମ ETA ~${computedEta} ମିନିଟ୍`
                    : `${geoMatchedProviders.length} registered pro(s) in radius will be notified · Fastest ETA ~${computedEta} mins`}
                </span>
              ) : (
                <span className="text-amber-800">
                  {isOr
                    ? 'ଏହି ପରିସରରେ କୌଣସି କାରିଗର ନାହାନ୍ତି · ଅନୁରୋଧ ଖୋଲା ବୋର୍ଡରେ ରହିବ'
                    : 'No provider currently covers this radius · Request will post to open board'}
                </span>
              )}
            </p>

            {!targetProvider && geoMatchedProviders.length > 0 && (
              <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular">
                {geoMatchedProviders
                  .slice(0, 3)
                  .map(
                    (m) =>
                      `${m.provider.name} (${m.distanceKm} km · ${estimateArrivalMinutes(
                        m.distanceKm,
                        urgency
                      )}m)`
                  )
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>

        {/* Request Title, Date & Problem Details */}
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-extrabold text-slate-800 block">
              {isOr ? 'ସେବା ଶୀର୍ଷକ *' : 'Service Needed *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isOr
                  ? 'ଯଥା: ଇଚ୍ଛାପୁରରେ ଜରୁରୀ ପ୍ଲମ୍ବର ଆବଶ୍ୟକ (ପାଇପ୍ ଲିକ୍)'
                  : 'e.g. Need emergency plumber in Ichhapur (pipe leak)'
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
            />
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isOr
                ? 'ସମସ୍ୟା ବିଷୟରେ ସଂକ୍ଷିପ୍ତ ବିବରଣୀ (ଯଥା: ରୋଷେଇ ଘର ପାଇପ୍ ଫାଟିଛି)...'
                : 'Describe issue, landmark, or parts needed...'
            }
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 resize-none"
          />

          {urgency === 'scheduled' && (
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>{isOr ? 'ପସନ୍ଦର ତାରିଖ' : 'Preferred Service Date'}</span>
              </label>
              <input
                type="date"
                value={preferredDate}
                min={getTodayIso()}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-bold font-mono-tabular text-slate-950 min-h-[44px]"
              />
            </div>
          )}
        </div>

        {/* Summary & Submit */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="text-xs font-bold text-slate-600 font-mono-tabular">
            <p className="flex items-center gap-1 text-slate-900 font-extrabold">
              <Clock className="w-3.5 h-3.5 text-emerald-800" />
              <span>ETA ~{computedEta} mins</span>
            </p>
            {targetProvider && (
              <p>
                ₹{targetProvider.dailyRate}/day · ₹{targetProvider.visitFee} {isOr ? 'ଭିଜିଟ୍' : 'visit'}
              </p>
            )}
          </div>

          <button
            type="submit"
            className={`app-tactile flex-1 inline-flex items-center justify-center gap-2 rounded-2xl text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg cursor-pointer min-h-[52px] ${
              mode === 'emergency_broadcast'
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-emerald-800 hover:bg-emerald-900'
            }`}
          >
            {mode === 'direct_booking' ? (
              <ShieldCheck className="w-5 h-5 shrink-0" />
            ) : (
              <Send className="w-5 h-5 shrink-0" />
            )}
            <span>
              {mode === 'emergency_broadcast'
                ? isOr
                  ? 'ଜିଓ-ଫେନ୍ସ ଆଲର୍ଟ ପଠାନ୍ତୁ'
                  : 'Notify Nearby Pros'
                : mode === 'quote_request'
                ? isOr
                  ? 'କୋଟ୍ ଅନୁରୋଧ ପଠାନ୍ତୁ'
                  : 'Send Quote Request'
                : isOr
                ? 'ବୁକିଂ ନିଶ୍ଚିତ କରନ୍ତୁ'
                : 'Confirm Book Now'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
