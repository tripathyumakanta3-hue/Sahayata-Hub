import * as admin from 'firebase-admin';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions/v2';

admin.initializeApp();

const FIRESTORE_DATABASE_ID =
  'ai-studio-graminsahayakai-aebcf877-a328-47b9-b7d1-910e0b45d389';

async function deleteStoragePrefix(prefix: string): Promise<number> {
  const bucket = admin.storage().bucket();
  try {
    const [files] = await bucket.getFiles({ prefix });
    if (files.length === 0) return 0;
    await Promise.allSettled(files.map((file) => file.delete({ ignoreNotFound: true })));
    return files.length;
  } catch (err) {
    logger.warn('Storage prefix cleanup skipped or bucket empty', {
      prefix,
      message: err instanceof Error ? err.message : String(err),
    });
    return 0;
  }
}

/**
 * Automatically deletes evaluated Subjective student answer sheet copies from
 * Cloud Storage immediately after the extracted marks document is created and
 * synced in Firestore.
 */
export const cleanupSubjectiveAnswerCopyOnSync = onDocumentCreated(
  {
    document: 'teachers/{teacherId}/subjectiveEvaluations/{evalId}',
    database: FIRESTORE_DATABASE_ID,
    region: 'us-central1',
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const { teacherId, evalId } = event.params;
    const data = snapshot.data() as {
      cleanupJobId?: string;
      answerCopyPurgedAt?: string;
    };

    const prefixes = new Set<string>([
      `student-answer-copies/${teacherId}/${evalId}/`,
    ]);
    if (typeof data.cleanupJobId === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(data.cleanupJobId)) {
      prefixes.add(`student-answer-copies/${teacherId}/${data.cleanupJobId}/`);
    }

    let deletedCount = 0;
    for (const prefix of prefixes) {
      deletedCount += await deleteStoragePrefix(prefix);
    }

    const purgedAt = new Date().toISOString();
    await snapshot.ref.set(
      {
        answerCopyPurgedAt: data.answerCopyPurgedAt || purgedAt,
      },
      { merge: true }
    );

    logger.info('Auto-deleted subjective student answer copies after mark sync', {
      teacherId,
      evalId,
      deletedCount,
      purgedAt,
    });
  }
);

/**
 * Automatically deletes evaluated OMR student answer sheet copies from Cloud
 * Storage immediately after OMR marks are created and synced in Firestore.
 */
export const cleanupOmrAnswerCopyOnSync = onDocumentCreated(
  {
    document: 'teachers/{teacherId}/omrResults/{resultId}',
    database: FIRESTORE_DATABASE_ID,
    region: 'us-central1',
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const { teacherId, resultId } = event.params;
    const deletedCount = await deleteStoragePrefix(
      `omr-answer-copies/${teacherId}/${resultId}/`
    );

    logger.info('Auto-deleted OMR student answer copies after mark sync', {
      teacherId,
      resultId,
      deletedCount,
      purgedAt: new Date().toISOString(),
    });
  }
);
