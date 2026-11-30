import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Flame,
  Siren,
  Droplets,
  Trees,
  Ban,
  CheckCircle2,
  Clock,
  MapPin,
  Trash2,
  Navigation,
  Radio,
  Loader2,
  Send,
} from 'lucide-react';
import type {
  Language,
  TrafficHazardType,
  TrafficIncident,
  TrafficIncidentStatus,
  TrafficSeverityLevel,
} from '../../types';
import { GREEN_CORRIDOR_PRESETS } from '../../utils/trafficStore';
import { ReadAloudButton } from '../ReadAloudButton';

interface EmergencyCorridorTabProps {
  lang: Language;
  incidents: TrafficIncident[];
  onAddIncident: (incident: TrafficIncident) => void;
  onUpdateIncidentStatus: (id: string, status: TrafficIncidentStatus) => void;
  onDeleteIncident: (id: string) => void;
}

const HAZARD_OPTIONS: Array<{
  type: TrafficHazardType;
  labelEn: string;
  labelOr: string;
  icon: typeof AlertTriangle;
}> = [
  { type: 'ACCIDENT', labelEn: 'Accident', labelOr: 'ଦୁର୍ଘଟଣା', icon: Siren },
  { type: 'ROADBLOCK', labelEn: 'Roadblock', labelOr: 'ରାସ୍ତା ଅବରୋଧ', icon: Ban },
  { type: 'WATERLOGGING', labelEn: 'Waterlogging', labelOr: 'ଜଳବନ୍ଦୀ', icon: Droplets },
  { type: 'FALLEN_TREE', labelEn: 'Fallen Tree', labelOr: 'ଗଛ ପଡ଼ିବା', icon: Trees },
];

const SEVERITY_OPTIONS: Array<{
  level: TrafficSeverityLevel;
  labelEn: string;
  labelOr: string;
}> = [
  { level: 'LOW', labelEn: 'Low', labelOr: 'କମ୍' },
  { level: 'MODERATE', labelEn: 'Moderate', labelOr: 'ମଧ୍ୟମ' },
  { level: 'HIGH', labelEn: 'High', labelOr: 'ଅଧିକ' },
  { level: 'CRITICAL', labelEn: 'Critical', labelOr: 'ଗୁରୁତର' },
];

