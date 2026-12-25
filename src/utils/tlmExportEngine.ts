import {
  getTlmLangMeta,
  getTlmStrings,
  getTlmTypeLabel,
  type TlmAsset,
  type TlmAudioOverviewContent,
  type TlmFlashcardsContent,
  type TlmLessonPlanContent,
  type TlmNotesContent,
  type TlmQuizContent,
  type TlmSimulationContent,
  type TlmSlidesContent,
  type TlmVideoOverviewContent,
} from '../types/tlm';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeSlug(text: string, fallback: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

async function ensureIndicFontsLoaded(lang: TlmAsset['language']): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    if (lang === 'or') {
      await Promise.allSettled([
        document.fonts.load('400 16px "Noto Sans Oriya"'),
        document.fonts.load('700 20px "Noto Sans Oriya"'),
      ]);
    } else if (lang === 'hi') {
      await Promise.allSettled([
        document.fonts.load('400 16px "Noto Sans Devanagari"'),
        document.fonts.load('700 20px "Noto Sans Devanagari"'),
      ]);
    }
    await document.fonts.ready;
  } catch {
    // Continue even if font API is restricted
  }
}

function buildPageShell(asset: TlmAsset, bodyHtml: string, pageWidthPx: number, pageMinHeightPx: number): string {
  const langMeta = getTlmLangMeta(asset.language);
  const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);
  return `
    <div style="
      width:${pageWidthPx}px;
      min-height:${pageMinHeightPx}px;
      box-sizing:border-box;
      padding:36px 40px;
      background:#ffffff;
      color:#0f172a;
      font-family:${langMeta.fontCss};
      line-height:1.5;
      display:flex;
      flex-direction:column;
      gap:16px;
    ">
      <div style="border-bottom:3px solid #065f46;padding-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;">
        <div>
          <div style="font-size:11px;font-weight:700;color:#065f46;letter-spacing:0.04em;">
            ${escapeHtml(typeLabel)} · ${escapeHtml(asset.className)} · ${escapeHtml(asset.subject)}
          </div>
          <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:4px;">
            ${escapeHtml(asset.title)}
          </div>
        </div>
        <div style="font-size:11px;font-weight:600;color:#475569;text-align:right;white-space:nowrap;">
          ${escapeHtml(langMeta.nativeLabel)}
        </div>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;gap:14px;">
        ${bodyHtml}
      </div>
      <div style="border-top:1px solid #cbd5e1;padding-top:8px;font-size:10px;color:#64748b;display:flex;justify-content:space-between;">
        <span>${escapeHtml(asset.chapterTitle)}</span>
        <span>${escapeHtml(asset.className)} · ${escapeHtml(asset.subject)}</span>
      </div>
    </div>
  `;
}

