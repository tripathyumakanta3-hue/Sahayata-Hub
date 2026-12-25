import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { formatGeminiError, getAiClient, parseJsonSafe } from './gemini.ts';
import {
  getSheetAiContextBlock,
  getSheetChapterSummaries,
} from './googleSheetCms.ts';
import { findChapterSpec, findClassSpec, findSubjectSpec } from './bseK10Taxonomy.ts';
import {
  appendAuditLog,
  mutateTenantStore,
  requireAuth,
  requireDeveloperManualDelete,
  requireRole,
  sanitizeString,
} from './rbacAuth.ts';
import {
  buildRetryLanguagePrompt,
  buildStrictTlmLanguageDirective,
  getTlmLanguageDisplayName,
  isTlmLanguage,
  validateTlmLanguage,
  type TlmLanguage,
} from './tlmLanguageValidator.ts';
import {
  VALID_TLM_ASSET_TYPES,
  createTlmAsset,
  deleteTlmAsset,
  getTlmAssetById,
  listTlmAssets,
  toStudentSafeAsset,
  updateTlmAsset,
  type TlmAssetType,
} from './tlmStore.ts';
import { getStudentById, sanitizeEntityId, verifyHierarchyLink } from './tenantHierarchyStore.ts';

const TLM_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
const MAX_LANG_RETRIES = 2;
const TLM_AUDIO_DIR = path.resolve(process.cwd(), 'data', 'tlm-audio');
const SAFE_AUDIO_FILE_RE = /^tlm-[0-9]+-[a-f0-9]+(?:-s[0-9]{1,2})?\.wav$/;

type VideoDurationMode = 'auto' | 'short' | 'medium' | 'deep';
const VIDEO_THEME_ACCENTS = ['emerald', 'sky', 'amber', 'violet', 'rose'] as const;

function parseVideoDurationMode(raw: unknown): VideoDurationMode {
  if (raw === 'short' || raw === 'medium' || raw === 'deep') return raw;
  return 'auto';
}

function formatVideoDurationLabel(totalSec: number, sceneCount: number): string {
  const safeSec = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  const timeText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  return `~${timeText} · ${sceneCount} scenes`;
}

/** Reads exact duration in seconds from a RIFF/WAVE header without external libraries. */
function getWavDurationSec(wav: Buffer): number {
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    return 0;
  }
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString('ascii', offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ' && offset + 20 <= wav.length) {
      byteRate = wav.readUInt32LE(offset + 16);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  if (byteRate <= 0 || dataSize <= 0) {
    // Fallback for 24kHz mono 16-bit PCM (48,000 bytes/sec)
    return Math.max(1, Math.round((Math.max(0, wav.length - 44) / 48000) * 10) / 10);
  }
  return Math.max(1, Math.round((dataSize / byteRate) * 10) / 10);
}

let cachedAudioAi: ReturnType<typeof getAiClient> | null = null;
function getAudioAi(): ReturnType<typeof getAiClient> {
  if (!cachedAudioAi) {
    // gemini-3.8-flash-tts requires v1beta (SDK 3.x defaults to v1).
    cachedAudioAi = getAiClient('v1beta');
  }
  return cachedAudioAi;
}

function isValidAssetType(value: unknown): value is TlmAssetType {
  return typeof value === 'string' && (VALID_TLM_ASSET_TYPES as readonly string[]).includes(value);
}

function sanitizeSafePdfUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getTlmSchema(assetType: TlmAssetType): Record<string, unknown> {
  switch (assetType) {
    case 'lesson_plan':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          durationMinutes: { type: 'integer' },
          learningObjectives: { type: 'array', items: { type: 'string' } },
          materialsNeeded: { type: 'array', items: { type: 'string' } },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stepNumber: { type: 'integer' },
                phaseTitle: { type: 'string' },
                durationMinutes: { type: 'integer' },
                teacherAction: { type: 'string' },
                studentActivity: { type: 'string' },
              },
              required: ['stepNumber', 'phaseTitle', 'durationMinutes', 'teacherAction', 'studentActivity'],
            },
          },
          assessmentCheck: { type: 'string' },
          homeworkTask: { type: 'string' },
        },
        required: [
          'title',
          'summary',
          'durationMinutes',
          'learningObjectives',
          'materialsNeeded',
          'steps',
          'assessmentCheck',
          'homeworkTask',
        ],
      };

    case 'notes':
    case 'chapter_pdf':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                points: { type: 'array', items: { type: 'string' } },
                example: { type: 'string' },
              },
              required: ['heading', 'points', 'example'],
            },
          },
          keyTerms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                term: { type: 'string' },
                meaning: { type: 'string' },
              },
              required: ['term', 'meaning'],
            },
          },
          recapPoints: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'summary', 'sections', 'keyTerms', 'recapPoints'],
      };

    case 'slides':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          slides: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                slideNumber: { type: 'integer' },
                heading: { type: 'string' },
                layoutBlueprint: { type: 'string' },
                bullets: { type: 'array', items: { type: 'string' } },
                visualIdea: { type: 'string' },
                speakerNotes: { type: 'string' },
              },
              required: ['slideNumber', 'heading', 'layoutBlueprint', 'bullets', 'visualIdea', 'speakerNotes'],
            },
          },
        },
        required: ['title', 'summary', 'slides'],
      };

    case 'flashcards':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cardNumber: { type: 'integer' },
                front: { type: 'string' },
                back: { type: 'string' },
                hint: { type: 'string' },
              },
              required: ['cardNumber', 'front', 'back', 'hint'],
            },
          },
        },
        required: ['title', 'summary', 'cards'],
      };

    case 'quiz':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionNumber: { type: 'integer' },
                questionType: {
                  type: 'string',
                  enum: ['mcq', 'true_false', 'assertion_reason', 'short_concept'],
                },
                difficulty: {
                  type: 'string',
                  enum: ['easy', 'medium', 'hard'],
                },
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                correctAnswerText: { type: 'string' },
                diagnosticHint: { type: 'string' },
                explanation: { type: 'string' },
              },
              required: [
                'questionNumber',
                'questionType',
                'difficulty',
                'question',
                'options',
                'correctIndex',
                'correctAnswerText',
                'diagnosticHint',
                'explanation',
              ],
            },
          },
        },
        required: ['title', 'summary', 'questions'],
      };

    case 'simulation':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          learningGoal: { type: 'string' },
          instructions: { type: 'string' },
          variables: { type: 'array', items: { type: 'string' } },
          subjectTag: { type: 'string' },
          htmlCode: { type: 'string' },
        },
        required: ['title', 'summary', 'learningGoal', 'instructions', 'variables', 'subjectTag', 'htmlCode'],
      };

    case 'audio_overview':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          durationLabel: { type: 'string' },
          dialogue: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speaker: { type: 'string' },
                role: { type: 'string', enum: ['teacher', 'student'] },
                style: { type: 'string' },
                line: { type: 'string' },
              },
              required: ['speaker', 'role', 'style', 'line'],
            },
          },
          keyTakeaways: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'summary', 'durationLabel', 'dialogue', 'keyTakeaways'],
      };

    case 'video_overview':
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          durationLabel: { type: 'string' },
          totalDurationSec: { type: 'integer' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sceneNumber: { type: 'integer' },
                heading: { type: 'string' },
                durationSec: { type: 'integer' },
                visualDescription: { type: 'string' },
                narration: { type: 'string' },
                onScreenText: { type: 'string' },
                bulletPoints: { type: 'array', items: { type: 'string' } },
                funAnalogy: { type: 'string' },
                themeAccent: {
                  type: 'string',
                  enum: ['emerald', 'sky', 'amber', 'violet', 'rose'],
                },
              },
              required: [
                'sceneNumber',
                'heading',
                'durationSec',
                'visualDescription',
                'narration',
                'onScreenText',
                'bulletPoints',
                'funAnalogy',
                'themeAccent',
              ],
            },
          },
        },
        required: ['title', 'summary', 'durationLabel', 'totalDurationSec', 'scenes'],
      };
  }
}

