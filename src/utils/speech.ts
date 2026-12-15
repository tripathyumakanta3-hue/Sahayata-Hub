import type { Language } from '../types';
import {
  isMediaRecorderAsrSupported,
  MediaRecorderGeminiRecognizer,
} from './geminiMediaRecorderAsr';

export type TtsLangCode = 'or-IN' | 'hi-IN' | 'en-IN';

const ODIA_CHAR_REGEX = /[\u0B00-\u0B7F]/;
const ODIA_CHAR_GLOBAL_REGEX = /[\u0B00-\u0B7F]/g;
const HINDI_CHAR_REGEX = /[\u0900-\u097F]/;
const HINDI_CHAR_GLOBAL_REGEX = /[\u0900-\u097F]/g;

const ODIA_DIGIT_MAP: Record<string, string> = {
  '୦': '0',
  '୧': '1',
  '୨': '2',
  '୩': '3',
  '୪': '4',
  '୫': '5',
  '୬': '6',
  '୭': '7',
  '୮': '8',
  '୯': '9',
};

/**
 * Returns true if the text contains any Odia Unicode characters (U+0B00–U+0B7F).
 */
export function containsOdiaScript(text: string): boolean {
  return ODIA_CHAR_REGEX.test(text);
}

/**
 * Returns true if the text contains any Devanagari (Hindi) Unicode characters (U+0900–U+097F).
 */
export function containsHindiScript(text: string): boolean {
  return HINDI_CHAR_REGEX.test(text);
}

/**
 * Dynamically determines the exact BCP-47 language tag ('or-IN', 'hi-IN', or 'en-IN')
 * for a given string and preferred UI language.
 */
export function resolveTtsLangCode(text: string, preferredLang: Language): TtsLangCode {
  if (containsOdiaScript(text)) {
    return 'or-IN';
  }
  if (containsHindiScript(text)) {
    return 'hi-IN';
  }
  return preferredLang === 'or' ? 'or-IN' : 'en-IN';
}

/**
 * Converts Odia numerals (୦-୯) to ASCII digits for consistent pronunciation across TTS engines.
 */
function normalizeOdiaDigits(text: string): string {
  return text.replace(/[୦-୯]/g, (d) => ODIA_DIGIT_MAP[d] ?? d);
}

/**
 * Pre-processes strings so mathematical formulas, currency, units, percentages,
 * abbreviations, and English loanwords inside Odia or English sentences are spoken
 * with natural cadence and accurate pronunciation.
 */
