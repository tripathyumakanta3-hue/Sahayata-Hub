import { useEffect, useState } from 'react';
import { WifiOff, CheckCircle2, X } from 'lucide-react';
import type { Language } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineBannerProps {
  lang: Language;
}

export function OfflineBanner({ lang }: OfflineBannerProps) {
  const isOnline = useOnlineStatus();
  const [offlineReadyToast, setOfflineReadyToast] = useState(false);

  useEffect(() => {
    const handleReady = () => {
      setOfflineReadyToast(true);
    };
    window.addEventListener('pwa:offline-ready', handleReady);
    return () => window.removeEventListener('pwa:offline-ready', handleReady);
  }, []);

  useEffect(() => {
    if (!offlineReadyToast) return;
    const timer = window.setTimeout(() => setOfflineReadyToast(false), 6000);
    return () => window.clearTimeout(timer);
  }, [offlineReadyToast]);

  const isOr = lang === 'or';

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="bg-amber-950 text-amber-50 border-b border-amber-800 px-4 py-2.5"
        >
          <div className="max-w-7xl mx-auto flex items-center gap-3 text-sm font-medium">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
            <span>
              {isOr
                ? 'ଅଫଲାଇନ୍ ମୋଡ୍ — ମୁଖ୍ୟ ପୃଷ୍ଠା, ସାର ହିସାବ, ଧାନ ବ୍ଲାଷ୍ଟ ନମୁନା, ସଙ୍କେତ ଭଣ୍ଡାର ଓ ସଂରକ୍ଷିତ ପାଣିପାଗ ତଥ୍ୟ ଉପଲବ୍ଧ ଅଛି।'
                : 'Offline Mode — Core pages, Fertilizer Calculator, Rice Blast demo, Sign Phrasebook, and saved Weather remain accessible.'}
            </span>
          </div>
        </div>
      )}

      {isOnline && offlineReadyToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-emerald-700 bg-emerald-950 text-white px-4 py-3 shadow-lg flex items-center gap-3 text-sm font-medium"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-300" />
          <span className="flex-1">
            {isOr
              ? 'ଆପ୍ ଅଫଲାଇନ୍ ବ୍ୟବହାର ପାଇଁ ପ୍ରସ୍ତୁତ ହୋଇଗଲା।'
              : 'App is ready for offline use.'}
          </span>
          <button
            type="button"
            onClick={() => setOfflineReadyToast(false)}
            aria-label="Dismiss"
            className="p-1 text-emerald-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
