import type { Express, Request, Response } from 'express';
import { formatGeminiError, getAiClient, parseJsonSafe } from './gemini.ts';
import { requireRole } from './rbacAuth.ts';
import {
  getSheetAiContextBlock,
  getSheetChapterSummaries,
  type SheetChapterSummary,
} from './googleSheetCms.ts';
import {
  findChapterSpec,
  findClassSpec,
  findSubjectSpec,
  type BseChapterSpec,
  type BseClassSpec,
  type BseSubjectSpec,
} from './bseK10Taxonomy.ts';

// ============================================================================
// CONSTANTS & TYPES
// ============================================================================

const SYNTHESIS_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

export type K10Role = 'student' | 'teacher';
export type K10OutputLang = 'en' | 'or' | 'bilingual';

export type K10ArtifactType =
  | 'notes'
  | 'flashcards'
  | 'quiz'
  | 'slides'
  | 'lesson_plan'
  | 'question_paper'
  | 'answer_key';

const STUDENT_ALLOWED_ARTIFACTS: readonly K10ArtifactType[] = [
  'notes',
  'flashcards',
  'quiz',
  'slides',
];

const TEACHER_ALLOWED_ARTIFACTS: readonly K10ArtifactType[] = [
  'lesson_plan',
  'question_paper',
  'answer_key',
  'slides',
];

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

function normalizeMatch(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9\u0B00-\u0B7F]+/g, ' ').trim();
}