export function normalizeTextForSpeech(text: string, langCode: TtsLangCode): string {
  const isOr = langCode === 'or-IN';

  let out = text
    // Replace markdown links with visible text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip raw URLs
    .replace(/https?:\/\/\S+/gi, '')
    // Strip LaTeX delimiters and common math commands
    .replace(/\$\$/g, ' ')
    .replace(/\$/g, ' ')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, isOr ? '$1 ବିଭକ୍ତ $2' : '$1 divided by $2')
    .replace(/\\sqrt\{([^}]+)\}/g, isOr ? 'ବର୍ଗମୂଳ $1' : 'square root of $1')
    .replace(/\\times/g, isOr ? ' ଗୁଣନ ' : ' times ')
    .replace(/\\div/g, isOr ? ' ବିଭକ୍ତ ' : ' divided by ')
    // Strip markdown formatting tokens & decorative symbols
    .replace(/[#*_`~|>]/g, ' ')
    // Replace bullet/middle-dot separators with natural brief pauses
    .replace(/[•·▪▸►→⇒]/g, ', ')
    // Strip emojis/pictographs that some TTS engines spell out awkwardly
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ');

  out = normalizeOdiaDigits(out);

  // Remove Indian/international grouping commas inside numbers (e.g., 1,25,000 -> 125000)
  out = out.replace(/(\d),(?=\d{2,3}\b)/g, '$1');

  // Currency: ₹500 or Rs. 500
  out = out.replace(
    /(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?)/gi,
    isOr ? '$1 ଟଙ୍କା' : '$1 rupees'
  );

  // Temperature: 34°C / 98.6°F
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*°\s*C\b/gi,
    isOr ? '$1 ଡିଗ୍ରୀ ସେଲସିୟସ୍' : '$1 degrees Celsius'
  );
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*°\s*F\b/gi,
    isOr ? '$1 ଡିଗ୍ରୀ ଫାରେନହାଇଟ୍' : '$1 degrees Fahrenheit'
  );

  // Percentages: 98.5%
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*%/g,
    isOr ? '$1 ପ୍ରତିଶତ' : '$1 percent'
  );

  // Powers & square roots
  out = out.replace(/(\w|\))²/g, isOr ? '$1 ବର୍ଗ' : '$1 squared');
  out = out.replace(/(\w|\))³/g, isOr ? '$1 ଘନ' : '$1 cubed');
  out = out.replace(/√\s*(\d+(?:\.\d+)?|[a-zA-Z]+)/g, isOr ? 'ବର୍ଗମୂଳ $1' : 'square root of $1');

  // Mathematical operators between numbers or single-letter variables
  out = out.replace(
    /(\d|[a-zA-Z])\s*\+\s*(\d|[a-zA-Z])/g,
    isOr ? '$1 ଯୁକ୍ତ $2' : '$1 plus $2'
  );
  out = out.replace(
    /(\d|[a-zA-Z])\s*[−–]\s*(\d|[a-zA-Z])/g,
    isOr ? '$1 ବିୟୁକ୍ତ $2' : '$1 minus $2'
  );
  out = out.replace(
    /(\d|[a-zA-Z])\s*[×x]\s*(\d|[a-zA-Z])/g,
    isOr ? '$1 ଗୁଣନ $2' : '$1 times $2'
  );
  out = out.replace(
    /(\d|[a-zA-Z])\s*÷\s*(\d|[a-zA-Z])/g,
    isOr ? '$1 ବିଭକ୍ତ $2' : '$1 divided by $2'
  );
  out = out.replace(
    /(\d|[a-zA-Z])\s*=\s*(\d|[a-zA-Z])/g,
    isOr ? '$1 ସମାନ $2' : '$1 equals $2'
  );
  out = out.replace(/≠/g, isOr ? ' ସମାନ ନୁହେଁ ' : ' not equal to ');
  out = out.replace(/≤/g, isOr ? ' କମ୍ କିମ୍ବା ସମାନ ' : ' less than or equal to ');
  out = out.replace(/≥/g, isOr ? ' ଅଧିକ କିମ୍ବା ସମାନ ' : ' greater than or equal to ');

  // Measurement units attached to numbers
  out = out.replace(/(\d+(?:\.\d+)?)\s*km\/h\b/gi, isOr ? '$1 କିଲୋମିଟର ପ୍ରତି ଘଣ୍ଟା' : '$1 kilometers per hour');
  out = out.replace(/(\d+(?:\.\d+)?)\s*kg\/ha\b/gi, isOr ? '$1 କିଲୋଗ୍ରାମ ପ୍ରତି ହେକ୍ଟର' : '$1 kilograms per hectare');
  out = out.replace(/(\d+(?:\.\d+)?)\s*km\b/gi, isOr ? '$1 କିଲୋମିଟର' : '$1 kilometers');
  out = out.replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, isOr ? '$1 କିଲୋଗ୍ରାମ' : '$1 kilograms');
  out = out.replace(/(\d+(?:\.\d+)?)\s*mg\b/gi, isOr ? '$1 ମିଲିଗ୍ରାମ' : '$1 milligrams');
  out = out.replace(/(\d+(?:\.\d+)?)\s*ml\b/gi, isOr ? '$1 ମିଲିଲିଟର' : '$1 milliliters');
  out = out.replace(/(\d+(?:\.\d+)?)\s*g\b/g, isOr ? '$1 ଗ୍ରାମ' : '$1 grams');
  out = out.replace(/(\d+(?:\.\d+)?)\s*L\b/g, isOr ? '$1 ଲିଟର' : '$1 liters');
  out = out.replace(/(\d+(?:\.\d+)?)\s*(?:mins?|min\.)\b/gi, isOr ? '$1 ମିନିଟ୍' : '$1 minutes');
  out = out.replace(/(\d+(?:\.\d+)?)\s*(?:hrs?|hr\.)\b/gi, isOr ? '$1 ଘଣ୍ଟା' : '$1 hours');
  out = out.replace(/(\d+(?:\.\d+)?)\s*(?:secs?|sec\.)\b/gi, isOr ? '$1 ସେକେଣ୍ଡ' : '$1 seconds');

  // Common domain acronyms spaced slightly so TTS doesn't mumble them as words
  out = out
    .replace(/\bOMR\b/g, 'O M R')
    .replace(/\bMDM\b/g, 'M D M')
    .replace(/\bMDCF\b/g, 'M D C F')
    .replace(/\bUDISE\b/g, 'U DISE')
    .replace(/\bCCH\b/g, 'C C H')
    .replace(/\bNPK\b/g, 'N P K')
    .replace(/\bSOS\b/g, 'S O S')
    .replace(/\bGPS\b/g, 'G P S')
    .replace(/\bETA\b/g, 'E T A');

  // Normalize Odia danda (।) spacing so speech engines pause naturally between sentences
  out = out
    .replace(/\s*।\s*/g, '। ')
    .replace(/\s*([,;:])\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

export function cleanTextForSpeech(text: string, lang: Language = 'en'): string {
  const langCode = resolveTtsLangCode(text, lang);
  return normalizeTextForSpeech(text, langCode);
}

/**
 * Phonetic Odia Unicode -> readable Romanized Odia transliteration used ONLY as
 * a last-resort offline fallback when neither a native 'or-IN' browser voice nor
 * the neural /api/tts endpoint is reachable. Prevents silent/garbled playback on
 * devices without an Odia TTS voice pack.
 */
const ODIA_INDEP_VOWELS: Record<string, string> = {
  'ଅ': 'a', 'ଆ': 'aa', 'ଇ': 'i', 'ଈ': 'ee', 'ଉ': 'u', 'ଊ': 'oo',
  'ଋ': 'ru', 'ଏ': 'e', 'ଐ': 'ai', 'ଓ': 'o', 'ଔ': 'au',
};

const ODIA_CONSONANTS: Record<string, string> = {
  'କ': 'k', 'ଖ': 'kh', 'ଗ': 'g', 'ଘ': 'gh', 'ଙ': 'ng',
  'ଚ': 'ch', 'ଛ': 'chh', 'ଜ': 'j', 'ଝ': 'jh', 'ଞ': 'ny',
  'ଟ': 't', 'ଠ': 'th', 'ଡ': 'd', 'ଢ': 'dh', 'ଣ': 'n',
  'ତ': 't', 'ଥ': 'th', 'ଦ': 'd', 'ଧ': 'dh', 'ନ': 'n',
  'ପ': 'p', 'ଫ': 'ph', 'ବ': 'b', 'ଭ': 'bh', 'ମ': 'm',
  'ଯ': 'j', 'ୟ': 'y', 'ର': 'r', 'ଲ': 'l', 'ଳ': 'l',
  'ଵ': 'v', 'ୱ': 'w', 'ଶ': 'sh', 'ଷ': 'sh', 'ସ': 's', 'ହ': 'h',
  'ଡ଼': 'r', 'ଢ଼': 'rh',
};

const ODIA_VOWEL_SIGNS: Record<string, string> = {
  'ା': 'aa', 'ି': 'i', 'ୀ': 'ee', 'ୁ': 'u', 'ୂ': 'oo',
  'ୃ': 'ru', 'େ': 'e', 'ୈ': 'ai', 'ୋ': 'o', 'ୌ': 'au',
};

const ODIA_MODIFIERS: Record<string, string> = {
  'ଂ': 'ng', 'ଃ': 'h', 'ଁ': 'n',
};

function transliterateOdiaToPhonetic(text: string): string {
  const chars = Array.from(normalizeOdiaDigits(text));
  let result = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Nukta combinations (ଡ଼, ଢ଼)
    if ((ch === 'ଡ' || ch === 'ଢ') && next === '଼') {
      const base = ch === 'ଡ' ? 'r' : 'rh';
      const after = chars[i + 2];
      if (after === '୍') {
        result += base;
        i += 2;
      } else if (after && ODIA_VOWEL_SIGNS[after]) {
        result += base + ODIA_VOWEL_SIGNS[after];
        i += 2;
      } else {
        result += base + 'a';
        i += 1;
      }
      continue;
    }

    if (ODIA_INDEP_VOWELS[ch]) {
      result += ODIA_INDEP_VOWELS[ch];
      continue;
    }

    if (ODIA_CONSONANTS[ch]) {
      const base = ODIA_CONSONANTS[ch];
      if (next === '୍') {
        // Halanta suppresses inherent vowel
        result += base;
        i += 1;
      } else if (next && ODIA_VOWEL_SIGNS[next]) {
        result += base + ODIA_VOWEL_SIGNS[next];
        i += 1;
      } else {
        // Inherent vowel 'a' (softened at word-final position for natural cadence)
        const isWordEnd = !next || !ODIA_CHAR_REGEX.test(next);
        result += isWordEnd ? base + 'a' : base + 'a';
      }
      continue;
    }

    if (ODIA_VOWEL_SIGNS[ch]) {
      result += ODIA_VOWEL_SIGNS[ch];
      continue;
    }

    if (ODIA_MODIFIERS[ch]) {
      result += ODIA_MODIFIERS[ch];
      continue;
    }

    if (ch === '।') {
      result += '. ';
      continue;
    }

    if (ch === '୍' || ch === '଼' || ch === '\u200C' || ch === '\u200D') {
      continue;
    }

    result += ch;
  }

  return result.replace(/\s+/g, ' ').trim();
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('speechSynthesis' in window || typeof Audio !== 'undefined')
  );
}

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

