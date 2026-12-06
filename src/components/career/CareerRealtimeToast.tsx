import { Briefcase, ArrowRight, X } from 'lucide-react';
import type { Language } from '../../types';
import { useCareerOpportunity } from '../../context/CareerOpportunityContext';

interface CareerRealtimeToastProps {
  lang: Language;
  onOpenCareerMatch: (jobId: string) => void;
}

export function CareerRealtimeToast({ lang, onOpenCareerMatch }: CareerRealtimeToastProps) {
  const { activeToast, dismissToast, markNotificationRead } = useCareerOpportunity();
  if (!activeToast) return null;

  const isOr = lang === 'or';

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print print:hidden fixed top-16 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm bg-white border border-slate-200 rounded-2xl shadow-lg p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0 mt-0.5">
            <Briefcase className="w-4 h-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-emerald-800 font-mono tabular-nums">
              {activeToast.matchScore}% {isOr ? 'ନୂତନ ଚାକିରି ମ୍ୟାଚ୍' : 'New Vacancy Match'} ·{' '}
              {activeToast.sector === 'government' ? 'Govt' : 'Private'}
            </p>
            <p className="text-sm font-bold text-slate-950 leading-snug line-clamp-2">
              {activeToast.jobTitle}
            </p>
            <p className="text-xs text-slate-600 truncate">
              {activeToast.organization} · {activeToast.location}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissToast}
          aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={dismissToast}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer min-h-[34px]"
        >
          {isOr ? 'ପରେ ଦେଖିବି' : 'Dismiss'}
        </button>
        <button
          type="button"
          onClick={() => {
            markNotificationRead(activeToast.id);
            dismissToast();
            onOpenCareerMatch(activeToast.jobId);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[34px]"
        >
          <span>{isOr ? 'ବିବରଣୀ ଦେଖନ୍ତୁ' : 'Inspect Match'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
