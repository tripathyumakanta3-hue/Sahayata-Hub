import { useMemo, useState } from 'react';
import { Check, FileDown, HardDriveDownload, Loader2, Presentation, Share2 } from 'lucide-react';
import type { Language } from '../../types';
import type { TlmAsset } from '../../types/tlm';
import {
  buildTlmPdfBlob,
  buildTlmShareUrl,
  exportTlmToPptx,
  shareTlmAsset,
} from '../../utils/tlmExportEngine';
import {
  buildWhatsAppShareUrl,
  formatTlmAssetForWhatsApp,
  saveOfflineMaterial,
  sharePdfFileIfSupported,
} from '../../utils/offlineMaterialsDb';

interface TlmAssetActionsProps {
  asset: TlmAsset;
  lang: Language;
  compact?: boolean;
}

export function TlmAssetActions({ asset, lang, compact = false }: TlmAssetActionsProps) {
  const isOr = lang === 'or';
  const [busy, setBusy] = useState<'pdf' | 'pptx' | 'share' | 'offline' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showTemp = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback(null), 3200);
  };

  const whatsappHref = useMemo(() => {
    const formatted = formatTlmAssetForWhatsApp(asset, buildTlmShareUrl(asset.id));
    return buildWhatsAppShareUrl(formatted);
  }, [asset]);

  const handleSaveOffline = async () => {
    setBusy('offline');
    setFeedback(null);
    try {
      const ok = await saveOfflineMaterial<TlmAsset>({
        id: `tlm_${asset.id}`,
        kind: 'tlm',
        title: asset.title,
        subtitle: `${asset.className} · ${asset.subject} · ${asset.chapterTitle}`,
        payload: asset,
      });
      showTemp(
        ok ? 'ok' : 'err',
        ok
          ? isOr
            ? 'ଅଫଲାଇନ୍ ସେଭ୍ ହେଲା'
            : 'Saved offline'
          : isOr
            ? 'ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ'
            : 'Could not save offline'
      );
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async () => {
    setBusy('pdf');
    setFeedback(null);
    try {
      const { blob, fileName } = await buildTlmPdfBlob(asset);
      await saveOfflineMaterial<TlmAsset>({
        id: `tlm_${asset.id}`,
        kind: 'tlm',
        title: asset.title,
        subtitle: `${asset.className} · ${asset.subject} · ${asset.chapterTitle}`,
        payload: asset,
      });
      const outcome = await sharePdfFileIfSupported(
        blob,
        fileName,
        asset.title,
        `${asset.title} (${asset.className} · ${asset.subject})`
      );
      showTemp(
        'ok',
        outcome === 'shared'
          ? isOr
            ? 'PDF ସେୟାର୍ ହେଲା'
            : 'PDF shared'
          : isOr
            ? 'PDF ଡାଉନଲୋଡ୍ ଓ ଅଫଲାଇନ୍ ସେଭ୍ ହେଲା'
            : 'PDF downloaded & saved offline'
      );
    } catch {
      showTemp('err', isOr ? 'PDF ତିଆରି ହୋଇପାରିଲା ନାହିଁ' : 'Could not export PDF');
    } finally {
      setBusy(null);
    }
  };

  const handlePptx = async () => {
    setBusy('pptx');
    setFeedback(null);
    try {
      await exportTlmToPptx(asset);
      showTemp('ok', isOr ? 'PPTX ଡାଉନଲୋଡ୍ ହେଲା' : 'PPTX downloaded');
    } catch {
      showTemp('err', isOr ? 'PPTX ତିଆରି ହୋଇପାରିଲା ନାହିଁ' : 'Could not export PPTX');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async () => {
    setBusy('share');
    setFeedback(null);
    try {
      const outcome = await shareTlmAsset(asset);
      if (outcome === 'copied') {
        showTemp(
          'ok',
          asset.status === 'published'
            ? isOr
              ? 'ଲିଙ୍କ୍ କପି ହେଲା'
              : 'Share link copied'
            : isOr
              ? 'ଲିଙ୍କ୍ କପି ହେଲା (ପ୍ରକାଶ ପରେ ଛାତ୍ରମାନେ ଦେଖିବେ)'
              : 'Link copied (publish to make visible to students)'
        );
      } else if (outcome === 'shared') {
        showTemp('ok', isOr ? 'ସେୟାର୍ ହେଲା' : 'Shared');
      } else {
        showTemp('err', isOr ? 'ସେୟାର୍ ହୋଇପାରିଲା ନାହିଁ' : 'Could not copy link');
      }
    } finally {
      setBusy(null);
    }
  };

  const btnCls = compact
    ? 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-50 min-h-[34px] whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer disabled:opacity-50 min-h-[40px] whitespace-nowrap';

  const waCls = compact
    ? 'inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 min-h-[34px] whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-900 min-h-[40px] whitespace-nowrap';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void handlePdf()}
        className={btnCls}
      >
        {busy === 'pdf' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-700" />
        ) : (
          <FileDown className="w-3.5 h-3.5 text-rose-700" />
        )}
        <span>{compact ? 'PDF' : isOr ? 'PDF ଡାଉନଲୋଡ୍ / ସେୟାର୍' : 'PDF Export / Share'}</span>
      </button>

      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void handlePptx()}
        className={btnCls}
      >
        {busy === 'pptx' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
        ) : (
          <Presentation className="w-3.5 h-3.5 text-amber-700" />
        )}
        <span>{compact ? 'PPTX' : isOr ? 'PPTX ଡାଉନଲୋଡ୍' : 'Download PPTX'}</span>
      </button>

      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void handleSaveOffline()}
        className={btnCls}
      >
        {busy === 'offline' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
        ) : (
          <HardDriveDownload className="w-3.5 h-3.5 text-slate-700" />
        )}
        <span>{compact ? (isOr ? 'ଅଫଲାଇନ୍' : 'Offline') : isOr ? 'ଅଫଲାଇନ୍ ସେଭ୍' : 'Save Offline'}</span>
      </button>

      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className={waCls}
      >
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        <span>WhatsApp</span>
      </a>

      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void handleShare()}
        className={btnCls}
      >
        {busy === 'share' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
        ) : feedback?.kind === 'ok' ? (
          <Check className="w-3.5 h-3.5 text-emerald-700" />
        ) : (
          <Share2 className="w-3.5 h-3.5 text-emerald-700" />
        )}
        <span>{isOr ? 'ଲିଙ୍କ୍' : 'Link'}</span>
      </button>

      {feedback && (
        <span
          role="status"
          className={`text-xs font-semibold ${
            feedback.kind === 'ok' ? 'text-emerald-800' : 'text-rose-700'
          }`}
        >
          {feedback.text}
        </span>
      )}
    </div>
  );
}
