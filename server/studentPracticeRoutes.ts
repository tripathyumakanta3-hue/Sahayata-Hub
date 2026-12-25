import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  formatGeminiError,
  generateContentWithFallback,
  getLanguageDirective,
  parseJsonSafe,
  stripDataUrlPrefix,
  Type,
  type AppLanguage,
} from './gemini.ts';
import {
  getSheetAiContextBlock,
  getSheetChapterSummaries,
} from './googleSheetCms.ts';

async function getStrictCmsPracticeSource(params: {
  className?: string;
  subject?: string;
  chapterName?: string;
  query?: string;
  topicFocus?: string[];
  maxChunks?: number;
  includePyqs?: boolean;
}) {
  const cms = await getSheetAiContextBlock({
    className: params.className,
    subject: params.subject,
    chapter: params.chapterName,
    topic: params.query || params.topicFocus?.[0],
    role: 'student',
  });
  const hasResources = cms.sources.length > 0;
  return {
    found: true,
    contextBlock: hasResources
      ? cms.contextBlock
      : `CURRICULUM SCOPE: ${params.className || 'Class'} — ${params.subject || 'Subject'} — Chapter: ${params.chapterName || 'Chapter'}.`,
    chunks: cms.sources.map((s) => ({
      className: s.className || params.className || '',
      subject: s.subject || params.subject || '',
      chapterName: s.chapter || params.chapterName || '',
      topic: s.title,
      pageHint: s.url || s.type,
      documentType: 'textbook' as const,
    })),
    pyqs: [] as Array<{ id: string }>,
    pyqCount: 0,
    matchedChapters: Array.from(
      new Set(cms.sources.map((s) => s.chapter).filter(Boolean))
    ),
    availableTopics: Array.from(
      new Set(cms.sources.map((s) => s.title).filter(Boolean))
    ),
  };
}
import { requireAuth, requireRole } from './rbacAuth.ts';
import {
  generateCleanupJobId,
  purgeTempStudentCopies,
  stageTempStudentCopies,
} from './studentCopyCleanup.ts';

const PRACTICE_TEXT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-4-hydrogen'] as const;
const PRACTICE_VISION_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'application/pdf',
]);

const MAX_UPLOAD_FILES = 6;
const MAX_BASE64_CHARS = 8_000_000;
const MAX_OBJECTIVE_QUESTIONS = 50;
const OBJECTIVE_BATCH_SIZE = 18;
const MIN_SUBJECTIVE_MARKS = 4;
const MAX_SUBJECTIVE_MARKS = 25;

const SUBMISSIONS_STORE_PATH = path.resolve(process.cwd(), 'data', 'practice_teacher_submissions.json');

interface UploadedAnswerFile {
  dataUrl: string;
  name?: string;
}

interface PracticeCitation {
  className: string;
  subject: string;
  chapterName: string;
  topic: string;
  pageHint: string;
  documentType: 'textbook' | 'pyq';
}

interface ObjectiveQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  topicTag: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  vaultCitation: PracticeCitation;
}

interface SubjectiveRubricPoint {
  point: string;
  marks: number;
}

interface SubjectiveQuestion {
  id: string;
  questionNo: string;
  question: string;
  marks: number;
  questionType: 'Short Answer' | 'Long Answer' | 'Analytical';
  topicTag: string;
  expectedLength: string;
  modelAnswer: string;
  markingRubric: SubjectiveRubricPoint[];
  vaultCitation: PracticeCitation;
}

export interface TeacherPracticeSubmission {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  teacherId?: string;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  paperTitle: string;
  totalMarks: number;
  durationMinutes: number;
  elapsedSeconds: number;
  lang: AppLanguage;
  questions: Array<{
    questionId: string;
    questionNo: string;
    question: string;
    marks: number;
    studentTypedAnswer: string;
    modelAnswer: string;
  }>;
  attachmentNames: string[];
  attachmentPreviews: string[]; // Small compressed preview dataUrls capped for teacher review
  aiScore?: number;
  aiPercentage?: number;
  aiSummary?: string;
  status: 'pending_teacher' | 'evaluated';
  teacherAwardedMarks?: number;
  teacherFeedback?: string;
  teacherReviewedBy?: string;
  submittedAt: string;
  reviewedAt?: string;
}

type DetectedScript = 'Odia' | 'Hindi' | 'English';

function normalizeLang(raw: unknown): AppLanguage {
  if (raw === 'or' || raw === 'hi' || raw === 'en') return raw;
  return 'en';
}

function normalizeMimeType(rawMime: string, fileName?: string): string {
  const mime = (rawMime || '').trim().toLowerCase();
  if (mime === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_MIME_TYPES.has(mime)) return mime;
  const lowerName = (fileName || '').toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.heic')) return 'image/heic';
  if (lowerName.endsWith('.heif')) return 'image/heif';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  return mime || 'image/jpeg';
}

function computeGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function detectScript(raw: unknown, sample: string): DetectedScript {
  if (typeof raw === 'string') {
    const l = raw.toLowerCase();
    if (l.includes('odia') || l.includes('oriya') || l.includes('ଓଡ଼ିଆ')) return 'Odia';
    if (l.includes('hindi') || l.includes('devanagari') || l.includes('हिन्दी')) return 'Hindi';
    if (l.includes('english')) return 'English';
  }
  if (/[\u0B00-\u0B7F]/.test(sample)) return 'Odia';
  if (/[\u0900-\u097F]/.test(sample)) return 'Hindi';
  return 'English';
}

function sanitizeMarksAllocation(
  count: number,
  requestedTotalMarks: number,
  questionItems: Array<{ marks?: number }>
): number[] {
  const safeCount = Math.max(1, count);
  const safeTotal = Math.max(
    MIN_SUBJECTIVE_MARKS,
    Math.min(MAX_SUBJECTIVE_MARKS, Math.round(requestedTotalMarks || 10))
  );
  const raw = questionItems.map((q) => Math.max(1, Math.round(Number(q.marks) || 1)));
  const sumRaw = raw.reduce((a, b) => a + b, 0);
  if (sumRaw === safeTotal && raw.length === safeCount) {
    return raw;
  }
  const base = Math.floor(safeTotal / safeCount);
  let remainder = safeTotal - base * safeCount;
  return Array.from({ length: safeCount }, () => {
    if (remainder > 0) {
      remainder -= 1;
      return base + 1;
    }
    return Math.max(1, base);
  });
}

