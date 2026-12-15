export interface MdmPdfExportOptions {
  element: HTMLElement;
  filename: string;
  openPrintDialog?: boolean;
  onStatusChange?: (status: 'generating' | 'done' | 'error') => void;
}

const MODERN_COLOR_FN_REGEX = /(?:oklch|oklab|lab|lch|color-mix|color)\([^()]*(?:\([^()]*\)[^()]*)*\)/gi;

/**
 * Converts modern CSS color functions (like Tailwind v4's oklch(...) / oklab(...))
 * into standard sRGB rgb()/rgba() strings using a 1x1 Canvas2D context so
 * html2canvas (inside html2pdf.js) renders every color accurately without parse errors.
 */
function createColorNormalizer(): (rawColor: string) => string {
  const cache = new Map<string, string>();
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const resolveSingleColor = (expr: string): string => {
    const trimmed = expr.trim();
    const cached = cache.get(trimmed);
    if (cached) return cached;

    if (!ctx) return '#0f172a';
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = trimmed;
      const normalized = ctx.fillStyle;
      if (normalized && !MODERN_COLOR_FN_REGEX.test(normalized)) {
        cache.set(trimmed, normalized);
        return normalized;
      }
      ctx.fillRect(0, 0, 1, 1);
      const pixel = ctx.getImageData(0, 0, 1, 1).data;
      const alpha = Math.round((pixel[3] / 255) * 1000) / 1000;
      const rgba =
        alpha >= 0.999
          ? `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`
          : `rgba(${pixel[0]}, ${pixel[1]}, ${pixel[2]}, ${alpha})`;
      cache.set(trimmed, rgba);
      return rgba;
    } catch {
      return '#0f172a';
    }
  };

  return (input: string) => {
    if (!input) return input;
    MODERN_COLOR_FN_REGEX.lastIndex = 0;
    if (!MODERN_COLOR_FN_REGEX.test(input)) return input;
    MODERN_COLOR_FN_REGEX.lastIndex = 0;
    return input.replace(MODERN_COLOR_FN_REGEX, (match) => resolveSingleColor(match));
  };
}

/**
 * Builds a clean, filesystem-safe PDF filename for the MDM Monthly Bill.
 */
export function buildMdmBillFilename(schoolName: string, monthNameEn: string, year: number, suffix = 'MDM_Bill'): string {
  const cleanSchool = (schoolName || 'School')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const cleanMonth = (monthNameEn || 'Month').replace(/[^a-zA-Z0-9]+/g, '_');
  return `${suffix}_${cleanSchool}_${cleanMonth}_${year}.pdf`;
}

/**
 * Generates and directly downloads an A4 Portrait PDF of the complete MDM calculation
 * and official MDCF bill view using html2pdf.js, enforcing strict A4 portrait dimensions,
 * proper 10mm margins, exact print color fidelity (-webkit-print-color-adjust: exact),
 * and zero horizontal/vertical truncation. Optionally triggers window.print() immediately after.
 */
