import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ClipboardList,
  Building2,
  RefreshCw,
  Cloud,
} from 'lucide-react';
import type { Language } from '../types';
import { useCivicIssues } from '../context/CivicIssuesContext';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { CivicReportForm } from '../components/civic/CivicReportForm';
import { CivicTrackerPanel } from '../components/civic/CivicTrackerPanel';
import { CivicAuthorityDashboard } from '../components/civic/CivicAuthorityDashboard';

interface CivicIssuesHubProps {
  lang: Language;
  initialFocusReportId?: string | null;
}

type CivicTab = 'report' | 'track' | 'authority';

export function CivicIssuesHub({ lang, initialFocusReportId = null }: CivicIssuesHubProps) {
  const isOr = lang === 'or';
  const { user, signingIn, signIn } = useFirebaseAuth();
  const {
    reports,
    authorities,
    webhookConfigured,
    loading,
    submitting,
    streamConnected,
    error,
    refreshReports,
    submitReport,
    updateAuthorityStatus,
    simulateNextStep,
  } = useCivicIssues();

  const [activeTab, setActiveTab] = useState<CivicTab>(
    initialFocusReportId ? 'track' : 'report'
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    initialFocusReportId
  );

  useEffect(() => {
    if (initialFocusReportId) {
      setSelectedReportId(initialFocusReportId);
      setActiveTab('track');
    }
  }, [initialFocusReportId]);

  const metrics = useMemo(() => {
    const total = reports.length;
    const active = reports.filter((r) => r.status !== 'RESOLVED').length;
    const inProgress = reports.filter(
      (r) => r.status === 'CREW_DISPATCHED' || r.status === 'IN_PROGRESS'
    ).length;
    const resolved = reports.filter((r) => r.status === 'RESOLVED').length;
    return { total, active, inProgress, resolved };
  }, [reports]);

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-800">
              {isOr
                ? 'ନାଗରିକ ଅଭିଯୋଗ ଓ କର୍ତ୍ତୃପକ୍ଷ ରାଉଟିଂ କେନ୍ଦ୍ର'
                : 'Citizen Grievance & Local Authority Routing Desk'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              {isOr ? 'ନାଗରିକ ସମସ୍ୟା ରିପୋର୍ଟର' : 'Civic Issues Reporter'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'ଜିଓ-ଟ୍ୟାଗ୍ ଫଟୋ ସହିତ ପରିମଳ, ରାସ୍ତା, ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ଓ ଜଳ ସମସ୍ୟା ଦାଖଲ କରନ୍ତୁ, ମହାନଗର ନିଗମ, ପଞ୍ଚାୟତ ବା ୟୁଟିଲିଟି ବୋର୍ଡକୁ ପ୍ରେରଣ କରନ୍ତୁ ଏବଂ ଲାଇଭ୍ ସ୍ଥିତି ଟ୍ରାକ୍ କରନ୍ତୁ।'
                : 'Capture geo-tagged evidence photos for sanitation, roads, streetlights, or water issues, route grievances to Municipal Corporations, Gram Panchayats, or Utility Boards, and track resolution in real time.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshReports()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isOr ? 'ରିଫ୍ରେସ୍' : 'Refresh'}</span>
            </button>

            {!user ? (
              <button
                type="button"
                onClick={() => void signIn()}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>
                  {signingIn
                    ? isOr
                      ? 'ସାଇନ୍ ଇନ୍...'
                      : 'Signing in...'
                    : isOr
                    ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ ସାଇନ୍ ଇନ୍'
                    : 'Sign in for Cloud Sync'}
                </span>
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                {isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ ସକ୍ରିୟ' : 'Cloud Sync Active'} ·{' '}
                {streamConnected
                  ? isOr
                    ? 'ଲାଇଭ୍ ଷ୍ଟ୍ରିମ୍ ସଂଯୁକ୍ତ'
                    : 'Live Stream Connected'
                  : isOr
                  ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍'
                  : 'Offline Cache'}
              </span>
            )}
          </div>
        </div>

        {/* 4-COLUMN COMPACT METRIC STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ମୋଟ ଅଭିଯୋଗ' : 'Total Submitted'}</p>
            <p className="text-xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {metrics.total}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ସକ୍ରିୟ / ପ୍ରେରିତ' : 'Active / Routed'}</p>
            <p className="text-xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {metrics.active}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ଦଳ କାର୍ଯ୍ୟରତ' : 'Crew Dispatched'}</p>
            <p className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {metrics.inProgress}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ସମାଧାନ ହୋଇଛି' : 'Resolved'}</p>
            <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {metrics.resolved}
            </p>
          </div>
        </div>

        {/* WORKSPACE NAVIGATION TABS */}
        <div
          role="tablist"
          aria-label={isOr ? 'ନାଗରିକ ସମସ୍ୟା ବିଭାଗ' : 'Civic Issues Reporter sections'}
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'report'}
            onClick={() => setActiveTab('report')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'report'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>{isOr ? 'ସମସ୍ୟା ରିପୋର୍ଟ କରନ୍ତୁ' : 'Report Issue'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'track'}
            onClick={() => setActiveTab('track')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'track'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>
              {isOr ? 'ଅଭିଯୋଗ ଟ୍ରାକ୍ କରନ୍ତୁ' : 'Track Grievances'} ({metrics.total})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'authority'}
            onClick={() => setActiveTab('authority')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'authority'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>{isOr ? 'କର୍ତ୍ତୃପକ୍ଷ ଡ୍ୟାସବୋର୍ଡ' : 'Authority Dispatch Console'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900"
        >
          {error}
        </div>
      )}

      {/* TAB CONTENT */}
      {activeTab === 'report' && (
        <CivicReportForm
          lang={lang}
          submitting={submitting}
          onSubmit={submitReport}
          onSubmittedNavigate={(report) => {
            setSelectedReportId(report.id);
            setActiveTab('track');
          }}
        />
      )}

      {activeTab === 'track' && (
        <CivicTrackerPanel
          lang={lang}
          reports={reports}
          selectedReportId={selectedReportId}
          onSelectReport={setSelectedReportId}
          onEscalate={async (id) => {
            await updateAuthorityStatus(id, { action: 'escalate' });
          }}
          onConfirmResolution={async (id) => {
            await updateAuthorityStatus(id, { action: 'confirm_resolution' });
          }}
          onSimulateNextStep={async (id) => {
            await simulateNextStep(id);
          }}
          onCreateNew={() => setActiveTab('report')}
        />
      )}

      {activeTab === 'authority' && (
        <CivicAuthorityDashboard
          lang={lang}
          reports={reports}
          authorities={authorities}
          webhookConfigured={webhookConfigured}
          onUpdateStatus={async (id, payload) =>
            updateAuthorityStatus(id, { ...payload, action: 'update_status' })
          }
        />
      )}
    </div>
  );
}
