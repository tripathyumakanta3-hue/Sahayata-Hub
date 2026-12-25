import {
  getTlmLangMeta,
  getTlmStrings,
  type TlmLanguage,
  type TlmVideoOverviewContent,
  type TlmVideoOverviewScene,
  type TlmVideoThemeAccent,
} from '../types/tlm';

interface AccentPalette {
  bgTop: string;
  bgBottom: string;
  primary: string;
  primarySoft: string;
  border: string;
  badgeText: string;
  ink: string;
  muted: string;
  analogyBg: string;
  analogyBorder: string;
}

const PALETTES: Record<TlmVideoThemeAccent, AccentPalette> = {
  emerald: {
    bgTop: '#f0fdf4',
    bgBottom: '#ffffff',
    primary: '#065f46',
    primarySoft: '#d1fae5',
    border: '#a7f3d0',
    badgeText: '#064e3b',
    ink: '#0f172a',
    muted: '#334155',
    analogyBg: '#ecfdf5',
    analogyBorder: '#6ee7b7',
  },
  sky: {
    bgTop: '#f0f9ff',
    bgBottom: '#ffffff',
    primary: '#0369a1',
    primarySoft: '#e0f2fe',
    border: '#bae6fd',
    badgeText: '#0c4a6e',
    ink: '#0f172a',
    muted: '#334155',
    analogyBg: '#f0f9ff',
    analogyBorder: '#7dd3fc',
  },
  amber: {
    bgTop: '#fffbeb',
    bgBottom: '#ffffff',
    primary: '#b45309',
    primarySoft: '#fef3c7',
    border: '#fde68a',
    badgeText: '#78350f',
    ink: '#0f172a',
    muted: '#334155',
    analogyBg: '#fffbeb',
    analogyBorder: '#fcd34d',
  },
  violet: {
    bgTop: '#f5f3ff',
    bgBottom: '#ffffff',
    primary: '#5b21b6',
    primarySoft: '#ede9fe',
    border: '#ddd6fe',
    badgeText: '#4c1d95',
    ink: '#0f172a',
    muted: '#334155',
    analogyBg: '#f5f3ff',
    analogyBorder: '#c4b5fd',
  },
  rose: {
    bgTop: '#fff1f2',
    bgBottom: '#ffffff',
    primary: '#be123c',
    primarySoft: '#ffe4e6',
    border: '#fecdd3',
    badgeText: '#881337',
    ink: '#0f172a',
    muted: '#334155',
    analogyBg: '#fff1f2',
    analogyBorder: '#fda4af',
  },
};

const FALLBACK_ACCENTS: TlmVideoThemeAccent[] = ['emerald', 'sky', 'amber', 'violet', 'rose'];

function getPalette(accent: TlmVideoThemeAccent | undefined, sceneIndex: number): AccentPalette {
  const key = accent && PALETTES[accent] ? accent : FALLBACK_ACCENTS[sceneIndex % FALLBACK_ACCENTS.length];
  return PALETTES[key];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    // Handle overflow on the last line gracefully
    let tail = current;
    if (words.length > 0 && lines.join(' ').length + tail.length < cleaned.length) {
      tail = `${tail}…`;
    }
    while (ctx.measureText(tail).width > maxWidth && tail.length > 2) {
      tail = `${tail.slice(0, -2)}…`;
    }
    lines.push(tail);
  }
  return lines;
}

function drawAnimatedVisualCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: AccentPalette,
  sceneIndex: number,
  progress: number,
  totalTimeSec: number
) {
  // Elevated clean card frame
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  // Clip inside visual card
  drawRoundedRect(ctx, x, y, w, h, 28);
  ctx.clip();

  // Subtle soft grid backdrop
  ctx.fillStyle = palette.bgTop;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = palette.primarySoft;
  ctx.lineWidth = 1;
  for (let gx = x + 36; gx < x + w; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + 36; gy < y + h; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }

  const cx = x + w / 2;
  const cy = y + h / 2 - 12;
  const pattern = sceneIndex % 4;
  const wave = Math.sin(totalTimeSec * 1.9);

  if (pattern === 0) {
    // Pulsing concentric rings + glowing core orb
    for (let ring = 3; ring >= 1; ring -= 1) {
      const r = 42 + ring * 28 + Math.sin(totalTimeSec * 2 + ring) * 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = palette.primarySoft;
      ctx.globalAlpha = 0.25 + (3 - ring) * 0.14;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 42 + wave * 3, 0, Math.PI * 2);
    ctx.fillStyle = palette.primary;
    ctx.fill();
    // Stylized spark/star inside core
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(sceneIndex + 1).padStart(2, '0'), cx, cy + 2);
  } else if (pattern === 1) {
    // Animated orbiting concept nodes
    const orbitR = 96;
    ctx.beginPath();
    ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fillStyle = palette.primary;
    ctx.fill();

    for (let n = 0; n < 3; n += 1) {
      const ang = totalTimeSec * 0.9 + (n * Math.PI * 2) / 3;
      const nx = cx + Math.cos(ang) * orbitR;
      const ny = cy + Math.sin(ang) * orbitR;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(nx, ny);
      ctx.strokeStyle = palette.primary;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(nx, ny, 16 + (n === 0 ? wave * 2 : 0), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.primary;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(sceneIndex + 1), cx, cy + 1);
  } else if (pattern === 2) {
    // Animated rising step bars (growth / comparison visual)
    const barCount = 5;
    const barW = 36;
    const gap = 18;
    const totalW = barCount * barW + (barCount - 1) * gap;
    const startX = cx - totalW / 2;
    const baseY = cy + 92;
    for (let b = 0; b < barCount; b += 1) {
      const targetH = 54 + b * 28;
      const animFactor = Math.min(1, Math.max(0.25, progress * 1.4 - b * 0.1));
      const bh = targetH * animFactor + Math.sin(totalTimeSec * 2.2 + b) * 4;
      drawRoundedRect(ctx, startX + b * (barW + gap), baseY - bh, barW, bh, 10);
      ctx.fillStyle = b === barCount - 1 ? palette.primary : palette.border;
      ctx.fill();
    }
  } else {
    // Smooth sine wave & traveling dot
    ctx.beginPath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = palette.primary;
    const leftX = x + 42;
    const rightX = x + w - 42;
    for (let px = leftX; px <= rightX; px += 4) {
      const t = (px - leftX) / (rightX - leftX);
      const py = cy + Math.sin(t * Math.PI * 3 + totalTimeSec * 2.2) * 58;
      if (px === leftX) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const dotT = (totalTimeSec * 0.25) % 1;
    const dotX = leftX + dotT * (rightX - leftX);
    const dotY = cy + Math.sin(dotT * Math.PI * 3 + totalTimeSec * 2.2) * 58;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.primary;
    ctx.stroke();
  }

  // Subtle progress ring label at bottom of card
  ctx.fillStyle = palette.badgeText;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`, cx, y + h - 26);

  ctx.restore();
}

export interface DrawVideoFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  content: TlmVideoOverviewContent;
  language: TlmLanguage;
  sceneIndex: number;
  sceneProgress: number; // 0..1 within current scene
  overallProgress: number; // 0..1 across whole video
  totalTimeSec: number;
  showCaptions: boolean;
}

export function drawVideoFrame({
  ctx,
  width,
  height,
  content,
  language,
  sceneIndex,
  sceneProgress,
  overallProgress,
  totalTimeSec,
  showCaptions,
}: DrawVideoFrameOptions): void {
  const scenes = content.scenes ?? [];
  const scene: TlmVideoOverviewScene | undefined = scenes[sceneIndex] ?? scenes[0];
  if (!scene) return;

  const palette = getPalette(scene.themeAccent, sceneIndex);
  const s = getTlmStrings(language);
  const fontFamily = getTlmLangMeta(language).fontCss;

  // Smooth fade-in on scene start & gentle fade-out near scene end
  let sceneAlpha = 1;
  if (sceneProgress < 0.06) {
    sceneAlpha = sceneProgress / 0.06;
  } else if (sceneProgress > 0.96 && sceneIndex < scenes.length - 1) {
    sceneAlpha = Math.max(0.25, (1 - sceneProgress) / 0.04);
  }

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative background blob
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(width - 110 + Math.sin(totalTimeSec * 0.4) * 18, 95, 190, 0, Math.PI * 2);
  ctx.fillStyle = palette.primarySoft;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(90, height - 110 + Math.cos(totalTimeSec * 0.35) * 14, 150, 0, Math.PI * 2);
  ctx.fillStyle = palette.primarySoft;
  ctx.fill();
  ctx.restore();

  // 2. Top Header Bar
  ctx.save();
  ctx.textBaseline = 'middle';
  drawRoundedRect(ctx, 52, 34, 178, 38, 19);
  ctx.fillStyle = palette.primary;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 18px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${s.scene} ${scene.sceneNumber ?? sceneIndex + 1} / ${scenes.length}`, 141, 54);

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.muted;
  ctx.font = `600 20px ${fontFamily}`;
  const titleLines = wrapTextLines(ctx, content.title || '', 720, 1);
  if (titleLines[0]) ctx.fillText(titleLines[0], 248, 54);
  ctx.restore();

  // 3. Main Content Zone (with smooth alpha transition)
  ctx.save();
  ctx.globalAlpha = sceneAlpha;

  const contentLeft = 52;
  const contentWidth = 710;

  // Slide Headline (On-Screen Text / Heading)
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 42px ${fontFamily}`;
  const headText = scene.onScreenText || scene.heading || '';
  const headLines = wrapTextLines(ctx, headText, contentWidth, 2);
  let cursorY = 108;
  headLines.forEach((line) => {
    ctx.fillText(line, contentLeft, cursorY);
    cursorY += 54;
  });

  // Short accent rule
  cursorY += 8;
  drawRoundedRect(ctx, contentLeft, cursorY, 72, 6, 3);
  ctx.fillStyle = palette.primary;
  ctx.fill();
  cursorY += 26;

  // Kid-friendly bullets (reveal smoothly over the first 45% of the scene)
  const bullets =
    Array.isArray(scene.bulletPoints) && scene.bulletPoints.length > 0
      ? scene.bulletPoints.slice(0, 3)
      : wrapTextLines(ctx, scene.heading || scene.narration || '', contentWidth - 36, 2);

  ctx.font = `600 24px ${fontFamily}`;
  bullets.forEach((bullet, idx) => {
    const revealAt = idx * 0.14;
    const localAlpha = Math.min(1, Math.max(0.2, (sceneProgress - revealAt + 0.18) / 0.18));
    ctx.save();
    ctx.globalAlpha = sceneAlpha * localAlpha;
    ctx.beginPath();
    ctx.arc(contentLeft + 11, cursorY + 15, 7, 0, Math.PI * 2);
    ctx.fillStyle = palette.primary;
    ctx.fill();

    ctx.fillStyle = palette.ink;
    const bLines = wrapTextLines(ctx, bullet, contentWidth - 36, 2);
    bLines.forEach((bl) => {
      ctx.fillText(bl, contentLeft + 30, cursorY);
      cursorY += 34;
    });
    cursorY += 12;
    ctx.restore();
  });

  // Fun everyday analogy callout card
  if (scene.funAnalogy && cursorY < 500) {
    const boxY = Math.max(cursorY + 8, 412);
    const boxH = 122;
    drawRoundedRect(ctx, contentLeft, boxY, contentWidth, boxH, 18);
    ctx.fillStyle = palette.analogyBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.analogyBorder;
    ctx.stroke();

    ctx.fillStyle = palette.primary;
    ctx.font = `700 17px ${fontFamily}`;
    ctx.fillText(s.funAnalogy.toUpperCase(), contentLeft + 22, boxY + 18);

    ctx.fillStyle = palette.ink;
    ctx.font = `500 21px ${fontFamily}`;
    const aLines = wrapTextLines(ctx, scene.funAnalogy, contentWidth - 44, 2);
    let ay = boxY + 46;
    aLines.forEach((al) => {
      ctx.fillText(al, contentLeft + 22, ay);
      ay += 30;
    });
  }

  // Right-side animated illustration card
  drawAnimatedVisualCard(ctx, 810, 114, 418, 420, palette, sceneIndex, sceneProgress, totalTimeSec);

  ctx.restore();

  // 4. Lower-Third Synced Subtitles Bar
  if (showCaptions && scene.narration) {
    const captionH = 112;
    const captionY = height - captionH - 22;
    drawRoundedRect(ctx, 42, captionY, width - 84, captionH, 18);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.fill();

    // Chunk narration sentences smoothly according to scene progress
    const sentences = scene.narration
      .split(/(?<=[।.!?])\s+/)
      .map((part) => part.trim())
      .filter(Boolean);
    const activeSentence =
      sentences.length > 0
        ? sentences[Math.min(sentences.length - 1, Math.floor(sceneProgress * sentences.length))]
        : scene.narration;

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 23px ${fontFamily}`;
    const capLines = wrapTextLines(ctx, activeSentence, width - 150, 2);
    const centerY = captionY + captionH / 2;
    if (capLines.length === 1) {
      ctx.fillText(capLines[0], width / 2, centerY);
    } else if (capLines.length >= 2) {
      ctx.fillText(capLines[0], width / 2, centerY - 17);
      ctx.fillText(capLines[1], width / 2, centerY + 17);
    }
  }

  // 5. Thin Bottom Progress Bar
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.fillRect(0, height - 8, width, 8);
  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, height - 8, width * Math.min(1, Math.max(0, overallProgress)), 8);
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, ext: c.ext };
      }
    } catch {
      // continue
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export interface RenderVideoOptions {
  content: TlmVideoOverviewContent;
  language: TlmLanguage;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  showCaptions: boolean;
  signal?: AbortSignal;
  onProgress?: (info: { sceneIndex: number; totalScenes: number; percent: number }) => void;
}

export interface RenderVideoResult {
  blob: Blob;
  mimeType: string;
  ext: 'mp4' | 'webm';
}

/**
 * Renders the full NotebookLM-style animated video on an offscreen 1280×720 canvas,
 * mixes any synthesized per-scene WAV voiceover audio via Web Audio API, and records
 * a directly playable & downloadable video file (.mp4 or .webm).
 */
export async function renderAndRecordVideo({
  content,
  language,
  apiFetch,
  showCaptions,
  signal,
  onProgress,
}: RenderVideoOptions): Promise<RenderVideoResult> {
  const scenes = content.scenes ?? [];
  if (scenes.length === 0) {
    throw new Error('This video storyboard has no scenes to render.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  // Ensure fonts load cleanly before drawing Indic characters onto canvas
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize video canvas.');

  const AudioCtxCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = AudioCtxCtor ? new AudioCtxCtor() : null;
  const dest = audioCtx ? audioCtx.createMediaStreamDestination() : null;

  // Pre-fetch & decode per-scene voiceover WAV audio when available
  const decodedBuffers: Array<AudioBuffer | null> = [];
  if (audioCtx) {
    for (const sc of scenes) {
      if (signal?.aborted) {
        await audioCtx.close().catch(() => undefined);
        throw new DOMException('Render cancelled', 'AbortError');
      }
      if (!sc.audioUrl) {
        decodedBuffers.push(null);
        continue;
      }
      try {
        const resp = await apiFetch(sc.audioUrl);
        if (!resp.ok) {
          decodedBuffers.push(null);
          continue;
        }
        const arr = await resp.arrayBuffer();
        const buf = await audioCtx.decodeAudioData(arr);
        decodedBuffers.push(buf);
      } catch {
        decodedBuffers.push(null);
      }
    }
  }

  // Compute exact scene durations (use decoded WAV length when available)
  const sceneDurations = scenes.map((sc, idx) => {
    const buf = decodedBuffers[idx];
    if (buf && buf.duration > 0.5) return buf.duration;
    return Math.max(4, sc.audioDurationSec || sc.durationSec || 12);
  });
  const totalDurationSec = sceneDurations.reduce((a, b) => a + b, 0);

  // Build combined video + audio stream
  const canvasStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (dest) {
    combinedTracks.push(...dest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const { mimeType, ext } = pickSupportedRecorderMime();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || `video/${ext}` }));
    };
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => undefined);
  }

  // Schedule all voiceover buffers tightly on the Web Audio clock
  const startAudioTime = audioCtx ? audioCtx.currentTime + 0.08 : 0;
  let offsetSec = 0;
  const scheduledSources: AudioBufferSourceNode[] = [];
  if (audioCtx && dest) {
    decodedBuffers.forEach((buf, idx) => {
      if (buf) {
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
        src.start(startAudioTime + offsetSec);
        scheduledSources.push(src);
      }
      offsetSec += sceneDurations[idx];
    });
  }

  // Precompute cumulative scene starts
  const sceneStarts: number[] = [];
  let running = 0;
  for (const d of sceneDurations) {
    sceneStarts.push(running);
    running += d;
  }

  const startWallMs = performance.now();
  recorder.start(250);

  let aborted = false;
  await new Promise<void>((resolve) => {
    const tick = () => {
      if (signal?.aborted) {
        aborted = true;
        resolve();
        return;
      }
      const elapsedSec = Math.max(0, (performance.now() - startWallMs) / 1000);
      let activeIdx = sceneDurations.length - 1;
      for (let i = 0; i < sceneDurations.length; i += 1) {
        if (elapsedSec < sceneStarts[i] + sceneDurations[i]) {
          activeIdx = i;
          break;
        }
      }
      const localElapsed = Math.max(0, elapsedSec - sceneStarts[activeIdx]);
      const sceneProgress = Math.min(1, localElapsed / sceneDurations[activeIdx]);
      const overallProgress = Math.min(1, elapsedSec / totalDurationSec);

      drawVideoFrame({
        ctx,
        width,
        height,
        content,
        language,
        sceneIndex: activeIdx,
        sceneProgress,
        overallProgress,
        totalTimeSec: elapsedSec,
        showCaptions,
      });

      if (onProgress) {
        onProgress({
          sceneIndex: activeIdx,
          totalScenes: scenes.length,
          percent: Math.round(overallProgress * 100),
        });
      }

      if (elapsedSec >= totalDurationSec) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // Cleanly stop audio sources and recorder
  scheduledSources.forEach((src) => {
    try {
      src.stop();
    } catch {
      // ignore
    }
  });
  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  const blob = await stopPromise;
  canvasStream.getTracks().forEach((t) => t.stop());
  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
  }

  if (aborted) {
    throw new DOMException('Render cancelled', 'AbortError');
  }
  return { blob, mimeType: mimeType || `video/${ext}`, ext };
}
