import { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  ExternalLink,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Volume2,
  Square,
  BellRing,
  FastForward,
  Image as ImageIcon,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  CIVIC_CATEGORIES,
  CIVIC_STATUS_STEPS,
  buildSafeOsmCoordinateUrl,
  type CivicCategoryId,
  type CivicReportRecord,
  type CivicStatus,
} from '../../utils/civicTypes';
import { speakText, stopSpeaking } from '../../utils/speech';

interface CivicTrackerPanelProps {
  lang: Language;
  reports: CivicReportRecord[];
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
  onEscalate: (reportId: string) => Promise<void>;
  onConfirmResolution: (reportId: string) => Promise<void>;
  onSimulateNextStep: (reportId: string) => Promise<void>;
  onCreateNew: () => void;
}

function getStatusTextClass(status: CivicStatus): string {
  switch (status) {
    case 'RESOLVED':
      return 'text-emerald-700';
    case 'IN_PROGRESS':
    case 'CREW_DISPATCHED':
      return 'text-amber-700';
    case 'ACKNOWLEDGED':
      return 'text-sky-700';
    default:
      return 'text-slate-700';
  }
}

function getStatusLabel(status: CivicStatus, isOr: boolean): string {
  const found = CIVIC_STATUS_STEPS.find((s) => s.status === status);
  if (!found) return status;
  return isOr ? found.labelOr : found.labelEn;
}

