import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  Film,
  FlaskConical,
  Headphones,
  Layers,
  ListChecks,
  Play,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  extractYouTubeEmbedUrl,
  fetchSheetCmsResources,
  getSafeExternalUrl,
  normalizeClientClassName,
  normalizeClientSubjectName,
  subscribeSheetCmsUpdates,
  type GoogleSheetCmsMeta,
  type SheetClassNode,
  type SheetResource,
  type SheetResourceType,
} from '../../utils/googleSheetCmsClient';

interface SheetResourceBrowserProps {
  lang: Language;
  role: 'student' | 'teacher' | 'both';
  /** Optional external filter synchronization (e.g., from unified Digital Library) */
  externalClass?: string;
  externalSubject?: string;
  externalChapter?: string;
  externalType?: string;
  externalSearch?: string;
  hideFilterBar?: boolean;
  showEmptyState?: boolean;
  headingEn?: string;
  headingOr?: string;
  onCountChange?: (count: number) => void;
}

const TYPE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Types' },
  { id: 'PDF', label: 'PDF' },
  { id: 'Notes', label: 'Notes' },
  { id: 'PPT', label: 'PPT' },
  { id: 'Video', label: 'Video' },
  { id: 'Quiz', label: 'Quiz' },
  { id: 'Flashcards', label: 'Flashcards' },
  { id: 'Audio', label: 'Audio' },
  { id: 'Simulation', label: 'Simulation' },
  { id: 'Other', label: 'Other' },
];

function getTypeStyle(type: SheetResourceType) {
  switch (type) {
    case 'PDF':
      return { icon: FileText, badge: 'bg-rose-50 text-rose-800 border-rose-200', iconBg: 'bg-rose-600 text-white' };
    case 'PPT':
      return { icon: Presentation, badge: 'bg-amber-50 text-amber-900 border-amber-200', iconBg: 'bg-amber-600 text-white' };
    case 'Notes':
      return { icon: BookOpen, badge: 'bg-indigo-50 text-indigo-800 border-indigo-200', iconBg: 'bg-indigo-600 text-white' };
    case 'Quiz':
      return { icon: ListChecks, badge: 'bg-purple-50 text-purple-800 border-purple-200', iconBg: 'bg-purple-600 text-white' };
    case 'Flashcards':
      return { icon: Layers, badge: 'bg-orange-50 text-orange-900 border-orange-200', iconBg: 'bg-orange-600 text-white' };
    case 'Video':
      return { icon: Film, badge: 'bg-sky-50 text-sky-800 border-sky-200', iconBg: 'bg-sky-600 text-white' };
    case 'Audio':
      return { icon: Headphones, badge: 'bg-teal-50 text-teal-800 border-teal-200', iconBg: 'bg-teal-600 text-white' };
    case 'Simulation':
      return { icon: FlaskConical, badge: 'bg-cyan-50 text-cyan-900 border-cyan-200', iconBg: 'bg-cyan-700 text-white' };
    default:
      return { icon: FileText, badge: 'bg-slate-100 text-slate-800 border-slate-200', iconBg: 'bg-slate-700 text-white' };
  }
}

function normalizeExternalType(raw?: string): string {
  if (!raw || raw === 'all') return 'all';
  const v = raw.toLowerCase();
  if (v === 'chapter_pdf' || v === 'pdf') return 'PDF';
  if (v === 'slides' || v === 'ppt') return 'PPT';
  if (v === 'notes') return 'Notes';
  if (v === 'quiz') return 'Quiz';
  if (v === 'flashcards') return 'Flashcards';
  if (v === 'video_overview' || v === 'video') return 'Video';
  if (v === 'audio_overview' || v === 'audio') return 'Audio';
  if (v === 'simulation' || v === 'sim' || v === 'lab') return 'Simulation';
  if (v === 'other') return 'Other';
  return 'all';
}

