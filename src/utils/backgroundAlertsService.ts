export interface ScheduledBackgroundAlert {
  id: string;
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime' | 'smartbell';
  time: string; // HH:MM (24h)
  triggerAtMs?: number; // Exact upcoming Unix epoch timestamp (ms) for Alarms / TimestampTrigger API
  days?: number[]; // 0 = Sun ... 6 = Sat
  enabled: boolean;
  title: string;
  body: string;
  agendaId?: string;
  targetModule?: 'routine' | 'students' | 'teachers' | 'learner';
  tag?: string;
}

export interface BackgroundAlertCapabilities {
  swSupported: boolean;
  swActive: boolean;
  backgroundSyncSupported: boolean;
  periodicSyncSupported: boolean;
  pushSupported: boolean;
  wakeLockSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
}

export type ServiceWorkerIncomingAction =
  | { type: 'SW_ACTION_SNOOZE'; data?: Record<string, unknown> }
  | { type: 'SW_ACTION_MARK_DONE'; data?: Record<string, unknown> }
  | { type: 'SW_ACTION_DISMISS'; data?: Record<string, unknown> }
  | { type: 'SW_ACTION_OPEN_MODULE'; module?: string; data?: Record<string, unknown> }
  | { type: 'SW_ALERT_FIRED'; alert?: ScheduledBackgroundAlert; fireKey?: string }
  | { type: 'SW_ALARM_ASSETS_CACHED'; cachedCount?: number; totalCount?: number }
  | { type: 'SW_SCHEDULE_SYNCED'; totalAlerts?: number; osTriggersScheduled?: number }
  | { type: 'SW_PUSH_RECEIVED'; payload?: Record<string, unknown> };

interface SyncManagerLike {
  register: (tag: string) => Promise<void>;
}

interface PeriodicSyncManagerLike {
  register: (tag: string, options?: { minInterval?: number }) => Promise<void>;
}

type ExtendedServiceWorkerRegistration = ServiceWorkerRegistration & {
  sync?: SyncManagerLike;
  periodicSync?: PeriodicSyncManagerLike;
};

export async function getActiveServiceWorkerRegistration(): Promise<ExtendedServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing as ExtendedServiceWorkerRegistration;
    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);
    return (ready as ExtendedServiceWorkerRegistration | null) ?? null;
  } catch {
    return null;
  }
}

export async function getBackgroundAlertCapabilities(): Promise<BackgroundAlertCapabilities> {
  const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const notificationPermission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  let swActive = false;
  let backgroundSyncSupported = false;
  let periodicSyncSupported = false;
  let pushSupported = false;

  if (swSupported) {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg) {
      swActive = Boolean(reg.active || reg.waiting || reg.installing);
      backgroundSyncSupported = typeof reg.sync?.register === 'function';
      periodicSyncSupported = typeof reg.periodicSync?.register === 'function';
      pushSupported = 'pushManager' in reg;
    }
  }

  return {
    swSupported,
    swActive,
    backgroundSyncSupported,
    periodicSyncSupported,
    pushSupported,
    wakeLockSupported,
    notificationPermission,
  };
}

export async function requestAlertNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * Mirrors all active routine/alarm schedules into the Service Worker IndexedDB
 * and registers Background Sync + Periodic Background Sync when available.
 */
export async function syncScheduleToServiceWorker(
  alerts: ScheduledBackgroundAlert[],
  lang: 'en' | 'or'
): Promise<{ synced: boolean; bgSyncRegistered: boolean; periodicSyncRegistered: boolean }> {
  const reg = await getActiveServiceWorkerRegistration();
  if (!reg) {
    return { synced: false, bgSyncRegistered: false, periodicSyncRegistered: false };
  }

  const targetWorker = reg.active || navigator.serviceWorker.controller || reg.waiting;
  let synced = false;
  if (targetWorker) {
    try {
      targetWorker.postMessage({
        type: 'SYNC_ALERTS_SCHEDULE',
        lang,
        alerts,
      });
      synced = true;
    } catch {
      synced = false;
    }
  }

  let bgSyncRegistered = false;
  if (alerts.some((a) => a.enabled) && typeof reg.sync?.register === 'function') {
    try {
      await reg.sync.register('sahayata-routine-sync');
      bgSyncRegistered = true;
    } catch {
      bgSyncRegistered = false;
    }
  }

  let periodicSyncRegistered = false;
  if (alerts.some((a) => a.enabled) && typeof reg.periodicSync?.register === 'function') {
    try {
      await reg.periodicSync.register('sahayata-routine-periodic-check', {
        minInterval: 15 * 60 * 1000,
      });
      periodicSyncRegistered = true;
    } catch {
      periodicSyncRegistered = false;
    }
  }

  return { synced, bgSyncRegistered, periodicSyncRegistered };
}

