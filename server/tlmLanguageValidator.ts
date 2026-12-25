export type TlmLanguage = 'or' | 'hi' | 'en';

export const VALID_TLM_LANGUAGES: readonly TlmLanguage[] = ['or', 'hi', 'en'];

export function isTlmLanguage(value: unknown): value is TlmLanguage {
  return value === 'or' || value === 'hi' || value === 'en';
}

export function getTlmLanguageDisplayName(lang: TlmLanguage): string {
  if (lang === 'or') return 'Odia (ଓଡ଼ିଆ)';
  if (lang === 'hi') return 'Hindi (हिन्दी)';
  return 'English';
}

/**
 * Strict, non-negotiable language and Unicode script enforcement directive
 * injected into both system_instruction and user prompts for Gemini TLM generation.
 */
export function buildStrictTlmLanguageDirective(lang: TlmLanguage): string {
  if (lang === 'or') {
    return [
      'MANDATORY OUTPUT LANGUAGE: 100% Odia (ଓଡ଼ିଆ, Unicode Odia script).',
      'EVERY single title, heading, subheading, overview, bullet point, step, classroom activity, flashcard front, flashcard back, flashcard hint, quiz question, quiz option, quiz explanation, slide title, slide bullet, speaker note, audio dialogue line, video scene title, and narration MUST be written strictly in natural, formal Odia script (ଓଡ଼ିଆ).',
      'STRICT PROHIBITION: Do NOT write sentences, labels, headings, or explanations in English or Hindi (Devanagari). NEVER fall back to English.',
      'Only standard digits, mathematical operators, units (m, kg, °C, cm), or short chemical formulas (H₂O, CO₂) may use ASCII characters.',
    ].join(' ');
  }

  if (lang === 'hi') {
    return [
      'MANDATORY OUTPUT LANGUAGE: 100% Hindi (हिन्दी, Unicode Devanagari script).',
      'EVERY single title, heading, subheading, overview, bullet point, step, classroom activity, flashcard front, flashcard back, flashcard hint, quiz question, quiz option, quiz explanation, slide title, slide bullet, speaker note, audio dialogue line, video scene title, and narration MUST be written strictly in natural, standard Hindi in Devanagari script (हिन्दी).',
      'STRICT PROHIBITION: Do NOT write sentences, labels, headings, or explanations in English or Odia. NEVER fall back to English.',
      'Only standard digits, mathematical operators, units (m, kg, °C, cm), or short chemical formulas (H₂O, CO₂) may use ASCII characters.',
    ].join(' ');
  }

  return [
    'MANDATORY OUTPUT LANGUAGE: 100% English.',
    'Write every title, heading, overview, bullet point, flashcard, quiz question, option, explanation, slide, speaker note, and script line in crisp, clear textbook English suited for Indian school classrooms.',
    'Do NOT write sentences in Odia or Hindi script.',
  ].join(' ');
}

export interface LanguageValidationResult {
  valid: boolean;
  detectedLang: TlmLanguage;
  targetScriptRatio: number;
  latinRatio: number;
  offendingFields: string[];
  reason?: string;
}

const SKIP_KEYS = new Set([
  'id',
  'assetType',
  'language',
  'status',
  'correctIndex',
  'cardNumber',
  'slideNumber',
  'sceneNumber',
  'durationMinutes',
  'durationSec',
  'questionNumber',
  'marks',
  'stepNumber',
  'pdfUrl',
  'role',
]);

// Allow short formula/unit/numeric tokens without flagging them as English drift
function stripAllowedAsciiTokens(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\b(?:CO₂|H₂O|O₂|N₂|NaCl|HCl|CO2|H2O|pH|DNA|RNA|ATP|LCM|HCF|GCD|MCQ|TLM|PDF|PPT|PPTX|SCERT|BSE|NCERT|LO|SI|km|cm|mm|kg|gm|mg|ml|sec|min|hr)\b/g, ' ')
    .replace(/\b[A-Z]{1,2}\d?\b/g, ' ');
}

function countScripts(text: string): { odia: number; devanagari: number; latin: number } {
  const cleaned = stripAllowedAsciiTokens(text);
  const odia = (cleaned.match(/[\u0B00-\u0B7F]/g) ?? []).length;
  const devanagari = (cleaned.match(/[\u0900-\u097F]/g) ?? []).length;
  const latin = (cleaned.match(/[A-Za-z]/g) ?? []).length;
  return { odia, devanagari, latin };
}

function collectTextFields(
  value: unknown,
  path: string,
  out: Array<{ path: string; text: string }>
): void {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length >= 3) {
      out.push({ path, text: trimmed });
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => collectTextFields(item, `${path}[${idx}]`, out));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SKIP_KEYS.has(k)) continue;
      const nextPath = path ? `${path}.${k}` : k;
      collectTextFields(v, nextPath, out);
    }
  }
}

/**
 * Recursively inspects every text field of a generated TLM object to verify
 * it genuinely uses the requested language script (Odia, Hindi Devanagari, or English).
 */
