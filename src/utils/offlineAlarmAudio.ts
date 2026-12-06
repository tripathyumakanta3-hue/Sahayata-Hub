import {
  playAgendaAlertChime,
  playBedtimeLullabyChime,
  playWakeAlarmTone,
  type WakeToneId,
} from './routineEngine';
import { precacheAlarmAssetsInServiceWorker } from './backgroundAlertsService';

export const ALARM_ASSETS_CACHE_NAME = 'sahayata-alarm-assets-v1';

export const ALARM_SOUND_PATHS = {
  sunrise: '/sounds/alarm-sunrise.wav',
  temple_bell: '/sounds/alarm-temple-bell.wav',
  gentle_harp: '/sounds/alarm-gentle-harp.wav',
  agenda: '/sounds/alarm-agenda-chime.wav',
  bedtime: '/sounds/alarm-bedtime-lullaby.wav',
} as const;

export const OFFLINE_ALARM_AUDIO_URLS: string[] = [
  ALARM_SOUND_PATHS.sunrise,
  ALARM_SOUND_PATHS.temple_bell,
  ALARM_SOUND_PATHS.gentle_harp,
  ALARM_SOUND_PATHS.agenda,
  ALARM_SOUND_PATHS.bedtime,
];

const OFFLINE_ICON_URLS = ['/pwa-192x192.png', '/icon.svg'];

export interface OfflineAlarmCacheStatus {
  cacheSupported: boolean;
  cachedCount: number;
  totalCount: number;
  ready: boolean;
}

/**
 * Ensures all local WAV alarm tones and notification icons are stored in the browser Cache API
 * ('sahayata-alarm-assets-v1') and triggers Service Worker cache synchronization so alarms
 * play audibly with zero network connectivity.
 */
export async function ensureAlarmAssetsCached(
  forceRefresh = false
): Promise<OfflineAlarmCacheStatus> {
  const totalCount = OFFLINE_ALARM_AUDIO_URLS.length;
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cacheSupported: false, cachedCount: 0, totalCount, ready: false };
  }

  let cachedCount = 0;
  try {
    const cache = await caches.open(ALARM_ASSETS_CACHE_NAME);

    // Cache all 5 alarm WAV audio tracks
    await Promise.all(
      OFFLINE_ALARM_AUDIO_URLS.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing && !forceRefresh) {
            cachedCount += 1;
            return;
          }
          const resp = await fetch(new Request(url, { cache: forceRefresh ? 'reload' : 'default' }));
          if (resp.ok) {
            await cache.put(url, resp.clone());
            cachedCount += 1;
          } else if (existing) {
            cachedCount += 1;
          }
        } catch {
          const fallback = await cache.match(url);
          if (fallback) cachedCount += 1;
        }
      })
    );

    // Cache lock-screen notification icons alongside audio
    await Promise.all(
      OFFLINE_ICON_URLS.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing && !forceRefresh) return;
          const resp = await fetch(url);
          if (resp.ok) await cache.put(url, resp.clone());
        } catch {
          // Ignore icon offline fetch error if already cached
        }
      })
    );
  } catch {
    // Ignore Cache API quota errors
  }

  // Also tell the active Service Worker to sync its Cache API view
  void precacheAlarmAssetsInServiceWorker();

  return {
    cacheSupported: true,
    cachedCount,
    totalCount,
    ready: cachedCount === totalCount,
  };
}

let activeAlarmAudio: HTMLAudioElement | null = null;
let activeAlarmBlobUrl: string | null = null;
let activeAutoStopTimer: number | null = null;

function clearMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('pause', null);
    navigator.mediaSession.setActionHandler('stop', null);
    navigator.mediaSession.setActionHandler('nexttrack', null);
  } catch {
    // Ignore unsupported media session actions
  }
}

