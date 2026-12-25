import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Film,
  FlaskConical,
  Headphones,
  Layers,
  ListChecks,
  Loader2,
  Presentation,
  RefreshCw,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  TLM_LANGUAGES,
  getTlmLangMeta,
  getTlmTypeLabel,
  type TlmAsset,
  type TlmAssetType,
  type TlmLanguage,
} from '../../types/tlm';
import { TlmAssetActions } from './TlmAssetActions';
import { TlmAssetPreview } from './TlmAssetPreview';

interface TaxChapter {
  id: string;
  chapterNumber: number;
  titleEn: string;
  titleOr: string;
}

interface TaxSubject {
  id: string;
  nameEn: string;
  nameOr: string;
  chapters: TaxChapter[];
}

interface TaxClass {
  id: string;
  labelEn: string;
  labelOr: string;
  subjects: TaxSubject[];
}

interface StudentPublishedLibraryProps {
  lang: Language;
  grade: string;
  subject: string;
  onGradeChange: (next: string) => void;
  onSubjectChange: (next: string) => void;
  hideFilters?: boolean;
  externalChapterId?: string;
  externalChapterTitle?: string;
  externalAssetType?: string;
  externalLanguage?: 'all' | TlmLanguage;
  externalSearchQuery?: string;
  onCountChange?: (count: number) => void;
}

