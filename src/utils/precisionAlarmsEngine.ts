import type { ScheduledBackgroundAlert } from './backgroundAlertsService';

export type WakeLockMode = 'smart_pulse' | 'always_on' | 'off';

export type WakeLockPulseReason =
  | 'off'
  | 'no_alarms'
  | 'always_on'
  | 'active_ringing'
  | 'pre_alarm_pulse'
  | 'post_alarm_hold'
  | 'standby_sleeping';

export type AlarmSchedulerApiMode =
  | 'timestamp-trigger'
  | 'browser-alarms-api'
  | 'precision-worker-sw';

interface NativeAlarmsApiLike {
  create: (name: string, alarmInfo: { when: number }) => void;
  clearAll?: () => Promise<boolean> | void;
  getAll?: (cb?: (alarms: Array<{ name: string }>) => void) => Promise<Array<{ name: string }>> | void;
  clear?: (name: string) => Promise<boolean> | void;
  onAlarm?: {
    addListener: (cb: (alarm: { name: string }) => void) => void;
    removeListener: (cb: (alarm: { name: string }) => void) => void;
  };
}

function getNativeBrowserAlarmsApi(): NativeAlarmsApiLike | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    chrome?: { alarms?: NativeAlarmsApiLike };
    browser?: { alarms?: NativeAlarmsApiLike };
  };
  const api = g.chrome?.alarms || g.browser?.alarms;
  if (api && typeof api.create === 'function') {
    return api;
  }
  return null;
}

export function isTimestampTriggerSupported(): boolean {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  const hasShowTrigger = 'showTrigger' in Notification.prototype;
  const hasCtor =
    typeof (window as unknown as { TimestampTrigger?: unknown }).TimestampTrigger === 'function';
  return hasShowTrigger && hasCtor;
}

export function detectAlarmApiMode(): AlarmSchedulerApiMode {
  if (isTimestampTriggerSupported()) return 'timestamp-trigger';
  if (getNativeBrowserAlarmsApi()) return 'browser-alarms-api';
  return 'precision-worker-sw';
}

/**
 * Computes the exact next upcoming wall-clock Unix epoch timestamp (ms) for an HH:MM
 * alarm, respecting optional active days of the week (0 = Sunday .. 6 = Saturday).
 */
export function computeNextOccurrenceMs(
  hhmm: string,
  days?: number[],
  now = new Date()
): number | null {
  const parts = hhmm.split(':');
  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }

  const nowMs = now.getTime();
  const allowedDays = Array.isArray(days) && days.length > 0 ? days : null;

  for (let offsetDays = 0; offsetDays <= 7; offsetDays += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offsetDays,
      hour,
      minute,
      0,
      0
    );
    if (allowedDays && !allowedDays.includes(candidate.getDay())) {
      continue;
    }
    if (candidate.getTime() > nowMs) {
      return candidate.getTime();
    }
  }
  return null;
}

/**
 * Registers exact-timestamp alarms with the native Browser Alarms API (chrome.alarms /
 * browser.alarms) whenever available in installed PWA/WebExtension runtimes.
 */
export async function syncNativeBrowserAlarmsApi(
  alerts: ScheduledBackgroundAlert[]
): Promise<number> {
  const api = getNativeBrowserAlarmsApi();
  if (!api) return 0;

  try {
    // Clear any previously registered Sahayata alarms
    if (typeof api.getAll === 'function' && typeof api.clear === 'function') {
      const existing = await new Promise<Array<{ name: string }>>((resolve) => {
        try {
          const maybePromise = api.getAll!((list) => resolve(list || []));
          if (maybePromise && typeof (maybePromise as Promise<Array<{ name: string }>>).then === 'function') {
            (maybePromise as Promise<Array<{ name: string }>>).then((list) => resolve(list || [])).catch(() => resolve([]));
          }
        } catch {
          resolve([]);
        }
      });
      for (const al of existing) {
        if (al.name.startsWith('sahayata-alarm::')) {
          await api.clear(al.name);
        }
      }
    }

    let registered = 0;
    const nowMs = Date.now();
    for (const item of alerts) {
      if (!item.enabled || !item.triggerAtMs || item.triggerAtMs <= nowMs + 1000) continue;
      api.create(`sahayata-alarm::${item.kind}::${item.id}`, {
        when: item.triggerAtMs,
      });
      registered += 1;
    }
    return registered;
  } catch {
    return 0;
  }
}

export function subscribeNativeBrowserAlarmsApi(
  onAlarmName: (alarmName: string) => void
): () => void {
  const api = getNativeBrowserAlarmsApi();
  if (!api?.onAlarm) return () => {};

  const listener = (alarm: { name: string }) => {
    if (alarm?.name?.startsWith('sahayata-alarm::')) {
      onAlarmName(alarm.name);
    }
  };

  try {
    api.onAlarm.addListener(listener);
    return () => {
      try {
        api.onAlarm?.removeListener(listener);
      } catch {
        // Ignore
      }
    };
  } catch {
    return () => {};
  }
}

/**
 * Evaluates whether the Screen Wake Lock API should be held right now.
 * In 'smart_pulse' mode, the device stays free to sleep normally and briefly wakes
 * 60 seconds before a scheduled alarm (and stays awake while ringing + 45s buffer),
 * guaranteeing precise execution even with the screen off while saving battery.
 */
export function evaluateSmartWakeLockState(params: {
  wakeLockMode: WakeLockMode;
  hasScheduledAlerts: boolean;
  isRinging: boolean;
  nextAlertSecondsUntil: number | null;
  preWakeLeadSeconds?: number;
  recentTriggerUntilMs: number;
  nowMs: number;
}): { shouldHold: boolean; reason: WakeLockPulseReason } {
  const leadSec = params.preWakeLeadSeconds ?? 60;

  if (params.wakeLockMode === 'off') {
    return { shouldHold: false, reason: 'off' };
  }

  if (params.isRinging) {
    return { shouldHold: true, reason: 'active_ringing' };
  }

  if (params.nowMs < params.recentTriggerUntilMs) {
    return { shouldHold: true, reason: 'post_alarm_hold' };
  }

  if (!params.hasScheduledAlerts) {
    return { shouldHold: false, reason: 'no_alarms' };
  }

  if (params.wakeLockMode === 'always_on') {
    return { shouldHold: true, reason: 'always_on' };
  }

  // 'smart_pulse': briefly wake device in the pre-alarm lead window
  if (params.nextAlertSecondsUntil !== null && params.nextAlertSecondsUntil <= leadSec) {
    return { shouldHold: true, reason: 'pre_alarm_pulse' };
  }

  return { shouldHold: false, reason: 'standby_sleeping' };
}
