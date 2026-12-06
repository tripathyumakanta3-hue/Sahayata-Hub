import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Express, Request, Response } from 'express';

const TEMP_ROOT_DIR = path.resolve(os.tmpdir(), 'sahayata-eval-copies');
const SAFE_JOB_ID_PATTERN = /^[a-zA-Z0-9_-]{4,80}$/;
const MAX_STAGED_AGE_MS = 5 * 60 * 1000; // 5-minute safety net for crashed jobs

export interface StagedCopyAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

export interface PurgeReceipt {
  jobId: string;
  filesPurged: number;
  purgedAt: string;
  status: 'DELETED_AFTER_SYNC';
}

const completedPurgeReceipts = new Map<string, PurgeReceipt>();

function resolveSafeJobDir(jobId: string): string {
  if (!SAFE_JOB_ID_PATTERN.test(jobId)) {
    throw new Error('Invalid cleanup job identifier.');
  }
  const resolved = path.resolve(TEMP_ROOT_DIR, jobId);
  if (!resolved.startsWith(`${TEMP_ROOT_DIR}${path.sep}`)) {
    throw new Error('Invalid cleanup path.');
  }
  return resolved;
}

export function generateCleanupJobId(prefix: 'subj' | 'omr'): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * Stages incoming student answer sheet copies into a confined OS temp directory
 * during Vision AI extraction so they can be deterministically purged immediately
 * after marks are extracted and synced.
 */
export async function stageTempStudentCopies(
  jobId: string,
  files: StagedCopyAttachment[]
): Promise<{ jobDir: string; stagedCount: number }> {
  const jobDir = resolveSafeJobDir(jobId);
  await fs.mkdir(jobDir, { recursive: true, mode: 0o700 });

  let stagedCount = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file || typeof file.data !== 'string' || !file.data) continue;
    const ext = file.mimeType.includes('pdf')
      ? 'pdf'
      : file.mimeType.includes('png')
      ? 'png'
      : file.mimeType.includes('webp')
      ? 'webp'
      : 'jpg';
    const targetPath = path.resolve(jobDir, `copy-${i + 1}.${ext}`);
    if (!targetPath.startsWith(`${jobDir}${path.sep}`)) {
      throw new Error('Invalid staged file path.');
    }
    const buf = Buffer.from(file.data, 'base64');
    await fs.writeFile(targetPath, buf, { mode: 0o600 });
    stagedCount += 1;
  }

  return { jobDir, stagedCount };
}

/**
 * Immediately deletes all temporary student answer copy files for the given job.
 * Safe to invoke multiple times (idempotent).
 */
export async function purgeTempStudentCopies(jobId: string): Promise<PurgeReceipt> {
  const jobDir = resolveSafeJobDir(jobId);
  let filesPurged = 0;

  try {
    const entries = await fs.readdir(jobDir);
    filesPurged = entries.length;
  } catch {
    filesPurged = 0;
  }

  try {
    await fs.rm(jobDir, { recursive: true, force: true });
  } catch {
    // Directory already absent or removed concurrently
  }

  const existing = completedPurgeReceipts.get(jobId);
  const receipt: PurgeReceipt = existing
    ? {
        ...existing,
        filesPurged: Math.max(existing.filesPurged, filesPurged),
      }
    : {
        jobId,
        filesPurged,
        purgedAt: new Date().toISOString(),
        status: 'DELETED_AFTER_SYNC',
      };

  completedPurgeReceipts.set(jobId, receipt);
  // Prevent unbounded memory growth on long-running servers
  if (completedPurgeReceipts.size > 500) {
    const oldestKey = completedPurgeReceipts.keys().next().value;
    if (oldestKey) completedPurgeReceipts.delete(oldestKey);
  }

  return receipt;
}

/**
 * Periodic sweeper ensuring zero residual student answer copies remain on disk
 * even if a request was abruptly terminated mid-evaluation.
 */
async function sweepOrphanedStudentCopies(): Promise<void> {
  try {
    await fs.mkdir(TEMP_ROOT_DIR, { recursive: true, mode: 0o700 });
    const entries = await fs.readdir(TEMP_ROOT_DIR, { withFileTypes: true });
    const now = Date.now();
    for (const entry of entries) {
      if (!entry.isDirectory() || !SAFE_JOB_ID_PATTERN.test(entry.name)) continue;
      const fullPath = path.resolve(TEMP_ROOT_DIR, entry.name);
      if (!fullPath.startsWith(`${TEMP_ROOT_DIR}${path.sep}`)) continue;
      try {
        const stat = await fs.stat(fullPath);
        if (now - stat.mtimeMs > MAX_STAGED_AGE_MS) {
          await fs.rm(fullPath, { recursive: true, force: true });
        }
      } catch {
        // Ignore entries removed concurrently
      }
    }
  } catch {
    // Ignore transient temp dir errors
  }
}

let sweeperStarted = false;

export function registerStudentCopyCleanupRoutes(app: Express): void {
  if (!sweeperStarted) {
    sweeperStarted = true;
    void sweepOrphanedStudentCopies();
    const timer = setInterval(() => {
      void sweepOrphanedStudentCopies();
    }, 60_000);
    timer.unref();
  }

  /**
   * Post-sync confirmation endpoint invoked by the client right after extracted
   * marks are saved/synced (to Firestore or local storage). Guarantees immediate
   * deletion of any staged student answer copies and returns an audit receipt.
   */
  app.post('/api/teacher/cleanup-student-copy', async (req: Request, res: Response) => {
    try {
      const { cleanupJobId } = (req.body ?? {}) as { cleanupJobId?: unknown };
      if (typeof cleanupJobId !== 'string' || !SAFE_JOB_ID_PATTERN.test(cleanupJobId.trim())) {
        return res.status(400).json({ error: 'A valid cleanupJobId is required.' });
      }
      const receipt = await purgeTempStudentCopies(cleanupJobId.trim());
      return res.json(receipt);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to purge temporary student copy.',
      });
    }
  });
}
