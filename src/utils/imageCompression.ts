export const MAX_UPLOAD_IMAGE_WIDTH = 800;
export const UPLOAD_JPEG_QUALITY = 0.7;
export const DOUBT_SOLVER_MAX_WIDTH = 800;
export const DOUBT_SOLVER_JPEG_QUALITY = 0.75;

/**
 * Draws an HTMLImageElement or HTMLVideoElement onto an offscreen canvas scaled
 * proportionally to at most `maxWidth` pixels wide and returns a JPEG data URL.
 */
export function compressMediaElementToJpeg(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = MAX_UPLOAD_IMAGE_WIDTH,
  quality = UPLOAD_JPEG_QUALITY
): string {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const scale = safeW > maxWidth ? maxWidth / safeW : 1;

  const targetWidth = Math.round(safeW * scale);
  const targetHeight = Math.round(safeH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for image compression.');
  }

  // Fill white background before JPEG encoding so transparent PNGs stay clean and readable
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses any uploaded image File or Blob to a JPEG data URL with max width 800px
 * and quality 0.7 for fast 2-3s multimodal AI uploads. Non-image files (e.g. PDF, TXT)
 * are returned untouched as standard data URLs.
 */
export async function compressFileForUpload(
  file: File | Blob,
  maxWidth = MAX_UPLOAD_IMAGE_WIDTH,
  quality = UPLOAD_JPEG_QUALITY
): Promise<string> {
  const isImage = file.type.startsWith('image/');
  if (!isImage) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read file.'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('Failed to decode image for compression.'));
      imageEl.src = objectUrl;
    });

    return compressMediaElementToJpeg(
      img,
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxWidth,
      quality
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  payloadKb: number;
  originalKb: number;
  savedPercent: number;
}

/**
 * Guarantees an existing image data URL is resized to at most `maxWidth` (default 800px)
 * and JPEG-encoded at `quality` (default 0.75), returning size metadata for fast AI calls.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  maxWidth = DOUBT_SOLVER_MAX_WIDTH,
  quality = DOUBT_SOLVER_JPEG_QUALITY
): Promise<CompressedImageResult> {
  const originalKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));

  if (!dataUrl.startsWith('data:image/')) {
    return {
      dataUrl,
      width: 0,
      height: 0,
      payloadKb: originalKb,
      originalKb,
      savedPercent: 0,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image for compression.'));
    el.src = dataUrl;
  });

  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const targetWidth = Math.round(srcW * scale);
  const targetHeight = Math.round(srcH * scale);

  const compressed = compressMediaElementToJpeg(img, srcW, srcH, maxWidth, quality);
  const payloadKb = Math.max(1, Math.round((compressed.length * 0.75) / 1024));
  const savedPercent =
    originalKb > payloadKb ? Math.round(((originalKb - payloadKb) / originalKb) * 100) : 0;

  return {
    dataUrl: compressed,
    width: targetWidth,
    height: targetHeight,
    payloadKb,
    originalKb,
    savedPercent,
  };
}

export const OMR_FAST_MAX_WIDTH = 860;
export const OMR_FAST_JPEG_QUALITY = 0.68;

/**
 * Compresses an OMR sheet data URL for fast Gemini Vision scanning:
 * - Only trims outer header/footer dead space when `alreadyDeskewed` is true (using exact fiducial bounds),
 *   preventing raw handheld photos from having top/bottom questions accidentally sliced off.
 * - Converts to high-contrast grayscale so darkened pen bubbles pop starkly while keeping payload compact.
 */
export async function compressOmrImageForFastScan(
  dataUrl: string,
  options?: {
    focusBubbleGrid?: boolean;
    alreadyDeskewed?: boolean;
    maxWidth?: number;
    quality?: number;
  }
): Promise<{ compressedDataUrl: string; payloadKb: number; width: number; height: number }> {
  const focusBubbleGrid = options?.focusBubbleGrid ?? true;
  const alreadyDeskewed = options?.alreadyDeskewed ?? false;
  const maxWidth = options?.maxWidth ?? OMR_FAST_MAX_WIDTH;
  const quality = options?.quality ?? OMR_FAST_JPEG_QUALITY;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode OMR image for compression.'));
    el.src = dataUrl;
  });

  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);

  // Only crop tightly to the bubble grid when the sheet has already been perspective-deskewed
  // onto the canonical fiducial frame; raw photos stay uncropped so no bubbles are lost.
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (focusBubbleGrid && alreadyDeskewed) {
    sx = Math.round(srcW * 0.04);
    sw = Math.round(srcW * 0.92);
    sy = Math.round(srcH * 0.22);
    sh = Math.round(srcH * 0.74);
  }

  const scale = sw > maxWidth ? maxWidth / sw : 1;
  const targetW = Math.max(1, Math.round(sw * scale));
  const targetH = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      compressedDataUrl: dataUrl,
      payloadKb: Math.round((dataUrl.length * 0.75) / 1024),
      width: srcW,
      height: srcH,
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  // High-contrast grayscale enhancement for crisp bubble detection & smaller JPEG payload
  try {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;
    const contrast = 1.24;
    const intercept = 128 * (1 - contrast);
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = Math.max(0, Math.min(255, gray * contrast + intercept));
      d[i] = boosted;
      d[i + 1] = boosted;
      d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback to standard scaled draw if canvas pixels are tainted
  }

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const payloadKb = Math.max(1, Math.round((compressedDataUrl.length * 0.75) / 1024));

  return {
    compressedDataUrl,
    payloadKb,
    width: targetW,
    height: targetH,
  };
}

