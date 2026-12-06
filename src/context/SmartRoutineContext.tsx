import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { Language } from '../types';
import { speakText, stopSpeaking } from '../utils/speech';
import {
  buildOfflineBriefing,
  composeCustomBriefingSpeech,
  formatHHMM12,
  loadAgendas,
  loadBedtimeConfig,
  loadCachedBriefing,
  loadWakeAlarms,
  playAgendaAlertChime,
  playBedtimeLullabyChime,
  playWakeAlarmTone,
  saveAgendas,
  saveBedtimeConfig,
  saveWakeAlarms,
  subtractMinutesFromHHMM,
  type AgendaItem,
  type BedtimeConfig,
  type WakeAlarmItem,
} from '../utils/routineEngine';
import {
  createPersistentHeartbeatWorker,
  dispatchPersistentNotification,
  getBackgroundAlertCapabilities,
  markAlertFiredInServiceWorker,
  requestAlertNotificationPermission,
  startRoutineAudioKeepAlive,
  stopRoutineAudioKeepAlive,
  subscribeToServiceWorkerActions,
  syncScheduleToServiceWorker,
  type ScheduledBackgroundAlert,
} from '../utils/backgroundAlertsService';
import {
  ensureAlarmAssetsCached,
  OFFLINE_ALARM_AUDIO_URLS,
  playLockScreenOfflineAlarm,
  stopLockScreenOfflineAlarm,
  type OfflineAlarmCacheStatus,
} from '../utils/offlineAlarmAudio';
import {
  computeNextOccurrenceMs,
  detectAlarmApiMode,
  evaluateSmartWakeLockState,
  subscribeNativeBrowserAlarmsApi,
  syncNativeBrowserAlarmsApi,
  type AlarmSchedulerApiMode,
  type WakeLockMode,
  type WakeLockPulseReason,
} from '../utils/precisionAlarmsEngine';

export interface ActiveRoutineTrigger {
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime';
  id: string;
  title: string;
  subtitle: string;
  time: string;
  agendaId?: string;
}

export interface NextRoutineAlertInfo {
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime';
  title: string;
  time: string;
  time12h: string;
  secondsUntil: number;
}

interface PendingSnooze {
  trigger: ActiveRoutineTrigger;
  fireAtMs: number;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

const STORAGE_BG_PREFS = 'sahayata_routine_bg_prefs_v1';
const STORAGE_FIRED_KEYS = 'sahayata_routine_fired_keys_v1';

interface RoutineBgPrefs {
  wakeLockEnabled: boolean;
  wakeLockMode: WakeLockMode;
  audioKeepAliveEnabled: boolean;
  lockScreenLoopEnabled: boolean;
}

function loadBgPrefs(): RoutineBgPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_BG_PREFS);
    if (!raw) {
      return {
        wakeLockEnabled: true,
        wakeLockMode: 'smart_pulse',
        audioKeepAliveEnabled: true,
        lockScreenLoopEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<RoutineBgPrefs>;
    const wakeLockMode: WakeLockMode =
      parsed.wakeLockMode === 'always_on' ||
      parsed.wakeLockMode === 'smart_pulse' ||
      parsed.wakeLockMode === 'off'
        ? parsed.wakeLockMode
        : parsed.wakeLockEnabled === false
          ? 'off'
          : 'smart_pulse';
    return {
      wakeLockEnabled: wakeLockMode !== 'off',
      wakeLockMode,
      audioKeepAliveEnabled: parsed.audioKeepAliveEnabled ?? true,
      lockScreenLoopEnabled: parsed.lockScreenLoopEnabled ?? true,
    };
  } catch {
    return {
      wakeLockEnabled: true,
      wakeLockMode: 'smart_pulse',
      audioKeepAliveEnabled: true,
      lockScreenLoopEnabled: true,
    };
  }
}

function saveBgPrefs(prefs: RoutineBgPrefs): void {
  try {
    localStorage.setItem(STORAGE_BG_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function getDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function loadFiredKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_FIRED_KEYS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== getDateKey()) return new Set();
    return new Set(Array.isArray(parsed.keys) ? parsed.keys : []);
  } catch {
    return new Set();
  }
}

function saveFiredKeys(keys: Set<string>): void {
  try {
    localStorage.setItem(
      STORAGE_FIRED_KEYS,
      JSON.stringify({ date: getDateKey(), keys: Array.from(keys) })
    );
  } catch {
    // Ignore
  }
}

function parseHHMMToSeconds(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 3600 + m * 60;
}

