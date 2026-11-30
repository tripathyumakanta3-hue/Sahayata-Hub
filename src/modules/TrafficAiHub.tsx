import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Siren,
  Bus,
  ShieldCheck,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import type {
  Language,
  TrafficBusRoute,
  TrafficIncident,
  TrafficIncidentStatus,
} from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  loadLocalTrafficBusRoutes,
  loadLocalTrafficIncidents,
  saveLocalTrafficBusRoutes,
  saveLocalTrafficIncidents,
} from '../utils/trafficStore';
import {
  deleteTrafficBusRouteFromFirestore,
  deleteTrafficIncidentFromFirestore,
  saveTrafficBusRouteToFirestore,
  saveTrafficIncidentToFirestore,
  subscribeTrafficBusRoutes,
  subscribeTrafficIncidents,
  syncTrafficSeedBatchToFirestore,
  updateTrafficIncidentStatusInFirestore,
} from '../utils/trafficFirestoreService';
import { TrafficDensitySignalTab } from '../components/traffic/TrafficDensitySignalTab';
import { EmergencyCorridorTab } from '../components/traffic/EmergencyCorridorTab';
import { SmartTransportTrackerTab } from '../components/traffic/SmartTransportTrackerTab';
import { RoadSafetyCheckerTab } from '../components/traffic/RoadSafetyCheckerTab';

interface TrafficAiHubProps {
  lang: Language;
}

type TrafficSubTab = 'density' | 'corridor' | 'transport' | 'safety';

