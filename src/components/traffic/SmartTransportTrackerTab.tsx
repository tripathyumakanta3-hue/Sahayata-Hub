import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  School,
  Bell,
  BellOff,
  Clock,
  Users,
  Plus,
  Trash2,
  MapPin,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import type {
  Language,
  TrafficArrivalStatus,
  TrafficBusRoute,
  TrafficBusType,
  TrafficCrowdLevel,
} from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

interface SmartTransportTrackerTabProps {
  lang: Language;
  routes: TrafficBusRoute[];
  onSaveRoute: (route: TrafficBusRoute) => void;
  onDeleteRoute: (id: string) => void;
}

const SCHOOL_ZONE_RADIUS_M = 500;

function arrivalStatusLabel(status: TrafficArrivalStatus, isOr: boolean): string {
  if (!isOr) {
    return status === 'ON_TIME' ? 'On Time' : status === 'DELAYED' ? 'Delayed' : 'Crowded';
  }
  return status === 'ON_TIME' ? 'ସମୟରେ' : status === 'DELAYED' ? 'ବିଳମ୍ବିତ' : 'ଅଧିକ ଭିଡ଼';
}

function arrivalStatusClass(status: TrafficArrivalStatus): string {
  if (status === 'ON_TIME') return 'text-emerald-700 font-bold';
  if (status === 'DELAYED') return 'text-amber-700 font-bold';
  return 'text-rose-700 font-bold';
}

function crowdLabel(level: TrafficCrowdLevel, isOr: boolean): string {
  if (!isOr) {
    return level === 'LOW' ? 'Low Crowd' : level === 'MEDIUM' ? 'Medium Crowd' : 'Full';
  }
  return level === 'LOW' ? 'କମ୍ ଭିଡ଼' : level === 'MEDIUM' ? 'ମଧ୍ୟମ ଭିଡ଼' : 'ପୂର୍ଣ୍ଣ (Full)';
}

function crowdBarConfig(level: TrafficCrowdLevel): { width: string; color: string; text: string } {
  if (level === 'LOW') return { width: '30%', color: 'bg-emerald-500', text: 'text-emerald-700' };
  if (level === 'MEDIUM') return { width: '65%', color: 'bg-amber-500', text: 'text-amber-700' };
  return { width: '98%', color: 'bg-rose-500', text: 'text-rose-700' };
}

