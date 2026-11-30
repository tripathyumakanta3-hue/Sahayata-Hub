import { useEffect, useState } from 'react';
import {
  Briefcase,
  Compass,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Sprout,
  Tractor,
  UserCheck,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  addDaysIso,
  DEFAULT_COORDS,
  EQUIPMENT_FALLBACK_IMAGES,
  getTodayIso,
  ODISHA_VILLAGE_PRESETS,
  OPERATING_RADIUS_OPTIONS,
  resolveVillageCoords,
  type MachineryCategory,
} from '../../utils/rojgarStorage';

export type QuickPostMode = 'job' | 'availability' | 'machine';

interface QuickPostSheetProps {
  lang: Language;
  mode: QuickPostMode | null;
  defaultVillage: string;
  defaultLatitude: number;
  defaultLongitude: number;
  defaultRadiusKm: number;
  onClose: () => void;
  onSubmitJob: (data: {
    taskType: string;
    workDate: string;
    workersNeeded: number;
    dailyWage: number;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    description: string;
  }) => void;
  onSubmitAvailability: (data: {
    primarySkill: string;
    teamSize: number;
    expectedWage: number;
    availableFrom: string;
    availableTo: string;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    note: string;
  }) => void;
  onSubmitMachine: (data: {
    category: MachineryCategory;
    title: string;
    hourlyRate: number;
    dailyRate: number;
    specs: string;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    imageUrl: string;
  }) => void;
}

const TASKS = [
  { id: 'Paddy Transplanting', en: 'Transplanting', or: 'ଧାନ ରୋଇବା' },
  { id: 'Paddy Harvesting & Bundling', en: 'Harvesting', or: 'ଧାନ କଟା' },
  { id: 'Weeding & Bund Repair', en: 'Weeding', or: 'ଘାସ ବଛା' },
  { id: 'Grain Bagging & Loading', en: 'Bagging', or: 'ଧାନ ବସ୍ତା ବନ୍ଧା' },
  { id: 'Fertilizer & Spraying', en: 'Spraying', or: 'ସାର / ସିଞ୍ଚନ' },
  { id: 'Vegetable Picking & Sorting', en: 'Vegetables', or: 'ପରିବା ତୋଳା' },
];

const EQUIP_CATS: Array<{ id: MachineryCategory; en: string; or: string }> = [
  { id: 'tractor', en: 'Tractor', or: 'ଟ୍ରାକ୍ଟର' },
  { id: 'harvester', en: 'Harvester', or: 'ହାର୍ଭେଷ୍ଟର୍' },
  { id: 'thresher', en: 'Thresher', or: 'ଥ୍ରେସର୍' },
  { id: 'power_tiller', en: 'Power Tiller', or: 'ପାୱାର୍ ଟିଲର୍' },
  { id: 'sprayer', en: 'Sprayer', or: 'ସ୍ପ୍ରେୟର୍' },
  { id: 'transport', en: 'Trolley', or: 'ଟ୍ରଲି' },
];

