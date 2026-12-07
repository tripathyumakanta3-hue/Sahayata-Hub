import { useState } from 'react';
import { RefreshCw, Search, Radio, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { Language } from '../../types';
import type { CareerPipelineSnapshot } from '../../utils/careerMatchingEngine';

interface CareerPipelinePanelProps {
  lang: Language;
  pipeline: CareerPipelineSnapshot | null;
  syncing: boolean;
  streamConnected: boolean;
  onTriggerSync: (options?: { useAiDiscovery?: boolean; focusQuery?: string }) => Promise<number>;
  onUpdateConfig: (config: { autoSyncEnabled?: boolean; intervalMinutes?: number }) => Promise<void>;
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function CareerPipelinePanel({
  lang,
  pipeline,
  syncing,
  streamConnected: _streamConnected,
  onTriggerSync,
  onUpdateConfig: _onUpdateConfig,
}: CareerPipelinePanelProps) {
  const isOr = lang === 'or';
  const [aiQuery, setAiQuery] = useState('');
  const [lastSyncFeedback, setLastSyncFeedback] = useState<string | null>(null);

  const handleRunSync = async (useAiDiscovery: boolean) => {
    setLastSyncFeedback(null);
    const added = await onTriggerSync({
      useAiDiscovery,
      focusQuery: useAiDiscovery ? aiQuery : undefined,
    });
    setLastSyncFeedback(
      added > 0
        ? isOr
          ? `${added}ଟି ନୂତନ ପଦବୀ ଯୋଗ ହେଲା ଏବଂ ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ସହିତ ମ୍ୟାଚ୍ ହେଲା।`
          : `Ingested ${added} new job postings and evaluated them against your profile.`
        : isOr
        ? 'ସମସ୍ତ ଉତ୍ସ ଯାଞ୍ଚ ସରିଲା — ଡାଟାବେସ୍ ଅଦ୍ୟତନ ଅଛି।'
        : 'All connectors verified — opportunity catalog is up to date.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Pipeline Control Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Radio className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {isOr ? 'ଅନ-ଡିମାଣ୍ଡ ସିଙ୍କ୍ ମୋଡ୍' : 'On-Demand Sync Mode'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {pipeline?.totalRuns ?? 0} {isOr ? 'ଥର ସିଙ୍କ୍' : 'manual syncs completed'}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-950">
              {isOr
                ? 'ଅନ-ଡିମାଣ୍ଡ ଚାକିରି ଡାଟା ସିଙ୍କ୍ ପାଇପଲାଇନ୍'
                : 'On-Demand Job Data Sync Pipeline'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              {isOr
                ? 'ଆପଣ "ଡାଟା ସିଙ୍କ୍ କରନ୍ତୁ" କ୍ଲିକ୍ କଲେ ହିଁ ସରକାରୀ ଭର୍ତ୍ତି ପୋର୍ଟାଲ୍ (OSSC, OSSSC, OPSC, SSC, RRB, IBPS) ଓ ଘରୋଇ ଚାକିରି API ରୁ ନୂତନ ପଦବୀ ଆଣେ।'
                : 'Fetches live private job APIs, Odisha & Central government recruitment feeds, and allowlisted official portals strictly on demand when you click Sync Data.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleRunSync(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {syncing
                  ? isOr
                    ? 'ଡାଟା ସିଙ୍କ୍ ହେଉଛି...'
                    : 'Syncing Data...'
                  : isOr
                  ? 'ଡାଟା ସିଙ୍କ୍ କରନ୍ତୁ'
                  : 'Sync Data'}
              </span>
            </button>
          </div>
        </div>

        {/* On-Demand Status & Metrics Strip */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isOr ? 'ସ୍ୱୟଂଚାଳିତ ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ସିଙ୍କ୍' : 'Background Auto-Sync'}
            </p>
            <p className="text-sm font-bold text-slate-800 pt-1">
              {isOr ? 'ବନ୍ଦ (କେବଳ ଅନ-ଡିମାଣ୍ଡ)' : 'Disabled (On-Demand Only)'}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isOr ? 'ଶେଷ ସିଙ୍କ୍ ସମୟ' : 'Last Manual Sync'}
            </p>
            <p className="text-sm font-bold text-slate-900 font-mono tabular-nums pt-1">
              {formatTime(pipeline?.lastSyncAt ?? null)}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isOr ? 'ସିଙ୍କ୍ ଟ୍ରିଗର୍' : 'Sync Trigger'}
            </p>
            <p className="text-sm font-bold text-slate-900 pt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{isOr ? 'ମାନୁଆଲ୍ ବଟନ୍' : 'Manual Click Only'}</span>
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isOr ? 'ମୋଟ ଇଣ୍ଡେକ୍ସ ପଦବୀ' : 'Indexed Active Postings'}
            </p>
            <p className="text-sm font-bold text-slate-900 font-mono tabular-nums pt-1">
              {pipeline?.totalJobs ?? 0}{' '}
              <span className="font-sans text-xs font-medium text-slate-500">
                ({pipeline?.governmentCount ?? 0} Govt · {pipeline?.privateCount ?? 0} Pvt)
              </span>
            </p>
          </div>
        </div>

        {/* Targeted Web-Grounded Discovery Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={aiQuery}
              maxLength={120}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder={
                isOr
                  ? 'ବିଶେଷ ଲାଇଭ୍ ସନ୍ଧାନ (ଯଥା: OSSC Junior Engineer, Bhubaneswar React fresher)...'
                  : 'Optional targeted live web discovery query (e.g., Odisha TGT Teacher, Bhubaneswar Java fresher)...'
              }
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
            />
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleRunSync(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଲାଇଭ୍ ୱେବ୍ ସନ୍ଧାନ' : 'Run Live Web Discovery'}</span>
          </button>
        </div>

        {lastSyncFeedback && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            {lastSyncFeedback}
          </p>
        )}
      </section>

      {/* High-Density Connector Telemetry Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              {isOr ? 'ସକ୍ରିୟ ଡାଟା କନେକ୍ଟର୍ ଓ ସ୍କ୍ରାପର୍' : 'Active Ingestion Connectors'}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'କେବଳ ଅନୁମୋଦିତ ଅଫିସିଆଲ୍ ପୋର୍ଟାଲ୍ ଓ ସାର୍ବଜନୀନ API ସହିତ ସଂଯୁକ୍ତ'
                : 'Strictly allowlisted public job APIs, recruitment feeds, and official government portals'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{isOr ? 'ଉତ୍ସ' : 'Connector'}</th>
                <th className="py-3 px-4">{isOr ? 'ପ୍ରକାର' : 'Type'}</th>
                <th className="py-3 px-4">{isOr ? 'ସ୍ଥିତି' : 'Status'}</th>
                <th className="py-3 px-4 text-right">{isOr ? 'ସଂଗୃହୀତ' : 'Fetched'}</th>
                <th className="py-3 px-4 text-right">{isOr ? 'ନୂତନ' : 'New'}</th>
                <th className="py-3 px-4 text-right">{isOr ? 'ସମୟ' : 'Latency'}</th>
                <th className="py-3 px-4">{isOr ? 'ବିବରଣୀ' : 'Notes'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(pipeline?.connectors ?? []).map((conn) => {
                const statusColor =
                  conn.status === 'live'
                    ? 'text-emerald-700'
                    : conn.status === 'partial'
                    ? 'text-amber-700'
                    : conn.status === 'degraded'
                    ? 'text-rose-700'
                    : 'text-slate-500';
                const statusLabel =
                  conn.status === 'live'
                    ? 'Live'
                    : conn.status === 'partial'
                    ? 'Partial'
                    : conn.status === 'degraded'
                    ? 'Fallback'
                    : 'Idle';
                return (
                  <tr key={conn.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{conn.name}</p>
                      <p className="text-xs text-slate-500 font-mono">{conn.endpointHost}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {conn.sector === 'government' ? 'Government' : 'Private'} ·{' '}
                      {conn.sourceType.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusColor}`}>
                        {conn.status === 'live' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : conn.status === 'degraded' || conn.status === 'partial' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : null}
                        <span>{statusLabel}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {conn.itemsFetched}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      +{conn.newItemsAdded}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                      {conn.latencyMs > 0 ? `${conn.latencyMs} ms` : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate" title={conn.message}>
                      {conn.message}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