function buildVaultEmptyPayload(
  className?: string,
  subject?: string,
  chapterName?: string,
  topicName?: string
) {
  const target = [className, subject, chapterName, topicName].filter(Boolean).join(' · ');
  return {
    vaultEmpty: true,
    error: target
      ? `No Google Sheet CMS resources linked yet for ${target}. Add this chapter in Developer Mode → Google Sheet CMS.`
      : 'No chapters are linked in the Google Sheet CMS yet. Paste a public Google Sheet URL in Developer Mode → Google Sheet CMS.',
  };
}

function validateHierarchy(
  className: string,
  subject: string,
  chapterName: string,
  topicName: string
): string | null {
  if (!className) return 'Please select a Class synced from the Google Sheet CMS.';
  if (!subject) return 'Subject selection is mandatory. Please select an indexed Subject.';
  if (!chapterName) return 'Chapter selection is mandatory. Please select an indexed Chapter.';
  if (!topicName) return 'Topic selection is mandatory. Please select an indexed Topic.';
  return null;
}

async function readSubmissionsStore(): Promise<TeacherPracticeSubmission[]> {
  try {
    const raw = await fs.readFile(SUBMISSIONS_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as TeacherPracticeSubmission[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeSubmissionsStore(items: TeacherPracticeSubmission[]): Promise<void> {
  await fs.mkdir(path.dirname(SUBMISSIONS_STORE_PATH), { recursive: true });
  await fs.writeFile(SUBMISSIONS_STORE_PATH, JSON.stringify(items.slice(0, 300), null, 2), 'utf-8');
}

function getRequestIdentity(req: Request): {
  schoolId: string;
  role: string;
  userId: string;
  displayName: string;
} {
  const auth = (req as Request & {
    authUser?: {
      schoolId?: string;
      role?: string;
      uid?: string;
      userCode?: string;
      displayName?: string;
    };
  }).authUser;
  const headerSchool = String(req.headers['x-school-id'] ?? '').trim();
  const schoolId = auth?.schoolId || headerSchool || 'default-school';
  const role = String(auth?.role || 'student').toLowerCase();
  const userId = auth?.userCode || auth?.uid || 'guest';
  const displayName = auth?.displayName || 'Student';
  return { schoolId, role, userId, displayName };
}

async function generateObjectiveBatch(params: {
  batchCount: number;
  batchIndex: number;
  totalRequested: number;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  difficulty: string;
  lang: AppLanguage;
  focusTopics: string[];
  contextBlock: string;
  fallbackChunk: {
    className: string;
    subject: string;
    chapterName: string;
    topic: string;
    pageHint: string;
  };
  existingStems: string[];
}): Promise<ObjectiveQuestion[]> {
  const difficultyDirective =
    params.difficulty === 'Mixed'
      ? 'Mix Easy (35%), Medium (45%), and Hard (20%) questions.'
      : `Target mainly ${params.difficulty} difficulty level.`;

  const avoidDirective =
    params.existingStems.length > 0
      ? `DO NOT repeat any of these already-generated questions:\n${params.existingStems
          .slice(-24)
          .map((s, i) => `${i + 1}. ${s}`)
          .join('\n')}`
      : '';

  const prompt = [
    `You are an authoritative BSE Odisha Objective Mock Test generator for ${params.className} — ${params.subject} — Chapter: ${params.chapterName} — Topic: ${params.topicName}.`,
    getLanguageDirective(params.lang),
    'STRICT GROUNDING RULE (ZERO HALLUCINATION): Every question, option, correctIndex, explanation, and vaultCitation MUST be derived EXCLUSIVELY from the pre-indexed BSE Odisha textbook vault excerpts and PYQs below.',
    `Generate exactly ${params.batchCount} UNIQUE multiple-choice questions (batch ${params.batchIndex + 1} toward ${params.totalRequested} total). Each MUST have 4 distinct options and exactly 1 correct answer (0-based correctIndex).`,
    difficultyDirective,
    `TOPIC SCOPE MANDATORY: Focus specifically on "${params.topicName}" inside chapter "${params.chapterName}".${
      params.focusTopics.length > 0 ? ` Emphasize sub-concepts: ${params.focusTopics.join(', ')}.` : ''
    }`,
    avoidDirective,
    'Include for every question: question, options (4), correctIndex (0..3), explanation, topicTag, difficulty ("Easy"|"Medium"|"Hard"), vaultCitation.',
    '',
    params.contextBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await generateContentWithFallback(
    {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  topicTag: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  vaultCitation: {
                    type: Type.OBJECT,
                    properties: {
                      className: { type: Type.STRING },
                      subject: { type: Type.STRING },
                      chapterName: { type: Type.STRING },
                      topic: { type: Type.STRING },
                      pageHint: { type: Type.STRING },
                      documentType: { type: Type.STRING },
                    },
                    required: ['chapterName', 'topic', 'pageHint'],
                  },
                },
                required: [
                  'question',
                  'options',
                  'correctIndex',
                  'explanation',
                  'topicTag',
                  'difficulty',
                  'vaultCitation',
                ],
              },
            },
          },
          required: ['questions'],
        },
      },
    },
    PRACTICE_TEXT_MODELS
  );

  const parsed = parseJsonSafe<{ questions?: Array<Record<string, unknown>> }>(
    response.text,
    'Failed to generate objective mock test batch from vault.'
  );

  return (parsed.questions ?? [])
    .map((q, idx): ObjectiveQuestion => {
      const rawOpts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()) : [];
      while (rawOpts.length < 4) rawOpts.push(`Option ${rawOpts.length + 1}`);
      const opts: [string, string, string, string] = [rawOpts[0], rawOpts[1], rawOpts[2], rawOpts[3]];
      const rawIdx = Number(q.correctIndex);
      const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
      const rawDiff = String(q.difficulty ?? 'Medium');
      const diff: 'Easy' | 'Medium' | 'Hard' =
        rawDiff === 'Easy' || rawDiff === 'Hard' ? rawDiff : 'Medium';
      const cit = (q.vaultCitation ?? {}) as Record<string, unknown>;
      return {
        id: `mcq-${Date.now()}-${params.batchIndex}-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        question: String(q.question ?? '').trim(),
        options: opts,
        correctIndex,
        explanation: String(q.explanation ?? '').trim(),
        topicTag: String(q.topicTag ?? params.topicName ?? params.fallbackChunk.topic).trim() || params.topicName,
        difficulty: diff,
        vaultCitation: {
          className: String(cit.className ?? params.fallbackChunk.className),
          subject: String(cit.subject ?? params.fallbackChunk.subject),
          chapterName: String(cit.chapterName ?? params.fallbackChunk.chapterName),
          topic: String(cit.topic ?? params.topicName ?? params.fallbackChunk.topic),
          pageHint: String(cit.pageHint ?? params.fallbackChunk.pageHint),
          documentType: (cit.documentType === 'pyq' ? 'pyq' : 'textbook') as 'pyq' | 'textbook',
        },
      };
    })
    .filter((q) => q.question.length > 0);
}

export function registerStudentPracticeRoutes(app: Express): void {
  /**
   * GET /api/practice/vault-chapters
   * Universal read access for authenticated users.
   * Returns pre-indexed BSE Odisha textbook chapters + topics + PYQ counts.
   */
  app.get('/api/practice/vault-chapters', requireAuth, async (_req: Request, res: Response) => {
    try {
      const chapters = await getSheetChapterSummaries();
      const classSet = new Set<string>();
      const totalChunks = chapters.reduce((acc, c) => acc + c.resourceCount, 0);

      type MergedChapter = {
        indexKey: string;
        className: string;
        subject: string;
        chapterName: string;
        chapterNumber?: number;
        chapter_number?: number;
        chapter_title?: string;
        chunkCount: number;
        topics: string[];
        pageRange?: string;
        ingestionStatus?: string;
        isPartial?: boolean;
        locked?: boolean;
        topicsIndexed?: boolean;
        pyqCount: number;
        resources?: Array<{
          id: string;
          title: string;
          type: string;
          url: string;
          role: string;
          aiContext: boolean;
        }>;
      };

      const mergedMap = new Map<string, MergedChapter>();
      for (const ch of chapters) {
        classSet.add(ch.className);
        const cleanTitle = String(ch.chapterName || '').normalize('NFC').trim();
        mergedMap.set(ch.indexKey, {
          indexKey: ch.indexKey,
          className: ch.className,
          subject: ch.subject,
          chapterName: cleanTitle,
          chapterNumber: ch.chapterNumber,
          chapter_number: ch.chapterNumber,
          chapter_title: cleanTitle,
          chunkCount: ch.resourceCount,
          topics: ch.topics.length > 0 ? ch.topics : [cleanTitle],
          ingestionStatus: 'READY',
          pyqCount: 0,
          resources: ch.resources,
        });
      }

      const isPlaceholderTitle = (raw: string, subjectName: string): boolean => {
        const t = raw.normalize('NFC').trim().toLowerCase();
        if (!t || t.length < 2) return true;
        if (/^(all chapters?|full (book|textbook|pdf)|table of contents?|contents?|toc|index|preface|foreword|cover|unknown|untitled|ସମସ୍ତ ଅଧ୍ୟାୟ|ସୂଚୀପତ୍ର|ବିଷୟସୂଚୀ)$/.test(t)) {
          return true;
        }
        if (subjectName && t === subjectName.trim().toLowerCase()) return true;
        return false;
      };

      // Group by class+subject so placeholder entries are dropped whenever genuine chapters exist
      const byGroup = new Map<string, MergedChapter[]>();
      for (const item of mergedMap.values()) {
        const gKey = `${item.className.toLowerCase()}::${item.subject.toLowerCase()}`;
        const bucket = byGroup.get(gKey) ?? [];
        bucket.push(item);
        byGroup.set(gKey, bucket);
      }

      const filteredChapters: MergedChapter[] = [];
      for (const bucket of byGroup.values()) {
        const genuine = bucket.filter(
          (item) => !isPlaceholderTitle(item.chapter_title || item.chapterName, item.subject)
        );
        filteredChapters.push(...(genuine.length > 0 ? genuine : bucket));
      }

      const mergedChapters = filteredChapters.sort((a, b) => {
        const clsCmp = a.className.localeCompare(b.className, undefined, { numeric: true });
        if (clsCmp !== 0) return clsCmp;
        const subjCmp = a.subject.localeCompare(b.subject);
        if (subjCmp !== 0) return subjCmp;
        return (a.chapter_number ?? a.chapterNumber ?? 999) - (b.chapter_number ?? b.chapterNumber ?? 999);
      });

      const classes = Array.from(classSet).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );

      res.json({
        vaultReady: mergedChapters.length > 0,
        totalChapters: mergedChapters.length,
        totalChunks,
        totalPyqs: 0,
        classes,
        chapters: mergedChapters,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/practice/generate-objective
   * Mandatory hierarchy: Subject + Chapter + Topic.
   * Supports 1 to 50 MCQs with automatic multi-batch generation so 30–50 question exams stay reliable.
   */
  app.post('/api/practice/generate-objective', requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        className?: string;
        subject?: string;
        chapterName?: string;
        topicName?: string;
        questionCount?: number;
        durationMinutes?: number;
        difficulty?: 'Mixed' | 'Easy' | 'Medium' | 'Hard';
        focusTopics?: string[];
        lang?: AppLanguage;
      };

      const className = (body.className ?? '').trim();
      const subject = (body.subject ?? '').trim();
      const chapterName = (body.chapterName ?? '').trim();
      const topicName = (body.topicName ?? '').trim();
      const lang = normalizeLang(body.lang);
      const questionCount = Math.max(
        1,
        Math.min(MAX_OBJECTIVE_QUESTIONS, Math.round(Number(body.questionCount) || 10))
      );
      const durationMinutes = Math.max(
        1,
        Math.min(180, Math.round(Number(body.durationMinutes) || Math.max(5, Math.ceil(questionCount * 1))))
      );
      const difficulty = body.difficulty || 'Mixed';
      const focusTopics = Array.isArray(body.focusTopics)
        ? body.focusTopics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
        : [];

      const validationError = validateHierarchy(className, subject, chapterName, topicName);
      if (validationError) {
        res.status(400).json({ error: validationError });
        return;
      }

      const vault = await getStrictCmsPracticeSource({
        className,
        subject,
        chapterName,
        query: topicName,
        topicFocus: [topicName, ...focusTopics],
        maxChunks: 14,
        includePyqs: true,
      });

      if (!vault.found) {
        res.status(404).json(buildVaultEmptyPayload(className, subject, chapterName, topicName));
        return;
      }

      const fallbackChunk = vault.chunks[0] ?? {
        className,
        subject,
        chapterName,
        topic: topicName,
        pageHint: 'Indexed Vault',
      };

      // Generate in reliable batches of up to 18 questions for counts up to 50
      const batchSizes: number[] = [];
      let remaining = questionCount;
      while (remaining > 0) {
        const chunk = Math.min(OBJECTIVE_BATCH_SIZE, remaining);
        batchSizes.push(chunk);
        remaining -= chunk;
      }

      const collected: ObjectiveQuestion[] = [];
      const seenStems = new Set<string>();

      for (let i = 0; i < batchSizes.length; i++) {
        const batchQuestions = await generateObjectiveBatch({
          batchCount: batchSizes[i],
          batchIndex: i,
          totalRequested: questionCount,
          className,
          subject,
          chapterName,
          topicName,
          difficulty,
          lang,
          focusTopics,
          contextBlock: vault.contextBlock,
          fallbackChunk,
          existingStems: collected.map((q) => q.question),
        });
        for (const q of batchQuestions) {
          const normStem = q.question.toLowerCase().replace(/\s+/g, ' ').trim();
          if (!seenStems.has(normStem)) {
            seenStems.add(normStem);
            collected.push(q);
          }
        }
      }

      const finalQuestions = collected.slice(0, questionCount);
      if (finalQuestions.length === 0) {
        res.status(502).json({
          error: 'Could not produce valid MCQs from the vault content. Please try again.',
        });
        return;
      }

      const testTitle =
        lang === 'or'
          ? `${className} · ${subject} — ${chapterName} (${topicName})`
          : lang === 'hi'
          ? `${className} · ${subject} — ${chapterName} (${topicName})`
          : `${className} · ${subject} — ${chapterName}: ${topicName}`;

      res.json({
        ok: true,
        testId: `obj-${Date.now()}`,
        testTitle,
        className,
        subject,
        chapterName,
        topicName,
        lang,
        durationMinutes,
        difficulty,
        sourceStats: {
          chunksUsed: vault.chunks.length,
          pyqsAvailable: vault.pyqCount,
          matchedChapters: vault.matchedChapters,
          availableTopics: vault.availableTopics,
        },
        questions: finalQuestions,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/practice/generate-subjective
   * Mandatory hierarchy: Subject + Chapter + Topic.
   * Enforces 4 to 25 marks total and returns time-bounded duration metadata.
   */
  app.post('/api/practice/generate-subjective', requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        className?: string;
        subject?: string;
        chapterName?: string;
        topicName?: string;
        questionCount?: number;
        totalMarks?: number;
        durationMinutes?: number;
        focusTopics?: string[];
        lang?: AppLanguage;
      };

      const className = (body.className ?? '').trim();
      const subject = (body.subject ?? '').trim();
      const chapterName = (body.chapterName ?? '').trim();
      const topicName = (body.topicName ?? '').trim();
      const lang = normalizeLang(body.lang);

      const validationError = validateHierarchy(className, subject, chapterName, topicName);
      if (validationError) {
        res.status(400).json({ error: validationError });
        return;
      }

      const rawMarks = Number(body.totalMarks);
      if (Number.isNaN(rawMarks) || rawMarks < MIN_SUBJECTIVE_MARKS || rawMarks > MAX_SUBJECTIVE_MARKS) {
        res.status(400).json({
          error: `Subjective practice marks must be between ${MIN_SUBJECTIVE_MARKS} and ${MAX_SUBJECTIVE_MARKS}.`,
        });
        return;
      }
      const totalMarks = Math.round(rawMarks);
      const maxQuestionsForMarks = Math.min(8, Math.max(1, Math.floor(totalMarks / 2)));
      const requestedCount = Math.round(Number(body.questionCount) || Math.min(3, maxQuestionsForMarks));
      const questionCount = Math.max(1, Math.min(maxQuestionsForMarks, requestedCount));
      const durationMinutes = Math.max(
        5,
        Math.min(180, Math.round(Number(body.durationMinutes) || Math.max(10, totalMarks * 2)))
      );
      const focusTopics = Array.isArray(body.focusTopics)
        ? body.focusTopics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
        : [];

      const vault = await getStrictCmsPracticeSource({
        className,
        subject,
        chapterName,
        query: topicName,
        topicFocus: [topicName, ...focusTopics],
        maxChunks: 12,
        includePyqs: true,
      });

      if (!vault.found) {
        res.status(404).json(buildVaultEmptyPayload(className, subject, chapterName, topicName));
        return;
      }

      const prompt = [
        `You are an authoritative BSE Odisha Subjective Written Practice paper setter for ${className} — ${subject} — Chapter: ${chapterName} — Topic: ${topicName}.`,
        getLanguageDirective(lang),
        'STRICT GROUNDING RULE (ZERO HALLUCINATION): Every question, modelAnswer, and markingRubric point MUST come EXCLUSIVELY from the pre-indexed BSE Odisha textbook vault excerpts and PYQs provided below.',
        `Generate exactly ${questionCount} written subjective practice questions totaling EXACTLY ${totalMarks} marks (strictly within 4–25 marks).`,
        `TOPIC SCOPE MANDATORY: Anchor questions specifically to "${topicName}" inside chapter "${chapterName}".`,
        focusTopics.length > 0 ? `Sub-concept focus: ${focusTopics.join(', ')}.` : '',
        'For each question include: questionNo, questionType ("Short Answer"|"Long Answer"|"Analytical"), marks (integer summing to ' +
          totalMarks +
          '), expectedLength, topicTag, modelAnswer, markingRubric, and vaultCitation.',
        '',
        vault.contextBlock,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await generateContentWithFallback(
        {
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                paperTitle: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionNo: { type: Type.STRING },
                      question: { type: Type.STRING },
                      marks: { type: Type.INTEGER },
                      questionType: { type: Type.STRING },
                      topicTag: { type: Type.STRING },
                      expectedLength: { type: Type.STRING },
                      modelAnswer: { type: Type.STRING },
                      markingRubric: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            point: { type: Type.STRING },
                            marks: { type: Type.NUMBER },
                          },
                          required: ['point', 'marks'],
                        },
                      },
                      vaultCitation: {
                        type: Type.OBJECT,
                        properties: {
                          className: { type: Type.STRING },
                          subject: { type: Type.STRING },
                          chapterName: { type: Type.STRING },
                          topic: { type: Type.STRING },
                          pageHint: { type: Type.STRING },
                          documentType: { type: Type.STRING },
                        },
                        required: ['chapterName', 'topic', 'pageHint'],
                      },
                    },
                    required: [
                      'questionNo',
                      'question',
                      'marks',
                      'questionType',
                      'topicTag',
                      'expectedLength',
                      'modelAnswer',
                      'markingRubric',
                      'vaultCitation',
                    ],
                  },
                },
              },
              required: ['paperTitle', 'questions'],
            },
          },
        },
        PRACTICE_TEXT_MODELS
      );

      const parsed = parseJsonSafe<{
        paperTitle?: string;
        questions?: Array<Record<string, unknown>>;
      }>(response.text, 'Failed to generate subjective practice paper from vault.');

      const rawList = (parsed.questions ?? []).slice(0, questionCount);
      const allocatedMarks = sanitizeMarksAllocation(
        rawList.length,
        totalMarks,
        rawList.map((item) => ({ marks: Number(item.marks) }))
      );
      const fallbackChunk = vault.chunks[0];

      const normalizedQuestions: SubjectiveQuestion[] = rawList
        .map((q, idx) => {
          const cit = (q.vaultCitation ?? {}) as Record<string, unknown>;
          const rawType = String(q.questionType ?? 'Short Answer');
          const questionType: SubjectiveQuestion['questionType'] =
            rawType === 'Long Answer' || rawType === 'Analytical' ? rawType : 'Short Answer';
          const rubricRaw = Array.isArray(q.markingRubric) ? q.markingRubric : [];
          const markingRubric: SubjectiveRubricPoint[] = rubricRaw
            .map((r) => {
              const obj = (r ?? {}) as Record<string, unknown>;
              return {
                point: String(obj.point ?? '').trim(),
                marks: Math.max(0.5, Number(obj.marks) || 1),
              };
            })
            .filter((r) => r.point.length > 0);
          return {
            id: `subj-${Date.now()}-${idx + 1}`,
            questionNo: String(q.questionNo ?? `Q${idx + 1}`).trim() || `Q${idx + 1}`,
            question: String(q.question ?? '').trim(),
            marks: allocatedMarks[idx] ?? 2,
            questionType,
            topicTag: String(q.topicTag ?? topicName ?? fallbackChunk?.topic ?? 'Core Concept').trim() || topicName,
            expectedLength: String(q.expectedLength ?? '50-90 words').trim(),
            modelAnswer: String(q.modelAnswer ?? '').trim(),
            markingRubric:
              markingRubric.length > 0
                ? markingRubric
                : [
                    {
                      point: 'Accurate concept explanation aligned to BSE textbook',
                      marks: allocatedMarks[idx] ?? 2,
                    },
                  ],
            vaultCitation: {
              className: String(cit.className ?? fallbackChunk?.className ?? className),
              subject: String(cit.subject ?? fallbackChunk?.subject ?? subject),
              chapterName: String(cit.chapterName ?? fallbackChunk?.chapterName ?? chapterName),
              topic: String(cit.topic ?? topicName ?? fallbackChunk?.topic ?? 'Core Topic'),
              pageHint: String(cit.pageHint ?? fallbackChunk?.pageHint ?? 'Indexed Vault'),
              documentType: (cit.documentType === 'pyq' ? 'pyq' : 'textbook') as 'pyq' | 'textbook',
            },
          };
        })
        .filter((q) => q.question.length > 0);

      if (normalizedQuestions.length === 0) {
        res.status(502).json({
          error: 'Could not produce valid subjective questions from the vault. Please try again.',
        });
        return;
      }

      const computedTotal = normalizedQuestions.reduce((acc, q) => acc + q.marks, 0);

      res.json({
        ok: true,
        paperId: `subj-paper-${Date.now()}`,
        paperTitle:
          parsed.paperTitle?.trim() || `${className} · ${subject} — ${chapterName}: ${topicName}`,
        className,
        subject,
        chapterName,
        topicName,
        lang,
        durationMinutes,
        totalMarks: computedTotal,
        sourceStats: {
          chunksUsed: vault.chunks.length,
          pyqsAvailable: vault.pyqCount,
          matchedChapters: vault.matchedChapters,
          availableTopics: vault.availableTopics,
        },
        questions: normalizedQuestions,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/practice/grade-subjective
   * AI-assisted grading with remedial feedback for typed and/or uploaded handwritten answer sheets.
   */
  app.post('/api/practice/grade-subjective', requireAuth, async (req: Request, res: Response) => {
    const cleanupJobId = generateCleanupJobId('subj');
    let stagedCount = 0;

    try {
      const body = (req.body ?? {}) as {
        className?: string;
        subject?: string;
        chapterName?: string;
        topicName?: string;
        questions?: SubjectiveQuestion[];
        typedAnswers?: Record<string, string>;
        uploadedFiles?: UploadedAnswerFile[];
        lang?: AppLanguage;
      };

      const className = (body.className ?? '').trim();
      const subject = (body.subject ?? '').trim();
      const chapterName = (body.chapterName ?? '').trim();
      const topicName = (body.topicName ?? '').trim();
      const lang = normalizeLang(body.lang);
      const questions = Array.isArray(body.questions) ? body.questions : [];
      const typedAnswers =
        body.typedAnswers && typeof body.typedAnswers === 'object' ? body.typedAnswers : {};
      const uploadedFiles = Array.isArray(body.uploadedFiles)
        ? body.uploadedFiles.slice(0, MAX_UPLOAD_FILES)
        : [];

      if (questions.length === 0) {
        res.status(400).json({ error: 'No practice questions provided for grading.' });
        return;
      }

      const hasAnyTyped = questions.some((q) => (typedAnswers[q.id] ?? '').trim().length > 0);
      if (!hasAnyTyped && uploadedFiles.length === 0) {
        res.status(400).json({
          error:
            'Please type your answer(s) or upload a photo/PDF of your handwritten answer sheet before grading.',
        });
        return;
      }

      const validParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      const stageList: Array<{ mimeType: string; data: string; name?: string }> = [];

      for (const f of uploadedFiles) {
        if (!f || typeof f.dataUrl !== 'string' || !f.dataUrl.trim()) continue;
        const { mimeType: rawMime, data } = stripDataUrlPrefix(f.dataUrl);
        if (!data || data.length > MAX_BASE64_CHARS) {
          res.status(400).json({
            error: `Uploaded file "${f.name || 'answer copy'}" exceeds the 6MB limit.`,
          });
          return;
        }
        const mimeType = normalizeMimeType(rawMime, f.name);
        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            error: `Unsupported file format for "${f.name || 'answer copy'}". Use JPG, PNG, WebP, HEIC, or PDF.`,
          });
          return;
        }
        validParts.push({ inlineData: { mimeType, data } });
        stageList.push({ mimeType, data, name: f.name });
      }

      if (stageList.length > 0) {
        const staged = await stageTempStudentCopies(cleanupJobId, stageList);
        stagedCount = staged.stagedCount;
      }

      const vault = await getStrictCmsPracticeSource({
        className: className || questions[0].vaultCitation?.className || '',
        subject: subject || questions[0].vaultCitation?.subject || '',
        chapterName: chapterName || undefined,
        query: topicName || undefined,
        topicFocus: [topicName, ...questions.map((q) => q.topicTag)].filter(Boolean),
        maxChunks: 10,
        includePyqs: true,
      });

      const questionPacket = questions
        .map((q) => {
          const typed = (typedAnswers[q.id] ?? '').trim();
          const rubric = q.markingRubric.map((r) => `  - (${r.marks}m) ${r.point}`).join('\n');
          return [
            `[${q.questionNo}] (Max Marks: ${q.marks} | Topic: ${q.topicTag} | Source: ${q.vaultCitation.chapterName}, ${q.vaultCitation.pageHint})`,
            `Question: ${q.question}`,
            `Vault Model Answer:\n${q.modelAnswer}`,
            `Marking Rubric:\n${rubric}`,
            typed
              ? `Student Typed Answer:\n${typed}`
              : 'Student Typed Answer: (none typed — inspect uploaded handwritten answer sheet images/PDF if attached)',
          ].join('\n');
        })
        .join('\n\n---\n\n');

      const prompt = [
        "You are a fair, encouraging, diagnostic BSE Odisha examiner grading a student's subjective written practice.",
        getLanguageDirective(lang),
        'Grade EVERY question listed below using the vault-grounded Model Answer, Marking Rubric, and textbook excerpts.',
        'If handwritten answer sheet images/PDF are attached, carefully read Odia (ଓଡ଼ିଆ), Hindi (हिन्दी), or English handwriting and match answers by question number or meaning.',
        'Do NOT exceed maxMarks. Provide studentAnswerSummary, marksAwarded, keyPointsCovered, missingPoints, mistakesHighlighted, remedialFeedback, improvedSampleAnswer, overallSummary, detectedScript, strengths, weakTopics, and nextStudySteps.',
        '',
        vault.found
          ? vault.contextBlock
          : 'NOTE: Use the supplied vault model answers and marking rubrics strictly.',
        '',
        'PRACTICE QUESTIONS, MODEL ANSWERS & STUDENT SUBMISSIONS:',
        questionPacket,
      ].join('\n\n');

      const contents: Array<string | { inlineData: { mimeType: string; data: string } }> = [
        ...validParts,
        prompt,
      ];

      const response = await generateContentWithFallback(
        {
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedScript: { type: Type.STRING },
                overallSummary: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                weakTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                nextStudySteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                evaluations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionNo: { type: Type.STRING },
                      topicTag: { type: Type.STRING },
                      studentAnswerSummary: { type: Type.STRING },
                      marksAwarded: { type: Type.NUMBER },
                      maxMarks: { type: Type.NUMBER },
                      status: { type: Type.STRING },
                      keyPointsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
                      missingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                      mistakesHighlighted: { type: Type.STRING },
                      remedialFeedback: { type: Type.STRING },
                      improvedSampleAnswer: { type: Type.STRING },
                    },
                    required: [
                      'questionNo',
                      'topicTag',
                      'studentAnswerSummary',
                      'marksAwarded',
                      'maxMarks',
                      'status',
                      'keyPointsCovered',
                      'missingPoints',
                      'mistakesHighlighted',
                      'remedialFeedback',
                      'improvedSampleAnswer',
                    ],
                  },
                },
              },
              required: [
                'detectedScript',
                'overallSummary',
                'strengths',
                'weakTopics',
                'nextStudySteps',
                'evaluations',
              ],
            },
          },
        },
        validParts.length > 0 ? PRACTICE_VISION_MODELS : PRACTICE_TEXT_MODELS
      );

      const parsed = parseJsonSafe<{
        detectedScript?: string;
        overallSummary?: string;
        strengths?: string[];
        weakTopics?: string[];
        nextStudySteps?: string[];
        evaluations?: Array<Record<string, unknown>>;
      }>(response.text, 'Failed to grade subjective practice submission.');

      const evalList = parsed.evaluations ?? [];
      const normalizedEvals = questions.map((q, idx) => {
        const matched =
          evalList.find(
            (e) =>
              String(e.questionNo ?? '').trim().toLowerCase() === q.questionNo.trim().toLowerCase()
          ) ?? evalList[idx];
        const maxMarks = q.marks;
        const rawAwarded = Number(matched?.marksAwarded ?? 0);
        const clamped = Math.max(0, Math.min(maxMarks, Math.round(rawAwarded * 2) / 2));
        const pct = maxMarks > 0 ? Math.round((clamped / maxMarks) * 100) : 0;
        const status =
          clamped >= maxMarks
            ? 'Full Marks'
            : clamped <= 0
            ? String(matched?.status ?? '').toLowerCase().includes('not attempted')
              ? 'Not Attempted'
              : 'Needs Improvement'
            : pct >= 50
            ? 'Partial Marks'
            : 'Needs Improvement';

        return {
          questionId: q.id,
          questionNo: q.questionNo,
          question: q.question,
          topicTag: String(matched?.topicTag ?? q.topicTag).trim() || q.topicTag,
          studentAnswerSummary: String(matched?.studentAnswerSummary ?? 'Evaluated').trim(),
          marksAwarded: clamped,
          maxMarks,
          percentage: pct,
          status,
          keyPointsCovered: Array.isArray(matched?.keyPointsCovered)
            ? matched.keyPointsCovered.map((s) => String(s)).filter(Boolean)
            : [],
          missingPoints: Array.isArray(matched?.missingPoints)
            ? matched.missingPoints.map((s) => String(s)).filter(Boolean)
            : [],
          mistakesHighlighted: String(matched?.mistakesHighlighted ?? '').trim(),
          remedialFeedback: String(matched?.remedialFeedback ?? '').trim(),
          improvedSampleAnswer: String(matched?.improvedSampleAnswer ?? q.modelAnswer).trim(),
          vaultCitation: q.vaultCitation,
        };
      });

      const totalAwarded = normalizedEvals.reduce((acc, e) => acc + e.marksAwarded, 0);
      const totalMax = normalizedEvals.reduce((acc, e) => acc + e.maxMarks, 0);
      const percentage = totalMax > 0 ? Math.round((totalAwarded / totalMax) * 100) : 0;
      const typedConcat = Object.values(typedAnswers).join(' ');
      const detectedScript = detectScript(parsed.detectedScript, typedConcat);

      const topicAgg = new Map<
        string,
        { earned: number; max: number; chapter: string; pageHint: string }
      >();
      for (const e of normalizedEvals) {
        const cur = topicAgg.get(e.topicTag) ?? {
          earned: 0,
          max: 0,
          chapter: e.vaultCitation.chapterName,
          pageHint: e.vaultCitation.pageHint,
        };
        cur.earned += e.marksAwarded;
        cur.max += e.maxMarks;
        topicAgg.set(e.topicTag, cur);
      }

      const topicDiagnosis = Array.from(topicAgg.entries()).map(([topic, stat]) => {
        const pct = stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0;
        const level: 'Strong' | 'Developing' | 'Needs Revision' =
          pct >= 80 ? 'Strong' : pct >= 50 ? 'Developing' : 'Needs Revision';
        return {
          topic,
          earned: stat.earned,
          max: stat.max,
          percentage: pct,
          level,
          chapterName: stat.chapter,
          pageHint: stat.pageHint,
        };
      });

      const purgeReceipt = stagedCount > 0 ? await purgeTempStudentCopies(cleanupJobId) : null;

      res.json({
        ok: true,
        gradedAt: new Date().toISOString(),
        detectedScript,
        totalAwarded: Math.round(totalAwarded * 2) / 2,
        totalMax,
        percentage,
        grade: computeGrade(percentage),
        overallSummary: String(parsed.overallSummary ?? '').trim(),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).filter(Boolean) : [],
        weakTopics: Array.isArray(parsed.weakTopics)
          ? parsed.weakTopics.map(String).filter(Boolean)
          : [],
        nextStudySteps: Array.isArray(parsed.nextStudySteps)
          ? parsed.nextStudySteps.map(String).filter(Boolean)
          : [],
        topicDiagnosis,
        evaluations: normalizedEvals,
        sourcePurged: purgeReceipt !== null,
      });
    } catch (err) {
      if (stagedCount > 0) {
        await purgeTempStudentCopies(cleanupJobId).catch(() => undefined);
      }
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/practice/teacher-submissions
   * Student submits a written subjective practice attempt (with optional AI pre-evaluation) for Teacher Review.
   */
  app.post('/api/practice/teacher-submissions', requireAuth, async (req: Request, res: Response) => {
    try {
      const identity = getRequestIdentity(req);
      const body = (req.body ?? {}) as {
        schoolId?: string;
        studentId?: string;
        studentName?: string;
        teacherId?: string;
        className?: string;
        subject?: string;
        chapterName?: string;
        topicName?: string;
        paperTitle?: string;
        totalMarks?: number;
        durationMinutes?: number;
        elapsedSeconds?: number;
        lang?: AppLanguage;
        questions?: Array<{
          questionId: string;
          questionNo: string;
          question: string;
          marks: number;
          studentTypedAnswer: string;
          modelAnswer: string;
        }>;
        attachmentNames?: string[];
        attachmentPreviews?: string[];
        aiScore?: number;
        aiPercentage?: number;
        aiSummary?: string;
      };

      const questions = Array.isArray(body.questions) ? body.questions : [];
      if (questions.length === 0) {
        res.status(400).json({ error: 'No subjective questions included in submission.' });
        return;
      }

      const submission: TeacherPracticeSubmission = {
        id: `tsub-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        schoolId: (body.schoolId || identity.schoolId).trim(),
        studentId: (body.studentId || identity.userId).trim(),
        studentName: (body.studentName || identity.displayName).trim(),
        teacherId: body.teacherId?.trim() || undefined,
        className: String(body.className ?? '').trim(),
        subject: String(body.subject ?? '').trim(),
        chapterName: String(body.chapterName ?? '').trim(),
        topicName: String(body.topicName ?? '').trim(),
        paperTitle: String(body.paperTitle ?? 'Subjective Written Practice').trim(),
        totalMarks: Math.max(
          MIN_SUBJECTIVE_MARKS,
          Math.min(MAX_SUBJECTIVE_MARKS, Math.round(Number(body.totalMarks) || 10))
        ),
        durationMinutes: Math.max(1, Math.min(180, Math.round(Number(body.durationMinutes) || 20))),
        elapsedSeconds: Math.max(0, Math.round(Number(body.elapsedSeconds) || 0)),
        lang: normalizeLang(body.lang),
        questions: questions.map((q) => ({
          questionId: String(q.questionId || ''),
          questionNo: String(q.questionNo || 'Q1'),
          question: String(q.question || ''),
          marks: Math.max(1, Number(q.marks) || 1),
          studentTypedAnswer: String(q.studentTypedAnswer || '').slice(0, 6000),
          modelAnswer: String(q.modelAnswer || '').slice(0, 6000),
        })),
        attachmentNames: Array.isArray(body.attachmentNames)
          ? body.attachmentNames.map(String).slice(0, MAX_UPLOAD_FILES)
          : [],
        // Only store lightweight image previews (< 300KB each) for teacher review queue
        attachmentPreviews: Array.isArray(body.attachmentPreviews)
          ? body.attachmentPreviews
              .filter((p): p is string => typeof p === 'string' && p.startsWith('data:image/') && p.length < 400_000)
              .slice(0, 4)
          : [],
        aiScore: typeof body.aiScore === 'number' ? body.aiScore : undefined,
        aiPercentage: typeof body.aiPercentage === 'number' ? body.aiPercentage : undefined,
        aiSummary: typeof body.aiSummary === 'string' ? body.aiSummary.slice(0, 1000) : undefined,
        status: 'pending_teacher',
        submittedAt: new Date().toISOString(),
      };

      const existing = await readSubmissionsStore();
      await writeSubmissionsStore([submission, ...existing]);

      res.status(201).json({ ok: true, submission });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * GET /api/practice/teacher-submissions
   * Tenant-isolated listing: students see only their own submissions; teachers/admins/developers see school queue.
   */
  app.get('/api/practice/teacher-submissions', requireAuth, async (req: Request, res: Response) => {
    try {
      const identity = getRequestIdentity(req);
      const querySchool = String(req.query.schoolId ?? identity.schoolId).trim();
      const queryStudent = String(req.query.studentId ?? '').trim();
      const all = await readSubmissionsStore();

      const filtered = all.filter((item) => {
        if (item.schoolId !== querySchool) return false;
        if (identity.role === 'student') {
          const targetStudent = queryStudent || identity.userId;
          return item.studentId === targetStudent;
        }
        if (queryStudent) {
          return item.studentId === queryStudent;
        }
        return true;
      });

      res.json({ ok: true, submissions: filtered });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * PATCH /api/practice/teacher-submissions/:id/review
   * Authenticated teachers/admins/developers evaluate a submitted subjective practice attempt.
   */
  app.patch(
    '/api/practice/teacher-submissions/:id/review',
    requireRole(['teacher', 'admin', 'developer']),
    async (req: Request, res: Response) => {
      try {
        const identity = getRequestIdentity(req);
        const subId = String(req.params.id ?? '').trim();
        const body = (req.body ?? {}) as {
          teacherAwardedMarks?: number;
          teacherFeedback?: string;
          reviewerName?: string;
        };

        const all = await readSubmissionsStore();
        const idx = all.findIndex((item) => item.id === subId);
        if (idx === -1) {
          res.status(404).json({ error: 'Submission not found.' });
          return;
        }

        const current = all[idx];
        const rawMarks = Number(body.teacherAwardedMarks);
        if (Number.isNaN(rawMarks) || rawMarks < 0 || rawMarks > current.totalMarks) {
          res.status(400).json({
            error: `Teacher marks must be between 0 and ${current.totalMarks}.`,
          });
          return;
        }

        const updated: TeacherPracticeSubmission = {
          ...current,
          status: 'evaluated',
          teacherAwardedMarks: Math.round(rawMarks * 2) / 2,
          teacherFeedback: String(body.teacherFeedback ?? '').trim().slice(0, 2500),
          teacherReviewedBy: String(body.reviewerName || identity.displayName || 'Teacher').trim(),
          reviewedAt: new Date().toISOString(),
        };

        all[idx] = updated;
        await writeSubmissionsStore(all);

        res.json({ ok: true, submission: updated });
      } catch (err) {
        const { status, message } = formatGeminiError(err);
        res.status(status).json({ error: message });
      }
    }
  );

  /**
   * POST /api/practice/generate-daily-syllabus-test
   * Generates a daily MCQ test directly from a student-provided syllabus chapter.
   * Checks the BSE PDF Vault first; if unavailable, generates board-aligned MCQs directly from Gemini.
   */
  app.post(
    '/api/practice/generate-daily-syllabus-test',
    requireAuth,
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          className?: string;
          subject?: string;
          chapterName?: string;
          topics?: string;
          questionCount?: number;
          lang?: AppLanguage;
        };

        const className = String(body.className ?? 'Class 10').trim().slice(0, 40) || 'Class 10';
        const subject = String(body.subject ?? '').trim().slice(0, 80);
        const chapterName = String(body.chapterName ?? '').trim().slice(0, 160);
        const topics = String(body.topics ?? '').trim().slice(0, 500);
        const lang: AppLanguage =
          body.lang === 'or' || body.lang === 'hi' || body.lang === 'en' ? body.lang : 'en';
        const rawCount = Number(body.questionCount ?? 5);
        const questionCount = Number.isFinite(rawCount)
          ? Math.max(3, Math.min(10, Math.round(rawCount)))
          : 5;

        if (!subject || !chapterName) {
          res.status(400).json({ error: 'Please provide both subject and chapter name.' });
          return;
        }

        // 1. Check the indexed textbook vault first for maximum accuracy
        let vaultSource: Awaited<ReturnType<typeof getStrictCmsPracticeSource>> | null = null;
        try {
          vaultSource = await getStrictCmsPracticeSource({
            className,
            subject,
            chapterName,
            query: topics || undefined,
            maxChunks: 6,
          });
        } catch {
          vaultSource = null;
        }

        const focusTopics = topics
          ? topics
              .split(/[,;\n]+/)
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 12)
          : [];

        let questions: ObjectiveQuestion[] = [];
        let sourceMode: 'vault' | 'syllabus' = 'syllabus';

        if (vaultSource && vaultSource.found && vaultSource.contextBlock && vaultSource.chunks.length > 0) {
          sourceMode = 'vault';
          const primaryChunk = vaultSource.chunks[0];
          questions = await generateObjectiveBatch({
            batchCount: questionCount,
            batchIndex: 0,
            totalRequested: questionCount,
            className,
            subject,
            chapterName,
            topicName: focusTopics[0] || chapterName,
            difficulty: 'Mixed',
            lang,
            focusTopics,
            contextBlock: vaultSource.contextBlock,
            fallbackChunk: primaryChunk,
            existingStems: [],
          });
        } else {
          const prompt = [
            `You are an experienced school exam setter creating a concise Daily Practice Test for ${className} — ${subject} — Chapter: "${chapterName}".`,
            getLanguageDirective(lang),
            topics
              ? `Focus strictly on these student-provided chapter topics/sub-topics: ${topics}.`
              : `Cover the core curriculum concepts of chapter "${chapterName}" in ${subject} for ${className}.`,
            `Generate exactly ${questionCount} UNIQUE multiple-choice questions (mix Easy, Medium, and Hard).`,
            'Each question MUST have 4 distinct, unambiguous options and exactly 1 correct answer (0-based correctIndex 0..3).',
            'Include a clear, encouraging 1-2 sentence explanation for each answer, a short topicTag, and difficulty ("Easy"|"Medium"|"Hard").',
          ].join('\n\n');

          const response = await generateContentWithFallback(
            {
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          question: { type: Type.STRING },
                          options: { type: Type.ARRAY, items: { type: Type.STRING } },
                          correctIndex: { type: Type.INTEGER },
                          explanation: { type: Type.STRING },
                          topicTag: { type: Type.STRING },
                          difficulty: { type: Type.STRING },
                        },
                        required: [
                          'question',
                          'options',
                          'correctIndex',
                          'explanation',
                          'topicTag',
                          'difficulty',
                        ],
                      },
                    },
                  },
                  required: ['questions'],
                },
              },
            },
            PRACTICE_TEXT_MODELS
          );

          const parsed = parseJsonSafe<{ questions?: Array<Record<string, unknown>> }>(
            response.text,
            'Failed to generate daily syllabus test.'
          );

          questions = (parsed.questions ?? [])
            .map((q, idx): ObjectiveQuestion => {
              const rawOpts = Array.isArray(q.options)
                ? q.options.map((o) => String(o ?? '').trim())
                : [];
              while (rawOpts.length < 4) rawOpts.push(`Option ${rawOpts.length + 1}`);
              const opts: [string, string, string, string] = [
                rawOpts[0],
                rawOpts[1],
                rawOpts[2],
                rawOpts[3],
              ];
              const rawIdx = Number(q.correctIndex);
              const correctIndex =
                Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
              const rawDiff = String(q.difficulty ?? 'Medium');
              const diff: 'Easy' | 'Medium' | 'Hard' =
                rawDiff === 'Easy' || rawDiff === 'Hard' ? rawDiff : 'Medium';
              return {
                id: `daily-${Date.now()}-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
                question: String(q.question ?? '').trim(),
                options: opts,
                correctIndex,
                explanation: String(q.explanation ?? '').trim(),
                topicTag: String(q.topicTag ?? chapterName).trim() || chapterName,
                difficulty: diff,
                vaultCitation: {
                  className,
                  subject,
                  chapterName,
                  topic: String(q.topicTag ?? chapterName).trim() || chapterName,
                  pageHint: 'Student Syllabus',
                  documentType: 'textbook',
                },
              };
            })
            .filter((q) => q.question.length > 0);
        }

        if (questions.length === 0) {
          res.status(502).json({ error: 'Could not generate questions for this chapter. Please try again.' });
          return;
        }

        res.json({
          ok: true,
          sourceMode,
          className,
          subject,
          chapterName,
          questions,
        });
      } catch (err) {
        const { status, message } = formatGeminiError(err);
        res.status(status).json({ error: message });
      }
    }
  );
}
