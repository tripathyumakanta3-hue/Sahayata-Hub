import { Type } from '@google/genai';
import {
  generateContentWithFallback,
  getAiClient,
  stripDataUrlPrefix,
} from './gemini.ts';

// ============================================================================
// ODIA & SAMBALPURI (KOSLI) PHONETIC & LEXICAL GLOSSARY
// Used to prime ASR acoustics, detect Western Odisha dialect markers, and
// normalize Sambalpuri expressions into Standard Odia for reliable LLM parsing.
// ============================================================================
export interface DialectGlossaryEntry {
  sambalpuri: string;
  odia: string;
  romanized: string[];
  meaningEn: string;
}

export const ODIA_SAMBALPURI_LEXICON: DialectGlossaryEntry[] = [
  { sambalpuri: 'ଜୁହାର', odia: 'ନମସ୍କାର', romanized: ['juhar', 'johar'], meaningEn: 'greeting / namaskar' },
  { sambalpuri: 'କାଣା', odia: 'କଣ', romanized: ['kana', 'kaana', 'kaen'], meaningEn: 'what' },
  { sambalpuri: 'କେନ୍ତା', odia: 'କେମିତି', romanized: ['kenta', 'kenta achu', 'kenta acha'], meaningEn: 'how' },
  { sambalpuri: 'କେନେ', odia: 'କେଉଁଠି', romanized: ['kene', 'kenthane'], meaningEn: 'where' },
  { sambalpuri: 'କେତେବେଲେ', odia: 'କେତେବେଳେ', romanized: ['ketebele', 'ketebela'], meaningEn: 'when' },
  { sambalpuri: 'କାଏଁଯେ', odia: 'କାହିଁକି', romanized: ['kaenje', 'kainje'], meaningEn: 'why' },
  { sambalpuri: 'ମୁଇଁ', odia: 'ମୁଁ', romanized: ['muin', 'mui'], meaningEn: 'I' },
  { sambalpuri: 'ତୁଇ', odia: 'ତୁମେ', romanized: ['tui'], meaningEn: 'you' },
  { sambalpuri: 'ମୋର୍', odia: 'ମୋର', romanized: ['mor'], meaningEn: 'my' },
  { sambalpuri: 'ତୁମର୍', odia: 'ତୁମର', romanized: ['tumar', 'tor'], meaningEn: 'your' },
  { sambalpuri: 'ଆମର୍', odia: 'ଆମର', romanized: ['amar'], meaningEn: 'our' },
  { sambalpuri: 'ଅଛେ', odia: 'ଅଛି', romanized: ['ache', 'achhe'], meaningEn: 'is / exists' },
  { sambalpuri: 'ନାଇଁ', odia: 'ନାହିଁ', romanized: ['nain', 'naina', 'nai'], meaningEn: 'no / not' },
  { sambalpuri: 'ହେବା', odia: 'ହେବ', romanized: ['heba', 'hesi', 'heuchhe'], meaningEn: 'will be / becomes' },
  { sambalpuri: 'କରିଦେ', odia: 'କରିଦିଅ', romanized: ['karide', 'karidia', 'kara'], meaningEn: 'please do' },
  { sambalpuri: 'କହିଦେ', odia: 'କହିଦିଅ', romanized: ['kahide', 'kahidia', 'bata'], meaningEn: 'please tell' },
  { sambalpuri: 'ଖୋଲିଦେ', odia: 'ଖୋଲିଦିଅ', romanized: ['kholide', 'khola'], meaningEn: 'please open' },
  { sambalpuri: 'ଦେଇଦେ', odia: 'ଦେଇଦିଅ', romanized: ['deide', 'deidia'], meaningEn: 'please give' },
  { sambalpuri: 'ପାଏନ୍', odia: 'ପାଣି', romanized: ['paen', 'pani'], meaningEn: 'water' },
  { sambalpuri: 'ଖେତ୍', odia: 'ଜମି', romanized: ['khet', 'jami', 'bhui'], meaningEn: 'farm land / field' },
  { sambalpuri: 'ଧାନ୍', odia: 'ଧାନ', romanized: ['dhan', 'dhaan'], meaningEn: 'paddy / rice crop' },
  { sambalpuri: 'ଏକର୍', odia: 'ଏକର', romanized: ['ekar', 'ekor'], meaningEn: 'acre' },
  { sambalpuri: 'ଡିସିମିଲ୍', odia: 'ଡିସିମିଲ୍', romanized: ['disimil', 'decimal'], meaningEn: 'decimal land unit' },
  { sambalpuri: 'ଦାମ୍', odia: 'ଦର', romanized: ['dam', 'dar', 'bhao'], meaningEn: 'price / rate' },
  { sambalpuri: 'ସାର୍', odia: 'ସାର', romanized: ['sar', 'sara'], meaningEn: 'fertilizer' },
  { sambalpuri: 'ବଛର୍', odia: 'ବର୍ଷ', romanized: ['bachhar', 'barsha'], meaningEn: 'year' },
  { sambalpuri: 'ସୁଧ୍', odia: 'ସୁଧ', romanized: ['sudh', 'sudha', 'sudhe'], meaningEn: 'interest' },
  { sambalpuri: 'ଟଙ୍କାର୍', odia: 'ଟଙ୍କାର', romanized: ['tankar', 'tanka', 'taka'], meaningEn: 'rupees' },
  { sambalpuri: 'ଟୁକେଲ୍', odia: 'ଝିଅ', romanized: ['tukel'], meaningEn: 'girl / daughter' },
  { sambalpuri: 'ପିଲା', odia: 'ପିଲା', romanized: ['pila', 'chhua'], meaningEn: 'child / student' },
  { sambalpuri: 'ରୋଗ୍', odia: 'ରୋଗ', romanized: ['rog', 'roga', 'poka'], meaningEn: 'disease / pest' },
  { sambalpuri: 'ଦରଖାସ୍ତ', odia: 'ଦରଖାସ୍ତ', romanized: ['darkhasta', 'darkhast', 'chhuti'], meaningEn: 'application / leave' },
  { sambalpuri: 'ଆଉ', odia: 'ଏବଂ', romanized: ['aau', 'au'], meaningEn: 'and / also' },
  { sambalpuri: 'ଠିକ୍ ଅଛେ', odia: 'ଠିକ୍ ଅଛି', romanized: ['thik ache', 'thik achhe'], meaningEn: 'okay / fine' },
];