function mergeTaxonomyWithSheetCms(
  sheetChapters: SheetChapterSummary[]
): BseClassSpec[] {
  if (sheetChapters.length === 0) return [];

  const classMap = new Map<string, BseClassSpec>();

  const ensureClassAndSubject = (
    classLabelRaw: string,
    subjectRaw: string
  ): { resolvedCls: BseClassSpec; subj: BseSubjectSpec } => {
    const classLabel = classLabelRaw.trim();
    const classNumMatch = classLabel.match(/\d+/);
    const level = classNumMatch ? Number(classNumMatch[0]) : 10;
    const classKey = classLabel.toLowerCase();

    let cls = classMap.get(classKey);
    if (!cls) {
      const meta = findClassSpec(classLabel);
      const defaultStage: BseClassSpec['stage'] =
        level <= 5
          ? 'Primary (Classes 1–5)'
          : level <= 8
            ? 'Upper Primary (Classes 6–8)'
            : 'Secondary (Classes 9–10)';
      cls = {
        id: meta?.id ?? classLabel,
        level: meta?.level ?? level,
        labelEn: meta?.labelEn ?? classLabel,
        labelOr: meta?.labelOr ?? classLabel,
        stage: meta?.stage ?? defaultStage,
        stageOr: meta?.stageOr ?? '',
        subjects: [],
      };
      classMap.set(classKey, cls);
    }

    const resolvedCls = cls;
    let subj: BseSubjectSpec | undefined = resolvedCls.subjects.find(
      (s) =>
        s.id.toLowerCase() === subjectRaw.toLowerCase() ||
        s.nameEn.toLowerCase() === subjectRaw.toLowerCase()
    );

    if (!subj) {
      const subjMeta = findSubjectSpec(resolvedCls.id, subjectRaw);
      subj = {
        id: subjectRaw,
        nameEn: subjMeta?.nameEn ?? subjectRaw,
        nameOr: subjMeta?.nameOr ?? subjectRaw,
        textbookNameEn: `${subjectRaw} (Google Sheet CMS)`,
        textbookNameOr: `${subjectRaw} (ଗୁଗଲ୍ ସିଟ୍ CMS)`,
        chapters: [],
      };
      resolvedCls.subjects.push(subj);
    }

    return { resolvedCls, subj };
  };

  for (const item of sheetChapters) {
    const { subj } = ensureClassAndSubject(item.className, item.subject);
    const existing = subj.chapters.find(
      (ch) => normalizeMatch(ch.titleEn) === normalizeMatch(item.chapterName)
    );

    if (existing) {
      existing.indexedChunkCount = (existing.indexedChunkCount ?? 0) + item.resourceCount;
    } else {
      const chapter: BseChapterSpec = {
        id: item.indexKey,
        chapterNumber: item.chapterNumber ?? subj.chapters.length + 1,
        titleEn: item.chapterName,
        titleOr: item.chapterName,
        topics: item.topics.slice(0, 12),
        vocabulary: [],
        localExamples: [],
        syllabusScope: `Google Sheet CMS (${item.className} ${item.subject}, ${item.resourceCount} resource(s)).`,
        source: 'indexed_pdf',
        indexedChunkCount: item.resourceCount,
      };
      subj.chapters.push(chapter);
    }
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

  const result = Array.from(classMap.values()).sort((a, b) => a.level - b.level);
  for (const cls of result) {
    cls.subjects.sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    for (const subj of cls.subjects) {
      const genuine = subj.chapters.filter((ch) => !isPlaceholderTitle(ch.chapter_title || ch.titleEn || ch.titleOr, subj.nameEn));
      if (genuine.length > 0) {
        subj.chapters = genuine;
      }
      subj.chapters.sort((a, b) => (a.chapter_number ?? a.chapterNumber) - (b.chapter_number ?? b.chapterNumber));
    }
  }

  return result;
}

// ============================================================================
// JSON SCHEMAS PER ARTIFACT TYPE
// ============================================================================

function getArtifactSchema(artifactType: K10ArtifactType): Record<string, unknown> {
  switch (artifactType) {
    case 'notes':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          readingLevel: { type: 'string' },
          chapterOverview: { type: 'string' },
          coreConcepts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                explanation: { type: 'string' },
                example: { type: 'string' },
              },
              required: ['heading', 'explanation', 'example'],
            },
          },
          vocabularyList: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                termEn: { type: 'string' },
                termOr: { type: 'string' },
                meaning: { type: 'string' },
              },
              required: ['termEn', 'termOr', 'meaning'],
            },
          },
          formulasOrRules: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                expression: { type: 'string' },
                usage: { type: 'string' },
              },
              required: ['label', 'expression', 'usage'],
            },
          },
          quickRecapPoints: { type: 'array', items: { type: 'string' } },
          examTips: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'title',
          'readingLevel',
          'chapterOverview',
          'coreConcepts',
          'vocabularyList',
          'formulasOrRules',
          'quickRecapPoints',
          'examTips',
        ],
      };

    case 'flashcards':
      return {
        type: 'object',
        properties: {
          deckTitle: { type: 'string' },
          subtitle: { type: 'string' },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cardNumber: { type: 'integer' },
                category: { type: 'string' },
                front: { type: 'string' },
                back: { type: 'string' },
                hint: { type: 'string' },
                odiaTerm: { type: 'string' },
                localExample: { type: 'string' },
              },
              required: ['cardNumber', 'category', 'front', 'back', 'hint', 'odiaTerm', 'localExample'],
            },
          },
        },
        required: ['deckTitle', 'subtitle', 'cards'],
      };

    case 'quiz':
      return {
        type: 'object',
        properties: {
          quizTitle: { type: 'string' },
          instructions: { type: 'string' },
          timeSuggestedMin: { type: 'integer' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionNumber: { type: 'integer' },
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
                conceptTag: { type: 'string' },
              },
              required: [
                'questionNumber',
                'question',
                'options',
                'correctIndex',
                'explanation',
                'conceptTag',
              ],
            },
          },
        },
        required: ['quizTitle', 'instructions', 'timeSuggestedMin', 'questions'],
      };

    case 'slides':
      return {
        type: 'object',
        properties: {
          deckTitle: { type: 'string' },
          subtitle: { type: 'string' },
          audienceNote: { type: 'string' },
          slides: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                slideNumber: { type: 'integer' },
                title: { type: 'string' },
                bullets: { type: 'array', items: { type: 'string' } },
                keyTakeaway: { type: 'string' },
                odishaExample: { type: 'string' },
                blackboardCue: { type: 'string' },
                speakerNotes: { type: 'string' },
              },
              required: [
                'slideNumber',
                'title',
                'bullets',
                'keyTakeaway',
                'odishaExample',
                'blackboardCue',
                'speakerNotes',
              ],
            },
          },
        },
        required: ['deckTitle', 'subtitle', 'audienceNote', 'slides'],
      };

    case 'lesson_plan':
      return {
        type: 'object',
        properties: {
          lessonTitle: { type: 'string' },
          durationMinutes: { type: 'integer' },
          learningObjectives: { type: 'array', items: { type: 'string' } },
          priorKnowledge: { type: 'array', items: { type: 'string' } },
          teachingMaterials: { type: 'array', items: { type: 'string' } },
          vocabularyFocus: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                termEn: { type: 'string' },
                termOr: { type: 'string' },
              },
              required: ['termEn', 'termOr'],
            },
          },
          stages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                phase: { type: 'string' },
                minutes: { type: 'integer' },
                teacherActivity: { type: 'string' },
                studentActivity: { type: 'string' },
                boardWork: { type: 'string' },
              },
              required: ['phase', 'minutes', 'teacherActivity', 'studentActivity', 'boardWork'],
            },
          },
          localContextConnect: { type: 'string' },
          formativeCheckQuestions: { type: 'array', items: { type: 'string' } },
          homeworkTask: { type: 'string' },
          differentiationTip: { type: 'string' },
        },
        required: [
          'lessonTitle',
          'durationMinutes',
          'learningObjectives',
          'priorKnowledge',
          'teachingMaterials',
          'vocabularyFocus',
          'stages',
          'localContextConnect',
          'formativeCheckQuestions',
          'homeworkTask',
          'differentiationTip',
        ],
      };

    case 'question_paper':
      return {
        type: 'object',
        properties: {
          examTitle: { type: 'string' },
          boardLine: { type: 'string' },
          timeAllowed: { type: 'string' },
          totalMarks: { type: 'integer' },
          generalInstructions: { type: 'array', items: { type: 'string' } },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sectionCode: { type: 'string' },
                sectionTitle: { type: 'string' },
                sectionInstruction: { type: 'string' },
                sectionMarks: { type: 'integer' },
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      qNo: { type: 'string' },
                      questionText: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      marks: { type: 'integer' },
                      questionType: { type: 'string' },
                      difficulty: { type: 'string' },
                    },
                    required: ['qNo', 'questionText', 'options', 'marks', 'questionType', 'difficulty'],
                  },
                },
              },
              required: ['sectionCode', 'sectionTitle', 'sectionInstruction', 'sectionMarks', 'questions'],
            },
          },
        },
        required: [
          'examTitle',
          'boardLine',
          'timeAllowed',
          'totalMarks',
          'generalInstructions',
          'sections',
        ],
      };

    case 'answer_key':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          totalMarks: { type: 'integer' },
          markingOverview: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                qNo: { type: 'string' },
                questionRef: { type: 'string' },
                marks: { type: 'integer' },
                modelAnswer: { type: 'string' },
                markingPoints: { type: 'array', items: { type: 'string' } },
                expectedKeywords: { type: 'array', items: { type: 'string' } },
                commonMistakeToWatch: { type: 'string' },
              },
              required: [
                'qNo',
                'questionRef',
                'marks',
                'modelAnswer',
                'markingPoints',
                'expectedKeywords',
                'commonMistakeToWatch',
              ],
            },
          },
          examinerTips: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'totalMarks', 'markingOverview', 'items', 'examinerTips'],
      };
  }
}

