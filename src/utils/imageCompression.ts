export const MAX_UPLOAD_IMAGE_WIDTH = 800;
export const UPLOAD_JPEG_QUALITY = 0.7;
export const DOUBT_SOLVER_MAX_WIDTH = 800;
export const DOUBT_SOLVER_JPEG_QUALITY = 0.75;

const IMAGE_FILE_EXTENSION_RE =
  /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|jfif|svg|tiff?|ico)$/i;

/**
 * Checks whether a File or Blob is an image, handling mobile browsers that occasionally
 * omit `file.type` for HEIC/WebP/camera captures by falling back to filename extension.
 */
export function isImageFile(file: File | Blob): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  if ('name' in file && typeof file.name === 'string') {
    if ((!mime || mime === 'application/octet-stream') && IMAGE_FILE_EXTENSION_RE.test(file.name)) {
      return true;
    }
  }
  return false;
}

function sanitizeBaseName(rawName: string | undefined, fallbackPrefix: string): string {
  const base = (rawName || fallbackPrefix)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return base || fallbackPrefix;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode compressed image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          resolve(new Blob([bytes], { type: 'image/jpeg' }));
        } catch {
          reject(new Error('Failed to export compressed JPEG blob.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

async function decodeFileToDrawable(
  file: Blob
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      } as ImageBitmapOptions);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Fall back to HTMLImageElement decoding below (e.g., SVG or unsupported bitmap option)
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image file.'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: Math.max(1, img.naturalWidth || img.width),
      height: Math.max(1, img.naturalHeight || img.height),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export interface CompressedUploadImage {
  file: File;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  originalKb: number;
  compressedKb: number;
  savedPercent: number;
  mimeType: 'image/jpeg';
}

export interface CompressImageFileOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxBytes?: number;
  fileNamePrefix?: string;
}

/**
 * Resizes and compresses ANY browser-decodable image file client-side (respecting EXIF
 * orientation and bounding both width & height) into a compact JPEG `File` (for
 * multipart/form-data submission) and matching `dataUrl` (for instant preview & offline use).
 * Automatically lowers JPEG quality in steps if needed to keep payload under `maxBytes`
 * and avoid upload timeouts.
 */
export async function compressImageFile(
  file: File | Blob,
  options?: CompressImageFileOptions
): Promise<CompressedUploadImage> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image file.');
  }

  const maxWidth = Math.max(160, options?.maxWidth ?? 1024);
  const maxHeight = Math.max(160, options?.maxHeight ?? maxWidth);
  const initialQuality = Math.min(0.92, Math.max(0.45, options?.quality ?? 0.8));
  const maxBytes = Math.max(40 * 1024, options?.maxBytes ?? 320 * 1024);
  const fileNamePrefix = options?.fileNamePrefix ?? 'photo';
  const originalBytes = Math.max(1, file.size || 1);

  const decoded = await decodeFileToDrawable(file);
  try {
    const scale = Math.min(1, maxWidth / decoded.width, maxHeight / decoded.height);
    let targetW = Math.max(1, Math.round(decoded.width * scale));
    let targetH = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for image compression.');
    }

    const renderToCanvas = (w: number, h: number) => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(decoded.source, 0, 0, w, h);
    };

    renderToCanvas(targetW, targetH);

    const qualitySteps = [initialQuality, Math.min(initialQuality, 0.7), 0.58, 0.46];
    let blob = await canvasToJpegBlob(canvas, qualitySteps[0]);

    for (let i = 1; i < qualitySteps.length && blob.size > maxBytes; i++) {
      blob = await canvasToJpegBlob(canvas, qualitySteps[i]);
    }

    // If still above maxBytes (e.g. ultra-detailed texture), scale down dimensions once more
    if (blob.size > maxBytes && Math.max(targetW, targetH) > 640) {
      const shrink = 0.72;
      targetW = Math.max(160, Math.round(targetW * shrink));
      targetH = Math.max(160, Math.round(targetH * shrink));
      renderToCanvas(targetW, targetH);
      blob = await canvasToJpegBlob(canvas, 0.62);
    }

    const rawName = 'name' in file && typeof file.name === 'string' ? file.name : undefined;
    const safeFileName = `${sanitizeBaseName(rawName, fileNamePrefix)}.jpg`;
    const compressedFile = new File([blob], safeFileName, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
    const dataUrl = await blobToDataUrl(blob);

    const originalKb = Math.max(1, Math.round(originalBytes / 1024));
    const compressedKb = Math.max(1, Math.round(blob.size / 1024));
    const savedPercent =
      originalBytes > blob.size
        ? Math.max(0, Math.round(((originalBytes - blob.size) / originalBytes) * 100))
        : 0;

    return {
      file: compressedFile,
      blob,
      dataUrl,
      width: targetW,
      height: targetH,
      originalBytes,
      compressedBytes: blob.size,
      originalKb,
      compressedKb,
      savedPercent,
      mimeType: 'image/jpeg',
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Converts a canvas/camera data URL into a compressed `File` + `dataUrl` bundle suitable
 * for `multipart/form-data` form submissions.
 */
export async function compressDataUrlToFile(
  dataUrl: string,
  options?: CompressImageFileOptions & { fileName?: string }
): Promise<CompressedUploadImage> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error('Invalid image data URL.');
  }
  const resp = await fetch(dataUrl);
  const rawBlob = await resp.blob();
  const namedFile = new File(
    [rawBlob],
    options?.fileName || `${options?.fileNamePrefix || 'capture'}.jpg`,
    { type: rawBlob.type || 'image/jpeg' }
  );
  return compressImageFile(namedFile, options);
}