function buildPdfPageHtmls(asset: TlmAsset): { pages: string[]; landscape: boolean } {
  const s = getTlmStrings(asset.language);
  const c = asset.content;

  if (asset.assetType === 'slides') {
    const data = c as unknown as TlmSlidesContent;
    const slides = Array.isArray(data.slides) ? data.slides : [];
    const pages = slides.map((slide, idx) =>
      buildPageShell(
        asset,
        `
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:14px;padding:24px;flex:1;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <div style="font-size:12px;font-weight:700;color:#065f46;margin-bottom:8px;">
                ${escapeHtml(s.slide)} ${slide.slideNumber ?? idx + 1}
              </div>
              <div style="font-size:24px;font-weight:700;color:#0f172a;margin-bottom:16px;">
                ${escapeHtml(slide.heading)}
              </div>
              <ul style="margin:0;padding-left:22px;font-size:16px;color:#1e293b;display:flex;flex-direction:column;gap:10px;">
                ${(slide.bullets ?? []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
              </ul>
            </div>
            <div style="margin-top:18px;border-top:1px solid #cbd5e1;padding-top:12px;font-size:12px;color:#334155;">
              <div><strong>${escapeHtml(s.visualIdea)}:</strong> ${escapeHtml(slide.visualIdea)}</div>
              <div style="margin-top:6px;"><strong>${escapeHtml(s.speakerNotes)}:</strong> ${escapeHtml(slide.speakerNotes)}</div>
            </div>
          </div>
        `,
        1123,
        794
      )
    );
    return {
      pages: pages.length > 0 ? pages : [buildPageShell(asset, `<p>${escapeHtml(asset.summary)}</p>`, 1123, 794)],
      landscape: true,
    };
  }

  if (asset.assetType === 'flashcards') {
    const data = c as unknown as TlmFlashcardsContent;
    const cards = Array.isArray(data.cards) ? data.cards : [];
    const pages: string[] = [];
    for (let i = 0; i < cards.length; i += 4) {
      const chunk = cards.slice(i, i + 4);
      const html = chunk
        .map(
          (card, idx) => `
          <div style="border:1.5px solid #065f46;border-radius:12px;padding:16px;background:#f8fafc;page-break-inside:avoid;">
            <div style="font-size:11px;font-weight:700;color:#065f46;margin-bottom:6px;">
              ${escapeHtml(s.card)} ${card.cardNumber ?? i + idx + 1}
            </div>
            <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:8px;">
              ${escapeHtml(s.front)}: ${escapeHtml(card.front)}
            </div>
            <div style="font-size:13px;color:#1e293b;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:10px;margin-bottom:6px;">
              <strong>${escapeHtml(s.back)}:</strong> ${escapeHtml(card.back)}
            </div>
            ${
              card.hint
                ? `<div style="font-size:12px;color:#475569;"><strong>${escapeHtml(s.hint)}:</strong> ${escapeHtml(card.hint)}</div>`
                : ''
            }
          </div>
        `
        )
        .join('');
      pages.push(
        buildPageShell(
          asset,
          `${i === 0 && asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}${html}`,
          794,
          1123
        )
      );
    }
    return {
      pages: pages.length > 0 ? pages : [buildPageShell(asset, `<p>${escapeHtml(asset.summary)}</p>`, 794, 1123)],
      landscape: false,
    };
  }

  if (asset.assetType === 'quiz') {
    const data = c as unknown as TlmQuizContent;
    const questions = Array.isArray(data.questions) ? data.questions : [];
    const pages: string[] = [];
    for (let i = 0; i < questions.length; i += 4) {
      const chunk = questions.slice(i, i + 4);
      const qHtml = chunk
        .map(
          (q, idx) => `
          <div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#ffffff;">
            <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:8px;">
              ${escapeHtml(s.question)} ${q.questionNumber ?? i + idx + 1}: ${escapeHtml(q.question)}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;color:#1e293b;">
              ${(q.options ?? [])
                .map(
                  (opt, oIdx) => `
                  <div style="border:1px solid #e2e8f0;border-radius:6px;padding:6px 10px;background:#f8fafc;">
                    <strong>${String.fromCharCode(65 + oIdx)}.</strong> ${escapeHtml(opt)}
                  </div>
                `
                )
                .join('')}
            </div>
          </div>
        `
        )
        .join('');
      pages.push(
        buildPageShell(
          asset,
          `${i === 0 && asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}${qHtml}`,
          794,
          1123
        )
      );
    }

    // Dedicated Answer Key page
    const answerHtml = questions
      .map(
        (q, idx) => `
        <div style="border-bottom:1px solid #e2e8f0;padding:8px 0;font-size:12px;">
          <strong style="color:#065f46;">${escapeHtml(s.question)} ${q.questionNumber ?? idx + 1} — ${String.fromCharCode(65 + (q.correctIndex ?? 0))}</strong>:
          ${escapeHtml((q.options ?? [])[q.correctIndex ?? 0] ?? '')}
          <div style="color:#334155;margin-top:2px;">${escapeHtml(s.explanation)}: ${escapeHtml(q.explanation)}</div>
        </div>
      `
      )
      .join('');
    pages.push(
      buildPageShell(
        asset,
        `<h3 style="margin:0;font-size:16px;font-weight:700;color:#065f46;">${escapeHtml(s.answerKey)}</h3>${answerHtml}`,
        794,
        1123
      )
    );
    return { pages, landscape: false };
  }

  if (asset.assetType === 'lesson_plan') {
    const data = c as unknown as TlmLessonPlanContent;
    const stepsRows = (data.steps ?? [])
      .map(
        (st) => `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:8px;font-weight:700;color:#065f46;vertical-align:top;width:19%;">
            ${escapeHtml(st.phaseTitle)}<br/>
            <span style="font-size:11px;color:#475569;">(${st.durationMinutes} ${escapeHtml(s.minutes)})</span>
          </td>
          <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;font-size:12px;">${escapeHtml(st.teacherAction)}</td>
          <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;font-size:12px;">${escapeHtml(st.studentActivity)}</td>
        </tr>
      `
      )
      .join('');
    const html = `
      ${asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:8px;padding:12px;">
          <div style="font-size:12px;font-weight:700;color:#065f46;margin-bottom:4px;">${escapeHtml(s.objectives)}</div>
          <ul style="margin:0;padding-left:18px;font-size:12px;">
            ${(data.learningObjectives ?? []).map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
          </ul>
        </div>
        <div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:12px;">
          <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(s.materials)}</div>
          <ul style="margin:0;padding-left:18px;font-size:12px;">
            ${(data.materialsNeeded ?? []).map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
          </ul>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#065f46;color:#ffffff;">
            <th style="border:1px solid #065f46;padding:8px;text-align:left;">${escapeHtml(s.phase)}</th>
            <th style="border:1px solid #065f46;padding:8px;text-align:left;">${escapeHtml(s.teacherAction)}</th>
            <th style="border:1px solid #065f46;padding:8px;text-align:left;">${escapeHtml(s.studentActivity)}</th>
          </tr>
        </thead>
        <tbody>${stepsRows}</tbody>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px;">
          <strong style="color:#065f46;">${escapeHtml(s.assessment)}:</strong> ${escapeHtml(data.assessmentCheck)}
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px;">
          <strong style="color:#065f46;">${escapeHtml(s.homework)}:</strong> ${escapeHtml(data.homeworkTask)}
        </div>
      </div>
    `;
    return { pages: [buildPageShell(asset, html, 794, 1123)], landscape: false };
  }

  if (asset.assetType === 'audio_overview') {
    const data = c as unknown as TlmAudioOverviewContent;
    const turns = (data.dialogue ?? [])
      .map(
        (d) => `
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;background:#f8fafc;font-size:13px;">
          <strong style="color:#065f46;">${escapeHtml(d.speaker)}:</strong> ${escapeHtml(d.line)}
        </div>
      `
      )
      .join('');
    const takeaways = (data.keyTakeaways ?? []).length
      ? `
        <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:12px;font-size:12px;">
          <strong style="color:#065f46;">${escapeHtml(s.takeaways)}</strong>
          <ul style="margin:6px 0 0 0;padding-left:18px;">
            ${data.keyTakeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';
    return {
      pages: [
        buildPageShell(
          asset,
          `${asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}${turns}${takeaways}`,
          794,
          1123
        ),
      ],
      landscape: false,
    };
  }

  if (asset.assetType === 'simulation') {
    const data = c as unknown as TlmSimulationContent;
    const varsHtml = (data.variables ?? []).length
      ? `<div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;font-size:12px;"><strong>${escapeHtml(s.variables)}:</strong><ul style="margin:6px 0 0 18px;">${data.variables.map((v) => `<li>${escapeHtml(v)}</li>`).join('')}</ul></div>`
      : '';
    return {
      pages: [
        buildPageShell(
          asset,
          `${asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}
          <div style="border:1px solid #bae6fd;border-radius:10px;padding:12px;background:#f0f9ff;font-size:13px;">
            <strong>${escapeHtml(s.learningGoal)}:</strong> ${escapeHtml(data.learningGoal)}
          </div>
          <div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#ffffff;font-size:13px;">
            <strong>${escapeHtml(s.instructions)}:</strong> ${escapeHtml(data.instructions)}
          </div>
          ${varsHtml}`,
          794,
          1123
        ),
      ],
      landscape: false,
    };
  }

  if (asset.assetType === 'video_overview') {
    const data = c as unknown as TlmVideoOverviewContent;
    const scenesHtml = (data.scenes ?? [])
      .map(
        (sc) => `
        <div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;font-size:12px;display:flex;flex-direction:column;gap:4px;">
          <div style="font-weight:700;color:#065f46;">
            ${escapeHtml(s.scene)} ${sc.sceneNumber}: ${escapeHtml(sc.heading)} (${sc.durationSec} ${escapeHtml(s.seconds)})
          </div>
          <div><strong>${escapeHtml(s.onScreen)}:</strong> ${escapeHtml(sc.onScreenText)}</div>
          <div><strong>${escapeHtml(s.visual)}:</strong> ${escapeHtml(sc.visualDescription)}</div>
          <div><strong>${escapeHtml(s.narration)}:</strong> ${escapeHtml(sc.narration)}</div>
        </div>
      `
      )
      .join('');
    return {
      pages: [
        buildPageShell(
          asset,
          `${asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}${scenesHtml}`,
          794,
          1123
        ),
      ],
      landscape: false,
    };
  }

  // notes & chapter_pdf
  const data = c as unknown as TlmNotesContent;
  const sectionsHtml = (data.sections ?? [])
    .map(
      (sec) => `
      <div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#ffffff;">
        <div style="font-size:15px;font-weight:700;color:#0f172a;margin-bottom:6px;">${escapeHtml(sec.heading)}</div>
        <ul style="margin:0;padding-left:20px;font-size:13px;color:#1e293b;display:flex;flex-direction:column;gap:4px;">
          ${(sec.points ?? []).map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
        </ul>
        ${
          sec.example
            ? `<div style="margin-top:8px;font-size:12px;color:#065f46;background:#ecfdf5;padding:8px;border-radius:6px;"><strong>${escapeHtml(s.example)}:</strong> ${escapeHtml(sec.example)}</div>`
            : ''
        }
      </div>
    `
    )
    .join('');

  const termsHtml = (data.keyTerms ?? []).length
    ? `
      <div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;">
        <div style="font-size:13px;font-weight:700;color:#065f46;margin-bottom:6px;">${escapeHtml(s.keyTerms)}</div>
        ${data.keyTerms
          .map(
            (t) => `<div style="font-size:12px;margin-bottom:4px;"><strong>${escapeHtml(t.term)}:</strong> ${escapeHtml(t.meaning)}</div>`
          )
          .join('')}
      </div>
    `
    : '';

  const recapHtml = (data.recapPoints ?? []).length
    ? `
      <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:12px;font-size:12px;">
        <div style="font-weight:700;color:#065f46;margin-bottom:4px;">${escapeHtml(s.quickRecap)}</div>
        <ul style="margin:0;padding-left:18px;">
          ${data.recapPoints.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
      </div>
    `
    : '';

  const linkHtml = asset.pdfUrl
    ? `<div style="font-size:12px;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:10px;">PDF: ${escapeHtml(asset.pdfUrl)}</div>`
    : '';

  return {
    pages: [
      buildPageShell(
        asset,
        `${asset.summary ? `<p style="margin:0;font-size:13px;color:#334155;">${escapeHtml(asset.summary)}</p>` : ''}${linkHtml}${sectionsHtml}${termsHtml}${recapHtml}`,
        794,
        1123
      ),
    ],
    landscape: false,
  };
}