export function QuickPostSheet({
  lang,
  mode,
  defaultVillage,
  defaultLatitude,
  defaultLongitude,
  defaultRadiusKm,
  onClose,
  onSubmitJob,
  onSubmitAvailability,
  onSubmitMachine,
}: QuickPostSheetProps) {
  const isOr = lang === 'or';

  const [taskType, setTaskType] = useState(TASKS[0].id);
  const [workDate, setWorkDate] = useState(() => addDaysIso(1));
  const [workersNeeded, setWorkersNeeded] = useState(3);
  const [dailyWage, setDailyWage] = useState(450);
  const [village, setVillage] = useState(defaultVillage);
  const [latitude, setLatitude] = useState(defaultLatitude || DEFAULT_COORDS.latitude);
  const [longitude, setLongitude] = useState(defaultLongitude || DEFAULT_COORDS.longitude);
  const [operatingRadiusKm, setOperatingRadiusKm] = useState(defaultRadiusKm || 20);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [note, setNote] = useState('');

  // Availability state
  const [teamSize, setTeamSize] = useState(1);
  const [availFrom, setAvailFrom] = useState(() => getTodayIso());
  const [availTo, setAvailTo] = useState(() => addDaysIso(7));

  // Machine state
  const [machineCat, setMachineCat] = useState<MachineryCategory>('tractor');
  const [machineTitle, setMachineTitle] = useState('');
  const [hourlyRate, setHourlyRate] = useState(800);
  const [dailyRate, setDailyRate] = useState(5000);
  const [specs, setSpecs] = useState('');

  useEffect(() => {
    if (!mode) return;
    setVillage(defaultVillage);
    setLatitude(defaultLatitude || DEFAULT_COORDS.latitude);
    setLongitude(defaultLongitude || DEFAULT_COORDS.longitude);
    setOperatingRadiusKm(defaultRadiusKm || 20);
  }, [mode, defaultVillage, defaultLatitude, defaultLongitude, defaultRadiusKm]);

  if (!mode) return null;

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
    const loc = village.trim() || defaultVillage;
    const fallback = resolveVillageCoords(loc);
    const lat = Number.isFinite(latitude) ? latitude : fallback.latitude;
    const lon = Number.isFinite(longitude) ? longitude : fallback.longitude;

    if (mode === 'job') {
      onSubmitJob({
        taskType,
        workDate,
        workersNeeded,
        dailyWage,
        village: loc,
        latitude: lat,
        longitude: lon,
        operatingRadiusKm,
        description:
          note.trim() ||
          (isOr
            ? `${taskType} · ${workersNeeded} ଜଣ · ₹${dailyWage}/ଦିନ · ${operatingRadiusKm} କି.ମି. ପରିସର`
            : `${taskType} · Morning shift · Direct cash/UPI payout`),
      });
    } else if (mode === 'availability') {
      onSubmitAvailability({
        primarySkill: taskType,
        teamSize,
        expectedWage: dailyWage,
        availableFrom: availFrom,
        availableTo: availTo,
        village: loc,
        latitude: lat,
        longitude: lon,
        operatingRadiusKm,
        note:
          note.trim() ||
          (isOr
            ? `${teamSize} ଜଣ · ${operatingRadiusKm} କି.ମି. ଭିତରେ କାମ ପାଇଁ ପ୍ରସ୍ତୁତ`
            : `Ready for field work within ${operatingRadiusKm} km`),
      });
    } else {
      const fallbackName = EQUIP_CATS.find((c) => c.id === machineCat)?.en ?? 'Farm Machine';
      onSubmitMachine({
        category: machineCat,
        title: machineTitle.trim() || `${fallbackName} (${loc})`,
        hourlyRate,
        dailyRate,
        specs:
          specs.trim() ||
          (isOr
            ? `ଡ୍ରାଇଭର ସହିତ ଉପଲବ୍ଧ · ${operatingRadiusKm} କି.ମି. ସେବା`
            : `Operator included · Service up to ${operatingRadiusKm} km`),
        village: loc,
        latitude: lat,
        longitude: lon,
        operatingRadiusKm,
        imageUrl: EQUIPMENT_FALLBACK_IMAGES[machineCat],
      });
    }

    setNote('');
    setMachineTitle('');
    setSpecs('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ନୂଆ ଜିଓ-ଫେନ୍ସ ପୋଷ୍ଟ' : 'New Geo-Fenced Post'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-5 app-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-emerald-900 text-white flex items-center justify-center shrink-0">
              {mode === 'job' ? (
                <Briefcase className="w-5 h-5" />
              ) : mode === 'availability' ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <Tractor className="w-5 h-5" />
              )}
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                {mode === 'job'
                  ? isOr
                    ? 'ଶ୍ରମିକ ଆବଶ୍ୟକ ପୋଷ୍ଟ କରନ୍ତୁ'
                    : 'Post Geo-Fenced Farm Job'
                  : mode === 'availability'
                  ? isOr
                    ? 'ନିଜର କାମ ଉପଲବ୍ଧତା ପୋଷ୍ଟ କରନ୍ତୁ'
                    : 'Broadcast Laborer Availability'
                  : isOr
                  ? 'ଯନ୍ତ୍ରପାତି ଭଡ଼ା ପାଇଁ ଯୋଡ଼ନ୍ତୁ'
                  : 'List Equipment for Rent'}
              </h2>
              <p className="text-xs font-semibold text-slate-500">
                {isOr
                  ? 'ନିକଟସ୍ଥ ପଞ୍ଜୀକୃତ ସଦସ୍ୟଙ୍କୁ ପ୍ରାଥମିକତା ମିଳିବ'
                  : 'Automatically prioritized to members within your radius'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODE: JOB OR AVAILABILITY */}
        {(mode === 'job' || mode === 'availability') && (
          <>
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                {mode === 'job'
                  ? isOr
                    ? '୧. କାମର ପ୍ରକାର ବାଛନ୍ତୁ'
                    : '1. Select Farm Task'
                  : isOr
                  ? '୧. ଆପଣଙ୍କର ମୁଖ୍ୟ ଦକ୍ଷତା'
                  : '1. Select Primary Skill'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TASKS.map((t) => {
                  const selected = taskType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTaskType(t.id)}
                      className={`app-tactile rounded-2xl border px-3 py-2.5 text-xs font-extrabold text-center cursor-pointer min-h-[46px] ${
                        selected
                          ? 'bg-emerald-900 text-white border-emerald-950 shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-600'
                      }`}
                    >
                      {isOr ? t.or : t.en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {mode === 'job'
                    ? isOr
                      ? 'କେତେ ଜଣ ଶ୍ରମିକ?'
                      : 'Workers Needed'
                    : isOr
                    ? 'ଦଳର ସଦସ୍ୟ ସଂଖ୍ୟା'
                    : 'Team Size'}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      mode === 'job'
                        ? setWorkersNeeded((n) => Math.max(1, n - 1))
                        : setTeamSize((n) => Math.max(1, n - 1))
                    }
                    className="app-tactile w-10 h-10 rounded-xl bg-white border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-xl font-extrabold font-mono-tabular text-slate-950">
                    {mode === 'job' ? workersNeeded : teamSize}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mode === 'job'
                        ? setWorkersNeeded((n) => Math.min(25, n + 1))
                        : setTeamSize((n) => Math.min(15, n + 1))
                    }
                    className="app-tactile w-10 h-10 rounded-xl bg-emerald-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {isOr ? 'ଦୈନିକ ମଜୁରୀ (₹)' : 'Daily Wage (₹)'}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDailyWage((w) => Math.max(200, w - 50))}
                    className="app-tactile w-10 h-10 rounded-xl bg-white border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-lg font-extrabold font-mono-tabular text-emerald-900">
                    ₹{dailyWage}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDailyWage((w) => Math.min(2500, w + 50))}
                    className="app-tactile w-10 h-10 rounded-xl bg-emerald-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {mode === 'job' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 block">
                  {isOr ? 'କାମର ତାରିଖ' : 'Work Date'}
                </label>
                <input
                  type="date"
                  value={workDate}
                  min={getTodayIso()}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-950 font-mono-tabular min-h-[46px]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-700 block">
                    {isOr ? 'ଆରମ୍ଭ ତାରିଖ' : 'Available From'}
                  </label>
                  <input
                    type="date"
                    value={availFrom}
                    min={getTodayIso()}
                    onChange={(e) => setAvailFrom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-950 font-mono-tabular min-h-[44px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-700 block">
                    {isOr ? 'ଶେଷ ତାରିଖ' : 'Available Until'}
                  </label>
                  <input
                    type="date"
                    value={availTo}
                    min={availFrom}
                    onChange={(e) => setAvailTo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-950 font-mono-tabular min-h-[44px]"
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* MODE: MACHINE */}
        {mode === 'machine' && (
          <>
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                {isOr ? '୧. ଯନ୍ତ୍ରର ପ୍ରକାର ବାଛନ୍ତୁ' : '1. Select Machine Type'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {EQUIP_CATS.map((c) => {
                  const selected = machineCat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setMachineCat(c.id)}
                      className={`app-tactile rounded-2xl border px-2.5 py-2.5 text-xs font-extrabold text-center cursor-pointer min-h-[46px] ${
                        selected
                          ? 'bg-emerald-900 text-white border-emerald-950 shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-600'
                      }`}
                    >
                      {isOr ? c.or : c.en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700 block">
                {isOr ? 'ଯନ୍ତ୍ରର ନାମ ଓ ମଡେଲ୍' : 'Equipment Model & Name'}
              </label>
              <input
                type="text"
                value={machineTitle}
                onChange={(e) => setMachineTitle(e.target.value)}
                placeholder={
                  isOr ? 'ଯଥା: Swaraj 744 FE Tractor + Rotavator' : 'e.g. Swaraj 744 FE + Rotavator'
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {isOr ? 'ଘଣ୍ଟା ପ୍ରତି ଭଡ଼ା' : 'Hourly Rate'}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setHourlyRate((r) => Math.max(150, r - 50))}
                    className="app-tactile w-9 h-9 rounded-xl bg-white border border-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-base font-extrabold font-mono-tabular text-emerald-900">
                    ₹{hourlyRate}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHourlyRate((r) => Math.min(10000, r + 50))}
                    className="app-tactile w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {isOr ? 'ପୂରା ଦିନ ଭଡ଼ା' : 'Full-Day Rate'}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDailyRate((r) => Math.max(500, r - 250))}
                    className="app-tactile w-9 h-9 rounded-xl bg-white border border-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-base font-extrabold font-mono-tabular text-emerald-900">
                    ₹{dailyRate}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDailyRate((r) => Math.min(50000, r + 250))}
                    className="app-tactile w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <input
              type="text"
              value={specs}
              onChange={(e) => setSpecs(e.target.value)}
              placeholder={
                isOr
                  ? 'ବିଶେଷତା (ଯଥା: ୫୦ HP · ଡ୍ରାଇଭର ଓ ଡିଜେଲ ସହିତ)...'
                  : 'Specs (e.g. 50 HP · Driver & diesel included)...'
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 min-h-[46px]"
            />
          </>
        )}

        {/* GEO-FENCE LOCATION & SERVICE RADIUS */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-800" />
              {isOr ? 'ସ୍ଥାନ ଓ ଜିଓ-ଫେନ୍ସ ପରିସର' : 'Location & Geo-Fence Radius'}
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
              <span>{isOr ? 'GPS' : 'GPS'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={village}
              onChange={(e) => {
                setVillage(e.target.value);
                const coords = resolveVillageCoords(e.target.value);
                setLatitude(coords.latitude);
                setLongitude(coords.longitude);
              }}
              placeholder={isOr ? 'ଗ୍ରାମ / ସ୍ଥାନ' : 'Village / Location'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 min-h-[42px]"
            />
            <select
              aria-label={isOr ? 'ଗ୍ରାମ ବାଛନ୍ତୁ' : 'Pick village hub'}
              defaultValue=""
              onChange={(e) => {
                const found = ODISHA_VILLAGE_PRESETS.find((v) => v.id === e.target.value);
                if (!found) return;
                setVillage(isOr ? found.nameOr : found.nameEn);
                setLatitude(found.latitude);
                setLongitude(found.longitude);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 min-h-[42px]"
            >
              <option value="" disabled>
                {isOr ? 'ଗ୍ରାମ ବାଛନ୍ତୁ...' : 'Select village hub...'}
              </option>
              {ODISHA_VILLAGE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {isOr ? p.nameOr : p.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>{isOr ? 'ଦୃଶ୍ୟମାନ ପରିସର (Radius)' : 'Priority Geo-Fence Radius'}</span>
              <span className="font-mono-tabular font-extrabold text-emerald-900">
                {operatingRadiusKm} km
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {OPERATING_RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setOperatingRadiusKm(km)}
                  className={`app-tactile px-2.5 py-1 rounded-lg border text-xs font-extrabold font-mono-tabular cursor-pointer min-h-[34px] ${
                    operatingRadiusKm === km
                      ? 'bg-emerald-900 text-white border-emerald-950'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode !== 'machine' && (
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              isOr
                ? 'ଅତିରିକ୍ତ ସୂଚନା (ଯଥା: ସକାଳ ୭ଟା, ଜଳଖିଆ ଓ ନଗଦ ଟଙ୍କା)...'
                : 'Short note (e.g. 7 AM start · Same-day cash/UPI)...'
            }
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 min-h-[46px]"
          />
        )}

        <button
          type="submit"
          className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/20 cursor-pointer min-h-[54px]"
        >
          <Sprout className="w-5 h-5 shrink-0" />
          <span>
            {mode === 'job'
              ? isOr
                ? 'କାମ ପ୍ରକାଶ କରନ୍ତୁ'
                : 'Publish Geo-Fenced Job'
              : mode === 'availability'
              ? isOr
                ? 'ଉପଲବ୍ଧତା ପ୍ରକାଶ କରନ୍ତୁ'
                : 'Publish Availability'
              : isOr
              ? 'ଯନ୍ତ୍ରପାତି ତାଲିକାଭୁକ୍ତ କରନ୍ତୁ'
              : 'Publish Equipment Listing'}
          </span>
        </button>
      </form>
    </div>
  );
}
