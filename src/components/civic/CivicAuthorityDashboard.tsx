import { useMemo, useState } from 'react';
import {
  Building2,
  Landmark,
  Zap,
  CheckCircle2,
  Truck,
  Wrench,
  Code2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  CIVIC_STATUS_STEPS,
  type CivicAuthorityDirectoryItem,
  type CivicAuthorityType,
  type CivicReportRecord,
  type CivicStatus,
} from '../../utils/civicTypes';

interface CivicAuthorityDashboardProps {
  lang: Language;
  reports: CivicReportRecord[];
  authorities: CivicAuthorityDirectoryItem[];
  webhookConfigured: boolean;
  onUpdateStatus: (
    reportId: string,
    payload: {
      status: CivicStatus;
      actor?: string;
      assignedCrew?: string;
      note?: string;
    }
  ) => Promise<CivicReportRecord>;
}

const AUTHORITY_TABS: Array<{
  id: 'ALL' | CivicAuthorityType;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'ALL', labelEn: 'All Authorities', labelOr: 'ସବୁ କର୍ତ୍ତୃପକ୍ଷ' },
  {
    id: 'MUNICIPAL_CORPORATION',
    labelEn: 'Municipal Corporations',
    labelOr: 'ମହାନଗର ନିଗମ / ପୌରପାଳିକା',
  },
  { id: 'GRAM_PANCHAYAT', labelEn: 'Gram Panchayats', labelOr: 'ଗ୍ରାମ ପଞ୍ଚାୟତ' },
  { id: 'UTILITY_BOARD', labelEn: 'Utility Boards', labelOr: 'ୟୁଟିଲିଟି ବୋର୍ଡ' },
];

