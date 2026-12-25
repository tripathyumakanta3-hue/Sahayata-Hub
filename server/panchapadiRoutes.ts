import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { formatGeminiError, getAiClient, parseJsonSafe } from './gemini.ts';
import {
  getSheetAiContextBlock,
  getSheetChapterSummaries,
} from './googleSheetCms.ts';
import { findChapterSpec, findClassSpec, findSubjectSpec } from './bseK10Taxonomy.ts';
import {
  appendAuditLog,
  ensureSchoolBucket,
  mutateTenantStore,
  requireFeature,
  requireRole,
  sanitizeString,
  type PanchapadiStepV11,
  type PublishedChapterRecord,
} from './rbacAuth.ts';

const PANCHAPADI_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

export const OFFICIAL_PANCHAPADI_STEPS: Array<{
  stepKey: PanchapadiStepV11['stepKey'];
  numOr: string;
  numEn: string;
  titleEn: string;
  titleOr: string;
  defaultMinutes: number;
}> = [
  {
    stepKey: 'adhiti',
    numOr: '୧',
    numEn: '1',
    titleEn: '୧. ଅଧିତି (Adhiti / Introduction & Prior Knowledge)',
    titleOr: '୧. ଅଧିତି (Adhiti / Introduction & Prior Knowledge)',
    defaultMinutes: 7,
  },
  {
    stepKey: 'bodha',
    numOr: '୨',
    numEn: '2',
    titleEn: '୨. ବୋଧ (Bodha / Conceptual Understanding)',
    titleOr: '୨. ବୋଧ (Bodha / Conceptual Understanding)',
    defaultMinutes: 15,
  },
  {
    stepKey: 'abhyasa',
    numOr: '୩',
    numEn: '3',
    titleEn: '୩. ଅଭ୍ୟାସ (Abhyasa / Practice)',
    titleOr: '୩. ଅଭ୍ୟାସ (Abhyasa / Practice)',
    defaultMinutes: 8,
  },
  {
    stepKey: 'prayoga',
    numOr: '୪',
    numEn: '4',
    titleEn: '୪. ପ୍ରୟୋଗ (Prayoga / Application)',
    titleOr: '୪. ପ୍ରୟୋଗ (Prayoga / Application)',
    defaultMinutes: 6,
  },
  {
    stepKey: 'prasara',
    numOr: '୫',
    numEn: '5',
    titleEn: '୫. ପ୍ରସାର (Prasara / Expansion & Reflection)',
    titleOr: '୫. ପ୍ରସାର (Prasara / Expansion & Reflection)',
    defaultMinutes: 4,
  },
];

const COMPACT_PLAN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    loCodes: {
      type: 'array',
      items: { type: 'string' },
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          stepKey: {
            type: 'string',
            enum: ['adhiti', 'bodha', 'abhyasa', 'prayoga', 'prasara'],
          },
          minutes: { type: 'integer' },
          points: {
            type: 'array',
            items: { type: 'string' },
            description: 'Strictly 2 to 3 short, actionable classroom bullet points (max 25–40 words total for this step).',
          },
          tlm: {
            type: 'string',
            description: 'Very short TLM / teaching aid label (3–6 words max).',
          },
        },
        required: ['stepKey', 'minutes', 'points', 'tlm'],
      },
    },
  },
  required: ['loCodes', 'steps'],
};

const SINGLE_STEP_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    stepKey: {
      type: 'string',
      enum: ['adhiti', 'bodha', 'abhyasa', 'prayoga', 'prasara'],
    },
    minutes: { type: 'integer' },
    points: {
      type: 'array',
      items: { type: 'string' },
      description: 'Strictly 2 to 3 short, actionable classroom bullet points (max 25–40 words total).',
    },
    tlm: {
      type: 'string',
      description: 'Very short TLM / teaching aid label (3–6 words max).',
    },
  },
  required: ['stepKey', 'minutes', 'points', 'tlm'],
};

