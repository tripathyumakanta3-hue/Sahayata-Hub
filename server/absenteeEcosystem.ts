import type { Express } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  generateContentWithFallback,
  parseJsonSafe,
  formatGeminiError,
  Type,
  type AppLanguage,
} from './gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'absentee_ecosystem.json');

export type ParentReasonInputCategory =
  | 'Health'
  | 'Agriculture'
  | 'Festival/Holiday'
  | 'Other';

export type NormalizedActionCategory =
  | 'Health'
  | 'Agriculture'
  | 'Festival'
  | 'Other';

export interface AiRoutingOutput {
  student_id: string;
  category: NormalizedActionCategory;
  action_required: string;
}

export interface BridgeLearningModule {
  title: string;
  subjectFocus: string;
  summary: string;
  homeTasks: string[];
  whatsappMessage: string;
}

export interface HealthOutreachAlert {
  recipients: string[];
  urgency: 'Normal' | 'Priority';
  alertMessage: string;
  smcNotifiedAt: string;
}

export interface AbsenteeFollowUpRecord {
  id: string;
  dateIso: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  className: string;
  parentName?: string;
  parentPhone?: string;
  schoolName: string;
  markedAbsentAt: string;
  triggeredBy: 'auto_1030_am' | 'manual_1030_demo';
  token: string;
  tokenExpiresAt: string;
  smsMessage: string;
  appNotificationMessage: string;
  status: 'PENDING_PARENT' | 'ROUTED' | 'VERIFIED_BY_TEACHER';
  parentSubmission?: {
    selectedOption: ParentReasonInputCategory;
    otherText?: string;
    submittedAt: string;
  };
  aiRouting?: AiRoutingOutput;
  healthOutreach?: HealthOutreachAlert;
  bridgeModule?: BridgeLearningModule;
  flaggedForTeacherReview: boolean;
  teacherReviewNote?: string;
  teacherVerifiedAt?: string;
}

export interface SchoolCircular {
  id: string;
  title: string;
  body: string;
  category: 'General' | 'Exam' | 'Holiday' | 'MDM' | 'Health' | 'PTM';
  targetAudience: string;
  priority: 'Normal' | 'Urgent';
  postedBy: string;
  postedAt: string;
}

interface AbsenteeEcosystemStore {
  records: AbsenteeFollowUpRecord[];
  circulars: SchoolCircular[];
}

const VALID_INPUT_CATEGORIES = new Set<ParentReasonInputCategory>([
  'Health',
  'Agriculture',
  'Festival/Holiday',
  'Other',
]);

const VALID_CIRCULAR_CATEGORIES = new Set<SchoolCircular['category']>([
  'General',
  'Exam',
  'Holiday',
  'MDM',
  'Health',
  'PTM',
]);

const TOKEN_REGEX = /^[a-f0-9]{48}$/;

let cachedStore: AbsenteeEcosystemStore | null = null;

function buildDefaultCirculars(): SchoolCircular[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'circ-starter-1',
      title: 'Daily Smart Gate Attendance & 10:30 AM Parent Check-In Policy',
      body: 'Students must scan in at the Smart Gate before 10:25 AM. At 10:30 AM, parents of any student who has not scanned in will receive a secure no-login link via SMS and the Sahayata Hub Parent Portal to share the absence reason.',
      category: 'General',
      targetAudience: 'All Classes',
      priority: 'Normal',
      postedBy: 'Headmaster · School Administration',
      postedAt: now,
    },
    {
      id: 'circ-starter-2',
      title: 'PM POSHAN (MDM) Weekly Nutrition Menu & Saturday Laddoo Distribution',
      body: 'Fresh hot Mid-Day Meal (rice, dalma, egg curry / soya chunks, and ragi laddoo) is prepared daily strictly based on live verified attendance. Parents are welcome to visit the SMC tasting register.',
      category: 'MDM',
      targetAudience: 'All Classes',
      priority: 'Normal',
      postedBy: 'MDM In-Charge & SMC',
      postedAt: now,
    },
  ];
}

async function loadStore(): Promise<AbsenteeEcosystemStore> {
  if (cachedStore) return cachedStore;
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AbsenteeEcosystemStore>;
    cachedStore = {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      circulars:
        Array.isArray(parsed.circulars) && parsed.circulars.length > 0
          ? parsed.circulars
          : buildDefaultCirculars(),
    };
  } catch {
    cachedStore = {
      records: [],
      circulars: buildDefaultCirculars(),
    };
  }
  return cachedStore;
}

