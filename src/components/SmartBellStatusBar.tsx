import { BellRing, Pause, Square, Volume2 } from 'lucide-react';
import type { Language } from '../types';
import { useSmartBell } from '../context/SmartBellContext';
import { formatCountdownSeconds } from '../utils/smartBellEngine';

interface SmartBellStatusBarProps {
  lang: Language;
  onOpenScheduler: () => void;
}

export function SmartBellStatusBar({ lang, onOpenScheduler }: SmartBellStatusBarProps) {
  const {
    settings,
    isRinging,
    activeEventLabel,
    nextBell,
    todayDayId,
    wakeLockActive,
    workerActive,
    audioKeepAliveActive,
    stopPlayback,
    toggleActive,
  } = useSmartBell();

  if (!settings.isActive && !isRinging) return null;

  const isOr = lang === 'or';
  const protectionLabels: string[] = [];
  if (workerActive) protectionLabels.push(isOr ? 'ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ସେବା' : 'Background Service');
  if (wakeLockActive) protectionLabels.push(isOr ? 'ସ୍କ୍ରିନ୍ ସକ୍ରିୟ' : 'Wake Lock');
  if (audioKeepAliveActive) protectionLabels.push(isOr ? 'ଅଡିଓ ସକ୍ରିୟ' : 'Audio Ready');

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print print:hidden border-b transition-colors ${
        isRinging
          ? 'bg-amber-900 border-amber-800 text-white'
          : 'bg-emerald-950 border-emerald-900 text-white'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="inline-flex items-center gap-2 font-extrabold text-xs sm:text-sm whitespace-nowrap">
            {isRinging ? (
              <Volume2 className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={2.4} />
            ) : (
              <BellRing className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={2.4} />
            )}
            <span>
              {isRinging
                ? isOr
                  ? `ବେଲ୍ ବାଜୁଛି: ${activeEventLabel ?? ''}`
                  : `Ringing Now: ${activeEventLabel ?? ''}`
                : isOr
                ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସକ୍ରିୟ (Smart Bell Active)'
                : 'Smart Bell Active'}
            </span>
          </div>

          <span className="hidden sm:inline text-white/35">|</span>

          <div className="text-xs sm:text-sm text-emerald-100/95 font-medium truncate">
            {nextBell ? (
              <span>
                {isOr ? 'ପରବର୍ତ୍ତୀ:' : 'Next:'}{' '}
                <strong className="font-bold text-white">
                  {isOr ? nextBell.trigger.labelOr : nextBell.trigger.labelEn}
                </strong>{' '}
                · <span className="font-mono-tabular font-semibold">{nextBell.time12h}</span> ·{' '}
                <span className="font-mono-tabular text-emerald-300 font-bold">
                  {isOr ? 'ବାକି' : 'in'} {formatCountdownSeconds(nextBell.secondsUntil)}
                </span>
              </span>
            ) : !todayDayId ? (
              <span>
                {isOr ? 'ରବିବାର ଛୁଟି — ସୋମବାର ସ୍ୱୟଂଚାଳିତ ଆରମ୍ଭ ହେବ' : 'Sunday Holiday — Auto-resumes Monday'}
              </span>
            ) : (
              <span>
                {isOr ? 'ଆଜିର ସମସ୍ତ ବେଲ୍ ସମାପ୍ତ ହୋଇଛି' : 'All scheduled bells completed for today'}
              </span>
            )}
          </div>

          {protectionLabels.length > 0 && !isRinging && (
            <span className="hidden lg:inline text-[11px] font-medium text-emerald-300/85">
              · {protectionLabels.join(' · ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRinging && (
            <button
              type="button"
              onClick={stopPlayback}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[34px]"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenScheduler}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[34px]"
          >
            <span>{isOr ? 'ବେଲ୍ ସେଟଅପ୍' : 'Scheduler'}</span>
          </button>

          {settings.isActive && (
            <button
              type="button"
              onClick={() => void toggleActive(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-100 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[34px]"
              title={isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସ୍ଥଗିତ କରନ୍ତୁ' : 'Pause Smart Bell Service'}
            >
              <Pause className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isOr ? 'ବିରତି' : 'Pause'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
