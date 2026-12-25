import type { Express } from 'express';
import {
  generateContentWithFallback,
  Type,
  stripDataUrlPrefix,
  parseJsonSafe,
  formatGeminiError,
} from './gemini.ts';
import { requireRole } from './rbacAuth.ts';
import { getSheetAiContextBlock } from './googleSheetCms.ts';

type GeneratorFormat = 'slides' | 'notes' | 'flashcards' | 'quiz' | 'test_questions';
type OutputLang = 'en' | 'or' | 'bilingual';

const STUDIO_FAST_MODELS = [
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

function buildOutputLanguageRule(outputLang: OutputLang): string {
  if (outputLang === 'or') {
    return (
      'LANGUAGE: Write all explanations, headings, bullets, questions, and answers strictly in clear, natural Odia script (ଓଡ଼ିଆ), keeping standard mathematical formulas, chemical symbols, or technical keywords in English brackets where helpful.'
    );
  }
  if (outputLang === 'bilingual') {
    return (
      'LANGUAGE: Write clear, crisp textbook English paired with helpful Odia (ଓଡ଼ିଆ) explanations/summaries in parentheses or second lines so Odisha students master both exam English and native Odia understanding.'
    );
  }
  return 'LANGUAGE: Write in clear, simple, exam-ready Indian textbook English suitable for Classes 6–12 (CBSE / BSE Odisha).';
}

export function registerStudentStudioRoutes(app: Express): void {
  // ==========================================================================
  // ON-DEMAND MULTIMEDIA STUDY GENERATOR (Slides | Notes | Flashcards | Quiz | Test Questions)
  // ==========================================================================
  app.post('/api/learner/study-generator', requireRole(['teacher', 'admin']), async (req, res) => {
    try {
      const {
        format,
        topic = '',
        text = '',
        files = [],
        grade = 'Class 10',
        subject = 'Science',
        outputLang = 'en',
      } = req.body as {
        format?: GeneratorFormat;
        topic?: string;
        text?: string;
        files?: Array<{ dataUrl: string; name?: string }>;
        grade?: string;
        subject?: string;
        outputLang?: OutputLang;
      };

      const validFormats: GeneratorFormat[] = [
        'slides',
        'notes',
        'flashcards',
        'quiz',
        'test_questions',
      ];
      if (!format || !validFormats.includes(format)) {
        return res.status(400).json({ error: 'Invalid study format requested.' });
      }

      const trimmedTopic = typeof topic === 'string' ? topic.trim().slice(0, 220) : '';
      const trimmedText = typeof text === 'string' ? text.trim().slice(0, 20000) : '';
      const safeFiles = Array.isArray(files) ? files.slice(0, 4) : [];

      if (!trimmedTopic && !trimmedText && safeFiles.length === 0) {
        return res.status(400).json({
          error: 'Please upload a PDF/textbook photo, paste chapter text, or enter a topic name.',
        });
      }

      const effectiveLang: OutputLang =
        outputLang === 'or' || outputLang === 'bilingual' ? outputLang : 'en';
      const langRule = buildOutputLanguageRule(effectiveLang);

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      for (const file of safeFiles) {
        if (file && typeof file.dataUrl === 'string' && file.dataUrl.length > 30) {
          const { mimeType, data } = stripDataUrlPrefix(file.dataUrl);
          parts.push({ inlineData: { mimeType, data } });
        }
      }

      let vaultContext = '';
      try {
        const retrieved = await getSheetAiContextBlock({
          className: grade,
          subject,
          chapter: trimmedTopic || undefined,
          topic: trimmedTopic || undefined,
        });
        vaultContext = retrieved.contextBlock;
      } catch {
        // Non-blocking Google Sheet CMS fallback
      }

      const contextHeader = [
        `Class: ${grade}`,
        `Subject: ${subject}`,
        trimmedTopic ? `Topic / Chapter: ${trimmedTopic}` : '',
        vaultContext ? `\n${vaultContext}\n` : '',
        trimmedText ? `Reference Chapter Text:\n${trimmedText}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      if (format === 'slides') {
        parts.push({
          text:
            `${contextHeader}\n\nCreate a structured 6-slide visual presentation deck from the provided study material or topic. ` +
            'Each slide must have a punchy title, 3–4 concise bullets, a 1-line keyTakeaway, a short visualCue/formula highlight, conversational speakerNotes (2–3 natural sentences for voice narration), and a theme.',
        });

        const response = await generateContentWithFallback(
          {
            contents: { parts },
            config: {
              systemInstruction:
                'You are an expert Indian curriculum designer creating visual classroom slide decks for students. ' +
                'Keep formulas plain-text readable (no broken raw LaTeX). ' +
                langRule,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  deckTitle: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  slides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                        keyTakeaway: { type: Type.STRING },
                        visualCue: { type: Type.STRING },
                        speakerNotes: { type: Type.STRING },
                        theme: {
                          type: Type.STRING,
                          enum: ['concept', 'formula', 'process', 'comparison', 'summary'],
                        },
                      },
                      required: [
                        'title',
                        'bullets',
                        'keyTakeaway',
                        'visualCue',
                        'speakerNotes',
                        'theme',
                      ],
                    },
                  },
                },
                required: ['deckTitle', 'subtitle', 'slides'],
              },
            },
          },
          STUDIO_FAST_MODELS
        );

        const data = parseJsonSafe(response.text, 'Failed to parse generated slides.');
        return res.json({ format, data });
      }

      if (format === 'notes') {
        parts.push({
          text:
            `${contextHeader}\n\nGenerate clean, structured Revision Notes with an executive chapterSummary, bulletedSummary points, keyDefinitions (term + definition), formulasAndRules (title + formula + usage), and examTips.`,
        });

        const response = await generateContentWithFallback(
          {
            contents: { parts },
            config: {
              systemInstruction:
                'You are an experienced CBSE/BSE Odisha educator creating high-yield revision notes. Be crisp, accurate, and easy to scan before exams. ' +
                langRule,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  chapterSummary: { type: Type.STRING },
                  bulletedSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
                  keyDefinitions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        term: { type: Type.STRING },
                        definition: { type: Type.STRING },
                      },
                      required: ['term', 'definition'],
                    },
                  },
                  formulasAndRules: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        expression: { type: Type.STRING },
                        usage: { type: Type.STRING },
                      },
                      required: ['name', 'expression', 'usage'],
                    },
                  },
                  examTips: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'title',
                  'chapterSummary',
                  'bulletedSummary',
                  'keyDefinitions',
                  'formulasAndRules',
                  'examTips',
                ],
              },
            },
          },
          STUDIO_FAST_MODELS
        );

        const data = parseJsonSafe(response.text, 'Failed to parse revision notes.');
        return res.json({ format, data });
      }

      if (format === 'flashcards') {
        parts.push({
          text:
            `${contextHeader}\n\nGenerate 8 high-yield interactive Q&A Flashcards covering key concepts, definitions, formulas, and common board exam questions.`,
        });

        const response = await generateContentWithFallback(
          {
            contents: { parts },
            config: {
              systemInstruction:
                'You are creating tap-to-flip study flashcards for school students. Keep fronts focused and backs concise and memorable. ' +
                langRule,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  deckTitle: { type: Type.STRING },
                  cards: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        front: { type: Type.STRING },
                        back: { type: Type.STRING },
                        hint: { type: Type.STRING },
                        formula: { type: Type.STRING },
                      },
                      required: ['id', 'front', 'back', 'hint'],
                    },
                  },
                },
                required: ['deckTitle', 'cards'],
              },
            },
          },
          STUDIO_FAST_MODELS
        );

        const data = parseJsonSafe(response.text, 'Failed to parse generated flashcards.');
        return res.json({ format, data });
      }

      if (format === 'quiz') {
        parts.push({
          text:
            `${contextHeader}\n\nGenerate 6 self-assessment Multiple Choice Questions (MCQs) with 4 distinct options, the 0-based correctIndex, and a crisp 1–2 sentence explanation for each answer.`,
        });

        const response = await generateContentWithFallback(
          {
            contents: { parts },
            config: {
              systemInstruction:
                'You are an exam question setter for Classes 6–12 in India. Make every question conceptually clear with exactly 4 options and an accurate explanation. ' +
                langRule,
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
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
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
          },
          STUDIO_FAST_MODELS
        );

        const data = parseJsonSafe(response.text, 'Failed to parse generated quiz.');
        return res.json({ format, data });
      }

      // format === 'test_questions'
      parts.push({
        text:
          `${contextHeader}\n\nGenerate a printable exam-style practice test paper containing:\n` +
          '- 5 Very Short Answer questions (1 mark each) with model answers\n' +
          '- 4 Short Answer questions (2 marks each) with clear bulleted answers\n' +
          '- 3 Long Answer questions (5 marks each) with structured answers and marking scheme points.\n' +
          'Total Marks = 28.',
      });

      const response = await generateContentWithFallback(
        {
          contents: { parts },
          config: {
            systemInstruction:
              'You are a CBSE & BSE Odisha board examiner preparing printable practice test papers with model answer keys. ' +
              langRule,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                paperTitle: { type: Type.STRING },
                totalMarks: { type: Type.INTEGER },
                timeAllowed: { type: Type.STRING },
                oneMarkQuestions: {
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
                twoMarkQuestions: {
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
                fiveMarkQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      answer: { type: Type.STRING },
                      markingScheme: { type: Type.STRING },
                    },
                    required: ['question', 'answer', 'markingScheme'],
                  },
                },
              },
              required: [
                'paperTitle',
                'totalMarks',
                'timeAllowed',
                'oneMarkQuestions',
                'twoMarkQuestions',
                'fiveMarkQuestions',
              ],
            },
          },
        },
        STUDIO_FAST_MODELS
      );

      const data = parseJsonSafe(response.text, 'Failed to parse generated test paper.');
      return res.json({ format, data });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // ==========================================================================
  // DEDICATED AI CAREER ADVISOR Q&A
  // ==========================================================================
  app.post('/api/learner/career-advisor', async (req, res) => {
    try {
      const {
        question = '',
        currentClass = 'Class 10',
        interests = '',
        strongSubjects = '',
        history = [],
        answerLang = 'en',
      } = req.body as {
        question?: string;
        currentClass?: string;
        interests?: string;
        strongSubjects?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        answerLang?: OutputLang;
      };

      const trimmedQuestion = typeof question === 'string' ? question.trim().slice(0, 1200) : '';
      if (!trimmedQuestion) {
        return res.status(400).json({ error: 'Please ask a career, stream, or scholarship question.' });
      }

      const effectiveLang: OutputLang =
        answerLang === 'or' || answerLang === 'bilingual' ? answerLang : 'en';
      const langRule = buildOutputLanguageRule(effectiveLang);

      const historyText = Array.isArray(history)
        ? history
            .slice(-4)
            .map((m) => `${m.role === 'user' ? 'Student' : 'Counselor'}: ${m.text}`)
            .join('\n')
        : '';

      const profileLine = [
        `Current Stage: ${currentClass}`,
        strongSubjects ? `Strong Subjects: ${strongSubjects}` : '',
        interests ? `Interests/Goals: ${interests}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const response = await generateContentWithFallback(
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text:
                    `${profileLine}\n` +
                    (historyText ? `Recent conversation:\n${historyText}\n\n` : '') +
                    `Student's question: ${trimmedQuestion}`,
                },
              ],
            },
          ],
          config: {
            systemInstruction:
              'You are a warm, practical Indian Career Counselor specializing in Odisha & National education pathways (BSE Odisha, CHSE, CBSE, SAMS Odisha ITI/Polytechnic, OJEE, JEE, NEET, NDA, OUAT, NISER, UPSC/OPSC, Banking, and Govt Scholarships like Pathani Samanta, NMMS, NTSE/NRTS, Odisha Post-Matric & e-Medhabruti). ' +
              'Give honest, structured, realistic guidance tailored to rural and urban students in Odisha. ' +
              'Format cleanly with short bulleted sections: Best-Fit Pathways, Required Exams / Eligibility, Relevant Scholarships, and Immediate Next Steps. Keep prose crisp and plain-text readable (no raw LaTeX). ' +
              langRule,
          },
        },
        STUDIO_FAST_MODELS
      );

      return res.json({ answer: response.text ?? '' });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });
}