function buildAssetTaskPrompt(
  assetType: TlmAssetType,
  itemCount: number,
  videoDurationMode: VideoDurationMode = 'auto'
): string {
  switch (assetType) {
    case 'lesson_plan':
      return 'Create a concise, classroom-ready 40–45 minute Lesson Plan with 5 clear sequential phases, 2–3 learning objectives, practical materials needed, assessment check, and short homework task.';
    case 'notes':
      return 'Create structured Chapter Revision Notes with 4–6 hierarchical numbered sections (e.g., "1. Core Concept", "1.1 Key Mechanism"). Inside every bullet point, wrap essential terms and definitions in **double asterisks** (e.g., **Photosynthesis** converts light energy). Include 1 real-life example per section, 5–7 key terms with crisp meanings, and 4–5 quick recap points.';
    case 'chapter_pdf':
      return 'Create a printable Chapter Study Handout (ready for PDF export) with 4–6 hierarchical numbered sections, **bold key terms** in bullet points, everyday examples, 5–7 key terms, and concise exam recap points.';
    case 'slides':
      return `Create a polished architectural classroom Slide Deck outline with exactly ${Math.max(6, Math.min(10, itemCount))} slides. Each slide MUST include: a clear heading, a specific layoutBlueprint (e.g., "Two-Column Comparison", "Central Diagram + Callouts", "Timeline Flow", "Formula Hero + Worked Example"), 3–4 crisp scannable bullets (wrap **key terms**), a concrete visualIdea, and practical teacher speakerNotes.`;
    case 'flashcards':
      return `Create exactly ${Math.max(8, Math.min(14, itemCount))} active-recall Flashcards extracting core facts, formulas, and definitions. Every card MUST have a focused recall prompt/question on "front", a concise accurate answer on "back", and a short memory cue on "hint".`;
    case 'quiz':
      return `Create a balanced diagnostic Quiz with exactly ${Math.max(6, Math.min(10, itemCount))} questions mixing questionType values: at least 3 "mcq" (4 options, valid 0–3 correctIndex), 1–2 "true_false" (2 options: True/False localized, valid 0–1 correctIndex), 1–2 "assertion_reason" (4 standard options, valid 0–3 correctIndex), and 1–2 "short_concept" (empty options array [], correctIndex 0, crisp model answer in correctAnswerText). Balance difficulty across "easy", "medium", and "hard". Always provide a helpful diagnosticHint and a clear conceptual explanation diagnosing common mistakes.`;
    case 'simulation':
      return [
        'Build a complete, self-contained, responsive interactive HTML5 educational simulation inside the "htmlCode" field (valid <!DOCTYPE html> document with embedded <style> and <script>).',
        'Design rules for "htmlCode":',
        '- Zero external CDN scripts, fonts, or network requests — must work completely offline inside a sandboxed iframe.',
        '- Clean bright lab aesthetic (white/slate cards, emerald #065f46 & sky #0284c7 accents, system-ui font, responsive grid layout).',
        '- Include an interactive HTML5 <canvas> or inline <svg> visualization that animates smoothly with requestAnimationFrame when playing.',
        '- Include labeled range sliders/controls showing live numeric values with units, plus Play/Pause and Reset buttons.',
        '- Include live numeric telemetry readouts showing calculated physical/mathematical outputs updating immediately as sliders move.',
        '- Keep labels inside the simulation concise and easy for school students to understand; match the target language for visible UI headings/labels where natural (keep HTML/CSS/JS code valid ASCII).',
        '- Populate "learningGoal", "instructions", "variables" (list of control names & units), and "subjectTag" strictly in the target language.',
      ].join('\n');
    case 'audio_overview':
      return [
        'Create a NotebookLM-grade conversational 2-speaker educational podcast script (10–14 lively turns) strictly alternating between an engaging Teacher (role: "teacher") and a curious, perceptive Student (role: "student").',
        'Dialogue requirements:',
        '- Replace monologue lecturing with genuine turn-taking, warm pacing, probing questions from both Teacher and Student, brief everyday analogies, and natural check-ins.',
        '- Weave subtle, natural vocal cues sparingly where authentic: short backchanneling like |mhm| or |yeah| and occasional <breath> pauses (do not overuse).',
        '- Give each turn a short English delivery style tag in "style" (e.g., "Warm, curious teacher", "Thoughtful, excited student", "Encouraging, reflective").',
        '- Include 4–5 crisp keyTakeaways summarizing the core understanding.',
      ].join('\n');
    case 'video_overview': {
      const lengthRule =
        videoDurationMode === 'short'
          ? 'Target ~1.5 to 2.5 minutes total across 5–6 complete scenes.'
          : videoDurationMode === 'medium'
            ? 'Target ~3.5 to 5 minutes total across 8–10 rich scenes.'
            : videoDurationMode === 'deep'
              ? 'Target ~6 to 8 minutes total across 11–14 thorough scenes covering every formula, example, common mistake, and recap.'
              : 'Use FLEXIBLE duration (typically 6–12 scenes, ~2 to 7 minutes total) — take as many scenes as needed so the ENTIRE topic is explained completely without skipping or rushing any idea.';
      return [
        'Create a NotebookLM-style animated Video Overview storyboard that feels like a warm, friendly explainer video made specially for school students.',
        lengthRule,
        'Kid-friendly explanation rules (MANDATORY):',
        '- Use VERY SIMPLE, everyday, friendly words that a child can easily picture and understand on the first listen.',
        '- Whenever you introduce a big/scientific term, immediately explain it in simple kid-friendly words using a familiar everyday analogy (e.g., playground, kitchen, village pond, bicycle, torchlight).',
        '- Keep sentences short, lively, warm, and conversational — speak directly to the student ("Imagine...", "Have you ever noticed...").',
        '- Avoid stiff textbook jargon or dry bullet reading.',
        'Per-scene structure:',
        '- "onScreenText": short, catchy headline phrase (4–8 words) displayed boldly on the video frame.',
        '- "bulletPoints": 2–3 very short kid-friendly takeaway lines (max 8–12 words each) shown on the slide.',
        '- "funAnalogy": 1 simple, memorable everyday comparison/example for kids.',
        '- "narration": full warm spoken voiceover (3–5 short friendly sentences, ~20–40 seconds spoken pacing) that explains the idea clearly.',
        '- "durationSec": realistic spoken duration in seconds (18–45 sec per scene matching narration length).',
        '- "visualDescription": clear description of what the animated slide/diagram shows.',
        '- "themeAccent": rotate across "emerald", "sky", "amber", "violet", and "rose" for visual variety.',
        '- Include an inviting Intro hook scene, step-by-step concept scenes, a fun "Did You Know / Real-Life" scene, and a cheerful Recap & Quick Question ending scene.',
      ].join('\n');
    }
  }
}

