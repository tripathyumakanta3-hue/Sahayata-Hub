import type { Express } from 'express';
import {
  getAiClient,
  generateContentWithFallback,
  MODEL_FALLBACK_CHAIN,
  Type,
  stripDataUrlPrefix,
  parseJsonSafe,
  formatGeminiError,
} from './gemini.ts';

const FACE_MATCH_MODELS: readonly string[] = [
  'gemini-2.5-flash',
  ...MODEL_FALLBACK_CHAIN,
];
const MIN_CONFIDENCE_THRESHOLD = 0.8;
const MAX_CROPPED_FACES = 30;
const MAX_REFERENCE_STUDENTS = 60;
const MAX_IMAGE_BASE64_CHARS = 1_200_000; // ~900 KB per face thumbnail max

interface FaceMatchCropInput {
  faceIndex: number;
  cropDataUrl: string;
}

interface ReferenceStudentInput {
  id: string;
  name: string;
  rollNo: string;
  className: string;
  photoDataUrl: string;
}

interface RawAiFaceMatchItem {
  faceIndex?: unknown;
  matchedRollNumber?: unknown;
  confidenceScore?: unknown;
  geometryNotes?: unknown;
}

interface RawAiFaceMatchResponse {
  matchedRollNumbers?: unknown;
  confidenceScore?: unknown;
  unmatchedCount?: unknown;
  faceMatches?: unknown;
}

export interface FaceMatchResultItem {
  faceIndex: number;
  matchedRollNumber: string | null;
  matchedStudentId: string | null;
  matchedName: string | null;
  confidenceScore: number;
  geometryNotes: string;
}

function sanitizeImagePart(
  dataUrl: unknown,
  label: string
): { mimeType: string; data: string } | { error: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return { error: `Missing image payload for ${label}.` };
  }
  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith('data:image/')) {
    return { error: `Invalid image format for ${label}. Expected a base64 image data URL.` };
  }
  const { mimeType, data } = stripDataUrlPrefix(trimmed);
  const normalizedMime = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
  if (
    normalizedMime !== 'image/jpeg' &&
    normalizedMime !== 'image/png' &&
    normalizedMime !== 'image/webp'
  ) {
    return { error: `Unsupported image MIME type (${mimeType}) for ${label}.` };
  }
  if (!data || data.length < 40 || data.length > MAX_IMAGE_BASE64_CHARS) {
    return { error: `Image payload size out of bounds for ${label}.` };
  }
  return { mimeType: normalizedMime, data };
}

function normalizeConfidence(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // Normalize 0..100 percentage outputs cleanly into 0..1 if model ever returns percentage
  const normalized = num > 1 ? num / 100 : num;
  return Math.max(0, Math.min(1, Number(normalized.toFixed(4))));
}

const FACE_MATCH_SYSTEM_INSTRUCTION = `You are a high-precision biometric school attendance verifier.
Your task is to compare cropped classroom face thumbnails (DETECTED FACE #0, #1, ...) against registered student reference portraits (REFERENCE STUDENT Roll #...) from the selected class.

CRITICAL MATCHING RULES:
1. STRICT FACIAL GEOMETRY ONLY: Compare ONLY stable facial geometry — inter-eye spacing and eye shape, eyebrow arch and distance from eyes, nose bridge width and tip shape, cheekbone contour, philtrum/lip proportions, and jawline/chin structure.
2. IGNORE NON-FACIAL CUES: Completely IGNORE clothing, school uniforms, collars, ribbons, hairstyles, hair length, lighting differences, shadows, background color, or camera angle.
3. ZERO FALSE POSITIVES: Only assign a matchedRollNumber if you are genuinely confident (>= 0.80) that the detected face is the EXACT SAME person as the reference student. If unsure, blurry, partially occluded, or not in the reference roster, set matchedRollNumber to null and confidenceScore below 0.50.
4. ONE-TO-ONE ASSIGNMENT: Each reference student can appear at most once in the same classroom photo. Never assign the same roll number to two different detected faces.
5. STRICT OUTPUT SCHEMA: Return valid JSON strictly matching the required schema with matchedRollNumbers, confidenceScore, unmatchedCount, and one faceMatches entry per detected faceIndex.`;