function computeStepMinutes(totalMinutes: number): Record<PanchapadiStepV11['stepKey'], number> {
  const total = Math.max(30, Math.min(90, Math.round(totalMinutes)));
  if (total === 40) {
    return { adhiti: 7, bodha: 15, abhyasa: 8, prayoga: 6, prasara: 4 };
  }
  if (total === 45) {
    return { adhiti: 8, bodha: 17, abhyasa: 8, prayoga: 7, prasara: 5 };
  }
  const adhiti = Math.max(4, Math.round(total * 0.175));
  const bodha = Math.max(10, Math.round(total * 0.375));
  const abhyasa = Math.max(5, Math.round(total * 0.2));
  const prayoga = Math.max(4, Math.round(total * 0.15));
  const prasara = Math.max(3, total - (adhiti + bodha + abhyasa + prayoga));
  return { adhiti, bodha, abhyasa, prayoga, prasara };
}

function buildLanguageRule(lang: 'or' | 'en' | 'bilingual'): string {
  if (lang === 'or') {
    return (
      'Write all bullet points, TLM labels, and LO description cleanly in concise, formal Standard Odia (ଶୁଦ୍ଧ ଓଡ଼ିଆ). ' +
      'Keep technical terms or LO codes in English brackets only where helpful. No long paragraphs.'
    );
  }
  if (lang === 'en') {
    return (
      'Write all bullet points and TLM labels in crisp, practical classroom English suited for BSE Odisha teachers. ' +
      'No long paragraphs or filler text.'
    );
  }
  return (
    'Write in ultra-compact bilingual format (short Odia phrase + short English phrase in brackets, e.g., "ପୂର୍ବଜ୍ଞାନ ପ୍ରଶ୍ନ (2 quick warm-up Qs)"). ' +
    'Stay strictly under 25–40 words total per step.'
  );
}

async function runGeminiJson<T>(
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>
): Promise<T> {
  const ai = getAiClient();
  let lastErr: unknown;
  for (const model of PANCHAPADI_MODELS) {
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
      return parseJsonSafe<T>(interaction.output_text, 'Empty response from lesson plan generator.');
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
  throw lastErr ?? new Error('Lesson plan service is temporarily busy.');
}

function clampPoints(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => sanitizeString(x, 140))
    .filter(Boolean)
    .slice(0, 3);
}

function buildCompactStep(
  meta: (typeof OFFICIAL_PANCHAPADI_STEPS)[number],
  minutes: number,
  rawPoints: unknown,
  rawTlm: unknown,
  fallbackPoint: string
): PanchapadiStepV11 {
  const points = clampPoints(rawPoints);
  const safePoints = points.length > 0 ? points : [fallbackPoint];
  const tlm = sanitizeString(rawTlm, 80);

  return {
    stepKey: meta.stepKey,
    titleEn: meta.titleEn,
    titleOr: meta.titleOr,
    minutes,
    // Compact single-line summary for Student read-only summary compatibility
    summary: safePoints.join(' • '),
    // Actionable 2–3 short classroom bullets for tabular Panchapadi view
    teacherPrompts: safePoints,
    studentActivities: [],
    resources: tlm ? [tlm] : [],
  };
}

function normalizeSteps(
  rawSteps: unknown,
  alloc: Record<PanchapadiStepV11['stepKey'], number>
): PanchapadiStepV11[] {
  const list = Array.isArray(rawSteps) ? rawSteps : [];
  return OFFICIAL_PANCHAPADI_STEPS.map((meta, idx) => {
    const found =
      (list.find(
        (s) =>
          s &&
          typeof s === 'object' &&
          String((s as Record<string, unknown>).stepKey || '').toLowerCase() === meta.stepKey
      ) as Record<string, unknown> | undefined) ??
      (list[idx] as Record<string, unknown> | undefined);

    const pointsSource = found?.points ?? found?.teacherPrompts;
    const tlmSource =
      found?.tlm ??
      (Array.isArray(found?.resources) && found.resources.length > 0 ? found.resources[0] : '');

    return buildCompactStep(
      meta,
      alloc[meta.stepKey],
      pointsSource,
      tlmSource,
      meta.titleOr
    );
  });
}