export async function markAlertFiredInServiceWorker(fireKey: string): Promise<void> {
  const reg = await getActiveServiceWorkerRegistration();
  const targetWorker = reg?.active || navigator.serviceWorker?.controller;
  if (!targetWorker) return;
  try {
    targetWorker.postMessage({
      type: 'MARK_ALERT_FIRED',
      fireKey,
    });
  } catch {
    // Ignore messaging failure
  }
}

export async function precacheAlarmAssetsInServiceWorker(): Promise<boolean> {
  const reg = await getActiveServiceWorkerRegistration();
  const targetWorker = reg?.active || navigator.serviceWorker?.controller || reg?.waiting;
  if (!targetWorker) return false;
  try {
    targetWorker.postMessage({ type: 'PRECACHE_ALARM_ASSETS' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Displays a persistent OS-level notification through the Service Worker registration
 * (works when tabs are minimized/backgrounded and supports Snooze/Mark Done buttons),
 * falling back to standard Window Notification if SW is unavailable.
 */
export async function dispatchPersistentNotification(payload: {
  id: string;
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime' | 'smartbell';
  title: string;
  body: string;
  time?: string;
  agendaId?: string;
  targetModule?: 'routine' | 'students' | 'teachers' | 'learner';
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const reg = await getActiveServiceWorkerRegistration();
  if (reg?.active) {
    try {
      reg.active.postMessage({
        type: 'SHOW_ALERT_NOTIFICATION',
        payload,
      });
      return true;
    } catch {
      // Fallback below
    }
  }

  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(payload.title, {
        body: payload.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: payload.tag || `sahayata-alert-${payload.id}`,
        silent: false,
        requireInteraction: true,
        data: {
          url: '/?module=routine',
          targetModule: payload.targetModule || 'routine',
          alertId: payload.id,
          agendaId: payload.agendaId || null,
          kind: payload.kind,
        },
      });
      return true;
    } catch {
      // Fallback to direct Notification constructor
    }
  }

  try {
    new Notification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      tag: payload.tag || `sahayata-alert-${payload.id}`,
      silent: false,
      requireInteraction: true,
    });
    return true;
  } catch {
    return false;
  }
}

export function subscribeToServiceWorkerActions(
  handler: (action: ServiceWorkerIncomingAction) => void
): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  const listener = (event: MessageEvent) => {
    const data = event.data as ServiceWorkerIncomingAction | null;
    if (!data || typeof data !== 'object' || !('type' in data)) return;
    handler(data);
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => {
    navigator.serviceWorker.removeEventListener('message', listener);
  };
}

/**
 * Creates a drift-resistant background Web Worker heartbeat that is NOT throttled
 * when the browser tab is hidden or minimized.
 */
export function createPersistentHeartbeatWorker(
  onTick: () => void,
  intervalMs = 1000
): (() => void) | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  try {
    const safeMs = Math.max(500, Math.min(10000, intervalMs));
    const code = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(function() { self.postMessage('tick'); }, ${safeMs});
        } else if (e.data === 'stop') {
          if (timer) clearInterval(timer);
          timer = null;
        }
      };
    `;
    const blob = new Blob([code], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.postMessage('start');

    return () => {
      try {
        worker.postMessage('stop');
        worker.terminate();
      } catch {
        // Ignore
      }
      URL.revokeObjectURL(url);
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* SUB-AUDIBLE AUDIO KEEP-ALIVE (PREVENTS CHROMIUM TAB FREEZING WHEN ARMED)   */
/* -------------------------------------------------------------------------- */

let routineKeepAliveCtx: AudioContext | null = null;
let routineKeepAliveOsc: OscillatorNode | null = null;
let routineKeepAliveGain: GainNode | null = null;

export async function startRoutineAudioKeepAlive(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    if (!routineKeepAliveCtx || routineKeepAliveCtx.state === 'closed') {
      routineKeepAliveCtx = new Ctor();
    }
    if (routineKeepAliveCtx.state === 'suspended') {
      await routineKeepAliveCtx.resume();
    }
    if (routineKeepAliveOsc) return true;

    const osc = routineKeepAliveCtx.createOscillator();
    const gain = routineKeepAliveCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 34;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(routineKeepAliveCtx.destination);
    osc.start();

    routineKeepAliveOsc = osc;
    routineKeepAliveGain = gain;
    return true;
  } catch {
    return false;
  }
}

export function stopRoutineAudioKeepAlive(): void {
  if (routineKeepAliveOsc) {
    try {
      routineKeepAliveOsc.stop();
      routineKeepAliveOsc.disconnect();
    } catch {
      // Ignore
    }
    routineKeepAliveOsc = null;
  }
  if (routineKeepAliveGain) {
    try {
      routineKeepAliveGain.disconnect();
    } catch {
      // Ignore
    }
    routineKeepAliveGain = null;
  }
}
