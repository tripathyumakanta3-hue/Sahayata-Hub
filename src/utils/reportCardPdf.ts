export interface PdfExportOptions {
  filename: string;
  onProgress?: (current: number, total: number) => void;
}

export interface PrintWindowResult {
  method: 'popup' | 'iframe' | 'fallback';
  success: boolean;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const PAGE_MARGIN_MM = 10;
const PRINTABLE_WIDTH_MM = A4_WIDTH_MM - PAGE_MARGIN_MM * 2; // 190mm
const PRINTABLE_HEIGHT_MM = A4_HEIGHT_MM - PAGE_MARGIN_MM * 2; // 277mm

function yieldToBrowser(ms = 16): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function waitForFontsAndImages(root: ParentNode): Promise<void> {
  try {
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      await Promise.race([document.fonts.ready, yieldToBrowser(800)]);
    }
  } catch {
    // Ignore font API errors in restricted environments
  }

  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          window.setTimeout(done, 1500);
        })
    )
  );
}

/**
 * Directly generates and downloads an A4 Portrait PDF from one or more rendered
 * `.report-card-a4` DOM nodes using html2canvas-pro + jsPDF.
 * Guarantees 1 student per A4 page with 10mm margins and zero clipping/overflow.
 */
export async function exportReportCardsToPdf(
  cardElements: HTMLElement[],
  options: PdfExportOptions
): Promise<void> {
  if (cardElements.length === 0) {
    throw new Error('No report card elements available to export.');
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const total = cardElements.length;
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Use lossless PNG for single/small exports, high-quality JPEG for large batches to stay crisp & lightweight
  const useJpeg = total > 3;
  const imageFormat = useJpeg ? 'JPEG' : 'PNG';
  const mimeType = useJpeg ? 'image/jpeg' : 'image/png';

  for (let i = 0; i < total; i++) {
    options.onProgress?.(i + 1, total);
    await yieldToBrowser(20);

    const el = cardElements[i];
    await waitForFontsAndImages(el);

    const canvas = await html2canvas(el, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 1024,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc) => {
        const clonedStage = clonedDoc.querySelector<HTMLElement>('[data-pdf-capture-stage="true"]');
        if (clonedStage) {
          clonedStage.style.position = 'absolute';
          clonedStage.style.left = '0px';
          clonedStage.style.top = '0px';
          clonedStage.style.zIndex = '99999';
        }
      },
    });

    if (canvas.width === 0 || canvas.height === 0) {
      throw new Error(`Failed to render report card page ${i + 1}.`);
    }

    const imgData = useJpeg
      ? canvas.toDataURL(mimeType, 0.95)
      : canvas.toDataURL(mimeType);

    // Release canvas pixel buffer immediately so large batches (20-60+ students) remain memory-safe
    const imgRatio = canvas.width / canvas.height;
    canvas.width = 0;
    canvas.height = 0;

    let renderW = PRINTABLE_WIDTH_MM;
    let renderH = renderW / imgRatio;

    if (renderH > PRINTABLE_HEIGHT_MM) {
      renderH = PRINTABLE_HEIGHT_MM;
      renderW = renderH * imgRatio;
    }

    const offsetX = PAGE_MARGIN_MM + (PRINTABLE_WIDTH_MM - renderW) / 2;
    const offsetY = PAGE_MARGIN_MM;

    if (i > 0) {
      pdf.addPage('a4', 'portrait');
    }

    pdf.addImage(
      imgData,
      imageFormat,
      offsetX,
      offsetY,
      renderW,
      renderH,
      undefined,
      'FAST'
    );
  }

  pdf.save(options.filename);
}

/**
 * Collects all active stylesheets and inline styles from the current document
 * so a standalone print pop-up or iframe renders Tailwind v4 styles identically.
 */
function collectDocumentHeadStyles(): string {
  const parts: string[] = [];

  document.head
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
    .forEach((link) => {
      if (link.href) {
        parts.push(`<link rel="stylesheet" href="${link.href}" />`);
      }
    });

  document.head.querySelectorAll<HTMLStyleElement>('style').forEach((styleEl) => {
    if (styleEl.textContent) {
      parts.push(`<style>${styleEl.textContent}</style>`);
    }
  });

  return parts.join('\n');
}