async function callGeminiTlm(
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const ai = getAiClient();
  let lastErr: unknown;
  for (const model of TLM_MODELS) {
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
      return parseJsonSafe<Record<string, unknown>>(
        interaction.output_text,
        'Teaching TLM generator returned an empty response.'
      );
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
  throw lastErr ?? new Error('Teaching TLM generation service is temporarily busy.');
}

export function registerTlmRoutes(app: Express): void {
  /**
   * POST /api/tlm/generate (TEACHER & ADMIN ONLY)
   * Generates a single TLM asset strictly enforced in Odia ('or'), Hindi ('hi'), or English ('en').
   * Validates Unicode script on the output and retries if language drifts.
   */
  app.post('/api/tlm/generate', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as {
        className?: unknown;
        subject?: unknown;
        chapterId?: unknown;
        chapterTitle?: unknown;
        customFocus?: unknown;
        assetType?: unknown;
        language?: unknown;
        itemCount?: unknown;
        videoDurationMode?: unknown;
        publishImmediately?: unknown;
        forceRegenerate?: unknown;
      };

      // Explicit required language selector validation (NEVER silently default!)
      if (!isTlmLanguage(body.language)) {
        res.status(400).json({
          error: 'Please explicitly select a target language: Odia (or), Hindi (hi), or English (en).',
          code: 'LANGUAGE_REQUIRED',
        });
        return;
      }
      const language: TlmLanguage = body.language;

      if (!isValidAssetType(body.assetType)) {
        res.status(400).json({
          error: 'Please select a valid TLM asset type.',
          code: 'INVALID_ASSET_TYPE',
        });
        return;
      }
      const assetType: TlmAssetType = body.assetType;

      const classNameRaw = sanitizeString(body.className, 32);
      const classSpec = findClassSpec(classNameRaw);
      const className = classSpec?.id || classNameRaw;
      const subject = sanitizeString(body.subject, 80);
      const chapterId = sanitizeString(body.chapterId, 240);
      const chapterTitleInput = sanitizeString(body.chapterTitle, 200);
      const customFocus = sanitizeString(body.customFocus, 240);
      const itemCountNum = Number(body.itemCount);
      const itemCount = Number.isFinite(itemCountNum) ? Math.round(itemCountNum) : 8;
      const videoDurationMode = parseVideoDurationMode(body.videoDurationMode);

      if (!className || !subject) {
        res.status(400).json({
          error: 'Class and Subject are required to generate a TLM asset.',
        });
        return;
      }

      const subjectSpec = findSubjectSpec(className, subject);
      let chapterSpec = findChapterSpec(className, subject, chapterId);

      if (!chapterSpec && (chapterId.startsWith('gs-') || chapterId.startsWith('pdf-'))) {
        const indexed = await getSheetChapterSummaries();
        const match = indexed.find(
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
            localExamples: [],
            syllabusScope: `Google Sheet CMS ${match.className} ${match.subject} chapter.`,
            source: 'indexed_pdf',
            indexedChunkCount: match.resourceCount,
          };
        }
      }

      const chapterTitle = chapterSpec?.titleEn || chapterTitleInput || `${subject} Chapter`;
      const resolvedChapterId = chapterSpec?.id || chapterId || `custom-${subject.toLowerCase()}`;
      const resolvedPdfVaultId: string | undefined = undefined;

      // Cache-First Generation check
      if (body.forceRegenerate !== true) {
        const existingList = await listTlmAssets({
          schoolId: session.schoolId,
          className,
          subject: subjectSpec?.nameEn || subject,
          chapterId: resolvedChapterId,
          assetType,
          language,
        });
        const cached = existingList[0];
        if (cached) {
          res.json({
            ok: true,
            asset: cached,
            cacheHit: true,
            generationSource: cached.generationSource || 'rag_vault',
            languageCheck: {
              language,
              scriptMatchPercent: 100,
              groundedChunkCount: cached.groundedChunkCount ?? 0,
            },
          });
          return;
        }
      }

      const generationSource: 'rag_vault' | 'direct_pdf_vault' | 'hybrid' = 'rag_vault';

      const ragResult = await getSheetAiContextBlock({
        className,
        subject,
        chapter: chapterSpec?.titleEn || chapterTitleInput || undefined,
        topic: customFocus || undefined,
        role: 'teacher',
      });

      const langDirective = buildStrictTlmLanguageDirective(language);
      const schema = getTlmSchema(assetType);

      const baseSystemInstruction = [
        'You are an expert school educator creating high-quality Teaching-Learning Material (TLM) aligned with BSE Odisha / NCERT classrooms.',
        langDirective,
        'Do NOT include raw LaTeX delimiters (like $$ or \\frac); use clean Unicode symbols (x², H₂O, √, θ, ×, ÷, °).',
        'Do NOT include internal metadata tags, author names, or developer labels.',
      ].join(' ');

      const baseUserPrompt = [
        `Target Language (MANDATORY): ${getTlmLanguageDisplayName(language)}`,
        `Class: ${className}`,
        `Subject: ${subjectSpec?.nameEn || subject}`,
        `Chapter: ${chapterTitle}`,
        chapterSpec?.topics?.length ? `Core Topics: ${chapterSpec.topics.join('; ')}` : '',
        customFocus ? `Teacher Focus Note: ${customFocus}` : '',
        ragResult.contextBlock ? `\n${ragResult.contextBlock}` : '',
        `\nTASK:\n${buildAssetTaskPrompt(assetType, itemCount, videoDurationMode)}`,
        `\nFINAL CHECK: Confirm every single text field in your JSON response is strictly in ${getTlmLanguageDisplayName(language)}.`,
      ]
        .filter(Boolean)
        .join('\n');

      let parsed: Record<string, unknown> | null = null;
      let validation = validateTlmLanguage({}, language);
      let promptForAttempt = baseUserPrompt;

      for (let attempt = 0; attempt <= MAX_LANG_RETRIES; attempt += 1) {
        let candidate: Record<string, unknown>;
        try {
          candidate = await callGeminiTlm(baseSystemInstruction, promptForAttempt, schema);
        } catch (genErr) {
          const msg = genErr instanceof Error ? genErr.message : String(genErr);
          const is429 =
            (genErr as { status?: number })?.status === 429 ||
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.toLowerCase().includes('quota');
          if (is429) {
            res.status(429).json({
              error:
                'Gemini API quota temporarily reached (429). Your uploaded PDF and indexed vectors remain safely preserved in the internal vault.',
              code: 'QUEUED_QUOTA_PAUSED',
            });
            return;
          }
          throw genErr;
        }
        // For HTML simulations, validate only localized prose fields — never HTML/CSS/JS keywords.
        // For audio_overview, exclude English TTS style direction tags from script-ratio check.
        let payloadToValidate: Record<string, unknown> = candidate;
        if (assetType === 'simulation') {
          const { htmlCode: _html, subjectTag: _tag, ...textFields } = candidate;
          void _html;
          void _tag;
          payloadToValidate = textFields;
        } else if (assetType === 'audio_overview' && Array.isArray(candidate.dialogue)) {
          payloadToValidate = {
            ...candidate,
            dialogue: candidate.dialogue.map((turn) => {
              const t = (turn ?? {}) as Record<string, unknown>;
              return { speaker: t.speaker, line: t.line };
            }),
          };
        } else if (assetType === 'video_overview' && Array.isArray(candidate.scenes)) {
          payloadToValidate = {
            title: candidate.title,
            summary: candidate.summary,
            scenes: candidate.scenes.map((sc) => {
              const s = (sc ?? {}) as Record<string, unknown>;
              return {
                heading: s.heading,
                onScreenText: s.onScreenText,
                narration: s.narration,
                bulletPoints: s.bulletPoints,
                funAnalogy: s.funAnalogy,
              };
            }),
          };
        }
        const check = validateTlmLanguage(payloadToValidate, language);
        parsed = candidate;
        validation = check;
        if (check.valid) break;
        promptForAttempt = `${baseUserPrompt}\n\n${buildRetryLanguagePrompt(language, check.offendingFields)}`;
      }

      if (!parsed || !validation.valid) {
        res.status(422).json({
          error:
            validation.reason ||
            `Could not verify strict ${getTlmLanguageDisplayName(language)} output. Please retry.`,
          code: 'LANGUAGE_VALIDATION_FAILED',
          expectedLanguage: language,
          detectedLanguage: validation.detectedLang,
          offendingFields: validation.offendingFields,
        });
        return;
      }

      // Normalize simulation HTML safety minimally (ensure valid document wrapper)
      if (assetType === 'simulation') {
        const rawHtml = typeof parsed.htmlCode === 'string' ? parsed.htmlCode.trim() : '';
        if (!rawHtml) {
          res.status(422).json({
            error: 'Generated simulation did not include HTML content. Please retry.',
            code: 'SIMULATION_HTML_MISSING',
          });
          return;
        }
        parsed.htmlCode = rawHtml;
      }

      // Normalize video_overview duration and scene accents cleanly
      if (assetType === 'video_overview' && Array.isArray(parsed.scenes)) {
        const normalizedScenes = parsed.scenes.map((sc, idx) => {
          const obj = (sc ?? {}) as Record<string, unknown>;
          const dur = Number(obj.durationSec);
          const safeDur = Number.isFinite(dur) ? Math.max(12, Math.min(75, Math.round(dur))) : 25;
          const accentRaw = String(obj.themeAccent ?? '');
          const accent = (VIDEO_THEME_ACCENTS as readonly string[]).includes(accentRaw)
            ? accentRaw
            : VIDEO_THEME_ACCENTS[idx % VIDEO_THEME_ACCENTS.length];
          const bullets = Array.isArray(obj.bulletPoints)
            ? obj.bulletPoints.map((b) => String(b).trim()).filter(Boolean).slice(0, 4)
            : [];
          return {
            ...obj,
            sceneNumber: idx + 1,
            durationSec: safeDur,
            bulletPoints: bullets,
            funAnalogy: typeof obj.funAnalogy === 'string' ? obj.funAnalogy.trim() : '',
            themeAccent: accent,
          };
        });
        const totalDurationSec = normalizedScenes.reduce((acc, s) => acc + s.durationSec, 0);
        parsed.scenes = normalizedScenes;
        parsed.totalDurationSec = totalDurationSec;
        parsed.targetDurationMode = videoDurationMode;
        parsed.durationLabel = formatVideoDurationLabel(totalDurationSec, normalizedScenes.length);
      }

      // Normalize quiz questions safely across MCQ / True-False / Assertion-Reason / Short Concept
      if (assetType === 'quiz' && Array.isArray(parsed.questions)) {
        parsed.questions = parsed.questions.map((q, idx) => {
          const obj = (q ?? {}) as Record<string, unknown>;
          const qType =
            obj.questionType === 'true_false' ||
            obj.questionType === 'assertion_reason' ||
            obj.questionType === 'short_concept'
              ? obj.questionType
              : 'mcq';
          const options =
            qType === 'short_concept'
              ? []
              : Array.isArray(obj.options)
                ? obj.options.slice(0, qType === 'true_false' ? 2 : 4).map((o) => String(o))
                : [];
          const ci = Number(obj.correctIndex);
          const safeIndex =
            options.length > 0 && Number.isFinite(ci)
              ? Math.max(0, Math.min(options.length - 1, Math.round(ci)))
              : 0;
          const answerText =
            typeof obj.correctAnswerText === 'string' && obj.correctAnswerText.trim()
              ? obj.correctAnswerText.trim()
              : options[safeIndex] ?? '';
          return {
            ...obj,
            questionType: qType,
            questionNumber: idx + 1,
            options,
            correctIndex: safeIndex,
            correctAnswerText: answerText,
          };
        });
      }

      const publishImmediately = body.publishImmediately === true;
      const title =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 200)
          : chapterTitle;
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 600)
          : '';
      const now = new Date().toISOString();

      const saved = await createTlmAsset({
        schoolId: session.schoolId,
        teacherId: session.teacherId || undefined,
        className,
        subject: subjectSpec?.nameEn || subject,
        chapterId: resolvedChapterId,
        chapterTitle,
        assetType,
        language,
        title,
        summary,
        content: parsed,
        pdfUrl: null,
        status: publishImmediately ? 'published' : 'draft',
        authorUid: session.uid,
        authorName: session.displayName,
        publishedBy: publishImmediately ? session.displayName : null,
        publishedAt: publishImmediately ? now : null,
        groundedChunkCount: ragResult.sources.length,
        ...(resolvedPdfVaultId ? { pdfVaultId: resolvedPdfVaultId } : {}),
        generationSource,
      });

      await mutateTenantStore((store) => {
        appendAuditLog(store, session.schoolId, {
          actorUid: session.uid,
          actorRole: session.role,
          actorName: session.displayName,
          action: publishImmediately ? 'TLM_CREATED_AND_PUBLISHED' : 'TLM_DRAFT_CREATED',
          target: `${className} · ${subject} · ${chapterTitle}`,
          details: `Generated ${assetType} in ${getTlmLanguageDisplayName(language)} via ${generationSource} (${Math.round(validation.targetScriptRatio * 100)}% script match)`,
        });
      });

      res.json({
        ok: true,
        asset: saved,
        cacheHit: false,
        generationSource,
        languageCheck: {
          language,
          scriptMatchPercent: Math.round(validation.targetScriptRatio * 100),
          groundedChunkCount: ragResult.sources.length,
        },
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/tlm/assets/chapter-pdf (TEACHER & ADMIN ONLY)
   * Attaches a curated Chapter PDF resource link/note to a Class -> Subject -> Chapter.
   */
  app.post('/api/tlm/assets/chapter-pdf', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as {
        className?: unknown;
        subject?: unknown;
        chapterId?: unknown;
        chapterTitle?: unknown;
        language?: unknown;
        title?: unknown;
        summary?: unknown;
        pdfUrl?: unknown;
        publishImmediately?: unknown;
      };

      if (!isTlmLanguage(body.language)) {
        res.status(400).json({ error: 'Please select Odia, Hindi, or English.' });
        return;
      }
      const className = sanitizeString(body.className, 32);
      const subject = sanitizeString(body.subject, 80);
      const chapterId = sanitizeString(body.chapterId, 240);
      const chapterTitle = sanitizeString(body.chapterTitle, 200);
      const title = sanitizeString(body.title, 200);
      const summary = sanitizeString(body.summary, 600);
      const safePdfUrl = sanitizeSafePdfUrl(body.pdfUrl);

      if (!className || !subject || !chapterTitle || !title) {
        res.status(400).json({ error: 'Class, Subject, Chapter, and PDF Title are required.' });
        return;
      }
      if (body.pdfUrl && !safePdfUrl) {
        res.status(400).json({ error: 'PDF URL must be a valid http:// or https:// link.' });
        return;
      }

      const publishImmediately = body.publishImmediately === true;
      const now = new Date().toISOString();
      const saved = await createTlmAsset({
        schoolId: session.schoolId,
        teacherId: session.teacherId || undefined,
        className,
        subject,
        chapterId: chapterId || `pdf-${Date.now()}`,
        chapterTitle,
        assetType: 'chapter_pdf',
        language: body.language,
        title,
        summary,
        content: {
          title,
          summary,
          sections: [],
          keyTerms: [],
          recapPoints: [],
        },
        pdfUrl: safePdfUrl,
        status: publishImmediately ? 'published' : 'draft',
        authorUid: session.uid,
        authorName: session.displayName,
        publishedBy: publishImmediately ? session.displayName : null,
        publishedAt: publishImmediately ? now : null,
        groundedChunkCount: 0,
      });

      res.json({ ok: true, asset: saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save Chapter PDF entry.';
      res.status(500).json({ error: msg });
    }
  });

  /**
   * GET /api/tlm/assets (TEACHER & ADMIN ONLY)
   * Lists all drafts and published assets in the teacher's school.
   */
  app.get('/api/tlm/assets', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    const session = req.authSession!;
    const className = sanitizeString(req.query.className, 32) || undefined;
    const subject = sanitizeString(req.query.subject, 80) || undefined;
    const chapterId = sanitizeString(req.query.chapterId, 240) || undefined;
    const assetType = isValidAssetType(req.query.assetType) ? req.query.assetType : undefined;
    const language = isTlmLanguage(req.query.language) ? req.query.language : undefined;
    const status =
      req.query.status === 'draft' || req.query.status === 'published'
        ? req.query.status
        : undefined;

    const assets = await listTlmAssets({
      schoolId: session.schoolId,
      className,
      subject,
      chapterId,
      assetType,
      language,
      status,
    });
    res.json({ ok: true, assets });
  });

  /**
   * PUT /api/tlm/assets/:id (TEACHER & ADMIN ONLY)
   * Saves inline teacher edits to a TLM asset.
   */
  app.put('/api/tlm/assets/:id', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    const session = req.authSession!;
    const id = sanitizeString(req.params.id, 128);
    const body = (req.body ?? {}) as {
      title?: unknown;
      summary?: unknown;
      content?: unknown;
      pdfUrl?: unknown;
    };

    const existing = await getTlmAssetById(id, session.schoolId);
    if (!existing) {
      res.status(404).json({ error: 'TLM asset not found in your school.' });
      return;
    }

    const patch: {
      title?: string;
      summary?: string;
      content?: Record<string, unknown>;
      pdfUrl?: string | null;
    } = {};

    if (typeof body.title === 'string' && body.title.trim()) {
      patch.title = sanitizeString(body.title, 200);
    }
    if (typeof body.summary === 'string') {
      patch.summary = sanitizeString(body.summary, 600);
    }
    if (body.content && typeof body.content === 'object' && !Array.isArray(body.content)) {
      patch.content = body.content as Record<string, unknown>;
    }
    if (body.pdfUrl !== undefined) {
      patch.pdfUrl = body.pdfUrl === null || body.pdfUrl === '' ? null : sanitizeSafePdfUrl(body.pdfUrl);
    }

    const updated = await updateTlmAsset(id, session.schoolId, patch);
    if (!updated) {
      res.status(404).json({ error: 'TLM asset not found.' });
      return;
    }
    res.json({ ok: true, asset: updated });
  });

  /**
   * POST /api/tlm/assets/:id/publish (TEACHER & ADMIN ONLY)
   * Transitions a TLM asset between draft and published.
   */
  app.post('/api/tlm/assets/:id/publish', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    const session = req.authSession!;
    const id = sanitizeString(req.params.id, 128);
    const nextStatus = req.body?.status === 'draft' ? 'draft' : 'published';
    const now = new Date().toISOString();

    const updated = await updateTlmAsset(id, session.schoolId, {
      status: nextStatus,
      publishedBy: nextStatus === 'published' ? session.displayName : null,
      publishedAt: nextStatus === 'published' ? now : null,
    });
    if (!updated) {
      res.status(404).json({ error: 'TLM asset not found in your school.' });
      return;
    }

    await mutateTenantStore((store) => {
      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: session.role,
        actorName: session.displayName,
        action: nextStatus === 'published' ? 'TLM_PUBLISHED' : 'TLM_UNPUBLISHED',
        target: `${updated.className} · ${updated.subject} · ${updated.chapterTitle}`,
        details: `${nextStatus === 'published' ? 'Published' : 'Moved to draft'} ${updated.assetType} (${updated.language})`,
      });
    });

    res.json({ ok: true, asset: updated });
  });

  /**
   * DELETE /api/tlm/assets/:id (DEVELOPER ONLY — explicit manual deletion only)
   */
  app.delete('/api/tlm/assets/:id', requireDeveloperManualDelete, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const id = sanitizeString(req.params.id, 128);
    const deleted = await deleteTlmAsset(id, session.schoolId);
    if (!deleted) {
      res.status(404).json({ error: 'TLM asset not found in your school.' });
      return;
    }
    res.json({ ok: true, deletedBy: session.email || 'developer', deletedAt: new Date().toISOString() });
  });

  /**
   * GET /api/tlm/published (ALL AUTHENTICATED ROLES — READ-ONLY)
   * Students Hub reads strictly teacher-published assets filtered by Class -> Subject -> Chapter.
   * Drafts and internal metadata are never returned.
   */
  app.get('/api/tlm/published', requireAuth, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const className = sanitizeString(req.query.className, 32) || undefined;
    const subject = sanitizeString(req.query.subject, 80) || undefined;
    const chapterId = sanitizeString(req.query.chapterId, 240) || undefined;
    const assetType = isValidAssetType(req.query.assetType) ? req.query.assetType : undefined;
    const language = isTlmLanguage(req.query.language) ? req.query.language : undefined;

    const studentIdHeader =
      typeof req.headers['x-student-id'] === 'string' ? sanitizeEntityId(req.headers['x-student-id']) : '';
    const studentIdQuery =
      typeof req.query.studentId === 'string' ? sanitizeEntityId(req.query.studentId) : '';
    if (studentIdHeader && studentIdQuery && studentIdHeader !== studentIdQuery) {
      res.status(403).json({
        error: `Access denied: cannot query published materials for Student ID "${studentIdQuery}" from session "${studentIdHeader}".`,
        code: 'CROSS_STUDENT_DENIED',
      });
      return;
    }

    const activeStudentId = studentIdQuery || studentIdHeader || session.studentId || '';
    let scopedTeacherId =
      typeof req.query.teacherId === 'string'
        ? sanitizeEntityId(req.query.teacherId)
        : session.teacherId || '';

    if (activeStudentId) {
      const student = await getStudentById(activeStudentId);
      if (student) {
        if (student.schoolId !== session.schoolId) {
          res.status(403).json({
            error: `Tenant isolation violation: Student "${activeStudentId}" does not belong to school "${session.schoolId}".`,
            code: 'CROSS_SCHOOL_DENIED',
          });
          return;
        }
        const link = await verifyHierarchyLink({
          schoolId: session.schoolId,
          teacherId: scopedTeacherId || student.teacherId,
          studentId: activeStudentId,
        });
        if (!link.valid) {
          res.status(403).json({
            error: link.reason || 'Invalid school -> teacher -> student link.',
            code: 'HIERARCHY_MISMATCH',
          });
          return;
        }
        scopedTeacherId = student.teacherId;
      }
    }

    // Lesson plans are strictly teacher-facing and never exposed to students
    if (session.role === 'student' && assetType === 'lesson_plan') {
      res.json({ ok: true, assets: [] });
      return;
    }

    const assets = await listTlmAssets({
      schoolId: session.schoolId,
      teacherId: scopedTeacherId || undefined,
      status: 'published',
      className,
      subject,
      chapterId,
      assetType,
      language,
    });
    const visibleAssets =
      session.role === 'student'
        ? assets.filter((a) => a.assetType !== 'lesson_plan')
        : assets;
    res.json({
      ok: true,
      scope: {
        schoolId: session.schoolId,
        teacherId: scopedTeacherId || null,
        studentId: activeStudentId || null,
      },
      assets: visibleAssets.map(toStudentSafeAsset),
    });
  });

  /**
   * GET /api/tlm/shared/:id (AUTHENTICATED READ-ONLY SHARE LINK)
   * Returns a single published asset for share links. Never exposes unpublished drafts.
   */
  app.get('/api/tlm/shared/:id', requireAuth, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const id = sanitizeString(req.params.id, 128);
    const found = await getTlmAssetById(id, session.schoolId);
    if (
      !found ||
      found.status !== 'published' ||
      (session.role === 'student' && found.assetType === 'lesson_plan')
    ) {
      res.status(404).json({ error: 'This shared learning asset is not published or could not be found.' });
      return;
    }
    res.json({ ok: true, asset: toStudentSafeAsset(found) });
  });

  /**
   * POST /api/tlm/audio/synthesize
   * Synthesizes NotebookLM-grade dual-speaker WAV audio via gemini-3.8-flash-tts (v1beta)
   * with distinct Teacher (Charon) and Student (Kore) voices, saves WAV to disk,
   * and updates asset.content.audioUrl without storing bulky base64 in JSON.
   */
  app.post('/api/tlm/audio/synthesize', requireAuth, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const assetId = sanitizeString(req.body?.assetId, 128);
      if (!assetId) {
        res.status(400).json({ error: 'Asset ID is required for audio synthesis.' });
        return;
      }

      const asset = await getTlmAssetById(assetId, session.schoolId);
      if (!asset) {
        res.status(404).json({ error: 'Audio Overview asset not found.' });
        return;
      }
      if (asset.assetType !== 'audio_overview') {
        res.status(400).json({ error: 'Only Audio Overview assets can synthesize dialogue audio.' });
        return;
      }
      if (session.role === 'student' && asset.status !== 'published') {
        res.status(403).json({ error: 'Unpublished audio drafts cannot be synthesized by students.' });
        return;
      }

      const rawDialogue = Array.isArray(asset.content?.dialogue) ? asset.content.dialogue : [];
      const turns = rawDialogue
        .map((entry, idx) => {
          const obj = (entry ?? {}) as Record<string, unknown>;
          const line = String(obj.line ?? '').trim();
          if (!line) return null;
          const inferredRole: 'teacher' | 'student' =
            obj.role === 'teacher' || obj.role === 'student'
              ? obj.role
              : idx % 2 === 0
                ? 'teacher'
                : 'student';
          const speakerTag = inferredRole === 'teacher' ? 'Teacher' : 'Student';
          const style =
            typeof obj.style === 'string' && obj.style.trim()
              ? obj.style.trim()
              : inferredRole === 'teacher'
                ? 'Warm, engaging, articulate teacher'
                : 'Curious, enthusiastic student';
          return { speakerTag, inferredRole, style, line };
        })
        .filter((t): t is NonNullable<typeof t> => t !== null)
        .slice(0, 16);

      if (turns.length === 0) {
        res.status(400).json({ error: 'Dialogue script is empty and cannot be synthesized.' });
        return;
      }

      const audioAi = getAudioAi();
      const inputBlocks = turns.map((turn) => ({
        type: 'text' as const,
        text: `${turn.speakerTag}: ${turn.line}`,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker: turn.speakerTag,
            style: turn.style,
          },
        ],
      }));

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: inputBlocks,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: 'Teacher', voice: 'Charon' },
              { speaker: 'Student', voice: 'Kore' },
            ],
          },
        },
        store: false,
      });

      const audioData = (interaction as { output_audio?: { data?: string } }).output_audio?.data;
      if (!audioData) {
        res.status(502).json({ error: 'Speech synthesis returned empty audio. Please try again.' });
        return;
      }

      const wavBuffer = Buffer.from(audioData, 'base64');
      await fs.mkdir(TLM_AUDIO_DIR, { recursive: true });
      const fileName = `${asset.id}.wav`;
      if (!SAFE_AUDIO_FILE_RE.test(fileName)) {
        res.status(400).json({ error: 'Invalid asset audio identifier.' });
        return;
      }
      const targetPath = path.resolve(TLM_AUDIO_DIR, fileName);
      await fs.writeFile(targetPath, wavBuffer);

      const audioUrl = `/api/tlm/audio/${fileName}`;
      const voicePair = 'Charon (Teacher) & Kore (Student)';
      const updatedContent: Record<string, unknown> = {
        ...asset.content,
        audioUrl,
        voicePair,
      };
      const updated = await updateTlmAsset(asset.id, session.schoolId, { content: updatedContent });

      res.json({
        ok: true,
        audioUrl,
        voicePair,
        asset: updated ? (session.role === 'student' ? toStudentSafeAsset(updated) : updated) : asset,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/tlm/video/synthesize
   * Synthesizes friendly per-scene WAV voiceovers for NotebookLM-style Video Overviews
   * via gemini-3.8-flash-lite-tts (v1beta), records exact durations from RIFF headers,
   * and stores lightweight URLs on each scene for instant seeking & video muxing.
   */
  app.post('/api/tlm/video/synthesize', requireAuth, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const assetId = sanitizeString(req.body?.assetId, 128);
      if (!assetId) {
        res.status(400).json({ error: 'Asset ID is required for video voiceover synthesis.' });
        return;
      }

      const asset = await getTlmAssetById(assetId, session.schoolId);
      if (!asset) {
        res.status(404).json({ error: 'Video Overview asset not found.' });
        return;
      }
      if (asset.assetType !== 'video_overview') {
        res.status(400).json({ error: 'Only Video Overview assets can synthesize video voiceover.' });
        return;
      }
      if (session.role === 'student' && asset.status !== 'published') {
        res.status(403).json({ error: 'Unpublished video drafts cannot be synthesized by students.' });
        return;
      }

      const rawScenes = Array.isArray(asset.content?.scenes)
        ? (asset.content.scenes as Array<Record<string, unknown>>)
        : [];
      if (rawScenes.length === 0) {
        res.status(400).json({ error: 'Video storyboard has no scenes to narrate.' });
        return;
      }

      const audioAi = getAudioAi();
      await fs.mkdir(TLM_AUDIO_DIR, { recursive: true });
      const langCode =
        asset.language === 'or' ? 'or-IN' : asset.language === 'hi' ? 'hi-IN' : 'en-IN';
      const narratorVoice = 'Zephyr';

      const updatedScenes = rawScenes.map((sc) => ({ ...sc }));
      // Process up to 3 scenes concurrently to keep multi-minute generation responsive
      for (let i = 0; i < updatedScenes.length; i += 3) {
        const batch = updatedScenes.slice(i, i + 3);
        await Promise.all(
          batch.map(async (scene, offset) => {
            const idx = i + offset;
            const sceneNumber = Number(scene.sceneNumber) || idx + 1;
            const narration = String(scene.narration ?? '').trim();
            if (!narration) return;

            const fileName = `${asset.id}-s${sceneNumber}.wav`;
            if (!SAFE_AUDIO_FILE_RE.test(fileName)) return;

            const interaction = await audioAi.interactions.create({
              model: 'gemini-3.8-flash-lite-tts',
              input: [
                {
                  type: 'text',
                  text: narration,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: 'Warm, cheerful, kid-friendly teacher explaining clearly with gentle pacing',
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: langCode,
                    voice: narratorVoice,
                  },
                ],
              },
              store: false,
            });

            const audioData = (interaction as { output_audio?: { data?: string } }).output_audio?.data;
            if (!audioData) return;

            const wavBuffer = Buffer.from(audioData, 'base64');
            await fs.writeFile(path.resolve(TLM_AUDIO_DIR, fileName), wavBuffer);
            const exactSec = getWavDurationSec(wavBuffer);

            scene.audioUrl = `/api/tlm/audio/${fileName}`;
            if (exactSec > 0) {
              scene.audioDurationSec = exactSec;
              scene.durationSec = Math.max(4, Math.ceil(exactSec));
            }
          })
        );
      }

      const totalDurationSec = updatedScenes.reduce(
        (acc, sc) => acc + (Number(sc.durationSec) || 20),
        0
      );
      const durationLabel = formatVideoDurationLabel(totalDurationSec, updatedScenes.length);
      const updatedContent: Record<string, unknown> = {
        ...asset.content,
        scenes: updatedScenes,
        totalDurationSec,
        durationLabel,
        narratorVoice: `${narratorVoice} (Kid-Friendly Narrator)`,
      };
      const updated = await updateTlmAsset(asset.id, session.schoolId, { content: updatedContent });

      res.json({
        ok: true,
        totalDurationSec,
        durationLabel,
        asset: updated ? (session.role === 'student' ? toStudentSafeAsset(updated) : updated) : asset,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /**
   * GET /api/tlm/audio/:fileName (AUTHENTICATED)
   * Streams a previously synthesized complete RIFF WAV file from disk.
   */
  app.get('/api/tlm/audio/:fileName', requireAuth, async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const fileName = sanitizeString(req.params.fileName, 140);
      if (!SAFE_AUDIO_FILE_RE.test(fileName)) {
        res.status(400).json({ error: 'Invalid audio file name.' });
        return;
      }
      const assetId = fileName.replace(/(?:-s[0-9]{1,2})?\.wav$/, '');
      const asset = await getTlmAssetById(assetId, session.schoolId);
      if (!asset || (session.role === 'student' && asset.status !== 'published')) {
        res.status(404).json({ error: 'Audio file not found.' });
        return;
      }
      const filePath = path.resolve(TLM_AUDIO_DIR, fileName);
      if (!filePath.startsWith(TLM_AUDIO_DIR + path.sep)) {
        res.status(403).json({ error: 'Forbidden path.' });
        return;
      }
      const wav = await fs.readFile(filePath);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wav.length));
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.end(wav);
    } catch {
      res.status(404).json({ error: 'Synthesized audio not found yet. Generate it first.' });
    }
  });
}