function sanitizeLoCodes(raw: unknown, className: string, subject: string): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned = raw
    .map((x) => sanitizeString(x, 120))
    .filter((s) => s.length >= 3)
    .slice(0, 3);
  if (cleaned.length > 0) return cleaned;
  const clsNum = className.replace(/\D/g, '') || '10';
  const subjTag = subject.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
  return [`SCERT-LO-${clsNum}-${subjTag}-01`];
}

export function registerPanchapadiRoutes(app: Express): void {
  /**
   * POST /api/k10/panchapadi
   * Teacher/Admin exclusive (403 Forbidden for Students).
   * Strictly follows official Odisha Government / SCERT 5-step Panchapadi format:
   *  ୧. ଅଧିତି (Adhiti / Introduction & Prior Knowledge)
   *  ୨. ବୋଧ (Bodha / Conceptual Understanding)
   *  ୩. ଅଭ୍ୟାସ (Abhyasa / Practice)
   *  ୪. ପ୍ରୟୋଗ (Prayoga / Application)
   *  ୫. ପ୍ରସାର (Prasara / Expansion & Reflection)
   * Ultra-concise, PPT/tabular-ready, fits cleanly on 1 A4 page for a 40–45 min period.
   */
  app.post(
    '/api/k10/panchapadi',
    requireRole(['teacher', 'admin']),
    requireFeature('panchpadiPlans'),
    async (req: Request, res: Response) => {
      try {
        const session = req.authSession!;
        const body = (req.body ?? {}) as {
          className?: unknown;
          subject?: unknown;
          chapterId?: unknown;
          chapterTitle?: unknown;
          customTopic?: unknown;
          sourceFileId?: unknown;
          language?: unknown;
          durationMinutes?: unknown;
          loCodesInput?: unknown;
        };

        const className = sanitizeString(body.className, 32);
        const subject = sanitizeString(body.subject, 80);
        const chapterId = sanitizeString(body.chapterId, 200);
        const chapterTitleInput = sanitizeString(body.chapterTitle, 200);
        const customTopic = sanitizeString(body.customTopic, 200);
        const sourceFileId = sanitizeString(body.sourceFileId, 160) || null;
        const language: 'or' | 'en' | 'bilingual' =
          body.language === 'en' || body.language === 'bilingual' ? body.language : 'or';

        if (!className || !/^Class\s+(?:[1-9]|1[0-2])$/i.test(className)) {
          res.status(400).json({ error: 'Please select a valid Class (Class 1–12).' });
          return;
        }
        if (!subject || subject.length < 2) {
          res.status(400).json({ error: 'Please select a valid Subject.' });
          return;
        }

        const rawDuration = Number(body.durationMinutes);
        const totalMinutes = Number.isFinite(rawDuration)
          ? Math.max(30, Math.min(90, Math.round(rawDuration)))
          : 40;
        const alloc = computeStepMinutes(totalMinutes);

        const classSpec = findClassSpec(className);
        const subjectSpec = classSpec ? findSubjectSpec(classSpec.id, subject) : undefined;
        let chapterSpec = classSpec ? findChapterSpec(classSpec.id, subject, chapterId) : undefined;

        if (!chapterSpec && (chapterId.startsWith('gs-') || chapterId.startsWith('pdf-'))) {
          const indexed = await getSheetChapterSummaries();
          const match = indexed.find((i) => i.indexKey === chapterId || i.indexKey === chapterId.slice(4));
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

        const chapterTitleEn = chapterSpec?.titleEn || chapterTitleInput || customTopic || `${subject} Chapter`;
        const chapterTitleOr = chapterSpec?.titleOr || chapterTitleInput || chapterTitleEn;

        const ragResult = await getSheetAiContextBlock({
          className,
          subject,
          chapter: chapterSpec?.titleEn || chapterTitleInput || undefined,
          topic: customTopic || undefined,
          role: 'teacher',
        });

        const requestedLoCodes = Array.isArray(body.loCodesInput)
          ? body.loCodesInput.map((x) => sanitizeString(x, 120)).filter(Boolean).slice(0, 3)
          : [];

        const systemInstruction = [
          'You are an official Odisha Government / SCERT curriculum specialist authoring a SHORT, 1-page A4 classroom-ready Panchapadi lesson note for a single 40–45 minute period.',
          'STRICT EXACT 5 STEPS (do NOT rename or add generic headings):',
          '1. adhiti = ୧. ଅଧିତି (Adhiti / Introduction & Prior Knowledge)',
          '2. bodha = ୨. ବୋଧ (Bodha / Conceptual Understanding)',
          '3. abhyasa = ୩. ଅଭ୍ୟାସ (Abhyasa / Practice)',
          '4. prayoga = ୪. ପ୍ରୟୋଗ (Prayoga / Application)',
          '5. prasara = ୫. ପ୍ରସାର (Prasara / Expansion & Reflection)',
          'STRICT BREVITY: For each step, output ONLY 2 to 3 crisp, actionable bullet points. Total words per step MUST stay between 25 and 40 words max. NO long paragraphs, NO introductions, NO filler text.',
          'TLM: Provide a single very short TLM/aid label (e.g., "ଚାର୍ଟ / ବ୍ଲାକବୋର୍ଡ" or "Textbook / Chalkboard").',
          'LO CODE: Output 1 to 2 crisp SCERT Learning Outcome (LO) codes (e.g., "SCERT-LO-10-SCI-01: Explains Ohm\'s Law concisely").',
          ragResult.sources.length > 0
            ? 'GROUNDING RULE: Align key concepts, definitions, formulas, and examples with the Google Sheet CMS chapter references provided below.'
            : 'GROUNDING RULE: Stay strictly within the BSE Odisha / SCERT syllabus scope listed below.',
          buildLanguageRule(language),
          'Return valid JSON matching the schema with no raw LaTeX delimiters.',
        ].join(' ');

        const userPrompt = [
          `SCHOOL: School Sahayak`,
          `CLASS: ${className}${classSpec ? ` (${classSpec.labelOr})` : ''}`,
          `SUBJECT: ${subject}${subjectSpec ? ` (${subjectSpec.nameOr})` : ''}`,
          `CHAPTER/TOPIC: ${chapterTitleEn} / ${chapterTitleOr}`,
          customTopic ? `FOCUS SUB-TOPIC: ${customTopic}` : '',
          `PERIOD DURATION: ${totalMinutes} minutes`,
          `STEP MINUTES: adhiti=${alloc.adhiti}, bodha=${alloc.bodha}, abhyasa=${alloc.abhyasa}, prayoga=${alloc.prayoga}, prasara=${alloc.prasara}`,
          requestedLoCodes.length > 0 ? `TEACHER-SPECIFIED LO CODE(S): ${requestedLoCodes.join(' | ')}` : '',
          chapterSpec?.topics?.length ? `SYLLABUS TOPICS: ${chapterSpec.topics.join('; ')}` : '',
          chapterSpec?.localExamples?.length ? `ODISHA EXAMPLES: ${chapterSpec.localExamples.join(' | ')}` : '',
          ragResult.contextBlock ? `\nINDEXED TEXTBOOK PDF CHUNKS (PRIMARY SOURCE):\n${ragResult.contextBlock}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const generated = await runGeminiJson<{ loCodes?: unknown; steps?: unknown }>(
          systemInstruction,
          userPrompt,
          COMPACT_PLAN_SCHEMA
        );

        const steps = normalizeSteps(generated.steps, alloc);
        const loCodes =
          requestedLoCodes.length > 0
            ? requestedLoCodes
            : sanitizeLoCodes(generated.loCodes, className, subject);

        const savedDraft = await mutateTenantStore((store) => {
          const bucket = ensureSchoolBucket(store, session.schoolId);
          const nowIso = new Date().toISOString();
          const record: PublishedChapterRecord = {
            id: `pp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            schoolId: session.schoolId,
            className,
            subject,
            chapterId: chapterSpec?.id || chapterId || `custom-${Date.now()}`,
            chapterTitleEn,
            chapterTitleOr,
            sourceFileId,
            language,
            loCodes,
            totalMinutes,
            steps,
            status: 'draft',
            authorUid: session.uid,
            authorName: session.displayName,
            reviewedBy: null,
            publishedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          bucket.chapters.unshift(record);
          if (bucket.chapters.length > 250) {
            bucket.chapters = bucket.chapters.slice(0, 250);
          }
          appendAuditLog(store, session.schoolId, {
            actorUid: session.uid,
            actorRole: session.role,
            actorName: session.displayName,
            action: 'PANCHAPADI_DRAFT_CREATED',
            target: `${className} · ${subject} · ${chapterTitleEn}`,
            details: `Created SCERT 5-step Panchapadi note (${language}, ${totalMinutes}m, ${loCodes.length} LO code(s), ${ragResult.sources.length} PDF chunks)`,
          });
          return record;
        });

        res.json({
          ok: true,
          plan: savedDraft,
          grounding: {
            mode: ragResult.sources.length > 0 ? 'google_sheet_cms' : 'syllabus_bound',
            indexedSourceCount: ragResult.sources.length,
            sources: ragResult.sources.map((s) => ({
              topic: s.title,
              pageHint: s.type,
              url: s.url,
            })),
          },
        });
      } catch (err) {
        const { status, message } = formatGeminiError(err);
        res.status(status).json({ error: message });
      }
    }
  );

  /**
   * POST /api/k10/panchapadi/step
   * Regenerates ONE specific official SCERT Panchapadi step grounded in indexed PDF chunks.
   */
  app.post(
    '/api/k10/panchapadi/step',
    requireRole(['teacher', 'admin']),
    requireFeature('panchpadiPlans'),
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          className?: unknown;
          subject?: unknown;
          chapterTitle?: unknown;
          stepKey?: unknown;
          minutes?: unknown;
          language?: unknown;
          loCodes?: unknown;
        };
        const stepKeyRaw = sanitizeString(body.stepKey, 24) as PanchapadiStepV11['stepKey'];
        const meta = OFFICIAL_PANCHAPADI_STEPS.find((m) => m.stepKey === stepKeyRaw);
        if (!meta) {
          res.status(400).json({ error: 'Invalid Panchapadi step key. Expected adhiti, bodha, abhyasa, prayoga, or prasara.' });
          return;
        }
        const className = sanitizeString(body.className, 32) || 'Class 10';
        const subject = sanitizeString(body.subject, 80) || 'Science';
        const chapterTitle = sanitizeString(body.chapterTitle, 200) || 'Chapter';
        const minutes = Math.max(3, Math.min(35, Math.round(Number(body.minutes) || meta.defaultMinutes)));
        const language: 'or' | 'en' | 'bilingual' =
          body.language === 'en' || body.language === 'bilingual' ? body.language : 'or';
        const loCodes = Array.isArray(body.loCodes)
          ? body.loCodes.map((x) => sanitizeString(x, 120)).filter(Boolean).slice(0, 3)
          : [];

        const ragResult = await getSheetAiContextBlock({
          className,
          subject,
          chapter: chapterTitle,
          role: 'teacher',
        });

        const raw = await runGeminiJson<{ points?: unknown; tlm?: unknown }>(
          [
            `You are an official Odisha SCERT educator regenerating ONLY the "${meta.titleOr}" row of a concise 1-page Panchapadi lesson note.`,
            'Output strictly 2 to 3 short, actionable bullet points (max 25–40 words total). No paragraphs or filler.',
            ragResult.sources.length > 0
              ? 'Align strictly with the provided Google Sheet CMS chapter references.'
              : 'Stay strictly within the BSE Odisha / SCERT syllabus.',
            buildLanguageRule(language),
          ].join(' '),
          [
            `Class: ${className}`,
            `Subject: ${subject}`,
            `Chapter: ${chapterTitle}`,
            `Step: ${meta.titleOr}`,
            `Duration: ${minutes} min`,
            loCodes.length ? `LO Code: ${loCodes.join(' | ')}` : '',
            ragResult.contextBlock ? `\n${ragResult.contextBlock}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          SINGLE_STEP_SCHEMA
        );

        res.json({
          ok: true,
          step: buildCompactStep(meta, minutes, raw.points, raw.tlm, meta.titleOr),
        });
      } catch (err) {
        const { status, message } = formatGeminiError(err);
        res.status(status).json({ error: message });
      }
    }
  );

  /**
   * POST /api/k10/panchapadi/publish
   * Saves inline edits and transitions a lesson plan through Draft -> Review -> Published.
   */
  app.post(
    '/api/k10/panchapadi/publish',
    requireRole(['teacher', 'admin']),
    requireFeature('panchpadiPlans'),
    async (req: Request, res: Response) => {
      const session = req.authSession!;
      const body = (req.body ?? {}) as {
        id?: unknown;
        status?: unknown;
        loCodes?: unknown;
        steps?: unknown;
      };
      const id = sanitizeString(body.id, 128);
      const nextStatus = sanitizeString(body.status, 16) as 'draft' | 'review' | 'published';

      if (!id || !['draft', 'review', 'published'].includes(nextStatus)) {
        res.status(400).json({ error: 'Valid plan ID and status (draft, review, published) are required.' });
        return;
      }

      const updated = await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, session.schoolId);
        const plan = bucket.chapters.find((c) => c.id === id);
        if (!plan) return null;

        if (Array.isArray(body.loCodes)) {
          plan.loCodes = sanitizeLoCodes(body.loCodes, plan.className, plan.subject);
        }
        if (Array.isArray(body.steps) && body.steps.length === 5) {
          const alloc = computeStepMinutes(plan.totalMinutes);
          plan.steps = body.steps.map((s, idx) => {
            const meta = OFFICIAL_PANCHAPADI_STEPS[idx];
            const obj = (s ?? {}) as Record<string, unknown>;
            const mins = Math.max(1, Math.min(45, Math.round(Number(obj.minutes) || alloc[meta.stepKey])));
            const pointsRaw = obj.teacherPrompts ?? obj.points;
            const tlmRaw =
              Array.isArray(obj.resources) && obj.resources.length > 0 ? obj.resources[0] : obj.tlm;
            return buildCompactStep(meta, mins, pointsRaw, tlmRaw, meta.titleOr);
          });
          plan.totalMinutes = plan.steps.reduce((acc, st) => acc + st.minutes, 0);
        }

        plan.status = nextStatus;
        plan.updatedAt = new Date().toISOString();
        if (nextStatus === 'published') {
          plan.publishedAt = plan.updatedAt;
          plan.reviewedBy = session.displayName;
        }

        appendAuditLog(store, session.schoolId, {
          actorUid: session.uid,
          actorRole: session.role,
          actorName: session.displayName,
          action: nextStatus === 'published' ? 'CHAPTER_PUBLISHED' : 'PANCHAPADI_STATUS_UPDATED',
          target: `${plan.className} · ${plan.subject} · ${plan.chapterTitleEn}`,
          details: `Transitioned Panchapadi lesson note status to "${nextStatus}"`,
        });
        return plan;
      });

      if (!updated) {
        res.status(404).json({ error: 'Lesson plan draft not found in your school.' });
        return;
      }

      res.json({ ok: true, plan: updated });
    }
  );
}
