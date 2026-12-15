import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  RefreshCw,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ALL_DAYS,
  formatTime12h,
  loadSavedTimetableConfig,
  type GeneratedTimetable,
  type TimetableConfig,
} from '../../utils/timetableEngine';
import {
  buildSyncedTimetableFromDraft,
  commitImportedTimetable,
  downloadTimetableTemplateCsv,
  downloadTimetableTemplateExcel,
  isSafeDisplayUrl,
  loadTimetableSource,
  parseUploadedTimetableFile,
  type ImportedTimetableDraft,
  type TimetableSourceInfo,
} from '../../utils/timetableImport';

interface TimetableImportPanelProps {
  lang: Language;
  currentConfig?: TimetableConfig;
  onSynced?: (payload: {
    config: TimetableConfig;
    timetable: GeneratedTimetable;
    source: TimetableSourceInfo;
    hasGridEntries: boolean;
  }) => void;
  onOpenAdjustment?: () => void;
  onOpenSmartBell?: () => void;
  onOpenTimetable?: () => void;
  compact?: boolean;
}

export function TimetableImportPanel({
  lang,
  currentConfig,
  onSynced,
  onOpenAdjustment,
  onOpenSmartBell,
  onOpenTimetable,
  compact = false,
}: TimetableImportPanelProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeMode, setActiveMode] = useState<'upload' | 'link'>('upload');
  const [sourceInfo, setSourceInfo] = useState<TimetableSourceInfo | null>(() =>
    loadTimetableSource()
  );

  // Link input state
  const [linkUrl, setLinkUrl] = useState<string>(() =>
    sourceInfo?.kind === 'linked_url' && sourceInfo.url ? sourceInfo.url : ''
  );
  const [linkLabel, setLinkLabel] = useState<string>('');

  // Processing & preview draft state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingHint, setProcessingHint] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  const [pendingDraft, setPendingDraft] = useState<{
    draft: ImportedTimetableDraft;
    kind: 'uploaded_file' | 'linked_url';
    label: string;
    url?: string;
  } | null>(null);
  const [schoolNameDraft, setSchoolNameDraft] = useState('');
  const [syncBellTimings, setSyncBellTimings] = useState(true);
  const [syncSuccess, setSyncSuccess] = useState<TimetableSourceInfo | null>(null);

  const activeConfig = currentConfig ?? loadSavedTimetableConfig();

  const openDraftPreview = (
    draft: ImportedTimetableDraft,
    kind: 'uploaded_file' | 'linked_url',
    label: string,
    url?: string
  ) => {
    if (draft.entries.length === 0 && draft.weekdayEvents.length === 0) {
      setErrorMsg(
        isOr
          ? 'ଏହି ଫାଇଲ୍ କିମ୍ବା ଲିଙ୍କରୁ କୌଣସି ସମୟସାରଣୀ କିମ୍ବା ବେଲ୍ ସମୟ ଚିହ୍ନଟ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ସ୍ପଷ୍ଟ ଫଟୋ, PDF, Excel କିମ୍ବା ଆମ ଟେମ୍ପଲେଟ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'No classes, teachers, or bell timings could be detected from this file or link. Please try a clearer image/PDF or use our Excel/CSV template.'
      );
      return;
    }
    setPendingDraft({ draft, kind, label, url });
    setSchoolNameDraft(draft.schoolName || activeConfig.schoolName);
    setSyncBellTimings(draft.weekdayEvents.length > 0);
    setSyncSuccess(null);
    setErrorMsg(null);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSyncSuccess(null);
    setPendingDraft(null);
    setIsProcessing(true);
    setProcessingHint(
      isOr ? `"${file.name}" ପଢ଼ାଯାଉଛି...` : `Reading "${file.name}"...`
    );

    try {
      const parsed = await parseUploadedTimetableFile(file, activeConfig.schoolName);

      if (parsed.draft) {
        openDraftPreview(parsed.draft, 'uploaded_file', file.name);
        return;
      }

      if (parsed.detectedFormat === 'spreadsheet_ai_needed' && parsed.fallbackText) {
        setProcessingHint(
          isOr
            ? 'ସ୍ପ୍ରେଡସିଟ୍ ସାରଣୀ ଓ ବେଲ୍ ସମୟ ବିଶ୍ଳେଷଣ ହେଉଛି...'
            : 'Extracting school bell timings & class-teacher grid from spreadsheet...'
        );
        const resp = await fetch('/api/teacher/timetable/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'text',
            fileName: file.name,
            textContent: parsed.fallbackText,
          }),
        });
        const data = (await resp.json()) as { draft?: ImportedTimetableDraft; error?: string };
        if (!resp.ok || !data.draft) {
          throw new Error(data.error || 'Could not parse timetable spreadsheet.');
        }
        openDraftPreview(data.draft, 'uploaded_file', file.name);
        return;
      }

      if (parsed.detectedFormat === 'document_ai_needed' && parsed.binaryDataUrl) {
        setProcessingHint(
          isOr
            ? 'ଫଟୋ / PDF ରୁ ସମୟସାରଣୀ, ଶିକ୍ଷକ ଓ ବେଲ୍ ସମୟ ସ୍କାନ୍ ହେଉଛି...'
            : 'Scanning timetable image/PDF for periods, teachers, and bell timings...'
        );
        const resp = await fetch('/api/teacher/timetable/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'file',
            fileName: file.name,
            dataUrl: parsed.binaryDataUrl,
          }),
        });
        const data = (await resp.json()) as { draft?: ImportedTimetableDraft; error?: string };
        if (!resp.ok || !data.draft) {
          throw new Error(data.error || 'Could not extract timetable from this file.');
        }
        openDraftPreview(data.draft, 'uploaded_file', file.name);
        return;
      }

      throw new Error(
        isOr
          ? 'ଏହି ଫାଇଲ୍ ଫର୍ମାଟ୍ ସମର୍ଥିତ ନୁହେଁ। Excel (.xlsx), CSV, JSON, PDF କିମ୍ବା ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Unsupported file format. Please upload an Excel (.xlsx), CSV, JSON, PDF, or photo.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ସମୟସାରଣୀ ଫାଇଲ୍ ପଢ଼ିବାରେ ତ୍ରୁଟି ହେଲା।'
          : 'Failed to read timetable file.'
      );
    } finally {
      setIsProcessing(false);
      setProcessingHint(null);
    }
  };

  const handleFetchLinkedUrl = async (targetUrl?: string, customLabel?: string) => {
    const cleanUrl = (targetUrl ?? linkUrl).trim();
    if (!cleanUrl) {
      setErrorMsg(
        isOr
          ? 'ଦୟାକରି ଆପଣଙ୍କ ସ୍କୁଲ୍ Google Sheet କିମ୍ବା ସମୟସାରଣୀ ଲିଙ୍କ୍ ଦିଅନ୍ତୁ।'
          : 'Please paste your school Google Sheet or public timetable URL.'
      );
      return;
    }

    setErrorMsg(null);
    setSyncSuccess(null);
    setPendingDraft(null);
    setIsProcessing(true);
    setProcessingHint(
      isOr
        ? 'ଲିଙ୍କ୍ ହୋଇଥିବା ସମୟସାରଣୀ ଡାଉନଲୋଡ୍ ଓ ବିଶ୍ଳେଷଣ ହେଉଛି...'
        : 'Fetching and reading linked school timetable...'
    );

    try {
      const resp = await fetch('/api/teacher/timetable/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'url',
          url: cleanUrl,
        }),
      });
      const data = (await resp.json()) as {
        draft?: ImportedTimetableDraft;
        resolvedUrl?: string;
        error?: string;
      };
      if (!resp.ok || !data.draft) {
        throw new Error(data.error || 'Could not fetch timetable from that link.');
      }

      let fallbackLabel = customLabel?.trim() || linkLabel.trim();
      if (!fallbackLabel) {
        try {
          const parsedUrl = new URL(cleanUrl);
          fallbackLabel =
            parsedUrl.hostname === 'docs.google.com'
              ? 'Google Sheet Timetable'
              : parsedUrl.hostname;
        } catch {
          fallbackLabel = 'Linked School Timetable';
        }
      }

      openDraftPreview(data.draft, 'linked_url', fallbackLabel, cleanUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ଲିଙ୍କ୍ ରୁ ସମୟସାରଣୀ ଆଣିବାରେ ଅସୁବିଧା ହେଲା।'
          : 'Could not import timetable from the provided link.'
      );
    } finally {
      setIsProcessing(false);
      setProcessingHint(null);
    }
  };

  const handleApplySyncedTimetable = () => {
    if (!pendingDraft) return;
    const { draft, kind, label, url } = pendingDraft;
    const hasGridEntries = draft.entries.length > 0;

    const { config, timetable, bellEventsCount } = buildSyncedTimetableFromDraft(
      draft,
      activeConfig,
      {
        schoolNameOverride: schoolNameDraft.trim() || draft.schoolName,
        syncBellTimings,
      }
    );

    const nextSource: TimetableSourceInfo = {
      kind,
      label,
      url,
      importedAt: new Date().toISOString(),
      syncedBellTimings: syncBellTimings && draft.weekdayEvents.length > 0,
      summary: {
        classesCount: config.classes.length,
        teachersCount: config.teachers.length,
        periodsPerDay: config.periodsPerDay,
        filledSlots: hasGridEntries ? timetable.totalFilledSlots : 0,
        bellEventsCount,
      },
    };

    commitImportedTimetable({
      config,
      timetable,
      source: nextSource,
      hasGridEntries,
    });

    setSourceInfo(nextSource);
    setSyncSuccess(nextSource);
    setPendingDraft(null);
    onSynced?.({ config, timetable, source: nextSource, hasGridEntries });
  };

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    try {
      const filename =
        format === 'xlsx'
          ? downloadTimetableTemplateExcel(activeConfig.schoolName)
          : downloadTimetableTemplateCsv(activeConfig.schoolName);
      setTemplateNotice(
        isOr
          ? `ଟେମ୍ପଲେଟ୍ ଡାଉନଲୋଡ୍ ହେଲା: ${filename} — ଆପଣଙ୍କ ସ୍କୁଲ୍ ତଥ୍ୟ ପୂରଣ କରି ଏଠାରେ ଅପଲୋଡ୍ କରନ୍ତୁ।`
          : `Downloaded ${filename} — fill in your school timings & schedule and upload it here.`
      );
    } catch {
      setErrorMsg(
        isOr ? 'ଟେମ୍ପଲେଟ୍ ଡାଉନଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।' : 'Could not download template file.'
      );
    }
  };

  const dayShortLabel = (day: string) => {
    const m = ALL_DAYS.find((d) => d.id === day);
    if (!m) return day.toUpperCase();
    return isOr ? m.shortOr : m.shortEn;
  };

  return (
    <div className="space-y-5">
      {/* Active Uploaded / Linked Timetable Status Banner */}
      {sourceInfo && sourceInfo.kind !== 'generated' && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {sourceInfo.kind === 'linked_url'
                  ? isOr
                    ? 'ଲିଙ୍କ୍ ହୋଇଥିବା ସ୍କୁଲ୍ ସମୟସାରଣୀ ସକ୍ରିୟ'
                    : 'Linked School Timetable Active'
                  : isOr
                  ? 'ଅପଲୋଡ୍ ହୋଇଥିବା ସ୍କୁଲ୍ ସମୟସାରଣୀ ସକ୍ରିୟ'
                  : 'Uploaded School Timetable Active'}
              </span>
              <span className="text-emerald-400" aria-hidden="true">
                ·
              </span>
              <span className="truncate font-semibold text-emerald-800">{sourceInfo.label}</span>
            </div>
            <p className="text-xs text-emerald-900/90">
              {isOr
                ? `${sourceInfo.summary.classesCount} ଶ୍ରେଣୀ · ${sourceInfo.summary.teachersCount} ଶିକ୍ଷକ · ${sourceInfo.summary.periodsPerDay} ପିରିୟଡ୍/ଦିନ · ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଦୈନିକ ବ୍ୟବସ୍ଥା ସିଙ୍କ୍ ହୋଇଛି`
                : `${sourceInfo.summary.classesCount} classes · ${sourceInfo.summary.teachersCount} teachers · ${sourceInfo.summary.periodsPerDay} periods/day · Synced with Adjustment Class & Smart Bell`}
            </p>
            {sourceInfo.kind === 'linked_url' && isSafeDisplayUrl(sourceInfo.url) && (
              <a
                href={sourceInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline break-all"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-md">{sourceInfo.url}</span>
              </a>
            )}
          </div>

          {sourceInfo.kind === 'linked_url' && sourceInfo.url && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => void handleFetchLinkedUrl(sourceInfo.url, sourceInfo.label)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isOr ? 'ପୁଣି ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sync Linked Timetable'}</span>
            </button>
          )}
        </div>
      )}

      {/* Main Upload / Link Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h3 className={`${compact ? 'text-lg' : 'text-xl'} font-bold text-slate-950`}>
              {isOr
                ? 'ଆପଣଙ୍କ ସ୍କୁଲର ବିଦ୍ୟମାନ ସମୟସାରଣୀ ଅପଲୋଡ୍ କିମ୍ବା ଲିଙ୍କ୍ କରନ୍ତୁ'
                : 'Upload or Link Your School’s Existing Timetable'}
            </h3>
            <p className="text-sm text-slate-600 max-w-2xl">
              {isOr
                ? 'ଆପଣଙ୍କ ପ୍ରକୃତ ସମୟସାରଣୀ (Excel, CSV, PDF, ଫଟୋ କିମ୍ବା Google Sheet ଲିଙ୍କ୍) ଯୋଡ଼ନ୍ତୁ — ଏହା ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦୈନିକ ବ୍ୟବସ୍ଥା (Adjustment) ଏବଂ ସ୍ମାର୍ଟ ବେଲ୍ ଟାଇମର୍ ସହିତ ସିଙ୍କ୍ ହୋଇଯିବ।'
                : 'Import your actual school schedule (Excel, CSV, PDF, timetable photo, or Google Sheet link) so Daily Adjustment substitutions and the Automatic Smart Bell timer run on your exact periods and timings.'}
            </p>
          </div>

          <div
            role="tablist"
            className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'upload'}
              onClick={() => {
                setActiveMode('upload');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[38px] ${
                activeMode === 'upload'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଫାଇଲ୍ ଅପଲୋଡ୍' : 'Upload File'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'link'}
              onClick={() => {
                setActiveMode('link');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[38px] ${
                activeMode === 'link'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଲିଙ୍କ୍ ଯୋଡ଼ନ୍ତୁ' : 'Link URL / Sheet'}</span>
            </button>
          </div>
        </div>

        {/* MODE 1: UPLOAD FILE */}
        {activeMode === 'upload' && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.json,.pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-lg mx-auto">
                <p className="text-base font-bold text-slate-900">
                  {isOr
                    ? 'ସ୍କୁଲ୍ ସମୟସାରଣୀ ଫାଇଲ୍ ବାଛନ୍ତୁ'
                    : 'Choose Your Existing School Timetable File'}
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  {isOr
                    ? 'Excel (.xlsx / .xls), CSV, JSON, PDF, କିମ୍ବା ପ୍ରିଣ୍ଟ୍ ହୋଇଥିବା ସମୟସାରଣୀର ସ୍ପଷ୍ଟ ଫଟୋ (JPG / PNG) ସମର୍ଥିତ।'
                    : 'Supports Excel (.xlsx / .xls), CSV, JSON, PDF, or a clear photo (JPG / PNG) of your printed school timetable chart.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-bold cursor-pointer min-h-[44px]"
                >
                  {isProcessing ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isProcessing
                      ? isOr
                        ? 'ପ୍ରକ୍ରିୟା ଚାଲିଛି...'
                        : 'Reading Timetable...'
                      : isOr
                      ? 'ଫାଇଲ୍ ବାଛନ୍ତୁ'
                      : 'Select Timetable File'}
                  </span>
                </button>
              </div>
            </div>

            {/* Download Ready Templates */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-slate-900">
                  {isOr
                    ? 'ଶୀଘ୍ର ଅଫଲାଇନ୍ ଅପଲୋଡ୍ ପାଇଁ ପ୍ରସ୍ତୁତ ଟେମ୍ପଲେଟ୍ ଡାଉନଲୋଡ୍ କରନ୍ତୁ'
                    : 'Need a ready-to-fill spreadsheet? Download our template'}
                </p>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'Bell_Timings ଏବଂ Timetable_Grid ଦୁଇଟି ସିଟ୍ ଅଛି — ତଥ୍ୟ ଭରି ଅପଲୋଡ୍ କଲେ ତୁରନ୍ତ ଅଫଲାଇନ୍ ସିଙ୍କ୍ ହେବ।'
                    : 'Includes Bell_Timings + Timetable_Grid sheets for instant 100% offline import (or upload to Google Sheets and link it).'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-700 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'Excel ଟେମ୍ପଲେଟ୍ (.xlsx)' : 'Excel Template (.xlsx)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('csv')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'CSV ଟେମ୍ପଲେଟ୍' : 'CSV Template'}</span>
                </button>
              </div>
            </div>

            {templateNotice && (
              <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                {templateNotice}
              </p>
            )}
          </div>
        )}

        {/* MODE 2: LINK EXISTING TIMETABLE URL */}
        {activeMode === 'link' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleFetchLinkedUrl();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-8 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  {isOr
                    ? 'Google Sheet / CSV / ସ୍କୁଲ୍ ୱେବ୍ ସମୟସାରଣୀ ଲିଙ୍କ୍ (URL)'
                    : 'Google Sheet, Published CSV, or Public Timetable URL'}
                </label>
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </div>
              <div className="md:col-span-4 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  {isOr ? 'ଲେବଲ୍ (ଇଚ୍ଛାଧୀନ)' : 'Label (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: 2026 ମାଷ୍ଟର୍ ଟାଇମଟେବୁଲ୍' : 'e.g., 2026 Master Sheet'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600">
                {isOr
                  ? 'ଟିପ୍ପଣୀ: Google Sheet ଲିଙ୍କ୍ ବ୍ୟବହାର କଲେ Share ସେଟିଂରେ "Anyone with the link can view" ଚୟନ କରନ୍ତୁ। ଲିଙ୍କ୍ କେବଳ ଆପଣ କ୍ଲିକ୍ କଲେ ହିଁ ସିଙ୍କ୍ ହେବ।'
                  : 'Tip: For Google Sheets, set sharing to "Anyone with the link can view" (or Publish to web as CSV). Sync runs strictly on demand whenever you click Sync.'}
              </p>
              <button
                type="submit"
                disabled={isProcessing || !linkUrl.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Link2 className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isProcessing
                    ? isOr
                      ? 'ଲିଙ୍କ୍ ପଢ଼ାଯାଉଛି...'
                      : 'Fetching Link...'
                    : isOr
                    ? 'ଲିଙ୍କ୍ ଯାଞ୍ଚ ଓ ଆଣନ୍ତୁ'
                    : 'Fetch & Preview Timetable'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Processing Status */}
        {isProcessing && processingHint && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-3 text-sm font-semibold text-slate-800">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
            <span>{processingHint}</span>
          </div>
        )}

        {/* Error Message */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-sm text-red-900"
          >
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* PREVIEW & CONFIRM SYNC PANEL */}
        {pendingDraft && (
          <div className="rounded-2xl border-2 border-emerald-600/30 bg-emerald-50/40 p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-200/80 pb-3.5">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <FileText className="w-3.5 h-3.5" />
                  {isOr ? 'ଯାଞ୍ଚ ଓ ସିଙ୍କ୍ ପୂର୍ବାବଲୋକନ' : 'Preview & Confirm Sync'}
                </span>
                <h4 className="text-lg font-bold text-slate-950">
                  {pendingDraft.label}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingDraft(null)}
                aria-label="Cancel preview"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Editable School Name + Bell Sync Toggle */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-7 space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ' : 'School Name'}
                </label>
                <input
                  type="text"
                  value={schoolNameDraft}
                  onChange={(e) => setSchoolNameDraft(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-emerald-700 min-h-[42px]"
                />
              </div>
              <div className="md:col-span-5">
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 cursor-pointer min-h-[42px]">
                  <input
                    type="checkbox"
                    checked={syncBellTimings}
                    disabled={pendingDraft.draft.weekdayEvents.length === 0}
                    onChange={(e) => setSyncBellTimings(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700 rounded"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    {pendingDraft.draft.weekdayEvents.length > 0
                      ? isOr
                        ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସମୟ ମଧ୍ୟ ଅପଡେଟ୍ କରନ୍ତୁ'
                        : 'Sync timings to Smart Bell Timer'
                      : isOr
                      ? 'ବିଦ୍ୟମାନ ବେଲ୍ ସମୟ ରଖନ୍ତୁ (ଫାଇଲରେ ସମୟ ନାହିଁ)'
                      : 'Keep existing Smart Bell timings (no clock times in file)'}
                  </span>
                </label>
              </div>
            </div>

            {/* Detected Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-xs text-slate-500 font-medium">{isOr ? 'ଶ୍ରେଣୀ' : 'Classes'}</p>
                <p className="text-xl font-bold text-slate-950 font-mono-tabular">
                  {pendingDraft.draft.classes.length}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-xs text-slate-500 font-medium">{isOr ? 'ଶିକ୍ଷକ' : 'Teachers'}</p>
                <p className="text-xl font-bold text-slate-950 font-mono-tabular">
                  {pendingDraft.draft.teachers.length}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-xs text-slate-500 font-medium">
                  {isOr ? 'ପିରିୟଡ୍ ସ୍ଲଟ୍' : 'Timetable Slots'}
                </p>
                <p className="text-xl font-bold text-emerald-800 font-mono-tabular">
                  {pendingDraft.draft.entries.length}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-xs text-slate-500 font-medium">
                  {isOr ? 'ବେଲ୍ ଇଭେଣ୍ଟ' : 'Bell Timings'}
                </p>
                <p className="text-xl font-bold text-indigo-800 font-mono-tabular">
                  {pendingDraft.draft.weekdayEvents.length +
                    (pendingDraft.draft.saturdayEvents?.length ?? 0)}
                </p>
              </div>
            </div>

            {/* Bell Timings Preview */}
            {pendingDraft.draft.weekdayEvents.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-700" />
                  <span>
                    {isOr
                      ? 'ଚିହ୍ନଟ ବେଲ୍ ସମୟ (ସ୍ମାର୍ଟ ବେଲ୍ ସହିତ ସିଙ୍କ୍ ହେବ)'
                      : 'Detected Bell Schedule (Will Sync to Automatic Smart Bell)'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {pendingDraft.draft.weekdayEvents.map((ev, idx) => (
                    <div
                      key={`${ev.label}-${idx}`}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        ev.type === 'prayer'
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                          : ev.type === 'break'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <span>{ev.label}</span>
                      <span className="ml-1.5 font-mono-tabular text-slate-500">
                        {formatTime12h(ev.startTime)}–{formatTime12h(ev.endTime)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Sample Period Assignments Preview */}
            {pendingDraft.draft.entries.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {isOr
                      ? `ନମୁନା କ୍ଲାସ୍-ଶିକ୍ଷକ ସ୍ଲଟ୍ (ମୋଟ ${pendingDraft.draft.entries.length} ମଧ୍ୟରୁ ପ୍ରଥମ ୮ଟି)`
                      : `Sample Class & Teacher Slots (first 8 of ${pendingDraft.draft.entries.length})`}
                  </span>
                </p>
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3 font-bold">{isOr ? 'ଦିନ' : 'Day'}</th>
                        <th className="py-2 px-3 font-bold">{isOr ? 'ପିରିୟଡ୍' : 'Period'}</th>
                        <th className="py-2 px-3 font-bold">{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</th>
                        <th className="py-2 px-3 font-bold">{isOr ? 'ବିଷୟ' : 'Subject'}</th>
                        <th className="py-2 px-3 font-bold">{isOr ? 'ଶିକ୍ଷକ' : 'Teacher'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingDraft.draft.entries.slice(0, 8).map((row, idx) => (
                        <tr key={`${row.day}-${row.periodNumber}-${row.className}-${idx}`}>
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {dayShortLabel(row.day)}
                          </td>
                          <td className="py-2 px-3 font-mono-tabular font-semibold text-slate-700">
                            P{row.periodNumber}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {row.className}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{row.subject}</td>
                          <td className="py-2 px-3 font-medium text-emerald-900">
                            {row.teacherName}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDraft(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleApplySyncedTimetable}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold cursor-pointer min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isOr
                    ? 'ସମୟସାରଣୀ, ବ୍ୟବସ୍ଥା ଓ ସ୍ମାର୍ଟ ବେଲ୍ ସିଙ୍କ୍ କରନ୍ତୁ'
                    : 'Apply & Sync Timetable, Adjustment & Smart Bell'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* SYNC SUCCESS CONFIRMATION */}
        {syncSuccess && !pendingDraft && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 space-y-3.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-sm sm:text-base font-bold text-emerald-950">
                  {isOr
                    ? 'ଆପଣଙ୍କ ସ୍କୁଲ୍ ସମୟସାରଣୀ ସଫଳତାର ସହ ସିଙ୍କ୍ ହୋଇଗଲା!'
                    : 'School Timetable Synced Across All Tools!'}
                </h4>
                <p className="text-xs sm:text-sm text-emerald-900">
                  {isOr
                    ? 'ଦୈନିକ ଶିକ୍ଷକ ବ୍ୟବସ୍ଥା (Adjustment Class) ଏବଂ ସ୍ୱୟଂଚାଳିତ ସ୍ମାର୍ଟ ବେଲ୍ ଟାଇମର୍ ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ପ୍ରକୃତ ସମୟସାରଣୀ ଅନୁଯାୟୀ କାମ କରିବ।'
                    : 'Your Daily Adjustment Class manager and Automatic Smart Bell timer are now synced to your actual school schedule.'}
                </p>
              </div>
            </div>

            {(onOpenTimetable || onOpenAdjustment || onOpenSmartBell) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onOpenTimetable && (
                  <button
                    type="button"
                    onClick={onOpenTimetable}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-950 hover:bg-emerald-100 text-xs font-bold cursor-pointer min-h-[38px]"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ସମୟସାରଣୀ ଦେଖନ୍ତୁ' : 'View Timetable Grid'}</span>
                  </button>
                )}
                {onOpenAdjustment && (
                  <button
                    type="button"
                    onClick={onOpenAdjustment}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer min-h-[38px]"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଦୈନିକ ବ୍ୟବସ୍ଥା ଖୋଲନ୍ତୁ' : 'Open Adjustment Class'}</span>
                  </button>
                )}
                {onOpenSmartBell && (
                  <button
                    type="button"
                    onClick={onOpenSmartBell}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer min-h-[38px]"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ଖୋଲନ୍ତୁ' : 'Open Smart Bell Timer'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
