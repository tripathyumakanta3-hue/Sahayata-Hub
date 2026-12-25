/* eslint-disable no-restricted-globals */
/**
 * School Sahayak Precision Offline & Lock-Screen Alarm Service Worker Extension
 * Imported into the Workbox PWA Service Worker via importScripts('/sw-alerts.js').
 *
 * Capabilities:
 *  - Cache API ('sahayata-alarm-assets-v1'): stores all local alarm WAV audio & icons offline
 *  - CacheFirst offline fetch handler for /sounds/*.wav assets (zero network needed)
 *  - Notification Triggers / Alarms API (TimestampTrigger): schedules OS-level timestamped
 *    notifications directly with the host OS when supported, bypassing lock-screen & sleep
 *  - IndexedDB schedule snapshot + Background Sync + Periodic Sync + Push Notifications
 *  - Interactive Lock-Screen Notification actions (Snooze 5 min, Mark Done, Dismiss, Open App)
 */

const SW_ALERTS_DB_NAME = 'sahayata_sw_alerts_db_v1';
const SW_ALERTS_STORE = 'state';
const SW_SCHEDULE_KEY = 'schedule_snapshot';
const SW_FIRED_KEY = 'fired_keys';

const ALARM_ASSETS_CACHE = 'sahayata-alarm-assets-v1';
const ALARM_ASSET_URLS = [
  '/sounds/alarm-sunrise.wav',
  '/sounds/alarm-temple-bell.wav',
  '/sounds/alarm-gentle-harp.wav',
  '/sounds/alarm-agenda-chime.wav',
  '/sounds/alarm-bedtime-lullaby.wav',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/icon.svg',
];

async function precacheAlarmAssets() {
  if (typeof caches === 'undefined') return { cachedCount: 0, totalCount: ALARM_ASSET_URLS.length };
  let cachedCount = 0;
  try {
    const cache = await caches.open(ALARM_ASSETS_CACHE);
    await Promise.all(
      ALARM_ASSET_URLS.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing) {
            cachedCount += 1;
            return;
          }
          const resp = await fetch(new Request(url, { cache: 'reload' }));
          if (resp && resp.ok) {
            await cache.put(url, resp.clone());
            cachedCount += 1;
          }
        } catch {
          // Ignore if currently offline and not yet cached
        }
      })
    );
  } catch {
    // Ignore Cache API errors
  }
  return { cachedCount, totalCount: ALARM_ASSET_URLS.length };
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAlarmAssets());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await precacheAlarmAssets();
      if (typeof caches !== 'undefined') {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((name) => name.startsWith('sahayata-alarm-assets-') && name !== ALARM_ASSETS_CACHE)
            .map((name) => caches.delete(name))
        );
      }
    })()
  );
});

// Serve all /sounds/*.wav alarm audio assets strictly CacheFirst from Cache API
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/sounds/')) return;

  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(ALARM_ASSETS_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;

        const networkResp = await fetch(req);
        if (networkResp && networkResp.ok) {
          await cache.put(req, networkResp.clone());
        }
        return networkResp;
      } catch {
        const fallback = await caches.match(req);
        if (fallback) return fallback;
        return new Response('', { status: 503, statusText: 'Offline Alarm Asset Unavailable' });
      }
    })()
  );
});

function openAlertsDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SW_ALERTS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SW_ALERTS_STORE)) {
        db.createObjectStore(SW_ALERTS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openAlertsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SW_ALERTS_STORE, 'readonly');
      const req = tx.objectStore(SW_ALERTS_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        resolve(req.result ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

async function idbSet(key, value) {
  try {
    const db = await openAlertsDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SW_ALERTS_STORE, 'readwrite');
      tx.objectStore(SW_ALERTS_STORE).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore storage errors inside SW
  }
}

function getTodayDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseHHMMToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return -1;
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

async function broadcastToClients(message) {
  try {
    const clientList = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of clientList) {
      client.postMessage(message);
    }
    return clientList.length;
  } catch {
    return 0;
  }
}

function buildNotificationOptions(payload, triggerTimestampMs) {
  const kind = payload.kind || 'agenda';
  const tag = payload.tag || `sahayata-alert-${payload.id || Date.now()}`;
  const actions = [];
  if (kind === 'agenda' && payload.agendaId) {
    actions.push({ action: 'mark_done', title: 'Mark Done' });
  } else if (kind === 'wake' || kind === 'agenda' || kind === 'winddown' || kind === 'bedtime') {
    actions.push({ action: 'snooze', title: 'Snooze 5 min' });
  }
  actions.push({ action: 'dismiss', title: 'Dismiss' });

  const opts = {
    body: payload.body || 'Scheduled school bell alert is ringing now.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    silent: false,
    renotify: true,
    requireInteraction: true,
    timestamp: triggerTimestampMs || Date.now(),
    vibrate: [450, 180, 450, 180, 650],
    data: {
      url: payload.url || '/dashboard/teacher',
      targetModule: payload.targetModule || 'teachers',
      alertId: payload.id || tag,
      agendaId: payload.agendaId || null,
      kind,
      title: payload.title || 'School Sahayak Alert',
      body: payload.body || '',
      time: payload.time || '',
    },
    actions,
  };

  // Attach native OS Notification Trigger (TimestampTrigger) when scheduling future alarms
  if (
    triggerTimestampMs &&
    triggerTimestampMs > Date.now() + 2000 &&
    typeof self.TimestampTrigger === 'function'
  ) {
    opts.showTrigger = new self.TimestampTrigger(triggerTimestampMs);
  }

  return opts;
}

/**
 * Triggers an immediate audible lock-screen Web Notification that works offline.
 */
async function showAlertNotification(payload) {
  if (!self.registration || typeof self.registration.showNotification !== 'function') {
    return;
  }
  const title = payload.title || 'School Sahayak Alarm';
  const opts = buildNotificationOptions(payload, null);
  await self.registration.showNotification(title, opts);
}

/**
 * Schedules OS-level TimestampTrigger notifications for all upcoming alarms (if supported
 * by the browser's Notification Triggers / Alarms API), clearing stale triggers first so
 * edits/deletions stay strictly synchronized.
 */
async function syncOsTimestampTriggers(alerts) {
  if (
    !self.registration ||
    typeof self.registration.showNotification !== 'function' ||
    typeof self.TimestampTrigger !== 'function'
  ) {
    return 0;
  }

  try {
    // Clear previously scheduled School Sahayak timestamp triggers
    if (typeof self.registration.getNotifications === 'function') {
      const existing = await self.registration.getNotifications({ includeTriggered: true });
      for (const notif of existing) {
        if (notif.tag && notif.tag.startsWith('sahayata-scheduled-')) {
          notif.close();
        }
      }
    }

    let scheduledCount = 0;
    const nowMs = Date.now();
    const maxHorizonMs = nowMs + 24 * 60 * 60 * 1000;

    for (const item of alerts) {
      if (!item || !item.enabled || !item.triggerAtMs) continue;
      if (item.triggerAtMs <= nowMs + 3000 || item.triggerAtMs > maxHorizonMs) continue;

      const scheduledPayload = {
        ...item,
        tag: `sahayata-scheduled-${item.kind}-${item.id}`,
      };
      const opts = buildNotificationOptions(scheduledPayload, item.triggerAtMs);
      await self.registration.showNotification(
        item.title || 'School Sahayak Alarm',
        opts
      );
      scheduledCount += 1;
    }
    return scheduledCount;
  } catch {
    return 0;
  }
}

async function checkDueAlertsInBackground() {
  const snapshot = await idbGet(SW_SCHEDULE_KEY);
  if (!snapshot || !Array.isArray(snapshot.alerts) || snapshot.alerts.length === 0) {
    return;
  }

  const now = new Date();
  const dateKey = getTodayDateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dayOfWeek = now.getDay();

  const firedRecord = (await idbGet(SW_FIRED_KEY)) || { date: dateKey, keys: [] };
  const firedSet = new Set(
    firedRecord.date === dateKey && Array.isArray(firedRecord.keys) ? firedRecord.keys : []
  );

  let changed = false;

  for (const item of snapshot.alerts) {
    if (!item || !item.enabled) continue;
    if (Array.isArray(item.days) && item.days.length > 0 && !item.days.includes(dayOfWeek)) {
      continue;
    }

    const targetMin = parseHHMMToMinutes(item.time);
    if (targetMin < 0) continue;

    // Trigger if we are at the scheduled minute or within a 2-minute sync recovery window
    const diff = nowMin - targetMin;
    if (diff >= 0 && diff <= 2) {
      const fireKey = `${dateKey}::${item.kind}::${item.id}::${item.time}`;
      if (firedSet.has(fireKey)) continue;

      firedSet.add(fireKey);
      changed = true;

      await showAlertNotification(item);
      await broadcastToClients({
        type: 'SW_ALERT_FIRED',
        alert: item,
        fireKey,
      });
    }
  }

  if (changed) {
    await idbSet(SW_FIRED_KEY, {
      date: dateKey,
      keys: Array.from(firedSet),
    });
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'PRECACHE_ALARM_ASSETS') {
    event.waitUntil(
      (async () => {
        const result = await precacheAlarmAssets();
        await broadcastToClients({
          type: 'SW_ALARM_ASSETS_CACHED',
          ...result,
        });
      })()
    );
    return;
  }

  if (data.type === 'SYNC_ALERTS_SCHEDULE') {
    const alerts = Array.isArray(data.alerts) ? data.alerts : [];
    event.waitUntil(
      (async () => {
        await idbSet(SW_SCHEDULE_KEY, {
          updatedAt: Date.now(),
          lang: data.lang || 'en',
          alerts,
        });
        const osTriggersScheduled = await syncOsTimestampTriggers(alerts);
        await broadcastToClients({
          type: 'SW_SCHEDULE_SYNCED',
          totalAlerts: alerts.length,
          osTriggersScheduled,
        });
      })()
    );
    return;
  }

  if (data.type === 'MARK_ALERT_FIRED') {
    event.waitUntil(
      (async () => {
        const now = new Date();
        const dateKey = getTodayDateKey(now);
        const firedRecord = (await idbGet(SW_FIRED_KEY)) || { date: dateKey, keys: [] };
        const firedSet = new Set(
          firedRecord.date === dateKey && Array.isArray(firedRecord.keys) ? firedRecord.keys : []
        );
        if (data.fireKey) {
          firedSet.add(data.fireKey);
          await idbSet(SW_FIRED_KEY, { date: dateKey, keys: Array.from(firedSet) });
        }
      })()
    );
    return;
  }

  if (data.type === 'SHOW_ALERT_NOTIFICATION' && data.payload) {
    event.waitUntil(showAlertNotification(data.payload));
    return;
  }

  if (data.type === 'CHECK_DUE_ALERTS') {
    event.waitUntil(checkDueAlertsInBackground());
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'sahayata-routine-sync') {
    event.waitUntil(checkDueAlertsInBackground());
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'sahayata-routine-periodic-check') {
    event.waitUntil(checkDueAlertsInBackground());
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'School Sahayak Alert',
    body: 'You have a scheduled school bell alert.',
    kind: 'agenda',
    targetModule: 'teachers',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    (async () => {
      await showAlertNotification(payload);
      await broadcastToClients({
        type: 'SW_PUSH_RECEIVED',
        payload,
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const info = (event.notification && event.notification.data) || {};
  event.notification.close();

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const messagePayload =
        action === 'snooze'
          ? { type: 'SW_ACTION_SNOOZE', data: info }
          : action === 'mark_done'
          ? { type: 'SW_ACTION_MARK_DONE', data: info }
          : action === 'dismiss'
          ? { type: 'SW_ACTION_DISMISS', data: info }
          : { type: 'SW_ACTION_OPEN_MODULE', module: info.targetModule || 'teachers', data: info };

      if (clientList.length > 0) {
        const targetClient = clientList[0];
        if (
          action !== 'snooze' &&
          action !== 'mark_done' &&
          action !== 'dismiss' &&
          typeof targetClient.focus === 'function'
        ) {
          await targetClient.focus();
        }
        for (const client of clientList) {
          client.postMessage(messagePayload);
        }
        return;
      }

      if (action !== 'dismiss' && self.clients.openWindow) {
        const dest = info.url || '/dashboard/teacher';
        await self.clients.openWindow(dest);
      }
    })()
  );
});
