import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  IdCard,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
import type { Language, StudentSession } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  loadSchoolNotices,
  subscribeSchoolStore,
  type SchoolNotice,
} from '../../utils/schoolDataStore';

interface StudentDashboardOverviewProps {
  lang: Language;
  session: StudentSession;
  onSignOut: () => void;
  onOpenNotices: () => void;
}

export function StudentDashboardOverview({
  lang,
  onOpenNotices,
}: StudentDashboardOverviewProps) {
  const isOr = lang === 'or';
  const { activeStudent } = useAuthRbac();
  const [notices, setNotices] = useState<SchoolNotice[]>(() => loadSchoolNotices());

  useEffect(() => {
    return subscribeSchoolStore(() => {
      setNotices(loadSchoolNotices());
    });
  }, []);

  const orderedNotices = useMemo(
    () =>
      [...notices]
        .sort((a, b) => {
          const pinDiff = Number(b.pinned) - Number(a.pinned);
          if (pinDiff !== 0) return pinDiff;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        })
        .slice(0, 6),
    [notices]
  );

  return (
    <section
      aria-label={isOr ? 'ଛାତ୍ର କେନ୍ଦ୍ର' : 'Student Hub'}
      className="liquid-glass-elevated rounded-3xl overflow-hidden"
    >
      {/* Student Identity Banner */}
      <div className="liquid-glass-hero text-white px-4 py-4 sm:px-6 sm:py-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0">
            <IdCard className="w-5 h-5 text-teal-100" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-100">
              {activeStudent.studentId
                ? `${activeStudent.grade || '—'} · Section ${activeStudent.section || '—'} · Roll ${activeStudent.rollNumber || '—'}`
                : isOr
                  ? 'କୌଣସି ଛାତ୍ର ପ୍ରୋଫାଇଲ୍ ସଂଯୁକ୍ତ ନାହିଁ'
                  : 'No Student Profile Assigned'}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
              {activeStudent.fullName || (isOr ? 'ଅନଧିକୃତ / ଖାଲି ପ୍ରୋଫାଇଲ୍' : 'Not Provisioned')}
            </h2>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-1">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/25 px-3 py-1.5 text-xs font-mono font-bold text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
            <span>ID: {activeStudent.studentId || 'Unassigned'}</span>
          </span>
          <p className="text-[10px] font-mono text-teal-100/80">
            {activeStudent.schoolId} → {activeStudent.teacherId || '—'}
          </p>
        </div>
      </div>

      {/* School Announcements Section Only */}
      <div className="p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 pb-3">
          <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-slate-950">
            <Megaphone className="w-4 h-4 sm:w-5 sm:h-5 text-teal-800 shrink-0" />
            <span>{isOr ? 'ସ୍କୁଲ୍ ସୂଚନା' : 'School Announcements'}</span>
          </div>
          <button
            type="button"
            onClick={onOpenNotices}
            className="text-xs font-bold text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
          >
            {isOr ? 'ସବୁ ଦେଖନ୍ତୁ' : 'View all'}
          </button>
        </div>

        {orderedNotices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/50 px-4 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ସୂଚନା ନାହିଁ।' : 'No school announcements yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {orderedNotices.map((n) => (
              <article
                key={n.id}
                className={`rounded-2xl border p-4 space-y-1.5 backdrop-blur-md ${
                  n.priority === 'Urgent'
                    ? 'border-rose-200/90 bg-rose-50/75'
                    : n.pinned
                    ? 'border-teal-200/90 bg-teal-50/65'
                    : 'border-white/85 bg-white/65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950 leading-snug">{n.title}</h3>
                  {n.priority === 'Urgent' ? (
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-rose-700 shrink-0">
                      {isOr ? 'ଜରୁରୀ' : 'Urgent'}
                    </span>
                  ) : n.pinned ? (
                    <CheckCircle2 className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
                  ) : null}
                </div>
                {n.body && (
                  <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">{n.body}</p>
                )}
                <p className="text-[11px] font-medium text-slate-500 pt-0.5">
                  {n.category} · {n.audience}
                  {n.createdAt ? ` · ${n.createdAt.slice(0, 10)}` : ''}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
