import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  getAiClient,
  generateContentWithFallback,
  Type,
  getLanguageDirective,
  stripDataUrlPrefix,
  parseJsonSafe,
  formatGeminiError,
  type AppLanguage,
} from './server/gemini.ts';
import {
  readAssemblyStore,
  writeAssemblyStore,
  generateMorningAssemblyScript,
  getIstDateParts,
  getNext6AmIstIso,
  type AssemblyLanguage,
} from './server/morningAssembly.ts';
import { registerDigitalLibraryRoutes } from './server/digitalLibrary.ts';
import { registerStudentStudioRoutes } from './server/studentStudioRoutes.ts';
import { registerNewsHeadlineRoutes } from './server/newsHeadlines.ts';
import { registerSubjectiveEvaluatorRoutes } from './server/subjectiveEvaluator.ts';
import {
  generateCleanupJobId,
  purgeTempStudentCopies,
  registerStudentCopyCleanupRoutes,
  stageTempStudentCopies,
} from './server/studentCopyCleanup.ts';
import {
  registerCareerPipelineRoutes,
  startCareerIngestionScheduler,
} from './server/careerPipeline.ts';
import { registerCivicRouterRoutes } from './server/civicRouter.ts';
import { registerTimetableImportRoutes } from './server/timetableImport.ts';
import { registerClassroomSyncRoutes } from './server/classroomSync.ts';
import { registerAbsenteeEcosystemRoutes } from './server/absenteeEcosystem.ts';
import { registerJoyfulLearningRoutes } from './server/joyfulLearning.ts';
import { registerRegionalCommunityRoutes } from './server/regionalCommunity.ts';
import { registerIntegratedAiModuleRoutes } from './server/integratedAiModules.ts';
import { registerVoiceAssistantRoutes } from './server/voiceAssistant.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

// ============================================================================
// 1. KRISHI MITRA ROUTES
// ============================================================================