// Strictly read-only student-facing asset types (teacher lesson plans are excluded)
const STUDENT_ASSET_TYPES: Array<{
  id: Exclude<TlmAssetType, 'lesson_plan'>;
  labelEn: string;
  labelOr: string;
  icon: typeof BookOpen;
}> = [
  { id: 'chapter_pdf', labelEn: 'Chapter PDF', labelOr: 'ଅଧ୍ୟାୟ PDF', icon: FileText },
  { id: 'notes', labelEn: 'Notes', labelOr: 'ନୋଟ୍ସ', icon: BookOpen },
  { id: 'slides', labelEn: 'Slides / PPT', labelOr: 'ସ୍ଲାଇଡ୍ / PPT', icon: Presentation },
  { id: 'flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
  { id: 'quiz', labelEn: 'Quiz', labelOr: 'କୁଇଜ୍', icon: ListChecks },
  { id: 'simulation', labelEn: 'Simulation', labelOr: 'ସିମୁଲେସନ୍', icon: FlaskConical },
  { id: 'audio_overview', labelEn: 'Audio Overview', labelOr: 'ଅଡିଓ ସାରାଂଶ', icon: Headphones },
  { id: 'video_overview', labelEn: 'Video Overview', labelOr: 'ଭିଡିଓ ସାରାଂଶ', icon: Film },
];

const TYPE_ICONS: Record<TlmAssetType, typeof BookOpen> = {
  chapter_pdf: FileText,
  lesson_plan: BookOpen,
  notes: BookOpen,
  slides: Presentation,
  flashcards: Layers,
  quiz: ListChecks,
  simulation: FlaskConical,
  audio_overview: Headphones,
  video_overview: Film,
};

function readSharedAssetIdFromUrl(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('asset');
    const trimmed = raw?.trim() || '';
    return trimmed && /^[a-zA-Z0-9_-]{4,128}$/.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

export function StudentPublishedLibrary({
  lang,
  grade,
  subject,
  onGradeChange,
  onSubjectChange,
  hideFilters = false,
  externalChapterId,
  externalChapterTitle,
  externalAssetType,
  externalLanguage,
  externalSearchQuery = '',
  onCountChange,
}: StudentPublishedLibraryProps) {
  const isOr = lang === 'or';
  const { apiFetch } = useAuthRbac();

  const [classes, setClasses] = useState<TaxClass[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState('');
  const [assetTypeFilter, setAssetTypeFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | TlmLanguage>('all');

  const [assets, setAssets] = useState<TlmAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeAsset, setActiveAsset] = useState<TlmAsset | null>(null);
  const [sharedNotice, setSharedNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await apiFetch('/api/k10/taxonomy');
        if (!resp.ok) return;
        const data = (await resp.json()) as { classes?: TaxClass[] };
        if (!cancelled && Array.isArray(data.classes)) {
          setClasses(data.classes);
        }
      } catch {
        // Taxonomy is optional for viewing published assets
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === grade) ?? null,
    [classes, grade]
  );

  const subjectOptions = useMemo(() => currentClass?.subjects ?? [], [currentClass]);

  const currentSubject = useMemo(() => {
    if (!subjectOptions.length) return null;
    return (
      subjectOptions.find(
        (s) => s.id === subject || s.nameEn.toLowerCase() === subject.toLowerCase()
      ) ?? null
    );
  }, [subjectOptions, subject]);

  const chapterOptions = useMemo(() => currentSubject?.chapters ?? [], [currentSubject]);

  useEffect(() => {
    if (selectedChapterId && !chapterOptions.some((ch) => ch.id === selectedChapterId)) {
      setSelectedChapterId('');
    }
  }, [chapterOptions, selectedChapterId]);

  const effectiveChapterId = hideFilters ? (externalChapterId ?? '') : selectedChapterId;
  const effectiveAssetType = hideFilters ? (externalAssetType ?? 'all') : assetTypeFilter;
  const effectiveLanguage = hideFilters ? (externalLanguage ?? 'all') : languageFilter;

  const loadPublished = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (grade) params.set('className', grade);
      if (subject) params.set('subject', subject);
      if (effectiveChapterId) params.set('chapterId', effectiveChapterId);
      if (effectiveAssetType !== 'all') params.set('assetType', effectiveAssetType);
      if (effectiveLanguage !== 'all') params.set('language', effectiveLanguage);

      const resp = await apiFetch(`/api/tlm/published?${params.toString()}`);
      const data = (await resp.json()) as { assets?: TlmAsset[]; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not load published chapter resources.');
      }
      let list = Array.isArray(data.assets)
        ? data.assets.filter((item) => item.assetType !== 'lesson_plan')
        : [];
      if (hideFilters && externalChapterTitle && externalChapterTitle !== 'ALL') {
        const chLow = externalChapterTitle.trim().toLowerCase();
        const exactByTitle = list.filter(
          (item) =>
            (item.chapterTitle || '').trim().toLowerCase() === chLow ||
            (item.chapterId || '').trim().toLowerCase() === chLow ||
            (item.chapterTitle || '').trim().toLowerCase().includes(chLow) ||
            chLow.includes((item.chapterTitle || '').trim().toLowerCase())
        );
        if (effectiveChapterId) {
          list = list.length > 0 ? list : exactByTitle;
        } else {
          list = exactByTitle;
        }
      }
      setAssets(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'ପ୍ରକାଶିତ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
            : 'Could not load published learning materials.'
      );
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    grade,
    subject,
    effectiveChapterId,
    effectiveAssetType,
    effectiveLanguage,
    externalChapterTitle,
    hideFilters,
    isOr,
  ]);

  useEffect(() => {
    void loadPublished();
  }, [loadPublished]);

  useEffect(() => {
    const onLibrarySync = () => {
      void loadPublished();
    };
    window.addEventListener('sahayata-library-updated', onLibrarySync);
    return () => window.removeEventListener('sahayata-library-updated', onLibrarySync);
  }, [loadPublished]);

  const visibleAssets = useMemo(() => {
    const q = externalSearchQuery.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter((item) =>
      `${item.title} ${item.summary || ''} ${item.chapterTitle || ''} ${item.subject || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [assets, externalSearchQuery]);

  useEffect(() => {
    onCountChange?.(visibleAssets.length);
  }, [visibleAssets.length, onCountChange]);

  // Open direct shared link (?asset=<id>) if present
  useEffect(() => {
    const sharedId = readSharedAssetIdFromUrl();
    if (!sharedId) return;
    let cancelled = false;
    (async () => {
      try {
        const resp = await apiFetch(`/api/tlm/shared/${encodeURIComponent(sharedId)}`);
        const data = (await resp.json()) as { asset?: TlmAsset; error?: string };
        if (cancelled) return;
        if (!resp.ok || !data.asset) {
          setSharedNotice(
            isOr
              ? 'ଏହି ସେୟାର୍ ହୋଇଥିବା ସାମଗ୍ରୀ ବର୍ତ୍ତମାନ ପ୍ରକାଶିତ ନାହିଁ କିମ୍ବା ଉପଲବ୍ଧ ନାହିଁ।'
              : 'This shared resource is not published or could not be found.'
          );
          return;
        }
        setActiveAsset(data.asset);
      } catch {
        if (!cancelled) {
          setSharedNotice(
            isOr ? 'ସେୟାର୍ ଲିଙ୍କ୍ ଖୋଲିବାରେ ସମସ୍ୟା।' : 'Could not open the shared link.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, isOr]);

  const clearSharedQueryParam = () => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('asset')) {
        url.searchParams.delete('asset');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history errors inside sandboxed iframes
    }
  };

  if (activeAsset) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setActiveAsset(null);
            clearSharedQueryParam();
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isOr ? 'ସମସ୍ତ ପ୍ରକାଶିତ ସାମଗ୍ରୀକୁ ଫେରନ୍ତୁ' : 'Back to Published Library'}</span>
        </button>

        <TlmAssetPreview
          asset={activeAsset}
          lang={lang}
          editable={false}
          onAssetUpdate={(updated) => {
            setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            setActiveAsset(updated);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hideFilters && (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-950">
              {isOr ? 'ପ୍ରକାଶିତ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ' : 'Published Chapter Library'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {isOr
                ? 'କେନ୍ଦ୍ରୀକୃତ ଭଲ୍ଟ ଓ ଶିକ୍ଷକଙ୍କ ଦ୍ୱାରା ପ୍ରକାଶିତ ନୋଟ୍ସ, ସ୍ଲାଇଡ୍, ଫ୍ଲାସ୍‌କାର୍ଡ, କୁଇଜ୍, HTML ସିମୁଲେସନ୍, ଅଡିଓ ଓ ଭିଡିଓ ସାରାଂଶ'
                : 'Centralized Vault · Teacher-published Notes, Slides, Flashcards, Quizzes, Interactive HTML Simulations, Audio & Video Overviews'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPublished()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isOr ? 'ରିଫ୍ରେଶ୍' : 'Refresh'}</span>
          </button>
        </div>

        {/* Class -> Subject -> Chapter & Language filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
              {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
            </span>
            <select
              value={grade}
              onChange={(e) => {
                onGradeChange(e.target.value);
                setSelectedChapterId('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              {classes.length > 0
                ? classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {isOr ? cls.labelOr : cls.labelEn}
                    </option>
                  ))
                : ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
              {isOr ? 'ବିଷୟ' : 'Subject'}
            </span>
            <select
              value={subject}
              onChange={(e) => {
                onSubjectChange(e.target.value);
                setSelectedChapterId('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              {subjectOptions.length > 0
                ? subjectOptions.map((sub) => (
                    <option key={sub.id} value={sub.nameEn}>
                      {isOr ? sub.nameOr : sub.nameEn}
                    </option>
                  ))
                : ['Science', 'Mathematics', 'Social Studies', 'English', 'Odia Literature'].map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    )
                  )}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
              {isOr ? 'ଅଧ୍ୟାୟ' : 'Chapter'}
            </span>
            <select
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              <option value="">{isOr ? 'ସମସ୍ତ ଅଧ୍ୟାୟ' : 'All Chapters'}</option>
              {chapterOptions.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.chapterNumber}. {isOr ? ch.titleOr || ch.titleEn : ch.titleEn}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
              {isOr ? 'ଭାଷା' : 'Language'}
            </span>
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value as 'all' | TlmLanguage)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              <option value="all">{isOr ? 'ସମସ୍ତ ଭାଷା' : 'All Languages'}</option>
              {TLM_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nativeLabel} ({l.englishLabel})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Asset Type Filter Buttons */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => setAssetTypeFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer min-h-[36px] ${
              assetTypeFilter === 'all'
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {isOr ? 'ସମସ୍ତ ପ୍ରକାର' : 'All Materials'}
          </button>
          {STUDENT_ASSET_TYPES.map((item) => {
            const Icon = item.icon;
            const active = assetTypeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAssetTypeFilter(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer min-h-[36px] ${
                  active
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isOr ? item.labelOr : item.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>
      )}

      {sharedNotice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
          {sharedNotice}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 flex items-center justify-center gap-2 text-sm font-medium text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
          <span>{isOr ? 'ପ୍ରକାଶିତ ସାମଗ୍ରୀ ଖୋଜୁଛି...' : 'Loading published materials...'}</span>
        </div>
      ) : visibleAssets.length === 0 ? (
        hideFilters ? null : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-10 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-base font-bold text-slate-900">
              {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ପ୍ରକାଶିତ ସାମଗ୍ରୀ ନାହିଁ' : 'No published resources yet'}
            </p>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              {isOr
                ? 'ଆପଣଙ୍କ ଶିକ୍ଷକ ଏହି ଅଧ୍ୟାୟ ପାଇଁ PDF, ନୋଟ୍ସ, ସ୍ଲାଇଡ୍, ଫ୍ଲାସ୍‌କାର୍ଡ ବା କୁଇଜ୍ ପ୍ରକାଶ କଲେ ତାହା ଏଠାରେ ଦେଖାଯିବ।'
                : 'When your teacher publishes Chapter PDFs, Notes, Slides, Flashcards, Quizzes, or Audio/Video Overviews for this class and subject, they will appear here.'}
            </p>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleAssets.map((asset) => {
            const Icon = TYPE_ICONS[asset.assetType] ?? BookOpen;
            const langMeta = getTlmLangMeta(asset.language);
            const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);

            return (
              <article
                key={asset.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-emerald-700/60 transition-colors"
                style={{ fontFamily: langMeta.fontCss }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                      <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-900 inline-flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span>{typeLabel}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-bold">
                      {langMeta.nativeLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveAsset(asset)}
                    className="text-left block w-full cursor-pointer group"
                  >
                    <h4 className="text-base font-bold text-slate-950 group-hover:text-emerald-800 leading-snug">
                      {asset.title}
                    </h4>
                  </button>

                  {asset.summary && (
                    <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {asset.summary}
                    </p>
                  )}

                  <p className="text-[11px] font-medium text-slate-500">
                    {asset.className} · {asset.subject} · {asset.chapterTitle}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveAsset(asset)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[34px]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଖୋଲନ୍ତୁ' : 'Open'}</span>
                  </button>

                  <TlmAssetActions asset={asset} lang={lang} compact />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