// Additional Romanized Odia cues so Latin-typed or mis-transcribed Odia is never treated as English/Hindi
const ROMANIZED_ODIA_CUES = [
  'namaskar',
  'juhar',
  'kete',
  'kemiti',
  'kenta',
  'kana',
  'kene',
  'kouthi',
  'tanka',
  'tankar',
  'dhan',
  'mandi',
  'jami',
  'ekar',
  'disimil',
  'sudha',
  'sudhe',
  'barsha',
  'bachhar',
  'darkhasta',
  'chhuti',
  'hisab',
  'bujha',
  'kuhantu',
  'kuha',
  'kahide',
  'karide',
  'heba',
  'heuchi',
  'achhi',
  'ache',
  'nain',
  'nahi',
  'subarnapur',
  'sambalpur',
  'bargarh',
  'balangir',
  'kalahandi',
  'odisha',
  'odia',
  'sambalpuri',
  'krushi',
  'fasal',
  'paen',
  'sara',
  'yuria',
  'khola',
  'kholide',
  'pradhanashikshaka',
  'muin',
  'mor',
  'tumar',
];

export type DetectedDialectCode =
  | 'sambalpuri'
  | 'odia'
  | 'odia_english_mixed'
  | 'english'
  | 'hindi'
  | 'other';

export interface GlossaryMatch {
  sambalpuri: string;
  odia: string;
}

export interface DialectAnalysisResult {
  isOdiaScript: boolean;
  isSambalpuriLexical: boolean;
  isRomanizedOdiaOrSambalpuri: boolean;
  hasDevanagariOrBengali: boolean;
  matchedTerms: GlossaryMatch[];
  suggestedDialect: DetectedDialectCode;
  suggestedLangCode: string;
}

export interface OdiaSambalpuriAsrResult {
  transcript: string;
  rawTranscript: string;
  normalizedOdia: string;
  detectedDialect: DetectedDialectCode;
  detectedLanguage: string;
  confidence: number;
  glossaryMatches: GlossaryMatch[];
  scriptCorrected: boolean;
  asrEngine: 'odia-sambalpuri-tuned-v1';
}

export function isOdiaFamilyPreference(lang?: string): boolean {
  if (!lang) return false;
  const normalized = lang.toLowerCase();
  return (
    normalized === 'odia-sambalpuri' ||
    normalized === 'or-in' ||
    normalized === 'or' ||
    normalized === 'sbp-in' ||
    normalized === 'sbp'
  );
}

export function containsNonOdiaIndicDrift(text: string): boolean {
  // Exclude shared Indic sentence punctuation U+0964 (।) and U+0965 (॥), which are standard in Odia Unicode
  return /[\u0900-\u0963\u0966-\u097F\u0980-\u09FF]/.test(text);
}