function formatRelativeTime(iso: string, isOr: boolean): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return isOr ? 'ଏବେ' : 'Just now';
  if (diffMin < 60) return isOr ? `${diffMin} ମି. ପୂର୍ବେ` : `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  return isOr ? `${hrs} ଘ. ପୂର୍ବେ` : `${hrs}h ago`;
}

function hazardLabel(type: TrafficHazardType, isOr: boolean): string {
  const found = HAZARD_OPTIONS.find((h) => h.type === type);
  return found ? (isOr ? found.labelOr : found.labelEn) : type;
}

function severityClass(level: TrafficSeverityLevel): string {
  if (level === 'CRITICAL') return 'text-rose-700 font-bold';
  if (level === 'HIGH') return 'text-orange-700 font-bold';
  if (level === 'MODERATE') return 'text-amber-700 font-semibold';
  return 'text-emerald-700 font-semibold';
}

export function EmergencyCorridorTab({
  lang,
  incidents,
  onAddIncident,
  onUpdateIncidentStatus,
  onDeleteIncident,
}: EmergencyCorridorTabProps) {
  const isOr = lang === 'or';

  // Emergency SOS & Road Hazard Form State
  const [hazardType, setHazardType] = useState<TrafficHazardType>('ACCIDENT');
  const [severity, setSeverity] = useState<TrafficSeverityLevel>('HIGH');
  const [reporterRole, setReporterRole] = useState<'CITIZEN' | 'VOLUNTEER'>('CITIZEN');
  const [locationLabel, setLocationLabel] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);

  // Ambulance / Fire Green Corridor Tracker State
  const [corridorActive, setCorridorActive] = useState(true);
  const [selectedCorridorId, setSelectedCorridorId] = useState(GREEN_CORRIDOR_PRESETS[0].id);
  const [corridorProgressPct, setCorridorProgressPct] = useState(28);

  const selectedCorridor = useMemo(
    () =>
      GREEN_CORRIDOR_PRESETS.find((c) => c.id === selectedCorridorId) ?? GREEN_CORRIDOR_PRESETS[0],
    [selectedCorridorId]
  );

  // Smooth live progress ticker when Green Corridor mode is active
  useEffect(() => {
    if (!corridorActive) return;
    const interval = window.setInterval(() => {
      setCorridorProgressPct((prev) => (prev >= 96 ? 12 : prev + 4));
    }, 2500);
    return () => window.clearInterval(interval);
  }, [corridorActive]);

  const timeSavedMin = Math.max(1, selectedCorridor.normalEtaMin - selectedCorridor.corridorEtaMin);
  const remainingEtaMin = Math.max(
    1,
    Math.ceil(selectedCorridor.corridorEtaMin * (1 - corridorProgressPct / 100))
  );

  const upcomingIntersectionIndex = useMemo(() => {
    const distCovered = (corridorProgressPct / 100) * selectedCorridor.distanceKm;
    const idx = selectedCorridor.intersections.findIndex((i) => i.distanceKm >= distCovered);
    return idx === -1 ? selectedCorridor.intersections.length - 1 : idx;
  }, [corridorProgressPct, selectedCorridor]);

  const upcomingIntersection = selectedCorridor.intersections[upcomingIntersectionIndex];
  const distToNextM = Math.max(
    100,
    Math.round(
      (upcomingIntersection.distanceKm - (corridorProgressPct / 100) * selectedCorridor.distanceKm) *
        1000
    )
  );

  const corridorAlertText = isOr
    ? `ଜରୁରୀ ସତର୍କତା: ${selectedCorridor.vehicleType === 'AMBULANCE' ? '୧୦୮ ଆମ୍ବୁଲାନ୍ସ' : 'ଅଗ୍ନିଶମ ଗାଡ଼ି'} (${selectedCorridor.unitCode}) ଆସନ୍ତା ${distToNextM} ମିଟର ମଧ୍ୟରେ ${upcomingIntersection.nameOr} ରେ ପହଞ୍ଚିବ। ଦୟାକରି ବାମ ଲେନ୍ ଖାଲି କରନ୍ତୁ।`
    : `PRIORITY GREEN CORRIDOR ALERT: ${selectedCorridor.vehicleType === 'AMBULANCE' ? '108 Ambulance' : 'Fire Engine'} (${selectedCorridor.unitCode}) approaching ${upcomingIntersection.nameEn} in ${distToNextM}m. Signal pre-empted GREEN — clear center lane immediately.`;

  const handleCaptureGps = () => {
    setGpsNotice(null);
    if (!navigator.geolocation) {
      setGpsNotice(
        isOr
          ? 'ଏହି ଡିଭାଇସ୍‌ରେ GPS ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ହାତରେ ସ୍ଥାନ ଲେଖନ୍ତୁ।'
          : 'GPS is not available on this device. Please type the landmark manually.'
      );
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setGpsCoords({ lat, lng });
        if (!locationLabel.trim()) {
          setLocationLabel(
            isOr
              ? `GPS ସ୍ଥାନ (${lat}, ${lng})`
              : `GPS Pin (${lat}, ${lng})`
          );
        }
        setGpsNotice(
          isOr
            ? `GPS କ୍ୟାପ୍ଚର୍ ହୋଇଛି: ${lat}, ${lng}`
            : `GPS coordinates locked: ${lat}, ${lng}`
        );
        setCapturingGps(false);
      },
      () => {
        setGpsNotice(
          isOr
            ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ। ଦୟାକରି ନିକଟସ୍ଥ ଛକ କିମ୍ବା ଲ୍ୟାଣ୍ଡମାର୍କ୍ ଲେଖନ୍ତୁ।'
            : 'Location permission declined. Enter the road junction or landmark manually.'
        );
        setCapturingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLoc = locationLabel.trim();
    if (!trimmedLoc) {
      setGpsNotice(
        isOr
          ? 'ଦୟାକରି GPS କ୍ୟାପ୍ଚର୍ କରନ୍ତୁ କିମ୍ବା ଛକ/ଲ୍ୟାଣ୍ଡମାର୍କ୍ ଲେଖନ୍ତୁ।'
          : 'Please capture GPS location or enter a road landmark first.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const newIncident: TrafficIncident = {
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      hazardType,
      severity,
      status: 'ACTIVE',
      locationLabel: trimmedLoc,
      latitude: gpsCoords?.lat,
      longitude: gpsCoords?.lng,
      reporterRole,
      description:
        description.trim() ||
        (isOr
          ? `${hazardLabel(hazardType, true)} ରିପୋର୍ଟ କରାଯାଇଛି — ଟ୍ରାଫିକ୍ ସତର୍କତା ଆବଶ୍ୟକ।`
          : `${hazardLabel(hazardType, false)} reported — traffic clearance advised.`),
      reportedAt: nowIso,
      updatedAt: nowIso,
    };

    onAddIncident(newIncident);
    setLocationLabel('');
    setDescription('');
    setGpsCoords(null);
    setGpsNotice(null);
    setSubmitFeedback(
      isOr
        ? 'ଜରୁରୀକାଳୀନ ସଡ଼କ ବିପଦ ସଫଳତାର ସହ ପଞ୍ଜୀକୃତ ହେଲା।'
        : 'Road hazard incident logged and synced cleanly.'
    );
    window.setTimeout(() => setSubmitFeedback(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Ambulance / Fire Green Corridor Tracker */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 flex items-center gap-2">
              <Siren className="w-5 h-5 text-emerald-700" />
              {isOr
                ? 'ଆମ୍ବୁଲାନ୍ସ / ଅଗ୍ନିଶମ ଗ୍ରୀନ୍ କରିଡର୍ ଟ୍ରାକର୍'
                : 'Ambulance / Fire Green Corridor Tracker'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              {isOr
                ? 'ସକ୍ରିୟ ପ୍ରାଥମିକତା ରୁଟ୍, ସଞ୍ଚୟ ସମୟ ଏବଂ ଆଗାମୀ ଛକ ପାଇଁ ସ୍ୱୟଂଚାଳିତ ସତର୍କତା'
                : 'Live priority corridor monitoring, estimated time saved, and automated upcoming-intersection alerts.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCorridorActive((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              corridorActive
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-stone-100 text-stone-800 border border-stone-300 hover:bg-stone-200'
            }`}
          >
            <Radio className={`w-4 h-4 ${corridorActive ? 'animate-pulse' : ''}`} />
            {corridorActive
              ? isOr
                ? 'ଗ୍ରୀନ୍ କରିଡର୍ ଚାଲୁ ଅଛି'
                : 'Green Corridor ON'
              : isOr
              ? 'ଗ୍ରୀନ୍ କରିଡର୍ ଚାଲୁ କରନ୍ତୁ'
              : 'Activate Corridor'}
          </button>
        </div>

        {/* Route Preset Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {GREEN_CORRIDOR_PRESETS.map((preset) => {
            const active = preset.id === selectedCorridorId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSelectedCorridorId(preset.id);
                  setCorridorProgressPct(22);
                  setCorridorActive(true);
                }}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-emerald-700 bg-emerald-50/70'
                    : 'border-stone-200 bg-white hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-stone-900">
                  <span className="inline-flex items-center gap-1.5">
                    {preset.vehicleType === 'AMBULANCE' ? (
                      <Siren className="w-3.5 h-3.5 text-rose-600" />
                    ) : (
                      <Flame className="w-3.5 h-3.5 text-orange-600" />
                    )}
                    {preset.unitCode}
                  </span>
                  <span className="font-mono-tabular text-emerald-700">
                    -{preset.normalEtaMin - preset.corridorEtaMin}m
                  </span>
                </div>
                <div className="text-xs text-stone-600 mt-1 line-clamp-1">
                  {isOr ? preset.routeTitleOr : preset.routeTitleEn}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Corridor Live Telemetry & Automated Upcoming Intersection Banner */}
        {corridorActive && (
          <div className="space-y-3">
            <div className="bg-emerald-950 text-white rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {isOr ? 'ଆଗାମୀ ଛକ ସ୍ୱୟଂଚାଳିତ ସତର୍କତା' : 'Automated Upcoming Intersection Alert'}
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-emerald-50 leading-relaxed">
                    {corridorAlertText}
                  </p>
                </div>
                <ReadAloudButton text={corridorAlertText} lang={lang} />
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-800/80 text-center sm:text-left">
                <div>
                  <div className="text-[11px] text-emerald-300">
                    {isOr ? 'ସଞ୍ଚୟ ସମୟ' : 'Est. Time Saved'}
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold font-mono-tabular text-white">
                    {timeSavedMin} {isOr ? 'ମି.' : 'min'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-emerald-300">
                    {isOr ? 'ବାକି ETA' : 'Priority ETA'}
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold font-mono-tabular text-emerald-300">
                    {remainingEtaMin} {isOr ? 'ମି.' : 'min'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-emerald-300">
                    {isOr ? 'ପରବର୍ତ୍ତୀ ଛକ' : 'Next Pre-empt'}
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold font-mono-tabular text-amber-300">
                    {distToNextM}m
                  </div>
                </div>
              </div>
            </div>

            {/* Sequential Intersections Strip */}
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span className="font-semibold">
                  {isOr ? selectedCorridor.routeTitleOr : selectedCorridor.routeTitleEn}
                </span>
                <span className="font-mono-tabular font-semibold text-emerald-700">
                  {corridorProgressPct}% · {selectedCorridor.distanceKm} km
                </span>
              </div>
              <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${corridorProgressPct}%` }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
                {selectedCorridor.intersections.map((node, idx) => {
                  const passed = idx < upcomingIntersectionIndex;
                  const nextUp = idx === upcomingIntersectionIndex;
                  return (
                    <div
                      key={node.nameEn}
                      className={`rounded-md px-2.5 py-2 border text-xs ${
                        nextUp
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold'
                          : passed
                          ? 'bg-white border-stone-200 text-stone-400 line-through'
                          : 'bg-white border-stone-200 text-stone-700'
                      }`}
                    >
                      <div className="truncate">{isOr ? node.nameOr : node.nameEn}</div>
                      <div className="text-[11px] font-mono-tabular mt-0.5">
                        {nextUp
                          ? isOr
                            ? 'ସବୁଜ ଖୋଲା'
                            : 'PRE-EMPTED GREEN'
                          : passed
                          ? isOr
                            ? 'ଅତିକ୍ରମିତ'
                            : 'Cleared'
                          : `${node.distanceKm} km`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Quick-Action Emergency SOS & Road Hazard Reporter + Live Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmitIncident}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm sm:text-base font-bold text-stone-900">
              {isOr ? 'ଜରୁରୀ SOS ଓ ସଡ଼କ ବିପଦ ରିପୋର୍ଟ' : 'Emergency SOS & Road Hazard Report'}
            </h3>
            <p className="text-xs text-stone-500">
              {isOr
                ? 'ନାଗରିକ କିମ୍ବା ଟ୍ରାଫିକ୍ ସ୍ୱେଚ୍ଛାସେବୀ GPS ସହ ତୁରନ୍ତ ରିପୋର୍ଟ କରନ୍ତୁ'
                : 'Log an accident, roadblock, waterlogging, or fallen tree with GPS or landmark.'}
            </p>
          </div>

          {/* Hazard Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700">
              {isOr ? 'ବିପଦର ପ୍ରକାର' : 'Hazard Type'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {HAZARD_OPTIONS.map(({ type, labelEn, labelOr, icon: Icon }) => {
                const active = hazardType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setHazardType(type)}
                    className={`flex items-center gap-2 px-3 py-2.5 min-h-[42px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{isOr ? labelOr : labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700">
                {isOr ? 'ଗୁରୁତ୍ୱ ସ୍ତର' : 'Severity Level'}
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as TrafficSeverityLevel)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {SEVERITY_OPTIONS.map((opt) => (
                  <option key={opt.level} value={opt.level}>
                    {isOr ? opt.labelOr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700">
                {isOr ? 'ରିପୋର୍ଟକାରୀ' : 'Reported By'}
              </label>
              <select
                value={reporterRole}
                onChange={(e) => setReporterRole(e.target.value as 'CITIZEN' | 'VOLUNTEER')}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="CITIZEN">{isOr ? 'ନାଗରିକ (Citizen)' : 'Citizen'}</option>
                <option value="VOLUNTEER">
                  {isOr ? 'ଟ୍ରାଫିକ୍ ସ୍ୱେଚ୍ଛାସେବୀ' : 'Traffic Volunteer'}
                </option>
              </select>
            </div>
          </div>

          {/* Location + GPS Auto-Capture */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-700">
                {isOr ? 'ସ୍ଥାନ / ଛକ / ଲ୍ୟାଣ୍ଡମାର୍କ୍' : 'Location / Landmark'}
              </label>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={capturingGps}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                {capturingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                {isOr ? 'GPS କ୍ୟାପ୍ଚର୍ କରନ୍ତୁ' : 'Auto GPS Capture'}
              </button>
            </div>
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder={
                isOr
                  ? 'ଉଦା: ଜୟଦେବ ବିହାର ଛକ, NH-16...'
                  : 'e.g., Jaydev Vihar Square, NH-16...'
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
            {gpsNotice && (
              <div className="text-[11px] text-indigo-700 flex items-center gap-1">
                <Navigation className="w-3 h-3 shrink-0" />
                <span>{gpsNotice}</span>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700">
              {isOr ? 'ବିବରଣୀ (ଐଚ୍ଛିକ)' : 'Incident Details (Optional)'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isOr
                  ? 'ଲେନ୍ ଅବରୋଧ, ଆହତ କିମ୍ବା ଡାଇଭର୍ସନ୍ ବିଷୟରେ ଲେଖନ୍ତୁ...'
                  : 'Mention blocked lanes, injuries, or diversion advice...'
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {isOr ? 'ଜରୁରୀ ବିପଦ ରିପୋର୍ଟ ପଠାନ୍ତୁ' : 'Report Road Incident'}
          </button>

          {submitFeedback && (
            <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submitFeedback}</span>
            </div>
          )}
        </form>

        {/* Active Incidents Feed */}
        <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <h3 className="text-sm sm:text-base font-bold text-stone-900">
              {isOr ? 'ସକ୍ରିୟ ସଡ଼କ ଘଟଣା ତାଲିକା' : 'Live Road Incidents & Dispatch Feed'}
            </h3>
            <span className="text-xs font-mono-tabular text-stone-500">
              {incidents.filter((i) => i.status !== 'RESOLVED').length} {isOr ? 'ସକ୍ରିୟ' : 'active'} ·{' '}
              {incidents.length} {isOr ? 'ମୋଟ' : 'total'}
            </span>
          </div>

          {incidents.length === 0 ? (
            <div className="py-10 text-center text-xs sm:text-sm text-stone-500">
              {isOr
                ? 'ବର୍ତ୍ତମାନ କୌଣସି ସଡ଼କ ବିପଦ ପଞ୍ଜୀକୃତ ହୋଇନାହିଁ।'
                : 'No road incidents reported yet. Use the SOS form to log one.'}
            </div>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => (
                <article
                  key={inc.id}
                  className="border border-stone-200 rounded-lg p-3.5 space-y-2 hover:border-stone-300 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-bold text-stone-900">
                          {hazardLabel(inc.hazardType, isOr)}
                        </span>
                        <span className="text-stone-300">·</span>
                        <span className={severityClass(inc.severity)}>{inc.severity}</span>
                        <span className="text-stone-300">·</span>
                        <span className="text-stone-500">
                          {inc.reporterRole === 'VOLUNTEER'
                            ? isOr
                              ? 'ସ୍ୱେଚ୍ଛାସେବୀ'
                              : 'Volunteer'
                            : isOr
                            ? 'ନାଗରିକ'
                            : 'Citizen'}
                        </span>
                        <span className="text-stone-300">·</span>
                        <span className="text-stone-500 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeTime(inc.reportedAt, isOr)}
                        </span>
                      </div>

                      <div className="text-xs sm:text-sm font-semibold text-stone-800 mt-1 flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        <span>{inc.locationLabel}</span>
                      </div>

                      {typeof inc.latitude === 'number' && typeof inc.longitude === 'number' && (
                        <div className="text-[11px] font-mono-tabular text-stone-500 ml-5">
                          GPS {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteIncident(inc.id)}
                      aria-label={isOr ? 'ବିଲୋପ କରନ୍ତୁ' : 'Delete incident'}
                      className="p-2 text-stone-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {inc.description && (
                    <p className="text-xs text-stone-600 leading-relaxed">{inc.description}</p>
                  )}

                  {/* Status Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                    <span className="text-[11px] font-semibold text-stone-500">
                      {isOr ? 'ସ୍ଥିତି:' : 'Response Status:'}{' '}
                      <span
                        className={
                          inc.status === 'RESOLVED'
                            ? 'text-emerald-700'
                            : inc.status === 'DISPATCHED'
                            ? 'text-indigo-700'
                            : 'text-rose-700'
                        }
                      >
                        {inc.status}
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {(['ACTIVE', 'DISPATCHED', 'RESOLVED'] as TrafficIncidentStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onUpdateIncidentStatus(inc.id, st)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            inc.status === st
                              ? 'bg-slate-900 text-white'
                              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                          }`}
                        >
                          {st === 'ACTIVE'
                            ? isOr
                              ? 'ସକ୍ରିୟ'
                              : 'Active'
                            : st === 'DISPATCHED'
                            ? isOr
                              ? 'ପଠାଯାଇଛି'
                              : 'Dispatched'
                            : isOr
                            ? 'ସମାଧାନ'
                            : 'Resolved'}
                        </button>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