/**
 * Generates a Unicode-accurate PDF using browser HarfBuzz shaping via html2canvas-pro + jsPDF
 * so Odia (ଓଡ଼ିଆ), Hindi (हिन्दी), and English conjuncts/matras never garble.
 */
export async function buildTlmPdfBlob(
  asset: TlmAsset
): Promise<{ blob: Blob; fileName: string }> {
  await ensureIndicFontsLoaded(asset.language);
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const { pages, landscape } = buildPdfPageHtmls(asset);
  const pdf = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.zIndex = '-1';
  host.style.background = '#ffffff';
  document.body.appendChild(host);

  try {
    for (let i = 0; i < pages.length; i += 1) {
      host.innerHTML = pages[i];
      const node = host.firstElementChild as HTMLElement | null;
      if (!node) continue;
      const canvas = await html2canvas(node, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });
      const imgData = canvas.toDataURL('image/png');
      const imgH = (canvas.height * pageW) / canvas.width;

      if (i > 0) pdf.addPage();
      if (imgH <= pageH) {
        pdf.addImage(imgData, 'PNG', 0, 0, pageW, imgH, undefined, 'FAST');
      } else {
        let remainingH = imgH;
        let positionY = 0;
        let firstSlice = true;
        while (remainingH > 0) {
          if (!firstSlice) pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, positionY, pageW, imgH, undefined, 'FAST');
          remainingH -= pageH;
          positionY -= pageH;
          firstSlice = false;
        }
      }
    }

    const fileName = `${makeSlug(asset.chapterTitle, 'sahayata-tlm')}-${asset.assetType}-${asset.language}.pdf`;
    const blob = pdf.output('blob');
    return { blob, fileName };
  } finally {
    host.remove();
  }
}