function buildLanguageInstruction(lang: K10OutputLang): string {
  if (lang === 'or') {
    return (
      'OUTPUT LANGUAGE: Write strictly in clear, natural Standard Odia (ଶୁଦ୍ଧ ଓଡ଼ିଆ) script suitable for Odisha school students and teachers. ' +
      'Keep standard mathematical symbols, chemical formulas, SI units, and short scientific terms in brackets in English when helpful.'
    );
  }
  if (lang === 'bilingual') {
    return (
      'OUTPUT LANGUAGE: Write in clear English paired naturally with Odia (ଓଡ଼ିଆ) key terms, definitions, and brief explanations in parentheses where helpful for BSE Odisha bilingual classrooms.'
    );
  }
  return (
    'OUTPUT LANGUAGE: Write in crisp, textbook-accurate English suited for the specified BSE Odisha grade level, while preserving authentic Odia terms where listed in the vocabulary list.'
  );
}

function buildArtifactPrompt(params: {
  artifactType: K10ArtifactType;
  role: K10Role;
  className: string;
  subject: string;
  chapterTitle: string;
  customTopic: string;
  difficulty: string;
  questionCount: number;
  totalMarks: number;
  paperContextSummary?: string;
}): string {
  const focusClause = params.customTopic
    ? `\nSpecific sub-topic focus requested: "${params.customTopic}".`
    : '';

  switch (params.artifactType) {
    case 'notes':
      return (
        `Create simplified, student-friendly revision notes strictly bound to this BSE Odisha chapter.${focusClause}\n` +
        `Requirements:\n` +
        `- readingLevel: age-appropriate reading level label for ${params.className}.\n` +
        `- chapterOverview: concise 2–3 sentence friendly summary.\n` +
        `- coreConcepts: 4 to 6 bite-sized concept blocks with simple explanation and a concrete daily-life / Odisha example.\n` +
        `- vocabularyList: 5 to 8 bilingual (English + Odia) key terms strictly from the chapter.\n` +
        `- formulasOrRules: 2 to 5 key rules, formulas, grammar rules, or historical dates (use empty array only if not applicable).\n` +
        `- quickRecapPoints: 4 to 6 crisp bullet takeaways.\n` +
        `- examTips: 3 practical BSE Odisha exam tips.`
      );

    case 'flashcards':
      return (
        `Generate an interactive deck of ${Math.min(12, Math.max(6, params.questionCount))} study flashcards strictly bound to this BSE Odisha chapter.${focusClause}\n` +
        `Requirements:\n` +
        `- Mix definitions, key vocabulary (English ↔ Odia), formulas/rules, and quick conceptual recall.\n` +
        `- Each card must have a concise question/term on front, clear answer on back, a short hint, odiaTerm (authentic Odia equivalent), and a localExample from Odisha daily life or the textbook.\n` +
        `- category: short label like Definition, Formula, Vocabulary, Example, or Fact.`
      );

    case 'quiz':
      return (
        `Generate a chapter-wise multiple-choice quiz with exactly ${Math.min(10, Math.max(4, params.questionCount))} questions (${params.difficulty} difficulty) strictly bound to this BSE Odisha chapter.${focusClause}\n` +
        `Requirements:\n` +
        `- Every question MUST have exactly 4 plausible, distinct options and correctIndex (0, 1, 2, or 3).\n` +
        `- Balance correctIndex across 0–3.\n` +
        `- Include a clear 1–2 sentence explanation referencing the textbook concept/vocabulary and a short conceptTag.`
      );

    case 'slides':
      return (
        `Create a structured ${params.role === 'teacher' ? 'classroom teaching' : 'student revision'} slide deck of 6 to 8 slides strictly bound to this BSE Odisha chapter.${focusClause}\n` +
        `Requirements:\n` +
        `- Slide 1 introduces the chapter, learning goal, and key vocabulary.\n` +
        `- Middle slides break concepts step by step with concise bullets (3–4 short bullets per slide, plain text).\n` +
        `- Include odishaExample (real local context/application), keyTakeaway (1 crisp sentence), blackboardCue (short diagram/board instruction), and speakerNotes (warm natural presenter narration ready for read-aloud).\n` +
        `- Final slide summarizes key revision points and a quick practice prompt.`
      );

    case 'lesson_plan':
      return (
        `Create a ready-to-teach 45-minute BSE Odisha classroom Lesson Plan strictly bound to this chapter.${focusClause}\n` +
        `Requirements:\n` +
        `- learningObjectives: 3 to 4 measurable outcomes suited for ${params.className}.\n` +
        `- priorKnowledge: 2 to 3 prerequisite ideas students should know.\n` +
        `- teachingMaterials: low-cost TLM / classroom items available in Odisha schools (chalkboard, chart, local objects).\n` +
        `- vocabularyFocus: 5 to 6 key English–Odia terms.\n` +
        `- stages: 5 timed classroom stages summing cleanly to 45 minutes (Warm-Up, Concept Introduction, Guided Activity / Board Work, Check for Understanding, Recap & Closure).\n` +
        `- Include localContextConnect, 3 formativeCheckQuestions, homeworkTask, and a differentiationTip for mixed-ability learners.`
      );

    case 'question_paper':
      return (
        `Generate a formal, printable BSE Odisha chapter test question paper for ${params.className} ${params.subject} totaling EXACTLY ${params.totalMarks} marks (${params.difficulty} difficulty).${focusClause}\n` +
        `Requirements:\n` +
        `- boardLine: "BSE Odisha Pattern · ${params.className} · ${params.subject}"\n` +
        `- timeAllowed: proportional to total marks (e.g., 20 marks -> 35 mins, 40 marks -> 1 hour 15 mins, 50 marks -> 1 hour 30 mins, 80 marks -> 2 hours 30 mins).\n` +
        `- Divide into 3 clean sections whose sectionMarks sum EXACTLY to ${params.totalMarks}:\n` +
        `  - Section A: Objective / Multiple-Choice (1 mark each; provide 4 options).\n` +
        `  - Section B: Short Answer Questions (2 or 3 marks each; empty options array).\n` +
        `  - Section C: Long / Application-Based Questions (4 or 5 marks each; empty options array).\n` +
        `- Verify every question's marks inside each section sum to sectionMarks and all sections sum to ${params.totalMarks}.`
      );

    case 'answer_key':
      return (
        `Generate a complete Teacher Answer Key & Step-Wise Marking Rubric for ${params.className} ${params.subject} — ${params.chapterTitle} (Total: ${params.totalMarks} marks, ${params.difficulty} difficulty).${focusClause}\n` +
        (params.paperContextSummary
          ? `MATCH THESE EXACT QUESTIONS FROM THE GENERATED QUESTION PAPER:\n${params.paperContextSummary}\n`
          : `Create a chapter-aligned marking key covering objective, short-answer, and long-answer questions totaling ${params.totalMarks} marks.\n`) +
        `Requirements:\n` +
        `- For every question provide qNo, short questionRef, marks, crisp modelAnswer, step-by-step markingPoints (e.g., "Formula written: 1 mark", "Correct substitution: 1 mark"), expectedKeywords (BSE Odisha terms), and commonMistakeToWatch.\n` +
        `- Include 3 examinerTips for fair and consistent grading.`
      );
  }
}

