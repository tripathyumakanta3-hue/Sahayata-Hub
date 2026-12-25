import type { Express, NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, '..', 'data', 'registration-uploads');
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 MB safety cap (clients compress to ~80-350 KB)

export interface DetectedImageSignature {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  ext: '.jpg' | '.png' | '.webp' | '.gif';
}

/**
 * Inspects leading magic bytes of an uploaded buffer to verify it is a genuine raster image
 * (JPEG, PNG, WebP, or GIF) rather than trusting client-supplied MIME types or extensions.
 */
export function detectVerifiedImageSignature(buffer: Buffer): DetectedImageSignature | null {
  if (!buffer || buffer.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: '.png' };
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { mimeType: 'image/gif', ext: '.gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: '.webp' };
  }

  return null;
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
    fields: 32,
  },
});

/**
 * Reusable Express middleware that accepts multipart/form-data uploads with a single image
 * under common field names (`photo`, `image`, or `file`) and returns clean JSON errors.
 */
export function optionalSingleImageMultipartMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }

  const handler = memoryUpload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]);

  handler(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          ok: false,
          error: 'Uploaded image exceeds the 6 MB limit. Please try a smaller photo.',
        });
        return;
      }
      res.status(400).json({
        ok: false,
        error: `Invalid multipart upload: ${err.message}`,
      });
      return;
    }
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse multipart image upload.',
    });
  });
}

export function extractUploadedImageFile(req: Request): Express.Multer.File | null {
  if (req.file) return req.file;
  const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
  if (!filesMap) return null;
  return filesMap.photo?.[0] || filesMap.image?.[0] || filesMap.file?.[0] || null;
}

function isValidRegistrationImageId(id: string): boolean {
  return /^reg_[a-z0-9]{4,16}_[a-f0-9]{12}$/.test(id);
}

export function registerRegistrationUploadRoutes(app: Express): void {
  // 1. Accept compressed multipart/form-data image uploads for registration forms
  app.post(
    '/api/uploads/registration-image',
    optionalSingleImageMultipartMiddleware,
    async (req: Request, res: Response) => {
      try {
        const uploadedFile = extractUploadedImageFile(req);
        if (!uploadedFile || !uploadedFile.buffer || uploadedFile.buffer.byteLength === 0) {
          return res.status(400).json({
            ok: false,
            error: 'No image file found in multipart form-data payload.',
          });
        }

        if (uploadedFile.buffer.byteLength > MAX_UPLOAD_BYTES) {
          return res.status(413).json({
            ok: false,
            error: 'Image file exceeds the 6 MB maximum size.',
          });
        }

        const detected = detectVerifiedImageSignature(uploadedFile.buffer);
        if (!detected) {
          return res.status(400).json({
            ok: false,
            error:
              'Unsupported or invalid image data. Please upload a valid JPEG, PNG, WebP, or GIF image.',
          });
        }

        await fs.mkdir(UPLOADS_DIR, { recursive: true });
        const imageId = `reg_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
        const fileName = `${imageId}${detected.ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, fileName);

        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          return res.status(400).json({ ok: false, error: 'Invalid upload storage path.' });
        }

        await fs.writeFile(targetPath, uploadedFile.buffer);

        return res.status(201).json({
          ok: true,
          imageId,
          imageUrl: `/api/uploads/registration-image/${imageId}`,
          mimeType: detected.mimeType,
          sizeBytes: uploadedFile.buffer.byteLength,
        });
      } catch (err) {
        console.error('[RegistrationUploads] Failed to store registration image:', err);
        return res.status(500).json({
          ok: false,
          error: 'Could not save uploaded registration image.',
        });
      }
    }
  );

  // 2. Serve stored registration images safely with strict confinement & security headers
  app.get('/api/uploads/registration-image/:imageId', async (req: Request, res: Response) => {
    const rawId = typeof req.params.imageId === 'string' ? req.params.imageId.trim() : '';
    if (!isValidRegistrationImageId(rawId)) {
      return res.status(400).json({ error: 'Invalid image ID.' });
    }

    const candidates: Array<{ ext: string; mime: string }> = [
      { ext: '.jpg', mime: 'image/jpeg' },
      { ext: '.png', mime: 'image/png' },
      { ext: '.webp', mime: 'image/webp' },
      { ext: '.gif', mime: 'image/gif' },
    ];

    for (const candidate of candidates) {
      const targetPath = path.resolve(UPLOADS_DIR, `${rawId}${candidate.ext}`);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid storage path.' });
      }
      try {
        const data = await fs.readFile(targetPath);
        res.setHeader('Content-Type', candidate.mime);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        res.setHeader('Cache-Control', 'private, max-age=86400');
        return res.send(data);
      } catch {
        // Try next extension
      }
    }

    return res.status(404).json({ error: 'Registration image not found.' });
  });
}
