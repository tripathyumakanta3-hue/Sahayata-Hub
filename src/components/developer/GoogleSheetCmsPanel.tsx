import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  EXPECTED_SHEET_HEADERS,
  emitSheetCmsUpdated,
  getSafeExternalUrl,
  readCachedSheetMeta,
  writeCachedSheetMeta,
  type GoogleSheetCmsMeta,
  type SheetClassNode,
} from '../../utils/googleSheetCmsClient';
import { SheetResourceBrowser } from '../cms/SheetResourceBrowser';

interface GoogleSheetCmsPanelProps {
  lang: Language;
}

export function GoogleSheetCmsPanel({ lang }: GoogleSheetCmsPanelProps) {
  const isOr = lang === 'or';
  const { apiFetch } = useAuthRbac();

  const [sheetUrl, setSheetUrl] = useState(() => readCachedSheetMeta()?.sheetUrl || '');
  const [meta, setMeta] = useState<GoogleSheetCmsMeta | null>(() => readCachedSheetMeta());
  const [classes, setClasses] = useState<SheetClassNode[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedHeader, setCopiedHeader] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/cms/hierarchy?role=both');
      const data = (await res.json()) as {
        ok?: boolean;
        meta?: GoogleSheetCmsMeta;
        classes?: SheetClassNode[];
      };
      if (res.ok && data.meta) {
        setMeta(data.meta);
        writeCachedSheetMeta(data.meta);
        if (data.meta.sheetUrl) setSheetUrl((prev) => prev || data.meta!.sheetUrl);
        if (Array.isArray(data.classes)) setClasses(data.classes);
        if (data.meta.error) setErrorMsg(data.meta.error);
      }
    } catch {
      // Offline — keep cached meta
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sheetUrl.trim();
    if (!trimmed) {
      setErrorMsg(
        isOr
          ? 'ଦୟାକରି ଏକ ପବ୍ଲିକ୍ ଗୁଗଲ୍ ସିଟ୍ URL କିମ୍ବା CSV ଲିଙ୍କ୍ ପେଷ୍ଟ୍ କରନ୍ତୁ।'
          : 'Please paste a public Google Sheet URL or published CSV link.'
      );
      return;
    }

    setSyncing(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/cms/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetUrl: trimmed }),
      });
      const data = (await res.json()) as Partial<GoogleSheetCmsMeta> & {
        ok?: boolean;
        classes?: SheetClassNode[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to sync Google Sheet.');
      }
      const nextMeta: GoogleSheetCmsMeta = {
        sheetUrl: data.sheetUrl || trimmed,
        csvUrl: data.csvUrl || '',
        lastSyncedAt: data.lastSyncedAt || new Date().toISOString(),
        totalRows: Number(data.totalRows) || 0,
        aiContextRows: Number(data.aiContextRows) || 0,
        classCount: Number(data.classCount) || 0,
        subjectCount: Number(data.subjectCount) || 0,
        chapterCount: Number(data.chapterCount) || 0,
        error: null,
      };
      setMeta(nextMeta);
      writeCachedSheetMeta(nextMeta);
      setClasses(Array.isArray(data.classes) ? data.classes : []);
      setStatusMsg(
        isOr
          ? `ସଫଳତାର ସହ ସିଙ୍କ୍ ହେଲା! ${nextMeta.totalRows} ଟି ସାମଗ୍ରୀ (${nextMeta.classCount} ଶ୍ରେଣୀ · ${nextMeta.chapterCount} ଅଧ୍ୟାୟ) ଇଣ୍ଡେକ୍ସ ହୋଇଛି।`
          : `Synced & indexed ${nextMeta.totalRows} resource rows across ${nextMeta.classCount} class(es), ${nextMeta.subjectCount} subject(s), and ${nextMeta.chapterCount} chapter(s).`
      );
      emitSheetCmsUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync Google Sheet.';
      setErrorMsg(msg);
      if (meta) {
        const failedMeta = { ...meta, sheetUrl: trimmed, error: msg };
        setMeta(failedMeta);
        writeCachedSheetMeta(failedMeta);
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/cms/config', { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not clear Google Sheet CMS link.');
      setSheetUrl('');
      setMeta(null);
      setClasses([]);
      writeCachedSheetMeta(null);
      emitSheetCmsUpdated();
      setStatusMsg(isOr ? 'ଗୁଗଲ୍ ସିଟ୍ ଲିଙ୍କ୍ ସଫା କରାଗଲା।' : 'Google Sheet CMS link cleared.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear link.');
    } finally {
      setClearing(false);
    }
  };

  const handleCopyHeader = () => {
    const csvLine = EXPECTED_SHEET_HEADERS.join(',');
    void navigator.clipboard?.writeText(csvLine).then(() => {
      setCopiedHeader(true);
      setTimeout(() => setCopiedHeader(false), 1800);
    });
  };

  const safeOpenSheetUrl = meta?.sheetUrl ? getSafeExternalUrl(meta.sheetUrl) : null;

  return (
    <div className="space-y-4">
      {/* Main Google Sheet CMS Link & Sync Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-700 text-white inline-flex items-center justify-center shrink-0">
              <Table2 className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                {isOr ? 'ଗୁଗଲ୍ ସିଟ୍ CMS (ଏକମାତ୍ର ନଲେଜ୍ ପାଇପଲାଇନ୍)' : 'Google Sheet CMS'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {isOr
                  ? 'ଏହି ପବ୍ଲିକ୍ ଗୁଗଲ୍ ସିଟ୍ ସାରା ଆପ୍‌ର TLM, ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ ଓ AI ପ୍ରଶ୍ନ ଜେନେରେଟର୍ ପାଇଁ ଏକମାତ୍ର ଉତ୍ସ ଅଟେ।'
                  : 'Single source of truth for Teacher TLMs, Student Digital Library, and AI source context. Parsed directly as lightweight CSV with zero vector/memory overhead.'}
              </p>
            </div>
          </div>

          {safeOpenSheetUrl && (
            <a
              href={safeOpenSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isOr ? 'ସିଟ୍ ଖୋଲନ୍ତୁ' : 'Open Sheet'}</span>
            </a>
          )}
        </div>

        <form onSubmit={handleSync} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-800">
              {isOr
                ? 'ପବ୍ଲିକ୍ ଗୁଗଲ୍ ସିଟ୍ URL କିମ୍ବା Published CSV ଲିଙ୍କ୍'
                : 'Public Google Sheet URL (or Published CSV Link)'}
            </span>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit?usp=sharing"
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs sm:text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
              <button
                type="submit"
                disabled={syncing}
                className="min-h-[44px] rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white px-5 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {syncing
                    ? isOr
                      ? 'ସିଙ୍କ୍ ହେଉଛି...'
                      : 'Syncing...'
                    : isOr
                      ? 'ସିଙ୍କ୍ ଓ ଇଣ୍ଡେକ୍ସ କରନ୍ତୁ'
                      : 'Sync & Index Now'}
                </span>
              </button>
              {meta?.sheetUrl && (
                <button
                  type="button"
                  disabled={clearing || syncing}
                  onClick={handleClear}
                  className="min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isOr ? 'ସଫା କରନ୍ତୁ' : 'Clear'}</span>
                </button>
              )}
            </div>
          </label>
        </form>

        {/* Sync Feedback / Errors */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{statusMsg}</span>
          </div>
        )}

        {/* Sync Status Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-600">
              {isOr ? 'ମୋଟ ଧାଡ଼ି (Rows)' : 'Total Rows Indexed'}
            </p>
            <p className="text-xl font-extrabold font-mono-tabular text-slate-950 mt-0.5">
              {meta?.totalRows ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-600">
              {isOr ? 'ଶ୍ରେଣୀ → ବିଷୟ → ଅଧ୍ୟାୟ' : 'Hierarchy Indexed'}
            </p>
            <p className="text-sm font-extrabold font-mono-tabular text-slate-950 mt-1.5">
              {meta?.classCount ?? 0}C · {meta?.subjectCount ?? 0}S · {meta?.chapterCount ?? 0}Ch
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-violet-700" />
              {isOr ? 'AI କଣ୍ଟେକ୍ସ୍ଟ' : 'AI Context Rows'}
            </p>
            <p className="text-xl font-extrabold font-mono-tabular text-violet-900 mt-0.5">
              {meta?.aiContextRows ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-600">
              {isOr ? 'ଶେଷ ସିଙ୍କ୍' : 'Last Synced'}
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1.5 leading-snug">
              {meta?.lastSyncedAt
                ? new Date(meta.lastSyncedAt).toLocaleString()
                : isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ ହୋଇନାହିଁ'
                  : 'Never synced'}
            </p>
          </div>
        </div>

        {/* Expected Column Headers Guide */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900">
              {isOr ? 'ଆବଶ୍ୟକ ଗୁଗଲ୍ ସିଟ୍ କଲମ୍ ହେଡର୍:' : 'Expected Google Sheet Column Headers:'}
            </p>
            <button
              type="button"
              onClick={handleCopyHeader}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedHeader ? 'Copied!' : 'Copy CSV Header'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              'Class',
              'Subject',
              'Chapter',
              'PDF TEXT BOOK',
              'Notes',
              'PPT',
              'Video',
              'Quiz',
              'Flashcards',
              'Audio overview',
              'Simulation',
              'other',
            ].map((col) => (
              <span
                key={col}
                className="text-[11px] font-mono font-semibold px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-800"
              >
                {col}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-slate-600">
            {isOr
              ? 'ଉଭୟ Wide କଲମ୍ ଫର୍ମାଟ୍ (PDF/PPT/Video/Quiz/Flashcards/Audio/Simulation/other) ଏବଂ Narrow ଫର୍ମାଟ୍ (Title, Type, URL, Role, AI_Context) ସମର୍ଥିତ।'
              : 'Supports both Wide column-per-type sheets (PDF, Notes, PPT, Video, Quiz, Flashcards, Audio, Simulation, other + extra URL columns) and Narrow row-per-resource sheets (Title, Type, URL, Role, AI_Context). Roman numeral classes (IX, X) are normalized automatically.'}
          </p>
        </div>
      </section>

      {/* Live Hierarchical Preview */}
      {classes.length > 0 && (
        <SheetResourceBrowser
          lang={lang}
          role="both"
          headingEn="Indexed Hierarchy Preview (Class → Subject → Chapter)"
          headingOr="ଇଣ୍ଡେକ୍ସ ହୋଇଥିବା ତାଲିକା (ଶ୍ରେଣୀ → ବିଷୟ → ଅଧ୍ୟାୟ)"
        />
      )}
    </div>
  );
}