export function SheetResourceBrowser({
  lang,
  role,
  externalClass,
  externalSubject,
  externalChapter,
  externalType,
  externalSearch,
  hideFilterBar = false,
  showEmptyState = false,
  headingEn,
  headingOr,
  onCountChange,
}: SheetResourceBrowserProps) {
  const isOr = lang === 'or';
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<GoogleSheetCmsMeta | null>(null);
  const [hierarchy, setHierarchy] = useState<SheetClassNode[]>([]);
  const [resources, setResources] = useState<SheetResource[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [classFilter, setClassFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [videoModal, setVideoModal] = useState<{ title: string; embedUrl: string } | null>(null);

  const effectiveClass = externalClass !== undefined ? externalClass : classFilter;
  const effectiveSubject = externalSubject !== undefined ? externalSubject : subjectFilter;
  const effectiveChapter =
    externalChapter !== undefined
      ? externalChapter === 'ALL' || !externalChapter
        ? 'all'
        : externalChapter
      : chapterFilter;
  const effectiveType =
    externalType !== undefined ? normalizeExternalType(externalType) : typeFilter;
  const effectiveSearch = externalSearch !== undefined ? externalSearch : searchQuery;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheetCmsResources({ role });
      setMeta(data.meta);
      setHierarchy(data.classes);
      setResources(data.resources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Google Sheet resources.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void loadData();
    return subscribeSheetCmsUpdates(() => void loadData());
  }, [loadData]);

  const classOptions = useMemo(() => hierarchy.map((c) => c.label), [hierarchy]);

  const subjectOptions = useMemo(() => {
    if (effectiveClass === 'all') {
      return Array.from(
        new Set(hierarchy.flatMap((c) => c.subjects.map((s) => s.name)))
      ).sort((a, b) => a.localeCompare(b));
    }
    const cls = hierarchy.find((c) => c.label.toLowerCase() === effectiveClass.toLowerCase());
    return cls ? cls.subjects.map((s) => s.name) : [];
  }, [hierarchy, effectiveClass]);

  const chapterOptions = useMemo(() => {
    const out = new Set<string>();
    for (const cls of hierarchy) {
      if (effectiveClass !== 'all' && cls.label.toLowerCase() !== effectiveClass.toLowerCase()) {
        continue;
      }
      for (const subj of cls.subjects) {
        if (
          effectiveSubject !== 'all' &&
          !subj.name.toLowerCase().includes(effectiveSubject.toLowerCase()) &&
          !effectiveSubject.toLowerCase().includes(subj.name.toLowerCase())
        ) {
          continue;
        }
        for (const ch of subj.chapters) out.add(ch.title);
      }
    }
    return Array.from(out).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [hierarchy, effectiveClass, effectiveSubject]);

  const filteredResources = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    const normExtClass =
      effectiveClass && effectiveClass.toLowerCase() !== 'all'
        ? normalizeClientClassName(effectiveClass).toLowerCase()
        : '';
    const normExtSubj =
      effectiveSubject && effectiveSubject.toLowerCase() !== 'all'
        ? normalizeClientSubjectName(effectiveSubject).toLowerCase()
        : '';
    const normExtCh =
      effectiveChapter && effectiveChapter.toLowerCase() !== 'all'
        ? effectiveChapter.trim().replace(/^\d+[\.\)\-:\s]+/, '').toLowerCase()
        : '';

    return resources.filter((r) => {
      if (normExtClass) {
        if (normalizeClientClassName(r.className).toLowerCase() !== normExtClass) return false;
      }
      if (normExtSubj) {
        const rs = normalizeClientSubjectName(r.subject).toLowerCase();
        const rawRs = r.subject.toLowerCase();
        const matches =
          rs === normExtSubj ||
          rs.includes(normExtSubj) ||
          normExtSubj.includes(rs) ||
          rawRs.includes(normExtSubj) ||
          normExtSubj.includes(rawRs);
        if (!matches) return false;
      }
      if (normExtCh) {
        const rc = r.chapter.trim().toLowerCase();
        const rawEc = effectiveChapter.trim().toLowerCase();
        if (!(rc === rawEc || rc === normExtCh || rc.includes(normExtCh) || normExtCh.includes(rc))) {
          return false;
        }
      }
      if (effectiveType && effectiveType !== 'all') {
        if (r.type.toLowerCase() !== effectiveType.toLowerCase()) return false;
      }
      if (q) {
        const hay = `${r.title} ${r.chapter} ${r.subject} ${r.className} ${r.type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, effectiveClass, effectiveSubject, effectiveChapter, effectiveType, effectiveSearch]);

  useEffect(() => {
    onCountChange?.(filteredResources.length);
  }, [filteredResources.length, onCountChange]);

  const groupedByChapter = useMemo(() => {
    const map = new Map<
      string,
      { key: string; className: string; subject: string; chapter: string; items: SheetResource[] }
    >();
    for (const r of filteredResources) {
      const key = `${r.className}||${r.subject}||${r.chapter}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(r);
      } else {
        map.set(key, {
          key,
          className: r.className,
          subject: r.subject,
          chapter: r.chapter,
          items: [r],
        });
      }
    }
    return Array.from(map.values());
  }, [filteredResources]);

  if (!loading && (!meta?.sheetUrl || resources.length === 0)) {
    if (hideFilterBar) return null;
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-2">
        <Table2 className="w-8 h-8 text-emerald-700 mx-auto" />
        <p className="text-sm font-bold text-slate-900">
          {isOr
            ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଗୁଗଲ୍ ସିଟ୍ ସଂଯୁକ୍ତ ହୋଇନାହିଁ'
            : 'No Google Sheet CMS Resources Linked Yet'}
        </p>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          {isOr
            ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ପାଠ୍ୟକ୍ରମ ରିସୋର୍ସ୍ ସଂଯୁକ୍ତ ହୋଇନାହିଁ। ବିଦ୍ୟାଳୟ ସଂଯୋଜକଙ୍କ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ।'
            : 'No curriculum resources are linked yet. Contact your school coordinator to link the curriculum spreadsheet.'}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {!hideFilterBar && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-emerald-700 text-white inline-flex items-center justify-center shrink-0">
                <Table2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                  {isOr
                    ? headingOr || 'ଗୁଗଲ୍ ସିଟ୍ ପାଠ୍ୟ ସାମଗ୍ରୀ'
                    : headingEn || 'Google Sheet CMS Resources'}
                </h3>
                <p className="text-[11px] text-slate-600">
                  {filteredResources.length} {isOr ? 'ସାମଗ୍ରୀ' : 'resources'} ·{' '}
                  {meta?.lastSyncedAt
                    ? `${isOr ? 'ସିଙ୍କ୍:' : 'Synced:'} ${new Date(meta.lastSyncedAt).toLocaleString()}`
                    : isOr
                      ? 'ସିଙ୍କ୍ ଅପେକ୍ଷାରେ'
                      : 'Ready'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isOr ? 'ରିଫ୍ରେଶ୍' : 'Refresh'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setSubjectFilter('all');
                setChapterFilter('all');
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[38px]"
            >
              <option value="all">{isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ' : 'All Classes'}</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setChapterFilter('all');
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[38px]"
            >
              <option value="all">{isOr ? 'ସମସ୍ତ ବିଷୟ' : 'All Subjects'}</option>
              {subjectOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[38px]"
            >
              <option value="all">{isOr ? 'ସମସ୍ତ ଅଧ୍ୟାୟ' : 'All Chapters'}</option>
              {chapterOptions.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[38px]"
            >
              {TYPE_OPTIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isOr ? 'ଖୋଜନ୍ତୁ...' : 'Search resources...'}
                className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 min-h-[38px]"
              />
            </div>
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {groupedByChapter.length === 0 ? (
        showEmptyState && !loading ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-1.5">
            <Table2 className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-900">
              {isOr
                ? 'ଏହି ଅଧ୍ୟାୟ ବା ଫିଲ୍ଟର୍ ପାଇଁ କୌଣସି ସାମଗ୍ରୀ ମିଳିଲା ନାହିଁ'
                : 'No Google Sheet resources match this chapter or filter yet'}
            </p>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଅନ୍ୟ ଏକ ଫର୍ମାଟ୍ କିମ୍ବା ଅଧ୍ୟାୟ ବାଛନ୍ତୁ।'
                : 'Try switching the resource type chip to "All" or selecting another chapter.'}
            </p>
          </div>
        ) : null
      ) : (
        <div className="space-y-3">
          {groupedByChapter.map((group) => (
            <section
              key={group.key}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
            >
              <header className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200">
                    {group.className}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 border border-sky-200">
                    {group.subject}
                  </span>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-950">
                    {group.chapter}
                  </h4>
                </div>
                <span className="text-[11px] font-semibold text-slate-600">
                  {group.items.length} {isOr ? 'ଟି ଫାଇଲ୍' : group.items.length === 1 ? 'item' : 'items'}
                </span>
              </header>

              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {group.items.map((item, idx) => {
                  const style = getTypeStyle(item.type);
                  const Icon = style.icon;
                  const safeUrl = getSafeExternalUrl(item.url);
                  const ytEmbed = item.type === 'Video' && safeUrl ? extractYouTubeEmbedUrl(safeUrl) : null;

                  return (
                    <article
                      key={`${item.id}-${idx}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 transition-colors p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${style.iconBg}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs sm:text-sm font-bold text-slate-950 leading-snug break-words">
                            {item.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${style.badge}`}
                            >
                              {item.type}
                            </span>
                            {item.aiContext && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border border-violet-200 bg-violet-50 text-violet-800">
                                <Sparkles className="w-2.5 h-2.5" />
                                AI Context
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1 border-t border-slate-200/70">
                        {ytEmbed && (
                          <button
                            type="button"
                            onClick={() => setVideoModal({ title: item.title, embedUrl: ytEmbed })}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white px-2.5 py-1.5 text-xs font-bold cursor-pointer min-h-[34px]"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ଚଲାନ୍ତୁ' : 'Watch'}</span>
                          </button>
                        )}
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1.5 text-xs font-bold min-h-[34px]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ଖୋଲନ୍ତୁ' : 'Open / View'}</span>
                          </a>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500">
                            {isOr ? 'କୌଣସି ଲିଙ୍କ୍ ନାହିଁ' : 'No URL provided'}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {videoModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoModal(null);
          }}
        >
          <div className="w-full max-w-3xl rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden shadow-2xl">
            <header className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 text-white">
              <h4 className="text-sm font-bold truncate">{videoModal.title}</h4>
              <button
                type="button"
                onClick={() => setVideoModal(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={videoModal.embedUrl}
                title={videoModal.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