const FACE_MATCH_JSON_SCHEMA = {
  type: 'object',
  properties: {
    matchedRollNumbers: {
      type: 'array',
      items: { type: 'string' },
      description: 'Array of unique roll numbers matched with >= 0.80 facial geometry confidence.',
    },
    confidenceScore: {
      type: 'number',
      description: 'Average confidence score (0.0 to 1.0) across matched faces, or 0 if none matched.',
    },
    unmatchedCount: {
      type: 'integer',
      description: 'Number of detected faces that did not match any reference student with >= 0.80 confidence.',
    },
    faceMatches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          faceIndex: { type: 'integer' },
          matchedRollNumber: { type: ['string', 'null'] },
          confidenceScore: { type: 'number' },
          geometryNotes: { type: 'string' },
        },
        required: ['faceIndex', 'matchedRollNumber', 'confidenceScore', 'geometryNotes'],
      },
    },
  },
  required: ['matchedRollNumbers', 'confidenceScore', 'unmatchedCount', 'faceMatches'],
};

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: unknown;
    outputs?: Array<{ type?: string; text?: string }>;
    steps?: Array<{
      type?: string;
      text?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }

  if (Array.isArray(obj.outputs)) {
    for (let i = obj.outputs.length - 1; i >= 0; i -= 1) {
      const out = obj.outputs[i];
      if (out && out.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
        return out.text.trim();
      }
    }
  }

  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i -= 1) {
      const step = obj.steps[i];
      if (step && typeof step.text === 'string' && step.text.trim()) {
        return step.text.trim();
      }
      if (step && Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j -= 1) {
          const part = step.content[j];
          if (part && typeof part.text === 'string' && part.text.trim()) {
            return part.text.trim();
          }
        }
      }
    }
  }

  return '';
}