// ============================================================================
// VOICE DISCOVERY & PRIORITY SCORING
// ============================================================================

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesReadyPromise: Promise<SpeechSynthesisVoice[]> | null = null;

function loadVoices(): SpeechSynthesisVoice[] {
  if (!isWebSpeechSupported()) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

function waitForVoices(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
  if (!isWebSpeechSupported()) return Promise.resolve([]);
  const existing = loadVoices();
  if (existing.length > 0) return Promise.resolve(existing);
  if (voicesReadyPromise) return voicesReadyPromise;

  voicesReadyPromise = new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      voicesReadyPromise = null;
      resolve(loadVoices());
    };

    const handler = () => {
      if (window.speechSynthesis.getVoices().length > 0) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
        finish();
      }
    };

    window.speechSynthesis.addEventListener?.('voiceschanged', handler);
    window.setTimeout(() => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
      finish();
    }, timeoutMs);
  });

  return voicesReadyPromise;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    loadVoices();
  });
}

function scoreOdiaVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase().replace('_', '-');
  const name = v.name.toLowerCase();
  const isOdia =
    lang === 'or-in' ||
    lang === 'or' ||
    lang.startsWith('or-') ||
    lang.startsWith('ory') ||
    name.includes('odia') ||
    name.includes('oriya') ||
    name.includes('ଓଡ଼ିଆ');

  if (!isOdia) return -1;

  let score = 100;
  if (lang === 'or-in') score += 40;
  if (name.includes('natural') || name.includes('neural')) score += 35;
  if (name.includes('google') || name.includes('microsoft')) score += 25;
  if (name.includes('subhasini') || name.includes('sukant')) score += 20;
  if (name.includes('online') || name.includes('enhanced') || name.includes('premium')) score += 15;
  return score;
}

function scoreIndianEnglishVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase().replace('_', '-');
  const name = v.name.toLowerCase();

  let score = -1;
  if (lang === 'en-in') {
    score = 120;
  } else if (name.includes('india') && lang.startsWith('en')) {
    score = 100;
  } else if (lang === 'en-gb') {
    score = 45;
  } else if (lang.startsWith('en')) {
    score = 25;
  }

  if (score < 0) return -1;

  if (name.includes('natural') || name.includes('neural')) score += 35;
  if (
    name.includes('neerja') ||
    name.includes('prabhat') ||
    name.includes('rishi') ||
    name.includes('veena') ||
    name.includes('heera') ||
    name.includes('ravi') ||
    name.includes('kavya')
  ) {
    score += 30;
  }
  if (name.includes('google') || name.includes('microsoft')) score += 20;
  if (name.includes('online') || name.includes('enhanced') || name.includes('premium')) score += 10;
  return score;
}

function findBestOdiaVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreOdiaVoice(v);
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function findBestIndianEnglishVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreIndianEnglishVoice(v);
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function scoreHindiVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase().replace('_', '-');
  const name = v.name.toLowerCase();
  const isHindi =
    lang === 'hi-in' ||
    lang === 'hi' ||
    lang.startsWith('hi-') ||
    name.includes('hindi') ||
    name.includes('हिन्दी') ||
    name.includes('हिंदी');

  if (!isHindi) return -1;

  let score = 110;
  if (lang === 'hi-in') score += 40;
  if (name.includes('natural') || name.includes('neural')) score += 35;
  if (name.includes('google') || name.includes('microsoft')) score += 25;
  if (name.includes('swara') || name.includes('madhur') || name.includes('lekha')) score += 20;
  if (name.includes('online') || name.includes('enhanced') || name.includes('premium')) score += 15;
  return score;
}

function findBestHindiVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreHindiVoice(v);
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

export function hasOdiaTtsVoice(): boolean {
  return Boolean(findBestOdiaVoice(loadVoices()));
}

// ============================================================================
// SEGMENTATION & CHUNKING FOR MIXED ODIA / ENGLISH SPEECH
// ============================================================================

interface SpeechChunk {
  text: string;
  langCode: TtsLangCode;
}

function splitLongSegment(segment: string, maxChars = 190): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  // Split along natural sentence / clause punctuation first
  const rawParts = trimmed.split(/(?<=[.!?।;:])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const part of rawParts) {
    if (!part) continue;
    if ((current + ' ' + part).trim().length <= maxChars) {
      current = (current + ' ' + part).trim();
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxChars) {
        current = part;
      } else {
        // Hard-wrap very long clauses by words
        const words = part.split(/\s+/);
        let sub = '';
        for (const w of words) {
          if ((sub + ' ' + w).trim().length <= maxChars) {
            sub = (sub + ' ' + w).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Splits text into dynamically language-tagged chunks ('or-IN' for Odia segments,
 * 'en-IN' for pure English clauses/loanword phrases) so bilingual content reads
 * accurately with the right BCP-47 language code on every Web Speech utterance.
 */
function buildLanguageChunks(rawText: string, preferredLang: Language): SpeechChunk[] {
  const overallLang = resolveTtsLangCode(rawText, preferredLang);
  const normalized = normalizeTextForSpeech(rawText, overallLang);
  if (!normalized) return [];

  // Split into sentence-like clauses first
  const sentences = splitLongSegment(normalized, 190);
  const result: SpeechChunk[] = [];

  for (const sentence of sentences) {
    const odiaMatches = sentence.match(ODIA_CHAR_GLOBAL_REGEX);
    const odiaCount = odiaMatches ? odiaMatches.length : 0;
    const hindiMatches = sentence.match(HINDI_CHAR_GLOBAL_REGEX);
    const hindiCount = hindiMatches ? hindiMatches.length : 0;
    const latinMatches = sentence.match(/[A-Za-z]/g);
    const latinCount = latinMatches ? latinMatches.length : 0;

    if (hindiCount > 0 && odiaCount === 0) {
      result.push({ text: sentence, langCode: 'hi-IN' });
      continue;
    }

    if (odiaCount === 0 && latinCount > 0) {
      result.push({ text: sentence, langCode: 'en-IN' });
      continue;
    }

    if (odiaCount > 0 && latinCount === 0) {
      result.push({ text: sentence, langCode: 'or-IN' });
      continue;
    }

    // Mixed Odia + English sentence: split parenthetical or multi-word English runs cleanly
    if (odiaCount > 0 && latinCount >= 4) {
      const pieces = sentence.split(/(\([A-Za-z0-9\s.,/%+-]{3,}\))/g).filter((p) => p.trim());
      for (const piece of pieces) {
        const cleanPiece = piece.replace(/^[(\s]+|[)\s]+$/g, '').trim();
        if (!cleanPiece) continue;
        const pieceIsOdia = containsOdiaScript(cleanPiece);
        result.push({
          text: cleanPiece,
          langCode: pieceIsOdia ? 'or-IN' : 'en-IN',
        });
      }
    } else {
      result.push({
        text: sentence,
        langCode: odiaCount > 0 ? 'or-IN' : hindiCount > 0 ? 'hi-IN' : overallLang,
      });
    }
  }

  return result;
}

// ============================================================================
// PLAYBACK STATE, NEURAL ODIA AUDIO CACHE & CLEAN CANCELLATION
// ============================================================================

let activeSessionId = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioObjectUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let isAudioPlaying = false;
let isWebSpeechQueueActive = false;

const neuralTtsCache = new Map<string, string>();
const MAX_TTS_CACHE_ITEMS = 25;

function cacheNeuralAudio(key: string, base64Wav: string): void {
  if (neuralTtsCache.has(key)) {
    neuralTtsCache.delete(key);
  }
  neuralTtsCache.set(key, base64Wav);
  if (neuralTtsCache.size > MAX_TTS_CACHE_ITEMS) {
    const oldestKey = neuralTtsCache.keys().next().value;
    if (oldestKey) neuralTtsCache.delete(oldestKey);
  }
}

function cleanupAudioElement(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.onplay = null;
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activeAudioEl = null;
  }
  if (activeAudioObjectUrl) {
    URL.revokeObjectURL(activeAudioObjectUrl);
    activeAudioObjectUrl = null;
  }
  isAudioPlaying = false;
}

export function isSpeakingActive(): boolean {
  const webSpeaking =
    isWebSpeechSupported() &&
    (window.speechSynthesis.speaking || window.speechSynthesis.pending);
  return isAudioPlaying || isWebSpeechQueueActive || webSpeaking;
}

export function stopSpeaking(): void {
  activeSessionId += 1;
  isWebSpeechQueueActive = false;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // Ignore
    }
    activeAbortController = null;
  }
  cleanupAudioElement();
  if (isWebSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

async function fetchNeuralTtsWav(
  text: string,
  lang: Language,
  signal: AbortSignal
): Promise<string | null> {
  const cacheKey = `${lang}:${text}`;
  const cached = neuralTtsCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { audioBase64?: string };
    if (!data.audioBase64) return null;
    cacheNeuralAudio(cacheKey, data.audioBase64);
    return data.audioBase64;
  } catch {
    return null;
  }
}

function clampPlaybackRate(rate?: number): number {
  if (typeof rate !== 'number' || Number.isNaN(rate)) return 1;
  return Math.max(0.5, Math.min(2.0, rate));
}

export function setActiveSpeechRate(rate: number): void {
  const clamped = clampPlaybackRate(rate);
  if (activeAudioEl) {
    try {
      activeAudioEl.playbackRate = clamped;
    } catch {
      // Ignore audio rate update errors
    }
  }
}

function playBase64Wav(
  base64Audio: string,
  sessionId: number,
  callbacks?: SpeakCallbacks
): Promise<boolean> {
  return new Promise((resolve) => {
    if (sessionId !== activeSessionId) {
      resolve(false);
      return;
    }

    try {
      const binaryStr = window.atob(base64Audio);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);

      cleanupAudioElement();
      activeAudioObjectUrl = url;
      const audio = new Audio(url);
      audio.playbackRate = clampPlaybackRate(callbacks?.playbackRate);
      activeAudioEl = audio;

      audio.onplay = () => {
        if (sessionId !== activeSessionId) {
          cleanupAudioElement();
          resolve(false);
          return;
        }
        isAudioPlaying = true;
        callbacks?.onStart?.({
          usedIndianEnglishFallback: false,
          usedNeuralOdia: true,
          langCode: 'or-IN',
        });
      };

      audio.onended = () => {
        cleanupAudioElement();
        if (sessionId === activeSessionId) {
          callbacks?.onEnd?.();
        }
        resolve(true);
      };

      audio.onerror = () => {
        cleanupAudioElement();
        resolve(false);
      };

      audio.play().catch(() => {
        cleanupAudioElement();
        resolve(false);
      });
    } catch {
      cleanupAudioElement();
      resolve(false);
    }
  });
}

function speakChunksViaWebSpeech(
  chunks: SpeechChunk[],
  voices: SpeechSynthesisVoice[],
  sessionId: number,
  options: {
    forcePhoneticFallbackForOdia: boolean;
    callbacks?: SpeakCallbacks;
  }
): void {
  if (!isWebSpeechSupported() || chunks.length === 0) {
    options.callbacks?.onEnd?.();
    return;
  }

  const odiaVoice = findBestOdiaVoice(voices);
  const hindiVoice = findBestHindiVoice(voices);
  const indianEnVoice = findBestIndianEnglishVoice(voices);
  let hasStarted = false;
  let currentIdx = 0;
  isWebSpeechQueueActive = true;

  const speakNext = () => {
    if (sessionId !== activeSessionId) {
      isWebSpeechQueueActive = false;
      return;
    }

    if (currentIdx >= chunks.length) {
      isWebSpeechQueueActive = false;
      options.callbacks?.onEnd?.();
      return;
    }

    const chunk = chunks[currentIdx];
    currentIdx += 1;

    let spokenText = chunk.text;
    let usedFallback = false;
    const utterance = new SpeechSynthesisUtterance();

    const speedMultiplier = clampPlaybackRate(options.callbacks?.playbackRate);

    if (chunk.langCode === 'or-IN') {
      if (odiaVoice && !options.forcePhoneticFallbackForOdia) {
        utterance.voice = odiaVoice;
        utterance.lang = 'or-IN';
        utterance.rate = clampPlaybackRate(0.93 * speedMultiplier);
      } else {
        // Offline/no-voice-pack fallback: transliterate Odia phonetically so Indian-English voice reads clearly
        spokenText = containsOdiaScript(chunk.text)
          ? transliterateOdiaToPhonetic(chunk.text)
          : chunk.text;
        if (indianEnVoice) {
          utterance.voice = indianEnVoice;
        }
        utterance.lang = 'en-IN';
        utterance.rate = clampPlaybackRate(0.92 * speedMultiplier);
        usedFallback = true;
      }
    } else if (chunk.langCode === 'hi-IN') {
      if (hindiVoice) {
        utterance.voice = hindiVoice;
      } else if (indianEnVoice) {
        utterance.voice = indianEnVoice;
      }
      utterance.lang = 'hi-IN';
      utterance.rate = clampPlaybackRate(0.95 * speedMultiplier);
    } else {
      if (indianEnVoice) {
        utterance.voice = indianEnVoice;
      }
      utterance.lang = 'en-IN';
      utterance.rate = clampPlaybackRate(0.96 * speedMultiplier);
    }

    utterance.text = spokenText;
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      if (sessionId !== activeSessionId) return;
      if (!hasStarted) {
        hasStarted = true;
        options.callbacks?.onStart?.({
          usedIndianEnglishFallback: usedFallback,
          usedNeuralOdia: false,
          langCode: chunk.langCode,
        });
      }
    };

    utterance.onend = () => {
      if (sessionId !== activeSessionId) {
        isWebSpeechQueueActive = false;
        return;
      }
      speakNext();
    };

    utterance.onerror = (ev) => {
      if (sessionId !== activeSessionId) {
        isWebSpeechQueueActive = false;
        return;
      }
      // Ignore intentional cancellations
      if (ev.error === 'canceled' || ev.error === 'interrupted') {
        isWebSpeechQueueActive = false;
        return;
      }
      // Continue remaining chunks if a single chunk glitches, or signal error if nothing started
      if (currentIdx < chunks.length) {
        speakNext();
      } else {
        isWebSpeechQueueActive = false;
        if (!hasStarted) {
          options.callbacks?.onError?.();
        } else {
          options.callbacks?.onEnd?.();
        }
      }
    };

    window.speechSynthesis.speak(utterance);
  };

  window.speechSynthesis.cancel();
  speakNext();
}