function buildStandalonePrintHtml(
  bodyHtml: string,
  title: string,
  mode: 'report-card' | 'analysis'
): string {
  const headStyles = collectDocumentHeadStyles();
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const extraPrintCss =
    mode === 'report-card'
      ? `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }
      *, *::before, *::after {
        box-sizing: border-box !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-sheet-wrapper {
        width: 100%;
        background: #ffffff;
      }
      .report-card-a4 {
        box-sizing: border-box !important;
        overflow: hidden !important;
        width: 100% !important;
        max-width: 190mm !important;
        margin: 0 auto !important;
        padding: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      .report-card-a4.print-page-after {
        break-after: page !important;
        page-break-after: always !important;
      }
      .report-card-a4.print-page-after:last-child {
        break-after: auto !important;
        page-break-after: auto !important;
      }
      .report-card-a4.print-page-break {
        break-before: page !important;
        page-break-before: always !important;
      }
      .report-card-frame,
      .report-card-section,
      .report-card-a4 header,
      .report-card-a4 section,
      .report-card-a4 footer,
      .report-card-a4 thead,
      .report-card-a4 tr {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      .report-card-table-wrap {
        overflow: hidden !important;
        width: 100% !important;
      }
      .report-card-a4 table {
        width: 100% !important;
        border-collapse: collapse !important;
      }
      .no-print {
        display: none !important;
      }
      @media screen {
        body {
          background: #f1f5f9 !important;
          padding: 16px !important;
        }
        .report-card-a4 {
          background: #ffffff !important;
          padding: 16px !important;
          margin-bottom: 20px !important;
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.1) !important;
        }
      }
    `
      : `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print {
        display: none !important;
      }
      .print-avoid-break {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
    `;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    ${headStyles}
    <style>${extraPrintCss}</style>
  </head>
  <body>
    <div class="print-sheet-wrapper">${bodyHtml}</div>
  </body>
</html>`;
}

/**
 * Opens a pre-allocated print pop-up window (or falls back to a hidden same-origin print iframe
 * if pop-ups are blocked inside an iframe sandbox), injects the styled HTML + A4 @page CSS,
 * and triggers focus() + print().
 */
export function printHtmlInCleanWindow(
  bodyHtml: string,
  title: string,
  mode: 'report-card' | 'analysis' = 'report-card',
  preOpenedPopup?: Window | null
): PrintWindowResult {
  const fullHtml = buildStandalonePrintHtml(bodyHtml, title, mode);

  // 1. Primary path: Dedicated Print Pop-up Window (works reliably inside iframe previews)
  let popup: Window | null = preOpenedPopup ?? null;
  if (!popup) {
    try {
      popup = window.open(
        '',
        '_blank',
        'width=960,height=1120,scrollbars=yes,resizable=yes'
      );
    } catch {
      popup = null;
    }
  }

  if (popup && !popup.closed) {
    try {
      popup.document.open();
      popup.document.write(fullHtml);
      popup.document.close();

      const triggerPopupPrint = () => {
        if (!popup || popup.closed) return;
        try {
          popup.focus();
          popup.print();
        } catch {
          // User may have closed the popup manually
        }
      };

      // Wait briefly for copied stylesheets & fonts to paint in the new window
      if (popup.document.readyState === 'complete') {
        window.setTimeout(triggerPopupPrint, 320);
      } else {
        let triggered = false;
        const once = () => {
          if (triggered) return;
          triggered = true;
          window.setTimeout(triggerPopupPrint, 280);
        };
        popup.addEventListener('load', once, { once: true });
        window.setTimeout(once, 900);
      }

      return { method: 'popup', success: true };
    } catch {
      // Fall through to hidden iframe if popup document access was restricted
    }
  }

  // 2. Fallback path: Hidden same-origin print <iframe> (bypasses popup blockers cleanly)
  try {
    const existing = document.getElementById('sahayata-hidden-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'sahayata-hidden-print-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;

    if (frameDoc && frameWin) {
      frameDoc.open();
      frameDoc.write(fullHtml);
      frameDoc.close();

      const cleanup = () => {
        window.setTimeout(() => {
          iframe.remove();
        }, 1200);
      };

      frameWin.addEventListener('afterprint', cleanup, { once: true });

      window.setTimeout(() => {
        try {
          frameWin.focus();
          frameWin.print();
        } catch {
          window.print();
        }
        // Safety cleanup in case afterprint doesn't fire in sandboxed environments
        window.setTimeout(() => {
          iframe.remove();
        }, 60_000);
      }, 360);

      return { method: 'iframe', success: true };
    }
  } catch {
    // Fall through to native window.print
  }

  // 3. Final fallback
  try {
    window.print();
    return { method: 'fallback', success: true };
  } catch {
    return { method: 'fallback', success: false };
  }
}

export function sanitizeRollFilename(rollNo: string): string {
  const cleaned = rollNo.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'Student';
}
