import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  loadSavedTimetableConfig,
  parseTimeToMinutes,
  type DayId,
  type TimetableConfig,
} from '../utils/timetableEngine';
import {
  applyAudioSinkId,
  buildTriggersFromTimetable,
  createBellHeartbeatWorker,
  deleteCustomBellAudio,
  executeSmartBellAnnouncement,
  findNextScheduledBell,
  getDateKey,
  getTodayDayId,
  listAudioOutputDevices,
  loadFiredEventKeys,
  loadSmartBellLogs,
  loadSmartBellSettings,
  saveFiredEventKeys,
  saveSmartBellLogs,
  saveSmartBellSettings,
  startAudioKeepAlive,
  stopActiveBellPlayback,
  stopAudioKeepAlive,
  type AudioOutputDeviceInfo,
  type SmartBellCustomTrigger,
  type SmartBellLogEntry,
  type SmartBellSettings,
  type SmartBellTrigger,
  type SmartBellTriggerOverride,
} from '../utils/smartBellEngine';
import { dispatchPersistentNotification } from '../utils/backgroundAlertsService';
import {
  getTodayLocalIso,
  loadActiveTimetableBundle,
  resolveClassScheduleForDay,
} from '../utils/classroomHubEngine';
import {
  normalizeBellClassLabel,
  subscribeEcosystemSync,
} from '../utils/schoolMasterSync';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface PaBroadcastInput {
  titleEn: string;
  titleOr: string;
  textEn: string;
  textOr: string;
  textHi: string;
  chimeCount: number;
}

interface SmartBellContextValue {
  timetableConfig: TimetableConfig;
  settings: SmartBellSettings;
  logs: SmartBellLogEntry[];
  now: Date;
  todayDayId: DayId | null;
  todayTriggers: SmartBellTrigger[];
  nextBell: { trigger: SmartBellTrigger; secondsUntil: number; time12h: string } | null;
  isRinging: boolean;
  activeEventLabel: string | null;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  workerActive: boolean;
  audioKeepAliveActive: boolean;
  outputDevices: AudioOutputDeviceInfo[];
  getTriggersForDay: (day: DayId) => SmartBellTrigger[];
  toggleActive: (nextState?: boolean) => Promise<void>;
  updateSettings: (patch: Partial<SmartBellSettings>) => void;
  updateTriggerOverride: (triggerId: string, patch: Partial<SmartBellTriggerOverride>) => void;
  resetTriggerOverrides: () => void;
  addCustomTrigger: (trigger: Omit<SmartBellCustomTrigger, 'id'>) => void;
  updateCustomTrigger: (id: string, patch: Partial<SmartBellCustomTrigger>) => void;
  deleteCustomTrigger: (id: string) => void;
  testTrigger: (trigger: SmartBellTrigger) => Promise<void>;
  broadcastPaAnnouncement: (input: PaBroadcastInput) => Promise<void>;
  stopPlayback: () => void;
  refreshAudioDevices: () => Promise<void>;
  clearLogs: () => void;
  syncFromTimetable: () => void;
}

const SmartBellContext = createContext<SmartBellContextValue | null>(null);

