import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Eye,
  FileText,
  Film,
  FlaskConical,
  Globe2,
  Headphones,
  Layers,
  ListChecks,
  Loader2,
  Presentation,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  TLM_ASSET_TYPES,
  TLM_LANGUAGES,
  getTlmLangMeta,
  getTlmTypeLabel,
  type TlmAsset,
  type TlmAssetType,
  type TlmLanguage,
  type TlmVideoDurationMode,
} from '../../types/tlm';
import { TlmAssetPreview } from './TlmAssetPreview';
import { TlmAssetActions } from './TlmAssetActions';
import {
  listOfflineMaterials,
  saveOfflineMaterial,
} from '../../utils/offlineMaterialsDb';
import { subscribeVaultIndexUpdates } from '../../utils/vaultIndexSync';
import { NumberedChapterTopicsList } from '../knowledge/NumberedChapterTopicsList';
import {
  cleanTopicList,
  filterRealChapters,
  formatNumberedChapterOption,
} from '../../utils/chapterDisplay';

interface TaxChapter {
  id: string;
  chapterNumber: number;
  chapter_number?: number;
  chapter_title?: string;
  titleEn: string;
  titleOr: string;
  topics?: string[];
  pageRange?: string;
  source?: 'syllabus' | 'indexed_pdf' | 'vault_pdf';
  indexedChunkCount?: number;
  pdfVaultId?: string;
  ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
  isPartial?: boolean;
  locked?: boolean;
  topicsIndexed?: boolean;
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

type StudioAssetType = Exclude<TlmAssetType, 'lesson_plan'>;

const STUDIO_ASSET_TYPES = TLM_ASSET_TYPES.filter(
  (t): t is (typeof TLM_ASSET_TYPES)[number] & { id: StudioAssetType } =>
    t.id !== 'lesson_plan'
);

const ASSET_ICONS: Record<StudioAssetType, typeof BookOpen> = {
  notes: BookOpen,
  slides: Presentation,
  flashcards: Layers,
  quiz: ListChecks,
  simulation: FlaskConical,
  audio_overview: Headphones,
  video_overview: Film,
  chapter_pdf: FileText,
};

export interface TeachingTlmTabProps {
  lang: Language;
  hideSelectors?: boolean;
  externalClass?: string;
  externalSubject?: string;
  externalChapter?: string;
  externalChapterId?: string;
}

export function TeachingTlmTab({
  lang,
  hideSelectors = false,
  externalClass,
  externalSubject,
  externalChapter,
  externalChapterId,
}: TeachingTlmTabProps) {
  const isOr = lang === 'or';
  const { apiFetch, activeRole } = useAuthRbac();
  const isDeveloper = activeRole === 'developer';

  const [classes, setClasses] = useState<TaxClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState(externalClass || 'Class 10');
  const [selectedSubjectId, setSelectedSubjectId] = useState(externalSubject || '');
  const [selectedChapterId, setSelectedChapterId] = useState(externalChapterId || '');

  // Explicit required trilingual selector: Odia ('or'), Hindi ('hi'), or English ('en')
  const [targetLang, setTargetLang] = useState<TlmLanguage>(lang === 'or' ? 'or' : 'en');
  const [assetType, setAssetType] = useState<StudioAssetType>('notes');
  const [videoDurationMode, setVideoDurationMode] = useState<TlmVideoDurationMode>('auto');
  const [customFocus, setCustomFocus] = useState('');
  const [publishOnCreate, setPublishOnCreate] = useState(true);
  const [forceRegenerate, setForceRegenerate] = useState(false);

  // Optional Chapter PDF link fields
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfSummary, setPdfSummary] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [assets, setAssets] = useState<TlmAsset[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [activeAsset, setActiveAsset] = useState<TlmAsset | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

  const loadTaxonomy = useCallback(async () => {
    try {
      const resp = await fetch('/api/k10/taxonomy');
      if (!resp.ok) return;
      const data = (await resp.json()) as { classes?: TaxClass[] };
      if (!Array.isArray(data.classes) || data.classes.length === 0) return;
      const fetchedClasses = data.classes;
      setClasses(fetchedClasses);
      setSelectedClassId((prevClassId) => {
        const cls =
          fetchedClasses.find((c) => c.id === prevClassId) ??
          fetchedClasses.find((c) => c.id === 'Class 10') ??
          fetchedClasses[0];
        setSelectedSubjectId((prevSubjId) => {
          const subj =
            cls.subjects.find((s) => s.id === prevSubjId) ?? cls.subjects[0];
          setSelectedChapterId((prevChId) => {
            if (!subj) return '';
            const exists = subj.chapters.some((ch) => ch.id === prevChId);
            return exists ? prevChId : subj.chapters[0]?.id ?? '';
          });
          return subj?.id ?? '';
        });
        return cls.id;
      });
    } catch {
      // non-fatal
    }
  }, []);

  const loadAssets = useCallback(async () => {
    setLoadingAssets(true);
    try {
      const resp = await apiFetch('/api/tlm/assets');
      if (!resp.ok) throw new Error('offline');
      const data = (await resp.json()) as { assets?: TlmAsset[] };
      if (Array.isArray(data.assets)) {
        const cleaned = data.assets.filter((item) => item.assetType !== 'lesson_plan');
        setAssets(cleaned);
        // Mirror online TLM assets locally in IndexedDB for offline access
        void Promise.all(
          cleaned.slice(0, 30).map((item) =>
            saveOfflineMaterial<TlmAsset>({
              id: `tlm_${item.id}`,
              kind: 'tlm',
              title: item.title,
              subtitle: `${item.className} · ${item.subject} · ${item.chapterTitle}`,
              payload: item,
            })
          )
        );
      }
    } catch {
      const offlineItems = await listOfflineMaterials<TlmAsset>('tlm');
      if (offlineItems.length > 0) {
        setAssets(
          offlineItems
            .map((rec) => rec.payload)
            .filter((item) => item && item.assetType !== 'lesson_plan')
        );
      }
    } finally {
      setLoadingAssets(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadTaxonomy();
    void loadAssets();
    return subscribeVaultIndexUpdates(() => {
      void loadTaxonomy();
    });
  }, [loadTaxonomy, loadAssets]);

  const hasIndexingChapter = useMemo(
    () =>
      classes.some((c) =>
        c.subjects.some((s) =>
          s.chapters.some((ch) => ch.ingestionStatus === 'INDEXING')
        )
      ),
    [classes]
  );

  useEffect(() => {
    if (!hasIndexingChapter) return;
    const timer = window.setInterval(() => {
      void loadTaxonomy();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasIndexingChapter, loadTaxonomy]);

  useEffect(() => {
    if (!externalClass || classes.length === 0) return;
    const normCls = externalClass.trim().toLowerCase();
    const matchedCls = classes.find(
      (c) =>
        c.id.toLowerCase() === normCls ||
        c.labelEn.toLowerCase() === normCls
    );
    if (!matchedCls) return;
    if (selectedClassId !== matchedCls.id) {
      setSelectedClassId(matchedCls.id);
    }

    const normSubj = (externalSubject || '').trim().toLowerCase();
    const matchedSubj =
      matchedCls.subjects.find(
        (s) =>
          s.id.toLowerCase() === normSubj ||
          s.nameEn.toLowerCase() === normSubj ||
          (normSubj && s.nameEn.toLowerCase().includes(normSubj)) ||
          (normSubj && normSubj.includes(s.nameEn.toLowerCase()))
      ) ?? matchedCls.subjects[0];
    if (matchedSubj && selectedSubjectId !== matchedSubj.id) {
      setSelectedSubjectId(matchedSubj.id);
    }

    if (matchedSubj) {
      const normCh = (externalChapter || '').trim().toLowerCase();
      const matchedCh =
        (externalChapterId && matchedSubj.chapters.find((ch) => ch.id === externalChapterId)) ||
        (normCh && normCh !== 'all'
          ? matchedSubj.chapters.find(
              (ch) =>
                ch.titleEn.trim().toLowerCase() === normCh ||
                (ch.chapter_title || '').trim().toLowerCase() === normCh ||
                ch.titleEn.trim().toLowerCase().includes(normCh) ||
                normCh.includes(ch.titleEn.trim().toLowerCase())
            )
          : null) ||
        matchedSubj.chapters[0];
      if (matchedCh && selectedChapterId !== matchedCh.id) {
        setSelectedChapterId(matchedCh.id);
      }
    }
  }, [
    externalClass,
    externalSubject,
    externalChapter,
    externalChapterId,
    classes,
    selectedClassId,
    selectedSubjectId,
    selectedChapterId,
  ]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId]
  );
  const activeSubject = useMemo(
    () => activeClass?.subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [activeClass, selectedSubjectId]
  );
  const activeChapter = useMemo(
    () => activeSubject?.chapters.find((ch) => ch.id === selectedChapterId) ?? null,
    [activeSubject, selectedChapterId]
  );

  const handleClassChange = (classId: string) => {
    setSelectedClassId(classId);
    const cls = classes.find((c) => c.id === classId);
    const subj = cls?.subjects[0];
    setSelectedSubjectId(subj?.id ?? '');
    setSelectedChapterId(subj?.chapters[0]?.id ?? '');
  };

  const handleSubjectChange = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    const subj = activeClass?.subjects.find((s) => s.id === subjectId);
    setSelectedChapterId(subj?.chapters[0]?.id ?? '');
  };

  const handleGenerate = async () => {
    if (!activeClass || !activeSubject || !activeChapter) return;
    setGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (assetType === 'chapter_pdf' && pdfUrl.trim()) {
        const resp = await apiFetch('/api/tlm/assets/chapter-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            className: activeClass.id,
            subject: activeSubject.id,
            chapterId: activeChapter.id,
            chapterTitle: activeChapter.titleEn,
            language: targetLang,
            title: pdfTitle.trim() || `${activeChapter.titleEn} PDF`,
            summary: pdfSummary.trim(),
            pdfUrl: pdfUrl.trim(),
            publishImmediately: publishOnCreate,
          }),
        });
        const data = (await resp.json()) as { ok?: boolean; asset?: TlmAsset; error?: string };
        if (!resp.ok || !data.asset) throw new Error(data.error || 'Could not save Chapter PDF.');
        setActiveAsset(data.asset);
        setAssets((prev) => [data.asset!, ...prev]);
        setPdfTitle('');
        setPdfSummary('');
        setPdfUrl('');
        window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
        setStatusMsg(
          isOr
            ? 'ଅଧ୍ୟାୟ PDF ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀରେ ସଂରକ୍ଷିତ ଓ ସିଙ୍କ୍ ହେଲା।'
            : 'Chapter PDF saved & synced to Digital Library.'
        );
        return;
      }

      const resp = await apiFetch('/api/tlm/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          className: activeClass.id,
          subject: activeSubject.id,
          chapterId: activeChapter.id,
          chapterTitle: activeChapter.titleEn,
          customFocus: customFocus.trim() || undefined,
          assetType,
          language: targetLang,
          ...(assetType === 'video_overview' ? { videoDurationMode } : {}),
          publishImmediately: publishOnCreate,
          forceRegenerate,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        asset?: TlmAsset;
        cacheHit?: boolean;
        generationSource?: string;
        error?: string;
        code?: string;
        languageCheck?: { scriptMatchPercent: number };
      };
      if (!resp.ok || !data.asset) {
        throw new Error(data.error || 'Generation failed.');
      }
      setActiveAsset(data.asset);
      setAssets((prev) =>
        prev.some((a) => a.id === data.asset!.id) ? prev : [data.asset!, ...prev]
      );
      void saveOfflineMaterial<TlmAsset>({
        id: `tlm_${data.asset.id}`,
        kind: 'tlm',
        title: data.asset.title,
        subtitle: `${data.asset.className} · ${data.asset.subject} · ${data.asset.chapterTitle}`,
        payload: data.asset,
      });
      window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
      const langLabel = getTlmLangMeta(targetLang).nativeLabel;
      const pct = data.languageCheck?.scriptMatchPercent;
      if (data.cacheHit) {
        setStatusMsg(
          isOr
            ? `${getTlmTypeLabel(assetType, targetLang)} (${langLabel}) · କ୍ୟାସ୍‌ରୁ ଲୋଡ୍ ହେଲା (0 ଟୋକେନ୍ ଖର୍ଚ୍ଚ)`
            : `${getTlmTypeLabel(assetType, targetLang)} (${langLabel}) · Loaded from cache (0 API tokens used)`
        );
      } else {
        const syncedSuffix = publishOnCreate
          ? isOr
            ? ' · ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀରେ ସିଙ୍କ୍ ହେଲା'
            : ' · Synced to Digital Library'
          : '';
        setStatusMsg(
          (pct
            ? `${getTlmTypeLabel(assetType, targetLang)} (${langLabel} · ${pct}%)`
            : `${getTlmTypeLabel(assetType, targetLang)} (${langLabel})`) + syncedSuffix
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate TLM.');
    } finally {
      setGenerating(false);
    }
  };

  const handleTogglePublish = async (asset: TlmAsset) => {
    setBusyAssetId(asset.id);
    setErrorMsg(null);
    try {
      const nextStatus = asset.status === 'published' ? 'draft' : 'published';
      const resp = await apiFetch(`/api/tlm/assets/${encodeURIComponent(asset.id)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await resp.json()) as { asset?: TlmAsset; error?: string };
      if (!resp.ok || !data.asset) throw new Error(data.error || 'Status update failed.');
      setAssets((prev) => prev.map((a) => (a.id === data.asset!.id ? data.asset! : a)));
      if (activeAsset?.id === data.asset.id) setActiveAsset(data.asset);
      window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
      setStatusMsg(
        nextStatus === 'published'
          ? isOr
            ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀରେ ପ୍ରକାଶିତ ହେଲା।'
            : 'Published to Digital Library.'
          : isOr
            ? 'ଡ୍ରାଫ୍ଟକୁ ଫେରାଗଲା।'
            : 'Moved back to draft.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update publish status.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDelete = async (assetId: string) => {
    setBusyAssetId(assetId);
    setErrorMsg(null);
    try {
      const resp = await apiFetch(`/api/tlm/assets/${encodeURIComponent(assetId)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Explicit-Developer-Delete': 'DELETE_CONTENT',
        },
        body: JSON.stringify({ confirmDeveloperDelete: true }),
      });
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Delete Content is restricted strictly to Developer authorization.');
      }
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      if (activeAsset?.id === assetId) setActiveAsset(null);
      window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete asset.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleSaveEdit = async (
    assetId: string,
    patch: { title: string; summary: string; content: Record<string, unknown> }
  ) => {
    const resp = await apiFetch(`/api/tlm/assets/${encodeURIComponent(assetId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = (await resp.json()) as { asset?: TlmAsset; error?: string };
    if (!resp.ok || !data.asset) {
      setErrorMsg(data.error || 'Could not save edits.');
      return;
    }
    setAssets((prev) => prev.map((a) => (a.id === data.asset!.id ? data.asset! : a)));
    setActiveAsset(data.asset);
    window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
  };

  const filteredAssets = useMemo(() => {
    if (!activeClass || !activeSubject || !activeChapter) return assets;
    const chapterMatches = assets.filter(
      (a) =>
        a.className.toLowerCase() === activeClass.id.toLowerCase() &&
        a.subject.toLowerCase() === activeSubject.id.toLowerCase() &&
        (a.chapterId === activeChapter.id ||
          a.chapterTitle.trim().toLowerCase() === activeChapter.titleEn.trim().toLowerCase())
    );
    return chapterMatches;
  }, [assets, activeClass, activeSubject, activeChapter]);

  return (
    <div className="space-y-6">
      {/* SINGLE CLEAN, NON-REPETITIVE TLM GENERATOR PANEL */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        {!hideSelectors && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="tlm-class" className="text-xs font-bold text-slate-600">
                {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
              </label>
              <select
                id="tlm-class"
                value={selectedClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isOr ? c.labelOr : c.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tlm-subject" className="text-xs font-bold text-slate-600">
                {isOr ? 'ବିଷୟ' : 'Subject'}
              </label>
              <select
                id="tlm-subject"
                value={selectedSubjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
              >
                {(activeClass?.subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {isOr ? s.nameOr : s.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tlm-chapter" className="text-xs font-bold text-slate-600">
                {isOr ? 'ଅଧ୍ୟାୟ' : 'Chapter'}
              </label>
              <select
                id="tlm-chapter"
                value={selectedChapterId}
                onChange={(e) => setSelectedChapterId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px] font-odia"
              >
                {filterRealChapters(activeSubject?.chapters ?? [], activeSubject?.nameEn).map((ch, idx) => (
                  <option key={ch.id} value={ch.id}>
                    {formatNumberedChapterOption(
                      ch.chapter_number ?? ch.chapterNumber,
                      isOr ? ch.titleOr || ch.chapter_title || ch.titleEn : ch.chapter_title || ch.titleEn || ch.titleOr,
                      idx,
                      ch.titleOr
                    )}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* NUMBERED CHAPTER & TOPICS INDEX (Synchronized with Direct PDF Vault) */}
        {activeClass && activeSubject && activeSubject.chapters.length > 0 && (
          <NumberedChapterTopicsList
            chapters={filterRealChapters(activeSubject.chapters, activeSubject.nameEn).map((ch, idx) => ({
              id: ch.id,
              chapterNumber: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
              chapter_number: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
              chapter_title: ch.chapter_title || ch.titleEn,
              titleEn: ch.chapter_title || ch.titleEn,
              titleOr: ch.titleOr,
              topics: cleanTopicList(ch.topics),
              pageRange: ch.pageRange,
              ingestionStatus: ch.ingestionStatus,
              isPartial: ch.isPartial,
              locked: ch.locked,
              topicsIndexed: ch.topicsIndexed,
            }))}
            isOr={isOr}
            heading={
              isOr
                ? `${activeClass.labelOr} · ${activeSubject.nameOr} — ଅଧ୍ୟାୟ ଓ ଟପିକ୍ (${filterRealChapters(activeSubject.chapters, activeSubject.nameEn).length})`
                : `${activeClass.labelEn} · ${activeSubject.nameEn} — Chapters & Topics (${filterRealChapters(activeSubject.chapters, activeSubject.nameEn).length})`
            }
            selectedChapterId={selectedChapterId}
            selectedTopic={customFocus}
            onSelectChapter={(ch) => setSelectedChapterId(ch.id)}
            onSelectTopic={(ch, topic) => {
              setSelectedChapterId(ch.id);
              setCustomFocus(topic);
            }}
            maxHeightClass="max-h-60"
            compact
          />
        )}

        {/* REQUIRED TRILINGUAL LANGUAGE SELECTOR */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Globe2 className="w-4 h-4 text-emerald-800" />
            <span>
              {isOr ? 'ଆଉଟପୁଟ୍ ଭାଷା (ଆବଶ୍ୟକ)' : 'Output Language (Required)'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Output language">
            {TLM_LANGUAGES.map((l) => {
              const active = targetLang === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTargetLang(l.id)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors cursor-pointer min-h-[44px] ${
                    active
                      ? 'border-emerald-800 bg-emerald-800 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span>{l.nativeLabel}</span>
                  {l.id !== 'en' && (
                    <span className={`hidden sm:inline text-xs font-medium ml-1.5 ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                      ({l.englishLabel})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SINGLE ASSET-TYPE SELECTOR */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700">
            {isOr ? 'TLM ପ୍ରକାର ଚୟନ କରନ୍ତୁ' : 'Asset Type'}
          </p>
          <div className="flex flex-wrap gap-2">
            {STUDIO_ASSET_TYPES.map((t) => {
              const Icon = ASSET_ICONS[t.id];
              const active = assetType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAssetType(t.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-left cursor-pointer min-h-[44px] transition-colors ${
                    active
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-white hover:border-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">
                    {targetLang === 'or' ? t.labelOr : targetLang === 'hi' ? t.labelHi : t.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional focus or Chapter PDF URL */}
        {assetType === 'chapter_pdf' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <input
              type="text"
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
              placeholder={isOr ? 'PDF ଶୀର୍ଷକ (ଇଚ୍ଛାଧୀନ)' : 'PDF Title (optional)'}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={pdfUrl}
              onChange={(e) => setPdfUrl(e.target.value)}
              placeholder={isOr ? 'PDF ଲିଙ୍କ୍ (ଖାଲି ଛାଡ଼ିଲେ AI ତିଆରି ହେବ)' : 'https://... PDF URL (optional)'}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={pdfSummary}
              onChange={(e) => setPdfSummary(e.target.value)}
              placeholder={isOr ? 'ସଂକ୍ଷିପ୍ତ ବିବରଣୀ' : 'Short summary'}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {assetType === 'video_overview' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    {isOr ? 'ଭିଡିଓ ଅବଧି (ସମ୍ପୂର୍ଣ୍ଣ ବିଷୟ ପାଇଁ)' : 'Video Duration (Flexible NotebookLM Style)'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {isOr
                      ? 'ସହଜ, ଛାତ୍ର-ଅନୁକୂଳ ଭାଷା · ଭିଡିଓ ପ୍ଲେବ୍ୟାକ୍ ଓ ଡାଉନଲୋଡ୍'
                      : 'Simple, kid-friendly narration · Direct playback & download'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'auto', en: 'Auto (Complete)', or: 'ସ୍ୱୟଂଚାଳିତ (ସମ୍ପୂର୍ଣ୍ଣ)' },
                      { id: 'short', en: 'Short (~2 min)', or: 'ସଂକ୍ଷିପ୍ତ (~୨ ମିନିଟ୍)' },
                      { id: 'medium', en: 'Detailed (~4 min)', or: 'ବିସ୍ତୃତ (~୪ ମିନିଟ୍)' },
                      { id: 'deep', en: 'Deep Dive (~6+ min)', or: 'ଗଭୀର (~୬+ ମିନିଟ୍)' },
                    ] as const
                  ).map((opt) => {
                    const active = videoDurationMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVideoDurationMode(opt.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'border-emerald-800 bg-emerald-800 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {isOr ? opt.or : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <input
              type="text"
              value={customFocus}
              onChange={(e) => setCustomFocus(e.target.value)}
              placeholder={
                assetType === 'simulation'
                  ? isOr
                    ? 'ଉଦାହରଣ: ଓମ୍‌ଙ୍କ ନିୟମ ସର୍କିଟ୍, ପେଣ୍ଡୁଲମ୍ ଗତି, ଆଲୋକ ପ୍ରତିଫଳନ କିମ୍ବା ପାରାବୋଲା ଗ୍ରାଫ୍...'
                    : 'Describe your interactive simulation (e.g., Ohm’s law circuit, pendulum motion, projectile lab)...'
                  : assetType === 'video_overview'
                    ? isOr
                      ? 'ଇଚ୍ଛାଧୀନ: ଛାତ୍ରଙ୍କ ପାଇଁ କୌଣସି ସହଜ ଉଦାହରଣ ବା ବିଶେଷ ବିଷୟ ଲେଖନ୍ତୁ...'
                      : 'Optional focus (e.g., explain with village examples, cover all formulas clearly)...'
                    : isOr
                      ? 'ଇଚ୍ଛାଧୀନ: କୌଣସି ନିର୍ଦ୍ଦିଷ୍ଟ ବିଷୟ ବା ପ୍ରଶ୍ନ ସ୍ତର ଲେଖନ୍ତୁ...'
                      : 'Optional focus note (e.g., key formulas, visual examples, exam revision)...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={publishOnCreate}
                onChange={(e) => setPublishOnCreate(e.target.checked)}
                className="w-4 h-4 accent-emerald-800"
              />
              <span>
                {isOr
                  ? 'ତିଆରି ହେବା ସଙ୍ଗେ ସଙ୍ଗେ ଛାତ୍ର କେନ୍ଦ୍ରରେ ପ୍ରକାଶ କରନ୍ତୁ'
                  : 'Publish immediately to Digital Library'}
              </span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={forceRegenerate}
                onChange={(e) => setForceRegenerate(e.target.checked)}
                className="w-3.5 h-3.5 accent-slate-800"
              />
              <span>
                {isOr ? 'ନୂଆକରି ତିଆରି କରନ୍ତୁ (କ୍ୟାସ୍ ଛାଡ଼ନ୍ତୁ)' : 'Bypass cache & regenerate'}
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={generating || !activeChapter}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-sm font-bold disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isOr ? 'ତିଆରି ହେଉଛି...' : 'Generating...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {assetType === 'chapter_pdf' && pdfUrl.trim()
                    ? isOr
                      ? 'PDF ସଂରକ୍ଷଣ କରନ୍ତୁ'
                      : 'Save Chapter PDF'
                    : isOr
                      ? `${getTlmTypeLabel(assetType, 'or')} ତିଆରି କରନ୍ତୁ`
                      : `Generate ${getTlmTypeLabel(assetType, targetLang)}`}
                </span>
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
            {errorMsg}
          </div>
        )}
        {statusMsg && !errorMsg && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900">
            {statusMsg}
          </div>
        )}
      </section>

      {/* ACTIVE PREVIEW */}
      {activeAsset && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {isOr ? 'ପ୍ରସ୍ତୁତ TLM ପ୍ରିଭ୍ୟୁ' : 'Preview'}
            </span>
            <button
              type="button"
              disabled={busyAssetId === activeAsset.id}
              onClick={() => void handleTogglePublish(activeAsset)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer min-h-[38px] ${
                activeAsset.status === 'published'
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'bg-slate-950 text-white hover:bg-slate-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {activeAsset.status === 'published'
                  ? isOr
                    ? 'ଡ୍ରାଫ୍ଟକୁ ଫେରାନ୍ତୁ'
                    : 'Unpublish'
                  : isOr
                    ? 'ଛାତ୍ର କେନ୍ଦ୍ରରେ ପ୍ରକାଶ କରନ୍ତୁ'
                    : 'Publish to Digital Library'}
              </span>
            </button>
          </div>
          <TlmAssetPreview
            asset={activeAsset}
            lang={lang}
            editable
            onSaveEdit={(patch) => handleSaveEdit(activeAsset.id, patch)}
            onAssetUpdate={(updated) => {
              setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
              setActiveAsset(updated);
            }}
          />
        </div>
      )}

      {/* CREATED & PUBLISHED TLM ASSETS LIST */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-slate-900">
            {isOr ? 'ସଂରକ୍ଷିତ ଓ ପ୍ରକାଶିତ TLM' : 'Saved & Published TLM'}{' '}
            <span className="text-slate-500 font-medium">({assets.length})</span>
          </h3>
        </div>

        {loadingAssets ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isOr ? 'ଲୋଡ୍ ହେଉଛି...' : 'Loading assets...'}</span>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            {isOr
              ? 'ଏହି ଅଧ୍ୟାୟ ପାଇଁ କୌଣସି TLM ଏପର୍ଯ୍ୟନ୍ତ ତିଆରି ହୋଇନାହିଁ।'
              : 'No TLM assets generated yet. Select a chapter, language, and asset type above.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAssets.map((item) => {
              const langMeta = getTlmLangMeta(item.language);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200">
                        {getTlmTypeLabel(item.assetType, item.language)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">
                        {langMeta.nativeLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          item.status === 'published'
                            ? 'bg-slate-900 text-white'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {item.status === 'published'
                          ? isOr
                            ? 'ପ୍ରକାଶିତ'
                            : 'Published'
                          : isOr
                            ? 'ଡ୍ରାଫ୍ଟ'
                            : 'Draft'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-950 line-clamp-1">{item.title}</h4>
                    <p className="text-xs text-slate-500 truncate">
                      {item.className} · {item.subject} · {item.chapterTitle}
                    </p>
                  </div>

                  {/* Always-visible Download (PDF), Download (PPTX), and Share on every card */}
                  <TlmAssetActions asset={item} lang={lang} compact />

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveAsset(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଦେଖନ୍ତୁ' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAssetId === item.id}
                      onClick={() => void handleTogglePublish(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {item.status === 'published'
                          ? isOr
                            ? 'ଡ୍ରାଫ୍ଟ'
                            : 'Unpublish'
                          : isOr
                            ? 'ପ୍ରକାଶ'
                            : 'Publish'}
                      </span>
                    </button>
                    {isDeveloper && (
                      <button
                        type="button"
                        disabled={busyAssetId === item.id}
                        onClick={() => void handleDelete(item.id)}
                        aria-label={isOr ? 'ବିଷୟବସ୍ତୁ ହଟାନ୍ତୁ' : 'Delete Content'}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-800 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ବିଷୟବସ୍ତୁ ହଟାନ୍ତୁ' : 'Delete Content'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
