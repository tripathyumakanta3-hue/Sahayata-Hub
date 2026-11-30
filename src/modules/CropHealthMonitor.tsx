import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  Plus,
  Repeat,
  RotateCcw,
  Sprout,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types';
import { CROP_OPTIONS, type CropType } from '../utils/fertilizer';
import {
  analyzeRecurringPatterns,
  getDefaultCropHealthStore,
  getTodayDateKey,
  type CropHealthStore,
  type DiseaseLogEntry,
  type FarmPlot,
  type HealthSeverity,
  type LogStatus,
} from '../utils/cropHealthStorage';
import { ReadAloudButton } from '../components/ReadAloudButton';

interface CropHealthMonitorProps {
  lang: Language;
  store: CropHealthStore;
  onUpdateStore: (next: CropHealthStore) => void;
}

const COMMON_DISEASES = [
  'Rice Blast (Leaf Blast)',
  'Brown Spot',
  'Bacterial Leaf Blight',
  'Sheath Blight',
  'False Smut',
  'Early Blight',
  'Powdery Mildew',
  'Leaf Curl Virus',
  'Healthy Crop Check',
];

export function CropHealthMonitor({
  lang,
  store,
  onUpdateStore,
}: CropHealthMonitorProps) {
  const isOr = lang === 'or';

  const [selectedPlotId, setSelectedPlotId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LogStatus | 'healthy'>('all');

  // Add Plot toggle & form
  const [showAddPlot, setShowAddPlot] = useState(false);
  const [newPlotName, setNewPlotName] = useState('');
  const [newPlotArea, setNewPlotArea] = useState('1.5');
  const [newPlotCrop, setNewPlotCrop] = useState<CropType>('paddy');

  // Add Disease Observation form
  const [logPlotId, setLogPlotId] = useState<string>(() => store.plots[0]?.id ?? '');
  const [logDate, setLogDate] = useState<string>(() => getTodayDateKey());
  const [logDiseaseName, setLogDiseaseName] = useState('');
  const [logSeverity, setLogSeverity] = useState<HealthSeverity>('moderate');
  const [logStatus, setLogStatus] = useState<LogStatus>('active');
  const [logTreatment, setLogTreatment] = useState('');
  const [logNotes, setLogNotes] = useState('');

  const plotMap = useMemo(
    () => new Map(store.plots.map((p) => [p.id, p])),
    [store.plots]
  );

  const visibleLogs = useMemo(() => {
    let list = store.logs;
    if (selectedPlotId !== 'all') {
      list = list.filter((l) => l.plotId === selectedPlotId);
    }
    if (statusFilter === 'healthy') {
      list = list.filter((l) => l.severity === 'healthy');
    } else if (statusFilter !== 'all') {
      list = list.filter((l) => l.status === statusFilter && l.severity !== 'healthy');
    }
    return [...list].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.createdAt - a.createdAt;
    });
  }, [store.logs, selectedPlotId, statusFilter]);

  const scopeLogs = useMemo(
    () =>
      selectedPlotId === 'all'
        ? store.logs
        : store.logs.filter((l) => l.plotId === selectedPlotId),
    [store.logs, selectedPlotId]
  );

  const recurringPatterns = useMemo(
    () => analyzeRecurringPatterns(scopeLogs, store.plots),
    [scopeLogs, store.plots]
  );

  const metrics = useMemo(() => {
    const activeCount = scopeLogs.filter(
      (l) => l.severity !== 'healthy' && l.status === 'active'
    ).length;
    const healthyCount = scopeLogs.filter((l) => l.severity === 'healthy').length;
    const recoveredCount = scopeLogs.filter(
      (l) => l.severity !== 'healthy' && l.status === 'recovered'
    ).length;
    return {
      total: scopeLogs.length,
      activeCount,
      healthyCount,
      recoveredCount,
      recurringCount: recurringPatterns.length,
    };
  }, [scopeLogs, recurringPatterns]);

  const handleAddPlot = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlotName.trim();
    if (!trimmed) return;
    const newPlot: FarmPlot = {
      id: `plot-${Date.now()}`,
      name: trimmed,
      areaAcres: Math.max(0.1, Number(newPlotArea) || 1),
      crop: newPlotCrop,
      createdAt: Date.now(),
    };
    const nextStore: CropHealthStore = {
      ...store,
      plots: [...store.plots, newPlot],
    };
    onUpdateStore(nextStore);
    setSelectedPlotId(newPlot.id);
    setLogPlotId(newPlot.id);
    setNewPlotName('');
    setShowAddPlot(false);
  };

  const handleDeletePlot = (plotId: string) => {
    if (store.plots.length <= 1) return;
    const nextPlots = store.plots.filter((p) => p.id !== plotId);
    const nextLogs = store.logs.filter((l) => l.plotId !== plotId);
    onUpdateStore({ plots: nextPlots, logs: nextLogs });
    if (selectedPlotId === plotId) setSelectedPlotId('all');
    if (logPlotId === plotId) setLogPlotId(nextPlots[0]?.id ?? '');
  };

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPlotId = logPlotId || store.plots[0]?.id;
    const trimmedDisease = logDiseaseName.trim();
    if (!targetPlotId || !trimmedDisease) return;

    const plot = plotMap.get(targetPlotId);
    const isHealthyEntry =
      logSeverity === 'healthy' ||
      trimmedDisease.toLowerCase().includes('healthy') ||
      trimmedDisease.includes('ସୁସ୍ଥ');

    const newEntry: DiseaseLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      plotId: targetPlotId,
      date: logDate || getTodayDateKey(),
      crop: plot?.crop ?? 'paddy',
      diseaseName: trimmedDisease,
      severity: isHealthyEntry ? 'healthy' : logSeverity,
      status: isHealthyEntry ? 'recovered' : logStatus,
      treatmentUsed: logTreatment.trim(),
      notes: logNotes.trim(),
      source: 'manual',
      createdAt: Date.now(),
    };

    onUpdateStore({
      ...store,
      logs: [newEntry, ...store.logs],
    });
    setLogDiseaseName('');
    setLogTreatment('');
    setLogNotes('');
    setStatusFilter('all');
    if (selectedPlotId !== 'all' && selectedPlotId !== targetPlotId) {
      setSelectedPlotId(targetPlotId);
    }
  };

  const handleUpdateLogStatus = (logId: string, nextStatus: LogStatus) => {
    onUpdateStore({
      ...store,
      logs: store.logs.map((l) => (l.id === logId ? { ...l, status: nextStatus } : l)),
    });
  };

  const handleDeleteLog = (logId: string) => {
    onUpdateStore({
      ...store,
      logs: store.logs.filter((l) => l.id !== logId),
    });
  };

  const handleResetDemo = () => {
    const fresh = getDefaultCropHealthStore();
    onUpdateStore(fresh);
    setSelectedPlotId('all');
    setLogPlotId(fresh.plots[0]?.id ?? '');
    setStatusFilter('all');
  };

  const getCropName = (crop: CropType) => {
    const found = CROP_OPTIONS.find((c) => c.id === crop);
    if (!found) return crop;
    return isOr ? found.labelOr : found.labelEn;
  };

  const getSeverityMeta = (sev: HealthSeverity) => {
    switch (sev) {
      case 'healthy':
        return {
          label: isOr ? 'ସୁସ୍ଥ ଫସଲ' : 'Healthy',
          textClass: 'text-emerald-800',
          dotClass: 'bg-emerald-600',
        };
      case 'low':
        return {
          label: isOr ? 'ସାମାନ୍ୟ (Low)' : 'Low Severity',
          textClass: 'text-amber-800',
          dotClass: 'bg-amber-500',
        };
      case 'moderate':
        return {
          label: isOr ? 'ମଧ୍ୟମ (Moderate)' : 'Moderate Severity',
          textClass: 'text-orange-800',
          dotClass: 'bg-orange-500',
        };
      case 'high':
        return {
          label: isOr ? 'ଅଧିକ (High)' : 'High Severity',
          textClass: 'text-red-700',
          dotClass: 'bg-red-600',
        };
    }
  };

  const getStatusLabel = (st: LogStatus) => {
    if (st === 'active') return isOr ? 'ସକ୍ରିୟ ରୋଗ' : 'Active';
    if (st === 'treated') return isOr ? 'ଔଷଧ ଦିଆଯାଇଛି' : 'Treated';
    return isOr ? 'ସୁସ୍ଥ ହୋଇଛି' : 'Recovered';
  };

  const summarySpeechText = useMemo(() => {
    const scopeName =
      selectedPlotId === 'all'
        ? isOr
          ? 'ସମସ୍ତ ଚାଷ ଜମି'
          : 'All farm plots'
        : plotMap.get(selectedPlotId)?.name ?? '';

    if (isOr) {
      const base = `${scopeName} ପାଇଁ ମୋଟ ${metrics.total}ଟି ସ୍ୱାସ୍ଥ୍ୟ ରେକର୍ଡ ଅଛି। ବର୍ତ୍ତମାନ ${metrics.activeCount}ଟି ସକ୍ରିୟ ରୋଗ ଏବଂ ${metrics.recurringCount}ଟି ବାରମ୍ବାର ଦେଖାଯାଉଥିବା ରୋଗ ଚିହ୍ନଟ ହୋଇଛି।`;
      if (recurringPatterns.length > 0) {
        const top = recurringPatterns[0];
        return `${base} ସତର୍କତା: ${top.plotName} ରେ ${top.diseaseName} ${top.occurrences} ଥର ଦେଖାଯାଇଛି। ${top.adviceOr}`;
      }
      return base;
    }

    const base = `${scopeName}: ${metrics.total} total health records logged, ${metrics.activeCount} active disease cases, and ${metrics.recurringCount} recurring patterns detected.`;
    if (recurringPatterns.length > 0) {
      const top = recurringPatterns[0];
      return `${base} Recurring alert: ${top.diseaseName} appeared ${top.occurrences} times on ${top.plotName}. ${top.adviceEn}`;
    }
    return base;
  }, [selectedPlotId, plotMap, metrics, recurringPatterns, isOr]);

  return (
    <div className="space-y-6">
      {/* Top Overview & Plot Selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-6 h-6 text-emerald-800 shrink-0" />
              <span>
                {isOr
                  ? 'ଫସଲ ସ୍ୱାସ୍ଥ୍ୟ ନିରୀକ୍ଷଣ (Crop Health Monitor)'
                  : 'Crop Health Monitor & Plot Disease Timeline'}
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-3xl">
              {isOr
                ? 'ଆପଣଙ୍କ ପ୍ରତ୍ୟେକ ଚାଷ ଜମିର ରୋଗ ଇତିହାସ ସମୟକ୍ରମେ ଦେଖନ୍ତୁ, ବାରମ୍ବାର ଆସୁଥିବା ରୋଗର ଧାରା (Recurring Patterns) ଚିହ୍ନଟ କରନ୍ତୁ ଏବଂ ଅଫଲାଇନରେ ସଂରକ୍ଷଣ କରନ୍ତୁ।'
                : 'Track disease history plot by plot on a chronological timeline, automatically spot recurring outbreaks, and log treatments 100% offline.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ReadAloudButton text={summarySpeechText} lang={lang} />
            <button
              type="button"
              onClick={() => setShowAddPlot((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ନୂଆ ଜମି (Plot) ଯୋଡ଼ନ୍ତୁ' : 'Add Farm Plot'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ନମୁନା ଡାଟା' : 'Reset Demo'}</span>
            </button>
          </div>
        </div>

        {/* Inline Add Plot Form */}
        {showAddPlot && (
          <form
            onSubmit={handleAddPlot}
            className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                {isOr ? 'ଜମିର ନାମ (Plot Name)' : 'Plot Name / Location'}
              </label>
              <input
                type="text"
                required
                value={newPlotName}
                onChange={(e) => setNewPlotName(e.target.value)}
                placeholder={isOr ? 'ଯଥା: ପୂର୍ବ ଧାନ ଜମି (Plot D)' : 'e.g., East Paddy Field (Plot D)'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                {isOr ? 'ଫସଲ' : 'Primary Crop'}
              </label>
              <select
                value={newPlotCrop}
                onChange={(e) => setNewPlotCrop(e.target.value as CropType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[44px]"
              >
                {CROP_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isOr ? c.labelOr : c.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                {isOr ? 'ଏକର' : 'Area (Acres)'}
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={newPlotArea}
                onChange={(e) => setNewPlotArea(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
              >
                {isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Save Plot'}
              </button>
            </div>
          </form>
        )}

        {/* Plot Filter Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setSelectedPlotId('all')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
              selectedPlotId === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? `ସମସ୍ତ ଜମି (${store.plots.length})`
                : `All Farm Plots (${store.plots.length})`}
            </span>
          </button>

          {store.plots.map((plot) => {
            const plotActive = selectedPlotId === plot.id;
            const plotLogsCount = store.logs.filter((l) => l.plotId === plot.id).length;
            return (
              <div key={plot.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlotId(plot.id);
                    setLogPlotId(plot.id);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                    plotActive
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{plot.name}</span>
                  <span
                    className={`font-mono-tabular text-xs ${
                      plotActive ? 'text-emerald-200' : 'text-slate-500'
                    }`}
                  >
                    {plot.areaAcres} ac · {plotLogsCount}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-600">
              {isOr ? 'ମୋଟ ସ୍ୱାସ୍ଥ୍ୟ ରେକର୍ଡ' : 'Total Timeline Records'}
            </p>
            <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {metrics.total}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-600">
              {isOr ? 'ସକ୍ରିୟ ରୋଗ ମାମଲା' : 'Active Outbreaks'}
            </p>
            <p
              className={`text-2xl font-bold font-mono-tabular mt-1 ${
                metrics.activeCount > 0 ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {metrics.activeCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-600">
              {isOr ? 'ବାରମ୍ବାର ରୋଗ ଧାରା' : 'Recurring Patterns'}
            </p>
            <p
              className={`text-2xl font-bold font-mono-tabular mt-1 ${
                metrics.recurringCount > 0 ? 'text-amber-800' : 'text-emerald-800'
              }`}
            >
              {metrics.recurringCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-600">
              {isOr ? 'ସୁସ୍ଥ / ଉପଶମ' : 'Healthy & Recovered'}
            </p>
            <p className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-1">
              {metrics.healthyCount + metrics.recoveredCount}
            </p>
          </div>
        </div>
      </section>

      {/* Recurring Pattern Alerts Section */}
      {recurringPatterns.length > 0 && (
        <section
          aria-label="Recurring disease patterns"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Repeat className="w-5 h-5 text-amber-800 shrink-0" />
              <h3 className="text-lg font-bold text-amber-950">
                {isOr
                  ? 'ବାରମ୍ବାର ଦେଖାଯାଉଥିବା ରୋଗ ସତର୍କତା (Recurring Patterns Spotted)'
                  : 'Recurring Farm Health Patterns Spotted'}
              </h3>
            </div>
            <span className="text-xs font-mono-tabular font-bold text-amber-900">
              {recurringPatterns.length}{' '}
              {isOr ? 'ଟି ଧାରା ଚିହ୍ନଟ' : 'pattern(s) detected'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recurringPatterns.map((pat) => (
              <div
                key={pat.key}
                className="rounded-xl border border-amber-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-amber-900">
                      {pat.plotName} ·{' '}
                      <span className="font-mono-tabular">
                        {pat.occurrences} {isOr ? 'ଥର ଦେଖାଯାଇଛି' : 'occurrences'}
                      </span>
                      {pat.avgIntervalDays !== null && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-mono-tabular">
                            {isOr
                              ? `ହାରାହାରି ${pat.avgIntervalDays} ଦିନ ବ୍ୟବଧାନ`
                              : `~${pat.avgIntervalDays} days apart`}
                          </span>
                        </>
                      )}
                    </p>
                    <h4 className="text-base font-bold text-slate-900 mt-0.5">
                      {pat.diseaseName}
                    </h4>
                  </div>
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                </div>

                <p className="text-xs font-mono-tabular text-slate-500">
                  {isOr ? 'ତାରିଖ:' : 'Dates:'} {pat.dates.join(' → ')}
                </p>

                <p className="text-sm text-slate-800 leading-relaxed">
                  {isOr ? pat.adviceOr : pat.adviceEn}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main 2-Column Layout: Left = Chronological Timeline (7 cols), Right = Log Observation Form (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Timeline View */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {selectedPlotId === 'all'
                  ? isOr
                    ? 'ସମସ୍ତ ଜମିର ରୋଗ ସମୟରେଖା (Timeline)'
                    : 'Farm-Wide Disease Timeline'
                  : `${plotMap.get(selectedPlotId)?.name ?? ''} — ${
                      isOr ? 'ସମୟରେଖା' : 'Timeline'
                    }`}
              </h3>
              {selectedPlotId !== 'all' && store.plots.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeletePlot(selectedPlotId)}
                  className="text-xs font-semibold text-red-700 hover:underline mt-1 cursor-pointer"
                >
                  {isOr ? 'ଏହି ଜମି ଓ ତଥ୍ୟ ହଟାନ୍ତୁ' : 'Delete this plot & its logs'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: isOr ? 'ସବୁ' : 'All' },
                  { id: 'active', label: isOr ? 'ସକ୍ରିୟ' : 'Active' },
                  { id: 'treated', label: isOr ? 'ଚିକିତ୍ସିତ' : 'Treated' },
                  { id: 'recovered', label: isOr ? 'ସୁସ୍ଥ' : 'Recovered' },
                  { id: 'healthy', label: isOr ? 'ନିରୋଗ' : 'Healthy' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer min-h-[36px] ${
                    statusFilter === f.id
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {visibleLogs.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Sprout className="w-10 h-10 text-emerald-700 mx-auto" />
              <p className="text-base font-semibold text-slate-900">
                {isOr ? 'ଏହି ଫିଲ୍ଟରରେ କୌଣସି ରେକର୍ଡ ନାହିଁ' : 'No timeline records match this filter'}
              </p>
              <p className="text-sm text-slate-600 max-w-sm mx-auto">
                {isOr
                  ? 'ଡାହାଣ ପଟ ଫର୍ମରୁ ନୂଆ ତଥ୍ୟ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା ରୋଗ ଡାକ୍ତରରୁ ସିଧାସଳଖ ସେଭ୍ କରନ୍ତୁ।'
                  : 'Add an observation using the form on the right, or save a diagnosis directly from the Disease Doctor tab.'}
              </p>
            </div>
          ) : (
            <div className="relative pl-6 space-y-5">
              {/* Continuous vertical timeline rail */}
              <div
                aria-hidden="true"
                className="absolute left-[9px] top-2 bottom-2 w-0.5 bg-slate-200"
              />

              {visibleLogs.map((entry) => {
                const sevMeta = getSeverityMeta(entry.severity);
                const plotName = plotMap.get(entry.plotId)?.name ?? entry.plotId;
                const isRecurringMatch = recurringPatterns.some(
                  (p) =>
                    p.plotId === entry.plotId &&
                    entry.severity !== 'healthy' &&
                    p.dates.includes(entry.date)
                );

                return (
                  <article
                    key={entry.id}
                    className="relative rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-3"
                  >
                    {/* Timeline node dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[22px] top-5 w-3.5 h-3.5 rounded-full ring-4 ring-white ${sevMeta.dotClass}`}
                    />

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-900">
                            <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                            {entry.date}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>{plotName}</span>
                          <span className="text-slate-300">·</span>
                          <span>{getCropName(entry.crop)}</span>
                        </div>

                        <h4 className="text-base sm:text-lg font-bold text-slate-900 flex flex-wrap items-center gap-2">
                          <span>{entry.diseaseName}</span>
                          {isRecurringMatch && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
                              <Repeat className="w-3.5 h-3.5 shrink-0" />
                              {isOr ? 'ବାରମ୍ବାର' : 'Recurring'}
                            </span>
                          )}
                        </h4>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                          <span className={sevMeta.textClass}>{sevMeta.label}</span>
                          {entry.confidencePercent !== undefined && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono-tabular text-slate-600">
                                {isOr ? 'AI ନିଶ୍ଚିତତା:' : 'AI Confidence:'} {entry.confidencePercent}%
                              </span>
                            </>
                          )}
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">
                            {entry.source === 'ai_scan'
                              ? isOr
                                ? 'AI ସ୍କାନ୍'
                                : 'AI Leaf Scan'
                              : isOr
                              ? 'କ୍ଷେତ୍ର ଟିପ୍ପଣୀ'
                              : 'Field Log'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteLog(entry.id)}
                        aria-label={`Delete log ${entry.diseaseName}`}
                        className="p-2 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {entry.treatmentUsed && (
                      <p className="text-sm text-slate-800">
                        <strong className="text-slate-900">
                          {isOr ? 'ଉପଚାର / ସିଞ୍ଚନ:' : 'Treatment:'}{' '}
                        </strong>
                        {entry.treatmentUsed}
                      </p>
                    )}

                    {entry.notes && (
                      <p className="text-sm text-slate-600 leading-relaxed">{entry.notes}</p>
                    )}

                    {/* Quick status progression controls for disease entries */}
                    {entry.severity !== 'healthy' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                        <span className="text-xs font-semibold text-slate-600 mr-1">
                          {isOr ? 'ଅବସ୍ଥା:' : 'Status:'}
                        </span>
                        {(['active', 'treated', 'recovered'] as LogStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleUpdateLogStatus(entry.id, st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer min-h-[34px] ${
                              entry.status === st
                                ? st === 'recovered'
                                  ? 'bg-emerald-800 text-white border-emerald-900'
                                  : st === 'treated'
                                  ? 'bg-amber-700 text-white border-amber-800'
                                  : 'bg-red-700 text-white border-red-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {getStatusLabel(st)}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: Log New Field Observation Form */}
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isOr ? 'ନୂଆ ଫସଲ ସ୍ୱାସ୍ଥ୍ୟ ରେକର୍ଡ ଯୋଡ଼ନ୍ତୁ' : 'Log New Field Observation'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଯେକୌଣସି ଜମିରେ ରୋଗ ଲକ୍ଷଣ, ସିଞ୍ଚନ କିମ୍ବା ସୁସ୍ଥ ଯାଞ୍ଚ ତଥ୍ୟ ଅଫଲାଇନରେ ଲେଖି ରଖନ୍ତୁ।'
                : 'Record disease symptoms, sprays applied, or healthy inspections for any plot.'}
            </p>
          </div>

          <form onSubmit={handleAddLog} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଜମି ବାଛନ୍ତୁ (Plot)' : 'Select Farm Plot'}
                </label>
                <select
                  value={logPlotId || store.plots[0]?.id || ''}
                  onChange={(e) => setLogPlotId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 min-h-[46px]"
                >
                  {store.plots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.areaAcres} ac)
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'ରୋଗର ନାମ କିମ୍ବା ସୁସ୍ଥ ଯାଞ୍ଚ' : 'Disease Name or Checkup'}
                </label>
                <input
                  type="text"
                  required
                  list="krishi-common-diseases"
                  value={logDiseaseName}
                  onChange={(e) => setLogDiseaseName(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: Rice Blast, Brown Spot' : 'e.g., Rice Blast, Brown Spot'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[46px]"
                />
                <datalist id="krishi-common-diseases">
                  {COMMON_DISEASES.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'ତାରିଖ' : 'Observation Date'}
                </label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular text-slate-900 min-h-[46px]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'ତୀବ୍ରତା (Severity)' : 'Severity'}
                </label>
                <select
                  value={logSeverity}
                  onChange={(e) => setLogSeverity(e.target.value as HealthSeverity)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[46px]"
                >
                  <option value="healthy">{isOr ? 'ସୁସ୍ଥ ଫସଲ' : 'Healthy'}</option>
                  <option value="low">{isOr ? 'ସାମାନ୍ୟ (Low)' : 'Low'}</option>
                  <option value="moderate">{isOr ? 'ମଧ୍ୟମ (Moderate)' : 'Moderate'}</option>
                  <option value="high">{isOr ? 'ଅଧିକ (High)' : 'High'}</option>
                </select>
              </div>

              {logSeverity !== 'healthy' && (
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    {isOr ? 'ବର୍ତ୍ତମାନ ଅବସ୍ଥା' : 'Current Status'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['active', 'treated', 'recovered'] as LogStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setLogStatus(st)}
                        className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer min-h-[40px] ${
                          logStatus === st
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : 'bg-slate-50 text-slate-700 border-slate-300'
                        }`}
                      >
                        {getStatusLabel(st)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'ପ୍ରୟୋଗ ହୋଇଥିବା ଔଷଧ / ଉପଚାର (ବୈକଳ୍ପିକ)' : 'Treatment / Spray Applied (Optional)'}
                </label>
                <input
                  type="text"
                  value={logTreatment}
                  onChange={(e) => setLogTreatment(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯଥା: Tricyclazole 0.6g/L କିମ୍ବା ନିମ୍ବ ତେଲ'
                      : 'e.g., Tricyclazole 0.6g/L or Neem Oil spray'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[46px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {isOr ? 'କ୍ଷେତ୍ର ଟିପ୍ପଣୀ (ବୈକଳ୍ପିକ)' : 'Field Notes (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ପାଣିପାଗ, ପତ୍ର ଲକ୍ଷଣ କିମ୍ବା ଜଳ ନିଷ୍କାସନ ବିଷୟରେ ଲେଖନ୍ତୁ...'
                      : 'Weather conditions, growth stage, or spread pattern...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3.5 text-base font-semibold hover:bg-emerald-900 transition-colors cursor-pointer min-h-[50px]"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{isOr ? 'ସମୟରେଖାରେ ସେଭ୍ କରନ୍ତୁ' : 'Save to Plot Timeline'}</span>
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