function getCategoryLabel(category: CivicCategoryId, isOr: boolean): string {
  const found = CIVIC_CATEGORIES.find((c) => c.id === category);
  if (!found) return category;
  return isOr ? found.labelOr : found.labelEn;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function CivicTrackerPanel({
  lang,
  reports,
  selectedReportId,
  onSelectReport,
  onEscalate,
  onConfirmResolution,
  onSimulateNextStep,
  onCreateNew,
}: CivicTrackerPanelProps) {
  const isOr = lang === 'or';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CivicStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CivicCategoryId>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.trackingCode.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.wardOrPanchayat.toLowerCase().includes(q) ||
        r.authority.authorityName.toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter, categoryFilter]);

  const activeReport = useMemo(() => {
    if (selectedReportId) {
      const match = filtered.find((r) => r.id === selectedReportId) || reports.find((r) => r.id === selectedReportId);
      if (match) return match;
    }
    return filtered[0] ?? null;
  }, [filtered, reports, selectedReportId]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(code);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleSpeakReport = (report: CivicReportRecord) => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const latest = report.timeline[report.timeline.length - 1];
    const message = isOr
      ? `ଅଭିଯୋଗ ନମ୍ବର ${report.trackingCode}। ${report.title}। ବର୍ତ୍ତମାନ ସ୍ଥିତି: ${getStatusLabel(report.status, true)}। ଦାୟିତ୍ୱପ୍ରାପ୍ତ କର୍ତ୍ତୃପକ୍ଷ: ${report.authority.authorityNameOr}।`
      : `Grievance ${report.trackingCode}. ${report.title}. Current status: ${getStatusLabel(report.status, false)}. Routed to ${report.authority.authorityName}. Latest update: ${latest?.note || ''}`;
    setSpeaking(true);
    void speakText(message, lang, {
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  if (reports.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
        <p className="text-base font-bold text-slate-900">
          {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଭିଯୋଗ ଦାଖଲ ହୋଇନାହିଁ' : 'No civic grievances submitted yet'}
        </p>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          {isOr
            ? 'ଆପଣଙ୍କ ପ୍ରଥମ ଜିଓ-ଟ୍ୟାଗ୍ ନାଗରିକ ସମସ୍ୟା ଦାଖଲ କରନ୍ତୁ ଏବଂ କର୍ତ୍ତୃପକ୍ଷଙ୍କ ପଦକ୍ଷେପ ଲାଇଭ୍ ଟ୍ରାକ୍ କରନ୍ତୁ।'
            : 'Submit your first geo-tagged civic issue to see automatic authority routing and live resolution progress.'}
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
        >
          {isOr ? 'ପ୍ରଥମ ଅଭିଯୋଗ ଦାଖଲ କରନ୍ତୁ' : 'Submit First Grievance'}
        </button>
      </div>
    );
  }

  const activeStepIndex = activeReport
    ? CIVIC_STATUS_STEPS.findIndex((s) => s.status === activeReport.status)
    : 0;

  return (
    <div className="space-y-4">
      {/* SEARCH & FILTER BAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isOr
                ? 'ଟ୍ରାକିଂ ID (CIV-2026-...), ଅଞ୍ଚଳ କିମ୍ବା କର୍ତ୍ତୃପକ୍ଷ ଖୋଜନ୍ତୁ...'
                : 'Search by Tracking ID (CIV-2026-...), ward, district, or authority...'
            }
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={isOr ? 'ସ୍ଥିତି ଫିଲ୍ଟର୍' : 'Filter by status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CivicStatus)}
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-700"
          >
            <option value="ALL">{isOr ? 'ସବୁ ସ୍ଥିତି' : 'All Statuses'}</option>
            {CIVIC_STATUS_STEPS.map((s) => (
              <option key={s.status} value={s.status}>
                {isOr ? s.labelOr : s.labelEn}
              </option>
            ))}
          </select>

          <select
            aria-label={isOr ? 'ବର୍ଗ ଫିଲ୍ଟର୍' : 'Filter by category'}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | CivicCategoryId)}
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-700"
          >
            <option value="ALL">{isOr ? 'ସବୁ ବର୍ଗ' : 'All Categories'}</option>
            {CIVIC_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {isOr ? c.labelOr : c.labelEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SPLIT LIST + REAL-TIME DETAIL INSPECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT LIST */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              {isOr ? 'ଏହି ଫିଲ୍ଟର୍ ସହିତ କୌଣସି ଅଭିଯୋଗ ମିଳିଲା ନାହିଁ।' : 'No matching grievances found.'}
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = activeReport?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectReport(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-slate-50' : 'bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {item.trackingCode}
                    </span>
                    <span className={`font-semibold ${getStatusTextClass(item.status)}`}>
                      {getStatusLabel(item.status, isOr)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-950 mt-1 line-clamp-2 leading-snug">
                    {item.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1.5">
                    <span>{getCategoryLabel(item.category, isOr)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[180px]">{item.wardOrPanchayat}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDateTime(item.updatedAt)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* RIGHT REAL-TIME TRACKING DETAIL */}
        {activeReport && (
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {activeReport.trackingCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getCategoryLabel(activeReport.category, isOr)}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getStatusTextClass(activeReport.status)}`}>
                    {getStatusLabel(activeReport.status, isOr)}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-950 leading-snug">
                  {activeReport.title}
                </h3>
                <p className="text-xs text-slate-600">
                  {activeReport.wardOrPanchayat}, {activeReport.district}
                  {activeReport.landmark ? ` · ${activeReport.landmark}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyCode(activeReport.trackingCode)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  {copiedId === activeReport.trackingCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === activeReport.trackingCode ? 'Copied' : 'Copy ID'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSpeakReport(activeReport)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{speaking ? (isOr ? 'ବନ୍ଦ' : 'Stop') : isOr ? 'ଶୁଣନ୍ତୁ' : 'Listen'}</span>
                </button>
              </div>
            </div>

            {/* 6-STAGE PROGRESS STEPPER */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-800">
                  {isOr ? 'ରିଅଲ୍-ଟାଇମ୍ ସମାଧାନ ପ୍ରଗତି' : 'Real-Time Resolution Progress'}
                </span>
                <span className="font-mono tabular-nums">
                  {Math.round(((Math.max(0, activeStepIndex) + 1) / CIVIC_STATUS_STEPS.length) * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {CIVIC_STATUS_STEPS.map((step, idx) => {
                  const done = idx <= activeStepIndex;
                  const current = idx === activeStepIndex;
                  return (
                    <div key={step.status} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-emerald-700' : 'bg-slate-200'
                        }`}
                      />
                      <p
                        className={`text-[11px] leading-tight ${
                          current
                            ? 'font-bold text-slate-950'
                            : done
                            ? 'font-medium text-emerald-800'
                            : 'text-slate-400'
                        }`}
                      >
                        {isOr ? step.labelOr : step.labelEn}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ROUTED AUTHORITY & GEO EVIDENCE SUMMARY */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-slate-500">
                  {isOr ? 'ପ୍ରେରିତ ସ୍ଥାନୀୟ କର୍ତ୍ତୃପକ୍ଷ' : 'Routed Local Authority'}
                </p>
                <p className="text-sm font-bold text-slate-950">
                  {isOr ? activeReport.authority.authorityNameOr : activeReport.authority.authorityName}
                </p>
                <p className="text-slate-600">
                  {isOr ? activeReport.authority.departmentOr : activeReport.authority.department}
                </p>
                <p className="font-mono tabular-nums text-slate-500">
                  Receipt: {activeReport.authority.dispatchReceiptId} · SLA {activeReport.authority.slaHours}h · Helpline {activeReport.authority.helpline}
                </p>
                {activeReport.assignedCrew && (
                  <p className="text-emerald-800 font-semibold pt-0.5">
                    {isOr ? 'ନିୟୋଜିତ ଦଳ:' : 'Assigned Crew:'} {activeReport.assignedCrew}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-500">
                  {isOr ? 'ଜିଓ-ଟ୍ୟାଗ୍ ସ୍ଥାନ' : 'Geo-Tagged Location'}
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                  {activeReport.geo.latitude.toFixed(5)}°N, {activeReport.geo.longitude.toFixed(5)}°E
                </p>
                <p className="text-slate-600">
                  {activeReport.geo.accuracyMeters !== null
                    ? `GPS accuracy ±${activeReport.geo.accuracyMeters}m`
                    : `${activeReport.district} reference coordinates`}
                </p>
                <a
                  href={buildSafeOsmCoordinateUrl(activeReport.geo.latitude, activeReport.geo.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ମାନଚିତ୍ରରେ ସ୍ଥାନ ଦେଖନ୍ତୁ' : 'View Coordinates on OpenStreetMap'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* EVIDENCE PHOTO + DESCRIPTION */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <p className="text-sm text-slate-700 leading-relaxed">{activeReport.description}</p>
              {activeReport.photoUrl ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <img
                    src={activeReport.photoUrl}
                    alt={`Geo-tagged photo for ${activeReport.trackingCode}`}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-64 object-cover"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-500">
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>
                    {isOr
                      ? 'ଏହି ଅଭିଯୋଗ ସହିତ GPS ସ୍ଥାନ ସଂଲଗ୍ନ ଅଛି (ଫଟୋ ଅପଲୋଡ୍ ହୋଇନାହିଁ)।'
                      : 'Geo-coordinates attached to this report (no photo file attached).'}
                  </span>
                </div>
              )}
            </div>

            {/* CHRONOLOGICAL AUDIT TIMELINE */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-800">
                {isOr ? 'ଅଗ୍ରଗତି ସମୟରେଖା' : 'Live Progress Updates'}
              </h4>
              <ol className="space-y-3">
                {[...activeReport.timeline].reverse().map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-start justify-between gap-3 text-xs pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold text-slate-900">
                        {getStatusLabel(ev.status, isOr)}{' '}
                        <span className="font-normal text-slate-500">· {ev.actor}</span>
                      </p>
                      <p className="text-slate-600 leading-relaxed">{ev.note}</p>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(ev.timestamp)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* CITIZEN ACTIONS & LIVE PROGRESS DEMO BUTTON */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
              {activeReport.status !== 'RESOLVED' && (
                <>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('simulate');
                      try {
                        await onSimulateNextStep(activeReport.id);
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>
                      {busyAction === 'simulate'
                        ? isOr
                          ? 'ଅପଡେଟ୍ ହେଉଛି...'
                          : 'Updating...'
                        : isOr
                        ? 'ପରବର୍ତ୍ତୀ କର୍ତ୍ତୃପକ୍ଷ ପଦକ୍ଷେପ ଦେଖନ୍ତୁ'
                        : 'Simulate Next Authority Update'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('escalate');
                      try {
                        await onEscalate(activeReport.id);
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    <BellRing className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      {isOr ? 'ସ୍ମାରକ / ଏସ୍କାଲେସନ୍ ପଠାନ୍ତୁ' : 'Send SLA Follow-Up'}
                      {activeReport.escalationCount > 0 ? ` (${activeReport.escalationCount})` : ''}
                    </span>
                  </button>
                </>
              )}

              {activeReport.status === 'RESOLVED' && !activeReport.citizenConfirmedResolution && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={async () => {
                    setBusyAction('confirm');
                    try {
                      await onConfirmResolution(activeReport.id);
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[40px]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isOr ? 'ସମାଧାନ ନିଶ୍ଚିତ କରନ୍ତୁ' : 'Confirm Issue Resolved'}</span>
                </button>
              )}

              {activeReport.citizenConfirmedResolution && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4" />
                  {isOr ? 'ନାଗରିକଙ୍କ ଦ୍ୱାରା ସମାଧାନ ଯାଞ୍ଚିତ' : 'Resolution Verified by Citizen'}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
