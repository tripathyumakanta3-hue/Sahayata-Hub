import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  Film,
  FlaskConical,
  Headphones,
  Layers,
  Library,
  ListChecks,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Language } from '../../types';
import { TeachingTlmTab } from '../tlm/TeachingTlmTab';
import { StudentPublishedLibrary } from '../tlm/StudentPublishedLibrary';
import { SheetResourceBrowser } from '../cms/SheetResourceBrowser';
import {
  fetchSheetCmsResources,
  normalizeClientClassName,
  normalizeClientSubjectName,
  subscribeSheetCmsUpdates,
  type SheetClassNode,
} from '../../utils/googleSheetCmsClient';
import { subscribeVaultIndexUpdates } from '../../utils/vaultIndexSync';

export type DigitalLibraryTlmTab = 'library' | 'tlm';

interface DigitalLibraryTlmModuleProps {
  lang: Language;
  initialTab?: DigitalLibraryTlmTab;
}

interface UnifiedChapter {
  id: string;
  chapterNumber: number;
  title: string;
}

interface UnifiedSubject {
  id: string;
  name: string;
  chapters: UnifiedChapter[];
}

interface UnifiedClass {
  id: string;
  level: number;
  label: string;
  subjects: UnifiedSubject[];
}

const FORMAT_FILTERS = [
  { id: 'all', labelEn: 'All', labelOr: 'ସମସ୍ତ', icon: Library },
  { id: 'PDF', labelEn: 'PDF', labelOr: 'PDF', icon: FileText },
  { id: 'Notes', labelEn: 'Notes', labelOr: 'ନୋଟ୍ସ', icon: BookOpen },
  { id: 'PPT', labelEn: 'PPT', labelOr: 'PPT', icon: Presentation },
  { id: 'Video', labelEn: 'Video', labelOr: 'ଭିଡିଓ', icon: Film },
  { id: 'Quiz', labelEn: 'Quiz', labelOr: 'କୁଇଜ୍', icon: ListChecks },
  { id: 'Flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
  { id: 'Audio', labelEn: 'Audio', labelOr: 'ଅଡିଓ', icon: Headphones },
  { id: 'Simulation', labelEn: 'Simulation', labelOr: 'ସିମୁଲେସନ୍', icon: FlaskConical },
  { id: 'Other', labelEn: 'Other', labelOr: 'ଅନ୍ୟାନ୍ୟ', icon: FileText },
] as const;

/**
 * Restructured Teacher workspace with two distinct sections:
 *  1) 'Digital Library' — full Google Sheet CMS + published TLMs
 *  2) 'TLM Preparation' — chapter-wise TLM generation studio
 *
 * All content in BOTH sections updates from ONE single primary Class → Subject → Chapter bar.
 */
export function DigitalLibraryTlmModule({
  lang,
  initialTab = 'library',
}: DigitalLibraryTlmModuleProps) {
  const isOr = lang === 'or';
  const [activeTab, setActiveTab] = useState<DigitalLibraryTlmTab>(initialTab);

  const [hierarchy, setHierarchy] = useState<UnifiedClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedChapter, setSelectedChapter] = useState('ALL');

  // Digital Library body-level format chip + search (no duplicate Class/Subject/Chapter dropdowns)
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sheetCount, setSheetCount] = useState(0);
  const [publishedCount, setPublishedCount] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadUnifiedHierarchy = useCallback(async () => {
    setLoading(true);
    try {
      const sheetRes = await fetchSheetCmsResources({ role: 'both' }).catch(() => null);
      const sheetClasses: SheetClassNode[] = sheetRes?.classes ?? [];

      const classMap = new Map<string, UnifiedClass>();
      const ensureClass = (rawLabel: string, levelHint?: number): UnifiedClass => {
        const label = normalizeClientClassName(rawLabel) || rawLabel.trim();
        const key = label.toLowerCase();
        const existing = classMap.get(key);
        if (existing) return existing;
        const m = label.match(/\d+/);
        const created: UnifiedClass = {
          id: label,
          level: levelHint ?? (m ? Number(m[0]) : 99),
          label,
          subjects: [],
        };
        classMap.set(key, created);
        return created;
      };

      const ensureSubject = (cls: UnifiedClass, rawName: string): UnifiedSubject => {
        const name = normalizeClientSubjectName(rawName) || rawName.trim();
        let subj = cls.subjects.find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (!subj) {
          subj = { id: name, name, chapters: [] };
          cls.subjects.push(subj);
        }
        return subj;
      };

      const pushChapter = (subj: UnifiedSubject, id: string, title: string, chapterNumber: number) => {
        const cleanTitle = title.trim();
        if (!cleanTitle) return;
        const exists = subj.chapters.some((ch) => ch.title.toLowerCase() === cleanTitle.toLowerCase());
        if (!exists) {
          subj.chapters.push({ id, chapterNumber, title: cleanTitle });
        }
      };

      // Prioritize Google Sheet CMS hierarchy so every real synced class/subject/chapter appears first
      for (const cls of sheetClasses) {
        const targetCls = ensureClass(cls.label, cls.level);
        for (const subj of cls.subjects) {
          const targetSubj = ensureSubject(targetCls, subj.name);
          subj.chapters.forEach((ch, idx) => {
            pushChapter(targetSubj, ch.id, ch.title, ch.chapterNumber || idx + 1);
          });
        }
      }

      // If no Google Sheet data yet, fall back to K-10 taxonomy so selectors stay usable
      if (classMap.size === 0) {
        const taxResp = await fetch('/api/k10/taxonomy').catch(() => null);
        if (taxResp?.ok) {
          const taxData = (await taxResp.json()) as {
            classes?: Array<{
              id: string;
              labelEn: string;
              subjects: Array<{
                id: string;
                nameEn: string;
                chapters: Array<{ id: string; chapterNumber: number; titleEn: string }>;
              }>;
            }>;
          };
          for (const cls of taxData.classes ?? []) {
            const targetCls = ensureClass(cls.id || cls.labelEn);
            for (const subj of cls.subjects ?? []) {
              const targetSubj = ensureSubject(targetCls, subj.nameEn || subj.id);
              for (const ch of subj.chapters ?? []) {
                pushChapter(targetSubj, ch.id, ch.titleEn, ch.chapterNumber);
              }
            }
          }
        }
      }

      const sorted = Array.from(classMap.values()).sort(
        (a, b) => a.level - b.level || a.label.localeCompare(b.label)
      );
      for (const cls of sorted) {
        cls.subjects.sort((a, b) => a.name.localeCompare(b.name));
        for (const subj of cls.subjects) {
          subj.chapters.forEach((ch, idx) => {
            ch.chapterNumber = idx + 1;
          });
        }
      }

      setHierarchy(sorted);

      if (sorted.length > 0) {
        setSelectedClass((prevClass) => {
          const matchedCls =
            sorted.find((c) => c.label.toLowerCase() === prevClass.toLowerCase()) ??
            sorted.find((c) => c.level === 10) ??
            sorted[0];
          setSelectedSubject((prevSubj) => {
            const matchedSubj =
              matchedCls.subjects.find((s) => s.name.toLowerCase() === prevSubj.toLowerCase()) ??
              matchedCls.subjects[0];
            setSelectedChapter((prevCh) => {
              if (!matchedSubj) return 'ALL';
              if (prevCh === 'ALL') return 'ALL';
              const exists = matchedSubj.chapters.some(
                (ch) => ch.title.toLowerCase() === prevCh.toLowerCase()
              );
              return exists ? prevCh : 'ALL';
            });
            return matchedSubj?.name ?? '';
          });
          return matchedCls.label;
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnifiedHierarchy();
    const unsubSheet = subscribeSheetCmsUpdates(() => void loadUnifiedHierarchy());
    const unsubVault = subscribeVaultIndexUpdates(() => void loadUnifiedHierarchy());
    const onLibUpdate = () => void loadUnifiedHierarchy();
    window.addEventListener('sahayata-library-updated', onLibUpdate);
    return () => {
      unsubSheet();
      unsubVault();
      window.removeEventListener('sahayata-library-updated', onLibUpdate);
    };
  }, [loadUnifiedHierarchy]);

  const activeClassNode = useMemo(
    () => hierarchy.find((c) => c.label === selectedClass) ?? hierarchy[0] ?? null,
    [hierarchy, selectedClass]
  );

  const activeSubjectNode = useMemo(
    () =>
      activeClassNode?.subjects.find((s) => s.name === selectedSubject) ??
      activeClassNode?.subjects[0] ??
      null,
    [activeClassNode, selectedSubject]
  );

  const chapterOptions = useMemo(
    () => activeSubjectNode?.chapters ?? [],
    [activeSubjectNode]
  );

  const handleClassChange = (nextClass: string) => {
    setSelectedClass(nextClass);
    const cls = hierarchy.find((c) => c.label === nextClass);
    const firstSubj = cls?.subjects[0];
    setSelectedSubject(firstSubj?.name ?? '');
    setSelectedChapter('ALL');
  };

  const handleSubjectChange = (nextSubj: string) => {
    setSelectedSubject(nextSubj);
    setSelectedChapter('ALL');
  };

  const effectiveTlmChapterTitle =
    selectedChapter === 'ALL' ? chapterOptions[0]?.title || '' : selectedChapter;

  const effectiveChapterId = useMemo(() => {
    if (selectedChapter === 'ALL') return '';
    return chapterOptions.find((ch) => ch.title === selectedChapter)?.id ?? '';
  }, [chapterOptions, selectedChapter]);

  const totalLibraryItems = sheetCount + publishedCount;

  return (
    <div className="space-y-4">
      {/* Header with two distinct sections: 'Digital Library' and 'TLM Preparation' */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl text-white inline-flex items-center justify-center shrink-0 ${
                activeTab === 'library' ? 'bg-emerald-800' : 'bg-teal-700'
              }`}
            >
              {activeTab === 'library' ? (
                <Library className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-tight">
                {activeTab === 'library'
                  ? isOr
                    ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ'
                    : 'Digital Library'
                  : isOr
                    ? 'TLM ପ୍ରସ୍ତୁତି'
                    : 'TLM Preparation'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {activeTab === 'library'
                  ? isOr
                    ? 'ଗୁଗଲ୍ ସିଟ୍ CMS ର PDF, PPT, ନୋଟ୍ସ, ଭିଡିଓ, କୁଇଜ୍, ଫ୍ଲାସ୍‌କାର୍ଡ, ଅଡିଓ ଓ ସିମୁଲେସନ୍ ଗୋଟିଏ ସ୍ଥାନରେ।'
                    : 'Browse all Google Sheet CMS resources (PDF, PPT, Notes, Video, Quiz, Flashcards, Audio, Simulation) from a single filter bar.'
                  : isOr
                    ? 'ଉପର ଚୟନ ବାର୍‌ରୁ ବାଛିଥିବା ଶ୍ରେଣୀ, ବିଷୟ ଓ ଅଧ୍ୟାୟ ପାଇଁ TLM ପ୍ରସ୍ତୁତ କରନ୍ତୁ।'
                    : 'Generate chapter-wise TLMs synced directly with the selected Class, Subject, and Chapter above.'}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label={isOr ? 'ବିଭାଗ ବାଛନ୍ତୁ' : 'Library and TLM sections'}
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'library'}
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors min-h-[38px] whitespace-nowrap ${
                activeTab === 'library'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Library className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ' : 'Digital Library'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tlm'}
              onClick={() => setActiveTab('tlm')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors min-h-[38px] whitespace-nowrap ${
                activeTab === 'tlm'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isOr ? 'TLM ପ୍ରସ୍ତୁତି' : 'TLM Preparation'}</span>
            </button>
          </div>
        </div>

        {/* SINGLE PRIMARY SELECTOR BAR (Class → Subject → Chapter) shared by both sections */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.4fr_auto] gap-2.5 pt-3 border-t border-slate-100 items-end">
          <div className="space-y-1">
            <label
              htmlFor="primary-lib-class"
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
            >
              {isOr ? 'ଶ୍ରେଣୀ' : 'Class'}
            </label>
            <select
              id="primary-lib-class"
              value={selectedClass}
              onChange={(e) => handleClassChange(e.target.value)}
              disabled={loading || hierarchy.length === 0}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              {hierarchy.length === 0 ? (
                <option value="">{isOr ? 'ଶ୍ରେଣୀ ନାହିଁ' : 'No classes synced'}</option>
              ) : (
                hierarchy.map((cls) => (
                  <option key={cls.id} value={cls.label}>
                    {cls.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="primary-lib-subject"
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
            >
              {isOr ? 'ବିଷୟ' : 'Subject'}
            </label>
            <select
              id="primary-lib-subject"
              value={selectedSubject}
              onChange={(e) => handleSubjectChange(e.target.value)}
              disabled={loading || !activeClassNode?.subjects.length}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              {!activeClassNode?.subjects.length ? (
                <option value="">{isOr ? 'ବିଷୟ ନାହିଁ' : 'No subjects'}</option>
              ) : (
                activeClassNode.subjects.map((subj) => (
                  <option key={subj.id} value={subj.name}>
                    {subj.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="primary-lib-chapter"
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
            >
              {isOr ? 'ଅଧ୍ୟାୟ' : 'Chapter'}
            </label>
            <select
              id="primary-lib-chapter"
              value={selectedChapter}
              onChange={(e) => setSelectedChapter(e.target.value)}
              disabled={loading || chapterOptions.length === 0}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
            >
              <option value="ALL">
                {isOr
                  ? `ସମସ୍ତ ଅଧ୍ୟାୟ (${chapterOptions.length})`
                  : `All Chapters (${chapterOptions.length})`}
              </option>
              {chapterOptions.map((ch) => (
                <option key={ch.id} value={ch.title}>
                  {ch.chapterNumber}. {ch.title}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadUnifiedHierarchy();
              window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 cursor-pointer min-h-[42px] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isOr ? 'ରିଫ୍ରେଶ୍' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {activeTab === 'library' ? (
        <div className="space-y-4">
          {/* Format Filter Chips + Search (zero redundant Class/Subject/Chapter dropdowns) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {FORMAT_FILTERS.map((item) => {
                  const Icon = item.icon;
                  const active = typeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTypeFilter(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors min-h-[34px] ${
                        active
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{isOr ? item.labelOr : item.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isOr ? 'ସାମଗ୍ରୀ ଖୋଜନ୍ତୁ...' : 'Search resources...'}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs font-medium text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            </div>
          </section>

          {/* Single Unified Google Sheet CMS Resource Display */}
          <SheetResourceBrowser
            lang={lang}
            role="teacher"
            hideFilterBar
            externalClass={selectedClass || 'all'}
            externalSubject={selectedSubject || 'all'}
            externalChapter={selectedChapter}
            externalType={typeFilter}
            externalSearch={searchQuery}
            onCountChange={setSheetCount}
          />

          {/* Published AI-Generated Chapter TLMs synced to the exact same selector */}
          <StudentPublishedLibrary
            lang={lang}
            grade={selectedClass || 'Class 10'}
            subject={selectedSubject || 'Physical Science'}
            onGradeChange={handleClassChange}
            onSubjectChange={handleSubjectChange}
            hideFilters
            externalChapterId={effectiveChapterId}
            externalChapterTitle={selectedChapter}
            externalAssetType={typeFilter === 'all' ? 'all' : typeFilter.toLowerCase()}
            externalSearchQuery={searchQuery}
            onCountChange={setPublishedCount}
          />

          {!loading && totalLibraryItems === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
              <Library className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-900">
                {isOr
                  ? 'ଏହି ଶ୍ରେଣୀ, ବିଷୟ ବା ଅଧ୍ୟାୟ ପାଇଁ କୌଣସି ସାମଗ୍ରୀ ମିଳିଲା ନାହିଁ'
                  : 'No resources match the selected chapter and filters'}
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {isOr
                  ? 'ଫର୍ମାଟ୍ ଫିଲ୍ଟର୍ "ସମସ୍ତ" କରନ୍ତୁ କିମ୍ବା "TLM ପ୍ରସ୍ତୁତି" ବିଭାଗରୁ ନୂଆ ସାମଗ୍ରୀ ତିଆରି କରନ୍ତୁ।'
                  : 'Switch the format filter back to "All", pick another chapter above, or generate new resources in TLM Preparation.'}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* TLM Preparation studio driven directly by the single primary selector bar above */}
          <TeachingTlmTab
            lang={lang}
            hideSelectors
            externalClass={selectedClass}
            externalSubject={selectedSubject}
            externalChapter={effectiveTlmChapterTitle}
            externalChapterId={effectiveChapterId}
          />
        </div>
      )}
    </div>
  );
}