export async function exportTlmToPdf(asset: TlmAsset): Promise<void> {
  const { blob, fileName } = await buildTlmPdfBlob(asset);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates a UTF-8 client-side PPTX deck covering ALL TLM asset types
 * (Slides, Lesson Plans, Notes, Flashcards, Quizzes + Answer Key, Audio/Video Scripts, Chapter PDF)
 * with Unicode-safe font selection for Odia, Hindi, and English.
 */
export async function exportTlmToPptx(asset: TlmAsset): Promise<void> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  const langMeta = getTlmLangMeta(asset.language);
  const s = getTlmStrings(asset.language);
  const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);
  const fontFace = langMeta.pptxFont;

  pptx.layout = 'LAYOUT_16x9';
  pptx.title = asset.title;
  pptx.subject = `${asset.className} ${asset.subject}`;

  const PRIMARY = '065F46';
  const DARK = '0F172A';
  const BODY = '1E293B';
  const MUTED = '475569';
  const CARD_BG = 'F8FAFC';
  const SOFT_GREEN = 'ECFDF5';

  // Cover Slide
  const cover = pptx.addSlide();
  cover.background = { color: PRIMARY };
  cover.addText(`${typeLabel}  ·  ${asset.className}  ·  ${asset.subject}  ·  ${langMeta.nativeLabel}`, {
    x: 0.7,
    y: 1.3,
    w: 8.6,
    h: 0.5,
    fontFace,
    fontSize: 13,
    bold: true,
    color: 'A7F3D0',
  });
  cover.addText(asset.title, {
    x: 0.7,
    y: 2.0,
    w: 8.6,
    h: 1.5,
    fontFace,
    fontSize: 30,
    bold: true,
    color: 'FFFFFF',
    valign: 'top',
  });
  if (asset.summary) {
    cover.addText(asset.summary.slice(0, 320), {
      x: 0.7,
      y: 3.6,
      w: 8.6,
      h: 1.1,
      fontFace,
      fontSize: 14,
      color: 'E2E8F0',
    });
  }

  const addHeader = (sl: ReturnType<typeof pptx.addSlide>, kicker: string, heading: string) => {
    sl.background = { color: 'FFFFFF' };
    sl.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.14, fill: { color: PRIMARY } });
    sl.addText(kicker, {
      x: 0.6,
      y: 0.28,
      w: 8.8,
      h: 0.35,
      fontFace,
      fontSize: 11,
      bold: true,
      color: PRIMARY,
    });
    sl.addText(heading, {
      x: 0.6,
      y: 0.62,
      w: 8.8,
      h: 0.6,
      fontFace,
      fontSize: 22,
      bold: true,
      color: DARK,
    });
  };

  const c = asset.content;

  if (asset.assetType === 'slides') {
    const data = c as unknown as TlmSlidesContent;
    (data.slides ?? []).forEach((item, idx) => {
      const sl = pptx.addSlide();
      addHeader(sl, `${s.slide} ${item.slideNumber ?? idx + 1}`, item.heading);
      sl.addText(
        (item.bullets ?? []).map((b) => ({ text: `• ${b}\n`, options: { breakLine: true } })),
        { x: 0.6, y: 1.45, w: 8.8, h: 3.0, fontFace, fontSize: 16, color: BODY, valign: 'top' }
      );
      if (item.visualIdea) {
        sl.addShape(pptx.ShapeType.roundRect, {
          x: 0.6,
          y: 4.55,
          w: 8.8,
          h: 0.65,
          fill: { color: SOFT_GREEN },
          line: { color: 'A7F3D0', width: 1 },
        });
        sl.addText(`${s.visualIdea}: ${item.visualIdea}`, {
          x: 0.8,
          y: 4.65,
          w: 8.4,
          h: 0.45,
          fontFace,
          fontSize: 11,
          color: PRIMARY,
        });
      }
      if (item.speakerNotes) {
        sl.addNotes(item.speakerNotes);
      }
    });
  } else if (asset.assetType === 'flashcards') {
    const data = c as unknown as TlmFlashcardsContent;
    (data.cards ?? []).forEach((card, idx) => {
      const sl = pptx.addSlide();
      addHeader(sl, `${typeLabel} · ${s.card} ${card.cardNumber ?? idx + 1}`, `${s.front}: ${card.front}`);
      sl.addShape(pptx.ShapeType.roundRect, {
        x: 0.6,
        y: 1.65,
        w: 8.8,
        h: 2.35,
        fill: { color: SOFT_GREEN },
        line: { color: PRIMARY, width: 1.2 },
      });
      sl.addText(`${s.back}:\n${card.back}`, {
        x: 0.9,
        y: 1.9,
        w: 8.2,
        h: 1.9,
        fontFace,
        fontSize: 18,
        color: DARK,
        valign: 'middle',
      });
      if (card.hint) {
        sl.addText(`${s.hint}: ${card.hint}`, {
          x: 0.6,
          y: 4.3,
          w: 8.8,
          h: 0.6,
          fontFace,
          fontSize: 13,
          color: MUTED,
        });
      }
    });
  } else if (asset.assetType === 'quiz') {
    const data = c as unknown as TlmQuizContent;
    const questions = data.questions ?? [];
    questions.forEach((q, idx) => {
      const sl = pptx.addSlide();
      addHeader(sl, `${s.question} ${q.questionNumber ?? idx + 1}`, q.question);
      const opts = (q.options ?? []).slice(0, 4);
      opts.forEach((opt, oIdx) => {
        const col = oIdx % 2;
        const row = Math.floor(oIdx / 2);
        const x = col === 0 ? 0.6 : 5.1;
        const y = row === 0 ? 1.8 : 3.25;
        sl.addShape(pptx.ShapeType.roundRect, {
          x,
          y,
          w: 4.3,
          h: 1.15,
          fill: { color: CARD_BG },
          line: { color: 'CBD5E1', width: 1 },
        });
        sl.addText(`${String.fromCharCode(65 + oIdx)}.  ${opt}`, {
          x: x + 0.2,
          y: y + 0.15,
          w: 3.9,
          h: 0.85,
          fontFace,
          fontSize: 14,
          color: DARK,
          valign: 'middle',
        });
      });
    });

    // Answer key slides (3 per slide)
    for (let i = 0; i < questions.length; i += 3) {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, s.answerKey);
      const chunk = questions.slice(i, i + 3);
      chunk.forEach((q, idx) => {
        const y = 1.45 + idx * 1.25;
        const letter = String.fromCharCode(65 + (q.correctIndex ?? 0));
        sl.addText(
          `${s.question} ${q.questionNumber ?? i + idx + 1} — ${letter}: ${(q.options ?? [])[q.correctIndex ?? 0] ?? ''}\n${s.explanation}: ${q.explanation}`,
          { x: 0.6, y, w: 8.8, h: 1.1, fontFace, fontSize: 13, color: BODY }
        );
      });
    }
  } else if (asset.assetType === 'lesson_plan') {
    const data = c as unknown as TlmLessonPlanContent;
    const overviewSlide = pptx.addSlide();
    addHeader(overviewSlide, typeLabel, s.objectives);
    overviewSlide.addText(
      (data.learningObjectives ?? []).map((o) => `• ${o}`).join('\n'),
      { x: 0.6, y: 1.45, w: 8.8, h: 1.8, fontFace, fontSize: 15, color: BODY }
    );
    overviewSlide.addText(
      `${s.materials}:\n${(data.materialsNeeded ?? []).map((m) => `• ${m}`).join('\n')}`,
      { x: 0.6, y: 3.4, w: 8.8, h: 1.5, fontFace, fontSize: 14, color: MUTED }
    );

    (data.steps ?? []).forEach((st) => {
      const sl = pptx.addSlide();
      addHeader(sl, `${s.phase} ${st.stepNumber} · ${st.durationMinutes} ${s.minutes}`, st.phaseTitle);
      sl.addText(`${s.teacherAction}:\n${st.teacherAction}`, {
        x: 0.6,
        y: 1.5,
        w: 4.2,
        h: 3.0,
        fontFace,
        fontSize: 14,
        color: BODY,
        fill: { color: CARD_BG },
        margin: 12,
      });
      sl.addText(`${s.studentActivity}:\n${st.studentActivity}`, {
        x: 5.2,
        y: 1.5,
        w: 4.2,
        h: 3.0,
        fontFace,
        fontSize: 14,
        color: BODY,
        fill: { color: SOFT_GREEN },
        margin: 12,
      });
    });

    const endSlide = pptx.addSlide();
    addHeader(endSlide, typeLabel, `${s.assessment} & ${s.homework}`);
    endSlide.addText(`${s.assessment}:\n${data.assessmentCheck}`, {
      x: 0.6,
      y: 1.5,
      w: 8.8,
      h: 1.5,
      fontFace,
      fontSize: 15,
      color: BODY,
    });
    endSlide.addText(`${s.homework}:\n${data.homeworkTask}`, {
      x: 0.6,
      y: 3.25,
      w: 8.8,
      h: 1.5,
      fontFace,
      fontSize: 15,
      color: BODY,
    });
  } else if (asset.assetType === 'audio_overview') {
    const data = c as unknown as TlmAudioOverviewContent;
    const turns = data.dialogue ?? [];
    for (let i = 0; i < turns.length; i += 4) {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, asset.title);
      const text = turns
        .slice(i, i + 4)
        .map((t) => `${t.speaker}: ${t.line}`)
        .join('\n\n');
      sl.addText(text, { x: 0.6, y: 1.4, w: 8.8, h: 3.7, fontFace, fontSize: 13, color: BODY });
    }
    if ((data.keyTakeaways ?? []).length > 0) {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, s.takeaways);
      sl.addText(data.keyTakeaways.map((t) => `• ${t}`).join('\n'), {
        x: 0.6,
        y: 1.5,
        w: 8.8,
        h: 3.4,
        fontFace,
        fontSize: 15,
        color: BODY,
      });
    }
  } else if (asset.assetType === 'simulation') {
    const data = c as unknown as TlmSimulationContent;
    const sl = pptx.addSlide();
    addHeader(sl, typeLabel, asset.title);
    const bodyText = [
      `${s.learningGoal}: ${data.learningGoal || ''}`,
      `${s.instructions}: ${data.instructions || ''}`,
      (data.variables ?? []).length ? `${s.variables}:\n${data.variables.map((v) => `• ${v}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    sl.addText(bodyText, { x: 0.6, y: 1.45, w: 8.8, h: 3.7, fontFace, fontSize: 14, color: BODY });
  } else if (asset.assetType === 'video_overview') {
    const data = c as unknown as TlmVideoOverviewContent;
    (data.scenes ?? []).forEach((sc) => {
      const sl = pptx.addSlide();
      addHeader(sl, `${s.scene} ${sc.sceneNumber} · ${sc.durationSec} ${s.seconds}`, sc.heading);
      sl.addText(`${s.onScreen}:\n${sc.onScreenText}\n\n${s.narration}:\n${sc.narration}`, {
        x: 0.6,
        y: 1.45,
        w: 8.8,
        h: 2.8,
        fontFace,
        fontSize: 14,
        color: BODY,
      });
      sl.addText(`${s.visual}: ${sc.visualDescription}`, {
        x: 0.6,
        y: 4.35,
        w: 8.8,
        h: 0.8,
        fontFace,
        fontSize: 12,
        color: MUTED,
      });
    });
  } else {
    // notes & chapter_pdf
    const data = c as unknown as TlmNotesContent;
    (data.sections ?? []).forEach((sec) => {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, sec.heading);
      sl.addText(
        (sec.points ?? []).map((p) => `• ${p}`).join('\n'),
        { x: 0.6, y: 1.45, w: 8.8, h: 2.8, fontFace, fontSize: 15, color: BODY }
      );
      if (sec.example) {
        sl.addText(`${s.example}: ${sec.example}`, {
          x: 0.6,
          y: 4.35,
          w: 8.8,
          h: 0.75,
          fontFace,
          fontSize: 12,
          color: PRIMARY,
        });
      }
    });
    if ((data.keyTerms ?? []).length > 0) {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, s.keyTerms);
      sl.addText(
        data.keyTerms.map((t) => `• ${t.term}: ${t.meaning}`).join('\n'),
        { x: 0.6, y: 1.45, w: 8.8, h: 3.5, fontFace, fontSize: 14, color: BODY }
      );
    }
    if ((data.recapPoints ?? []).length > 0) {
      const sl = pptx.addSlide();
      addHeader(sl, typeLabel, s.quickRecap);
      sl.addText(
        data.recapPoints.map((r) => `• ${r}`).join('\n'),
        { x: 0.6, y: 1.45, w: 8.8, h: 3.5, fontFace, fontSize: 15, color: BODY }
      );
    }
  }

  const fileName = `${makeSlug(asset.chapterTitle, 'sahayata-tlm')}-${asset.assetType}-${asset.language}.pptx`;
  await pptx.writeFile({ fileName });
}

export function buildTlmShareUrl(assetId: string): string {
  if (typeof window === 'undefined') return `/students-hub?asset=${encodeURIComponent(assetId)}`;
  return `${window.location.origin}/students-hub?asset=${encodeURIComponent(assetId)}`;
}

async function copyTextFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Shares a TLM asset using native Web Share API when supported, with graceful
 * clipboard link-copy fallback.
 */
export async function shareTlmAsset(asset: TlmAsset): Promise<'shared' | 'copied' | 'failed'> {
  const url = buildTlmShareUrl(asset.id);
  const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);
  const text = `${asset.title} (${typeLabel} · ${asset.className} · ${asset.subject})`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: asset.title, text, url });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to clipboard copy if share is blocked in iframe
    }
  }

  const copied = await copyTextFallback(url);
  return copied ? 'copied' : 'failed';
}
