import { CloudOff, Sparkles, Wifi, WifiOff } from 'lucide-react';
import type { Language } from '../types';
import { useOfflineDemoMode } from '../utils/offlineDemoMode';

interface OfflineDemoModeBarProps {
  lang: Language;
  compact?: boolean;
}

export function OfflineDemoModeBar({ lang, compact = false }: OfflineDemoModeBarProps) {
  const isOr = lang === 'or';
  const { manualOfflineDemo, isBrowserOnline, isOfflineDemoActive, toggleOfflineDemo } =
    useOfflineDemoMode();

  return (
    <div
      className={`rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isOfflineDemoActive
          ? 'border-amber-300 bg-amber-50/90 text-amber-950'
          : 'border-slate-200 bg-slate-50/90 text-slate-800'
      } ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3'}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        {!isBrowserOnline ? (
          <WifiOff className="w-4 h-4 text-amber-800 shrink-0 mt-0.5 sm:mt-0" />
        ) : isOfflineDemoActive ? (
          <CloudOff className="w-4 h-4 text-amber-800 shrink-0 mt-0.5 sm:mt-0" />
        ) : (
          <Sparkles className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5 sm:mt-0" />
        )}

        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold leading-snug">
            {!isBrowserOnline
              ? isOr
                ? 'ଅଫଲାଇନ୍ ମୋଡ୍ ସକ୍ରିୟ · ପୂର୍ବ-ସଂରକ୍ଷିତ AI କ୍ୟାସ୍ ବ୍ୟବହୃତ ହେଉଛି'
                : 'Device Offline · Using Pre-Loaded AI Demo Cache'
              : isOfflineDemoActive
                ? isOr
                  ? 'ଅଫଲାଇନ୍ ଡେମୋ ମୋଡ୍ ଚାଲୁ · ଇଣ୍ଟରନେଟ୍ ବିନା ସମସ୍ତ AI ପରୀକ୍ଷା କରନ୍ତୁ'
                  : 'Offline Demo Mode ON · Running Pre-Loaded Cached AI Data'
                : isOr
                  ? 'ଲାଇଭ୍ AI ମୋଡ୍ ଚାଲୁ · ଇଣ୍ଟରନେଟ୍ ବିନା ପରୀକ୍ଷା ପାଇଁ ଅଫଲାଇନ୍ ଡେମୋ ଚାଲୁ କରନ୍ତୁ'
                  : 'Live AI Mode Active · Switch ON Offline Demo to test without internet'}
          </p>
          {!compact && (
            <p className="text-xs opacity-80 mt-0.5">
              {isOr
                ? 'ଫସଲ ପରାମର୍ଶ, ରୋଗ ପୂର୍ବାନୁମାନ, ଆର୍ଥିକ ପରାମର୍ଶ ଓ ମଣ୍ଡି କ୍ରେତା ସମସ୍ତ ୪ଟି ବିଭାଗରେ ସିଙ୍କ୍ ହୁଏ।'
                : 'Synced across Crop Recommendation, Disease Predictor, Financial Advisor & Mandi Buyer Connector.'}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isOfflineDemoActive}
        disabled={!isBrowserOnline}
        onClick={() => toggleOfflineDemo(!manualOfflineDemo)}
        className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors min-h-[40px] shrink-0 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed ${
          isOfflineDemoActive
            ? 'bg-amber-900 text-white hover:bg-amber-950'
            : 'bg-white border border-slate-300 text-slate-900 hover:bg-slate-100'
        }`}
      >
        {isOfflineDemoActive ? (
          <>
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଅଫଲାଇନ୍ ଡେମୋ: ଚାଲୁ' : 'Offline Demo: ON'}</span>
          </>
        ) : (
          <>
            <Wifi className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{isOr ? 'ଅଫଲାଇନ୍ ଡେମୋ ଚାଲୁ କରନ୍ତୁ' : 'Enable Offline Demo'}</span>
          </>
        )}
      </button>
    </div>
  );
}