app.post('/api/krishi/disease', async (req, res) => {
  try {
    const { image, cropHint = 'Paddy / Rice', lang = 'en' } = req.body as {
      image?: string;
      cropHint?: string;
      lang?: AppLanguage;
    };
    if (!image) {
      return res.status(400).json({ error: 'Please provide a leaf image.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                `Analyze this crop leaf image (farmer indicates crop: ${cropHint}, especially look for paddy/rice diseases like Rice Blast, Brown Spot, Bacterial Leaf Blight, Sheath Blight, Tungro, False Smut, or nutrient deficiencies, or other crop leaf diseases if it is another plant). ` +
                `If the photo does not show a plant or leaf, clearly state that in diseaseName and summary with Low confidence. ` +
                `Provide exact organic remedies, exact chemical fungicides/bactericides/pesticides with precise dosage per liter of water (e.g. "1.5 g per liter of water" or "2 ml per liter of water"), and practical preventive measures.`,
            },
          ],
        },
        config: {
          systemInstruction:
            `You are a senior Agricultural Plant Pathologist specializing in Odisha and Indian paddy/crop diseases (ICAR / OUAT standards). ` +
            `Be strict, scientifically accurate, safety-conscious, and practical for smallholder farmers. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diseaseName: { type: Type.STRING },
              scientificName: { type: Type.STRING },
              isHealthy: { type: Type.BOOLEAN },
              confidenceLevel: { type: Type.STRING },
              confidencePercent: { type: Type.NUMBER },
              severity: { type: Type.STRING },
              symptomsObserved: { type: Type.STRING },
              organicRemedies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              chemicalRemedies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    dosagePerLiter: { type: Type.STRING },
                    applicationMethod: { type: Type.STRING },
                  },
                  required: ['name', 'dosagePerLiter', 'applicationMethod'],
                },
              },
              preventiveMeasures: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'diseaseName',
              'scientificName',
              'isHealthy',
              'confidenceLevel',
              'confidencePercent',
              'severity',
              'symptomsObserved',
              'organicRemedies',
              'chemicalRemedies',
              'preventiveMeasures',
              'spokenSummary',
            ],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not parse disease diagnosis response.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/krishi/soil-extract', async (req, res) => {
  try {
    const { fileData, lang = 'en' } = req.body as {
      fileData?: string;
      lang?: AppLanguage;
    };
    if (!fileData) {
      return res.status(400).json({ error: 'Please upload a Soil Health Card image or PDF.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(fileData);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                'Read this Soil Health Card (photo or PDF). Extract numeric values for Available Nitrogen (N in kg/ha), Available Phosphorus (P in kg/ha), Available Potassium (K in kg/ha), Soil pH, and Organic Carbon (OC in %). ' +
                'If any value is missing or unreadable, return null for that numeric field and explain clearly in notes.',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are an expert Indian Soil Health Card OCR and agronomy parser. Extract exact numbers accurately without inventing values. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nitrogen: { type: Type.NUMBER, nullable: true },
              phosphorus: { type: Type.NUMBER, nullable: true },
              potassium: { type: Type.NUMBER, nullable: true },
              ph: { type: Type.NUMBER, nullable: true },
              organicCarbon: { type: Type.NUMBER, nullable: true },
              farmerOrVillage: { type: Type.STRING, nullable: true },
              notes: { type: Type.STRING },
            },
            required: ['notes'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not read Soil Health Card.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/krishi/soil-advisory', async (req, res) => {
  try {
    const {
      crop,
      area,
      unit,
      nitrogen,
      phosphorus,
      potassium,
      ph,
      organicCarbon,
      fertilizers,
      lang = 'en',
    } = req.body as {
      crop: string;
      area: number;
      unit: string;
      nitrogen: number;
      phosphorus: number;
      potassium: number;
      ph: number;
      organicCarbon: number;
      fertilizers: {
        ureaKg: number;
        dapKg: number;
        mopKg: number;
        zincKg: number;
      };
      lang?: AppLanguage;
    };

    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents:
          `Farmer details: Crop=${crop}, Land Area=${area} ${unit}. ` +
          `Soil test: N=${nitrogen} kg/ha, P=${phosphorus} kg/ha, K=${potassium} kg/ha, pH=${ph}, Organic Carbon=${organicCarbon}%. ` +
          `Calculated total fertilizer plan: Urea=${fertilizers.ureaKg} kg, DAP=${fertilizers.dapKg} kg, MOP=${fertilizers.mopKg} kg, Zinc Sulphate=${fertilizers.zincKg} kg. ` +
          `Provide: (1) A clear split-application schedule (Basal dose at transplanting/sowing, First top-dressing at active tillering, Second top-dressing at panicle initiation), ` +
          `(2) Soil pH & Organic Carbon amendment advice (e.g., lime for acidic Odisha soils pH < 6.0, FYM/compost for low OC), and (3) A short farmer-friendly spoken summary.`,
        config: {
          systemInstruction:
            'You are an agronomist advising smallholder farmers in Odisha. Be practical, concise, and clear. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              splitSchedule: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stage: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    instruction: { type: Type.STRING },
                  },
                  required: ['stage', 'timing', 'instruction'],
                },
              },
              soilHealthAdvice: { type: Type.STRING },
              spokenSummary: { type: Type.STRING },
            },
            required: ['splitSchedule', 'soilHealthAdvice', 'spokenSummary'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate fertilizer schedule.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// 2. LEARNER HUB ROUTES
// ============================================================================

const DOUBT_SOLVER_FAST_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

app.post('/api/learner/doubt', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {
      question,
      image,
      history = [],
      lang = 'en',
      answerLang,
    } = req.body as {
      question?: string;
      image?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      lang?: AppLanguage;
      answerLang?: 'en' | 'or' | 'bilingual';
    };

    if (!question && !image) {
      return res.status(400).json({ error: 'Please type a question or attach a textbook photo.' });
    }

    const effectiveAnswerLang: 'en' | 'or' | 'bilingual' =
      answerLang === 'en' || answerLang === 'or' || answerLang === 'bilingual'
        ? answerLang
        : lang === 'or'
          ? 'or'
          : 'en';

    const languageRule =
      effectiveAnswerLang === 'bilingual'
        ? 'OUTPUT LANGUAGE: Provide the solution in BOTH English and Odia (ଓଡ଼ିଆ). First give the concise bulleted Step-by-Step Solution in clear textbook English, then add a compact "ଓଡ଼ିଆରେ ସରଳ ବୁଝାମଣା (Odia Summary)" section explaining the exact steps and final answer in natural Odia script.'
        : effectiveAnswerLang === 'or'
          ? 'OUTPUT LANGUAGE: Respond strictly in clear, natural Odia script (ଓଡ଼ିଆ), keeping standard mathematical symbols, chemical formulas, or technical terms in brackets in English when helpful.'
          : 'OUTPUT LANGUAGE: Respond in crisp, clear textbook English suitable for Indian school students (Classes 5–12).';

    const historyContext = history
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
      .join('\n');

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (image) {
      const { mimeType, data } = stripDataUrlPrefix(image);
      parts.push({ inlineData: { mimeType, data } });
    }

    parts.push({
      text:
        (historyContext ? `Recent context:\n${historyContext}\n\n` : '') +
        `Question: ${question || 'Solve the textbook problem shown in the attached image step by step.'}`,
    });

    const response = await generateContentWithFallback(
      {
        contents: { parts },
        config: {
          systemInstruction:
            'You are a fast, precise Indian school textbook tutor (Classes 5–12, CBSE/BSE Odisha). ' +
            'Start directly with the solution — ZERO greeting, ZERO filler, ZERO repetition of the prompt. ' +
            'Format cleanly in plain readable text (no raw LaTeX like $$ or \\frac) using this tight structure:\n' +
            '• Key Concept / Formula: 1 short line (only if relevant)\n' +
            '• Step-by-Step Solution:\n' +
            '  1. Concise bulleted/numbered steps with clear calculations or reasoning\n' +
            '• Final Answer: 1 bold/clear concluding line.\n' +
            'Be accurate, direct, and easy to scan in seconds. ' +
            languageRule,
        },
      },
      DOUBT_SOLVER_FAST_MODELS
    );

    res.json({
      answer: response.text ?? '',
      elapsedMs: Date.now() - startedAt,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/quiz', async (req, res) => {
  try {
    const {
      grade = 'Class 10',
      subject = 'Science',
      chapter = 'Light - Reflection and Refraction',
      count = 5,
      lang = 'en',
    } = req.body as {
      grade?: string;
      subject?: string;
      chapter?: string;
      count?: number;
      lang?: AppLanguage;
    };

    const clampedCount = Math.min(15, Math.max(3, Number(count) || 5));
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: `Create a ${clampedCount}-question multiple-choice quiz for ${grade}, Subject: ${subject}, Chapter: ${chapter}. Each question must have exactly 4 distinct options, a zero-based correctIndex (0-3), and a clear educational explanation.`,
        config: {
          systemInstruction:
            'You are an experienced school teacher following NCERT / BSE Odisha curriculum standards. Ensure every question is factually accurate with unambiguously correct answers. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              quizTitle: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['quizTitle', 'questions'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate quiz.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/study-kit', async (req, res) => {
  try {
    const { notesText, fileData, fileName, lang = 'en' } = req.body as {
      notesText?: string;
      fileData?: string;
      fileName?: string;
      lang?: AppLanguage;
    };

    if (!notesText?.trim() && !fileData) {
      return res.status(400).json({ error: 'Please paste study notes or upload a document/image.' });
    }

    const langInstruction = getLanguageDirective(lang);

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (fileData) {
      const { mimeType, data } = stripDataUrlPrefix(fileData);
      parts.push({ inlineData: { mimeType, data } });
    }

    parts.push({
      text:
        `Generate a comprehensive Study Kit from the provided study source${fileName ? ` (${fileName})` : ''}.\n` +
        (notesText?.trim() ? `Study notes:\n${notesText.trim()}\n\n` : '') +
        `Produce THREE structured outputs:\n` +
        `1. slides: A 5-to-7 slide presentation outline with slideNumber, title, 3-5 concise bullet points, and clear teacher speakerNotes.\n` +
        `2. quiz: 5 practice MCQs with 4 options each, correctIndex (0-3), and explanation.\n` +
        `3. audioScript: A 2-minute engaging Teacher-Student dialogue script (6-10 short conversational turns) explaining the core takeaways in an audio-overview style.`,
    });

    const response = await generateContentWithFallback({
        contents: { parts },
        config: {
          systemInstruction:
            'You are an expert educational content designer creating high-impact slide decks, practice quizzes, and audio overview scripts for students and teachers. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kitTitle: { type: Type.STRING },
              summary: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    slideNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    bullets: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    speakerNotes: { type: Type.STRING },
                  },
                  required: ['slideNumber', 'title', 'bullets', 'speakerNotes'],
                },
              },
              quiz: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
              audioScript: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  durationEstimate: { type: Type.STRING },
                  dialogue: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        speaker: { type: Type.STRING },
                        line: { type: Type.STRING },
                      },
                      required: ['speaker', 'line'],
                    },
                  },
                },
                required: ['title', 'durationEstimate', 'dialogue'],
              },
            },
            required: ['kitTitle', 'summary', 'slides', 'quiz', 'audioScript'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate study kit.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const ALLOWED_MULTIMEDIA_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

app.post('/api/learner/multimedia-study', async (req, res) => {
  try {
    const {
      attachments = [],
      rawText = '',
      outputLanguage = 'bilingual',
      classLevel = 'Class 10',
      subjectHint = '',
    } = req.body as {
      attachments?: Array<{ name?: string; dataUrl?: string }>;
      rawText?: string;
      outputLanguage?: 'or' | 'en' | 'bilingual';
      classLevel?: string;
      subjectHint?: string;
    };

    const safeOutputLang: 'or' | 'en' | 'bilingual' =
      outputLanguage === 'or' || outputLanguage === 'en' || outputLanguage === 'bilingual'
        ? outputLanguage
        : 'bilingual';

    const safeClassLevel =
      classLevel === 'Class 9' || classLevel === 'Class 10' ? classLevel : 'Class 10';
    const safeSubjectHint =
      typeof subjectHint === 'string' ? subjectHint.trim().slice(0, 80) : '';
    const trimmedRawText =
      typeof rawText === 'string' ? rawText.trim().slice(0, 30000) : '';

    const validAttachments = Array.isArray(attachments) ? attachments.slice(0, 6) : [];
    if (validAttachments.length === 0 && !trimmedRawText) {
      return res.status(400).json({
        error: 'Please upload a multi-page PDF, textbook page image(s), or paste chapter text.',
      });
    }

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];
    const sourceNames: string[] = [];
    let totalBase64Chars = 0;

    for (const item of validAttachments) {
      if (!item || typeof item.dataUrl !== 'string' || !item.dataUrl.trim()) continue;
      const { mimeType, data } = stripDataUrlPrefix(item.dataUrl.trim());
      const normalizedMime = mimeType.toLowerCase();
      if (!ALLOWED_MULTIMEDIA_MIMES.has(normalizedMime)) {
        return res.status(400).json({
          error: `Unsupported file type "${mimeType}". Please upload PDF, JPG, PNG, or WebP files.`,
        });
      }
      totalBase64Chars += data.length;
      if (totalBase64Chars > 22 * 1024 * 1024) {
        return res.status(413).json({
          error: 'Total uploaded material exceeds the 16 MB limit. Please upload fewer or smaller files.',
        });
      }
      parts.push({
        inlineData: {
          mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
          data,
        },
      });
      if (typeof item.name === 'string' && item.name.trim()) {
        sourceNames.push(item.name.trim().slice(0, 120));
      }
    }

    if (parts.length === 0 && !trimmedRawText) {
      return res.status(400).json({
        error: 'No readable PDF, image, or study text was provided.',
      });
    }

    const langDirective =
      safeOutputLang === 'or'
        ? 'CRITICAL LANGUAGE REQUIREMENT: Write ALL extracted notes, chapter summary, key concepts, definitions, formulas explanations, slide titles, bullet points, speakerNotes, and audioOverview segments strictly in natural, clear Odia script (ଓଡ଼ିଆ) suited for Class 9–10 students in Odisha. Keep scientific symbols, chemical equations, mathematical variables, and key English board-exam terms in parentheses where helpful (e.g., ଆଲୋକ ସଂଶ୍ଳେଷଣ (Photosynthesis)). Set langHint to "or" on all audioOverview segments.'
        : safeOutputLang === 'en'
        ? 'CRITICAL LANGUAGE REQUIREMENT: Write ALL extracted notes, chapter summary, key concepts, definitions, formulas explanations, slide titles, bullet points, speakerNotes, and audioOverview segments in crystal-clear, student-friendly Indian English suited for Class 9–10 board exam preparation. Set langHint to "en" on all audioOverview segments.'
        : 'CRITICAL BILINGUAL REQUIREMENT: Produce a rich BILINGUAL (English + Odia) study pack for Class 9–10 students in Odisha. In chapterSummary, keyConcepts, definitions, and slide bullets, present crisp English followed cleanly by natural Odia meaning (e.g. "Law of Reflection — ପ୍ରତିଫଳନ ନିୟମ: ..."). In slide speakerNotes, explain concepts naturally in conversational Odia with key English textbook terms so voice narration sounds like a friendly Odisha school tutor. In audioOverview.segments, alternate naturally between Odia ("or") and English ("en") or pair Odia explanations with English board terms, setting langHint accurately to "or" when the line is primarily Odia and "en" when the line is primarily English.';

    parts.push({
      text:
        `Analyze the uploaded textbook pages / multi-page PDF / study notes${
          sourceNames.length > 0 ? ` (${sourceNames.join(', ')})` : ''
        } for a ${safeClassLevel} student${safeSubjectHint ? ` studying ${safeSubjectHint}` : ''}.\n` +
        (trimmedRawText ? `\nAdditional study text:\n${trimmedRawText}\n` : '') +
        `\nCreate a complete Multimedia Study Pack with ALL of the following sections strictly grounded in the uploaded material:\n` +
        `1. chapterSummary: A clear, board-exam-focused 4–6 sentence chapter summary.\n` +
        `2. examTips: 3–4 practical Class 9/10 exam scoring tips & common mistakes to avoid.\n` +
        `3. keyConcepts: 4–6 core concepts from the document, each with title, crisp explanation, and a relatable realLifeExample.\n` +
        `4. definitions: 4–8 essential terms & definitions with a short memoryHint.\n` +
        `5. formulas: 3–6 key mathematical formulas, chemical equations, scientific laws, or important dates/rules extracted from the document (with name, expression, variables/components, and usageNote).\n` +
        `6. audioOverview: A warm, conversational tutor-style audio overview (6–9 natural spoken turns alternating between "Tutor" and "Student") that teaches the chapter like a supportive mentor explaining before exams. Keep each turn 2–4 natural spoken sentences free of markdown symbols.\n` +
        `7. slides: EXACTLY 6 to 8 visual presentation slides (minimum 5, maximum 8) covering the entire document logically from Introduction -> Core Concepts -> Formulas/Process -> Examples -> Quick Exam Recap. For each slide include:\n` +
        `   - slideNumber (1..N)\n` +
        `   - title (concise slide heading)\n` +
        `   - subtitle (1 short line context)\n` +
        `   - layoutTheme: one of "concept", "formula", "process", "comparison", "summary"\n` +
        `   - visualCue: a short visual callout box (such as the core formula, equation, flow chain like "A -> B -> C", or key rule) to render prominently on the slide\n` +
        `   - bullets: 3–4 crisp, easy-to-scan bullet points (max 18 words each)\n` +
        `   - speakerNotes: 2–4 natural spoken sentences that a voice narrator will read aloud while this slide is on screen (no markdown asterisks or raw symbols)\n` +
        `   - keyTakeaway: 1 punchy takeaway sentence for the slide footer.`,
    });

    const response = await generateContentWithFallback({
      contents: { parts },
      config: {
        systemInstruction:
          `You are an expert BSE Odisha & NCERT Class 9–10 Academic Tutor and Multimedia Instructional Designer. ` +
          `Extract accurate, syllabus-aligned concepts, definitions, formulas, visual slide decks, and warm conversational audio scripts directly from the student's uploaded textbook pages or multi-page PDF. ` +
          langDirective,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            classLevel: { type: Type.STRING },
            estimatedStudyMinutes: { type: Type.INTEGER },
            chapterSummary: { type: Type.STRING },
            examTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            keyConcepts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  realLifeExample: { type: Type.STRING },
                },
                required: ['title', 'explanation', 'realLifeExample'],
              },
            },
            definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                  memoryHint: { type: Type.STRING },
                },
                required: ['term', 'definition', 'memoryHint'],
              },
            },
            formulas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  expression: { type: Type.STRING },
                  variables: { type: Type.STRING },
                  usageNote: { type: Type.STRING },
                },
                required: ['name', 'expression', 'variables', 'usageNote'],
              },
            },
            audioOverview: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                durationEstimate: { type: Type.STRING },
                segments: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      heading: { type: Type.STRING },
                      speaker: { type: Type.STRING },
                      text: { type: Type.STRING },
                      langHint: { type: Type.STRING },
                    },
                    required: ['id', 'heading', 'speaker', 'text', 'langHint'],
                  },
                },
              },
              required: ['title', 'durationEstimate', 'segments'],
            },
            slides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  slideNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  layoutTheme: { type: Type.STRING },
                  visualCue: { type: Type.STRING },
                  bullets: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  speakerNotes: { type: Type.STRING },
                  keyTakeaway: { type: Type.STRING },
                },
                required: [
                  'slideNumber',
                  'title',
                  'subtitle',
                  'layoutTheme',
                  'visualCue',
                  'bullets',
                  'speakerNotes',
                  'keyTakeaway',
                ],
              },
            },
          },
          required: [
            'title',
            'subject',
            'classLevel',
            'estimatedStudyMinutes',
            'chapterSummary',
            'examTips',
            'keyConcepts',
            'definitions',
            'formulas',
            'audioOverview',
            'slides',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not process uploaded study material.'
    );

    // Normalize slides count (5-8) and audio segment fields cleanly
    const rawSlides = Array.isArray(parsed.slides) ? parsed.slides.slice(0, 8) : [];
    const validThemes = new Set(['concept', 'formula', 'process', 'comparison', 'summary']);
    const normalizedSlides = rawSlides.map((s: Record<string, unknown>, idx: number) => ({
      slideNumber: idx + 1,
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : `Slide ${idx + 1}`,
      subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim() : '',
      layoutTheme:
        typeof s.layoutTheme === 'string' && validThemes.has(s.layoutTheme)
          ? s.layoutTheme
          : idx === rawSlides.length - 1
          ? 'summary'
          : 'concept',
      visualCue: typeof s.visualCue === 'string' ? s.visualCue.trim() : '',
      bullets: Array.isArray(s.bullets)
        ? s.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        : [],
      speakerNotes: typeof s.speakerNotes === 'string' ? s.speakerNotes.trim() : '',
      keyTakeaway: typeof s.keyTakeaway === 'string' ? s.keyTakeaway.trim() : '',
    }));

    const rawAudio = (parsed.audioOverview ?? {}) as Record<string, unknown>;
    const rawSegments = Array.isArray(rawAudio.segments) ? rawAudio.segments : [];
    const normalizedSegments = rawSegments.map((seg: Record<string, unknown>, idx: number) => ({
      id: typeof seg.id === 'string' && seg.id.trim() ? seg.id.trim() : `seg-${idx + 1}`,
      heading: typeof seg.heading === 'string' ? seg.heading.trim() : `Part ${idx + 1}`,
      speaker: seg.speaker === 'Student' ? 'Student' : 'Tutor',
      text: typeof seg.text === 'string' ? seg.text.trim() : '',
      langHint: seg.langHint === 'or' ? 'or' : seg.langHint === 'en' ? 'en' : safeOutputLang === 'or' ? 'or' : 'en',
    })).filter((seg) => seg.text.length > 0);

    res.json({
      ...parsed,
      outputLanguage: safeOutputLang,
      classLevel: typeof parsed.classLevel === 'string' && parsed.classLevel.trim() ? parsed.classLevel.trim() : safeClassLevel,
      estimatedStudyMinutes: Math.max(
        3,
        Math.min(45, Math.round(Number(parsed.estimatedStudyMinutes) || 10))
      ),
      sourceFiles: sourceNames,
      audioOverview: {
        title: typeof rawAudio.title === 'string' && rawAudio.title.trim() ? rawAudio.title.trim() : 'Tutor Audio Overview',
        durationEstimate:
          typeof rawAudio.durationEstimate === 'string' && rawAudio.durationEstimate.trim()
            ? rawAudio.durationEstimate.trim()
            : '3–4 min',
        segments: normalizedSegments,
      },
      slides: normalizedSlides,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/english-translate-eval', async (req, res) => {
  try {
    const {
      odiaSentence,
      grammarStage,
      grammarPattern,
      referenceEnglish,
      studentAnswer,
      usedVoiceInput = false,
      lang = 'en',
    } = req.body as {
      odiaSentence?: string;
      grammarStage?: string;
      grammarPattern?: string;
      referenceEnglish?: string;
      studentAnswer?: string;
      usedVoiceInput?: boolean;
      lang?: AppLanguage;
    };

    const cleanOdia = typeof odiaSentence === 'string' ? odiaSentence.trim().slice(0, 400) : '';
    const cleanAnswer = typeof studentAnswer === 'string' ? studentAnswer.trim().slice(0, 500) : '';
    const cleanStage = typeof grammarStage === 'string' ? grammarStage.trim().slice(0, 120) : 'General English';
    const cleanPattern = typeof grammarPattern === 'string' ? grammarPattern.trim().slice(0, 160) : '';
    const cleanRef = typeof referenceEnglish === 'string' ? referenceEnglish.trim().slice(0, 400) : '';

    if (!cleanOdia || !cleanAnswer) {
      return res.status(400).json({
        error: 'Please provide both the Odia sentence and your English translation attempt.',
      });
    }

    const response = await generateContentWithFallback({
      contents:
        `Evaluate a student's English translation of an Odia sentence.\n` +
        `Grammar Stage: ${cleanStage}${cleanPattern ? ` (Target Pattern: ${cleanPattern})` : ''}\n` +
        `Original Odia Sentence: "${cleanOdia}"\n` +
        (cleanRef ? `Reference Benchmark Translation: "${cleanRef}"\n` : '') +
        `Student's ${usedVoiceInput ? 'SPOKEN (Voice-to-Text)' : 'TYPED'} Attempt: "${cleanAnswer}"\n\n` +
        `Provide an encouraging, accurate evaluation:\n` +
        `1. overallScore (0-100), grammarScore (0-100), pronunciationFluencyScore (0-100). If the meaning and grammar are completely right (even if worded differently from reference), award 90-100.\n` +
        `2. verdict: "EXCELLENT" (>= 85), "GOOD" (60-84), or "NEEDS_PRACTICE" (< 60).\n` +
        `3. idealTranslation: The cleanest, most natural everyday English translation.\n` +
        `4. alternativeTranslations: 1 to 2 equally valid natural ways to say it in English.\n` +
        `5. grammarFeedback: Specific, constructive feedback in simple English pointing out verb tense, subject-verb agreement, articles (a/an/the), prepositions, or word order.\n` +
        `6. pronunciationCoaching: Practical spoken-English coaching for an Odia learner (word stress, vowel/consonant clarity such as v/w, sh/s, th, connected speech, and specific tricky words from idealTranslation${
          usedVoiceInput
            ? '; also note any speech-recognition mishearings if a word sounded slightly off'
            : ''
        }).\n` +
        `7. odiaExplanation: A warm, crystal-clear explanation in natural Odia script (ଓଡ଼ିଆ) explaining why the ideal English sentence is formed that way.\n` +
        `8. spokenFeedback: A short 2-sentence encouraging voice summary (${
          lang === 'or'
            ? 'warm praise in Odia followed by reading the ideal English sentence clearly'
            : 'warm praise in simple English followed by reading the ideal English sentence clearly'
        }).`,
      config: {
        systemInstruction:
          'You are a patient, encouraging Spoken English & Odia-to-English Translation Tutor for Class 6–12 students in Odisha. Give precise grammar correction, practical pronunciation guidance, and authentic Odia explanations without harshness.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER },
            grammarScore: { type: Type.INTEGER },
            pronunciationFluencyScore: { type: Type.INTEGER },
            verdict: { type: Type.STRING },
            idealTranslation: { type: Type.STRING },
            alternativeTranslations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            grammarFeedback: { type: Type.STRING },
            pronunciationCoaching: { type: Type.STRING },
            odiaExplanation: { type: Type.STRING },
            spokenFeedback: { type: Type.STRING },
          },
          required: [
            'overallScore',
            'grammarScore',
            'pronunciationFluencyScore',
            'verdict',
            'idealTranslation',
            'alternativeTranslations',
            'grammarFeedback',
            'pronunciationCoaching',
            'odiaExplanation',
            'spokenFeedback',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not evaluate translation.'
    );

    const clampScore = (v: unknown) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
    const overallScore = clampScore(parsed.overallScore);
    const verdict =
      parsed.verdict === 'EXCELLENT' || parsed.verdict === 'GOOD' || parsed.verdict === 'NEEDS_PRACTICE'
        ? parsed.verdict
        : overallScore >= 85
        ? 'EXCELLENT'
        : overallScore >= 60
        ? 'GOOD'
        : 'NEEDS_PRACTICE';

    res.json({
      overallScore,
      grammarScore: clampScore(parsed.grammarScore),
      pronunciationFluencyScore: clampScore(parsed.pronunciationFluencyScore),
      verdict,
      idealTranslation:
        typeof parsed.idealTranslation === 'string' && parsed.idealTranslation.trim()
          ? parsed.idealTranslation.trim()
          : cleanRef || cleanAnswer,
      alternativeTranslations: Array.isArray(parsed.alternativeTranslations)
        ? parsed.alternativeTranslations.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 3)
        : [],
      grammarFeedback: typeof parsed.grammarFeedback === 'string' ? parsed.grammarFeedback.trim() : '',
      pronunciationCoaching:
        typeof parsed.pronunciationCoaching === 'string' ? parsed.pronunciationCoaching.trim() : '',
      odiaExplanation: typeof parsed.odiaExplanation === 'string' ? parsed.odiaExplanation.trim() : '',
      spokenFeedback: typeof parsed.spokenFeedback === 'string' ? parsed.spokenFeedback.trim() : '',
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/english-roleplay', async (req, res) => {
  try {
    const {
      scenarioTitle,
      aiRole,
      studentRole,
      setting,
      history = [],
      studentMessage,
      usedVoiceInput = false,
    } = req.body as {
      scenarioTitle?: string;
      aiRole?: string;
      studentRole?: string;
      setting?: string;
      history?: Array<{ role: 'ai' | 'student'; text: string }>;
      studentMessage?: string;
      usedVoiceInput?: boolean;
    };

    const cleanMessage = typeof studentMessage === 'string' ? studentMessage.trim().slice(0, 500) : '';
    if (!cleanMessage) {
      return res.status(400).json({ error: 'Please speak or type your response to continue the role-play.' });
    }

    const cleanScenario = typeof scenarioTitle === 'string' ? scenarioTitle.trim().slice(0, 120) : 'Everyday Conversation';
    const cleanAiRole = typeof aiRole === 'string' ? aiRole.trim().slice(0, 100) : 'Conversation Partner';
    const cleanStudentRole = typeof studentRole === 'string' ? studentRole.trim().slice(0, 100) : 'Student';
    const cleanSetting = typeof setting === 'string' ? setting.trim().slice(0, 260) : '';

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter((h) => h && typeof h.text === 'string' && h.text.trim())
          .map((h) => `${h.role === 'student' ? cleanStudentRole : cleanAiRole}: ${h.text.trim().slice(0, 300)}`)
      : [];

    const turnCount = safeHistory.length + 1;

    const response = await generateContentWithFallback({
      contents:
        `Situational English Role-Play Practice\n` +
        `Scenario: ${cleanScenario}\n` +
        `Setting: ${cleanSetting}\n` +
        `Your Role: ${cleanAiRole}\n` +
        `Student's Role: ${cleanStudentRole}\n\n` +
        `Conversation So Far:\n${safeHistory.length > 0 ? safeHistory.join('\n') : '(Opening turn)'}\n` +
        `${cleanStudentRole} (${usedVoiceInput ? 'spoken via mic' : 'typed'}): "${cleanMessage}"\n\n` +
        `Respond with JSON containing:\n` +
        `1. characterReply: Stay in character as ${cleanAiRole}. Reply naturally in 1–3 friendly, realistic English sentences suitable for an Indian real-world situation, keeping the dialogue moving forward.\n` +
        `2. characterReplyOdia: Accurate, natural Odia translation of your characterReply so the student understands every word.\n` +
        `3. coaching: Evaluate ONLY the student's latest message ("${cleanMessage}"):\n` +
        `   - score (0-100)\n` +
        `   - correctedSentence: Polished, natural polite English version of what the student meant to say\n` +
        `   - grammarTip: Brief 1-sentence grammar or politeness tip\n` +
        `   - pronunciationTip: Brief 1-sentence speaking/pronunciation tip on a key word or phrase from their reply\n` +
        `   - praise: Short encouraging praise\n` +
        `4. suggestedReplies: 2 to 3 natural possible replies the student could say next in this scenario (each with "english" and "odia" translation).\n` +
        `5. conversationComplete: Set to true ONLY if the scenario goal has naturally concluded (typically after 8+ total lines; currently ${turnCount} lines).`,
      config: {
        systemInstruction:
          'You are a friendly, realistic Spoken English Role-Play Coach helping school students in Odisha practice real-world English conversations with confidence. Keep character replies natural, concise, and polite, and make coaching tips gentle and immediately actionable.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            characterReply: { type: Type.STRING },
            characterReplyOdia: { type: Type.STRING },
            coaching: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.INTEGER },
                correctedSentence: { type: Type.STRING },
                grammarTip: { type: Type.STRING },
                pronunciationTip: { type: Type.STRING },
                praise: { type: Type.STRING },
              },
              required: ['score', 'correctedSentence', 'grammarTip', 'pronunciationTip', 'praise'],
            },
            suggestedReplies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  english: { type: Type.STRING },
                  odia: { type: Type.STRING },
                },
                required: ['english', 'odia'],
              },
            },
            conversationComplete: { type: Type.BOOLEAN },
          },
          required: [
            'characterReply',
            'characterReplyOdia',
            'coaching',
            'suggestedReplies',
            'conversationComplete',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not continue speaking scenario.'
    );

    const rawCoaching = (parsed.coaching ?? {}) as Record<string, unknown>;
    const rawSuggestions = Array.isArray(parsed.suggestedReplies) ? parsed.suggestedReplies : [];

    res.json({
      characterReply:
        typeof parsed.characterReply === 'string' ? parsed.characterReply.trim() : 'Could you please repeat that?',
      characterReplyOdia:
        typeof parsed.characterReplyOdia === 'string' ? parsed.characterReplyOdia.trim() : '',
      coaching: {
        score: Math.max(0, Math.min(100, Math.round(Number(rawCoaching.score) || 75))),
        correctedSentence:
          typeof rawCoaching.correctedSentence === 'string' && rawCoaching.correctedSentence.trim()
            ? rawCoaching.correctedSentence.trim()
            : cleanMessage,
        grammarTip: typeof rawCoaching.grammarTip === 'string' ? rawCoaching.grammarTip.trim() : '',
        pronunciationTip:
          typeof rawCoaching.pronunciationTip === 'string' ? rawCoaching.pronunciationTip.trim() : '',
        praise: typeof rawCoaching.praise === 'string' ? rawCoaching.praise.trim() : 'Good effort!',
      },
      suggestedReplies: rawSuggestions
        .slice(0, 3)
        .map((item: Record<string, unknown>) => ({
          english: typeof item.english === 'string' ? item.english.trim() : '',
          odia: typeof item.odia === 'string' ? item.odia.trim() : '',
        }))
        .filter((item) => item.english.length > 0),
      conversationComplete: Boolean(parsed.conversationComplete),
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const OMR_FAST_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
] as const;

function parseAnswerKey(rawKey: string): Map<number, string> {
  const map = new Map<number, string>();
  const matches = rawKey.toUpperCase().matchAll(/(\d+)\s*[:=\-.\s]\s*([A-E])/g);
  for (const m of matches) {
    const qNum = Number(m[1]);
    const ans = m[2];
    if (qNum > 0 && qNum <= 80 && ans) {
      map.set(qNum, ans);
    }
  }
  return map;
}

function normalizeCompactBubbleCode(raw: string | undefined): string {
  const cleaned = (raw || '').trim().toUpperCase();
  if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C' || cleaned === 'D' || cleaned === 'E') {
    return cleaned;
  }
  if (cleaned === 'M' || cleaned === 'MULTIPLE' || cleaned.startsWith('MULT')) {
    return 'MULTIPLE';
  }
  if (cleaned === '-' || cleaned === '' || cleaned === 'BLANK' || cleaned === 'NONE' || cleaned === 'N/A') {
    return 'BLANK';
  }
  // Handle occasional "1:A" or "A." outputs gracefully
  const singleMatch = cleaned.match(/\b([A-E])\b/);
  if (singleMatch) return singleMatch[1];
  return 'BLANK';
}

app.post('/api/learner/omr-master-key', async (req, res) => {
  const startedAt = Date.now();
  try {
    const { image, totalQuestions = 20, lang = 'en' } = req.body as {
      image?: string;
      totalQuestions?: number;
      lang?: AppLanguage;
    };

    if (!image) {
      return res.status(400).json({ error: 'Please upload or capture a filled Master Answer Key OMR sheet.' });
    }

    const clampedTotal = Math.max(10, Math.min(80, Math.round(Number(totalQuestions) || 20)));
    const { mimeType, data } = stripDataUrlPrefix(image);
    const noteLang = lang === 'or' ? 'Write sheetNotes in concise Odia (max 15 words).' : 'Write sheetNotes in concise English (max 15 words).';

    const response = await generateContentWithFallback(
      {
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                `FAST OMR MASTER KEY EXTRACTION (${clampedTotal} questions: Q1 to Q${clampedTotal}). ` +
                `The image is already tightly clipped to the numbered OMR bubble grid and converted to high-contrast black-on-white monochrome. ` +
                `Read questions strictly in numerical order 1 through ${clampedTotal} across all columns. ` +
                `Identify the single solidly filled black bubble ("A","B","C","D","E") per row, or "-" if all bubbles in the row remain hollow/unfilled. ${noteLang}`,
            },
          ],
        },
        config: {
          temperature: 0,
          systemInstruction:
            'You are an ultra-fast optical mark recognition (OMR) master answer key digitizer. Focus solely on darkened bubbles inside the numbered bubble grid. Output only the compact JSON array without extra reasoning.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              sheetNotes: { type: Type.STRING },
            },
            required: ['answers', 'sheetNotes'],
          },
        },
      },
      OMR_FAST_MODELS
    );

    const parsed = parseJsonSafe<{
      answers: string[];
      sheetNotes: string;
    }>(response.text, 'Could not digitize Master Answer Key sheet.');

    const rawAnswers = Array.isArray(parsed.answers) ? parsed.answers : [];
    const answers: string[] = [];
    const keyPairs: string[] = [];
    let detectedCount = 0;

    for (let i = 0; i < clampedTotal; i++) {
      const norm = normalizeCompactBubbleCode(rawAnswers[i]);
      if (norm === 'A' || norm === 'B' || norm === 'C' || norm === 'D' || norm === 'E') {
        answers.push(norm);
        keyPairs.push(`${i + 1}:${norm}`);
        detectedCount++;
      } else {
        answers.push('-');
      }
    }

    const scanDurationMs = Math.max(1, Date.now() - startedAt);

    res.json({
      totalQuestions: clampedTotal,
      answerKeyString: keyPairs.join(', '),
      answers,
      detectedCount,
      sheetNotes: parsed.sheetNotes || (lang === 'or' ? 'ମାଷ୍ଟର ଉତ୍ତର ପତ୍ର ଡିଜିଟାଇଜ୍ ହୋଇଛି।' : 'Master key digitized from bubble grid.'),
      scanDurationMs,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// OMR CLASS & SECTION ROSTER DATABASE ROUTES (FILE-PERSISTED JSON STORE)
// ============================================================================

const OMR_ROSTER_DB_DIR = path.resolve(__dirname, 'data');
const OMR_ROSTER_DB_PATH = path.join(OMR_ROSTER_DB_DIR, 'omr-rosters.json');

app.get('/api/omr/rosters', async (_req, res) => {
  try {
    const raw = await fs.readFile(OMR_ROSTER_DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as { rosters?: unknown };
    res.json({ rosters: Array.isArray(parsed.rosters) ? parsed.rosters : [] });
  } catch {
    res.json({ rosters: [] });
  }
});

app.put('/api/omr/rosters', async (req, res) => {
  try {
    const { rosters } = req.body as { rosters?: unknown };
    if (!Array.isArray(rosters)) {
      return res.status(400).json({ error: 'Invalid rosters payload: expected an array.' });
    }
    if (rosters.length > 100) {
      return res.status(400).json({ error: 'Roster limit exceeded (max 100 classes).' });
    }
    await fs.mkdir(OMR_ROSTER_DB_DIR, { recursive: true });
    const tmpPath = `${OMR_ROSTER_DB_PATH}.tmp`;
    await fs.writeFile(
      tmpPath,
      JSON.stringify({ updatedAt: new Date().toISOString(), rosters }, null, 2),
      'utf-8'
    );
    await fs.rename(tmpPath, OMR_ROSTER_DB_PATH);
    res.json({ ok: true, count: rosters.length });
  } catch (err) {
    console.error('Failed to persist OMR rosters:', err);
    res.status(500).json({ error: 'Failed to save class rosters.' });
  }
});

app.post('/api/learner/omr', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {
      image,
      headerImage,
      answerKey,
      totalQuestions: requestedTotal,
      rollDigits = 3,
      lang = 'en',
    } = req.body as {
      image?: string;
      headerImage?: string;
      answerKey?: string;
      totalQuestions?: number;
      rollDigits?: number;
      lang?: AppLanguage;
    };

    if (!image) {
      return res.status(400).json({ error: 'Please upload or capture an OMR sheet photo.' });
    }
    if (!answerKey?.trim()) {
      return res.status(400).json({ error: 'Please provide the Answer Key (e.g., 1:A, 2:C, 3:B).' });
    }

    const keyMap = parseAnswerKey(answerKey);
    if (keyMap.size === 0) {
      return res.status(400).json({
        error: 'Could not parse Answer Key. Use format like: 1:A, 2:C, 3:B, 4:D',
      });
    }

    const questionNumbers = Array.from(keyMap.keys()).sort((a, b) => a - b);
    const maxQuestionNum = Math.min(
      80,
      Math.max(
        questionNumbers[questionNumbers.length - 1] || 20,
        Math.min(80, Math.max(0, Math.round(Number(requestedTotal) || 0)))
      )
    );
    const clampedRollDigits = Math.max(2, Math.min(5, Math.round(Number(rollDigits) || 3)));
    const { mimeType, data } = stripDataUrlPrefix(image);
    const noteLang = lang === 'or' ? 'Write sheetNotes in concise Odia (max 15 words).' : 'Write sheetNotes in concise English (max 15 words).';

    const cleanupJobId = generateCleanupJobId('omr');
    const stagedFiles: Array<{ mimeType: string; data: string }> = [{ mimeType, data }];
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { inlineData: { mimeType, data } },
    ];

    if (headerImage) {
      const hdr = stripDataUrlPrefix(headerImage);
      stagedFiles.push({ mimeType: hdr.mimeType, data: hdr.data });
      parts.push({ inlineData: { mimeType: hdr.mimeType, data: hdr.data } });
    }

    await stageTempStudentCopies(cleanupJobId, stagedFiles);

    try {
      parts.push({
        text:
          `FAST OMR BUBBLE-GRID SCAN (Questions 1 to ${maxQuestionNum}). ` +
          `Image 1 is tightly clipped to the numbered OMR answer bubble grid and converted to high-contrast black-on-white monochrome. ` +
          (headerImage
            ? `Image 2 is the top identification strip showing Class/Section and a ${clampedRollDigits}-digit Roll Number bubbling grid (digits 0–9 vertically per column). ` +
              `Read "detectedRollNumber" as the ${clampedRollDigits}-digit string from the darkened Roll Number bubbles (or handwritten digits if bubbles are empty; return empty string if unreadable), and read "detectedClassSection" (e.g. "Class 10 - Sec A") if visible. `
            : `If a Roll Number or Class/Section is visible in the image, return "detectedRollNumber" and "detectedClassSection"; otherwise return empty strings. `) +
          `Scan answer columns in ascending question order 1..${maxQuestionNum}. ` +
          `Return "answers" as a compact array of exact length ${maxQuestionNum}, where index i corresponds to Question i+1 using ONLY: "A","B","C","D","E" for a single solidly filled black bubble, "-" if all bubbles remain hollow/unfilled, or "M" if multiple bubbles are solidly filled. ${noteLang}`,
      });

      const response = await generateContentWithFallback(
        {
          contents: { parts },
          config: {
            temperature: 0,
            systemInstruction:
              'You are a high-speed precision OMR (Optical Mark Recognition) reader. Inspect strictly the bubble grid rows and roll number grid without guessing. Return only the minimal compact JSON schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answers: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                detectedRollNumber: { type: Type.STRING },
                detectedClassSection: { type: Type.STRING },
                sheetNotes: { type: Type.STRING },
              },
              required: ['answers', 'sheetNotes'],
            },
          },
        },
        OMR_FAST_MODELS
      );

      const parsed = parseJsonSafe<{
        answers: string[];
        detectedRollNumber?: string;
        detectedClassSection?: string;
        sheetNotes: string;
      }>(response.text, 'Could not read OMR bubble sheet.');

      const rawAnswers = Array.isArray(parsed.answers) ? parsed.answers : [];

      let correctCount = 0;
      let incorrectCount = 0;
      let invalidMultipleCount = 0;
      let unattemptedCount = 0;

      const breakdown = questionNumbers.map((qNum) => {
        const correctOption = keyMap.get(qNum)!;
        const markedOption = normalizeCompactBubbleCode(rawAnswers[qNum - 1]);
        let status: 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED' | 'INVALID_MULTIPLE' = 'INCORRECT';
        let marksAwarded = 0;

        if (markedOption === 'BLANK') {
          status = 'UNATTEMPTED';
          unattemptedCount++;
        } else if (markedOption === 'MULTIPLE') {
          status = 'INVALID_MULTIPLE';
          invalidMultipleCount++;
        } else if (markedOption === correctOption) {
          status = 'CORRECT';
          marksAwarded = 1;
          correctCount++;
        } else {
          status = 'INCORRECT';
          incorrectCount++;
        }
        return {
          questionNumber: qNum,
          markedOption,
          originalMarkedOption: markedOption,
          correctOption,
          status,
          isOverridden: false,
          isGrace: false,
          marksAwarded,
        };
      });

      const totalQuestions = questionNumbers.length;
      const accuracyPercent =
        totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 1000) / 10 : 0;
      const scanDurationMs = Math.max(1, Date.now() - startedAt);
      const cleanedRoll = (parsed.detectedRollNumber || '').replace(/\D/g, '') || null;
      const cleanedClass = (parsed.detectedClassSection || '').trim() || null;

      const purgeReceipt = await purgeTempStudentCopies(cleanupJobId);

      res.json({
        totalQuestions,
        score: correctCount,
        correctCount,
        graceCount: 0,
        incorrectCount,
        invalidMultipleCount,
        unattemptedCount,
        accuracyPercent,
        detectedRollNumber: cleanedRoll,
        detectedClassSection: cleanedClass,
        sheetNotes: parsed.sheetNotes || (lang === 'or' ? 'OMR ବବଲ୍ ଗ୍ରିଡ୍ ସ୍କାନ୍ ସମ୍ପୂର୍ଣ୍ଣ।' : 'OMR bubble grid evaluated.'),
        scanDurationMs,
        breakdown,
        cleanupJobId,
        answerCopyPurgedAt: purgeReceipt.purgedAt,
      });
    } finally {
      await purgeTempStudentCopies(cleanupJobId);
    }
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const QUESTION_PAPER_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

app.post('/api/learner/question-paper', async (req, res) => {
  try {
    const {
      schoolName = 'Govt. Nodal High School',
      examTitle = 'Unit Examination',
      grade = 'Class 10',
      subject = 'Science',
      chapter = 'Light - Reflection and Refraction',
      duration = '1 Hour 30 Minutes',
      difficulty = 'Standard',
      distribution,
      lang = 'en',
    } = req.body as {
      schoolName?: string;
      examTitle?: string;
      grade?: string;
      subject?: string;
      chapter?: string;
      duration?: string;
      difficulty?: 'Easy' | 'Standard' | 'Challenging';
      distribution?: {
        mcqCount?: number;
        mcqMarks?: number;
        fillCount?: number;
        fillMarks?: number;
        shortCount?: number;
        shortMarks?: number;
        longCount?: number;
        longMarks?: number;
      };
      lang?: AppLanguage;
    };

    const mcqCount = Math.min(15, Math.max(0, Number(distribution?.mcqCount ?? 5)));
    const mcqMarks = Math.min(5, Math.max(1, Number(distribution?.mcqMarks ?? 1)));
    const fillCount = Math.min(10, Math.max(0, Number(distribution?.fillCount ?? 5)));
    const fillMarks = Math.min(5, Math.max(1, Number(distribution?.fillMarks ?? 1)));
    const shortCount = Math.min(10, Math.max(0, Number(distribution?.shortCount ?? 5)));
    const shortMarks = Math.min(5, Math.max(1, Number(distribution?.shortMarks ?? 2)));
    const longCount = Math.min(6, Math.max(0, Number(distribution?.longCount ?? 2)));
    const longMarks = Math.min(10, Math.max(2, Number(distribution?.longMarks ?? 5)));

    const totalMarks =
      mcqCount * mcqMarks +
      fillCount * fillMarks +
      shortCount * shortMarks +
      longCount * longMarks;

    if (totalMarks <= 0) {
      return res
        .status(400)
        .json({ error: 'Please include at least one question in the distribution.' });
    }

    const safeDifficulty =
      difficulty === 'Easy' || difficulty === 'Challenging' ? difficulty : 'Standard';
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback(
      {
        contents:
          `Generate a formal, well-balanced school question paper with a complete Answer Key & Marking Scheme.\n` +
          `Exam Details:\n` +
          `- School: ${schoolName}\n` +
          `- Exam Title: ${examTitle}\n` +
          `- Class: ${grade}\n` +
          `- Subject: ${subject}\n` +
          `- Difficulty Level: ${safeDifficulty} (tailor cognitive depth and question complexity accordingly)\n` +
          `- Chapter / Topic: ${chapter}\n` +
          `- Time Allowed: ${duration}\n` +
          `- Full Marks: ${totalMarks}\n\n` +
          `Required Exact Question Distribution:\n` +
          `1. mcqs: Exactly ${mcqCount} Multiple Choice Questions (${mcqMarks} mark each). Each MCQ must have exactly 4 distinct options, the exact correct option text/letter in "answer", and a concise 1-line explanation.\n` +
          `2. fillBlanks: Exactly ${fillCount} Fill-in-the-Blank questions (${fillMarks} mark each). Include a clear blank "________" inside the sentence and provide the exact correct word/phrase in "answer".\n` +
          `3. shortAnswers: Exactly ${shortCount} Short Answer questions (${shortMarks} marks each). Provide a concise "modelAnswer" and 2-3 bulleted "markingPoints" showing how marks are awarded.\n` +
          `4. longAnswers: Exactly ${longCount} Long Answer / Descriptive questions (${longMarks} marks each). Provide a structured "modelAnswer" and step-wise "markingPoints" totaling ${longMarks} marks.\n` +
          `5. instructions: 3 to 4 crisp, standard exam instructions for students.\n` +
          `Return empty arrays for any section whose requested count is 0. Keep questions strictly aligned with ${grade} NCERT / BSE Odisha curriculum standards, avoiding duplicate questions across sections.`,
        config: {
          systemInstruction:
            'You are a senior school examination controller and curriculum expert for Indian & Odisha schools (BSE Odisha / NCERT). Create clear, unambiguous, print-ready examination papers with accurate step-by-step marking schemes. Avoid raw LaTeX delimiters like $ or \\frac; write math expressions in clean readable plain text. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              examTitle: { type: Type.STRING },
              instructions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              mcqs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctOptionLabel: { type: Type.STRING },
                    answer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    'question',
                    'options',
                    'correctOptionLabel',
                    'answer',
                    'explanation',
                  ],
                },
              },
              fillBlanks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING },
                  },
                  required: ['question', 'answer'],
                },
              },
              shortAnswers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    modelAnswer: { type: Type.STRING },
                    markingPoints: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['question', 'modelAnswer', 'markingPoints'],
                },
              },
              longAnswers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    modelAnswer: { type: Type.STRING },
                    markingPoints: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['question', 'modelAnswer', 'markingPoints'],
                },
              },
            },
            required: [
              'examTitle',
              'instructions',
              'mcqs',
              'fillBlanks',
              'shortAnswers',
              'longAnswers',
            ],
          },
        },
      },
      QUESTION_PAPER_MODELS
    );

    const parsed = parseJsonSafe<{
      examTitle: string;
      instructions: string[];
      mcqs: Array<{
        question: string;
        options: string[];
        correctOptionLabel: string;
        answer: string;
        explanation: string;
      }>;
      fillBlanks: Array<{ question: string; answer: string }>;
      shortAnswers: Array<{
        question: string;
        modelAnswer: string;
        markingPoints: string[];
      }>;
      longAnswers: Array<{
        question: string;
        modelAnswer: string;
        markingPoints: string[];
      }>;
    }>(response.text, 'Could not generate question paper.');

    res.json({
      schoolName,
      examTitle: parsed.examTitle || examTitle,
      grade,
      subject,
      chapter,
      duration,
      totalMarks,
      marksPerQuestion: {
        mcq: mcqMarks,
        fill: fillMarks,
        short: shortMarks,
        long: longMarks,
      },
      instructions: parsed.instructions || [],
      mcqs: parsed.mcqs || [],
      fillBlanks: parsed.fillBlanks || [],
      shortAnswers: parsed.shortAnswers || [],
      longAnswers: parsed.longAnswers || [],
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/photo-solver', async (req, res) => {
  try {
    const {
      image,
      subjectHint = 'Auto-detect',
      studentFocus = '',
      lang = 'en',
    } = req.body as {
      image?: string;
      subjectHint?: string;
      studentFocus?: string;
      lang?: AppLanguage;
    };

    if (!image) {
      return res.status(400).json({ error: 'Please capture or upload a photo of the textbook problem.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
      contents: {
        parts: [
          { inlineData: { mimeType, data } },
          {
            text:
              `Carefully inspect this photo of a textbook exercise, handwritten math/science question, or student doubt.\n` +
              `Subject hint: ${subjectHint}.\n` +
              (studentFocus?.trim() ? `Specific student focus/instruction: ${studentFocus.trim()}\n` : '') +
              `Tasks:\n` +
              `1. Accurately transcribe the exact problem/question visible in the image (detectedProblem). If multiple questions appear and the student did not specify one, solve the clearest primary question.\n` +
              `2. Identify the subject, chapter/topic, and difficulty level.\n` +
              `3. Provide the exact, verified finalAnswer.\n` +
              `4. Break the solution into clear numbered steps (each with stepNumber, title, working showing clean plain-text math/formulas without raw LaTeX $ delimiters, and easy explanation).\n` +
              `5. Explain the underlying core concept (coreConceptTitle & coreConceptExplanation) and connect it to a relatable everyday Indian/rural daily-life example (dailyLifeExample — e.g., bicycle, kitchen, spectacles, water pump, mirror, farming).\n` +
              `6. Add one helpful commonMistakeTip to avoid exam errors, plus a concise spokenSummary for Read Aloud.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a master Indian school teacher (NCERT / BSE Odisha Classes 5–12) specializing in visual textbook problem solving. Double-check every arithmetic, algebraic, and scientific calculation before answering. Never use raw LaTeX syntax like $ or \\frac; write math cleanly in readable plain text (e.g., 1/f = 1/v - 1/u). ' +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedProblem: { type: Type.STRING },
            subject: { type: Type.STRING },
            topic: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            finalAnswer: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stepNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  working: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['stepNumber', 'title', 'working', 'explanation'],
              },
            },
            coreConceptTitle: { type: Type.STRING },
            coreConceptExplanation: { type: Type.STRING },
            dailyLifeExample: { type: Type.STRING },
            commonMistakeTip: { type: Type.STRING },
            spokenSummary: { type: Type.STRING },
          },
          required: [
            'detectedProblem',
            'subject',
            'topic',
            'difficulty',
            'finalAnswer',
            'steps',
            'coreConceptTitle',
            'coreConceptExplanation',
            'dailyLifeExample',
            'commonMistakeTip',
            'spokenSummary',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not solve the problem from this photo.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/learner/pdf-notes', async (req, res) => {
  try {
    const {
      fileData,
      fileName,
      rawText,
      depth = 'comprehensive',
      focusArea = '',
      lang = 'en',
    } = req.body as {
      fileData?: string;
      fileName?: string;
      rawText?: string;
      depth?: 'quick' | 'comprehensive' | 'exam';
      focusArea?: string;
      lang?: AppLanguage;
    };

    if (!fileData && !rawText?.trim()) {
      return res
        .status(400)
        .json({ error: 'Please upload a study PDF/document or paste study text.' });
    }

    const langInstruction = getLanguageDirective(lang);
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (fileData) {
      const { mimeType, data } = stripDataUrlPrefix(fileData);
      // If text/plain or text/markdown arrived as base64 data URL, decode to UTF-8 text cleanly
      if (mimeType.startsWith('text/')) {
        const decoded = Buffer.from(data, 'base64').toString('utf-8').slice(0, 60000);
        parts.push({ text: `Uploaded document (${fileName || 'study-document.txt'}):\n${decoded}` });
      } else {
        parts.push({ inlineData: { mimeType, data } });
      }
    }

    const depthGuidance =
      depth === 'quick'
        ? 'Focus on high-yield crisp bullet points and 4-6 core definitions ideal for a 5-minute quick revision.'
        : depth === 'exam'
        ? 'Emphasize exam-oriented definitions, scoring keywords, formulas, probable short-answer questions, and thorough structured sections.'
        : 'Produce comprehensive, well-structured chapter study notes covering all major topics, definitions, summaries, formulas/facts, and self-check revision questions.';

    parts.push({
      text:
        `Extract and synthesize comprehensive, structured study notes from the provided study document${fileName ? ` ("${fileName}")` : ''}.\n` +
        (rawText?.trim() ? `Document text:\n${rawText.trim().slice(0, 60000)}\n\n` : '') +
        (focusArea?.trim() ? `Student Focus Area: ${focusArea.trim()}\n` : '') +
        `Note Depth Requirement: ${depthGuidance}\n` +
        `Return:\n` +
        `1. title, subject, estimatedReadTime (e.g., "6 min read")\n` +
        `2. executiveSummary: Clear 1-paragraph overview of the entire document\n` +
        `3. keyDefinitions: 5-8 important terms with crisp definition and a simple example\n` +
        `4. structuredSections: 3-6 organized study sections, each with heading, keyTakeaway, and 3-5 clear bulletPoints\n` +
        `5. importantFormulasOrFacts: Key formulas, rules, laws, or dates to memorize (plain text, no raw LaTeX $)\n` +
        `6. revisionQuestions: 4-6 self-check Q&A pairs for exam revision\n` +
        `7. spokenSummary: Short clear summary suitable for Read Aloud.`,
    });

    const response = await generateContentWithFallback({
      contents: { parts },
      config: {
        systemInstruction:
          'You are an expert academic note-taker and Indian school curriculum specialist. Extract accurate information strictly grounded in the uploaded PDF/document without hallucinating unrelated chapters. Keep formatting clean and readable. ' +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            estimatedReadTime: { type: Type.STRING },
            executiveSummary: { type: Type.STRING },
            keyDefinitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                  example: { type: Type.STRING },
                },
                required: ['term', 'definition', 'example'],
              },
            },
            structuredSections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  keyTakeaway: { type: Type.STRING },
                  bulletPoints: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['heading', 'keyTakeaway', 'bulletPoints'],
              },
            },
            importantFormulasOrFacts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            revisionQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
            spokenSummary: { type: Type.STRING },
          },
          required: [
            'title',
            'subject',
            'estimatedReadTime',
            'executiveSummary',
            'keyDefinitions',
            'structuredSections',
            'importantFormulasOrFacts',
            'revisionQuestions',
            'spokenSummary',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate study notes from this document.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// 3. SMART VISION ROUTES (BLIND & ELDERLY ASSISTANT)
// ============================================================================

app.post('/api/vision/scene', async (req, res) => {
  try {
    const { image, lang = 'en' } = req.body as {
      image?: string;
      lang?: AppLanguage;
    };
    if (!image) {
      return res.status(400).json({ error: 'Please capture or upload an image.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                'Describe this image immediately for a blind or elderly person holding a phone in front of them. ' +
                'First mention any immediate obstacles, stairs, vehicles, or safety hazards. ' +
                'If Indian currency notes or coins are visible, clearly identify the exact rupee denomination and count. ' +
                'Read any prominent text or signboards, and describe the main objects and spatial layout (left, center, right, near/far).',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are Divya Drishti, an assistive AI eyes companion for visually impaired and elderly citizens. Speak clearly, calmly, directly, and concisely so the spoken narration is immediately helpful. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              spokenNarration: { type: Type.STRING },
              hazards: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              currencyDetected: { type: Type.STRING, nullable: true },
              visibleText: { type: Type.STRING, nullable: true },
              objectsDetected: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['spokenNarration', 'hazards', 'objectsDetected'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not analyze scene.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/vision/medicine', async (req, res) => {
  try {
    const { image, lang = 'en' } = req.body as {
      image?: string;
      lang?: AppLanguage;
    };
    if (!image) {
      return res.status(400).json({ error: 'Please capture or upload a medicine strip or bottle photo.' });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                `Today's date is ${todayStr}. Carefully read this medicine strip, tablet pack, syrup bottle, or box. ` +
                `Extract: (1) Medicine Name & strength, (2) Purpose/Common medical use in simple terms, (3) Important Dosage Warning & doctor consultation note, ` +
                `(4) Exact Expiry Date printed on the package (e.g., EXP 08/2025 or EXP NOV 2026). ` +
                `Compare the printed Expiry Date against today (${todayStr}) and set expiryStatus to: ` +
                `"EXPIRED" if past today's date, "EXPIRING_SOON" if expiring within the next 60 days, "SAFE" if more than 60 days away, or "NOT_VISIBLE" if the expiry date cannot be clearly seen in the photo. ` +
                `Never guess an expiry date if it is obscured or blurry — mark it NOT_VISIBLE and advise checking the other side of the strip.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a careful Pharmacist Assistant helping elderly and visually impaired users read medicine labels safely. Prioritize patient safety above everything. Always remind users to follow their doctor’s prescription. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              medicineName: { type: Type.STRING },
              composition: { type: Type.STRING },
              purpose: { type: Type.STRING },
              dosageWarning: { type: Type.STRING },
              expiryDate: { type: Type.STRING },
              expiryStatus: {
                type: Type.STRING,
                enum: ['EXPIRED', 'EXPIRING_SOON', 'SAFE', 'NOT_VISIBLE'],
              },
              expiryMessage: { type: Type.STRING },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'medicineName',
              'composition',
              'purpose',
              'dosageWarning',
              'expiryDate',
              'expiryStatus',
              'expiryMessage',
              'spokenSummary',
            ],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not read medicine label.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// 4. WEATHER & DISASTER ALERT ROUTE (OPEN-METEO + GEMINI ADVISORY)
// ============================================================================

const ODISHA_COORDS_FALLBACK: Record<string, { lat: number; lon: number; displayName: string }> = {
  sambalpur: { lat: 21.4669, lon: 83.9812, displayName: 'Sambalpur, Odisha' },
  subarnapur: { lat: 20.8332, lon: 83.9167, displayName: 'Subarnapur (Sonepur), Odisha' },
  sonepur: { lat: 20.8332, lon: 83.9167, displayName: 'Subarnapur (Sonepur), Odisha' },
  bhubaneswar: { lat: 20.2961, lon: 85.8245, displayName: 'Bhubaneswar, Odisha' },
  cuttack: { lat: 20.4625, lon: 85.883, displayName: 'Cuttack, Odisha' },
  puri: { lat: 19.8135, lon: 85.8312, displayName: 'Puri, Odisha' },
  balasore: { lat: 21.4934, lon: 86.9135, displayName: 'Balasore, Odisha' },
  bargarh: { lat: 21.3355, lon: 83.6194, displayName: 'Bargarh, Odisha' },
  balangir: { lat: 20.7011, lon: 83.4846, displayName: 'Balangir, Odisha' },
  koraput: { lat: 18.8135, lon: 82.7123, displayName: 'Koraput, Odisha' },
  berhampur: { lat: 19.315, lon: 84.7941, displayName: 'Berhampur (Ganjam), Odisha' },
  rourkela: { lat: 22.2604, lon: 84.8536, displayName: 'Rourkela (Sundargarh), Odisha' },
};

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Fog / Mist';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code >= 66 && code <= 67) return 'Freezing Rain';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

app.post('/api/weather', async (req, res) => {
  try {
    const { query, lat, lon, lang = 'en' } = req.body as {
      query?: string;
      lat?: number;
      lon?: number;
      lang?: AppLanguage;
    };

    let latitude = lat;
    let longitude = lon;
    let locationName = query?.trim() || 'Sambalpur, Odisha';

    if (latitude === undefined || longitude === undefined) {
      const normalized = locationName.toLowerCase().replace(/,.*$/, '').trim();
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        normalized
      )}&count=5&language=en&format=json`;
      const geoResp = await fetch(geoUrl);
      if (geoResp.ok) {
        const geoJson = (await geoResp.json()) as {
          results?: Array<{
            name: string;
            admin1?: string;
            country?: string;
            country_code?: string;
            latitude: number;
            longitude: number;
          }>;
        };
        const results = geoJson.results || [];
        const preferred =
          results.find((r) => r.country_code === 'IN' && r.admin1?.toLowerCase().includes('odisha')) ||
          results.find((r) => r.country_code === 'IN') ||
          results[0];
        if (preferred) {
          latitude = preferred.latitude;
          longitude = preferred.longitude;
          locationName = [preferred.name, preferred.admin1, preferred.country]
            .filter(Boolean)
            .join(', ');
        }
      }

      if (latitude === undefined || longitude === undefined) {
        const fallback = ODISHA_COORDS_FALLBACK[normalized];
        if (fallback) {
          latitude = fallback.lat;
          longitude = fallback.lon;
          locationName = fallback.displayName;
        } else {
          return res.status(404).json({
            error: `Location "${locationName}" could not be found. Try entering a District name like Sambalpur, Subarnapur, Cuttack, or Puri.`,
          });
        }
      }
    } else {
      locationName = `Current Location (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E)`;
    }

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
      `&timezone=auto&forecast_days=3`;

    const weatherResp = await fetch(weatherUrl);
    if (!weatherResp.ok) {
      throw new Error('Failed to fetch live weather data from Open-Meteo.');
    }

    const weatherData = (await weatherResp.json()) as {
      current: {
        temperature_2m: number;
        relative_humidity_2m: number;
        apparent_temperature: number;
        precipitation: number;
        weather_code: number;
        wind_speed_10m: number;
        time: string;
      };
      daily: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_sum: number[];
        precipitation_probability_max: number[];
        wind_speed_10m_max: number[];
      };
    };

    const currentSummary = {
      temperature: weatherData.current.temperature_2m,
      feelsLike: weatherData.current.apparent_temperature,
      humidity: weatherData.current.relative_humidity_2m,
      windSpeed: weatherData.current.wind_speed_10m,
      precipitation: weatherData.current.precipitation,
      weatherCode: weatherData.current.weather_code,
      condition: describeWmoCode(weatherData.current.weather_code),
      observedAt: weatherData.current.time,
    };

    const forecast = weatherData.daily.time.map((date, idx) => ({
      date,
      tempMax: weatherData.daily.temperature_2m_max[idx],
      tempMin: weatherData.daily.temperature_2m_min[idx],
      rainMm: weatherData.daily.precipitation_sum[idx],
      rainChance: weatherData.daily.precipitation_probability_max[idx],
      maxWind: weatherData.daily.wind_speed_10m_max[idx],
      weatherCode: weatherData.daily.weather_code[idx],
      condition: describeWmoCode(weatherData.daily.weather_code[idx]),
    }));

    const langInstruction = getLanguageDirective(lang);

    const advisoryResp = await generateContentWithFallback({
        contents:
          `Live Weather for ${locationName}:\n` +
          `Current: ${currentSummary.temperature}°C (feels like ${currentSummary.feelsLike}°C), Humidity ${currentSummary.humidity}%, Wind ${currentSummary.windSpeed} km/h, Rain ${currentSummary.precipitation} mm, Condition: ${currentSummary.condition}.\n` +
          `3-Day Forecast:\n` +
          forecast
            .map(
              (d) =>
                `- ${d.date}: High ${d.tempMax}°C, Low ${d.tempMin}°C, Rain ${d.rainMm}mm (${d.rainChance}% chance), Max Wind ${d.maxWind} km/h, ${d.condition}`
            )
            .join('\n') +
          `\nGenerate actionable agricultural and disaster safety advisories for local farmers and families: ` +
          `(1) Overall alertLevel (NORMAL, ADVISORY, WARNING, or SEVERE based on real temperatures/rain/wind — e.g. heatwave if >40°C, heavy rain/cyclone risk if rain >35mm or wind >45km/h), ` +
          `(2) Clear Pesticide Spraying recommendation for today (SAFE, CAUTION, or AVOID — consider rain chance, wind speed >15 km/h, and heat), ` +
          `(3) 3-4 practical farming advisories (irrigation, harvesting, paddy drainage, storage), ` +
          `(4) 2-3 human/livestock safety precautions, and (5) a clear spokenSummary for Read Aloud.`,
        config: {
          systemInstruction:
            'You are an Agro-Meteorologist and Disaster Preparedness Advisor serving rural Odisha and India. Base all warnings strictly on the provided live weather telemetry without fabricating extreme disasters if the weather is mild. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              alertLevel: {
                type: Type.STRING,
                enum: ['NORMAL', 'ADVISORY', 'WARNING', 'SEVERE'],
              },
              headline: { type: Type.STRING },
              pesticideSprayStatus: {
                type: Type.STRING,
                enum: ['SAFE', 'CAUTION', 'AVOID'],
              },
              pesticideSprayReason: { type: Type.STRING },
              farmingAdvisories: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              safetyPrecautions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'alertLevel',
              'headline',
              'pesticideSprayStatus',
              'pesticideSprayReason',
              'farmingAdvisories',
              'safetyPrecautions',
              'spokenSummary',
            ],
          },
        },
    });

    const advisory = parseJsonSafe(advisoryResp.text, 'Could not generate weather advisory.');

    res.json({
      location: { name: locationName, latitude, longitude },
      current: currentSummary,
      forecast,
      advisory,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// 5. AI SIGN LANGUAGE BRIDGE ROUTES
// ============================================================================

app.post('/api/sign/interpret', async (req, res) => {
  try {
    const { image, lang = 'en' } = req.body as {
      image?: string;
      lang?: AppLanguage;
    };
    if (!image) {
      return res.status(400).json({ error: 'Please capture or upload a hand gesture photo.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text:
                'Interpret the hand gesture, Indian Sign Language (ISL), American Sign Language (ASL), finger-spelled letter/number, or everyday universal gesture shown in this photo (such as Hello, Help, Water, Pain, Yes, No, Thank You, Food, Stop, OK, Good, or numbers 0-9 / alphabets A-Z). ' +
                'Provide the most likely sign meaning, a natural spoken phrase the person wants to communicate, confidence level, what handshape you observe, and up to 2 possible alternative interpretations if ambiguous. ' +
                'If no hand or clear gesture is visible, state that clearly.',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a compassionate Sign Language Interpreter supporting communication between deaf/speech-impaired individuals and hearing community members. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSign: { type: Type.STRING },
              spokenPhrase: { type: Type.STRING },
              confidence: { type: Type.STRING },
              gestureObserved: { type: Type.STRING },
              alternatives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['detectedSign', 'spokenPhrase', 'confidence', 'gestureObserved', 'alternatives'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not interpret hand gesture.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/sign/guide', async (req, res) => {
  try {
    const { sentence, lang = 'en' } = req.body as {
      sentence?: string;
      lang?: AppLanguage;
    };
    if (!sentence?.trim()) {
      return res.status(400).json({ error: 'Please enter or speak a sentence to convert to sign steps.' });
    }

    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
        contents:
          `Convert this sentence into a clear, step-by-step visual hand gesture guide so a hearing person can communicate clearly with a deaf or speech-impaired person (using simple Indian Sign Language / universal clear gestures): "${sentence.trim()}". ` +
          `Break the sentence into 2 to 6 core concept words/steps. For each step, choose the closest visualIconType from: "wave", "open_palm", "point_self", "point_forward", "drink", "eat", "heart", "help", "stop", "yes_nod", "no_shake", "question", "medical", "number".`,
        config: {
          systemInstruction:
            'You are an expert Sign Language Educator creating simple, crystal-clear visual gesture instructions that anyone can perform immediately during daily conversations or emergencies. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              originalSentence: { type: Type.STRING },
              simplifiedGloss: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    handShape: { type: Type.STRING },
                    movement: { type: Type.STRING },
                    facialExpression: { type: Type.STRING },
                    instruction: { type: Type.STRING },
                    visualIconType: {
                      type: Type.STRING,
                      enum: [
                        'wave',
                        'open_palm',
                        'point_self',
                        'point_forward',
                        'drink',
                        'eat',
                        'heart',
                        'help',
                        'stop',
                        'yes_nod',
                        'no_shake',
                        'question',
                        'medical',
                        'number',
                      ],
                    },
                  },
                  required: [
                    'word',
                    'handShape',
                    'movement',
                    'facialExpression',
                    'instruction',
                    'visualIconType',
                  ],
                },
              },
            },
            required: ['originalSentence', 'simplifiedGloss', 'steps'],
          },
        },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate sign language guide.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// 6. SMART ROUTINE & DAILY PLANNER ROUTES (BRIEFING + BEDTIME STORIES/BHAJANS)
// ============================================================================

app.post('/api/routine/briefing', async (req, res) => {
  try {
    const {
      dateIso,
      lang = 'en',
      region = 'Odisha & India',
    } = req.body as {
      dateIso?: string;
      lang?: AppLanguage;
      region?: string;
    };

    const safeDate = dateIso ? new Date(dateIso) : new Date();
    const readableDate = Number.isNaN(safeDate.getTime())
      ? new Date().toLocaleDateString('en-IN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : safeDate.toLocaleDateString('en-IN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });

    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
      contents:
        `Prepare a crisp, uplifting morning audio briefing for today (${readableDate}) for a resident of ${region}. ` +
        `Include: ` +
        `1. A warm morning greeting. ` +
        `2. Date significance: authentic historical, national, international, or cultural significance of this calendar date (${readableDate}) — if no major global observance falls on it, share a genuine historical milestone or seasonal agricultural/cultural note for this month & day. ` +
        `3. One memorable motivational quote with its author. ` +
        `4. Exactly 4 concise, constructive daily news & awareness headlines covering India, Odisha, agriculture/rural welfare, science/education, or health tips (clearly written as brief audio-ready sentences). ` +
        `5. A cohesive, smooth spokenScript (around 120-160 words) that reads the greeting, date significance, quote, and headlines naturally as a morning radio briefing.`,
      config: {
        systemInstruction:
          'You are a warm, calm, trustworthy morning radio host and daily planner assistant. Keep headlines factual, grounded, constructive, and easy to listen to when waking up. ' +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            greeting: { type: Type.STRING },
            dateLabel: { type: Type.STRING },
            dateSignificance: { type: Type.STRING },
            motivationalQuote: { type: Type.STRING },
            quoteAuthor: { type: Type.STRING },
            newsHeadlines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  headline: { type: Type.STRING },
                },
                required: ['topic', 'headline'],
              },
            },
            spokenScript: { type: Type.STRING },
          },
          required: [
            'greeting',
            'dateLabel',
            'dateSignificance',
            'motivationalQuote',
            'quoteAuthor',
            'newsHeadlines',
            'spokenScript',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate morning audio briefing.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/routine/bedtime-content', async (req, res) => {
  try {
    const {
      mode = 'story',
      theme = 'Lord Jagannath & Odisha Heritage',
      lang = 'en',
    } = req.body as {
      mode?: 'bhajan' | 'story';
      theme?: string;
      lang?: AppLanguage;
    };

    const langInstruction = getLanguageDirective(lang);
    const promptText =
      mode === 'bhajan'
        ? `Compose a serene, devotional evening bhajan / prayer contemplation inspired by "${theme}" suitable for winding down before sleep. Include 4 gentle lyrical verses/paragraphs, a short peaceful blessing, and a slow, soothing spokenScript for audio narration.`
        : `Write a gentle, calming bedtime mythological story inspired by "${theme}" (Indian/Odisha timeless wisdom — e.g., Jagannath lore, Ramayana, Mahabharata, Puranas, or Panchatantra). Structure it into 4-5 soothing paragraphs with a peaceful moral/reflection and a calm spokenScript (180-240 words) suitable for listening before sleep.`;

    const response = await generateContentWithFallback({
      contents: promptText,
      config: {
        systemInstruction:
          'You are a gentle evening storyteller and devotional guide. Write with peaceful rhythm, warmth, and cultural authenticity appropriate for families, elders, and students winding down for restful sleep. ' +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            paragraphs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            moralOrBlessing: { type: Type.STRING },
            spokenScript: { type: Type.STRING },
          },
          required: ['title', 'subtitle', 'paragraphs', 'moralOrBlessing', 'spokenScript'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate bedtime content.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// TRAFFIC AI ROUTES (Vehicle Density Detection + Road Safety & Violation Check)
// ============================================================================

app.post('/api/traffic/density', async (req, res) => {
  try {
    const { image, laneHint = 'Northbound Junction', lang = 'en' } = req.body as {
      image?: string;
      laneHint?: string;
      lang?: AppLanguage;
    };
    if (!image) {
      return res.status(400).json({ error: 'Please provide a road traffic image or frame.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);
    const langInstruction = getLanguageDirective(lang);

    const response = await generateContentWithFallback({
      contents: {
        parts: [
          { inlineData: { mimeType, data } },
          {
            text:
              `Analyze this road traffic photo/camera frame (junction lane: ${laneHint}). ` +
              `Carefully count visible vehicles in four exact categories: ` +
              `1) twoWheelers (motorcycles, scooters, mopeds), ` +
              `2) carsAndAutos (cars, SUVs, vans, auto-rickshaws, e-rickshaws), ` +
              `3) busesAndTrucks (city buses, school buses, trucks, heavy commercial vehicles), ` +
              `4) emergencyVehicles (ambulances, fire engines, police patrol vehicles with beacons/markings). ` +
              `Compute congestionLevel strictly as one of: "LOW", "MODERATE", "HIGH", or "CRITICAL" based on vehicle count & lane occupancy (if an emergency vehicle is present, note it clearly in emergencyType such as "Ambulance" or "Fire Engine", otherwise "None"). ` +
              `Recommend an adaptive green signal duration (recommendedGreenSeconds between 15 and 65 seconds: ~15-20s for LOW, ~30-35s for MODERATE, ~45-50s for HIGH, ~60s for CRITICAL, or 45-60s priority corridor if an emergency vehicle is approaching). ` +
              `Provide concise sceneSummary, signalAdvisory, and spokenSummary.`,
          },
        ],
      },
      config: {
        systemInstruction:
          `You are an Intelligent Transportation Systems (ITS) Computer Vision Traffic Engineer for Indian urban and rural roads. ` +
          `Count vehicles honestly from what is actually visible in the frame without exaggerating. ` +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            twoWheelers: { type: Type.INTEGER },
            carsAndAutos: { type: Type.INTEGER },
            busesAndTrucks: { type: Type.INTEGER },
            emergencyVehicles: { type: Type.INTEGER },
            emergencyType: { type: Type.STRING },
            congestionLevel: { type: Type.STRING },
            recommendedGreenSeconds: { type: Type.INTEGER },
            confidencePercent: { type: Type.NUMBER },
            sceneSummary: { type: Type.STRING },
            signalAdvisory: { type: Type.STRING },
            spokenSummary: { type: Type.STRING },
          },
          required: [
            'twoWheelers',
            'carsAndAutos',
            'busesAndTrucks',
            'emergencyVehicles',
            'emergencyType',
            'congestionLevel',
            'recommendedGreenSeconds',
            'confidencePercent',
            'sceneSummary',
            'signalAdvisory',
            'spokenSummary',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not parse traffic density response.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/traffic/safety', async (req, res) => {
  try {
    const { image } = req.body as { image?: string };
    if (!image) {
      return res.status(400).json({ error: 'Please provide a road or rider photo to inspect.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(image);

    const response = await generateContentWithFallback({
      contents: {
        parts: [
          { inlineData: { mimeType, data } },
          {
            text:
              `Inspect this road, intersection, or rider photo for traffic safety compliance under Indian Motor Vehicles Act & Odisha road safety guidelines. ` +
              `Evaluate: ` +
              `1) helmetCheck — check if two-wheeler riders/pillions are visible and whether they are wearing helmets (status: "SAFE", "VIOLATION", or "NOT_VISIBLE"). ` +
              `2) zebraCrossingCheck — check if a pedestrian zebra crossing is visible and whether vehicles are blocking/crossing over it improperly (status: "CLEAR", "OBSTRUCTED", or "NOT_VISIBLE"). ` +
              `3) roadSignage — identify every visible traffic sign (e.g., School Ahead, Speed Limit 20/60, Stop, No Parking, Highway direction) and explain its meaning. ` +
              `4) violationsFound — list any concrete road safety violations visible (with severity "LOW", "MEDIUM", or "HIGH" and brief rule/awareness note). ` +
              `5) Provide complianceStatus ("COMPLIANT", "CAUTION", or "VIOLATION_DETECTED"), overallScore (0-100), 3-4 practical safetyTips, a citizenAdvisory, and a spokenSummary. ` +
              `CRITICAL BILINGUAL REQUIREMENT: Populate EVERY "*En" field in clear, simple English AND EVERY "*Or" field in natural, accurate Odia script (ଓଡ଼ିଆ) so users can switch languages instantaneously.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a bilingual (English & Odia) Road Safety Inspector and Traffic Awareness Educator for Indian roads. Be factual, constructive, non-punitive, and accurate to what is visually present in the image.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            complianceStatus: { type: Type.STRING },
            overallScore: { type: Type.INTEGER },
            helmetCheck: {
              type: Type.OBJECT,
              properties: {
                applicable: { type: Type.BOOLEAN },
                status: { type: Type.STRING },
                detailEn: { type: Type.STRING },
                detailOr: { type: Type.STRING },
              },
              required: ['applicable', 'status', 'detailEn', 'detailOr'],
            },
            zebraCrossingCheck: {
              type: Type.OBJECT,
              properties: {
                applicable: { type: Type.BOOLEAN },
                status: { type: Type.STRING },
                detailEn: { type: Type.STRING },
                detailOr: { type: Type.STRING },
              },
              required: ['applicable', 'status', 'detailEn', 'detailOr'],
            },
            roadSignage: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  signNameEn: { type: Type.STRING },
                  signNameOr: { type: Type.STRING },
                  meaningEn: { type: Type.STRING },
                  meaningOr: { type: Type.STRING },
                },
                required: ['signNameEn', 'signNameOr', 'meaningEn', 'meaningOr'],
              },
            },
            violationsFound: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  titleEn: { type: Type.STRING },
                  titleOr: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  fineOrRuleNoteEn: { type: Type.STRING },
                  fineOrRuleNoteOr: { type: Type.STRING },
                },
                required: ['titleEn', 'titleOr', 'severity', 'fineOrRuleNoteEn', 'fineOrRuleNoteOr'],
              },
            },
            safetyTipsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
            safetyTipsOr: { type: Type.ARRAY, items: { type: Type.STRING } },
            citizenAdvisoryEn: { type: Type.STRING },
            citizenAdvisoryOr: { type: Type.STRING },
            spokenSummaryEn: { type: Type.STRING },
            spokenSummaryOr: { type: Type.STRING },
          },
          required: [
            'complianceStatus',
            'overallScore',
            'helmetCheck',
            'zebraCrossingCheck',
            'roadSignage',
            'violationsFound',
            'safetyTipsEn',
            'safetyTipsOr',
            'citizenAdvisoryEn',
            'citizenAdvisoryOr',
            'spokenSummaryEn',
            'spokenSummaryOr',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not parse road safety analysis response.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// NATIVE NEURAL TEXT-TO-SPEECH ROUTE (ODIA or-IN & INDIAN ENGLISH en-IN)
// ============================================================================

function wrapPcm16ToWavBase64(pcmBase64: string, sampleRate = 24000): string {
  const pcmBuf = Buffer.from(pcmBase64, 'base64');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]).toString('base64');
}

app.post('/api/tts', async (req, res) => {
  try {
    const { text, lang = 'en' } = req.body as {
      text?: string;
      lang?: AppLanguage;
    };

    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const safeText = trimmed.slice(0, 1800);
    const hasOdiaChars = /[\u0B00-\u0B7F]/.test(safeText);
    const effectiveIsOdia = hasOdiaChars || lang === 'or';
    const langCode = effectiveIsOdia ? 'or-IN' : 'en-IN';

    const styleInstruction = effectiveIsOdia
      ? 'Speak in crystal-clear, warm, natural native Odia (or-IN) from Odisha with accurate Odia phonetics, gentle cadence, and clear pronunciation of any embedded numbers or English technical terms.'
      : 'Speak in crystal-clear, warm, articulate Indian English (en-IN) with accurate pronunciation, natural pacing, and clear reading of numbers and units.';

    const ai = getAiClient('v1beta');

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: safeText,
                speechMetadata: {
                  style: styleInstruction,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (msg.includes('speechMetadata') || msg.includes('INVALID_ARGUMENT')) {
        response = await ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${styleInstruction}\n\nRead aloud verbatim:\n${safeText}`,
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });
      } else {
        throw primaryErr;
      }
    }

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawAudio = inlineData?.data;
    const rawMime = (inlineData?.mimeType || 'audio/wav').toLowerCase();

    if (!rawAudio) {
      return res.status(502).json({ error: 'No audio data returned by TTS engine.' });
    }

    // Unary gemini-3.8-flash-lite-tts returns audio/wav directly; only wrap if raw L16/PCM is ever returned
    const audioBase64 =
      rawMime.includes('l16') || rawMime.includes('pcm')
        ? wrapPcm16ToWavBase64(rawAudio, 24000)
        : rawAudio;

    res.json({
      audioBase64,
      mimeType: 'audio/wav',
      langCode,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// SWASTHYA AI SYMPTOM CHECKER (EDUCATIONAL HEALTH GUIDANCE & CLINIC TRIAGE)
// ============================================================================

app.post('/api/swasthya/symptom-check', async (req, res) => {
  try {
    const {
      symptoms = [],
      duration = '1-3 days',
      severity = 'mild',
      severityScore = 4,
      ageGroup = 'adult',
      redFlags = [],
      additionalNotes = '',
      chronicContext = '',
      lang = 'en',
    } = req.body as {
      symptoms?: string[];
      duration?: string;
      severity?: 'mild' | 'moderate' | 'severe';
      severityScore?: number;
      ageGroup?: 'child' | 'adult' | 'senior';
      redFlags?: string[];
      additionalNotes?: string;
      chronicContext?: string;
      lang?: AppLanguage;
    };

    const cleanSymptoms = Array.isArray(symptoms)
      ? symptoms
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 120))
          .slice(0, 15)
      : [];
    const cleanNotes = typeof additionalNotes === 'string' ? additionalNotes.trim().slice(0, 600) : '';
    const cleanRedFlags = Array.isArray(redFlags)
      ? redFlags
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .map((f) => f.trim().slice(0, 140))
          .slice(0, 10)
      : [];

    if (cleanSymptoms.length === 0 && !cleanNotes) {
      return res.status(400).json({
        error: 'Please select or describe at least one current symptom before checking.',
      });
    }

    const cleanDuration = typeof duration === 'string' ? duration.trim().slice(0, 80) : '1-3 days';
    const cleanSeverity: 'mild' | 'moderate' | 'severe' =
      severity === 'severe' || severity === 'moderate' ? severity : 'mild';
    const cleanScore = Math.max(1, Math.min(10, Math.round(Number(severityScore) || 4)));
    const cleanAgeGroup: 'child' | 'adult' | 'senior' =
      ageGroup === 'child' || ageGroup === 'senior' ? ageGroup : 'adult';
    const cleanChronic = typeof chronicContext === 'string' ? chronicContext.trim().slice(0, 300) : '';
    const langInstruction = getLanguageDirective(lang === 'or' ? 'or' : 'en');

    const promptText =
      `Provide responsible, non-diagnostic general health education and care-level guidance for the following symptom log:\n` +
      `- Logged Symptoms: ${cleanSymptoms.length > 0 ? cleanSymptoms.join(', ') : 'Described in notes'}\n` +
      `- Duration: ${cleanDuration}\n` +
      `- Reported Severity: ${cleanSeverity.toUpperCase()} (${cleanScore}/10)\n` +
      `- Age Group: ${cleanAgeGroup}\n` +
      `- Emergency Warning Signs Checked: ${cleanRedFlags.length > 0 ? cleanRedFlags.join(', ') : 'None checked'}\n` +
      (cleanChronic ? `- Existing Chronic Conditions Noted by User: ${cleanChronic}\n` : '') +
      (cleanNotes ? `- Additional User Notes: ${cleanNotes}\n` : '') +
      `\nCare Level Selection Rules:\n` +
      `1. "URGENT_CARE_NOW": Use whenever any emergency warning sign is checked, or when severe symptoms (especially chest pain, breathing distress, neurological signs, severe dehydration, or high persistent fever in a child/senior) warrant immediate medical attention or calling 108.\n` +
      `2. "CLINIC_VISIT_ADVISED": Use for moderate symptoms, symptoms lasting more than 3 days, worsening symptoms, vulnerable age groups (child/senior) with moderate discomfort, or symptoms interacting with chronic conditions.\n` +
      `3. "SELF_CARE_EDUCATION": Use ONLY for mild, short-duration symptoms without warning signs where general health education, rest, hydration, and careful monitoring are appropriate—while still noting clear signs for visiting a clinic.\n\n` +
      `Strict Safety Rules:\n` +
      `- NEVER diagnose a disease or state that the user has a specific medical condition.\n` +
      `- NEVER prescribe antibiotics, steroids, prescription medications, or specific drug dosages.\n` +
      `- Keep explanations clear, calm, empathetic, and practical for citizens in Odisha/India (referencing PHC/CHC clinics, qualified doctors, or 108 Ambulance where relevant).\n` +
      `- Return valid JSON matching the schema.`;

    const response = await generateContentWithFallback(
      {
        contents: promptText,
        config: {
          systemInstruction:
            'You are a careful, empathetic public health educator for Swasthya (a community health companion in Odisha, India). You provide general health education and safe clinic-visit guidance based on logged symptom severity and duration. You NEVER diagnose medical conditions and NEVER prescribe medications or dosages. Always prioritize patient safety and encourage consulting qualified healthcare professionals. ' +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              careLevel: {
                type: Type.STRING,
                description: 'Must be exactly one of: SELF_CARE_EDUCATION, CLINIC_VISIT_ADVISED, URGENT_CARE_NOW',
              },
              careHeadline: { type: Type.STRING },
              careSummary: { type: Type.STRING },
              recommendedFacilityType: { type: Type.STRING },
              educationalContext: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['topic', 'explanation'],
                },
              },
              homeComfortTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              whenToVisitClinic: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              questionsForDoctor: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'careLevel',
              'careHeadline',
              'careSummary',
              'recommendedFacilityType',
              'educationalContext',
              'homeComfortTips',
              'whenToVisitClinic',
              'questionsForDoctor',
              'spokenSummary',
            ],
          },
        },
      },
      ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Could not generate health education guidance.'
    );

    // Deterministic server-side safety escalation guardrails
    let careLevel: 'SELF_CARE_EDUCATION' | 'CLINIC_VISIT_ADVISED' | 'URGENT_CARE_NOW' =
      parsed.careLevel === 'URGENT_CARE_NOW' ||
      parsed.careLevel === 'CLINIC_VISIT_ADVISED' ||
      parsed.careLevel === 'SELF_CARE_EDUCATION'
        ? parsed.careLevel
        : 'CLINIC_VISIT_ADVISED';

    if (cleanRedFlags.length > 0) {
      careLevel = 'URGENT_CARE_NOW';
    } else if (cleanSeverity === 'severe' && careLevel === 'SELF_CARE_EDUCATION') {
      careLevel = 'CLINIC_VISIT_ADVISED';
    } else if (cleanSeverity === 'moderate' && cleanScore >= 7 && careLevel === 'SELF_CARE_EDUCATION') {
      careLevel = 'CLINIC_VISIT_ADVISED';
    }

    const toStringList = (val: unknown, limit: number): string[] =>
      Array.isArray(val)
        ? val
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())
            .slice(0, limit)
        : [];

    const educationalContext = Array.isArray(parsed.educationalContext)
      ? parsed.educationalContext
          .map((item: unknown) => {
            const obj = (item ?? {}) as Record<string, unknown>;
            return {
              topic: typeof obj.topic === 'string' ? obj.topic.trim() : '',
              explanation: typeof obj.explanation === 'string' ? obj.explanation.trim() : '',
            };
          })
          .filter((entry) => entry.topic.length > 0 && entry.explanation.length > 0)
          .slice(0, 4)
      : [];

    res.json({
      careLevel,
      careHeadline:
        typeof parsed.careHeadline === 'string' && parsed.careHeadline.trim()
          ? parsed.careHeadline.trim()
          : careLevel === 'URGENT_CARE_NOW'
          ? 'Prompt Medical Evaluation Recommended'
          : careLevel === 'CLINIC_VISIT_ADVISED'
          ? 'Visit a Local Clinic or Doctor Recommended'
          : 'General Health Education & Home Monitoring',
      careSummary: typeof parsed.careSummary === 'string' ? parsed.careSummary.trim() : '',
      recommendedFacilityType:
        typeof parsed.recommendedFacilityType === 'string'
          ? parsed.recommendedFacilityType.trim()
          : '',
      educationalContext,
      homeComfortTips: toStringList(parsed.homeComfortTips, 5),
      whenToVisitClinic: toStringList(parsed.whenToVisitClinic, 5),
      questionsForDoctor: toStringList(parsed.questionsForDoctor, 4),
      spokenSummary: typeof parsed.spokenSummary === 'string' ? parsed.spokenSummary.trim() : '',
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ============================================================================
// TEACHERS MORNING ASSEMBLY GENERATOR (STRICTLY ON-DEMAND)
// ============================================================================

app.get('/api/teacher/morning-assembly', async (_req, res) => {
  try {
    const store = await readAssemblyStore();
    const ist = getIstDateParts();
    const nextRunIso = getNext6AmIstIso();

    res.json({
      config: { ...store.config, enabled: false },
      todayDateKey: ist.dateKey,
      todayDisplayDate: ist.humanDateEn,
      currentIstTime: ist.timeStr,
      nextRunIso,
      isAutoGenerating: false,
      scripts: store.scripts,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load morning assembly records.',
    });
  }
});

app.put('/api/teacher/morning-assembly/config', async (req, res) => {
  try {
    const { schoolName, defaultLang } = req.body as {
      enabled?: boolean;
      schoolName?: string;
      defaultLang?: AssemblyLanguage;
    };

    const store = await readAssemblyStore();
    // Always keep automated background generation disabled; scripts generate strictly on demand
    store.config.enabled = false;
    if (typeof schoolName === 'string' && schoolName.trim()) {
      store.config.schoolName = schoolName.trim().slice(0, 120);
    }
    if (defaultLang === 'en' || defaultLang === 'or' || defaultLang === 'bilingual') {
      store.config.defaultLang = defaultLang;
    }

    await writeAssemblyStore(store);

    res.json({
      config: store.config,
      nextRunIso: getNext6AmIstIso(),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save assembly settings.',
    });
  }
});

app.post('/api/teacher/morning-assembly/generate', async (req, res) => {
  try {
    const { dateKey, schoolName, lang } = req.body as {
      dateKey?: string;
      schoolName?: string;
      lang?: AssemblyLanguage;
    };

    const store = await readAssemblyStore();
    const safeLang: AssemblyLanguage =
      lang === 'en' || lang === 'or' || lang === 'bilingual' ? lang : store.config.defaultLang;
    const safeSchool =
      typeof schoolName === 'string' && schoolName.trim()
        ? schoolName.trim().slice(0, 120)
        : store.config.schoolName;

    const script = await generateMorningAssemblyScript({
      dateKey,
      schoolName: safeSchool,
      lang: safeLang,
      triggeredBy: 'manual',
    });

    const updated = await readAssemblyStore();
    res.json({
      script,
      scripts: updated.scripts,
      config: updated.config,
      nextRunIso: getNext6AmIstIso(),
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/teacher/morning-assembly/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const store = await readAssemblyStore();
    store.scripts = store.scripts.filter((s) => s.id !== id);
    await writeAssemblyStore(store);
    res.json({ scripts: store.scripts });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to delete assembly script.',
    });
  }
});

// Optional online handwritten register OCR assist (complements 100% offline canvas scanner)
app.post('/api/attendance/scan-register', async (req, res) => {
  try {
    const {
      imageDataUrl,
      rosterSummary = [],
      knownClasses = [],
      knownSubjects = [],
    } = req.body as {
      imageDataUrl?: string;
      rosterSummary?: Array<{ rollNumber: string; name: string }>;
      knownClasses?: string[];
      knownSubjects?: string[];
    };

    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      return res.status(400).json({ error: 'Register image is required.' });
    }

    const { mimeType, data } = stripDataUrlPrefix(imageDataUrl);
    const rosterHint = rosterSummary
      .slice(0, 60)
      .map((s) => `${s.rollNumber}: ${s.name}`)
      .join('\n');

    const response = await generateContentWithFallback({
      contents: {
        parts: [
          { inlineData: { mimeType, data } },
          {
            text:
              `Inspect this physical handwritten or printed school attendance register photo.\n` +
              `1) Identify the Class & Section (known classes: ${knownClasses.join(', ') || 'Class 6-12'}).\n` +
              `2) Identify the Subject if written (known subjects: ${knownSubjects.join(', ') || 'Mathematics, Science, English, Social Science, Odia'}).\n` +
              `3) Extract every visible student row with rollNumber, studentName, attendance ('PRESENT' for P / tick / ✓, 'ABSENT' for A / cross / ✗ / red circle, 'EXCUSED' for L / Leave / SL / ML), homework ('DONE' | 'PARTIAL' | 'MISSING'), periodicScore (number or null if not written), and maxScore.\n` +
              (rosterHint
                ? `Match student roll numbers and names closely to this master class roster when legible:\n${rosterHint}`
                : ''),
          },
        ],
      },
      config: {
        systemInstruction:
          'You are an accurate school handwritten attendance register digitization assistant. Carefully read handwritten Roll Numbers and P / A / Leave marks without fabricating scores. Use null for periodicScore if no test score column is present.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedClass: { type: Type.STRING },
            detectedSubject: { type: Type.STRING },
            detectedMaxScore: { type: Type.NUMBER },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  rollNumber: { type: Type.STRING },
                  studentName: { type: Type.STRING },
                  attendance: { type: Type.STRING },
                  homework: { type: Type.STRING },
                  periodicScore: { type: Type.NUMBER, nullable: true },
                },
                required: ['rollNumber', 'studentName', 'attendance', 'homework'],
              },
            },
          },
          required: ['detectedClass', 'detectedSubject', 'detectedMaxScore', 'rows'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not parse scanned register rows.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Multi-day (7-day or 30-day) handwritten attendance register OCR assist mapped onto Master Class Rosters
app.post('/api/attendance/scan-multiday-register', async (req, res) => {
  try {
    const {
      imageDataUrl,
      templateDays = 7,
      rosterSummary = [],
      knownClasses = [],
    } = req.body as {
      imageDataUrl?: string;
      templateDays?: number;
      rosterSummary?: Array<{ rollNumber: string; name: string }>;
      knownClasses?: string[];
    };

    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      return res.status(400).json({ error: 'Multi-day register image is required.' });
    }

    const safeDays = templateDays === 30 ? 30 : 7;
    const { mimeType, data } = stripDataUrlPrefix(imageDataUrl);
    const rosterHint = Array.isArray(rosterSummary)
      ? rosterSummary
          .slice(0, 60)
          .map((s) => `${String(s.rollNumber || '').slice(0, 12)}: ${String(s.name || '').slice(0, 80)}`)
          .join('\n')
      : '';

    const response = await generateContentWithFallback({
      contents: {
        parts: [
          { inlineData: { mimeType, data } },
          {
            text:
              `Inspect this ${safeDays}-day school attendance register sheet.\n` +
              `1) Identify the Class & Section (known classes: ${Array.isArray(knownClasses) ? knownClasses.slice(0, 20).join(', ') : 'Class 6-12'}).\n` +
              `2) For each visible student row, extract rollNumber, studentName, and an array "statuses" of exactly ${safeDays} day codes where each code is "P" (Present/tick/filled), "A" (Absent/cross/blank), or "L" (Late).\n` +
              `3) Do NOT invent extra students not present on the sheet. Match roll numbers and names strictly to the master roster below when legible:\n${rosterHint}`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a precise school attendance sheet OCR extractor. Return strictly structured JSON mapping each row to P, A, or L codes across the requested day count without fabricating students.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedClass: { type: Type.STRING },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  rollNumber: { type: Type.STRING },
                  studentName: { type: Type.STRING },
                  statuses: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['rollNumber', 'studentName', 'statuses'],
              },
            },
          },
          required: ['detectedClass', 'rows'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not parse multi-day register rows.');
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Parent Alert Simulated SMS / WhatsApp Status Check (zero external API keys required)
app.get('/api/teacher/alerts/status', (_req, res) => {
  res.json({
    smsConfigured: true,
    whatsappConfigured: true,
    provider: 'Simulated In-App SMS & WhatsApp Engine',
  });
});

// Parent Alert Simulated SMS / WhatsApp Dispatch Route (no Twilio or external API keys required)
app.post('/api/teacher/alerts/send', (req, res) => {
  try {
    const {
      recipientPhone,
      channel,
      message,
      senderName = '',
      senderTag = 'SAHAYATA-EDU',
      schoolName = '',
    } = req.body as {
      recipientPhone?: string;
      channel?: string;
      message?: string;
      senderName?: string;
      senderTag?: string;
      schoolName?: string;
    };

    const cleanPhone = typeof recipientPhone === 'string' ? recipientPhone.trim().replace(/\s+/g, '') : '';
    const cleanChannel = channel === 'SMS' || channel === 'WHATSAPP' ? channel : null;
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (!/^\+?[0-9]{10,15}$/.test(cleanPhone)) {
      return res.status(400).json({
        error: 'Valid 10-digit parent mobile number is required.',
      });
    }
    if (!cleanChannel) {
      return res.status(400).json({ error: 'Channel must be SMS or WHATSAPP.' });
    }
    if (cleanMessage.length < 1 || cleanMessage.length > 1400) {
      return res.status(400).json({ error: 'Alert message must be between 1 and 1400 characters.' });
    }

    const safeSenderTag = String(senderTag || 'SAHAYATA-EDU').trim().slice(0, 40);
    const safeSchool = String(schoolName || '').trim().slice(0, 120);
    const safeSender = String(senderName || '').trim().slice(0, 100);
    const nowIso = new Date().toISOString();
    const simId = `sim_${cleanChannel.toLowerCase()}_${Date.now().toString(36)}`;

    res.json({
      dispatchedVia: 'MANUAL_LOG',
      status: 'DELIVERED',
      providerMessageId: simId,
      sentAt: nowIso,
      detail: `Simulated ${cleanChannel} notification delivered to ${cleanPhone} from ${safeSenderTag}${
        safeSchool ? ` (${safeSchool})` : ''
      }${safeSender ? ` · ${safeSender}` : ''}.`,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to simulate parent alert.',
    });
  }
});

// AI Analytics Engine: Longitudinal Topic Learning Gap Detection & Academic Risk Prediction
app.post('/api/teacher/ai-analytics-gaps', async (req, res) => {
  try {
    const {
      classScope = 'All Classes',
      lang = 'en',
      students = [],
      topicGaps = [],
    } = req.body as {
      classScope?: string;
      lang?: AppLanguage;
      students?: Array<{
        studentName: string;
        rollNumber: string;
        classLabel: string;
        attendancePercent: number | null;
        academicAveragePercent: number | null;
        homeworkCompletionPercent: number | null;
        riskScore: number;
        riskTier: string;
        predictedTrajectory: string;
        weakTopics: string[];
        triggers: string[];
      }>;
      topicGaps?: Array<{
        topic: string;
        chapterName: string;
        subject: string;
        classAveragePercent: number;
        studentsTested: number;
        studentsStrugglingCount: number;
      }>;
    };

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'Student longitudinal performance data is required.' });
    }

    const langInstruction = getLanguageDirective(lang);
    const trimmedStudents = students.slice(0, 45);
    const trimmedTopics = topicGaps.slice(0, 20);

    const response = await generateContentWithFallback({
      contents:
        `Analyze this longitudinal classroom dataset for ${classScope} combining Attendance, OMR/Subjective/Periodic/Annual test scores mapped to Chapters & Topics, and Homework Checklist completion.\n\n` +
        `TOPIC MASTERY SNAPSHOT:\n${JSON.stringify(trimmedTopics)}\n\n` +
        `STUDENT PROFILES SNAPSHOT:\n${JSON.stringify(trimmedStudents)}\n\n` +
        `Produce an actionable Early Intervention & Learning Gap Report with:\n` +
        `1) executiveSummary: 2-3 clear sentences summarizing overall class health, top learning bottlenecks, and urgent risk count.\n` +
        `2) topicLearningGaps: up to 5 highest-priority topic learning gaps with rootCause and a concrete 15-minute classroom remedialStrategy.\n` +
        `3) predictedRiskAlerts: up to 6 priority students at risk of imminent score drops or disengagement, explaining the exact predictionBasis (e.g., attendance + homework dip preceding exam) and concrete recommendedAction.\n` +
        `4) weeklyInterventionRoadmap: 4 crisp, sequential teacher action steps for this week.`,
      config: {
        systemInstruction:
          'You are a senior K-12 Instructional Data Scientist & Early Intervention Coach for Indian/Odisha schools. Ground every insight strictly in the supplied metrics—never invent student names or scores. Be practical, concise, and immediately actionable for classroom teachers. ' +
          langInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            topicLearningGaps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  chapterName: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  averageMasteryPercent: { type: Type.NUMBER },
                  affectedStudentsCount: { type: Type.NUMBER },
                  rootCause: { type: Type.STRING },
                  remedialStrategy: { type: Type.STRING },
                },
                required: [
                  'topic',
                  'chapterName',
                  'subject',
                  'averageMasteryPercent',
                  'affectedStudentsCount',
                  'rootCause',
                  'remedialStrategy',
                ],
              },
            },
            predictedRiskAlerts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  studentName: { type: Type.STRING },
                  rollNumber: { type: Type.STRING },
                  predictedRiskLevel: { type: Type.STRING },
                  predictionBasis: { type: Type.STRING },
                  recommendedAction: { type: Type.STRING },
                },
                required: [
                  'studentName',
                  'rollNumber',
                  'predictedRiskLevel',
                  'predictionBasis',
                  'recommendedAction',
                ],
              },
            },
            weeklyInterventionRoadmap: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'executiveSummary',
            'topicLearningGaps',
            'predictedRiskAlerts',
            'weeklyInterventionRoadmap',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, 'Could not generate AI learning gap report.') as Record<
      string,
      unknown
    >;
    res.json({
      generatedAt: new Date().toISOString(),
      classScope,
      ...parsed,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Digital Library (Admin-Curated Repository), Student Studio & Live News Headlines
registerDigitalLibraryRoutes(app);
registerStudentStudioRoutes(app);
registerNewsHeadlineRoutes(app);
registerSubjectiveEvaluatorRoutes(app);
registerStudentCopyCleanupRoutes(app);
registerCareerPipelineRoutes(app);
registerCivicRouterRoutes(app);
registerTimetableImportRoutes(app);
registerClassroomSyncRoutes(app);
registerAbsenteeEcosystemRoutes(app);
registerJoyfulLearningRoutes(app);
registerRegionalCommunityRoutes(app);
registerIntegratedAiModuleRoutes(app);
registerVoiceAssistantRoutes(app);

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================================

async function startServer() {
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Sahayata Hub server running on http://0.0.0.0:${PORT}`);
    // Load previously cached career jobs from disk without starting any automated background syncs
    startCareerIngestionScheduler();
  });
}

startServer();