export async function exportMdmBillToPdf({
  element,
  filename,
  openPrintDialog = true,
  onStatusChange,
}: MdmPdfExportOptions): Promise<void> {
  onStatusChange?.('generating');

  const safeFilename = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const normalizeColors = createColorNormalizer();

  // Ensure fonts are settled before rendering the canvas
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if fonts.ready is unsupported
    }
  }

  const options = {
    margin: [10, 10, 10, 10] as [number, number, number, number],
    filename: safeFilename,
    image: {
      type: 'jpeg' as const,
      quality: 0.98,
    },
    enableLinks: false,
    pagebreak: {
      mode: ['css', 'legacy'],
      before: '.mdm-page-break-before',
      avoid: ['.print-avoid-break', 'tr', 'thead'],
    },
    html2canvas: {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 794, // Strict A4 portrait width at 96 DPI (210mm)
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc: Document, clonedEl: HTMLElement) => {
        // 1. Sanitize Tailwind v4 oklch()/oklab()/color-mix() inside cloned stylesheets for html2canvas compatibility
        const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
        for (const tag of styleTags) {
          if (tag.textContent && /(?:oklch|oklab|color-mix)\(/i.test(tag.textContent)) {
            tag.textContent = normalizeColors(tag.textContent);
          }
        }

        // 2. Inject strict A4 portrait print-color-adjust & anti-truncation CSS rules into cloned document
        const pdfStyle = clonedDoc.createElement('style');
        pdfStyle.textContent = `
          *, *::before, *::after {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
            box-shadow: none !important;
            animation: none !important;
            transition: none !important;
          }
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 794px !important;
          }
          .mdm-pdf-capture-root {
            width: 718px !important;
            max-width: 718px !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-sizing: border-box !important;
          }
          .mdm-pdf-capture-root .no-print {
            display: none !important;
          }
          .mdm-pdf-capture-root .overflow-x-auto {
            overflow: visible !important;
            width: 100% !important;
          }
          .mdm-pdf-capture-root table {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            border-collapse: collapse !important;
            table-layout: auto !important;
          }
          .mdm-pdf-capture-root th,
          .mdm-pdf-capture-root td {
            word-break: break-word !important;
          }
          .mdm-pdf-capture-root .mdm-page-break-before {
            border-top: none !important;
            padding-top: 0 !important;
            margin-top: 0 !important;
            page-break-before: always !important;
            break-before: page !important;
          }
          .mdm-pdf-capture-root .print-avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        `;
        clonedDoc.head.appendChild(pdfStyle);

        // 3. Enforce strict A4 content width (190mm ≈ 718px inside 10mm left/right margins)
        clonedEl.classList.add('mdm-pdf-capture-root');
        clonedEl.style.width = '718px';
        clonedEl.style.maxWidth = '718px';
        clonedEl.style.backgroundColor = '#ffffff';
        clonedEl.style.color = '#0f172a';
        clonedEl.style.border = 'none';
        clonedEl.style.padding = '0';
        clonedEl.style.margin = '0';

        // 4. Normalize any inline oklch/oklab color values on cloned descendants
        const descendants = clonedEl.querySelectorAll<HTMLElement>('*');
        descendants.forEach((node) => {
          const computed = clonedDoc.defaultView?.getComputedStyle(node);
          if (!computed) return;
          const colorProps = [
            'color',
            'backgroundColor',
            'borderTopColor',
            'borderRightColor',
            'borderBottomColor',
            'borderLeftColor',
          ] as const;

          for (const prop of colorProps) {
            const val = computed[prop];
            if (val && /(?:oklch|oklab|color-mix)\(/i.test(val)) {
              node.style[prop] = normalizeColors(val);
            }
          }
        });
      },
    },
    jsPDF: {
      unit: 'mm' as const,
      format: 'a4' as const,
      orientation: 'portrait' as const,
      compress: true,
    },
  };

  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 794,
      scrollX: 0,
      scrollY: 0,
      onclone: options.html2canvas.onclone,
    });

    const pdf = new jsPDF({
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
      compress: true,
    });

    const marginMm = 10;
    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const contentWidthMm = pageWidthMm - marginMm * 2; // 190mm
    const contentHeightMm = pageHeightMm - marginMm * 2; // 277mm

    const imgWidthPx = canvas.width;
    const imgHeightPx = canvas.height;
    const pageSliceHeightPx = Math.floor((imgWidthPx * contentHeightMm) / contentWidthMm);

    let offsetY = 0;
    let pageIndex = 0;
    while (offsetY < imgHeightPx) {
      const sliceHeightPx = Math.min(pageSliceHeightPx, imgHeightPx - offsetY);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = imgWidthPx;
      pageCanvas.height = sliceHeightPx;
      const pageCtx = pageCanvas.getContext('2d');
      if (pageCtx) {
        pageCtx.fillStyle = '#ffffff';
        pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pageCtx.drawImage(
          canvas,
          0,
          offsetY,
          imgWidthPx,
          sliceHeightPx,
          0,
          0,
          imgWidthPx,
          sliceHeightPx
        );
      }

      const sliceDataUrl = pageCanvas.toDataURL('image/jpeg', 0.95);
      const renderedHeightMm = (sliceHeightPx * contentWidthMm) / imgWidthPx;

      if (pageIndex > 0) {
        pdf.addPage('a4', 'portrait');
      }
      pdf.addImage(sliceDataUrl, 'JPEG', marginMm, marginMm, contentWidthMm, renderedHeightMm);

      offsetY += sliceHeightPx;
      pageIndex += 1;
    }

    pdf.save(safeFilename);
    onStatusChange?.('done');

    if (openPrintDialog && typeof window !== 'undefined' && typeof window.print === 'function') {
      // Allow browser download manager to initiate file save before opening print dialog
      window.setTimeout(() => {
        window.print();
      }, 280);
    }
  } catch (err) {
    console.warn('[MDM PDF Export] Failed to generate PDF via html2canvas-pro + jsPDF:', err);
    onStatusChange?.('error');
    // Still open the print dialog as an immediate fallback so teacher is never blocked
    if (openPrintDialog && typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
    throw err;
  }
}