/**
 * Validates that image data is properly compressed and bound to a registration or
 * submission payload before sending.
 */
export function validateBoundImagePayload(
  payload: {
    file?: File | Blob | null;
    dataUrl?: string | null;
    uploadedUrl?: string | null;
  },
  options?: { required?: boolean; maxBytes?: number }
): { valid: boolean; error?: string } {
  const required = options?.required ?? false;
  const maxBytes = options?.maxBytes ?? 5 * 1024 * 1024;
  const hasFile = Boolean(payload.file && payload.file.size > 0);
  const cleanDataUrl = typeof payload.dataUrl === 'string' ? payload.dataUrl.trim() : '';
  const hasDataUrl = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{24,}$/i.test(cleanDataUrl);
  const cleanUrl = typeof payload.uploadedUrl === 'string' ? payload.uploadedUrl.trim() : '';
  const hasUploadedUrl =
    cleanUrl.startsWith('/api/') ||
    cleanUrl.startsWith('https://') ||
    cleanUrl.startsWith('http://');

  if (required && !hasFile && !hasDataUrl && !hasUploadedUrl) {
    return {
      valid: false,
      error: 'Please attach a valid photo before submitting the form.',
    };
  }

  if (payload.file) {
    if (payload.file.size <= 0) {
      return { valid: false, error: 'Selected image file is empty. Please pick another photo.' };
    }
    if (payload.file.size > maxBytes) {
      return {
        valid: false,
        error: 'Compressed image exceeds maximum upload size. Please try a smaller photo.',
      };
    }
    if (!isImageFile(payload.file)) {
      return { valid: false, error: 'Attached file is not a supported image.' };
    }
  }

  if (cleanDataUrl && !hasDataUrl) {
    return {
      valid: false,
      error: 'Image data failed to bind properly. Please re-select the photo.',
    };
  }

  return { valid: true };
}

export interface MultipartImageUploadResult {
  ok: boolean;
  imageId?: string;
  imageUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  error?: string;
}

/**
 * Uploads a compressed image `File`/`Blob` using `multipart/form-data` (`FormData`).
 * Intentionally omits a manual `Content-Type` header so the browser injects the proper
 * multipart boundary automatically.
 */
export async function uploadRegistrationImageMultipart(
  file: File | Blob,
  options?: { context?: string; fieldName?: string; timeoutMs?: number }
): Promise<MultipartImageUploadResult> {
  const validation = validateBoundImagePayload({ file }, { required: true });
  if (!validation.valid) {
    return { ok: false, error: validation.error || 'Invalid image payload.' };
  }

  const formData = new FormData();
  const fieldName = options?.fieldName || 'photo';
  const fileName =
    'name' in file && typeof file.name === 'string' && file.name.trim()
      ? file.name.trim()
      : `${options?.context || 'registration'}_${Date.now()}.jpg`;
  formData.append(fieldName, file, fileName);
  if (options?.context) {
    formData.append('context', options.context);
  }

  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 15000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch('/api/uploads/registration-image', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    const data = (await resp.json().catch(() => ({}))) as MultipartImageUploadResult;
    if (!resp.ok || !data.ok || !data.imageUrl) {
      return {
        ok: false,
        error: data.error || `Upload failed (HTTP ${resp.status}).`,
      };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Image upload timed out. Saved compressed photo locally.'
          : 'Network unavailable; using compressed photo locally.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Draws an HTMLImageElement or HTMLVideoElement onto an offscreen canvas scaled
 * proportionally to at most `maxWidth` (and optional `maxHeight`) pixels and returns a JPEG data URL.
 */
export function compressMediaElementToJpeg(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = MAX_UPLOAD_IMAGE_WIDTH,
  quality = UPLOAD_JPEG_QUALITY,
  maxHeight?: number
): string {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const scaleW = safeW > maxWidth ? maxWidth / safeW : 1;
  const scaleH = maxHeight && safeH > maxHeight ? maxHeight / safeH : 1;
  const scale = Math.min(scaleW, scaleH);

  const targetWidth = Math.max(1, Math.round(safeW * scale));
  const targetHeight = Math.max(1, Math.round(safeH * scale));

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
  if (!isImageFile(file)) {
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

  const compressed = await compressImageFile(file, {
    maxWidth,
    maxHeight: Math.round(maxWidth * 1.5),
    quality,
    maxBytes: 420 * 1024,
  });
  return compressed.dataUrl;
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
