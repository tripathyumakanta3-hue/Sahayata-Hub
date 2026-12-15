import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  ExternalLink,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';
import { ParentReasonPortal } from '../attendance/ParentReasonPortal';
import { getTodayLocalIso } from '../../utils/smartGateEngine';
import {
  deleteSchoolCircular,
  fetchAbsenteeRecords,
  fetchSchoolCirculars,
  postSchoolCircular,
  type AbsenteeFollowUpRecord,
  type SchoolCircular,
} from '../../utils/absenteeEcosystemClient';

interface SchoolCircularBoardProps {
  lang: Language;
  mode: 'teacher' | 'student-parent';
  studentClass?: string;
}

const CIRCULAR_CATEGORIES: SchoolCircular['category'][] = [
  'General',
  'Exam',
  'Holiday',
  'MDM',
  'Health',
  'PTM',
];

const CATEGORY_BADGES: Record<SchoolCircular['category'], string> = {
  General: 'bg-slate-100 text-slate-800 border-slate-200',
  Exam: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  Holiday: 'bg-amber-100 text-amber-900 border-amber-200',
  MDM: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Health: 'bg-rose-100 text-rose-800 border-rose-200',
  PTM: 'bg-sky-100 text-sky-800 border-sky-200',
};

export function SchoolCircularBoard({
  lang,
  mode,
  studentClass,
}: SchoolCircularBoardProps) {
  const isOr = lang === 'or';
  const isTeacher = mode === 'teacher';

  const [circulars, setCirculars] = useState<SchoolCircular[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | SchoolCircular['category']>('ALL');

  // Teacher Post Form
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<SchoolCircular['category']>('General');
  const [targetAudience, setTargetAudience] = useState('All Classes');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [postedBy, setPostedBy] = useState('Headmaster · Class Teacher');
  const [posting, setPosting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Student/Parent Portal live absentee notifications (10:30 AM app alerts)
  const [parentAlerts, setParentAlerts] = useState<AbsenteeFollowUpRecord[]>([]);
  const [activeReasonToken, setActiveReasonToken] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const circRes = await fetchSchoolCirculars();
      setCirculars(circRes.circulars);
      if (!isTeacher) {
        const absRes = await fetchAbsenteeRecords(getTodayLocalIso());
        setParentAlerts(absRes.records);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'ବିଦ୍ୟାଳୟ ସୂଚନା ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
            : 'Could not load school circulars.'
      );
    } finally {
      setLoading(false);
    }
  }, [isOr, isTeacher]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePostCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || body.trim().length < 5) {
      setError(
        isOr
          ? 'ଦୟାକରି ସୂଚନାର ଶୀର୍ଷକ ଏବଂ ବିବରଣୀ ଲେଖନ୍ତୁ।'
          : 'Please enter both a circular title and notice details.'
      );
      return;
    }

    setPosting(true);
    setError(null);
    try {
      const res = await postSchoolCircular({
        title: title.trim(),
        body: body.trim(),
        category,
        targetAudience: targetAudience.trim() || 'All Classes',
        priority,
        postedBy: postedBy.trim() || 'Teacher / School Admin',
      });
      setCirculars(res.circulars);
      setTitle('');
      setBody('');
      setPriority('Normal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish school circular.');
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await deleteSchoolCircular(id);
      setCirculars(res.circulars);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete circular.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredCirculars = useMemo(() => {
    const q = search.trim().toLowerCase();
    return circulars.filter((c) => {
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.body.toLowerCase().includes(q) ||
        c.targetAudience.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, circulars, search]);

  return (
    <div className="space-y-5">
      {/* HEADER BANNER */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2C59] to-[#1E3A8A] text-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200">
            <Megaphone className="w-4 h-4" />
            {isTeacher
              ? isOr
                ? 'ବିଦ୍ୟାଳୟ ପୋର୍ଟାଲ୍ · ସୂଚନା ପ୍ରକାଶନ'
                : 'School Portal · Official Notice Publisher'
              : isOr
                ? 'ଛାତ୍ର ଓ ଅଭିଭାବକ ପୋର୍ଟାଲ୍ · ବିଦ୍ୟାଳୟ ସୂଚନା ପଟ୍ଟ'
                : 'Student & Parent Portal · Official School Notice Board'}
          </div>
          <h2 className="text-xl font-extrabold">
            {isOr ? 'ବିଦ୍ୟାଳୟ ସୂଚନା ପଟ୍ଟ (School Circular Board)' : 'School Circular & Notice Board'}
          </h2>
          <p className="text-xs text-blue-100 max-w-2xl">
            {isTeacher
              ? isOr
                ? 'ଏଠାରେ ପ୍ରକାଶିତ ପ୍ରତ୍ୟେକ ସୂଚନା ତୁରନ୍ତ ଛାତ୍ର/ଅଭିଭାବକ ପୋର୍ଟାଲ୍ ରେ ଦୃଶ୍ୟମାନ ହେବ।'
                : 'Every circular published here is immediately visible to parents and students inside their Student/Parent Portal.'
              : isOr
                ? `ବିଦ୍ୟାଳୟର ସମସ୍ତ ସୂଚନା, ପରୀକ୍ଷା, ଛୁଟି, MDM ଓ ୧୦:୩୦ AM ଉପସ୍ଥାନ ଆଲର୍ଟ ଦେଖନ୍ତୁ${studentClass ? ` (${studentClass})` : ''}।`
                : `View all official circulars, exam notices, holidays, MDM updates, and active 10:30 AM attendance alerts${studentClass ? ` (${studentClass})` : ''}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isOr ? 'ସଦ୍ୟତମ କରନ୍ତୁ' : 'Refresh'}</span>
        </button>
      </div>

      {/* STUDENT / PARENT PORTAL: LIVE 10:30 AM APP ATTENDANCE NOTIFICATIONS */}
      {!isTeacher && parentAlerts.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm">
            <Bell className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {isOr
                ? `ଆଜିର ୧୦:୩୦ AM ଅଭିଭାବକ ଉପସ୍ଥାନ ସୂଚନା (${parentAlerts.length})`
                : `Today's 10:30 AM Parent Attendance Notifications (${parentAlerts.length})`}
            </span>
          </div>
          <div className="space-y-2.5">
            {parentAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">
                    {alert.studentName}{' '}
                    <span className="text-xs font-semibold text-slate-500">
                      ({alert.className} · Roll {alert.rollNo})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{alert.appNotificationMessage}</p>
                  {alert.aiRouting && (
                    <p className="text-xs font-semibold text-emerald-700 mt-1">
                      ✓ {isOr ? 'କାରଣ ଦାଖଲ ହୋଇଛି' : 'Reason Submitted'}: {alert.aiRouting.category} —{' '}
                      {alert.aiRouting.action_required}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveReasonToken(alert.token)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {alert.status === 'PENDING_PARENT'
                      ? isOr
                        ? 'କାରଣ ଜଣାନ୍ତୁ (No Login)'
                        : 'Submit Reason (No Login)'
                      : isOr
                        ? 'ସ୍ଥିତି ଦେଖନ୍ତୁ'
                        : 'View Routing Status'}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TEACHER / ADMIN PORTAL: POST NEW CIRCULAR FORM */}
      {isTeacher && (
        <form
          onSubmit={handlePostCircular}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
            <Plus className="w-4 h-4 text-indigo-700" />
            <span>
              {isOr ? 'ନୂତନ ବିଦ୍ୟାଳୟ ସୂଚନା / ସର୍କୁଲାର୍ ପ୍ରକାଶ କରନ୍ତୁ' : 'Post a New School Circular / Notice'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ସୂଚନା ଶୀର୍ଷକ *' : 'Circular Title *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={150}
                placeholder={
                  isOr
                    ? 'ଉଦାହରଣ: ଆସନ୍ତା ଶନିବାର ଅଭିଭାବକ-ଶିକ୍ଷକ ବୈଠକ (PTM)...'
                    : 'e.g., Parent-Teacher Meeting (PTM) this Saturday at 10:00 AM'
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ବର୍ଗ' : 'Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SchoolCircular['category'])}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                {CIRCULAR_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ଲକ୍ଷ୍ୟ ଶ୍ରେଣୀ' : 'Target Audience'}
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="All Classes">All Classes</option>
                <option value="Primary (Class 1–5)">Primary (Class 1–5)</option>
                <option value="Upper Primary (Class 6–8)">Upper Primary (Class 6–8)</option>
                <option value="High School (Class 9–10)">High School (Class 9–10)</option>
                <option value="SMC & Parents">SMC & Parents</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ଗୁରୁତ୍ୱ' : 'Priority'}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'Normal' | 'Urgent')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="Normal">{isOr ? 'ସାଧାରଣ (Normal)' : 'Normal'}</option>
                <option value="Urgent">{isOr ? 'ଜରୁରୀ (Urgent)' : 'Urgent'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ପ୍ରକାଶକ' : 'Posted By'}
              </label>
              <input
                type="text"
                value={postedBy}
                onChange={(e) => setPostedBy(e.target.value)}
                maxLength={80}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr ? 'ବିସ୍ତୃତ ସୂଚନା *' : 'Notice Details *'}
              </label>
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={1400}
                placeholder={
                  isOr
                    ? 'ସମସ୍ତ ଅଭିଭାବକ ଓ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ସ୍ପଷ୍ଟ ସୂଚନା ଲେଖନ୍ତୁ...'
                    : 'Write the complete circular message for students and parents...'
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={posting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-bold shadow-xs cursor-pointer"
          >
            {posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
            <span>
              {isOr ? 'ସୂଚନା ପ୍ରକାଶ କରନ୍ତୁ (ଅଭିଭାବକ ପୋର୍ଟାଲ୍ କୁ ପଠାନ୍ତୁ)' : 'Publish Circular to Parent Portal'}
            </span>
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* FILTER & SEARCH BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isOr ? 'ସମସ୍ତ' : 'All'} ({circulars.length})
          </button>
          {CIRCULAR_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px] flex-1 sm:flex-initial">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isOr ? 'ସୂଚନା ଖୋଜନ୍ତୁ...' : 'Search circulars...'}
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* CIRCULARS FEED */}
      {loading && circulars.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
          {isOr ? 'ସୂଚନା ଲୋଡ୍ ହେଉଛି...' : 'Loading school circulars...'}
        </div>
      ) : filteredCirculars.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          {isOr ? 'କୌଣସି ବିଦ୍ୟାଳୟ ସୂଚନା ମିଳିଲା ନାହିଁ।' : 'No school circulars match this filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCirculars.map((circ) => (
            <article
              key={circ.id}
              className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs space-y-2.5 ${
                circ.priority === 'Urgent' ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {circ.priority === 'Urgent' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold uppercase">
                        {isOr ? 'ଜରୁରୀ' : 'URGENT'}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                        CATEGORY_BADGES[circ.category]
                      }`}
                    >
                      {circ.category}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {circ.targetAudience}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">{circ.title}</h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ReadAloudButton text={`${circ.title}. ${circ.body}`} lang={lang} />
                  {isTeacher && (
                    <button
                      type="button"
                      disabled={deletingId === circ.id}
                      onClick={() => void handleDelete(circ.id)}
                      className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                      aria-label="Delete circular"
                    >
                      {deletingId === circ.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {circ.body}
              </p>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-600">{circ.postedBy}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(circ.postedAt).toLocaleString([], {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* INLINE NO-LOGIN REASON MODAL FOR PARENT APP NOTIFICATIONS */}
      {activeReasonToken && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl my-auto">
            <ParentReasonPortal
              token={activeReasonToken}
              lang={lang}
              embedded
              onClose={() => setActiveReasonToken(null)}
              onSubmitted={(updated) => {
                setParentAlerts((prev) =>
                  prev.map((a) => (a.id === updated.id ? updated : a))
                );
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