export function SmartTransportTrackerTab({
  lang,
  routes,
  onSaveRoute,
  onDeleteRoute,
}: SmartTransportTrackerTabProps) {
  const isOr = lang === 'or';

  const [filterType, setFilterType] = useState<'ALL' | TrafficBusType>('ALL');
  const [schoolZoneAlertEnabled, setSchoolZoneAlertEnabled] = useState(true);
  const [zoneTransitionLog, setZoneTransitionLog] = useState<string | null>(null);
  const prevInZoneIdsRef = useRef<Set<string>>(new Set());

  // Add Custom Route Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [busType, setBusType] = useState<TrafficBusType>('PUBLIC_BUS');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [nextStop, setNextStop] = useState('');
  const [scheduledTime, setScheduledTime] = useState('08:30 AM · Every 15 min');
  const [etaMinutes, setEtaMinutes] = useState(8);
  const [schoolZoneName, setSchoolZoneName] = useState('');

  const schoolBuses = useMemo(
    () => routes.filter((r) => r.busType === 'SCHOOL_BUS'),
    [routes]
  );

  const busesInsideSchoolZone = useMemo(
    () =>
      schoolBuses.filter(
        (b) =>
          typeof b.distanceToSchoolZoneM === 'number' &&
          b.distanceToSchoolZoneM <= SCHOOL_ZONE_RADIUS_M
      ),
    [schoolBuses]
  );

  // Detect ENTER / EXIT transitions across the 500m Safe School Zone boundary
  useEffect(() => {
    const currentInZone = new Set(busesInsideSchoolZone.map((b) => b.id));
    const prevInZone = prevInZoneIdsRef.current;

    if (schoolZoneAlertEnabled && prevInZone.size > 0) {
      for (const bus of schoolBuses) {
        const wasIn = prevInZone.has(bus.id);
        const nowIn = currentInZone.has(bus.id);
        if (!wasIn && nowIn) {
          setZoneTransitionLog(
            isOr
              ? `ପ୍ରବେଶ ସତର୍କତା: ${bus.routeCode} (${bus.routeName}) ୫୦୦ମି. ସ୍କୁଲ୍ ଜୋନ୍‌ରେ ପ୍ରବେଶ କରିଛି — ଗତି ସୀମା ୨୦ କି.ମି./ଘଣ୍ଟା ରଖନ୍ତୁ।`
              : `ENTERED 500m ZONE: ${bus.routeCode} (${bus.routeName}) entered ${bus.schoolZoneName || 'School Zone'} — Enforce 20 km/h speed limit.`
          );
        } else if (wasIn && !nowIn) {
          setZoneTransitionLog(
            isOr
              ? `ପ୍ରସ୍ଥାନ ସୂଚନା: ${bus.routeCode} (${bus.routeName}) ୫୦୦ମି. ସ୍କୁଲ୍ ଜୋନ୍ ଅତିକ୍ରମ କରିଛି।`
              : `EXITED 500m ZONE: ${bus.routeCode} (${bus.routeName}) safely cleared ${bus.schoolZoneName || 'School Zone'}.`
          );
        }
      }
    }

    prevInZoneIdsRef.current = currentInZone;
  }, [busesInsideSchoolZone, schoolBuses, schoolZoneAlertEnabled, isOr]);

  const filteredRoutes = useMemo(() => {
    if (filterType === 'ALL') return routes;
    return routes.filter((r) => r.busType === filterType);
  }, [routes, filterType]);

  const schoolZoneAlertVoiceText = useMemo(() => {
    if (busesInsideSchoolZone.length === 0) {
      return isOr
        ? 'ବର୍ତ୍ତମାନ କୌଣସି ସ୍କୁଲ୍ ବସ୍ ୫୦୦ ମିଟର ସ୍କୁଲ୍ ଜୋନ୍ ଭିତରେ ନାହିଁ।'
        : 'All monitored school buses are currently outside the 500 meter school zone.';
    }
    const primary = busesInsideSchoolZone[0];
    return isOr
      ? `ସୁରକ୍ଷିତ ସ୍କୁଲ୍ ଜୋନ୍ ସତର୍କତା! ${primary.routeCode} ବସ୍ ${primary.schoolZoneName || 'ବିଦ୍ୟାଳୟ ଅଞ୍ଚଳ'} ଠାରୁ ${primary.distanceToSchoolZoneM} ମିଟର ଦୂରରେ ଅଛି। ଦୟାକରି ଗତି ୨୦ କିଲୋମିଟର ପ୍ରତି ଘଣ୍ଟା ମଧ୍ୟରେ ରଖନ୍ତୁ।`
      : `Safe School Zone Alert! School bus ${primary.routeCode} is ${primary.distanceToSchoolZoneM} meters from ${primary.schoolZoneName || 'the school zone'}. Drivers must obey the 20 kilometers per hour speed limit. Parents notified.`;
  }, [busesInsideSchoolZone, isOr]);

  const handleCycleCrowd = (route: TrafficBusRoute) => {
    const order: TrafficCrowdLevel[] = ['LOW', 'MEDIUM', 'FULL'];
    const nextCrowd = order[(order.indexOf(route.crowdLevel) + 1) % order.length];
    const seats = nextCrowd === 'LOW' ? 24 : nextCrowd === 'MEDIUM' ? 10 : 0;
    const nextArrival: TrafficArrivalStatus =
      nextCrowd === 'FULL'
        ? 'CROWDED'
        : route.arrivalStatus === 'CROWDED'
        ? 'ON_TIME'
        : route.arrivalStatus;

    onSaveRoute({
      ...route,
      crowdLevel: nextCrowd,
      seatsAvailable: seats,
      arrivalStatus: nextArrival,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCycleStatus = (route: TrafficBusRoute) => {
    const order: TrafficArrivalStatus[] = ['ON_TIME', 'DELAYED', 'CROWDED'];
    const nextStatus = order[(order.indexOf(route.arrivalStatus) + 1) % order.length];
    onSaveRoute({
      ...route,
      arrivalStatus: nextStatus,
      etaMinutes: nextStatus === 'DELAYED' ? Math.min(45, route.etaMinutes + 6) : Math.max(2, route.etaMinutes - 2),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateSchoolDistance = (route: TrafficBusRoute, distanceM: number) => {
    onSaveRoute({
      ...route,
      distanceToSchoolZoneM: distanceM,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCreateRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeCode.trim() || !routeName.trim()) return;
    const newRoute: TrafficBusRoute = {
      id: `route-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      routeCode: routeCode.trim().toUpperCase().slice(0, 24),
      routeName: routeName.trim().slice(0, 120),
      busType,
      origin: origin.trim() || 'City Terminal',
      destination: destination.trim() || 'Main Square',
      nextStop: nextStop.trim() || origin.trim() || 'Next Stop',
      scheduledTime: scheduledTime.trim() || '08:00 AM',
      etaMinutes: Math.max(1, Math.min(180, Number(etaMinutes) || 8)),
      arrivalStatus: 'ON_TIME',
      crowdLevel: 'LOW',
      seatsAvailable: 22,
      schoolZoneName:
        busType === 'SCHOOL_BUS'
          ? schoolZoneName.trim() || `${destination.trim() || 'Local'} School Zone`
          : undefined,
      distanceToSchoolZoneM: busType === 'SCHOOL_BUS' ? 420 : undefined,
      updatedAt: new Date().toISOString(),
    };
    onSaveRoute(newRoute);
    setRouteCode('');
    setRouteName('');
    setOrigin('');
    setDestination('');
    setNextStop('');
    setSchoolZoneName('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Safe School Zone Alert Control Panel */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-stone-900 flex items-center gap-2">
              <School className="w-5 h-5 text-amber-600" />
              {isOr
                ? 'ସୁରକ୍ଷିତ ସ୍କୁଲ୍ ଜୋନ୍ ସତର୍କତା (୫୦୦ମି. · ୨୦ କି.ମି./ଘଣ୍ଟା)'
                : 'Safe School Zone Alert (500m · 20 km/h Limit)'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              {isOr
                ? 'ସ୍କୁଲ୍ ବସ୍ ୫୦୦ ମିଟର ବିଦ୍ୟାଳୟ ଅଞ୍ଚଳରେ ପ୍ରବେଶ କିମ୍ବା ପ୍ରସ୍ଥାନ କଲେ ଚାଳକ ଓ ଅଭିଭାବକଙ୍କୁ ସୂଚନା ଦିଏ'
                : 'Notifies drivers and parents when a school bus enters or exits a 500-meter school zone.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSchoolZoneAlertEnabled((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                schoolZoneAlertEnabled
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-stone-100 text-stone-700 border border-stone-300 hover:bg-stone-200'
              }`}
            >
              {schoolZoneAlertEnabled ? (
                <Bell className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4" />
              )}
              {schoolZoneAlertEnabled
                ? isOr
                  ? 'ସ୍କୁଲ୍ ଜୋନ୍ ଆଲର୍ଟ ON'
                  : 'School Zone Alert ON'
                : isOr
                ? 'ସ୍କୁଲ୍ ଜୋନ୍ ଆଲର୍ଟ OFF'
                : 'School Zone Alert OFF'}
            </button>
          </div>
        </div>

        {/* Active 500m Zone Banner */}
        {schoolZoneAlertEnabled && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              busesInsideSchoolZone.length > 0
                ? 'bg-amber-50 border-amber-300'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-lg flex flex-col items-center justify-center shrink-0 font-mono-tabular font-extrabold ${
                    busesInsideSchoolZone.length > 0
                      ? 'bg-amber-600 text-white'
                      : 'bg-emerald-700 text-white'
                  }`}
                >
                  <span className="text-sm leading-none">20</span>
                  <span className="text-[9px] leading-none mt-0.5">km/h</span>
                </div>

                <div>
                  <div className="text-xs sm:text-sm font-bold text-stone-900">
                    {busesInsideSchoolZone.length > 0
                      ? isOr
                        ? `${busesInsideSchoolZone.length}ଟି ସ୍କୁଲ୍ ବସ୍ ୫୦୦ମି. ସ୍କୁଲ୍ ଜୋନ୍ ଭିତରେ ଅଛି — ୨୦ କି.ମି./ଘଣ୍ଟା ଗତି ରଖନ୍ତୁ`
                        : `${busesInsideSchoolZone.length} School ${busesInsideSchoolZone.length === 1 ? 'Bus' : 'Buses'} Inside 500m School Zone — Enforce 20 km/h Speed Limit`
                      : isOr
                      ? 'ସମସ୍ତ ସ୍କୁଲ୍ ବସ୍ ବର୍ତ୍ତମାନ ୫୦୦ମି. ଜୋନ୍ ବାହାରେ ଅଛନ୍ତି'
                      : 'All monitored school buses are currently outside the 500m school zone'}
                  </div>
                  <p className="text-xs text-stone-700 mt-0.5">
                    {busesInsideSchoolZone.length > 0
                      ? busesInsideSchoolZone
                          .map(
                            (b) =>
                              `${b.routeCode} (${b.schoolZoneName || b.destination} · ${b.distanceToSchoolZoneM}m)`
                          )
                          .join(' · ')
                      : isOr
                      ? 'ତଳେ ଥିବା ଦୂରତା ସ୍ଲାଇଡର୍ ବ୍ୟବହାର କରି ପ୍ରବେଶ/ପ୍ରସ୍ଥାନ ଆଲର୍ଟ ପରୀକ୍ଷା କରନ୍ତୁ।'
                      : 'Adjust any school bus distance slider below to test live 500m enter/exit notifications.'}
                  </p>
                </div>
              </div>

              <ReadAloudButton text={schoolZoneAlertVoiceText} lang={lang} />
            </div>

            {zoneTransitionLog && (
              <div className="text-xs font-semibold text-amber-950 bg-white/80 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{zoneTransitionLog}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Public Transport & School Bus Schedule Board */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', labelEn: 'All Routes', labelOr: 'ସମସ୍ତ ରୁଟ୍' },
                { id: 'PUBLIC_BUS', labelEn: 'Public Buses', labelOr: 'ସାଧାରଣ ବସ୍' },
                { id: 'SCHOOL_BUS', labelEn: 'School Buses', labelOr: 'ସ୍କୁଲ୍ ବସ୍' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  filterType === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {isOr ? tab.labelOr : tab.labelEn}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-emerald-700 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showAddForm
              ? isOr
                ? 'ବନ୍ଦ କରନ୍ତୁ'
                : 'Close Form'
              : isOr
              ? 'ନୂତନ ବସ୍ ରୁଟ୍ ଯୋଡ଼ନ୍ତୁ'
              : 'Add Bus Route'}
          </button>
        </div>

        {/* Add Custom Route Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateRoute}
            className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs sm:text-sm font-bold text-stone-900">
              {isOr ? 'ନୂତନ ପରିବହନ / ସ୍କୁଲ୍ ବସ୍ ରୁଟ୍ ସଂରକ୍ଷଣ କରନ୍ତୁ' : 'Save New Commuter or School Bus Route'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={routeCode}
                onChange={(e) => setRouteCode(e.target.value)}
                placeholder={isOr ? 'ରୁଟ୍ କୋଡ୍ (ଉଦା: MO-24)' : 'Route Code (e.g., MO-24)'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder={isOr ? 'ରୁଟ୍ ନାମ' : 'Route Name'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
              <select
                value={busType}
                onChange={(e) => setBusType(e.target.value as TrafficBusType)}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              >
                <option value="PUBLIC_BUS">{isOr ? 'ସାଧାରଣ ବସ୍' : 'Public Commuter Bus'}</option>
                <option value="SCHOOL_BUS">{isOr ? 'ସ୍କୁଲ୍ ବସ୍' : 'School Bus'}</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder={isOr ? 'ଆରମ୍ଭ ସ୍ଥାନ' : 'Origin'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={isOr ? 'ଗନ୍ତବ୍ୟ ସ୍ଥାନ' : 'Destination'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                value={nextStop}
                onChange={(e) => setNextStop(e.target.value)}
                placeholder={isOr ? 'ପରବର୍ତ୍ତୀ ଷ୍ଟପ୍' : 'Next Stop'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                placeholder={isOr ? 'ସମୟ ସୂଚୀ' : 'Schedule Timing'}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs text-stone-600 flex items-center gap-2">
                  <span>{isOr ? 'ETA (ମି.):' : 'ETA (min):'}</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={etaMinutes}
                    onChange={(e) => setEtaMinutes(Number(e.target.value) || 5)}
                    className="w-20 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono-tabular"
                  />
                </label>
                {busType === 'SCHOOL_BUS' && (
                  <input
                    type="text"
                    value={schoolZoneName}
                    onChange={(e) => setSchoolZoneName(e.target.value)}
                    placeholder={isOr ? 'ସ୍କୁଲ୍ ଜୋନ୍ ନାମ' : 'School Zone Name'}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs sm:text-sm"
                  />
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-bold hover:bg-slate-800 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isOr ? 'ରୁଟ୍ ସଂରକ୍ଷଣ କରନ୍ତୁ' : 'Save Route'}
              </button>
            </div>
          </form>
        )}

        {/* Schedule Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRoutes.map((route) => {
            const crowdStyle = crowdBarConfig(route.crowdLevel);
            const inSchoolZone =
              route.busType === 'SCHOOL_BUS' &&
              typeof route.distanceToSchoolZoneM === 'number' &&
              route.distanceToSchoolZoneM <= SCHOOL_ZONE_RADIUS_M;

            return (
              <article
                key={route.id}
                className={`border rounded-xl p-4 space-y-3 transition-colors ${
                  inSchoolZone && schoolZoneAlertEnabled
                    ? 'border-amber-400 bg-amber-50/30'
                    : 'border-stone-200 bg-white'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono-tabular font-extrabold text-slate-900">
                        {route.routeCode}
                      </span>
                      <span className="text-stone-300">·</span>
                      <span className="inline-flex items-center gap-1 text-stone-600 font-medium">
                        {route.busType === 'SCHOOL_BUS' ? (
                          <School className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Bus className="w-3.5 h-3.5 text-indigo-600" />
                        )}
                        {route.busType === 'SCHOOL_BUS'
                          ? isOr
                            ? 'ସ୍କୁଲ୍ ବସ୍'
                            : 'School Bus'
                          : isOr
                          ? 'ସାଧାରଣ ବସ୍'
                          : 'Public Bus'}
                      </span>
                      <span className="text-stone-300">·</span>
                      <span className={arrivalStatusClass(route.arrivalStatus)}>
                        {arrivalStatusLabel(route.arrivalStatus, isOr)}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-stone-900 mt-1">
                      {route.routeName}
                    </h3>
                    <div className="text-xs text-stone-600 mt-0.5">
                      {route.origin} → {route.destination}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteRoute(route.id)}
                    aria-label={isOr ? 'ରୁଟ୍ ହଟାନ୍ତୁ' : 'Delete route'}
                    className="p-2 text-stone-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Timing & Next Stop */}
                <div className="grid grid-cols-2 gap-2 bg-stone-50 border border-stone-200/70 rounded-lg p-2.5 text-xs">
                  <div>
                    <div className="text-stone-500 flex items-center gap-1 text-[11px]">
                      <MapPin className="w-3 h-3" />
                      {isOr ? 'ପରବର୍ତ୍ତୀ ଷ୍ଟପ୍' : 'Next Stop'}
                    </div>
                    <div className="font-semibold text-stone-900 truncate mt-0.5">
                      {route.nextStop}
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-500 flex items-center gap-1 text-[11px]">
                      <Clock className="w-3 h-3" />
                      {isOr ? 'ଆଗମନ ସମୟ' : 'Live ETA & Timing'}
                    </div>
                    <div className="font-mono-tabular font-bold text-stone-900 mt-0.5">
                      {route.etaMinutes} {isOr ? 'ମି.' : 'min'} ·{' '}
                      <span className="font-normal text-stone-600">{route.scheduledTime}</span>
                    </div>
                  </div>
                </div>

                {/* Live Crowd & Seat Availability Indicator */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600 inline-flex items-center gap-1 font-medium">
                      <Users className="w-3.5 h-3.5" />
                      {isOr ? 'ଭିଡ଼ ଓ ସିଟ୍ ଉପଲବ୍ଧତା:' : 'Crowd & Seat Availability:'}
                    </span>
                    <span className={`font-bold ${crowdStyle.text}`}>
                      {crowdLabel(route.crowdLevel, isOr)} ·{' '}
                      <span className="font-mono-tabular">
                        {route.seatsAvailable} {isOr ? 'ସିଟ୍' : 'seats'}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${crowdStyle.color}`}
                      style={{ width: crowdStyle.width }}
                    />
                  </div>
                </div>

                {/* Interactive School Zone 500m Distance Control for School Buses */}
                {route.busType === 'SCHOOL_BUS' && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-950 flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5 text-amber-700" />
                        {route.schoolZoneName || (isOr ? 'ସ୍କୁଲ୍ ଜୋନ୍' : 'School Zone')}
                      </span>
                      <span
                        className={`font-mono-tabular font-bold ${
                          inSchoolZone ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {route.distanceToSchoolZoneM ?? 600}m{' '}
                        {inSchoolZone
                          ? isOr
                            ? '· ୨୦ କି.ମି./ଘଣ୍ଟା ସୀମା!'
                            : '· 20 km/h ZONE'
                          : isOr
                          ? '· ବାହାରେ'
                          : '· Clear'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={1000}
                      step={50}
                      value={route.distanceToSchoolZoneM ?? 600}
                      onChange={(e) =>
                        handleUpdateSchoolDistance(route, Number(e.target.value))
                      }
                      aria-label={isOr ? 'ସ୍କୁଲ୍ ଜୋନ୍ ଦୂରତା' : 'Distance to school zone'}
                      className="w-full accent-amber-600 cursor-pointer"
                    />
                  </div>
                )}

                {/* Quick Live Telemetry Update Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => handleCycleStatus(route)}
                    className="px-3 py-1.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold cursor-pointer"
                  >
                    {isOr ? 'ସ୍ଥିତି ଅପଡେଟ୍' : 'Cycle Status'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleCrowd(route)}
                    className="px-3 py-1.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold cursor-pointer"
                  >
                    {isOr ? 'ଭିଡ଼ ସ୍ତର ବଦଳାନ୍ତୁ' : 'Update Crowd'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