export function SmartBellProvider({ children }: { children: ReactNode }) {
  const [timetableConfig, setTimetableConfig] = useState<TimetableConfig>(() =>
    loadSavedTimetableConfig()
  );
  const [settings, setSettings] = useState<SmartBellSettings>(() => loadSmartBellSettings());
  const [logs, setLogs] = useState<SmartBellLogEntry[]>(() => loadSmartBellLogs());
  const [now, setNow] = useState<Date>(() => new Date());
  const [isRinging, setIsRinging] = useState(false);
  const [activeEventLabel, setActiveEventLabel] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [workerActive, setWorkerActive] = useState(false);
  const [audioKeepAliveActive, setAudioKeepAliveActive] = useState(false);
  const [outputDevices, setOutputDevices] = useState<AudioOutputDeviceInfo[]>([]);

  const wakeLockSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const settingsRef = useRef(settings);
  const configRef = useRef(timetableConfig);
  const firedKeysRef = useRef<Set<string>>(loadFiredEventKeys());
  const lastDateKeyRef = useRef<string>(getDateKey());
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const playbackCounterRef = useRef(0);

  useEffect(() => {
    settingsRef.current = settings;
    saveSmartBellSettings(settings);
  }, [settings]);

  useEffect(() => {
    configRef.current = timetableConfig;
  }, [timetableConfig]);

  useEffect(() => {
    saveSmartBellLogs(logs);
  }, [logs]);

  const syncFromTimetable = useCallback(() => {
    setTimetableConfig(loadSavedTimetableConfig());
  }, []);

  // Re-sync live whenever Master Timetable, Bell Timings, or Master Classes change
  useEffect(() => {
    const onTimetableUpdated = () => {
      setTimetableConfig(loadSavedTimetableConfig());
    };
    const unsubEcosystem = subscribeEcosystemSync(
      ['timetable', 'roster'],
      onTimetableUpdated
    );
    window.addEventListener('sahayata-timetable-updated', onTimetableUpdated);
    return () => {
      unsubEcosystem();
      window.removeEventListener('sahayata-timetable-updated', onTimetableUpdated);
    };
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    const list = await listAudioOutputDevices();
    setOutputDevices(list);
  }, []);

  useEffect(() => {
    void refreshAudioDevices();
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      const handleDeviceChange = () => {
        void refreshAudioDevices();
      };
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      };
    }
    return undefined;
  }, [refreshAudioDevices]);

  const appendLog = useCallback((entry: Omit<SmartBellLogEntry, 'id' | 'triggeredAt'>) => {
    const fullEntry: SmartBellLogEntry = {
      ...entry,
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      triggeredAt: new Date().toISOString(),
    };
    setLogs((prev) => [fullEntry, ...prev].slice(0, 40));
  }, []);

  const runBellPlayback = useCallback(
    async (
      trigger: SmartBellTrigger,
      mode: 'auto' | 'manual' | 'pa',
      displayLabel?: string
    ) => {
      const seq = ++playbackCounterRef.current;
      setIsRinging(true);
      setActiveEventLabel(displayLabel || trigger.labelEn);
      appendLog({
        scheduledTime: trigger.time,
        labelEn: trigger.labelEn,
        labelOr: trigger.labelOr,
        chimeCount: trigger.chimeCount,
        mode,
      });

      try {
        await executeSmartBellAnnouncement(trigger, settingsRef.current);
      } finally {
        if (playbackCounterRef.current === seq) {
          setIsRinging(false);
          setActiveEventLabel(null);
        }
      }
    },
    [appendLog]
  );

  // Screen Wake Lock manager (auto-reacquires when tab returns to foreground)
  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!wakeLockSupported) {
      setWakeLockActive(false);
      return;
    }
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) return;
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        setWakeLockActive(true);
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, [wakeLockSupported]);

  useEffect(() => {
    if (!settings.isActive || !settings.enableWakeLock) {
      void releaseWakeLock();
      return;
    }

    void requestWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && settingsRef.current.isActive && settingsRef.current.enableWakeLock) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock();
    };
  }, [settings.isActive, settings.enableWakeLock, requestWakeLock, releaseWakeLock]);

  // Continuous silent Web Audio keep-alive (prevents browser sleep & Bluetooth PA speaker standby)
  useEffect(() => {
    if (!settings.isActive || !settings.enableAudioKeepAlive) {
      stopAudioKeepAlive();
      setAudioKeepAliveActive(false);
      return;
    }

    let cancelled = false;
    void startAudioKeepAlive(settings.audioSinkId).then((ok) => {
      if (!cancelled) setAudioKeepAliveActive(ok);
    });

    return () => {
      cancelled = true;
      stopAudioKeepAlive();
      setAudioKeepAliveActive(false);
    };
  }, [settings.isActive, settings.enableAudioKeepAlive, settings.audioSinkId]);

  // Update sinkId whenever output device changes
  useEffect(() => {
    void applyAudioSinkId(settings.audioSinkId);
  }, [settings.audioSinkId]);

  // Drift-resistant background Web Worker heartbeat + automatic trigger evaluator
  useEffect(() => {
    const handleTick = () => {
      const current = new Date();
      setNow(current);

      const currentDateKey = getDateKey(current);
      if (currentDateKey !== lastDateKeyRef.current) {
        lastDateKeyRef.current = currentDateKey;
        firedKeysRef.current = new Set();
        saveFiredEventKeys(firedKeysRef.current);
      }

      const activeSettings = settingsRef.current;
      if (!activeSettings.isActive) return;

      const todayDay = getTodayDayId();
      if (!todayDay) return;

      const triggers = buildTriggersFromTimetable(configRef.current, todayDay, activeSettings);
      const nowSeconds =
        current.getHours() * 3600 + current.getMinutes() * 60 + current.getSeconds();

      let boundPeriodMap: Map<number, { subject: string; teacherName: string; isSubstitute: boolean }> | null = null;
      const canonicalBoundClass = normalizeBellClassLabel(activeSettings.boundClass) || activeSettings.boundClass || '';
      if (canonicalBoundClass) {
        const bundle = loadActiveTimetableBundle();
        const classSchedule = resolveClassScheduleForDay({
          config: bundle.config,
          timetable: bundle.timetable,
          day: todayDay,
          className: canonicalBoundClass,
          adjustments: bundle.adjustments,
          kits: [],
          dateIso: getTodayLocalIso(),
        });
        if (classSchedule.length > 0) {
          boundPeriodMap = new Map(
            classSchedule.map((p) => [
              p.periodNumber,
              { subject: p.subject, teacherName: p.teacherName, isSubstitute: p.isSubstitute },
            ])
          );
        }
      }

      for (const trigger of triggers) {
        if (!trigger.enabled) continue;
        // Enforce Smart TV / Classroom Panel class binding: ring period bells ONLY for the bound class's schedule
        let effectiveTrigger = trigger;
        if (boundPeriodMap && trigger.kind === 'period' && trigger.periodNumber) {
          const periodInfo = boundPeriodMap.get(trigger.periodNumber);
          if (!periodInfo) continue;
          const subj = periodInfo.subject || 'General Activity';
          const teacher = periodInfo.teacherName || '';
          const subTagEn = periodInfo.isSubstitute ? ' (Substitution)' : '';
          const subTagOr = periodInfo.isSubstitute ? ' (ବିକଳ୍ପ ଶ୍ରେଣୀ)' : '';
          effectiveTrigger = {
            ...trigger,
            labelEn: `${canonicalBoundClass} · Period ${trigger.periodNumber} · ${subj}`,
            labelOr: `${canonicalBoundClass} · ପିରିୟଡ୍ ${trigger.periodNumber} · ${subj}`,
            announcementEn: `Period ${trigger.periodNumber} for ${canonicalBoundClass}: ${subj}${teacher ? ` by ${teacher}` : ''}${subTagEn}.`,
            announcementOr: `${canonicalBoundClass} ପାଇଁ ପିରିୟଡ୍ ${trigger.periodNumber}: ${subj}${teacher ? ` (${teacher})` : ''}${subTagOr}।`,
            announcementHi: `${canonicalBoundClass} के लिए पीरियड ${trigger.periodNumber}: ${subj}${teacher ? ` (${teacher})` : ''}।`,
          };
        }
        const targetSeconds = parseTimeToMinutes(effectiveTrigger.time) * 60;
        // Fire within a 45-second window to recover smoothly from brief CPU spikes
        if (nowSeconds >= targetSeconds && nowSeconds < targetSeconds + 45) {
          const fireKey = `${currentDateKey}::${effectiveTrigger.id}::${effectiveTrigger.time}`;
          if (!firedKeysRef.current.has(fireKey)) {
            firedKeysRef.current.add(fireKey);
            saveFiredEventKeys(firedKeysRef.current);
            void dispatchPersistentNotification({
              id: effectiveTrigger.id,
              kind: 'smartbell',
              title: `Smart Bell: ${effectiveTrigger.labelEn}`,
              body: `${effectiveTrigger.chimeCount}× chimes · ${effectiveTrigger.announcementEn}`,
              time: effectiveTrigger.time,
              targetModule: 'teachers',
            });
            void runBellPlayback(effectiveTrigger, 'auto');
            break;
          }
        }
      }
    };

    if (settings.isActive) {
      const stopWorker = createBellHeartbeatWorker(handleTick);
      if (stopWorker) {
        setWorkerActive(true);
        return () => {
          stopWorker();
          setWorkerActive(false);
        };
      }
    }

    setWorkerActive(false);
    const id = window.setInterval(handleTick, 1000);
    return () => window.clearInterval(id);
  }, [settings.isActive, runBellPlayback]);

  const toggleActive = useCallback(
    async (nextState?: boolean) => {
      const target = nextState ?? !settingsRef.current.isActive;
      if (target) {
        // Unlock Web Audio context immediately inside the user click gesture
        if (settingsRef.current.enableAudioKeepAlive) {
          const ok = await startAudioKeepAlive(settingsRef.current.audioSinkId);
          setAudioKeepAliveActive(ok);
        }
        if (settingsRef.current.enableWakeLock) {
          await requestWakeLock();
        }
      } else {
        stopAudioKeepAlive();
        setAudioKeepAliveActive(false);
        await releaseWakeLock();
      }
      setSettings((prev) => ({ ...prev, isActive: target }));
    },
    [requestWakeLock, releaseWakeLock]
  );

  const updateSettings = useCallback((patch: Partial<SmartBellSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateTriggerOverride = useCallback(
    (triggerId: string, patch: Partial<SmartBellTriggerOverride>) => {
      setSettings((prev) => ({
        ...prev,
        overrides: {
          ...prev.overrides,
          [triggerId]: {
            ...(prev.overrides[triggerId] ?? {}),
            ...patch,
          },
        },
      }));
    },
    []
  );

  const resetTriggerOverrides = useCallback(() => {
    setSettings((prev) => ({ ...prev, overrides: {} }));
  }, []);

  const addCustomTrigger = useCallback((trigger: Omit<SmartBellCustomTrigger, 'id'>) => {
    const newItem: SmartBellCustomTrigger = {
      ...trigger,
      id: `custom_bell_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setSettings((prev) => ({
      ...prev,
      customTriggers: [...prev.customTriggers, newItem],
    }));
  }, []);

  const updateCustomTrigger = useCallback(
    (id: string, patch: Partial<SmartBellCustomTrigger>) => {
      setSettings((prev) => ({
        ...prev,
        customTriggers: prev.customTriggers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },
    []
  );

  const deleteCustomTrigger = useCallback((id: string) => {
    setSettings((prev) => {
      const target = prev.customTriggers.find((c) => c.id === id);
      if (target?.customAudioId) {
        void deleteCustomBellAudio(target.customAudioId);
      }
      return {
        ...prev,
        customTriggers: prev.customTriggers.filter((c) => c.id !== id),
      };
    });
  }, []);

  const testTrigger = useCallback(
    async (trigger: SmartBellTrigger) => {
      await runBellPlayback(trigger, 'manual');
    },
    [runBellPlayback]
  );

  const broadcastPaAnnouncement = useCallback(
    async (input: PaBroadcastInput) => {
      const nowTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(
        new Date().getMinutes()
      ).padStart(2, '0')}`;
      const synthetic: SmartBellTrigger = {
        id: `pa_${Date.now()}`,
        time: nowTime,
        kind: 'custom',
        labelEn: input.titleEn,
        labelOr: input.titleOr,
        chimeCount: input.chimeCount,
        announcementEn: input.textEn,
        announcementOr: input.textOr,
        announcementHi: input.textHi,
        enabled: true,
        source: 'custom',
      };
      await runBellPlayback(synthetic, 'pa', input.titleEn);
    },
    [runBellPlayback]
  );

  const stopPlayback = useCallback(() => {
    playbackCounterRef.current += 1;
    stopActiveBellPlayback();
    setIsRinging(false);
    setActiveEventLabel(null);
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const getTriggersForDay = useCallback(
    (day: DayId) => buildTriggersFromTimetable(timetableConfig, day, settings),
    [timetableConfig, settings]
  );

  const todayDayId = useMemo(() => getTodayDayId(), [now.getDate()]);
  const todayTriggers = useMemo(
    () => (todayDayId ? buildTriggersFromTimetable(timetableConfig, todayDayId, settings) : []),
    [timetableConfig, todayDayId, settings]
  );
  const nextBell = useMemo(() => findNextScheduledBell(todayTriggers, now), [todayTriggers, now]);

  const value = useMemo<SmartBellContextValue>(
    () => ({
      timetableConfig,
      settings,
      logs,
      now,
      todayDayId,
      todayTriggers,
      nextBell,
      isRinging,
      activeEventLabel,
      wakeLockSupported,
      wakeLockActive,
      workerActive,
      audioKeepAliveActive,
      outputDevices,
      getTriggersForDay,
      toggleActive,
      updateSettings,
      updateTriggerOverride,
      resetTriggerOverrides,
      addCustomTrigger,
      updateCustomTrigger,
      deleteCustomTrigger,
      testTrigger,
      broadcastPaAnnouncement,
      stopPlayback,
      refreshAudioDevices,
      clearLogs,
      syncFromTimetable,
    }),
    [
      timetableConfig,
      settings,
      logs,
      now,
      todayDayId,
      todayTriggers,
      nextBell,
      isRinging,
      activeEventLabel,
      wakeLockSupported,
      wakeLockActive,
      workerActive,
      audioKeepAliveActive,
      outputDevices,
      getTriggersForDay,
      toggleActive,
      updateSettings,
      updateTriggerOverride,
      resetTriggerOverrides,
      addCustomTrigger,
      updateCustomTrigger,
      deleteCustomTrigger,
      testTrigger,
      broadcastPaAnnouncement,
      stopPlayback,
      refreshAudioDevices,
      clearLogs,
      syncFromTimetable,
    ]
  );

  return <SmartBellContext.Provider value={value}>{children}</SmartBellContext.Provider>;
}

export function useSmartBell(): SmartBellContextValue {
  const ctx = useContext(SmartBellContext);
  if (!ctx) {
    throw new Error('useSmartBell must be used within SmartBellProvider');
  }
  return ctx;
}
