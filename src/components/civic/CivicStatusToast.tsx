import { ArrowRight, MapPin, X } from 'lucide-react';
import type { Language } from '../../types';
import { useCivicIssues } from '../../context/CivicIssuesContext';
import { CIVIC_STATUS_STEPS } from '../../utils/civicTypes';

interface CivicStatusToastProps {
  lang: Language;
  onOpenCivicReport: (reportId: string) => void;
}

export function CivicStatusToast({ lang, onOpenCivicReport }: CivicStatusToastProps) {
  const { activeToast, dismissToast } = useCivicIssues();
  if (!activeToast) return null;

  const isOr = lang === 'or';
  const stepMeta = CIVIC_STATUS_STEPS.find((s) => s.status === activeToast.status);
  const statusLabel = stepMeta ? (isOr ? stepMeta.labelOr : stepMeta.labelEn) : activeToast.status;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print print:hidden fixed top-16 left-4 z-40 w-[calc(100vw-2rem)] max-w-sm bg-white border border-slate-200 rounded-2xl shadow-lg p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
            <MapPin className="w-4 h-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-emerald-800 font-mono tabular-nums">
              {activeToast.trackingCode} · {statusLabel}
            </p>
            <p className="text-sm font-bold text-slate-950 leading-snug line-clamp-2">
              {activeToast.title}
            </p>
            <p className="text-xs text-slate-600 line-clamp-2">{activeToast.note}</p>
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

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500 truncate">{activeToast.authorityName}</span>
        <button
          type="button"
          onClick={() => {
            onOpenCivicReport(activeToast.reportId);
            dismissToast();
          }}
          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isOr ? 'ଟ୍ରାକ୍ କରନ୍ତୁ' : 'View Status'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
