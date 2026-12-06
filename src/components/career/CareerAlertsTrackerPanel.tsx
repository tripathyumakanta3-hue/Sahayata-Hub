import { useState } from 'react';
import { Bell, CheckCheck, ExternalLink, Trash2, ArrowUpRight, BookmarkCheck } from 'lucide-react';
import type { Language } from '../../types';
import { isSafeExternalHttpUrl } from '../../utils/careerMatchingEngine';
import type {
  CareerApplicationStatus,
  CareerMatchNotification,
  CareerSavedApplication,
} from '../../utils/careerOpportunityService';

interface CareerAlertsTrackerPanelProps {
  lang: Language;
  notifications: CareerMatchNotification[];
  applications: CareerSavedApplication[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (id: string) => void;
  onInspectJob: (jobId: string) => void;
  onUpdateApplicationStatus: (app: CareerSavedApplication, status: CareerApplicationStatus) => void;
  onRemoveApplication: (jobId: string) => void;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CareerAlertsTrackerPanel({
  lang,
  notifications,
  applications,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onInspectJob,
  onUpdateApplicationStatus,
  onRemoveApplication,
}: CareerAlertsTrackerPanelProps) {
  const isOr = lang === 'or';
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  const visibleNotifications = notifications.filter((n) => {
    if (n.dismissed) return false;
    if (notifFilter === 'unread') return !n.read;
    return true;
  });

  const unreadTotal = notifications.filter((n) => !n.read && !n.dismissed).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Real-Time Matched Vacancy Notification Feed */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              {isOr ? 'ରିଅଲ୍-ଟାଇମ୍ ମ୍ୟାଚ୍ ବିଜ୍ଞପ୍ତି' : 'Real-Time Vacancy Alerts'}
            </h2>
            <p className="text-xs text-slate-500">
              <span className="font-mono tabular-nums font-semibold text-slate-700">
                {unreadTotal}
              </span>{' '}
              {isOr ? 'ଅପଠିତ ଉଚ୍ଚ-ମ୍ୟାଚ୍ ସୂଚନା' : 'unread high-relevance matches'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setNotifFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[32px] ${
                  notifFilter === 'all'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? 'ସବୁ' : 'All'}
              </button>
              <button
                type="button"
                onClick={() => setNotifFilter('unread')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[32px] ${
                  notifFilter === 'unread'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? 'ଅପଠିତ' : 'Unread'}
              </button>
            </div>

            {unreadTotal > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer min-h-[36px]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{isOr ? 'ସବୁ ପଢ଼ିଲି' : 'Mark All Read'}</span>
              </button>
            )}
          </div>
        </div>

        {visibleNotifications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              {notifFilter === 'unread'
                ? isOr
                  ? 'କୌଣସି ଅପଠିତ ବିଜ୍ଞପ୍ତି ନାହିଁ'
                  : 'All caught up — no unread alerts'
                : isOr
                ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ମ୍ୟାଚ୍ ବିଜ୍ଞପ୍ତି ନାହିଁ'
                : 'No vacancy alerts pushed yet'}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {isOr
                ? 'ପାଇପଲାଇନ୍ ନୂତନ ସରକାରୀ କିମ୍ବା ଘରୋଇ ପଦବୀ ଆଣିଲେ ଯାହା ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ସୀମା ସହିତ ମେଳ ଖାଏ, ଏଠାରେ ତୁରନ୍ତ ଦେଖାଯିବ।'
                : 'As the ingestion pipeline pulls new government and private postings matching your threshold, alerts appear here automatically.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleNotifications.map((notif) => (
              <li
                key={notif.id}
                className={`p-4 sm:px-5 transition-colors ${
                  notif.read ? 'bg-white' : 'bg-emerald-50/35'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-bold text-emerald-800">
                        {notif.matchScore}% match
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {notif.sector === 'government'
                          ? isOr
                            ? 'ସରକାରୀ'
                            : 'Government'
                          : isOr
                          ? 'ଘରୋଇ'
                          : 'Private'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{notif.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatShortDate(notif.pushedAt)}</span>
                    </div>

                    <p className="text-sm font-bold text-slate-950 leading-snug">
                      {notif.jobTitle}
                    </p>
                    <p className="text-xs text-slate-600">
                      {notif.organization} · {notif.location}
                    </p>
                    <p className="text-xs text-slate-500">{notif.matchSummary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteNotification(notif.id)}
                    aria-label="Delete alert"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(notif.id);
                      onInspectJob(notif.jobId);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[34px]"
                  >
                    <span>{isOr ? 'ପଦବୀ ଦେଖନ୍ତୁ' : 'Inspect Match'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  {isSafeExternalHttpUrl(notif.applyUrl) && (
                    <a
                      href={notif.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(notif.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap min-h-[34px]"
                    >
                      <span>{isOr ? 'ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ' : 'Official Portal'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {!notif.read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
                    >
                      {isOr ? 'ପଢ଼ିଲି' : 'Mark read'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Right 5 Cols: Saved & Applied Opportunity Tracker */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              {isOr ? 'ସଂରକ୍ଷିତ ଓ ଆବେଦନ ଟ୍ରାକର୍' : 'Saved & Applied Tracker'}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {applications.length} {isOr ? 'ଟି ପଦବୀ' : 'tracked opportunities'}
            </p>
          </div>
        </div>

        {applications.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <BookmarkCheck className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              {isOr ? 'କୌଣସି ସଂରକ୍ଷିତ ପଦବୀ ନାହିଁ' : 'No saved applications yet'}
            </p>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଯେକୌଣସି ଚାକିରିରେ "ସଂରକ୍ଷଣ କରନ୍ତୁ" କ୍ଲିକ୍ କରି ଆବେଦନ ଅଗ୍ରଗତି ଟ୍ରାକ୍ କରନ୍ତୁ।'
                : 'Save or mark vacancies as Applied from the Matched Opportunities view to track progress here.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {applications.map((app) => (
              <li key={app.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-mono tabular-nums text-slate-500">
                      {app.matchScore}% match · {app.sector === 'government' ? 'Govt' : 'Private'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onInspectJob(app.jobId)}
                      className="text-left text-sm font-bold text-slate-950 hover:text-emerald-800 leading-snug cursor-pointer"
                    >
                      {app.jobTitle}
                    </button>
                    <p className="text-xs text-slate-600 truncate">{app.organization}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveApplication(app.jobId)}
                    aria-label="Remove tracked application"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {app.notes && <p className="text-xs text-slate-600 italic">“{app.notes}”</p>}

                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="Application status"
                    value={app.status}
                    onChange={(e) =>
                      onUpdateApplicationStatus(app, e.target.value as CareerApplicationStatus)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50 min-h-[34px]"
                  >
                    <option value="SAVED">{isOr ? 'ସଂରକ୍ଷିତ' : 'Saved'}</option>
                    <option value="APPLIED">{isOr ? 'ଆବେଦନ କଲି' : 'Applied'}</option>
                    <option value="INTERVIEW">{isOr ? 'ପରୀକ୍ଷା / ସାକ୍ଷାତ୍କାର' : 'Exam / Interview'}</option>
                    <option value="OFFER">{isOr ? 'ଚୟନିତ' : 'Selected / Offer'}</option>
                    <option value="ARCHIVED">{isOr ? 'ଆର୍କାଇଭ୍' : 'Archived'}</option>
                  </select>

                  {isSafeExternalHttpUrl(app.applyUrl) && (
                    <a
                      href={app.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                    >
                      <span>{isOr ? 'ଆବେଦନ ଲିଙ୍କ୍' : 'Apply Link'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