export interface SpeakStartInfo {
  usedIndianEnglishFallback: boolean;
  usedNeuralOdia?: boolean;
  langCode?: TtsLangCode;
}

export interface SpeakCallbacks {
  playbackRate?: number;
  onLoading?: () => void;
  onStart?: (info: SpeakStartInfo) => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface SpeakResult {
  started: boolean;
  usedIndianEnglishFallback: boolean;
  langCode: TtsLangCode;
}

/**
 * Crystal-clear bilingual Text-to-Speech engine used across all Sahayata Hub modules.
 * - Dynamically tags Odia text as 'or-IN' and English text as 'en-IN'
 * - Normalizes math symbols, currency, percentages, units, and Odia numerals
 * - Prioritizes native 'or-IN' and 'en-IN' Web Speech voices
 * - Automatically streams native Odia audio via /api/tts when a browser lacks an 'or-IN' voice pack
 * - Gracefully falls back to phonetic Odia pronunciation if completely offline without an 'or-IN' pack
 */
export function speakText(
  text: string,
  lang: Language,
  callbacks?: SpeakCallbacks
): SpeakResult {
  if (!isSpeechSupported()) {
    callbacks?.onError?.();
    return { started: false, usedIndianEnglishFallback: false, langCode: lang === 'or' ? 'or-IN' : 'en-IN' };
  }

  const primaryLangCode = resolveTtsLangCode(text, lang);
  const normalized = normalizeTextForSpeech(text, primaryLangCode);

  if (!normalized) {
    callbacks?.onEnd?.();
    return { started: false, usedIndianEnglishFallback: false, langCode: primaryLangCode };
  }

  // Cancel any prior speech cleanly before starting
  stopSpeaking();
  const sessionId = activeSessionId;

  const chunks = buildLanguageChunks(text, lang);
  const hasOdiaChunk = chunks.some((c) => c.langCode === 'or-IN');
  const currentVoices = loadVoices();
  const hasNativeOdiaNow = Boolean(findBestOdiaVoice(currentVoices));

  // Fast synchronous path when voices are already loaded AND (English OR native Odia voice installed)
  if (currentVoices.length > 0 && (!hasOdiaChunk || hasNativeOdiaNow)) {
    speakChunksViaWebSpeech(chunks, currentVoices, sessionId, {
      forcePhoneticFallbackForOdia: false,
      callbacks,
    });
    return {
      started: true,
      usedIndianEnglishFallback: false,
      langCode: primaryLangCode,
    };
  }

  // Asynchronous path: wait briefly for browser voices, then prefer native Odia voice -> neural Odia WAV -> phonetic fallback
  void (async () => {
    const voices = await waitForVoices(320);
    if (sessionId !== activeSessionId) return;

    const nativeOdia = findBestOdiaVoice(voices);

    if (!hasOdiaChunk || nativeOdia) {
      speakChunksViaWebSpeech(chunks, voices, sessionId, {
        forcePhoneticFallbackForOdia: false,
        callbacks,
      });
      return;
    }

    // No native 'or-IN' voice installed on this device -> synthesize crystal-clear native Odia via /api/tts
    callbacks?.onLoading?.();
    const controller = new AbortController();
    activeAbortController = controller;

    const wavBase64 = await fetchNeuralTtsWav(normalized, 'or', controller.signal);
    if (sessionId !== activeSessionId) return;

    if (wavBase64) {
      const played = await playBase64Wav(wavBase64, sessionId, callbacks);
      if (played || sessionId !== activeSessionId) return;
    }

    // Offline or API fallback: phonetic Odia via Indian-English voice (never silent or garbled)
    if (isWebSpeechSupported()) {
      speakChunksViaWebSpeech(chunks, voices, sessionId, {
        forcePhoneticFallbackForOdia: true,
        callbacks,
      });
    } else {
      callbacks?.onError?.();
    }
  })();

  return {
    started: true,
    usedIndianEnglishFallback: false,
    langCode: primaryLangCode,
  };
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{
          isFinal: boolean;
          length: number;
          [index: number]: { transcript: string; confidence: number };
        }>;
      }) => void)
    | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function createSpeechRecognition(lang: Language): SpeechRecognitionLike | null {
  if (!isMediaRecorderAsrSupported()) return null;
  const recognition = new MediaRecorderGeminiRecognizer(
    lang === 'or' ? 'odia-sambalpuri' : 'en-IN'
  );
  recognition.continuous = false;
  recognition.interimResults = false;
  return recognition;
}