export function stopLockScreenOfflineAlarm(): void {
  if (activeAutoStopTimer !== null) {
    window.clearTimeout(activeAutoStopTimer);
    activeAutoStopTimer = null;
  }
  if (activeAlarmAudio) {
    try {
      activeAlarmAudio.pause();
      activeAlarmAudio.currentTime = 0;
      activeAlarmAudio.src = '';
    } catch {
      // Ignore
    }
    activeAlarmAudio = null;
  }
  if (activeAlarmBlobUrl) {
    URL.revokeObjectURL(activeAlarmBlobUrl);
    activeAlarmBlobUrl = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }
  clearMediaSession();
}

function resolveAlarmAssetPath(
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime',
  tone?: WakeToneId
): string {
  if (kind === 'wake') {
    if (tone === 'temple_bell') return ALARM_SOUND_PATHS.temple_bell;
    if (tone === 'gentle_harp') return ALARM_SOUND_PATHS.gentle_harp;
    return ALARM_SOUND_PATHS.sunrise;
  }
  if (kind === 'bedtime' || kind === 'winddown') {
    return ALARM_SOUND_PATHS.bedtime;
  }
  return ALARM_SOUND_PATHS.agenda;
}

function triggerSynthFallback(
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime',
  tone?: WakeToneId
): void {
  if (kind === 'wake') {
    playWakeAlarmTone(tone || 'sunrise');
  } else if (kind === 'bedtime' || kind === 'winddown') {
    playBedtimeLullabyChime();
  } else {
    playAgendaAlertChime();
  }
}

export interface LockScreenAlarmPlayOptions {
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime';
  tone?: WakeToneId;
  title: string;
  subtitle: string;
  loop?: boolean;
  onDismiss?: () => void;
  onSnooze?: () => void;
}

/**
 * Plays the cached offline WAV alarm tone via HTMLAudioElement (pulled directly from Cache API
 * so it works 100% offline) and activates the Media Session API for lock-screen metadata and
 * Dismiss / Snooze controls, falling back to Web Audio synthesis if needed.
 */
export async function playLockScreenOfflineAlarm(
  options: LockScreenAlarmPlayOptions
): Promise<boolean> {
  stopLockScreenOfflineAlarm();

  const assetUrl = resolveAlarmAssetPath(options.kind, options.tone);
  let audioSrc = assetUrl;

  // Read directly from Cache API first so playback never touches the network when offline
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(ALARM_ASSETS_CACHE_NAME);
      const cachedResp = (await cache.match(assetUrl)) || (await caches.match(assetUrl));
      if (cachedResp) {
        const blob = await cachedResp.blob();
        activeAlarmBlobUrl = URL.createObjectURL(blob);
        audioSrc = activeAlarmBlobUrl;
      }
    } catch {
      // Fall back to direct URL (also intercepted CacheFirst by SW)
    }
  }

  // Trigger tactile vibration on mobile devices
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([450, 180, 450, 180, 650]);
    } catch {
      // Ignore
    }
  }

  const audio = new Audio(audioSrc);
  audio.loop = options.loop ?? true;
  audio.volume = 1.0;
  audio.preload = 'auto';
  activeAlarmAudio = audio;

  // Register native lock-screen Media Session controls (Android / iOS / Desktop)
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: options.title,
          artist: 'Sahayata Hub Offline Alarm',
          album: options.subtitle,
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => {
        stopLockScreenOfflineAlarm();
        options.onDismiss?.();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        stopLockScreenOfflineAlarm();
        options.onDismiss?.();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        stopLockScreenOfflineAlarm();
        options.onSnooze?.();
      });
    } catch {
      // Ignore unsupported Media Session features
    }
  }

  // Safety auto-silence after 90 seconds if left unattended
  activeAutoStopTimer = window.setTimeout(() => {
    stopLockScreenOfflineAlarm();
  }, 90_000);

  try {
    await audio.play();
    return true;
  } catch {
    // Browser autoplay blocked HTMLAudioElement — play Web Audio synth chime immediately
    stopLockScreenOfflineAlarm();
    triggerSynthFallback(options.kind, options.tone);
    return false;
  }
}