interface SmartRoutineContextValue {
  wakeAlarms: WakeAlarmItem[];
  setWakeAlarms: Dispatch<SetStateAction<WakeAlarmItem[]>>;
  agendas: AgendaItem[];
  setAgendas: Dispatch<SetStateAction<AgendaItem[]>>;
  bedtimeCfg: BedtimeConfig;
  setBedtimeCfg: Dispatch<SetStateAction<BedtimeConfig>>;
  activeTrigger: ActiveRoutineTrigger | null;
  setActiveTrigger: Dispatch<SetStateAction<ActiveRoutineTrigger | null>>;
  nowClock: Date;
  hasScheduledAlerts: boolean;
  scheduledAlertsCount: number;
  nextRoutineAlert: NextRoutineAlertInfo | null;
  notifPerm: NotificationPermission | 'unsupported';
  requestNotifPermission: () => Promise<void>;
  swActive: boolean;
  bgSyncRegistered: boolean;
  periodicSyncRegistered: boolean;
  pushSupported: boolean;
  workerActive: boolean;
  wakeLockSupported: boolean;
  wakeLockEnabled: boolean;
  wakeLockMode: WakeLockMode;
  wakeLockActive: boolean;
  wakeLockPulseReason: WakeLockPulseReason;
  setWakeLockEnabled: (enabled: boolean) => void;
  setWakeLockMode: (mode: WakeLockMode) => void;
  alarmApiMode: AlarmSchedulerApiMode;
  osTriggersScheduled: number;
  nativeAlarmsRegistered: number;
  audioKeepAliveEnabled: boolean;
  audioKeepAliveActive: boolean;
  setAudioKeepAliveEnabled: (enabled: boolean) => void;
  lockScreenLoopEnabled: boolean;
  setLockScreenLoopEnabled: (enabled: boolean) => void;
  isOnline: boolean;
  offlineCacheStatus: OfflineAlarmCacheStatus;
  syncingOfflineCache: boolean;
  refreshOfflineAlarmCache: () => Promise<void>;
  snoozeActiveTrigger: (minutes?: number) => void;
  dismissActiveTrigger: () => void;
  markAgendaDoneFromAlert: (agendaId: string) => void;
  triggerRoutineAlertManually: (trigger: ActiveRoutineTrigger, speakMessage?: string) => void;
  testBackgroundAlertPipeline: () => Promise<void>;
  forceResyncServiceWorker: () => Promise<void>;
}

const SmartRoutineContext = createContext<SmartRoutineContextValue | null>(null);

interface SmartRoutineProviderProps {
  lang: Language;
  onOpenRoutine: () => void;
  children: ReactNode;
}

