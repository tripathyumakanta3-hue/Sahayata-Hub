import { BellRing, CheckCircle2, Clock, Moon } from 'lucide-react';
import type { Language, ModuleId } from '../types';
import { useSmartRoutine } from '../context/SmartRoutineContext';
import { formatHHMM12 } from '../utils/routineEngine';

interface GlobalRoutineAlertBannerProps {
  lang: Language;
  activeModule: ModuleId;
  onOpenRoutine: () => void;
}

export function GlobalRoutineAlertBanner({
  lang,
  activeModule,
  onOpenRoutine,
}: GlobalRoutineAlertBannerProps) {
  const {
    activeTrigger,
    snoozeActiveTrigger,
    dismissActiveTrigger,
    markAgendaDoneFromAlert,
  } = useSmartRoutine();

  // Only occupy viewport space when an alarm/routine reminder is actively firing
  // (keeps mobile sticky surface well within the 15% cap during normal browsing)
  if (!activeTrigger) return null;

  const isOr = lang === 'or';
  const isBedtime = activeTrigger.kind === 'bedtime' || activeTrigger.kind === 'winddown';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`no-print print:hidden border-b transition-colors ${
        isBedtime
          ? 'bg-indigo-950 border-indigo-900 text-white'
          : 'bg-amber-950 border-amber-900 text-white'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isBedtime ? 'bg-indigo-700 text-white' : 'bg-amber-600 text-white'
            }`}
          >
            {isBedtime ? (
              <Moon className="w-5 h-5" strokeWidth={2.3} />
            ) : (
              <BellRing className="w-5 h-5" strokeWidth={2.3} />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-200 font-mono-tabular">
              {activeTrigger.time ? formatHHMM12(activeTrigger.time) : ''} ·{' '}
              {isOr ? 'ସ୍ମାର୍ଟ ରୁଟିନ୍ ଆଲର୍ଟ' : 'Smart Routine Alert'}
            </p>
            <p className="text-sm sm:text-base font-extrabold text-white truncate">
              {activeTrigger.title}
            </p>
            <p className="text-xs text-slate-200 line-clamp-1">{activeTrigger.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTrigger.kind === 'agenda' && activeTrigger.agendaId && (
            <button
              type="button"
              onClick={() => markAgendaDoneFromAlert(activeTrigger.agendaId!)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Mark Done'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => snoozeActiveTrigger(5)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{isOr ? '୫ ମି. ପରେ' : 'Snooze 5m'}</span>
          </button>

          {activeModule !== 'routine' && (
            <button
              type="button"
              onClick={onOpenRoutine}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <span>{isOr ? 'ରୁଟିନ୍ ଖୋଲନ୍ତୁ' : 'Open Routine'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={dismissActiveTrigger}
            className="rounded-xl bg-white text-slate-950 hover:bg-slate-100 px-3.5 py-2 text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
          </button>
        </div>
      </div>
    </div>
  );
}
