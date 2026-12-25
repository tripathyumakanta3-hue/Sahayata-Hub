import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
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
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { TLM_LANGUAGES, type TlmLanguage } from '../../types/tlm';
import { StudentPublishedLibrary } from '../tlm/StudentPublishedLibrary';
import { DigitalLibraryHub } from './DigitalLibraryHub';
import { SheetResourceBrowser } from '../cms/SheetResourceBrowser';
import {
  fetchSheetCmsResources,
  normalizeClientClassName,
  normalizeClientSubjectName,
  subscribeSheetCmsUpdates,
} from '../../utils/googleSheetCmsClient';
import { subscribeVaultIndexUpdates } from '../../utils/vaultIndexSync';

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

interface ResourceLibraryHubProps {
  lang: Language;
  grade: string;
  subject: string;
  onGradeChange: (next: string) => void;
  onSubjectChange: (next: string) => void;
}

const CLASS_OPTIONS = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
] as const;

const SUBJECT_OPTIONS = [
  'Science',
  'Mathematics',
  'Social Studies',
  'English',
  'Odia Literature',
  'General Knowledge',
] as const;

const UNIFIED_FORMAT_FILTERS = [
  { id: 'all', labelEn: 'All', labelOr: 'ସମସ୍ତ', icon: Library },
  { id: 'chapter_pdf', labelEn: 'PDF', labelOr: 'PDF', icon: FileText },
  { id: 'notes', labelEn: 'Notes', labelOr: 'ନୋଟ୍ସ', icon: BookOpen },
  { id: 'slides', labelEn: 'PPT', labelOr: 'PPT', icon: Presentation },
  { id: 'video_overview', labelEn: 'Video', labelOr: 'ଭିଡିଓ', icon: Film },
  { id: 'quiz', labelEn: 'Quiz', labelOr: 'କୁଇଜ୍', icon: ListChecks },
  { id: 'flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
  { id: 'audio_overview', labelEn: 'Audio', labelOr: 'ଅଡିଓ', icon: Headphones },
  { id: 'simulation', labelEn: 'Simulation', labelOr: 'ସିମୁଲେସନ୍', icon: FlaskConical },
  { id: 'other', labelEn: 'Other', labelOr: 'ଅନ୍ୟାନ୍ୟ', icon: FileText },
] as const;

/**
 * Single Unified Digital Library consolidating all teacher-published/auto-synced
 * chapter TLMs and digital/offline study packs under ONE filterable view.
 * No redundant source tabs or duplicate filter bars.
 */
export function ResourceLibraryHub({
  lang,
  grade,
  subject,
  onGradeChange,
  onSubjectChange,
}: ResourceLibraryHubProps) {
  const isOr = lang === 'or';
  const { activeStudent, apiFetch } = useAuthRbac();

  const [classes, setClasses] = useState<TaxClass[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | TlmLanguage>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [offlineOnly, setOfflineOnly] = useState(false);

  const [publishedCount, setPublishedCount] = useState(0);
  const [packCount, setPackCount] = useState(0);
  const [sheetCount, setSheetCount] = useState(0);
  const [offlineCount, setOfflineCount] = useState(0);

  const loadTaxonomy = useCallback(async () => {
    try {
      const [sheetRes, taxResp] = await Promise.all([
        fetchSheetCmsResources({ role: 'student' }).catch(() => null),
        apiFetch('/api/k10/taxonomy').catch(() => null),
      ]);

      const classMap = new Map<string, TaxClass>();
      const ensureClass = (rawId: string, labelOr?: string): TaxClass => {
        const clean = normalizeClientClassName(rawId) || rawId.trim();
        const key = clean.toLowerCase();
        const found = classMap.get(key);
        if (found) return found;
        const created: TaxClass = {
          id: clean,
          labelEn: clean,
          labelOr: labelOr || clean,
          subjects: [],
        };
        classMap.set(key, created);
        return created;
      };

      const ensureSubject = (cls: TaxClass, rawName: string, nameOr?: string): TaxSubject => {
        const clean = normalizeClientSubjectName(rawName) || rawName.trim();
        let subj = cls.subjects.find((s) => s.nameEn.toLowerCase() === clean.toLowerCase());
        if (!subj) {
          subj = { id: clean, nameEn: clean, nameOr: nameOr || clean, chapters: [] };
          cls.subjects.push(subj);
        }
        return subj;
      };

      for (const cls of sheetRes?.classes ?? []) {
        const targetCls = ensureClass(cls.label);
        for (const subj of cls.subjects) {
          const targetSubj = ensureSubject(targetCls, subj.name);
          subj.chapters.forEach((ch, idx) => {
            if (!targetSubj.chapters.some((x) => x.titleEn.toLowerCase() === ch.title.toLowerCase())) {
              targetSubj.chapters.push({
                id: ch.id,
                chapterNumber: ch.chapterNumber || idx + 1,
                titleEn: ch.title,
                titleOr: ch.title,
              });
            }
          });
        }
      }

      if (taxResp?.ok) {
        const data = (await taxResp.json()) as { classes?: TaxClass[] };
        for (const cls of data.classes ?? []) {
          const targetCls = ensureClass(cls.id || cls.labelEn, cls.labelOr);
          for (const subj of cls.subjects ?? []) {
            const targetSubj = ensureSubject(targetCls, subj.nameEn || subj.id, subj.nameOr);
            for (const ch of subj.chapters ?? []) {
              if (!targetSubj.chapters.some((x) => x.titleEn.toLowerCase() === ch.titleEn.toLowerCase())) {
                targetSubj.chapters.push(ch);
              }
            }
          }
        }
      }

      const merged = Array.from(classMap.values()).sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true })
      );
      if (merged.length > 0) {
        setClasses(merged);
      }
    } catch {
      // Taxonomy optional when offline
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadTaxonomy();
    const onRefresh = () => void loadTaxonomy();
    window.addEventListener('sahayata-library-updated', onRefresh);
    const unsubSheet = subscribeSheetCmsUpdates(onRefresh);
    const unsubVault = subscribeVaultIndexUpdates(onRefresh);
    return () => {
      window.removeEventListener('sahayata-library-updated', onRefresh);
      unsubSheet();
      unsubVault();
    };
  }, [loadTaxonomy]);

  const classDropdownOptions = useMemo(() => {
    if (classes.length > 0) return classes.map((c) => c.id);
    return [...CLASS_OPTIONS];
  }, [classes]);

  const currentClass = useMemo(() => {
    const norm = normalizeClientClassName(grade).toLowerCase();
    return (
      classes.find((c) => c.id.toLowerCase() === norm || c.labelEn.toLowerCase() === norm) ?? null
    );
  }, [classes, grade]);

  const subjectDropdownOptions = useMemo(() => {
    if (currentClass && currentClass.subjects.length > 0) {
      return currentClass.subjects.map((s) => s.nameEn);
    }
    return [...SUBJECT_OPTIONS];
  }, [currentClass]);

  const currentSubject = useMemo(() => {
    const subs = currentClass?.subjects ?? [];
    const norm = normalizeClientSubjectName(subject).toLowerCase();
    return (
      subs.find(
        (s) =>
          s.id.toLowerCase() === norm ||
          s.nameEn.toLowerCase() === norm ||
          (subject === 'Odia Literature' && s.nameEn.toLowerCase().includes('odia'))
      ) ?? null
    );
  }, [currentClass, subject]);

  useEffect(() => {
    if (classes.length === 0) return;
    if (!currentClass && classDropdownOptions.length > 0) {
      onGradeChange(classDropdownOptions.includes('Class 10') ? 'Class 10' : classDropdownOptions[0]);
      return;
    }
    if (currentClass && currentClass.subjects.length > 0 && !currentSubject) {
      onSubjectChange(currentClass.subjects[0].nameEn);
    }
  }, [classes, currentClass, currentSubject, classDropdownOptions, onGradeChange, onSubjectChange]);

  const chapterOptions = useMemo(() => currentSubject?.chapters ?? [], [currentSubject]);

  useEffect(() => {
    if (selectedChapterId && !chapterOptions.some((c) => c.id === selectedChapterId)) {
      setSelectedChapterId('');
    }
  }, [chapterOptions, selectedChapterId]);

  const selectedChapterObj = useMemo(
    () => chapterOptions.find((c) => c.id === selectedChapterId) ?? null,
    [chapterOptions, selectedChapterId]
  );

  const selectedChapterTitle = selectedChapterObj
    ? selectedChapterObj.titleEn
    : 'ALL';

  // Map Odia Literature to Odia for DigitalLibraryHub compatibility
  const digitalSubject = subject === 'Odia Literature' ? 'Odia' : subject;

  const totalVisible = offlineOnly ? packCount : publishedCount + packCount + sheetCount;

  const handleRefreshAll = () => {
    void loadTaxonomy();
    window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
  };

  return (
    <div className="space-y-4">
      {/* Unified Digital Library Header & Single Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-800 text-white inline-flex items-center justify-center shrink-0">
              <Library className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
                {isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ' : 'Digital Library'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOr
                  ? 'ଶ୍ରେଣୀ, ବିଷୟ ଓ ଅଧ୍ୟାୟ ଅନୁସାରେ ସମସ୍ତ ଶିକ୍ଷକ TLM ଓ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ ଗୋଟିଏ ସ୍ଥାନରେ।'
                  : 'One unified, filterable library for all chapter-synced TLMs and offline study packs.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer min-h-[36px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isOr ? 'ରିଫ୍ରେଶ୍' : 'Refresh'}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-mono font-bold text-emerald-900">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{activeStudent.studentId}</span>
            </span>
          </div>
        </div>

        {/* Single Unified Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100">
          <select
            aria-label={isOr ? 'ଶ୍ରେଣୀ ବାଛନ୍ତୁ' : 'Filter by Class'}
            value={grade}
            onChange={(e) => {
              onGradeChange(e.target.value);
              setSelectedChapterId('');
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[40px]"
          >
            {classDropdownOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            aria-label={isOr ? 'ବିଷୟ ବାଛନ୍ତୁ' : 'Filter by Subject'}
            value={subject}
            onChange={(e) => {
              onSubjectChange(e.target.value);
              setSelectedChapterId('');
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[40px]"
          >
            {subjectDropdownOptions.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>

          <select
            aria-label={isOr ? 'ଅଧ୍ୟାୟ ବାଛନ୍ତୁ' : 'Filter by Chapter'}
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[40px]"
          >
            <option value="">{isOr ? 'ସମସ୍ତ ଅଧ୍ୟାୟ' : 'All Chapters'}</option>
            {chapterOptions.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.chapterNumber}. {isOr ? ch.titleOr || ch.titleEn : ch.titleEn}
              </option>
            ))}
          </select>

          <select
            aria-label={isOr ? 'ଭାଷା ବାଛନ୍ତୁ' : 'Filter by Language'}
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value as 'all' | TlmLanguage)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-h-[40px]"
          >
            <option value="all">{isOr ? 'ସମସ୍ତ ଭାଷା' : 'All Languages'}</option>
            {TLM_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nativeLabel} ({l.englishLabel})
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isOr ? 'ଖୋଜନ୍ତୁ...' : 'Search materials...'}
              className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs font-medium text-slate-900 min-h-[40px] focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>
        </div>

        {/* Format Chips + Offline Saved Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {UNIFIED_FORMAT_FILTERS.map((item) => {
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

          <button
            type="button"
            onClick={() => setOfflineOnly((v) => !v)}
            aria-pressed={offlineOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors min-h-[34px] shrink-0 ${
              offlineOnly
                ? 'border-emerald-800 bg-emerald-800 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isOr ? 'ଅଫଲାଇନ୍ ସଞ୍ଚିତ' : 'Offline Saved'} ({offlineCount})
            </span>
          </button>
        </div>
      </section>

      {/* Google Sheet CMS Resources (filtered for Student / Both) */}
      {!offlineOnly && (
        <SheetResourceBrowser
          lang={lang}
          role="student"
          hideFilterBar
          externalClass={grade}
          externalSubject={subject}
          externalChapter={selectedChapterTitle}
          externalType={typeFilter}
          externalSearch={searchQuery}
          onCountChange={setSheetCount}
        />
      )}

      {/* Auto-Synced Chapter TLMs (hidden when offline-only toggle is active) */}
      {!offlineOnly && (
        <StudentPublishedLibrary
          lang={lang}
          grade={grade}
          subject={subject}
          onGradeChange={onGradeChange}
          onSubjectChange={onSubjectChange}
          hideFilters
          externalChapterId={selectedChapterId}
          externalChapterTitle={selectedChapterTitle}
          externalAssetType={typeFilter}
          externalLanguage={languageFilter}
          externalSearchQuery={searchQuery}
          onCountChange={setPublishedCount}
        />
      )}

      {/* Digital & Offline Study Packs */}
      <DigitalLibraryHub
        lang={lang}
        selectedClass={grade}
        selectedSubject={digitalSubject}
        hideFilters
        externalChapterFilter={selectedChapterTitle}
        externalTypeFilter={typeFilter}
        externalSearchQuery={searchQuery}
        externalOfflineOnly={offlineOnly}
        onOfflineCountChange={setOfflineCount}
        onResourceCountChange={setPackCount}
      />

      {/* Unified Empty State when neither source has matching materials */}
      {totalVisible === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-10 text-center space-y-2">
          <Library className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-bold text-slate-900">
            {offlineOnly
              ? isOr
                ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଫଲାଇନ୍ ସାମଗ୍ରୀ ସଞ୍ଚିତ ହୋଇନାହିଁ'
                : 'No offline materials saved yet'
              : isOr
                ? 'ଏହି ଶ୍ରେଣୀ, ବିଷୟ ବା ଅଧ୍ୟାୟ ପାଇଁ କୌଣସି ସାମଗ୍ରୀ ମିଳିଲା ନାହିଁ'
                : 'No study materials match these filters yet'}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            {isOr
              ? 'ଶିକ୍ଷକ କେନ୍ଦ୍ରର TLM ଇଞ୍ଜିନ୍‌ରୁ ତିଆରି ହୋଇଥିବା ନୋଟ୍ସ, ସ୍ଲାଇଡ୍ ଓ କୁଇଜ୍ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଏହି ଅଧ୍ୟାୟ ତଳେ ଦେଖାଯିବ।'
              : 'Notes, slides, flashcards, quizzes, and media generated from the Teaching TLM engine automatically sync under this class and chapter.'}
          </p>
        </div>
      )}
    </div>
  );
}
