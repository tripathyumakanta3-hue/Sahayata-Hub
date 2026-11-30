import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

export const PRIMARY_MODEL = 'gemini-3.5-flash-lite';

export const MODEL_FALLBACK_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

const MAX_503_RETRIES = 3;
const RETRY_503_DELAY_MS = 2000;

export function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export type AppLanguage = 'en' | 'or';

export function getLanguageDirective(lang: AppLanguage): string {
  if (lang === 'or') {
    return (
      'CRITICAL LANGUAGE REQUIREMENT: Respond strictly in clear, natural Odia script (ଓଡ଼ିଆ), keeping technical chemical names or medicine names in brackets in English for safety — e.g., ଟ୍ରାଇସାଇକ୍ଲାଜୋଲ୍ (Tricyclazole 75% WP), ପାରାସିଟାମଲ୍ (Paracetamol 500mg), ମ୍ୟାଗ୍ନାପୋର୍ଥେ ଓରିଜେ (Magnaporthe oryzae). ' +
      'Every explanation, heading, symptom, remedy step, dosage instruction, advisory, and spoken summary MUST be written in everyday, readable Odia suitable for rural citizens, farmers, students, and elders in Odisha. Never fall back to English prose.'
    );
  }
  return (
    'CRITICAL LANGUAGE REQUIREMENT: Respond in clear, simple, accessible English suitable for rural users, students, farmers, and elderly citizens in India.'
  );
}

export function stripDataUrlPrefix(base64OrDataUrl: string): {
  mimeType: string;
  data: string;
} {
  const match = base64OrDataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: base64OrDataUrl };
}

function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const num = Number((err as { status?: unknown }).status);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.toLowerCase().includes('high demand') || msg.toLowerCase().includes('overloaded')) {
    return 503;
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return 429;
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return 404;
  }
  return undefined;
}

function is503Error(err: unknown): boolean {
  return getErrorStatus(err) === 503;
}

function isFallbackEligibleError(err: unknown): boolean {
  const status = getErrorStatus(err);
  return status === 503 || status === 429 || status === 404;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildModelConfig(
  model: string,
  baseConfig?: GenerateContentParameters['config']
): GenerateContentParameters['config'] {
  if (!baseConfig && !model.startsWith('gemini-4-')) {
    return undefined;
  }
  const config = { ...(baseConfig ?? {}) };
  // Only apply thinkingLevel to Gemini 4 models to keep Flash Lite / 2.5 models ultra-fast and compatible
  if (model.startsWith('gemini-4-')) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  } else if ('thinkingConfig' in config) {
    delete config.thinkingConfig;
  }
  return config;
}

const confirmedNotFoundModels = new Set<string>();

/**
 * Calls Gemini generateContent starting with gemini-3.5-flash-lite, retrying up to
 * 3 times with a 2-second delay on 503 Service Unavailable errors, and automatically
 * falling back to gemini-3.6-flash, gemini-2.5-flash-lite, and active Flash models
 * if a model returns 503, 429, or 404.
 */
export async function generateContentWithFallback(
  params: Omit<GenerateContentParameters, 'model'>,
  preferredModels: readonly string[] = MODEL_FALLBACK_CHAIN
): Promise<GenerateContentResponse> {
  const ai = getAiClient();
  let lastError: unknown;

  for (const model of preferredModels) {
    if (confirmedNotFoundModels.has(model)) {
      continue;
    }

    const modelConfig = buildModelConfig(model, params.config);

    for (let attempt = 0; attempt <= MAX_503_RETRIES; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model,
          config: modelConfig,
        });
      } catch (err) {
        lastError = err;
        const status = getErrorStatus(err);

        if (is503Error(err)) {
          if (attempt < MAX_503_RETRIES) {
            console.warn(
              `[Gemini] 503 high demand on ${model} (retry ${attempt + 1}/${MAX_503_RETRIES} in ${RETRY_503_DELAY_MS}ms)`
            );
            await sleep(RETRY_503_DELAY_MS);
            continue;
          }
          console.warn(
            `[Gemini] ${model} still returning 503 after ${MAX_503_RETRIES} retries; falling back to next model.`
          );
          break;
        }

        if (status === 404) {
          confirmedNotFoundModels.add(model);
          console.warn(`[Gemini] ${model} returned 404 NOT_FOUND; falling back to next model.`);
          break;
        }

        if (isFallbackEligibleError(err)) {
          console.warn(`[Gemini] ${model} returned ${status}; falling back to next model.`);
          break;
        }

        // Non-retryable error (e.g., 400 invalid input or 403 auth error)
        throw err;
      }
    }
  }

  throw lastError;
}

export function parseJsonSafe<T>(rawText: string | undefined, fallbackError: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(fallbackError);
  }
  return JSON.parse(cleaned) as T;
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const code = getErrorStatus(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (code === 503) {
    return {
      status: 503,
      message:
        'AI service is currently experiencing high demand across fallback models. Please try again in a few seconds.',
    };
  }
  if (code === 429) {
    return {
      status: 429,
      message:
        'Gemini API quota temporarily reached. Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets for higher limits.',
    };
  }
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: msg };
  }
  return {
    status: 500,
    message: msg || 'Failed to process AI request. Please try again.',
  };
}

export { Type };