export function detectOdiaOrSambalpuriDialect(text: string): DialectAnalysisResult {
  const clean = (text || '').trim();
  const lower = clean.toLowerCase();
  const isOdiaScript = /[\u0B00-\u0B7F]/.test(clean);
  const hasDevanagariOrBengali = containsNonOdiaIndicDrift(clean);
  const hasLatinWords = /[a-zA-Z]{3,}/.test(clean);

  const matchedTerms: GlossaryMatch[] = [];
  const seen = new Set<string>();

  for (const entry of ODIA_SAMBALPURI_LEXICON) {
    // Only treat distinctive Sambalpuri words (where sambalpuri !== odia, plus key Western Odisha markers)
    const isDistinctive =
      entry.sambalpuri !== entry.odia ||
      entry.sambalpuri === 'ଜୁହାର' ||
      entry.sambalpuri === 'ଆଉ';

    const odiaScriptHit = clean.includes(entry.sambalpuri);
    const romanHit = entry.romanized.some((rom) =>
      new RegExp(`(^|[^a-z])${rom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(lower)
    );

    if ((odiaScriptHit || romanHit) && isDistinctive && !seen.has(entry.sambalpuri)) {
      seen.add(entry.sambalpuri);
      matchedTerms.push({ sambalpuri: entry.sambalpuri, odia: entry.odia });
    }
  }

  let romanCueCount = 0;
  for (const cue of ROMANIZED_ODIA_CUES) {
    if (new RegExp(`(^|[^a-z])${cue}([^a-z]|$)`, 'i').test(lower)) {
      romanCueCount += 1;
    }
  }

  const isSambalpuriLexical = matchedTerms.length > 0;
  const isRomanizedOdiaOrSambalpuri = !isOdiaScript && !hasDevanagariOrBengali && romanCueCount >= 2;

  let suggestedDialect: DetectedDialectCode = 'english';
  let suggestedLangCode = 'en-IN';

  if (isSambalpuriLexical && (isOdiaScript || isRomanizedOdiaOrSambalpuri)) {
    suggestedDialect = 'sambalpuri';
    suggestedLangCode = 'sbp-IN';
  } else if (isOdiaScript) {
    suggestedDialect = hasLatinWords ? 'odia_english_mixed' : 'odia';
    suggestedLangCode = 'or-IN';
  } else if (isRomanizedOdiaOrSambalpuri) {
    suggestedDialect = matchedTerms.length > 0 ? 'sambalpuri' : 'odia';
    suggestedLangCode = matchedTerms.length > 0 ? 'sbp-IN' : 'or-IN';
  } else if (/[\u0900-\u0963\u0966-\u097F]/.test(clean)) {
    suggestedDialect = 'hindi';
    suggestedLangCode = 'hi-IN';
  } else if (/[\u0980-\u09FF\u0C00-\u0C7F\u0B80-\u0BFF]/.test(clean)) {
    suggestedDialect = 'other';
    if (/[\u0980-\u09FF]/.test(clean)) suggestedLangCode = 'bn-IN';
    else if (/[\u0C00-\u0C7F]/.test(clean)) suggestedLangCode = 'te-IN';
    else if (/[\u0B80-\u0BFF]/.test(clean)) suggestedLangCode = 'ta-IN';
  }

  return {
    isOdiaScript,
    isSambalpuriLexical,
    isRomanizedOdiaOrSambalpuri,
    hasDevanagariOrBengali,
    matchedTerms,
    suggestedDialect,
    suggestedLangCode,
  };
}

// ============================================================================
// TWO-STAGE ODIA & SAMBALPURI TUNED ASR ENGINE
// Stage 1: Acoustic-phonetic transcription tuned for Odisha speech (gemini-3.5-transcribe)
// Stage 2: Odia/Sambalpuri dialect normalizer & script-drift corrector
// ============================================================================
const EXPLICIT_NON_ODIA_LABELS: Record<string, { name: string; script: string }> = {
  'en-IN': { name: 'Indian English', script: 'Latin script' },
  'hi-IN': { name: 'Hindi', script: 'Devanagari script' },
  'bn-IN': { name: 'Bengali', script: 'Bengali script' },
  'te-IN': { name: 'Telugu', script: 'Telugu script' },
  'ta-IN': { name: 'Tamil', script: 'Tamil script' },
};

const ASR_NORMALIZATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    rawTranscript: {
      type: Type.STRING,
      description:
        'Clean verbatim transcript of what was spoken. If Odia or Sambalpuri (Kosli), MUST be strictly in Odia Unicode script (ଓଡ଼ିଆ, U+0B00-U+0B7F) preserving authentic Sambalpuri phrasing (e.g. ଜୁହାର, କାଣା, କେନ୍ତା, ମୋର୍, ହେବା). Never emit Devanagari or Bengali characters for Odia/Sambalpuri words.',
    },
    normalizedOdia: {
      type: Type.STRING,
      description:
        'Clean Standard Odia Unicode text expressing the exact same meaning, numbers, units, and names so downstream tools can parse it accurately. If the speaker spoke pure English/Hindi/Bengali/Telugu/Tamil (non-Odia), keep it identical to rawTranscript.',
    },
    detectedDialect: {
      type: Type.STRING,
      enum: ['sambalpuri', 'odia', 'odia_english_mixed', 'english', 'hindi', 'other'],
    },
    detectedLanguage: {
      type: Type.STRING,
      enum: ['sbp-IN', 'or-IN', 'en-IN', 'hi-IN', 'bn-IN', 'te-IN', 'ta-IN'],
    },
    confidence: {
      type: Type.NUMBER,
      description: 'Confidence score between 0.0 and 1.0.',
    },
    glossaryMatches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sambalpuri: { type: Type.STRING },
          odia: { type: Type.STRING },
        },
        required: ['sambalpuri', 'odia'],
      },
      description: 'Any Sambalpuri/Kosli dialect words detected and their Standard Odia equivalents.',
    },
  },
  required: [
    'rawTranscript',
    'normalizedOdia',
    'detectedDialect',
    'detectedLanguage',
    'confidence',
    'glossaryMatches',
  ],
};

function buildAcousticAsrPrompt(preferredLanguage: string): string {
  const nonOdia = EXPLICIT_NON_ODIA_LABELS[preferredLanguage];
  if (nonOdia) {
    return (
      `You are an accurate multilingual Indian Automatic Speech Recognition (ASR) engine. ` +
      `The speaker has selected ${nonOdia.name} (${preferredLanguage}). ` +
      `Transcribe the spoken audio verbatim in ${nonOdia.script}. ` +
      `If the speaker actually speaks Odia or Sambalpuri (Western Odisha dialect), transcribe strictly in Odia Unicode script (ଓଡ଼ିଆ) — never misclassify Odia/Sambalpuri as Hindi or Bengali. ` +
      `Preserve exact numbers, currency amounts, crop names, district names, and units. Return ONLY the verbatim transcript.`
    );
  }

  const dialectFocus =
    preferredLanguage === 'sbp-IN'
      ? 'Sambalpuri / Kosli (Western Odisha dialect of Odia)'
      : preferredLanguage === 'or-IN'
        ? 'Standard Odia (ଓଡ଼ିଆ)'
        : 'Odia (ଓଡ଼ିଆ) and Sambalpuri / Kosli (ସମ୍ବଲପୁରୀ — Western Odisha dialect)';

  const anchorWords = ODIA_SAMBALPURI_LEXICON.slice(0, 28)
    .map((e) => `${e.sambalpuri} (${e.odia})`)
    .join(', ');

  return (
    `You are a specialized Automatic Speech Recognition (ASR) engine specifically tuned for ${dialectFocus} spoken across Odisha (Sambalpur, Subarnapur/Sonepur, Bargarh, Balangir, Kalahandi, Cuttack, Bhubaneswar, Puri, Koraput).\n` +
    `ACOUSTIC & SCRIPT RULES (CRITICAL):\n` +
    `1. Prioritize Odia and Sambalpuri phonology: listen carefully for retroflex ଳ/ଡ଼/ଢ଼, rounded vowel quality, and Western Odisha Sambalpuri endings (-ବା, -ସି, -ଅଛେ, -ନାଇଁ, -ମୋର୍, -ତୁମର୍).\n` +
    `2. NEVER misidentify Odia or Sambalpuri speech as Hindi (Devanagari), Bengali, Assamese, or garbled phonetic English!\n` +
    `3. Write ALL Odia and Sambalpuri spoken words strictly in Odia Unicode script (ଓଡ଼ିଆ, U+0B00–U+0B7F). Keep well-known English acronyms/terms (FD, RD, BMI, SIP, NPK, DAP, PM-KISAN, WhatsApp) intact if spoken in code-mixed Odia-English.\n` +
    `4. Common Odia & Sambalpuri acoustic anchors to recognize accurately: ${anchorWords}, ସୁବର୍ଣ୍ଣପୁର, ସମ୍ବଲପୁର, ବରଗଡ଼, ବଲାଙ୍ଗୀର, କଟକ, ଭୁବନେଶ୍ୱର, ମଣ୍ଡି, କ୍ୱିଣ୍ଟାଲ୍, ଆୟକର, ୟୁରିଆ, ପଟାସ୍, ପ୍ରଧାନଶିକ୍ଷକ.\n` +
    `5. Only use Latin/Devanagari/other scripts if the speaker is unmistakably speaking pure English, pure Hindi, or another non-Odia language.\n` +
    `Return ONLY the clean verbatim transcript with zero extra explanation.`
  );
}

function cleanAsrNoisePlaceholders(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  // Strip pure bracketed silence/noise tags emitted by speech models on quiet clips
  const stripped = trimmed
    .replace(/^(\[?(silence|inaudible|no speech|background noise|music|applause|blank_audio)\]?|\.{2,}|\s)+$/gi, '')
    .trim();
  return stripped;
}

function normalizeGeminiAudioMime(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-m4a' || base === 'audio/m4a' || base === 'video/mp4') return 'audio/mp4';
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'audio/oga' || base === 'application/ogg') return 'audio/ogg';
  if (base === 'audio/x-wav') return 'audio/wav';
  if (
    base === 'audio/webm' ||
    base === 'audio/mp4' ||
    base === 'audio/ogg' ||
    base === 'audio/wav' ||
    base === 'audio/aac' ||
    base === 'audio/mpeg' ||
    base === 'audio/flac'
  ) {
    return base;
  }
  return 'audio/webm';
}

export async function transcribeOdiaSambalpuriAudio(params: {
  audioBase64: string;
  mimeType?: string;
  preferredLanguage?: string;
  browserTranscriptHint?: string;
}): Promise<OdiaSambalpuriAsrResult> {
  const {
    audioBase64,
    mimeType = 'audio/webm',
    preferredLanguage = 'odia-sambalpuri',
    browserTranscriptHint = '',
  } = params;

  const stripped = audioBase64.includes(';base64,')
    ? stripDataUrlPrefix(audioBase64)
    : { mimeType, data: audioBase64 };
  const cleanMime = normalizeGeminiAudioMime(stripped.mimeType || mimeType || 'audio/webm');

  const acousticPrompt = buildAcousticAsrPrompt(preferredLanguage);
  const ai = getAiClient();
  let stage1Transcript = '';

  // Stage 1A: Primary Gemini multimodal audio transcription (gemini-3.5-transcribe with inlineData)
  try {
    const resp = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: stripped.data,
            },
          },
          { text: acousticPrompt },
        ],
      },
    });
    stage1Transcript = cleanAsrNoisePlaceholders(resp.text || '');
  } catch (err) {
    console.warn('[OdiaSambalpuriASR] gemini-3.5-transcribe fallback triggered:', err instanceof Error ? err.message : err);
    stage1Transcript = '';
  }

  // Stage 1B: Direct Gemini multimodal generateContent with inlineData fallback (handles quiet/short Android WebView WebM/MP4/OGG clips across Odia, Sambalpuri, Hindi & English)
  if (!stage1Transcript) {
    try {
      const multimodalResp = await generateContentWithFallback(
        {
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: stripped.data,
                },
              },
              {
                text:
                  acousticPrompt +
                  '\nCarefully listen to the entire audio recording—even if the speaker’s voice is soft, brief, or recorded on a mobile microphone—and transcribe every spoken word accurately in its native script (Odia Unicode script for Odia/Sambalpuri, Devanagari for Hindi, Latin for English). Do not reject quiet speech. Only return an empty string if there is truly zero human voice in the clip.',
              },
            ],
          },
        },
        ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.6-flash']
      );
      stage1Transcript = cleanAsrNoisePlaceholders(multimodalResp.text || '');
    } catch (err) {
      console.error('[OdiaSambalpuriASR] Multimodal fallback failed:', err instanceof Error ? err.message : err);
      stage1Transcript = '';
    }
  }

  // Stage 1C: Fall back to optional hint if provided
  if (!stage1Transcript && browserTranscriptHint.trim()) {
    stage1Transcript = browserTranscriptHint.trim();
  }

  if (!stage1Transcript) {
    return {
      transcript: '',
      rawTranscript: '',
      normalizedOdia: '',
      detectedDialect: isOdiaFamilyPreference(preferredLanguage) ? 'odia' : 'english',
      detectedLanguage:
        preferredLanguage === 'sbp-IN'
          ? 'sbp-IN'
          : isOdiaFamilyPreference(preferredLanguage)
            ? 'or-IN'
            : preferredLanguage === 'auto'
              ? 'or-IN'
              : preferredLanguage,
      confidence: 0,
      glossaryMatches: [],
      scriptCorrected: false,
      asrEngine: 'odia-sambalpuri-tuned-v1',
    };
  }

  const localAnalysis = detectOdiaOrSambalpuriDialect(stage1Transcript);
  const odiaPriority =
    isOdiaFamilyPreference(preferredLanguage) ||
    preferredLanguage === 'auto' ||
    localAnalysis.isOdiaScript ||
    localAnalysis.isSambalpuriLexical ||
    localAnalysis.isRomanizedOdiaOrSambalpuri;

  // Fast path: if user explicitly chose a non-Odia language (e.g. en-IN, hi-IN) and transcript has zero Odia/Sambalpuri cues
  if (!odiaPriority && EXPLICIT_NON_ODIA_LABELS[preferredLanguage]) {
    return {
      transcript: stage1Transcript,
      rawTranscript: stage1Transcript,
      normalizedOdia: stage1Transcript,
      detectedDialect: preferredLanguage === 'hi-IN' ? 'hindi' : preferredLanguage === 'en-IN' ? 'english' : 'other',
      detectedLanguage: preferredLanguage,
      confidence: 0.92,
      glossaryMatches: [],
      scriptCorrected: false,
      asrEngine: 'odia-sambalpuri-tuned-v1',
    };
  }

  // Stage 2: Odia & Sambalpuri Dialect Parser + Script-Drift Corrector
  // Ensures any accidental Devanagari/Bengali/Romanized bleed from Odia/Sambalpuri audio is converted to pure Odia Unicode
  // and extracts a clean Standard Odia normalized form for 100% reliable downstream LLM & tool parsing.
  const lexiconSummary = ODIA_SAMBALPURI_LEXICON.map((e) => `${e.sambalpuri}→${e.odia}`).join(', ');
  const postProcessPrompt =
    `You are an Odia & Sambalpuri (Kosli) ASR post-processor and script-integrity verifier.\n` +
    `Input ASR transcript: """${stage1Transcript}"""\n` +
    `User selected ASR mode: "${preferredLanguage}"\n` +
    `Sambalpuri→Standard Odia reference: ${lexiconSummary}\n\n` +
    `TASKS:\n` +
    `1. Determine whether the spoken utterance is Sambalpuri/Kosli, Standard Odia, Odia-English code-mixed, or genuinely a non-Odia language.\n` +
    `2. SCRIPT DRIFT CORRECTION (CRITICAL): If the user selected an Odia/Sambalpuri mode ("odia-sambalpuri", "or-IN", "sbp-IN") OR the words are phonetically Odia/Sambalpuri that were accidentally transcribed in Devanagari (Hindi), Bengali, or Romanized Latin (e.g. "जुहार मोर दो एकड़", "juhar mor 2 ekar jami kete disimil heba"), convert rawTranscript strictly into authentic Odia Unicode script (ଓଡ଼ିଆ, U+0B00–U+0B7F) preserving Sambalpuri phrasing!\n` +
    `3. Produce normalizedOdia in clean Standard Odia Unicode script (resolving Sambalpuri words like କାଣା→କ'ଣ, କେନ୍ତା→କେମିତି, କେନେ→କେଉଁଠି, ମୋର୍→ମୋର, ହେବା→ହେବ, ଅଛେ→ଅଛି, ନାଇଁ→ନାହିଁ, ବଛର୍→ବର୍ଷ, ଖେତ୍→ଜମି) while preserving ALL numbers, percentages, rupee amounts, units, crops, and proper names verbatim.\n` +
    `4. Only keep English/Hindi/Bengali/Telugu/Tamil as-is if the utterance is unmistakably pure non-Odia speech with zero Odia/Sambalpuri words.\n` +
    `Return strictly valid JSON matching the schema.`;

  try {
    const normResp = await generateContentWithFallback(
      {
        contents: postProcessPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: ASR_NORMALIZATION_SCHEMA,
        },
      },
      ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.6-flash']
    );

    const parsed = JSON.parse((normResp.text || '{}').trim()) as Partial<OdiaSambalpuriAsrResult>;
    const rawTranscript = (parsed.rawTranscript || stage1Transcript).trim();
    const normalizedOdia = (parsed.normalizedOdia || rawTranscript).trim();
    const postAnalysis = detectOdiaOrSambalpuriDialect(rawTranscript);

    const detectedDialect: DetectedDialectCode =
      parsed.detectedDialect ||
      (postAnalysis.isSambalpuriLexical ? 'sambalpuri' : postAnalysis.suggestedDialect);

    const detectedLanguage =
      parsed.detectedLanguage ||
      (detectedDialect === 'sambalpuri'
        ? 'sbp-IN'
        : detectedDialect === 'odia' || detectedDialect === 'odia_english_mixed'
          ? 'or-IN'
          : postAnalysis.suggestedLangCode);

    // Merge LLM-detected glossary matches with deterministic matches
    const mergedMatches: GlossaryMatch[] = [];
    const seenKeys = new Set<string>();
    for (const m of [...(parsed.glossaryMatches || []), ...postAnalysis.matchedTerms]) {
      if (m?.sambalpuri && m?.odia && !seenKeys.has(m.sambalpuri)) {
        seenKeys.add(m.sambalpuri);
        mergedMatches.push({ sambalpuri: m.sambalpuri, odia: m.odia });
      }
    }

    const scriptCorrected =
      (localAnalysis.hasDevanagariOrBengali || localAnalysis.isRomanizedOdiaOrSambalpuri) &&
      /[\u0B00-\u0B7F]/.test(rawTranscript);

    return {
      transcript: rawTranscript,
      rawTranscript,
      normalizedOdia,
      detectedDialect,
      detectedLanguage,
      confidence:
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(0.1, Math.min(1, parsed.confidence))
          : 0.94,
      glossaryMatches: mergedMatches.slice(0, 8),
      scriptCorrected,
      asrEngine: 'odia-sambalpuri-tuned-v1',
    };
  } catch {
    // Deterministic fallback if Stage 2 JSON call fails
    const detectedLanguage =
      localAnalysis.isSambalpuriLexical || preferredLanguage === 'sbp-IN'
        ? 'sbp-IN'
        : isOdiaFamilyPreference(preferredLanguage) || localAnalysis.isOdiaScript
          ? 'or-IN'
          : localAnalysis.suggestedLangCode;

    return {
      transcript: stage1Transcript,
      rawTranscript: stage1Transcript,
      normalizedOdia: stage1Transcript,
      detectedDialect: localAnalysis.suggestedDialect,
      detectedLanguage,
      confidence: 0.88,
      glossaryMatches: localAnalysis.matchedTerms,
      scriptCorrected: false,
      asrEngine: 'odia-sambalpuri-tuned-v1',
    };
  }
}

// ============================================================================
// NATIVE ODIA & SAMBALPURI LLM SYSTEM PROMPT ENFORCEMENT
// Prevents language identification errors (Hindi/Bengali/English drift) and
// enforces native Odia/Sambalpuri parsing, reasoning, tool mapping & response.
// ============================================================================
export function buildOdiaNativeSystemPromptBlock(params: {
  enforceOdiaNative: boolean;
  detectedDialect: DetectedDialectCode;
  isSambalpuriTone: boolean;
  targetLangName: string;
}): string {
  const { enforceOdiaNative, detectedDialect, isSambalpuriTone, targetLangName } = params;

  const sambalpuriCheatSheet =
    `SAMBALPURI (KOSLI) ↔ STANDARD ODIA NATIVE PARSING LEXICON:\n` +
    `- ଜୁହାର = ନମସ୍କାର | କାଣା/କାଏଁ = କ'ଣ | କେନ୍ତା = କେମିତି | କେନେ = କେଉଁଠି | କେତେବେଲେ = କେତେବେଳେ | କାଏଁଯେ = କାହିଁକି\n` +
    `- ମୁଇଁ = ମୁଁ | ତୁଇ = ତୁମେ | ମୋର୍ = ମୋର | ତୁମର୍ = ତୁମର | ଅଛେ = ଅଛି | ନାଇଁ = ନାହିଁ | ହେବା/ହେସି = ହେବ | ଆଉ = ଏବଂ\n` +
    `- କରିଦେ = କରିଦିଅ | କହିଦେ = କହିଦିଅ | ଖୋଲିଦେ = ଖୋଲିଦିଅ | ଖେତ୍ = ଜମି | ଧାନ୍ = ଧାନ | ପାଏନ୍ = ପାଣି | ଦାମ୍ = ଦର | ବଛର୍ = ବର୍ଷ | ସୁଧ୍ = ସୁଧ | ସାର୍ = ସାର | ଏକର୍ = ଏକର | ଡିସିମିଲ୍ = ଡିସିମିଲ୍\n`;

  if (!enforceOdiaNative) {
    return (
      `LANGUAGE & DIALECT IDENTITY GUARD:\n` +
      `- Target response language: ${targetLangName}.\n` +
      `- Note: Even in multilingual mode, NEVER misclassify Odia (ଓଡ଼ିଆ) or Sambalpuri (ସମ୍ବଲପୁରୀ) words as Hindi, Bengali, or Assamese. If the user writes or speaks Odia or Sambalpuri (including Romanized Odia/Sambalpuri like "Juhar", "mor jami kete decimal heba"), immediately parse it natively as Odia/Sambalpuri and reply strictly in Odia Unicode script (ଓଡ଼ିଆ).\n` +
      sambalpuriCheatSheet
    );
  }

  const toneDirective = isSambalpuriTone
    ? `The user spoke/wrote in Sambalpuri / Western Odisha dialect (${detectedDialect}). Respond strictly in Odia Unicode script (ଓଡ଼ିଆ, U+0B00–U+0B7F) with warm, respectful, crystal-clear Odia accented with gentle Western Odisha warmth (e.g. starting with "ଜୁହାର!" when greeting) so rural Odisha users understand effortlessly.`
    : `Respond strictly in clean, natural, idiomatic Standard Odia Unicode script (ଓଡ଼ିଆ, U+0B00–U+0B7F).`;

  return (
    `STRICT NATIVE ODIA & SAMBALPURI PARSING, PROCESSING & RESPONSE DIRECTIVE (NON-NEGOTIABLE):\n` +
    `1. LANGUAGE IDENTIFICATION LOCK: The user's input is Odia or Sambalpuri (Kosli — Western Odisha dialect) transcribed by the Odia-Sambalpuri Tuned ASR engine. NEVER misidentify, reinterpret, or translate it as Hindi, Bengali, Assamese, or English.\n` +
    `2. NATIVE PARSING & TOOL MAPPING: Parse all Odia and Sambalpuri sentences, Romanized Odia/Sambalpuri words, Odia numerals (୦-୯), and English numerals (0-9) natively. Extract exact numeric parameters (principal, rate, years, acres, decimals, quintals, district, crop, leave days) and call the appropriate function tool(s) immediately without asking unnecessary clarifying questions.\n` +
    `3. STRICT ODIA UNICODE OUTPUT: ${toneDirective}\n` +
    `4. ZERO SCRIPT BLEED: NEVER output Hindi Devanagari (हिन्दी) or Bengali (বাংলা) characters. Do NOT reply in English prose—only keep short standard abbreviations (FD, RD, SIP, BMI, NPK, DAP, ₹, %) when natural in spoken Odia.\n` +
    `5. COMPLETE SPOKEN ODIA ARTICULATION: When narrating tool outputs (which return structured English/numeric fields), translate and articulate EVERY SINGLE calculated figure, currency value, unit conversion, buyer name/price, numbered step (ପଦକ୍ଷେପ ୧, ପଦକ୍ଷେପ ୨...), and generated official document (ଶୀର୍ଷକ, ପ୍ରତି, ବିଷୟ, ସମ୍ପୂର୍ଣ୍ଣ ଦରଖାସ୍ତ ଏବଂ ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ) completely in natural spoken Odia!\n` +
    `6. OFFICIAL DOCUMENTS IN ODIA: Whenever calling generate_official_document in Odia/Sambalpuri mode, write title, recipient, subject, body, and nextSteps cleanly in formal Odia Unicode script (ଓଡ଼ିଆ).\n` +
    sambalpuriCheatSheet
  );
}

/**
 * Final script-integrity guard: if Odia-native mode was active and the LLM accidentally leaked
 * Devanagari/Bengali or replied purely in English, rewrite cleanly into natural Odia Unicode script.
 */
export async function enforceOdiaScriptOutput(text: string, isSambalpuriTone: boolean): Promise<string> {
  const clean = text.trim();
  if (!clean) return clean;

  const hasOdia = /[\u0B00-\u0B7F]/.test(clean);
  const hasIndicDrift = containsNonOdiaIndicDrift(clean);
  const latinChars = (clean.match(/[a-zA-Z]/g) || []).length;
  const odiaChars = (clean.match(/[\u0B00-\u0B7F]/g) || []).length;
  const isMostlyEnglish = !hasOdia || (latinChars > 40 && odiaChars < latinChars * 0.45);

  if (!hasIndicDrift && !isMostlyEnglish) {
    return clean;
  }

  try {
    const resp = await generateContentWithFallback(
      {
        contents:
          `Convert the following assistant response strictly into natural, clear, spoken Odia Unicode script (ଓଡ଼ିଆ, U+0B00–U+0B7F)` +
          `${isSambalpuriTone ? ' with warm Western Odisha friendliness' : ''}. ` +
          `Remove ANY Hindi/Devanagari or Bengali characters and translate all English sentences into natural Odia while preserving EVERY number, rupee amount (₹), percentage, unit, step, and proper noun accurately. ` +
          `Output ONLY clean spoken Odia prose without markdown symbols (*, #, **).\n\nText:\n${clean}`,
      },
      ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
    );
    const fixed = (resp.text || '').trim();
    return /[\u0B00-\u0B7F]/.test(fixed) ? fixed : clean;
  } catch {
    return clean;
  }
}