export function CivicAuthorityDashboard({
  lang,
  reports,
  authorities,
  webhookConfigured,
  onUpdateStatus,
}: CivicAuthorityDashboardProps) {
  const isOr = lang === 'or';
  const [authorityFilter, setAuthorityFilter] = useState<'ALL' | CivicAuthorityType>('ALL');
  const [expandedPayloadId, setExpandedPayloadId] = useState<string | null>(null);
  const [crewDrafts, setCrewDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredReports = useMemo(() => {
    if (authorityFilter === 'ALL') return reports;
    return reports.filter((r) => r.authority.authorityType === authorityFilter);
  }, [reports, authorityFilter]);

  const counts = useMemo(() => {
    let municipal = 0;
    let panchayat = 0;
    let utility = 0;
    for (const r of reports) {
      if (r.authority.authorityType === 'MUNICIPAL_CORPORATION') municipal++;
      else if (r.authority.authorityType === 'GRAM_PANCHAYAT') panchayat++;
      else utility++;
    }
    return { municipal, panchayat, utility };
  }, [reports]);

  const handleOfficerUpdate = async (
    report: CivicReportRecord,
    nextStatus: CivicStatus,
    defaultNote: string
  ) => {
    setUpdatingId(`${report.id}_${nextStatus}`);
    try {
      const customCrew = (crewDrafts[report.id] || '').trim() || report.assignedCrew;
      const customNote = (noteDrafts[report.id] || '').trim() || defaultNote;
      await onUpdateStatus(report.id, {
        status: nextStatus,
        actor: report.authority.officerTitle,
        assignedCrew: customCrew,
        note: customNote,
      });
      setNoteDrafts((prev) => ({ ...prev, [report.id]: '' }));
    } finally {
      setUpdatingId(null);
    }
  };

  const getStatusLabel = (status: CivicStatus) => {
    const found = CIVIC_STATUS_STEPS.find((s) => s.status === status);
    return found ? (isOr ? found.labelOr : found.labelEn) : status;
  };

  return (
    <div className="space-y-5">
      {/* ROUTING QUEUE OVERVIEW BY AUTHORITY TYPE */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isOr ? 'ମହାନଗର ନିଗମ ଓ ପୌରପାଳିକା' : 'Municipal Corporations / ULBs'}</span>
            <Building2 className="w-4 h-4 text-slate-600" />
          </div>
          <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {counts.municipal}
          </p>
          <p className="text-xs text-slate-500">
            {isOr ? 'BMC, CMC, BeMC, SMC, RMC ଡ୍ୟାସବୋର୍ଡ' : 'BMC, CMC, BeMC, SMC & ULB queues'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isOr ? 'ଗ୍ରାମ ପଞ୍ଚାୟତ ଓ ପଞ୍ଚାୟତ ସମିତି' : 'Gram Panchayats & Blocks'}</span>
            <Landmark className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {counts.panchayat}
          </p>
          <p className="text-xs text-slate-500">
            {isOr ? 'PEO ଓ BDO ଗ୍ରାମ୍ୟ ସେଲ୍ ଡ୍ୟାସବୋର୍ଡ' : 'PEO & Panchayat Samiti rural desks'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isOr ? 'ବିଦ୍ୟୁତ୍ ଓ ଜଳ ୟୁଟିଲିଟି ବୋର୍ଡ' : 'Power & Water Utility Boards'}</span>
            <Zap className="w-4 h-4 text-amber-700" />
          </div>
          <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {counts.utility}
          </p>
          <p className="text-xs text-slate-500">
            {isOr ? 'TPCODL/TPNODL/WATCO/RWSS କକ୍ଷ' : 'DISCOM streetlights, WATCO & RWSS'}
          </p>
        </div>
      </div>

      {/* FILTER BAR & ROUTING MODE INFO */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="group"
          aria-label={isOr ? 'କର୍ତ୍ତୃପକ୍ଷ ଫିଲ୍ଟର୍' : 'Filter by authority type'}
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar"
        >
          {AUTHORITY_TABS.map((tab) => {
            const active = authorityFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAuthorityFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? tab.labelOr : tab.labelEn}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500">
          {webhookConfigured
            ? isOr
              ? 'ବାହ୍ୟ ସରକାରୀ ୱେବହୁକ୍ API ସଂଯୁକ୍ତ · ଅପଡେଟ୍ ନାଗରିକଙ୍କୁ ଲାଇଭ୍ ପଠାଯାଏ'
              : 'External Authority Webhook connected · Updates stream live to citizens'
            : isOr
            ? 'ସ୍ଥାନୀୟ କର୍ତ୍ତୃପକ୍ଷ ରାଉଟିଂ API ସିମୁଲେସନ୍ ସକ୍ରିୟ · ଅଧିକାରୀ ଅପଡେଟ୍ ଲାଇଭ୍ ପ୍ରସାରିତ ହୁଏ'
            : 'Local Authority Routing API active · Officer updates broadcast live to Citizen Tracker'}
        </p>
      </div>

      {/* ROUTED GRIEVANCE QUEUE WITH LIVE OFFICER CONTROLS */}
      <div className="space-y-4">
        {filteredReports.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            {isOr
              ? 'ଏହି କର୍ତ୍ତୃପକ୍ଷ କ୍ୟୁରେ କୌଣସି ଅଭିଯୋଗ ନାହିଁ।'
              : 'No grievances currently routed to this authority queue.'}
          </div>
        ) : (
          filteredReports.map((report) => {
            const isPayloadOpen = expandedPayloadId === report.id;
            const dispatchJson = {
              service_request_id: report.trackingCode,
              dispatch_receipt: report.authority.dispatchReceiptId,
              http_status: report.authority.dispatchHttpStatus,
              authority_id: report.authority.authorityId,
              authority_type: report.authority.authorityType,
              department: report.authority.department,
              category: report.category,
              severity: report.severity,
              coordinates: {
                lat: report.geo.latitude,
                lng: report.geo.longitude,
              },
              sla_deadline: report.authority.slaDeadlineIso,
              current_status: report.status,
            };

            return (
              <div
                key={report.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                {/* Row Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {report.trackingCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">
                        {isOr ? report.authority.authorityNameOr : report.authority.authorityName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {report.authority.dispatchReceiptId}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-950 leading-snug">
                      {report.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {report.wardOrPanchayat}, {report.district} ·{' '}
                      <span className="font-mono tabular-nums">
                        {report.geo.latitude.toFixed(4)}°N, {report.geo.longitude.toFixed(4)}°E
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-xs">
                    <span className="font-semibold text-slate-800">
                      {getStatusLabel(report.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPayloadId(isPayloadOpen ? null : report.id)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{isOr ? 'API ପେଲୋଡ୍' : 'Routing Payload'}</span>
                      {isPayloadOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Open311 Routing Payload */}
                {isPayloadOpen && (
                  <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                    {JSON.stringify(dispatchJson, null, 2)}
                  </pre>
                )}

                {/* Officer Dispatch & Status Controls */}
                {report.status !== 'RESOLVED' ? (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={100}
                        value={crewDrafts[report.id] ?? report.assignedCrew}
                        onChange={(e) =>
                          setCrewDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                        }
                        placeholder={
                          isOr
                            ? 'ନିୟୋଜିତ ଦଳର ନାମ (ଉଦା: BMC Unit #04)'
                            : 'Assign field crew (e.g., BMC Ward Squad #04)'
                        }
                        className="h-10 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
                      />
                      <input
                        type="text"
                        maxLength={300}
                        value={noteDrafts[report.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                        }
                        placeholder={
                          isOr
                            ? 'ଅଧିକାରୀଙ୍କ ଟିପ୍ପଣୀ (ନାଗରିକଙ୍କୁ ଲାଇଭ୍ ଦେଖାଯିବ)'
                            : 'Officer update note (streamed live to citizen tracker)'
                        }
                        className="h-10 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() =>
                          void handleOfficerUpdate(
                            report,
                            'ACKNOWLEDGED',
                            'Verified GPS location and acknowledged grievance on authority desk.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-700" />
                        <span>{isOr ? 'ଗ୍ରହଣ କରନ୍ତୁ' : 'Acknowledge'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() =>
                          void handleOfficerUpdate(
                            report,
                            'CREW_DISPATCHED',
                            'Dispatched field crew with equipment to reported GPS coordinates.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
                      >
                        <Truck className="w-3.5 h-3.5 text-amber-700" />
                        <span>{isOr ? 'ଦଳ ପ୍ରେରଣ' : 'Dispatch Crew'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() =>
                          void handleOfficerUpdate(
                            report,
                            'IN_PROGRESS',
                            'Field technicians arrived on site and repair/cleaning work is underway.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-800" />
                        <span>{isOr ? 'କାର୍ଯ୍ୟ ଚାଲିଛି' : 'Mark In Progress'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() =>
                          void handleOfficerUpdate(
                            report,
                            'RESOLVED',
                            'On-ground civic issue resolved and inspected by ward/utility officer.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 whitespace-nowrap cursor-pointer min-h-[38px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ସମାଧାନ ଚିହ୍ନଟ କରନ୍ତୁ' : 'Mark Resolved'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="pt-2 border-t border-slate-100 text-xs font-semibold text-emerald-800">
                    {isOr ? 'ସମାଧାନ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି' : 'Grievance Resolved'}
                    {report.assignedCrew ? ` · ${report.assignedCrew}` : ''}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* CONNECTED LOCAL AUTHORITY DIRECTORY */}
      {authorities.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-950">
            {isOr ? 'ସଂଯୁକ୍ତ ସ୍ଥାନୀୟ କର୍ତ୍ତୃପକ୍ଷ ଡେସ୍କ' : 'Connected Local Authority Endpoints'}
          </h3>
          <div className="divide-y divide-slate-100">
            {authorities.map((a) => (
              <div
                key={a.authorityId}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {isOr ? a.authorityNameOr : a.authorityName}
                  </p>
                  <p className="text-slate-500">{a.jurisdictionLabel}</p>
                </div>
                <div className="flex items-center gap-3 text-slate-600 font-mono tabular-nums shrink-0">
                  <span>Helpline {a.helpline}</span>
                  <span aria-hidden="true">·</span>
                  <span>{a.authorityType.replace('_', ' ')}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