// ============================================================================
// EXPRESS ROUTE REGISTRATION
// ============================================================================

export function registerBseK10Routes(app: Express): void {
  /**
   * GET /api/k10/taxonomy
   * Returns the strict 3-tier hierarchy: Class (1 to 10) -> Subject -> Chapter/Topic
   * enriched dynamically with live zero-retention PDF vector counts.
   */
  app.get('/api/k10/taxonomy', async (_req: Request, res: Response) => {
    try {
      const sheetChapters = await getSheetChapterSummaries();
      const classes = mergeTaxonomyWithSheetCms(sheetChapters);
      const totalChapters = classes.reduce(
        (sum, c) => sum + c.subjects.reduce((s, subj) => s + subj.chapters.length, 0),
        0
      );
      res.json({
        board: 'BSE Odisha',
        range: 'Classes 1–12 (Google Sheet CMS)',
        totalClasses: classes.length,
        totalChapters,
        indexedChaptersCount: sheetChapters.length,
        vaultChaptersCount: 0,
        classes,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/k10/synthesize
   * Dynamically synthesizes BSE Odisha-grounded notes, flashcards, quizzes, slides,
   * lesson plans, question papers, or answer keys strictly bound to the chosen
   * Class (1–10) -> Subject -> Chapter/Topic and caller's role view.
   */
  app.post('/api/k10/synthesize', requireRole(['teacher', 'admin']), async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        className?: unknown;
        subject?: unknown;
        chapterId?: unknown;
        chapterTitle?: unknown;
        customTopic?: unknown;
        role?: unknown;
        artifactType?: unknown;
        lang?: unknown;
        difficulty?: unknown;
        questionCount?: unknown;
        totalMarks?: unknown;
        paperContext?: unknown;
      };

      const className = sanitizeText(body.className, 24);
      const subject = sanitizeText(body.subject, 80);
      const chapterId = sanitizeText(body.chapterId, 240);
      const chapterTitleInput = sanitizeText(body.chapterTitle, 200);
      const customTopic = sanitizeText(body.customTopic, 200);

      // Server-authoritative role enforcement: never allow a student session to elevate to teacher
      const sessionRole = req.authSession!.role;
      const requestedRole: K10Role = body.role === 'teacher' ? 'teacher' : 'student';
      if (requestedRole === 'teacher' && sessionRole === 'student') {
        res.status(403).json({
          error: 'Access denied (403 Forbidden). Teacher artifacts are restricted to authenticated educators.',
          code: 'ROLE_FORBIDDEN',
        });
        return;
      }
      const role: K10Role = sessionRole === 'student' ? 'student' : requestedRole;
      const artifactTypeRaw = sanitizeText(body.artifactType, 32) as K10ArtifactType;
      const lang: K10OutputLang =
        body.lang === 'or' || body.lang === 'bilingual' ? body.lang : 'en';

      const difficultyRaw = sanitizeText(body.difficulty, 20);
      const difficulty = ['Easy', 'Medium', 'Hard', 'Board Standard'].includes(difficultyRaw)
        ? difficultyRaw
        : 'Medium';

      const questionCountNum = Number(body.questionCount);
      const questionCount = Number.isFinite(questionCountNum)
        ? Math.min(12, Math.max(4, Math.round(questionCountNum)))
        : 6;

      const totalMarksNum = Number(body.totalMarks);
      const totalMarks = [20, 40, 50, 80].includes(totalMarksNum) ? totalMarksNum : 40;

      // Strict Class 1–10 validation
      const classSpec = findClassSpec(className);
      if (!classSpec) {
        res.status(400).json({
          error: 'Please select a valid BSE Odisha class between Class 1 and Class 10.',
        });
        return;
      }

      if (!subject) {
        res.status(400).json({ error: 'Please select a subject for this class.' });
        return;
      }

      // Server-side Role-View Enforcement
      const allowedArtifacts =
        role === 'teacher' ? TEACHER_ALLOWED_ARTIFACTS : STUDENT_ALLOWED_ARTIFACTS;
      if (!allowedArtifacts.includes(artifactTypeRaw)) {
        res.status(403).json({
          error:
            role === 'student'
              ? 'This teaching artifact is restricted to the Teacher View.'
              : 'Unsupported teacher artifact requested.',
        });
        return;
      }

      // Resolve chapter spec from curated taxonomy or Google Sheet CMS
      const subjectSpec = findSubjectSpec(classSpec.id, subject);
      let chapterSpec = findChapterSpec(classSpec.id, subject, chapterId);
      if (!chapterSpec && (chapterId.startsWith('gs-') || chapterId.startsWith('pdf-') || chapterId.startsWith('vpdf-'))) {
        const sheetChapters = await getSheetChapterSummaries();
        const match = sheetChapters.find(
          (i) => i.indexKey === chapterId || i.indexKey === chapterId.slice(4)
        );
        if (match) {
          chapterSpec = {
            id: chapterId,
            chapterNumber: match.chapterNumber ?? 1,
            titleEn: match.chapterName,
            titleOr: match.chapterName,
            topics: match.topics,
            vocabulary: [],
            localExamples: ['Grounded in Google Sheet CMS resources'],
            syllabusScope: `Google Sheet CMS ${match.className} ${match.subject} chapter.`,
            source: 'indexed_pdf',
            indexedChunkCount: match.resourceCount,
          };
        }
      }

      const chapterTitle =
        chapterSpec?.titleEn || chapterTitleInput || customTopic || `${subject} Chapter`;
      const chapterTitleOr = chapterSpec?.titleOr || chapterTitle;

      // Grounding Step: Pull Google Sheet CMS resource links as source context
      const finalRag = await getSheetAiContextBlock({
        className: classSpec.id,
        subject,
        chapter: chapterSpec?.titleEn || chapterTitleInput || undefined,
        topic: customTopic || undefined,
        role,
      });

      // Grounding Step 2: Build strict BSE Odisha syllabus + vocabulary + example binding block
      const vocabBlock =
        chapterSpec && chapterSpec.vocabulary.length > 0
          ? chapterSpec.vocabulary.map((v) => `${v.en} (${v.or})`).join(', ')
          : 'Use standard BSE Odisha terminology in English and Odia.';
      const topicsBlock =
        chapterSpec && chapterSpec.topics.length > 0
          ? chapterSpec.topics.join('; ')
          : chapterTitle;
      const examplesBlock =
        chapterSpec && chapterSpec.localExamples.length > 0
          ? chapterSpec.localExamples.join(' | ')
          : 'Use realistic everyday Odisha school, home, farm, or regional examples.';

      const paperContextSummary =
        typeof body.paperContext === 'string' ? sanitizeText(body.paperContext, 5000) : undefined;

      const groundingBlock = [
        'STRICT BSE ODISHA SYLLABUS BINDING:',
        `- Board: Board of Secondary Education, Odisha (BSE Odisha)`,
        `- Stage: ${classSpec.stage}`,
        `- Class: ${classSpec.id} (${classSpec.labelOr})`,
        `- Subject: ${subjectSpec?.nameEn || subject}${subjectSpec ? ` (${subjectSpec.nameOr}) — Textbook: ${subjectSpec.textbookNameEn}` : ''}`,
        `- Chapter: ${chapterSpec ? `Chapter ${chapterSpec.chapterNumber}: ` : ''}${chapterTitle} (${chapterTitleOr})`,
        `- Syllabus Scope: ${chapterSpec?.syllabusScope || `Aligned with BSE Odisha ${classSpec.id} ${subject} curriculum.`}`,
        `- Core Topics: ${topicsBlock}`,
        `- Required Chapter Vocabulary (English / Odia): ${vocabBlock}`,
        `- Authentic Odisha Examples to Weave In: ${examplesBlock}`,
        finalRag.contextBlock ? `\n${finalRag.contextBlock}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const systemInstruction = [
        'You are a master BSE Odisha curriculum author and classroom educator.',
        'STRICT BOUNDARY RULE: Generate content strictly bound to the selected Class, Subject, and Chapter syllabus, vocabulary, and examples provided below. Do NOT introduce out-of-syllabus higher-grade topics, college jargon, or unrelated boards.',
        buildLanguageInstruction(lang),
        'Return clean, readable plain text inside JSON fields (no raw LaTeX delimiters like $$ or \\frac; use clean Unicode like x², H₂O, √, θ, ½, ×, ÷, °).',
      ].join(' ');

      const userPrompt = `${groundingBlock}\n\n${buildArtifactPrompt({
        artifactType: artifactTypeRaw,
        role,
        className: classSpec.id,
        subject,
        chapterTitle,
        customTopic,
        difficulty,
        questionCount,
        totalMarks,
        paperContextSummary,
      })}`;

      const schema = getArtifactSchema(artifactTypeRaw);
      const ai = getAiClient();

      let parsedContent: Record<string, unknown> | null = null;
      let lastErr: unknown;

      for (const model of SYNTHESIS_MODELS) {
        try {
          const interaction = await ai.interactions.create({
            model,
            store: false,
            system_instruction: systemInstruction,
            input: userPrompt,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
          });
          parsedContent = parseJsonSafe<Record<string, unknown>>(
            interaction.output_text,
            'K-10 synthesis returned an empty response.'
          );
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('404') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('RESOURCE_EXHAUSTED')
          ) {
            continue;
          }
          throw err;
        }
      }

      if (!parsedContent) {
        throw lastErr ?? new Error('Could not synthesize chapter content right now.');
      }

      res.json({
        ok: true,
        metadata: {
          board: 'BSE Odisha',
          className: classSpec.id,
          classLabelOr: classSpec.labelOr,
          stage: classSpec.stage,
          subject: subjectSpec?.nameEn || subject,
          subjectOr: subjectSpec?.nameOr || subject,
          textbook: subjectSpec?.textbookNameEn || `${subject} (BSE Odisha)`,
          chapterId: chapterSpec?.id || chapterId || 'custom',
          chapterNumber: chapterSpec?.chapterNumber,
          chapterTitle,
          chapterTitleOr,
          customTopic: customTopic || null,
          role,
          artifactType: artifactTypeRaw,
          lang,
          difficulty,
          totalMarks: artifactTypeRaw === 'question_paper' || artifactTypeRaw === 'answer_key' ? totalMarks : undefined,
          generatedAt: new Date().toISOString(),
        },
        grounding: {
          mode: finalRag.sources.length > 0 ? 'google_sheet_cms' : 'syllabus_bound',
          indexedSourceCount: finalRag.sources.length,
          sources: finalRag.sources,
          vocabularyUsed: chapterSpec?.vocabulary ?? [],
          localExamples: chapterSpec?.localExamples ?? [],
        },
        content: parsedContent,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
}