async function saveStore(store: AbsenteeEcosystemStore): Promise<void> {
  cachedStore = store;
  try {
    // Strictly confine file writes to DATA_DIR
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store path');
    }
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[AbsenteeEcosystem] Disk persist warning:', err);
  }
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^0-9+]/g, '').slice(0, 16);
}

function normalizeCategory(input: ParentReasonInputCategory): NormalizedActionCategory {
  if (input === 'Festival/Holiday') return 'Festival';
  return input;
}

function getTodayIsoServer(): string {
  const now = new Date();
  // Convert to IST (UTC+5:30) for Odisha schools
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function createSecureParentToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function registerAbsenteeEcosystemRoutes(app: Express): void {
  /* ======================================================================== */
  /* 1. AUTOMATED 10:30 AM FACE-SCAN CROSS-REFERENCE & ABSENTEE TRIGGER       */
  /* ======================================================================== */
  app.post('/api/absentee-ecosystem/run-1030-check', async (req, res) => {
    try {
      const body = req.body as {
        dateIso?: string;
        schoolName?: string;
        triggeredBy?: 'auto_1030_am' | 'manual_1030_demo';
        appOrigin?: string;
        registeredStudents?: Array<{
          studentId: string;
          studentName: string;
          rollNo?: string;
          className?: string;
          parentName?: string;
          parentPhone?: string;
        }>;
        presentStudentIds?: string[];
      };

      const dateIso =
        typeof body.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateIso)
          ? body.dateIso
          : getTodayIsoServer();
      const schoolName =
        sanitizeText(body.schoolName, 120) || 'Government High School (Sahayata Hub)';
      const triggeredBy =
        body.triggeredBy === 'auto_1030_am' ? 'auto_1030_am' : 'manual_1030_demo';

      // Validate origin so link uses safe http/https URL only
      let safeOrigin = '';
      if (typeof body.appOrigin === 'string') {
        try {
          const parsedUrl = new URL(body.appOrigin);
          if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
            safeOrigin = parsedUrl.origin;
          }
        } catch {
          safeOrigin = '';
        }
      }

      const rawStudents = Array.isArray(body.registeredStudents)
        ? body.registeredStudents.slice(0, 500)
        : [];
      const presentSet = new Set(
        Array.isArray(body.presentStudentIds)
          ? body.presentStudentIds.filter((id): id is string => typeof id === 'string')
          : []
      );

      if (rawStudents.length === 0) {
        return res.status(400).json({
          error:
            'No registered students were provided to cross-reference against face-scan attendance.',
        });
      }

      const store = await loadStore();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
      const newlyMarked: AbsenteeFollowUpRecord[] = [];
      const alreadyMarked: AbsenteeFollowUpRecord[] = [];

      // Remove stale absent records for students who later scanned in Present today
      store.records = store.records.filter(
        (rec) => !(rec.dateIso === dateIso && presentSet.has(rec.studentId) && rec.status === 'PENDING_PARENT')
      );

      for (const stu of rawStudents) {
        const studentId = sanitizeText(stu.studentId, 80);
        const studentName = sanitizeText(stu.studentName, 100);
        if (!studentId || !studentName) continue;
        if (presentSet.has(studentId)) continue;

        const existing = store.records.find(
          (r) => r.dateIso === dateIso && r.studentId === studentId
        );
        if (existing) {
          alreadyMarked.push(existing);
          continue;
        }

        const rollNo = sanitizeText(stu.rollNo, 24) || '-';
        const className = sanitizeText(stu.className, 40) || 'Class 5';
        const parentName = sanitizeText(stu.parentName, 80) || undefined;
        const parentPhone = normalizePhone(stu.parentPhone) || undefined;
        const token = createSecureParentToken();
        const link = safeOrigin
          ? `${safeOrigin}/?parent_reason=${token}`
          : `/?parent_reason=${token}`;

        const smsMessage =
          `[${schoolName}] Attendance Alert (10:30 AM): ${studentName} (${className}, Roll ${rollNo}) did not scan in today (${dateIso}) and is marked Absent. ` +
          `Please tap this secure no-login link to share the reason: ${link}`;

        const appNotificationMessage =
          `${studentName} (${className}) was marked Absent at 10:30 AM on ${dateIso}. Tap to submit reason (Health / Agriculture / Festival / Other) with no login required.`;

        const record: AbsenteeFollowUpRecord = {
          id: `abs-${dateIso}-${studentId.replace(/[^a-zA-Z0-9_-]/g, '')}-${crypto.randomBytes(3).toString('hex')}`,
          dateIso,
          studentId,
          studentName,
          rollNo,
          className,
          parentName,
          parentPhone,
          schoolName,
          markedAbsentAt: now.toISOString(),
          triggeredBy,
          token,
          tokenExpiresAt: expiresAt,
          smsMessage,
          appNotificationMessage,
          status: 'PENDING_PARENT',
          flaggedForTeacherReview: false,
        };

        store.records.unshift(record);
        newlyMarked.push(record);
      }

      // Cap total stored records at 500 most recent
      if (store.records.length > 500) {
        store.records = store.records.slice(0, 500);
      }

      await saveStore(store);

      const dateRecords = store.records.filter((r) => r.dateIso === dateIso);
      res.json({
        ok: true,
        dateIso,
        checkedAt: now.toISOString(),
        totalRosterChecked: rawStudents.length,
        presentCount: rawStudents.length - dateRecords.length,
        absentCount: dateRecords.length,
        newlyMarkedCount: newlyMarked.length,
        alreadyMarkedCount: alreadyMarked.length,
        records: dateRecords,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to run 10:30 AM absentee check.',
      });
    }
  });

  /* ======================================================================== */
  /* 2. SCHOOL PORTAL & PARENT PORTAL RECORD FETCH                            */
  /* ======================================================================== */
  app.get('/api/absentee-ecosystem/records', async (req, res) => {
    try {
      const store = await loadStore();
      const dateParam = typeof req.query.date === 'string' ? req.query.date : '';
      const records =
        dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
          ? store.records.filter((r) => r.dateIso === dateParam)
          : store.records.slice(0, 100);

      res.json({
        ok: true,
        todayIso: getTodayIsoServer(),
        records,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not load absentee records.',
      });
    }
  });

  /* ======================================================================== */
  /* 3. ZERO-LOGIN PARENT TOKEN LOOKUP (PRIVACY-PRESERVING MINIMAL FIELDS)    */
  /* ======================================================================== */
  app.get('/api/absentee-ecosystem/token/:token', async (req, res) => {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
      if (!TOKEN_REGEX.test(token)) {
        return res.status(400).json({ error: 'Invalid or malformed parent link token.' });
      }

      const store = await loadStore();
      const record = store.records.find((r) => r.token === token);
      if (!record) {
        return res.status(404).json({
          error: 'This absence link could not be found or has expired.',
        });
      }

      if (Date.parse(record.tokenExpiresAt) < Date.now()) {
        return res.status(410).json({
          error: 'This absence link has expired. Please contact the school directly.',
        });
      }

      // Return ONLY minimal privacy-safe fields for this single student
      res.json({
        ok: true,
        student: {
          studentId: record.studentId,
          studentName: record.studentName,
          className: record.className,
          rollNo: record.rollNo,
          schoolName: record.schoolName,
          dateIso: record.dateIso,
          status: record.status,
          alreadySubmitted: Boolean(record.parentSubmission),
          submittedCategory: record.parentSubmission?.selectedOption ?? null,
          aiRouting: record.aiRouting ?? null,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not verify parent link.',
      });
    }
  });

  /* ======================================================================== */
  /* 4. PARENT REASON SUBMISSION + AI-DRIVEN ACTION ROUTING                   */
  /* ======================================================================== */
  app.post('/api/absentee-ecosystem/submit-reason', async (req, res) => {
    try {
      const body = req.body as {
        token?: string;
        category?: ParentReasonInputCategory;
        otherText?: string;
        lang?: AppLanguage;
      };

      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (!TOKEN_REGEX.test(token)) {
        return res.status(400).json({ error: 'Invalid parent submission token.' });
      }

      if (!body.category || !VALID_INPUT_CATEGORIES.has(body.category)) {
        return res.status(400).json({
          error: "Please select a valid reason: 'Health', 'Agriculture', 'Festival/Holiday', or 'Other'.",
        });
      }

      const otherText = sanitizeText(body.otherText, 400);
      if (body.category === 'Other' && otherText.length < 3) {
        return res.status(400).json({
          error: "Please enter a brief explanation when selecting 'Other'.",
        });
      }

      const store = await loadStore();
      const record = store.records.find((r) => r.token === token);
      if (!record) {
        return res.status(404).json({ error: 'Parent link not found or expired.' });
      }
      if (Date.parse(record.tokenExpiresAt) < Date.now()) {
        return res.status(410).json({ error: 'This parent link has expired.' });
      }

      const lang: AppLanguage = body.lang === 'or' ? 'or' : 'en';
      const normalizedCat = normalizeCategory(body.category);

      // Call server-side Gemini (gemini-4-hydrogen -> gemini-3.5-flash-lite) for AI-driven routing
      const prompt =
        `You are the intelligent backend routing engine for Sahayata Hub (a rural Indian / Odisha School & Parent ecosystem).\n` +
        `Student ID: "${record.studentId}"\n` +
        `Student Name: "${record.studentName}"\n` +
        `Class: "${record.className}"\n` +
        `Date: "${record.dateIso}"\n` +
        `Parent Selected Category: "${body.category}" (Normalized category MUST be exactly "${normalizedCat}")\n` +
        (otherText ? `Parent Brief Explanation: "${otherText}"\n` : '') +
        `Language preference for parent/teacher notes: ${lang === 'or' ? 'Odia + English clarity' : 'Clear accessible English'}.\n\n` +
        `Apply these EXACT routing rules:\n` +
        `- If category is "Health": action_required MUST describe triggering an automated outreach alert for the School Management Committee (SMC) and local ASHA/ANM health worker. Also populate healthAlertMessage and healthUrgency.\n` +
        `- If category is "Agriculture" or "Festival": action_required MUST describe generating a Bridge Learning Module recommendation for the teacher to send via WhatsApp to prevent learning loss. Also populate bridgeTitle, bridgeSubjectFocus, bridgeSummary, bridgeHomeTasks (3 short 15-minute home activities suitable for ${record.className}), and bridgeWhatsappMessage (ready-to-send concise WhatsApp message to parent).\n` +
        `- If category is "Other": action_required MUST clearly state that the record is flagged on the teacher's dashboard for human verification along with a concise 1-sentence summary of the parent's explanation.\n` +
        `Always keep student_id exactly "${record.studentId}" and category strictly "${normalizedCat}".`;

      const aiResponse = await generateContentWithFallback(
        {
          contents: prompt,
          config: {
            systemInstruction:
              'You are a strict, privacy-preserving school attendance routing AI. Return valid JSON matching the exact schema without markdown fences.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                student_id: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  enum: ['Health', 'Agriculture', 'Festival', 'Other'],
                },
                action_required: { type: Type.STRING },
                healthAlertMessage: { type: Type.STRING },
                healthUrgency: { type: Type.STRING, enum: ['Normal', 'Priority'] },
                bridgeTitle: { type: Type.STRING },
                bridgeSubjectFocus: { type: Type.STRING },
                bridgeSummary: { type: Type.STRING },
                bridgeHomeTasks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                bridgeWhatsappMessage: { type: Type.STRING },
              },
              required: ['student_id', 'category', 'action_required'],
            },
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']
      );

      const aiParsed = parseJsonSafe<{
        student_id: string;
        category: NormalizedActionCategory;
        action_required: string;
        healthAlertMessage?: string;
        healthUrgency?: 'Normal' | 'Priority';
        bridgeTitle?: string;
        bridgeSubjectFocus?: string;
        bridgeSummary?: string;
        bridgeHomeTasks?: string[];
        bridgeWhatsappMessage?: string;
      }>(aiResponse.text, 'Could not parse AI action routing response.');

      const nowIso = new Date().toISOString();
      const canonicalOutput: AiRoutingOutput = {
        student_id: record.studentId,
        category: normalizedCat,
        action_required: sanitizeText(aiParsed.action_required, 400),
      };

      record.parentSubmission = {
        selectedOption: body.category,
        otherText: otherText || undefined,
        submittedAt: nowIso,
      };
      record.aiRouting = canonicalOutput;
      record.status = 'ROUTED';
      record.flaggedForTeacherReview = normalizedCat === 'Other';

      // Reset route-specific payloads before attaching the active route artifact
      record.healthOutreach = undefined;
      record.bridgeModule = undefined;

      if (normalizedCat === 'Health') {
        record.healthOutreach = {
          recipients: ['School Management Committee (SMC)', 'Local ASHA / ANM Health Worker'],
          urgency: aiParsed.healthUrgency === 'Priority' ? 'Priority' : 'Normal',
          alertMessage:
            sanitizeText(aiParsed.healthAlertMessage, 500) ||
            `Health Outreach Alert: ${record.studentName} (${record.className}) is absent today (${record.dateIso}) due to Health. Requesting SMC & local health worker follow-up.`,
          smcNotifiedAt: nowIso,
        };
      } else if (normalizedCat === 'Agriculture' || normalizedCat === 'Festival') {
        const tasks = Array.isArray(aiParsed.bridgeHomeTasks)
          ? aiParsed.bridgeHomeTasks
              .map((t) => sanitizeText(t, 180))
              .filter(Boolean)
              .slice(0, 4)
          : [];
        record.bridgeModule = {
          title:
            sanitizeText(aiParsed.bridgeTitle, 140) ||
            `${record.className} 15-Min Bridge Learning Pack (${normalizedCat})`,
          subjectFocus:
            sanitizeText(aiParsed.bridgeSubjectFocus, 100) || 'Mathematics & Language Revision',
          summary:
            sanitizeText(aiParsed.bridgeSummary, 350) ||
            `Quick self-paced home bridge lesson to prevent learning loss while ${record.studentName} is away for ${normalizedCat}.`,
          homeTasks:
            tasks.length > 0
              ? tasks
              : [
                  'Read 1 textbook page aloud for 5 minutes with a family member.',
                  'Solve 3 quick daily-life math word problems.',
                  'Write 4 summary sentences in your notebook to show tomorrow.',
                ],
          whatsappMessage:
            sanitizeText(aiParsed.bridgeWhatsappMessage, 600) ||
            `Namaskar! To ensure ${record.studentName} (${record.className}) stays on track during ${normalizedCat}, here is today's 15-minute Bridge Learning Module from ${record.schoolName}.`,
        };
      }

      await saveStore(store);

      // Return the exact requested output format at top-level + rich metadata for UI rendering
      res.json({
        student_id: canonicalOutput.student_id,
        category: canonicalOutput.category,
        action_required: canonicalOutput.action_required,
        record,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /* ======================================================================== */
  /* 5. TEACHER HUMAN VERIFICATION FOR FLAGGED 'OTHER' RECORDS                */
  /* ======================================================================== */
  app.patch('/api/absentee-ecosystem/records/:id/review', async (req, res) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      const body = req.body as { teacherNote?: string };
      const store = await loadStore();
      const record = store.records.find((r) => r.id === id);
      if (!record) {
        return res.status(404).json({ error: 'Absentee record not found.' });
      }
      record.flaggedForTeacherReview = false;
      record.status = 'VERIFIED_BY_TEACHER';
      record.teacherReviewNote = sanitizeText(body.teacherNote, 300) || 'Verified by class teacher';
      record.teacherVerifiedAt = new Date().toISOString();
      await saveStore(store);
      res.json({ ok: true, record });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to verify absentee record.',
      });
    }
  });

  /* ======================================================================== */
  /* 6. SCHOOL CIRCULAR / NOTICE BOARD (DUAL-ACCESS: SCHOOL + PARENT PORTAL)  */
  /* ======================================================================== */
  app.get('/api/circulars', async (_req, res) => {
    try {
      const store = await loadStore();
      res.json({
        ok: true,
        circulars: store.circulars,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not fetch school circulars.',
      });
    }
  });

  app.post('/api/circulars', async (req, res) => {
    try {
      const body = req.body as {
        title?: string;
        body?: string;
        category?: SchoolCircular['category'];
        targetAudience?: string;
        priority?: 'Normal' | 'Urgent';
        postedBy?: string;
      };

      const title = sanitizeText(body.title, 160);
      const text = sanitizeText(body.body, 1500);
      if (title.length < 3 || text.length < 5) {
        return res.status(400).json({
          error: 'Please enter both a circular title and notice details.',
        });
      }

      const category: SchoolCircular['category'] =
        body.category && VALID_CIRCULAR_CATEGORIES.has(body.category)
          ? body.category
          : 'General';
      const priority: SchoolCircular['priority'] =
        body.priority === 'Urgent' ? 'Urgent' : 'Normal';
      const targetAudience = sanitizeText(body.targetAudience, 60) || 'All Classes';
      const postedBy = sanitizeText(body.postedBy, 80) || 'Teacher / School Admin';

      const circular: SchoolCircular = {
        id: `circ-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title,
        body: text,
        category,
        targetAudience,
        priority,
        postedBy,
        postedAt: new Date().toISOString(),
      };

      const store = await loadStore();
      store.circulars.unshift(circular);
      if (store.circulars.length > 100) {
        store.circulars = store.circulars.slice(0, 100);
      }
      await saveStore(store);

      res.status(201).json({ ok: true, circular, circulars: store.circulars });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to post school circular.',
      });
    }
  });

  app.delete('/api/circulars/:id', async (req, res) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      const store = await loadStore();
      const before = store.circulars.length;
      store.circulars = store.circulars.filter((c) => c.id !== id);
      if (store.circulars.length === before) {
        return res.status(404).json({ error: 'Circular not found.' });
      }
      await saveStore(store);
      res.json({ ok: true, circulars: store.circulars });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete circular.',
      });
    }
  });
}