export function SmartRoutineProvider({
  lang,
  onOpenRoutine,
  children,
}: SmartRoutineProviderProps) {
  const isOr = lang === 'or';

  const [wakeAlarms, setWakeAlarms] = useState<WakeAlarmItem[]>(() => loadWakeAlarms());
  const [agendas, setAgendas] = useState<AgendaItem[]>(() => loadAgendas());
  const [bedtimeCfg, setBedtimeCfg] = useState<BedtimeConfig>(() => loadBedtimeConfig());
  const [activeTrigger, setActiveTrigger] = useState<ActiveRoutineTrigger | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  const [bgPrefs, setBgPrefs] = useState<RoutineBgPrefs>(() => loadBgPrefs());
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [swActive, setSwActive] = useState(false);
  const [bgSyncRegistered, setBgSyncRegistered] = useState(false);
  const [periodicSyncRegistered, setPeriodicSyncRegistered] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [workerActive, setWorkerActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [recentTriggerUntilMs, setRecentTriggerUntilMs] = useState(0);
  const [osTriggersScheduled, setOsTriggersScheduled] = useState(0);
  const [nativeAlarmsRegistered, setNativeAlarmsRegistered] = useState(0);
  const [audioKeepAliveActive, setAudioKeepAliveActive] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineCacheStatus, setOfflineCacheStatus] = useState<OfflineAlarmCacheStatus>({
    cacheSupported: typeof window !== 'undefined' && 'caches' in window,
    cachedCount: 0,
    totalCount: OFFLINE_ALARM_AUDIO_URLS.length,
    ready: false,
  });
  const [syncingOfflineCache, setSyncingOfflineCache] = useState(false);

  const wakeLockSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const alarmApiMode = useMemo<AlarmSchedulerApiMode>(() => detectAlarmApiMode(), []);

  // Refs for drift-resistant Web Worker tick access without restarting worker
  const wakeAlarmsRef = useRef(wakeAlarms);
  const agendasRef = useRef(agendas);
  const bedtimeCfgRef = useRef(bedtimeCfg);
  const bgPrefsRef = useRef(bgPrefs);
  const langRef = useRef(lang);
  const activeTriggerRef = useRef(activeTrigger);
  const firedKeysRef = useRef<Set<string>>(loadFiredKeys());
  const lastDateKeyRef = useRef<string>(getDateKey());
  const lastClockSecRef = useRef<number>(Math.floor(Date.now() / 1000));
  const pendingSnoozesRef = useRef<PendingSnooze[]>([]);
  const wakeLockSentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const onOpenRoutineRef = useRef(onOpenRoutine);
  const evaluateDueAlertsRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    bgPrefsRef.current = bgPrefs;
  }, [bgPrefs]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshOfflineAlarmCache = useCallback(async () => {
    setSyncingOfflineCache(true);
    try {
      const status = await ensureAlarmAssetsCached(false);
      setOfflineCacheStatus(status);
    } finally {
      setSyncingOfflineCache(false);
    }
  }, []);

  useEffect(() => {
    void refreshOfflineAlarmCache();
  }, [refreshOfflineAlarmCache]);

  useEffect(() => {
    wakeAlarmsRef.current = wakeAlarms;
    saveWakeAlarms(wakeAlarms);
  }, [wakeAlarms]);

  useEffect(() => {
    agendasRef.current = agendas;
    saveAgendas(agendas);
  }, [agendas]);

  useEffect(() => {
    bedtimeCfgRef.current = bedtimeCfg;
    saveBedtimeConfig(bedtimeCfg);
  }, [bedtimeCfg]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    activeTriggerRef.current = activeTrigger;
  }, [activeTrigger]);

  useEffect(() => {
    onOpenRoutineRef.current = onOpenRoutine;
  }, [onOpenRoutine]);

  useEffect(() => {
    saveBgPrefs(bgPrefs);
  }, [bgPrefs]);

  // Build normalized alert list for Service Worker & status metrics
  const scheduledAlerts = useMemo<ScheduledBackgroundAlert[]>(() => {
    const list: ScheduledBackgroundAlert[] = [];

    for (const alarm of wakeAlarms) {
      if (!alarm.enabled) continue;
      list.push({
        id: alarm.id,
        kind: 'wake',
        time: alarm.time,
        days: alarm.days,
        enabled: true,
        triggerAtMs: computeNextOccurrenceMs(alarm.time, alarm.days) ?? undefined,
        title: alarm.label || (isOr ? 'ସକାଳ ଆଲାର୍ମ' : 'Morning Wake-Up Alarm'),
        body: isOr
          ? `ସକାଳ ${formatHHMM12(alarm.time)} — ଆଜିର ପ୍ରେରଣାଦାୟକ ବାଣୀ ଓ ମୁଖ୍ୟ ଖବର ଶୁଣନ୍ତୁ।`
          : `${formatHHMM12(alarm.time)} — Time for your morning wake-up briefing.`,
        targetModule: 'routine',
      });
    }

    for (const task of agendas) {
      if (task.completed || !task.alertEnabled || !task.time) continue;
      list.push({
        id: task.id,
        agendaId: task.id,
        kind: 'agenda',
        time: task.time,
        days: [],
        enabled: true,
        triggerAtMs: computeNextOccurrenceMs(task.time) ?? undefined,
        title: isOr ? `କାର୍ଯ୍ୟ ସୂଚୀ: ${task.title}` : `Routine Alert: ${task.title}`,
        body:
          task.notes ||
          (isOr
            ? `ନିର୍ଦ୍ଧାରିତ ସମୟ ${formatHHMM12(task.time)} — କାର୍ଯ୍ୟ ଆରମ୍ଭ କରନ୍ତୁ।`
            : `Scheduled for ${formatHHMM12(task.time)} — time to begin.`),
        targetModule: 'routine',
      });
    }

    if (bedtimeCfg.enabled && bedtimeCfg.bedtime) {
      if (bedtimeCfg.windDownMinutesBefore > 0) {
        const windDownTime = subtractMinutesFromHHMM(
          bedtimeCfg.bedtime,
          bedtimeCfg.windDownMinutesBefore
        );
        list.push({
          id: 'winddown',
          kind: 'winddown',
          time: windDownTime,
          days: [],
          enabled: true,
          triggerAtMs: computeNextOccurrenceMs(windDownTime) ?? undefined,
          title: isOr ? 'ଶୋଇବା ପୂର୍ବରୁ ପ୍ରସ୍ତୁତି (Wind-Down)' : 'Time to Wind Down for Sleep',
          body: isOr
            ? `${bedtimeCfg.windDownMinutesBefore} ମିନିଟ୍ ପରେ ଶୋଇବା ସମୟ (${formatHHMM12(bedtimeCfg.bedtime)})।`
            : `Bedtime is in ${bedtimeCfg.windDownMinutesBefore} minutes (${formatHHMM12(bedtimeCfg.bedtime)}).`,
          targetModule: 'routine',
        });
      }

      list.push({
        id: 'bedtime',
        kind: 'bedtime',
        time: bedtimeCfg.bedtime,
        days: [],
        enabled: true,
        triggerAtMs: computeNextOccurrenceMs(bedtimeCfg.bedtime) ?? undefined,
        title: isOr ? 'ଶୋଇବା ସମୟ — ବିଶ୍ରାମ ନିଅନ୍ତୁ' : 'Bedtime Alarm — Rest & Unwind',
        body: isOr
          ? 'ଫୋନ୍ ସାଇଲେଣ୍ଟ କରି ଶାନ୍ତିରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ।'
          : 'Silence notifications, set devices aside, and rest peacefully.',
        targetModule: 'routine',
      });
    }

    return list;
  }, [wakeAlarms, agendas, bedtimeCfg, isOr]);

  const scheduledAlertsCount = scheduledAlerts.length;
  const hasScheduledAlerts = scheduledAlertsCount > 0;

  // Next scheduled routine alert + live countdown (includes pending snoozes & multi-day schedules)
  const nextRoutineAlert = useMemo<NextRoutineAlertInfo | null>(() => {
    const nowMs = nowClock.getTime();
    let best: NextRoutineAlertInfo | null = null;

    for (const item of scheduledAlerts) {
      if (item.kind === 'smartbell') continue;
      const nextMs = computeNextOccurrenceMs(item.time, item.days, nowClock);
      if (nextMs === null) continue;
      const diff = Math.max(1, Math.ceil((nextMs - nowMs) / 1000));

      if (!best || diff < best.secondsUntil) {
        best = {
          kind: item.kind,
          title: item.title,
          time: item.time,
          time12h: formatHHMM12(item.time),
          secondsUntil: diff,
        };
      }
    }

    for (const snooze of pendingSnoozesRef.current) {
      const diff = Math.max(1, Math.ceil((snooze.fireAtMs - nowMs) / 1000));
      if (!best || diff < best.secondsUntil) {
        const dt = new Date(snooze.fireAtMs);
        const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        best = {
          kind: snooze.trigger.kind,
          title: `${snooze.trigger.title} (Snoozed)`,
          time: hhmm,
          time12h: formatHHMM12(hhmm),
          secondsUntil: diff,
        };
      }
    }

    return best;
  }, [scheduledAlerts, nowClock]);

  // Refresh SW, OS TimestampTrigger & Native Alarms API + mirror schedule into SW IndexedDB
  const forceResyncServiceWorker = useCallback(async () => {
    const caps = await getBackgroundAlertCapabilities();
    setSwActive(caps.swActive);
    setPushSupported(caps.pushSupported);
    setNotifPerm(caps.notificationPermission);

    const now = new Date();
    const freshAlerts: ScheduledBackgroundAlert[] = scheduledAlerts.map((item) => ({
      ...item,
      triggerAtMs: computeNextOccurrenceMs(item.time, item.days, now) ?? undefined,
    }));

    const [res, nativeCount] = await Promise.all([
      syncScheduleToServiceWorker(freshAlerts, lang),
      syncNativeBrowserAlarmsApi(freshAlerts),
    ]);
    if (res.synced) setSwActive(true);
    setBgSyncRegistered(res.bgSyncRegistered || caps.backgroundSyncSupported);
    setPeriodicSyncRegistered(res.periodicSyncRegistered || caps.periodicSyncSupported);
    setNativeAlarmsRegistered(nativeCount);
  }, [scheduledAlerts, lang]);

  useEffect(() => {
    void forceResyncServiceWorker();
  }, [forceResyncServiceWorker]);

  // Re-check capabilities shortly after mount in case SW finished activating
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void forceResyncServiceWorker();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [forceResyncServiceWorker]);

  // Screen Wake Lock manager (auto-acquired whenever alarms are scheduled & toggle is enabled)
  const releaseWakeLock = useCallback(async () => {
    if (wakeLockSentinelRef.current) {
      try {
        await wakeLockSentinelRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockSentinelRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (!wakeLockSupported) {
      setWakeLockActive(false);
      return;
    }
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) return;
      if (wakeLockSentinelRef.current && !wakeLockSentinelRef.current.released) {
        setWakeLockActive(true);
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockSentinelRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (wakeLockSentinelRef.current === sentinel) {
          wakeLockSentinelRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, [wakeLockSupported]);

  // Smart Wake Lock Pulse evaluation: briefly wakes device 60s before alarm + during active ringing
  const wakeLockEval = useMemo(
    () =>
      evaluateSmartWakeLockState({
        wakeLockMode: bgPrefs.wakeLockMode,
        hasScheduledAlerts: hasScheduledAlerts || pendingSnoozesRef.current.length > 0,
        isRinging: activeTrigger !== null,
        nextAlertSecondsUntil: nextRoutineAlert?.secondsUntil ?? null,
        preWakeLeadSeconds: 60,
        recentTriggerUntilMs,
        nowMs: nowClock.getTime(),
      }),
    [
      bgPrefs.wakeLockMode,
      hasScheduledAlerts,
      activeTrigger,
      nextRoutineAlert?.secondsUntil,
      recentTriggerUntilMs,
      nowClock,
    ]
  );

  useEffect(() => {
    if (!wakeLockEval.shouldHold) {
      void releaseWakeLock();
      return;
    }

    void acquireWakeLock();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    const handleUserUnlock = () => {
      if (!wakeLockSentinelRef.current || wakeLockSentinelRef.current.released) {
        void acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleUserUnlock, { once: true });
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleUserUnlock);
      void releaseWakeLock();
    };
  }, [wakeLockEval.shouldHold, acquireWakeLock, releaseWakeLock]);

  // Silent Audio Keep-Alive (prevents Chromium background tab freezing when alarms are armed)
  useEffect(() => {
    if (!hasScheduledAlerts || !bgPrefs.audioKeepAliveEnabled) {
      stopRoutineAudioKeepAlive();
      setAudioKeepAliveActive(false);
      return;
    }

    let cancelled = false;
    const tryStart = () => {
      void startRoutineAudioKeepAlive().then((ok) => {
        if (!cancelled) setAudioKeepAliveActive(ok);
      });
    };

    tryStart();
    // Unlock audio context smoothly on first user interaction if browser initially blocked autoplay
    window.addEventListener('pointerdown', tryStart, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', tryStart);
      stopRoutineAudioKeepAlive();
      setAudioKeepAliveActive(false);
    };
  }, [hasScheduledAlerts, bgPrefs.audioKeepAliveEnabled]);

  const requestNotifPermission = useCallback(async () => {
    const nextPerm = await requestAlertNotificationPermission();
    setNotifPerm(nextPerm);
    if (nextPerm === 'granted') {
      void forceResyncServiceWorker();
    }
  }, [forceResyncServiceWorker]);

  const snoozeActiveTrigger = useCallback((minutes = 5) => {
    const current = activeTriggerRef.current;
    if (!current) return;
    stopLockScreenOfflineAlarm();
    stopSpeaking();
    setRecentTriggerUntilMs(0);
    pendingSnoozesRef.current.push({
      trigger: { ...current },
      fireAtMs: Date.now() + minutes * 60 * 1000,
    });
    setActiveTrigger(null);
  }, []);

  const dismissActiveTrigger = useCallback(() => {
    stopLockScreenOfflineAlarm();
    stopSpeaking();
    setRecentTriggerUntilMs(0);
    setActiveTrigger(null);
  }, []);

  const markAgendaDoneFromAlert = useCallback((agendaId: string) => {
    setAgendas((prev) =>
      prev.map((a) => (a.id === agendaId ? { ...a, completed: true } : a))
    );
    stopLockScreenOfflineAlarm();
    stopSpeaking();
    setRecentTriggerUntilMs(0);
    setActiveTrigger(null);
  }, []);

  const fireRoutineEvent = useCallback(
    (
      trigger: ActiveRoutineTrigger,
      options?: {
        wakeAlarm?: WakeAlarmItem;
        speakTextOverride?: string;
        skipOsNotification?: boolean;
      }
    ) => {
      const currentLang = langRef.current;
      const currentIsOr = currentLang === 'or';

      setActiveTrigger(trigger);
      // Hold brief Wake Lock pulse through alarm execution + 45s buffer
      setRecentTriggerUntilMs(Date.now() + 45_000);
      if (bgPrefsRef.current.wakeLockMode !== 'off') {
        void acquireWakeLock();
      }

      // Play cached offline WAV audio + register Lock-Screen Media Session controls
      void playLockScreenOfflineAlarm({
        kind: trigger.kind,
        tone: options?.wakeAlarm?.tone || 'sunrise',
        title: trigger.title,
        subtitle: trigger.subtitle,
        loop: bgPrefsRef.current.lockScreenLoopEnabled,
        onDismiss: () => {
          stopSpeaking();
          setActiveTrigger(null);
        },
        onSnooze: () => {
          snoozeActiveTrigger(5);
        },
      });

      // Fallback Web Audio burst so instant chimes still sound even if media autoplay is restricted
      if (!bgPrefsRef.current.lockScreenLoopEnabled) {
        if (trigger.kind === 'wake') {
          playWakeAlarmTone(options?.wakeAlarm?.tone || 'sunrise');
        } else if (trigger.kind === 'agenda') {
          playAgendaAlertChime();
        } else {
          playBedtimeLullabyChime();
        }
      }

      if (!options?.skipOsNotification) {
        void dispatchPersistentNotification({
          id: trigger.id,
          kind: trigger.kind,
          title: trigger.title,
          body: trigger.subtitle,
          time: trigger.time,
          agendaId: trigger.agendaId,
          targetModule: 'routine',
        });
      }

      // Speak voice reminder / morning briefing
      if (options?.speakTextOverride) {
        window.setTimeout(() => {
          speakText(options.speakTextOverride!, currentLang);
        }, 1200);
        return;
      }

      if (trigger.kind === 'wake') {
        const cached = loadCachedBriefing(currentLang) || buildOfflineBriefing(currentLang);
        const script = composeCustomBriefingSpeech(
          cached,
          options?.wakeAlarm
            ? {
                includeQuote: options.wakeAlarm.includeQuote,
                includeNews: options.wakeAlarm.includeNews,
                includeDateSignificance: options.wakeAlarm.includeDateSignificance,
              }
            : { includeQuote: true, includeNews: true, includeDateSignificance: true },
          currentLang
        );
        window.setTimeout(() => {
          speakText(script, currentLang);
        }, 1800);
      } else if (trigger.kind === 'agenda') {
        window.setTimeout(() => {
          speakText(
            currentIsOr
              ? `କାର୍ଯ୍ୟ ସୂଚୀ ସ୍ମାରକ: ${trigger.title}। ବର୍ତ୍ତମାନ ସମୟ ${formatHHMM12(trigger.time)}।`
              : `Agenda reminder: ${trigger.title}. Scheduled for ${formatHHMM12(trigger.time)}.`,
            currentLang
          );
        }, 1400);
      } else {
        window.setTimeout(() => {
          speakText(
            currentIsOr
              ? 'ଶୋଇବାର ସମୟ ହୋଇଛି। ଦୟାକରି ଫୋନ୍ ଓ ଅନ୍ୟ ଯନ୍ତ୍ରପାତି ବନ୍ଦ କରି ଶାନ୍ତିରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ।'
              : 'It is time to wind down for bedtime. Please put away devices and prepare for restful sleep.',
            currentLang
          );
        }, 1400);
      }
    },
    [snoozeActiveTrigger, acquireWakeLock]
  );

  const triggerRoutineAlertManually = useCallback(
    (trigger: ActiveRoutineTrigger, speakMessage?: string) => {
      fireRoutineEvent(trigger, { speakTextOverride: speakMessage });
    },
    [fireRoutineEvent]
  );

  const testBackgroundAlertPipeline = useCallback(async () => {
    if (notifPerm === 'default') {
      await requestNotifPermission();
    }
    if (bgPrefs.wakeLockMode !== 'off') {
      setRecentTriggerUntilMs(Date.now() + 45_000);
      await acquireWakeLock();
    }
    if (bgPrefs.audioKeepAliveEnabled) {
      const ok = await startRoutineAudioKeepAlive();
      setAudioKeepAliveActive(ok);
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;
    const testTrigger: ActiveRoutineTrigger = {
      kind: 'agenda',
      id: `test-bg-${Date.now()}`,
      title: isOr
        ? 'ପରୀକ୍ଷଣ ସଠିକ୍ ଆଲାର୍ମ (Alarms API + Wake Lock)'
        : 'Test Precision Alarm (Alarms API + Wake Lock Pulse)',
      subtitle: isOr
        ? 'ଅଫଲାଇନ୍ Cache API ଅଡିଓ, ଲକ୍-ସ୍କ୍ରିନ୍ ସୂଚନା ଏବଂ ୱେକ୍-ଲକ୍ ପଲ୍ସ ସଫଳତାର ସହ ପରୀକ୍ଷଣ ହେଲା।'
        : 'Offline Cache API audio, lock-screen Web Notification, and brief Wake Lock pulse verified.',
      time: hhmm,
    };
    fireRoutineEvent(testTrigger, {
      speakTextOverride: isOr
        ? 'ସହାୟତା ହବ୍ ଅଫଲାଇନ୍ ଆଲାର୍ମ ଏବଂ ୱେକ୍-ଲକ୍ ପଲ୍ସ ସଫଳତାର ସହ ପରୀକ୍ଷଣ ହେଲା।'
        : 'Sahayata Hub offline alarm, notification trigger, and Wake Lock pulse check completed.',
    });
  }, [
    notifPerm,
    requestNotifPermission,
    bgPrefs.wakeLockMode,
    bgPrefs.audioKeepAliveEnabled,
    acquireWakeLock,
    isOr,
    fireRoutineEvent,
  ]);

  // Listen to Service Worker interactive notification actions (Snooze / Mark Done / Open Tab)
  useEffect(() => {
    return subscribeToServiceWorkerActions((action) => {
      if (action.type === 'SW_ACTION_OPEN_MODULE') {
        if (!action.module || action.module === 'routine') {
          onOpenRoutineRef.current();
        }
        return;
      }

      if (action.type === 'SW_ACTION_MARK_DONE') {
        const agendaId = action.data?.agendaId;
        if (typeof agendaId === 'string' && agendaId) {
          markAgendaDoneFromAlert(agendaId);
        }
        return;
      }

      if (action.type === 'SW_ACTION_DISMISS') {
        dismissActiveTrigger();
        return;
      }

      if (action.type === 'SW_ACTION_SNOOZE') {
        const info = action.data ?? {};
        const fallbackTrigger: ActiveRoutineTrigger = activeTriggerRef.current ?? {
          kind: (info.kind as ActiveRoutineTrigger['kind']) || 'agenda',
          id: String(info.alertId || `snoozed-${Date.now()}`),
          title: String(info.title || 'Routine Reminder'),
          subtitle: String(info.body || 'Snoozed reminder'),
          time: String(info.time || ''),
          agendaId: typeof info.agendaId === 'string' ? info.agendaId : undefined,
        };
        pendingSnoozesRef.current.push({
          trigger: fallbackTrigger,
          fireAtMs: Date.now() + 5 * 60 * 1000,
        });
        stopLockScreenOfflineAlarm();
        stopSpeaking();
        setActiveTrigger(null);
        return;
      }

      if (action.type === 'SW_ALARM_ASSETS_CACHED') {
        void ensureAlarmAssetsCached(false).then(setOfflineCacheStatus);
        return;
      }

      if (action.type === 'SW_SCHEDULE_SYNCED') {
        if (typeof action.osTriggersScheduled === 'number') {
          setOsTriggersScheduled(action.osTriggersScheduled);
        }
        return;
      }

      if (action.type === 'SW_ALERT_FIRED' && action.alert) {
        if (action.fireKey) {
          firedKeysRef.current.add(action.fireKey);
          saveFiredKeys(firedKeysRef.current);
        }
        if (action.alert.kind !== 'smartbell') {
          fireRoutineEvent(
            {
              kind: action.alert.kind,
              id: action.alert.id,
              title: action.alert.title,
              subtitle: action.alert.body,
              time: action.alert.time,
              agendaId: action.alert.agendaId,
            },
            { skipOsNotification: true }
          );
        }
      }
    });
  }, [dismissActiveTrigger, fireRoutineEvent, markAgendaDoneFromAlert]);

  // Listen to native Browser Alarms API (chrome.alarms / browser.alarms) if supported in runtime
  useEffect(() => {
    return subscribeNativeBrowserAlarmsApi(() => {
      evaluateDueAlertsRef.current?.();
    });
  }, []);

  // Persistent Drift-Resistant Background Clock & Alarm Engine (500ms precision across ALL tabs)
  useEffect(() => {
    const evaluateDueAlerts = () => {
      const now = new Date();
      const currentEpochSec = Math.floor(now.getTime() / 1000);
      if (currentEpochSec !== lastClockSecRef.current) {
        lastClockSecRef.current = currentEpochSec;
        setNowClock(now);
      }

      const currentDateKey = getDateKey(now);
      if (currentDateKey !== lastDateKeyRef.current) {
        lastDateKeyRef.current = currentDateKey;
        firedKeysRef.current = new Set();
        saveFiredKeys(firedKeysRef.current);
      }

      // 0. Check any snoozed alerts (drift-resistant timestamp check)
      if (pendingSnoozesRef.current.length > 0) {
        const nowMs = now.getTime();
        const dueSnoozeIdx = pendingSnoozesRef.current.findIndex((s) => nowMs >= s.fireAtMs);
        if (dueSnoozeIdx >= 0) {
          const [due] = pendingSnoozesRef.current.splice(dueSnoozeIdx, 1);
          fireRoutineEvent(due.trigger);
          return;
        }
      }

      const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      const dayOfWeek = now.getDay();
      const currentIsOr = langRef.current === 'or';

      // 1. Check Wake Alarms
      for (const alarm of wakeAlarmsRef.current) {
        if (!alarm.enabled) continue;
        if (alarm.days.length > 0 && !alarm.days.includes(dayOfWeek)) continue;
        const targetSec = parseHHMMToSeconds(alarm.time);
        if (targetSec < 0 || nowSeconds < targetSec || nowSeconds >= targetSec + 55) continue;

        const fireKey = `${currentDateKey}::wake::${alarm.id}::${alarm.time}`;
        if (firedKeysRef.current.has(fireKey)) continue;
        firedKeysRef.current.add(fireKey);
        saveFiredKeys(firedKeysRef.current);
        void markAlertFiredInServiceWorker(fireKey);

        fireRoutineEvent(
          {
            kind: 'wake',
            id: alarm.id,
            title: alarm.label || (currentIsOr ? 'ସକାଳ ଆଲାର୍ମ' : 'Morning Wake-Up Alarm'),
            subtitle: currentIsOr
              ? 'ଆଜିର ପ୍ରେରଣାଦାୟକ ବାଣୀ, ଖବର ଓ ତାରିଖ ବିଶେଷତ୍ୱ ଶୁଣନ୍ତୁ।'
              : 'Playing your morning motivational quote, date significance, and daily headlines.',
            time: alarm.time,
          },
          { wakeAlarm: alarm }
        );
        return;
      }

      // 2. Check Timed Agenda Alerts
      for (const task of agendasRef.current) {
        if (task.completed || !task.alertEnabled || !task.time) continue;
        const targetSec = parseHHMMToSeconds(task.time);
        if (targetSec < 0 || nowSeconds < targetSec || nowSeconds >= targetSec + 55) continue;

        const fireKey = `${currentDateKey}::agenda::${task.id}::${task.time}`;
        if (firedKeysRef.current.has(fireKey)) continue;
        firedKeysRef.current.add(fireKey);
        saveFiredKeys(firedKeysRef.current);
        void markAlertFiredInServiceWorker(fireKey);

        fireRoutineEvent({
          kind: 'agenda',
          id: task.id,
          agendaId: task.id,
          title: task.title,
          subtitle:
            task.notes ||
            (currentIsOr
              ? `ନିର୍ଦ୍ଧାରିତ ସମୟ (${formatHHMM12(task.time)}) — ମୁଖ୍ୟ କାର୍ଯ୍ୟ ଆରମ୍ଭ କରନ୍ତୁ।`
              : `Scheduled for ${formatHHMM12(task.time)} — time to begin your planned agenda.`),
          time: task.time,
        });
        return;
      }

      // 3. Check Bedtime Wind-Down & Bedtime Alarm
      const cfg = bedtimeCfgRef.current;
      if (cfg.enabled && cfg.bedtime) {
        if (cfg.windDownMinutesBefore > 0) {
          const windDownTime = subtractMinutesFromHHMM(cfg.bedtime, cfg.windDownMinutesBefore);
          const windDownSec = parseHHMMToSeconds(windDownTime);
          if (windDownSec >= 0 && nowSeconds >= windDownSec && nowSeconds < windDownSec + 55) {
            const fireKey = `${currentDateKey}::winddown::winddown::${windDownTime}`;
            if (!firedKeysRef.current.has(fireKey)) {
              firedKeysRef.current.add(fireKey);
              saveFiredKeys(firedKeysRef.current);
              void markAlertFiredInServiceWorker(fireKey);

              fireRoutineEvent({
                kind: 'winddown',
                id: 'winddown',
                title: currentIsOr
                  ? 'ଶୋଇବା ପୂର୍ବରୁ ପ୍ରସ୍ତୁତି ସମୟ (Wind-Down)'
                  : 'Time to Wind Down for Sleep',
                subtitle: currentIsOr
                  ? `${cfg.windDownMinutesBefore} ମିନିଟ୍ ପରେ ଶୋଇବା ସମୟ (${formatHHMM12(cfg.bedtime)})। ଆଲୋକ କମ୍ କରନ୍ତୁ।`
                  : `Bedtime is in ${cfg.windDownMinutesBefore} minutes (${formatHHMM12(cfg.bedtime)}). Dim screens and relax.`,
                time: windDownTime,
              });
              return;
            }
          }
        }

        const bedtimeSec = parseHHMMToSeconds(cfg.bedtime);
        if (bedtimeSec >= 0 && nowSeconds >= bedtimeSec && nowSeconds < bedtimeSec + 55) {
          const fireKey = `${currentDateKey}::bedtime::bedtime::${cfg.bedtime}`;
          if (!firedKeysRef.current.has(fireKey)) {
            firedKeysRef.current.add(fireKey);
            saveFiredKeys(firedKeysRef.current);
            void markAlertFiredInServiceWorker(fireKey);

            fireRoutineEvent({
              kind: 'bedtime',
              id: 'bedtime',
              title: currentIsOr
                ? 'ଶୋଇବା ସମୟ — ଫୋନ୍ ଓ ଯନ୍ତ୍ରପାତି ବନ୍ଦ କରନ୍ତୁ'
                : 'Bedtime Alarm — Put Devices Away & Rest',
              subtitle: currentIsOr
                ? 'ଫୋନ୍ ସାଇଲେଣ୍ଟ କରି ଦୂରରେ ରଖନ୍ତୁ। ଶାନ୍ତ ମନରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ।'
                : 'Silence notifications, set your phone aside, and unwind peacefully.',
              time: cfg.bedtime,
            });
          }
        }
      }
    };

    evaluateDueAlertsRef.current = evaluateDueAlerts;

    if (hasScheduledAlerts) {
      const stopWorker = createPersistentHeartbeatWorker(evaluateDueAlerts, 500);
      if (stopWorker) {
        setWorkerActive(true);
        return () => {
          evaluateDueAlertsRef.current = null;
          stopWorker();
          setWorkerActive(false);
        };
      }
    }

    setWorkerActive(false);
    const id = window.setInterval(evaluateDueAlerts, 1000);
    return () => {
      evaluateDueAlertsRef.current = null;
      window.clearInterval(id);
    };
  }, [hasScheduledAlerts, fireRoutineEvent]);

  const setWakeLockMode = useCallback((mode: WakeLockMode) => {
    setBgPrefs((prev) => ({
      ...prev,
      wakeLockMode: mode,
      wakeLockEnabled: mode !== 'off',
    }));
  }, []);

  const setWakeLockEnabled = useCallback((enabled: boolean) => {
    setBgPrefs((prev) => ({
      ...prev,
      wakeLockEnabled: enabled,
      wakeLockMode: enabled ? 'smart_pulse' : 'off',
    }));
  }, []);

  const setAudioKeepAliveEnabled = useCallback((enabled: boolean) => {
    setBgPrefs((prev) => ({ ...prev, audioKeepAliveEnabled: enabled }));
  }, []);

  const setLockScreenLoopEnabled = useCallback((enabled: boolean) => {
    setBgPrefs((prev) => ({ ...prev, lockScreenLoopEnabled: enabled }));
  }, []);

  const value = useMemo<SmartRoutineContextValue>(
    () => ({
      wakeAlarms,
      setWakeAlarms,
      agendas,
      setAgendas,
      bedtimeCfg,
      setBedtimeCfg,
      activeTrigger,
      setActiveTrigger,
      nowClock,
      hasScheduledAlerts,
      scheduledAlertsCount,
      nextRoutineAlert,
      notifPerm,
      requestNotifPermission,
      swActive,
      bgSyncRegistered,
      periodicSyncRegistered,
      pushSupported,
      workerActive,
      wakeLockSupported,
      wakeLockEnabled: bgPrefs.wakeLockMode !== 'off',
      wakeLockMode: bgPrefs.wakeLockMode,
      wakeLockActive,
      wakeLockPulseReason: wakeLockEval.reason,
      setWakeLockEnabled,
      setWakeLockMode,
      alarmApiMode,
      osTriggersScheduled,
      nativeAlarmsRegistered,
      audioKeepAliveEnabled: bgPrefs.audioKeepAliveEnabled,
      audioKeepAliveActive,
      setAudioKeepAliveEnabled,
      lockScreenLoopEnabled: bgPrefs.lockScreenLoopEnabled,
      setLockScreenLoopEnabled,
      isOnline,
      offlineCacheStatus,
      syncingOfflineCache,
      refreshOfflineAlarmCache,
      snoozeActiveTrigger,
      dismissActiveTrigger,
      markAgendaDoneFromAlert,
      triggerRoutineAlertManually,
      testBackgroundAlertPipeline,
      forceResyncServiceWorker,
    }),
    [
      wakeAlarms,
      agendas,
      bedtimeCfg,
      activeTrigger,
      nowClock,
      hasScheduledAlerts,
      scheduledAlertsCount,
      nextRoutineAlert,
      notifPerm,
      requestNotifPermission,
      swActive,
      bgSyncRegistered,
      periodicSyncRegistered,
      pushSupported,
      workerActive,
      wakeLockSupported,
      bgPrefs.wakeLockMode,
      wakeLockActive,
      wakeLockEval.reason,
      setWakeLockEnabled,
      setWakeLockMode,
      alarmApiMode,
      osTriggersScheduled,
      nativeAlarmsRegistered,
      bgPrefs.audioKeepAliveEnabled,
      audioKeepAliveActive,
      setAudioKeepAliveEnabled,
      bgPrefs.lockScreenLoopEnabled,
      setLockScreenLoopEnabled,
      isOnline,
      offlineCacheStatus,
      syncingOfflineCache,
      refreshOfflineAlarmCache,
      snoozeActiveTrigger,
      dismissActiveTrigger,
      markAgendaDoneFromAlert,
      triggerRoutineAlertManually,
      testBackgroundAlertPipeline,
      forceResyncServiceWorker,
    ]
  );

  return (
    <SmartRoutineContext.Provider value={value}>{children}</SmartRoutineContext.Provider>
  );
}

export function useSmartRoutine(): SmartRoutineContextValue {
  const ctx = useContext(SmartRoutineContext);
  if (!ctx) {
    throw new Error('useSmartRoutine must be used within SmartRoutineProvider');
  }
  return ctx;
}