export function validateTlmLanguage(
  payload: unknown,
  targetLang: TlmLanguage
): LanguageValidationResult {
  const fields: Array<{ path: string; text: string }> = [];
  collectTextFields(payload, '', fields);

  let totalOdia = 0;
  let totalDeva = 0;
  let totalLatin = 0;
  const offendingFields: string[] = [];

  for (const field of fields) {
    const { odia, devanagari, latin } = countScripts(field.text);
    totalOdia += odia;
    totalDeva += devanagari;
    totalLatin += latin;
    const alphaTotal = odia + devanagari + latin;
    if (alphaTotal < 6) continue; // skip pure numbers/symbols like "10 × 2"

    if (targetLang === 'or') {
      const targetRatio = odia / alphaTotal;
      if (odia === 0 || targetRatio < 0.55) {
        offendingFields.push(field.path);
      }
    } else if (targetLang === 'hi') {
      const targetRatio = devanagari / alphaTotal;
      if (devanagari === 0 || targetRatio < 0.55) {
        offendingFields.push(field.path);
      }
    } else {
      const latinRatio = latin / alphaTotal;
      if (latinRatio < 0.65) {
        offendingFields.push(field.path);
      }
    }
  }

  const grandTotal = totalOdia + totalDeva + totalLatin;
  if (grandTotal === 0) {
    return {
      valid: false,
      detectedLang: targetLang,
      targetScriptRatio: 0,
      latinRatio: 0,
      offendingFields: ['content'],
      reason: 'Generated output contained no readable text.',
    };
  }

  const odiaRatio = totalOdia / grandTotal;
  const devaRatio = totalDeva / grandTotal;
  const latinRatio = totalLatin / grandTotal;

  const detectedLang: TlmLanguage =
    odiaRatio >= devaRatio && odiaRatio >= latinRatio
      ? 'or'
      : devaRatio >= odiaRatio && devaRatio >= latinRatio
        ? 'hi'
        : 'en';

  if (targetLang === 'or') {
    const valid = odiaRatio >= 0.72 && offendingFields.length <= Math.max(1, Math.floor(fields.length * 0.12));
    return {
      valid,
      detectedLang,
      targetScriptRatio: Number(odiaRatio.toFixed(3)),
      latinRatio: Number(latinRatio.toFixed(3)),
      offendingFields: offendingFields.slice(0, 12),
      ...(valid
        ? {}
        : {
            reason: `Output drifted from required Odia (ଓଡ଼ିଆ) script (${Math.round(odiaRatio * 100)}% Odia, ${Math.round(latinRatio * 100)}% English).`,
          }),
    };
  }

  if (targetLang === 'hi') {
    const valid = devaRatio >= 0.72 && offendingFields.length <= Math.max(1, Math.floor(fields.length * 0.12));
    return {
      valid,
      detectedLang,
      targetScriptRatio: Number(devaRatio.toFixed(3)),
      latinRatio: Number(latinRatio.toFixed(3)),
      offendingFields: offendingFields.slice(0, 12),
      ...(valid
        ? {}
        : {
            reason: `Output drifted from required Hindi (हिन्दी) script (${Math.round(devaRatio * 100)}% Hindi, ${Math.round(latinRatio * 100)}% English).`,
          }),
    };
  }

  const valid = latinRatio >= 0.75 && offendingFields.length <= Math.max(1, Math.floor(fields.length * 0.12));
  return {
    valid,
    detectedLang,
    targetScriptRatio: Number(latinRatio.toFixed(3)),
    latinRatio: Number(latinRatio.toFixed(3)),
    offendingFields: offendingFields.slice(0, 12),
    ...(valid
      ? {}
      : {
          reason: `Output drifted from required English script (${Math.round(latinRatio * 100)}% English).`,
        }),
  };
}

export function buildRetryLanguagePrompt(
  lang: TlmLanguage,
  offendingFields: string[]
): string {
  const sample = offendingFields.slice(0, 8).join(', ');
  if (lang === 'or') {
    return (
      `CORRECTION REQUIRED: Your previous JSON response drifted into English/wrong script in fields: ${sample || 'multiple fields'}. ` +
      'Regenerate the ENTIRE JSON strictly in 100% Odia script (ଓଡ଼ିଆ). Translate EVERY title, heading, bullet, flashcard front/back/hint, quiz question, all 4 options, explanation, and note into Odia. Do NOT leave English sentences anywhere.'
    );
  }
  if (lang === 'hi') {
    return (
      `CORRECTION REQUIRED: Your previous JSON response drifted into English/wrong script in fields: ${sample || 'multiple fields'}. ` +
      'Regenerate the ENTIRE JSON strictly in 100% Hindi Devanagari script (हिन्दी). Translate EVERY title, heading, bullet, flashcard front/back/hint, quiz question, all 4 options, explanation, and note into Hindi. Do NOT leave English sentences anywhere.'
    );
  }
  return (
    `CORRECTION REQUIRED: Your previous JSON response contained non-English script in fields: ${sample || 'multiple fields'}. ` +
    'Regenerate the ENTIRE JSON strictly in clear textbook English.'
  );
}