export function TrafficAiHub({ lang }: TrafficAiHubProps) {
  const isOr = lang === 'or';
  const { user, authReady, profileReady, isOnline, signingIn, signIn, signOut } =
    useFirebaseAuth();

  const [activeSubTab, setActiveSubTab] = useState<TrafficSubTab>('density');
  const [incidents, setIncidents] = useState<TrafficIncident[]>(() =>
    loadLocalTrafficIncidents()
  );
  const [busRoutes, setBusRoutes] = useState<TrafficBusRoute[]>(() =>
    loadLocalTrafficBusRoutes()
  );
  const [cloudFromCache, setCloudFromCache] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const seededUidRef = useRef<string | null>(null);

  // Real-time Firestore subscriptions when signed in; seamless localStorage offline fallback when signed out
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      seededUidRef.current = null;
      setCloudFromCache(false);
      setCloudSyncError(null);
      setIncidents(loadLocalTrafficIncidents());
      setBusRoutes(loadLocalTrafficBusRoutes());
      return;
    }

    if (!profileReady) return;

    const uid = user.uid;
    let latestCloudIncidents: TrafficIncident[] | null = null;
    let latestCloudRoutes: TrafficBusRoute[] | null = null;

    const maybeSeedCloudOnce = () => {
      if (seededUidRef.current === uid) return;
      if (latestCloudIncidents === null || latestCloudRoutes === null) return;
      seededUidRef.current = uid;
      if (latestCloudIncidents.length === 0 || latestCloudRoutes.length === 0) {
        const localInc = loadLocalTrafficIncidents();
        const localRoutes = loadLocalTrafficBusRoutes();
        void syncTrafficSeedBatchToFirestore(
          uid,
          latestCloudIncidents.length === 0 ? localInc : [],
          latestCloudRoutes.length === 0 ? localRoutes : [],
          new Set(latestCloudIncidents.map((i) => i.id)),
          new Set(latestCloudRoutes.map((r) => r.id))
        ).catch((err) => {
          setCloudSyncError(
            err instanceof Error ? err.message : 'Failed to sync traffic data to cloud.'
          );
        });
      }
    };

    const unsubInc = subscribeTrafficIncidents(
      uid,
      (cloudInc, fromCache) => {
        latestCloudIncidents = cloudInc;
        setCloudFromCache(fromCache);
        if (cloudInc.length > 0) {
          setIncidents(cloudInc);
          saveLocalTrafficIncidents(cloudInc);
        }
        maybeSeedCloudOnce();
      },
      (err) => setCloudSyncError(err.message)
    );

    const unsubRoutes = subscribeTrafficBusRoutes(
      uid,
      (cloudRoutes, fromCache) => {
        latestCloudRoutes = cloudRoutes;
        setCloudFromCache((prev) => prev || fromCache);
        if (cloudRoutes.length > 0) {
          setBusRoutes(cloudRoutes);
          saveLocalTrafficBusRoutes(cloudRoutes);
        }
        maybeSeedCloudOnce();
      },
      (err) => setCloudSyncError(err.message)
    );

    return () => {
      unsubInc();
      unsubRoutes();
    };
  }, [authReady, profileReady, user]);

  // Keep offline local mirror updated whenever local state changes
  useEffect(() => {
    saveLocalTrafficIncidents(incidents);
  }, [incidents]);

  useEffect(() => {
    saveLocalTrafficBusRoutes(busRoutes);
  }, [busRoutes]);

  const handleAddIncident = (incident: TrafficIncident) => {
    setIncidents((prev) => [incident, ...prev]);
    if (user && profileReady) {
      void saveTrafficIncidentToFirestore(user.uid, incident).catch((err) => {
        setCloudSyncError(
          err instanceof Error ? err.message : 'Could not save incident to Firestore.'
        );
      });
    }
  };

  const handleUpdateIncidentStatus = (id: string, status: TrafficIncidentStatus) => {
    setIncidents((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item
      )
    );
    if (user && profileReady) {
      void updateTrafficIncidentStatusInFirestore(user.uid, id, status).catch((err) => {
        setCloudSyncError(
          err instanceof Error ? err.message : 'Could not update incident status.'
        );
      });
    }
  };

  const handleDeleteIncident = (id: string) => {
    setIncidents((prev) => prev.filter((item) => item.id !== id));
    if (user && profileReady) {
      void deleteTrafficIncidentFromFirestore(user.uid, id).catch((err) => {
        setCloudSyncError(
          err instanceof Error ? err.message : 'Could not delete incident from cloud.'
        );
      });
    }
  };

  const handleSaveBusRoute = (route: TrafficBusRoute) => {
    setBusRoutes((prev) => {
      const exists = prev.some((r) => r.id === route.id);
      if (exists) {
        return prev.map((r) => (r.id === route.id ? route : r));
      }
      return [route, ...prev];
    });
    if (user && profileReady) {
      void saveTrafficBusRouteToFirestore(user.uid, route).catch((err) => {
        setCloudSyncError(
          err instanceof Error ? err.message : 'Could not save bus route to Firestore.'
        );
      });
    }
  };

  const handleDeleteBusRoute = (id: string) => {
    setBusRoutes((prev) => prev.filter((r) => r.id !== id));
    if (user && profileReady) {
      void deleteTrafficBusRouteFromFirestore(user.uid, id).catch((err) => {
        setCloudSyncError(
          err instanceof Error ? err.message : 'Could not delete bus route from cloud.'
        );
      });
    }
  };

  const subTabs: Array<{
    id: TrafficSubTab;
    labelEn: string;
    labelOr: string;
    icon: typeof Activity;
  }> = [
    { id: 'density', labelEn: 'AI Signal', labelOr: 'AI ସିଗ୍ନାଲ୍', icon: Activity },
    { id: 'corridor', labelEn: 'SOS & Corridor', labelOr: 'SOS ଓ କରିଡର୍', icon: Siren },
    { id: 'transport', labelEn: 'Bus Tracker', labelOr: 'ବସ୍ ଟ୍ରାକର୍', icon: Bus },
    { id: 'safety', labelEn: 'Safety AI', labelOr: 'ସୁରକ୍ଷା AI', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Header & Cloud Sync Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 tracking-tight">
            {isOr ? 'ଟ୍ରାଫିକ୍ AI · ସ୍ମାର୍ଟ ସଡ଼କ ସୁରକ୍ଷା ଓ ପରିବହନ' : 'Traffic AI · Smart Road Safety & Mobility'}
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            {isOr
              ? 'AI ଟ୍ରାଫିକ୍ ସିଗ୍ନାଲ୍, ଜରୁରୀ ଗ୍ରୀନ୍ କରିଡର୍, ବସ୍ ଟ୍ରାକର୍ ଏବଂ ସଡ଼କ ନିୟମ ଯାଞ୍ଚ'
              : 'Adaptive traffic signals, emergency green corridor, public & school bus tracking, and AI road safety checks.'}
          </p>
        </div>

        {/* Optional Cloud Firestore Sync Bar */}
        <div className="flex items-center gap-2 text-xs">
          {user ? (
            <div className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-3 py-1.5">
              {isOnline && !cloudFromCache ? (
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span className="text-stone-700 font-medium truncate max-w-[140px]">
                {isOnline
                  ? isOr
                    ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍'
                    : 'Cloud Synced'
                  : isOr
                  ? 'ଅଫଲାଇନ୍ ମୋଡ୍'
                  : 'Offline Cache'}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-stone-500 hover:text-stone-900 p-1 cursor-pointer"
                title={isOr ? 'ସାଇନ୍ ଆଉଟ୍' : 'Sign Out'}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signIn()}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-stone-200 text-stone-800 font-semibold hover:bg-stone-50 cursor-pointer"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span>{isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sign In for Cloud Sync'}</span>
            </button>
          )}
        </div>
      </div>

      {cloudSyncError && (
        <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            {cloudSyncError}
          </span>
          <button
            type="button"
            onClick={() => setCloudSyncError(null)}
            className="text-xs font-bold text-amber-900 hover:underline cursor-pointer"
          >
            {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* 4 Sub-Tabs Navigation Bar */}
      <nav
        aria-label={isOr ? 'ଟ୍ରାଫିକ୍ AI ବିଭାଗ' : 'Traffic AI sections'}
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white border border-stone-200 rounded-xl p-1.5"
      >
        {subTabs.map(({ id, labelEn, labelOr, icon: Icon }) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSubTab(id)}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{isOr ? labelOr : labelEn}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Sub-Tab Content */}
      {activeSubTab === 'density' && <TrafficDensitySignalTab lang={lang} />}
      {activeSubTab === 'corridor' && (
        <EmergencyCorridorTab
          lang={lang}
          incidents={incidents}
          onAddIncident={handleAddIncident}
          onUpdateIncidentStatus={handleUpdateIncidentStatus}
          onDeleteIncident={handleDeleteIncident}
        />
      )}
      {activeSubTab === 'transport' && (
        <SmartTransportTrackerTab
          lang={lang}
          routes={busRoutes}
          onSaveRoute={handleSaveBusRoute}
          onDeleteRoute={handleDeleteBusRoute}
        />
      )}
      {activeSubTab === 'safety' && <RoadSafetyCheckerTab lang={lang} />}
    </div>
  );
}