export function registerFaceAttendanceMatchRoutes(app: Express): void {
  app.post('/api/attendance/face-match', async (req, res) => {
    const startedAt = Date.now();
    try {
      const body = (req.body ?? {}) as {
        className?: unknown;
        croppedFaces?: unknown;
        referenceStudents?: unknown;
      };

      const className =
        typeof body.className === 'string' && body.className.trim()
          ? body.className.trim().slice(0, 64)
          : 'All Classes';

      const rawCrops = Array.isArray(body.croppedFaces) ? body.croppedFaces : [];
      const rawRefs = Array.isArray(body.referenceStudents) ? body.referenceStudents : [];

      if (rawCrops.length === 0) {
        return res.status(400).json({
          error: 'At least one cropped face thumbnail is required for AI face matching.',
        });
      }
      if (rawCrops.length > MAX_CROPPED_FACES) {
        return res.status(400).json({
          error: `Maximum ${MAX_CROPPED_FACES} cropped faces allowed per scan.`,
        });
      }
      if (rawRefs.length === 0) {
        return res.status(400).json({
          error: 'No registered reference students found for the selected class.',
        });
      }
      if (rawRefs.length > MAX_REFERENCE_STUDENTS) {
        return res.status(400).json({
          error: `Maximum ${MAX_REFERENCE_STUDENTS} reference students can be compared at once. Filter by class to narrow the roster.`,
        });
      }

      // Validate and sanitize reference students
      const validRefs: Array<{
        id: string;
        name: string;
        rollNo: string;
        className: string;
        mimeType: string;
        data: string;
      }> = [];
      const refByRoll = new Map<
        string,
        { id: string; name: string; rollNo: string; className: string }
      >();

      for (let i = 0; i < rawRefs.length; i += 1) {
        const item = rawRefs[i] as Partial<ReferenceStudentInput>;
        const id = typeof item?.id === 'string' ? item.id.trim().slice(0, 80) : '';
        const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 120) : '';
        const rollNo = typeof item?.rollNo === 'string' ? item.rollNo.trim().slice(0, 32) : '';
        const stuClass =
          typeof item?.className === 'string' ? item.className.trim().slice(0, 48) : className;
        if (!id || !name || !rollNo) {
          return res.status(400).json({
            error: `Reference student entry #${i + 1} is missing id, name, or rollNo.`,
          });
        }
        const img = sanitizeImagePart(item?.photoDataUrl, `reference student Roll ${rollNo}`);
        if ('error' in img) {
          return res.status(400).json({ error: img.error });
        }
        validRefs.push({ id, name, rollNo, className: stuClass, ...img });
        refByRoll.set(rollNo.toLowerCase(), { id, name, rollNo, className: stuClass });
      }

      // Validate and sanitize cropped classroom faces
      const validCrops: Array<{ faceIndex: number; mimeType: string; data: string }> = [];
      for (let i = 0; i < rawCrops.length; i += 1) {
        const item = rawCrops[i] as Partial<FaceMatchCropInput>;
        const faceIndex = Number.isInteger(item?.faceIndex) ? Number(item.faceIndex) : i;
        const img = sanitizeImagePart(item?.cropDataUrl, `detected face #${faceIndex}`);
        if ('error' in img) {
          return res.status(400).json({ error: img.error });
        }
        validCrops.push({ faceIndex, ...img });
      }

      // Build multimodal parts for Interactions API & GenerateContent fallback
      const interactionInput: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; data: string; mime_type: string }
      > = [];

      const legacyParts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      const pushText = (text: string) => {
        interactionInput.push({ type: 'text', text });
        legacyParts.push({ text });
      };

      const pushImage = (mimeType: string, data: string) => {
        interactionInput.push({ type: 'image', data, mime_type: mimeType });
        legacyParts.push({ inlineData: { mimeType, data } });
      };

      pushText(
        `CLASS ROSTER REFERENCE PORTRAITS (${className}, ${validRefs.length} registered students).\n` +
          `Each reference student below has an exact Roll Number:`
      );

      for (const ref of validRefs) {
        pushText(
          `REFERENCE STUDENT -> RollNumber: "${ref.rollNo}" | Name: "${ref.name}" | Class: "${ref.className}"`
        );
        pushImage(ref.mimeType, ref.data);
      }

      pushText(
        `\nDETECTED CLASSROOM FACES TO IDENTIFY (${validCrops.length} cropped face thumbnails).\n` +
          `Compare EACH detected face strictly by facial geometry (eye spacing, nose bridge, jawline, eyebrows) against the reference portraits above. ` +
          `Do NOT match based on uniform, clothing, hairstyle, or background. Only return a matchedRollNumber when confidenceScore >= 0.80:`
      );

      for (const crop of validCrops) {
        pushText(`DETECTED FACE -> faceIndex: ${crop.faceIndex}`);
        pushImage(crop.mimeType, crop.data);
      }

      pushText(
        `\nReturn JSON with: matchedRollNumbers (array of unique matched roll numbers with confidence >= 0.80), ` +
          `confidenceScore (average confidence 0..1 across matched faces), unmatchedCount (count of faces below 0.80 or unmatched), ` +
          `and faceMatches (exact entry for every faceIndex: ${validCrops.map((c) => c.faceIndex).join(', ')}).`
      );

      const ai = getAiClient();
      let rawJsonText = '';
      let activeModel = FACE_MATCH_MODELS[0];
      let apiPath: 'interactions' | 'generateContent' = 'interactions';

      // Primary path: modern Interactions API across fallback chain (gemini-2.5-flash -> gemini-3.5-flash-lite -> ...)
      const interactionsApi = (ai as unknown as {
        interactions?: {
          create: (params: Record<string, unknown>) => Promise<unknown>;
        };
      }).interactions;

      if (interactionsApi && typeof interactionsApi.create === 'function') {
        for (const candidateModel of FACE_MATCH_MODELS) {
          try {
            const interaction = await interactionsApi.create({
              model: candidateModel,
              system_instruction: FACE_MATCH_SYSTEM_INSTRUCTION,
              input: interactionInput,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: FACE_MATCH_JSON_SCHEMA,
              },
              generation_config: {
                temperature: 0.1,
              },
              store: false,
            });
            const extracted = extractInteractionText(interaction);
            if (extracted) {
              rawJsonText = extracted;
              activeModel = candidateModel;
              apiPath = 'interactions';
              break;
            }
          } catch (interactionErr) {
            console.warn(
              `[FaceAttendanceMatch] Interactions API (${candidateModel}) skipped:`,
              interactionErr instanceof Error ? interactionErr.message : String(interactionErr)
            );
          }
        }
      }

      // Reliable fallback using generateContentWithFallback across FACE_MATCH_MODELS
      if (!rawJsonText) {
        apiPath = 'generateContent';
        const response = await generateContentWithFallback(
          {
            contents: { parts: legacyParts },
            config: {
              systemInstruction: FACE_MATCH_SYSTEM_INSTRUCTION,
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  matchedRollNumbers: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  confidenceScore: { type: Type.NUMBER },
                  unmatchedCount: { type: Type.INTEGER },
                  faceMatches: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        faceIndex: { type: Type.INTEGER },
                        matchedRollNumber: { type: Type.STRING, nullable: true },
                        confidenceScore: { type: Type.NUMBER },
                        geometryNotes: { type: Type.STRING },
                      },
                      required: ['faceIndex', 'matchedRollNumber', 'confidenceScore', 'geometryNotes'],
                    },
                  },
                },
                required: ['matchedRollNumbers', 'confidenceScore', 'unmatchedCount', 'faceMatches'],
              },
            },
          },
          FACE_MATCH_MODELS
        );
        rawJsonText = response.text ?? '';
        activeModel = MODEL_FALLBACK_CHAIN[0];
      }

      const parsed = parseJsonSafe<RawAiFaceMatchResponse>(
        rawJsonText,
        'Gemini face comparison returned unreadable JSON.'
      );

      const rawFaceMatches = Array.isArray(parsed.faceMatches)
        ? (parsed.faceMatches as RawAiFaceMatchItem[])
        : [];

      const byFaceIndex = new Map<number, RawAiFaceMatchItem>();
      for (const m of rawFaceMatches) {
        const idx = Number(m?.faceIndex);
        if (Number.isInteger(idx)) {
          byFaceIndex.set(idx, m);
        }
      }

      // First pass: validate roll numbers & enforce strict >= 0.80 confidence threshold
      const candidateMatches: FaceMatchResultItem[] = validCrops.map((crop) => {
        const entry = byFaceIndex.get(crop.faceIndex);
        const rawRoll =
          typeof entry?.matchedRollNumber === 'string' ? entry.matchedRollNumber.trim() : '';
        const conf = normalizeConfidence(entry?.confidenceScore);
        const notes =
          typeof entry?.geometryNotes === 'string' ? entry.geometryNotes.trim().slice(0, 180) : '';

        const matchedRef = rawRoll ? refByRoll.get(rawRoll.toLowerCase()) : undefined;
        const passed = Boolean(matchedRef && conf >= MIN_CONFIDENCE_THRESHOLD);

        return {
          faceIndex: crop.faceIndex,
          matchedRollNumber: passed && matchedRef ? matchedRef.rollNo : null,
          matchedStudentId: passed && matchedRef ? matchedRef.id : null,
          matchedName: passed && matchedRef ? matchedRef.name : null,
          confidenceScore: conf,
          geometryNotes: notes,
        };
      });

      // Second pass: enforce 1-to-1 uniqueness (highest confidence wins if duplicate roll returned)
      const bestFaceByStudentId = new Map<string, { faceIndex: number; confidenceScore: number }>();
      for (const item of candidateMatches) {
        if (!item.matchedStudentId) continue;
        const prev = bestFaceByStudentId.get(item.matchedStudentId);
        if (!prev || item.confidenceScore > prev.confidenceScore) {
          bestFaceByStudentId.set(item.matchedStudentId, {
            faceIndex: item.faceIndex,
            confidenceScore: item.confidenceScore,
          });
        }
      }

      const finalFaceMatches: FaceMatchResultItem[] = candidateMatches.map((item) => {
        if (!item.matchedStudentId) return item;
        const winner = bestFaceByStudentId.get(item.matchedStudentId);
        if (winner && winner.faceIndex !== item.faceIndex) {
          return {
            ...item,
            matchedRollNumber: null,
            matchedStudentId: null,
            matchedName: null,
            confidenceScore: 0,
            geometryNotes: 'Deduplicated duplicate roll assignment.',
          };
        }
        return item;
      });

      const matchedItems = finalFaceMatches.filter((m) => m.matchedRollNumber !== null);
      const matchedRollNumbers = matchedItems
        .map((m) => m.matchedRollNumber)
        .filter((r): r is string => Boolean(r));
      const unmatchedCount = finalFaceMatches.length - matchedItems.length;
      const avgConfidence =
        matchedItems.length > 0
          ? Number(
              (
                matchedItems.reduce((sum, m) => sum + m.confidenceScore, 0) / matchedItems.length
              ).toFixed(4)
            )
          : 0;

      return res.json({
        ok: true,
        model: activeModel,
        apiPath,
        threshold: MIN_CONFIDENCE_THRESHOLD,
        className,
        matchedRollNumbers,
        confidenceScore: avgConfidence,
        unmatchedCount,
        faceMatches: finalFaceMatches,
        elapsedMs: Date.now() - startedAt,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });
}
