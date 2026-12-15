import { useCallback, useEffect, useState } from 'react';

const OFFLINE_DEMO_KEY = 'sahayata_offline_ai_demo_mode_v1';
const OFFLINE_DEMO_EVENT = 'sahayata:offline-demo-mode-change';

export function readOfflineDemoPreference(): boolean {
  try {
    const saved = localStorage.getItem(OFFLINE_DEMO_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    // ignore storage errors
  }
  // Default to enabled when browser starts offline so judges can test immediately
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  return false;
}

export function setOfflineDemoPreference(enabled: boolean): void {
  try {
    localStorage.setItem(OFFLINE_DEMO_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_DEMO_EVENT, { detail: enabled }));
  }
}

/**
 * Shared hook synchronizing Offline Demo Mode across all 4 integrated AI features:
 * Crop Recommendation, Disease Predictor, Financial Advisor, and Mandi Buyer Connector.
 */
export function useOfflineDemoMode() {
  const [manualOfflineDemo, setManualOfflineDemo] = useState<boolean>(() =>
    readOfflineDemoPreference()
  );
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setManualOfflineDemo(detail);
      } else {
        setManualOfflineDemo(readOfflineDemoPreference());
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(OFFLINE_DEMO_EVENT, onSync);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(OFFLINE_DEMO_EVENT, onSync);
    };
  }, []);

  const toggleOfflineDemo = useCallback((next?: boolean) => {
    const target = typeof next === 'boolean' ? next : !readOfflineDemoPreference();
    setManualOfflineDemo(target);
    setOfflineDemoPreference(target);
  }, []);

  const isOfflineDemoActive = manualOfflineDemo || !isBrowserOnline;

  return {
    manualOfflineDemo,
    isBrowserOnline,
    isOfflineDemoActive,
    toggleOfflineDemo,
  };
}
