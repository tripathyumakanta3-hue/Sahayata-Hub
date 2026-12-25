import type { Express } from 'express';
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import {
  formatGeminiError,
  generateContentStreamWithFallback,
  generateContentWithFallback,
  stripDataUrlPrefix,
} from './gemini.ts';
import {
  buildOdiaNativeSystemPromptBlock,
  detectOdiaOrSambalpuriDialect,
  isOdiaFamilyPreference,
  normalizeGeminiAudioMime,
  transcribeOdiaSambalpuriAudio,
  type DetectedDialectCode,
  type GlossaryMatch,
} from './odiaSambalpuriAsr.ts';

// ============================================================================
// DEDICATED MODULE-SCOPE v1beta TTS CLIENT (Required for Gemini 3.8 TTS)
// ============================================================================
let cachedTtsAi: GoogleGenAI | null = null;
function getTtsClient(): GoogleGenAI {
  if (cachedTtsAi) return cachedTtsAi;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  cachedTtsAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedTtsAi;
}

function wrapPcm16ToWavBase64(pcmBase64: string, sampleRate = 24000): string {
  const pcmBuf = Buffer.from(pcmBase64, 'base64');
  // Unary Gemini 3.8 TTS already returns a complete RIFF WAV file — never double-wrap
  if (pcmBuf.length >= 12 && pcmBuf.subarray(0, 4).toString('ascii') === 'RIFF') {
    return pcmBase64;
  }
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]).toString('base64');
}

// ============================================================================
// LANGUAGE, PROSODY & EXPRESSIVE VOICE HELPERS
// ============================================================================
export const LANGUAGE_LABELS: Record<
  string,
  { name: string; style: string; announcerStyle: string; bcp47: string }
> = {
  'odia-sambalpuri': {
    name: 'Native Odia & Sambalpuri (ଓଡ଼ିଆ / ସମ୍ବଲପୁରୀ — strict Odia Unicode script)',
    bcp47: 'or-IN',
    style:
      'Speak like a warm, caring, smiling Odisha friend talking face-to-face in natural conversational Odia and Sambalpuri. Use authentic Odisha vowel melody, gentle natural pauses at commas, expressive warmth, soft breath flow, and relaxed human pacing. Never sound like a robotic reader or rigid news anchor.',
    announcerStyle:
      'Warm, pleasant, smiling native Odia school announcer speaking gently over a school veranda speaker. Clear rounded vowels, unhurried welcoming cadence, natural pauses.',
  },
  auto: {
    name: 'Same language as the user (auto-detect with Odia & Sambalpuri priority: Odia, Sambalpuri, English, Hindi, Bengali, Telugu, Tamil)',
    bcp47: 'or-IN',
    style:
      'Speak with warm, natural human prosody in the exact language of the text. Keep a friendly conversational tone, authentic Indian pronunciation, soft melodic rise and fall, and gentle pauses around punctuation. Never sound mechanical or flat.',
    announcerStyle:
      'Warm, clear, pleasant Indian school announcer voice with welcoming gentle cadence and crisp articulation.',
  },
  'en-IN': {
    name: 'Clear, warm Indian English',
    bcp47: 'en-IN',
    style:
      'Speak as a friendly, encouraging Indian educator having a relaxed warm conversation. Use natural Indian English cadence, gentle smiling warmth, light expressive emphasis on key numbers and words, and crisp natural pacing without robotic stiffness.',
    announcerStyle:
      'Warm, pleasant, smiling Indian school announcer voice. Gentle, clear, natural human pacing as if speaking kindly over a quiet school veranda microphone.',
  },
  'or-IN': {
    name: 'Pure conversational Standard Odia (ଶୁଦ୍ଧ ଓଡ଼ିଆ)',
    bcp47: 'or-IN',
    style:
      'Speak in crisp, warm, fluent Standard Odia (or-IN) at a lively ~1.10x conversational speaking rate with minimal inter-clause pauses (80ms–120ms only). Maintain crisp syllable-timed articulation, accurate inherent schwa (ଅ) vowel pronunciation, and clear aspiration contrasts (କ/ଖ, ଗ/ଘ, ଚ/ଛ, ଜ/ଝ, ଟ/ଠ, ତ/ଥ, ଦ/ଧ, ପ/ଫ, ବ/ଭ). Warm smiling human energy, zero robotic drag.',
    announcerStyle:
      'Warm, affectionate, natural native Odia (Odisha) school announcer voice. Crisp syllable-timed Odia intonation, accurate inherent schwa vowels, clear gentle welcoming warmth.',
  },
  'sbp-IN': {
    name: 'Authentic Western Odisha Sambalpuri / Kosli (ସମ୍ବଲପୁରୀ)',
    bcp47: 'or-IN',
    style:
      'Speak strictly in authentic Western Odisha Sambalpuri (Kosli) accent at a brisk, fluid ~1.10x conversational speaking rate with minimal inter-clause breaks (80ms–120ms only). Use authentic colloquial Sambalpuri rhythm, earthy rounded vowels, gentle phrase-final pitch lift on questions, and crisp rhythmic cadence on everyday verbs like a warm cheerful friend from Sambalpur or Bargarh. Never sound formal, stiff, or slow.',
    announcerStyle:
      'Warm, friendly Western Odisha Sambalpuri school voice with authentic local warmth, clear rounded pronunciation, and gentle rhythmic cadence.',
  },
  'hi-IN': {
    name: 'Natural Hindi in Devanagari script (हिन्दी)',
    bcp47: 'hi-IN',
    style:
      'Speak in warm, friendly conversational Hindi (hi-IN) with natural expressive melody, gentle pauses, and relaxed everyday pacing — never stiff or robotic.',
    announcerStyle:
      'Warm, clear, pleasant Hindi school announcer voice with gentle welcoming tone and natural pacing.',
  },
  'bn-IN': {
    name: 'Natural Bengali script (বাংলা)',
    bcp47: 'bn-IN',
    style: 'Speak in warm, expressive, conversational Bengali (bn-IN) with soft melodic flow.',
    announcerStyle: 'Warm, pleasant, clear Bengali school announcer voice.',
  },
  'te-IN': {
    name: 'Natural Telugu script (తెలుగు)',
    bcp47: 'te-IN',
    style: 'Speak in warm, friendly, conversational Telugu (te-IN) with crisp natural cadence.',
    announcerStyle: 'Warm, pleasant, clear Telugu school announcer voice.',
  },
  'ta-IN': {
    name: 'Natural Tamil script (தமிழ்)',
    bcp47: 'ta-IN',
    style: 'Speak in warm, friendly, conversational Tamil (ta-IN) with natural human pacing.',
    announcerStyle: 'Warm, pleasant, clear Tamil school announcer voice.',
  },
};

// Lightweight server-side LRU audio cache (reduces repeated Sahayak AI/bell TTS latency to <5ms)
const MAX_TTS_CACHE_ITEMS = 64;
const ttsWavCache = new Map<string, { wavBase64: string; pcmBuffer: Buffer; lang: string; model: string }>();

function getCachedTts(key: string) {
  const hit = ttsWavCache.get(key);
  if (!hit) return null;
  ttsWavCache.delete(key);
  ttsWavCache.set(key, hit);
  return hit;
}

function setCachedTts(
  key: string,
  value: { wavBase64: string; pcmBuffer: Buffer; lang: string; model: string }
): void {
  ttsWavCache.set(key, value);
  if (ttsWavCache.size > MAX_TTS_CACHE_ITEMS) {
    const oldest = ttsWavCache.keys().next().value;
    if (oldest) ttsWavCache.delete(oldest);
  }
}

function stripWavHeaderToPcm(buf: Buffer): Buffer {
  if (buf.length > 44 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const dataIdx = buf.indexOf(Buffer.from('data'), 12);
    if (dataIdx >= 12 && dataIdx + 8 <= buf.length) {
      return buf.subarray(dataIdx + 8);
    }
    return buf.subarray(44);
  }
  return buf;
}

function buildTtsStyle(langMeta: (typeof LANGUAGE_LABELS)[string], prosodyMode?: string): string {
  return prosodyMode === 'announcer' ? langMeta.announcerStyle : langMeta.style;
}

const TTS_MODEL_ORDER = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

async function synthesizeUnaryTts(params: {
  text: string;
  resolvedLang: string;
  voiceName: string;
  prosodyMode?: string;
}): Promise<{ wavBase64: string; pcmBuffer: Buffer; modelUsed: string }> {
  const langMeta = LANGUAGE_LABELS[params.resolvedLang] ?? LANGUAGE_LABELS['or-IN'];
  const style = buildTtsStyle(langMeta, params.prosodyMode);
  const ttsAi = getTtsClient();

  let lastErr: unknown;
  for (const model of TTS_MODEL_ORDER) {
    try {
      const interaction = await ttsAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text: params.text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: langMeta.bcp47,
              voice: params.voiceName,
            },
          ],
        },
        store: false,
      });

      const rawAudio = interaction.output_audio?.data;
      if (!rawAudio) {
        lastErr = new Error(`${model} returned empty audio`);
        continue;
      }

      const wavBase64 = wrapPcm16ToWavBase64(rawAudio, 24000);
      const fullWavBuf = Buffer.from(wavBase64, 'base64');
      const pcmBuffer = stripWavHeaderToPcm(fullWavBuf);
      return { wavBase64, pcmBuffer, modelUsed: model };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Voice synthesis failed.');
}

function detectScriptLangCode(text: string, fallback = 'or-IN'): string {
  const analysis = detectOdiaOrSambalpuriDialect(text);
  if (analysis.isOdiaScript || analysis.isRomanizedOdiaOrSambalpuri) {
    if (analysis.isSambalpuriLexical || fallback === 'sbp-IN') return 'sbp-IN';
    return 'or-IN';
  }
  if (/[\u0900-\u0963\u0966-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (fallback === 'odia-sambalpuri') return 'or-IN';
  return fallback === 'auto' ? 'en-IN' : fallback;
}

// ============================================================================
// GEMINI FUNCTION DECLARATIONS (SCOPED STRICTLY TO SAHAYATA SMART SCHOOL)
// ============================================================================
export const VOICE_ASSISTANT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'navigateToModule',
    description:
      'MODE 1 ACTION TOOL: Navigate inside School Sahayak to any allowed module or sub-section (Home, Students Hub, Teachers Hub, Admin Console, or Settings/Profile). Example commands: "navigate to MDM", "open Doubt Solver", "open Resource Library", "open OMR", "open Admin Console", "open Academic Calendar", "open Analytics", "open Syllabus", "open Settings". MUST be called immediately whenever the user asks to open, navigate to, visit, or view an app section.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: {
          type: Type.STRING,
          description:
            'Allowed module ID: home (Role selector home), learner (Student Portal & Teacher Portal: Doubt Solver, Resource Library, Joyful Learning, Study Kits, Daily Assembly, Face Attendance, OMR Scanner, Subjective Evaluation, Question Paper Generator, MDM Calculator, Progress Card, Timetable & Adjustment Slip, Smart Bell, Syllabus Tracker), admin (Administrator Console: school-wide notifications, academic calendar, academic analytics, syllabus oversight), settings (Settings, Language, Profile & Teacher/Admin 4-digit PIN management).',
        },
        subTab: {
          type: Type.STRING,
          description:
            'Optional sub-section inside the module. For learner: doubt, library, joyful, studio, planner, assembly, english, career, circulars, mdm, smartgate, omr, subjective, paper, track, studykit, reportcard, timetable, smartbell, syllabus, energy.',
        },
        reason: {
          type: Type.STRING,
          description: 'Brief explanation of why this section is being opened.',
        },
      },
      required: ['moduleId'],
    },
  },
  {
    name: 'switch_app_language',
    description: 'Switch the School Sahayak interface language between English (en) and Odia (or).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetLang: {
          type: Type.STRING,
          description: 'Either "en" for English or "or" for Odia.',
        },
      },
      required: ['targetLang'],
    },
  },
  {
    name: 'trigger_app_action',
    description:
      'Trigger a supported School Sahayak action such as opening the Smart School Bell scheduler or toggling Offline Demo Mode.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: open_smart_bell, enable_offline_demo, disable_offline_demo.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'calculateMDM',
    description:
      'Calculate PM POSHAN (Mid-Day Meal / MDM) rice requirement in kg and exact cooking cost bill in INR for Primary (Class 1-5) and Upper Primary (Class 6-8) school attendance. Use for queries like "MDM hisab kara" or "open MDM and calculate for 45 students".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        primaryStudents: {
          type: Type.NUMBER,
          description:
            'Number of Class 1-5 students present (100g rice + ₹6.19 cooking cost per student/day). If the user gives only one student count (e.g. "45 students"), set primaryStudents to that number and upperPrimaryStudents to 0.',
        },
        upperPrimaryStudents: {
          type: Type.NUMBER,
          description:
            'Number of Class 6-8 students present (150g rice + ₹9.29 cooking cost per student/day). Set to 0 if the user only provided a single student count.',
        },
        totalStudents: {
          type: Type.NUMBER,
          description:
            'Optional single total student count if Primary vs Upper Primary split was not mentioned (e.g. 45).',
        },
        days: {
          type: Type.NUMBER,
          description: 'Number of school meal days (default 1).',
        },
      },
    },
  },
  {
    name: 'draftDocument',
    description:
      'Draft a complete, ready-to-print school or study document (leave application, school circular, parent notice, or study summary) in the user’s language, along with clear practical next steps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentType: {
          type: Type.STRING,
          description:
            'Type of document, e.g. Leave Application, School Circular, Parent Notice, Study Plan.',
        },
        title: { type: Type.STRING, description: 'Clear document title in the target language.' },
        recipient: {
          type: Type.STRING,
          description: 'Addressee line, e.g. The Headmaster / Parents / Class 8 Students.',
        },
        subject: { type: Type.STRING, description: 'Concise subject line in the target language.' },
        body: {
          type: Type.STRING,
          description:
            'Full, polite, ready-to-use document body text with greeting, complete paragraphs, and closing signature placeholder in the target language.',
        },
        nextSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 to 4 clear, numbered practical next steps to use or submit this document.',
        },
      },
      required: ['documentType', 'title', 'recipient', 'subject', 'body', 'nextSteps'],
    },
  },
];

// ============================================================================
// TOOL EXECUTOR (PURE SERVER-SIDE EXECUTION + CLIENT UI ACTION COLLECTOR)
// ============================================================================
export interface AssistantUiAction {
  type: 'navigate' | 'switch_language' | 'trigger_action';
  payload: string;
  subTab?: string;
  label: string;
}

export type AssistantOperationMode = 'auto' | 'action' | 'chat';

// ============================================================================
// DUAL-MODE INTENT ROUTER (MODE 1: APP CONTROL vs MODE 2: GENERAL CHAT)
// ============================================================================
const LEARNER_SUBTAB_ALIASES: Record<string, string> = {
  mdm: 'mdm',
  'mid-day meal': 'mdm',
  'midday meal': 'mdm',
  'pm poshan': 'mdm',
  doubt: 'doubt',
  'doubt solver': 'doubt',
  'ai doubt solver': 'doubt',
  omr: 'omr',
  'omr scanner': 'omr',
  smartgate: 'smartgate',
  'face scan': 'smartgate',
  attendance: 'smartgate',
  track: 'track',
  'track student': 'track',
  subjective: 'subjective',
  paper: 'paper',
  'question paper': 'paper',
  timetable: 'timetable',
  'adjustment slip': 'timetable',
  smartbell: 'smartbell',
  'smart bell': 'smartbell',
  joyful: 'joyful',
  'joyful learning': 'joyful',
  studio: 'studio',
  library: 'library',
  'digital library': 'library',
  english: 'english',
  'english tutor': 'english',
  career: 'career',
  planner: 'planner',
  homework: 'planner',
  circulars: 'circulars',
  reportcard: 'reportcard',
  'progress card': 'reportcard',
  assembly: 'assembly',
  'daily assembly': 'assembly',
  'morning assembly': 'assembly',
  studykit: 'studykit',
  'study kits': 'studykit',
  energy: 'energy',
  'energy conservation': 'energy',
  syllabus: 'syllabus',
  'syllabus tracker': 'syllabus',
  students: 'students',
  teachers: 'teachers',
};

function classifyDualModeIntent(params: {
  text: string;
  requestedMode: AssistantOperationMode;
  hasAudioInput: boolean;
}): {
  resolvedMode: 'action' | 'chat' | 'auto';
  toolCallingMode: FunctionCallingConfigMode;
  isCompoundNavAndAction: boolean;
} {
  const { text, requestedMode, hasAudioInput } = params;

  const trimmed = (text || '').trim();
  const lower = trimmed.toLowerCase();

  const hasNavVerb =
    /\b(open|navigate|go to|switch to|launch|show me|take me to|visit|start|close|turn on|turn off|enable|disable|kholo|khola|khole|kholide|dekhao|dekha|chala)\b/i.test(
      lower
    ) || /(ଖୋଲ|ଖୋଲିଦେ|ଦେଖାଅ|ଯାଅ|ଚଲାଅ|ବଦଳାଅ)/.test(trimmed);

  const hasAppSection =
    /\b(learner hub|student portal|teacher portal|admin console|admin portal|administrator|principal|academic calendar|academic analytics|school analytics|syllabus|mdm|mid.?day meal|pm poshan|doubt solver|digital library|resource library|joyful learning|study kit|homework|daily assembly|morning assembly|smart bell|smart gate|face scan|omr|subjective|question paper|progress card|report card|timetable|adjustment slip|energy conservation|settings|profile|pin lock|offline demo|odia language|english language)\b/i.test(
      lower
    ) ||
    /(ଶିକ୍ଷାର୍ଥୀ|ପ୍ରଶାସକ|ପାଠ୍ୟକ୍ରମ|କ୍ୟାଲେଣ୍ଡର|ମଧ୍ୟାହ୍ନ|ସନ୍ଦେହ|ପାଠାଗାର|ପ୍ରାର୍ଥନା|ସମୟସାରଣୀ|ସେଟିଂସ୍|ହିସାବ|ବେଲ୍|ଦରଖାସ୍ତ)/.test(
      trimmed
    );

  const hasOperationalTask =
    /\b(calculate|calc|compute|hisab|mdm|mid.?day meal|draft|write a letter|write an application|leave application|circular)\b/i.test(
      lower
    ) ||
    /(ହିସାବ|କେତେ ହେବ|କେତେ ହେବା|ଦରଖାସ୍ତ|ଚିଠି|ବିଜ୍ଞପ୍ତି|ମଧ୍ୟାହ୍ନ ଭୋଜନ)/.test(trimmed);

  const hasNumericData = /\d|[୦-୯]/.test(trimmed);
  const isCompoundNavAndAction =
    Boolean(trimmed) &&
    hasNavVerb &&
    hasAppSection &&
    (hasOperationalTask || (hasNumericData && /\b(and|then|for|with|au|ଆଉ|ଏବଂ|ପାଇଁ)\b/i.test(lower)));

  if (requestedMode === 'action') {
    return {
      resolvedMode: 'action',
      toolCallingMode: FunctionCallingConfigMode.ANY,
      isCompoundNavAndAction,
    };
  }
  if (requestedMode === 'chat') {
    return {
      resolvedMode: 'chat',
      toolCallingMode: FunctionCallingConfigMode.NONE,
      isCompoundNavAndAction: false,
    };
  }

  if (!trimmed && hasAudioInput) {
    return {
      resolvedMode: 'auto',
      toolCallingMode: FunctionCallingConfigMode.AUTO,
      isCompoundNavAndAction: false,
    };
  }

  const hasInformationalQuestion =
    /^(what is|what are|what was|who is|who was|why is|why does|why do|how does|how do|explain|define|tell me about|describe|meaning of|difference between|history of|write a short note on|give me facts about|can you explain)\b/i.test(
      lower
    ) || /(କ'ଣ\?|କଣ\?|କାହିଁକି|କିଏ|ବୁଝାଇ ଦିଅ|ବିଷୟରେ କୁହ|ସଂଜ୍ଞା)/.test(trimmed);

  if ((hasNavVerb && hasAppSection) || hasOperationalTask) {
    return {
      resolvedMode: 'action',
      toolCallingMode: FunctionCallingConfigMode.ANY,
      isCompoundNavAndAction,
    };
  }

  if (hasAppSection && !hasInformationalQuestion && trimmed.split(/\s+/).length <= 6) {
    return {
      resolvedMode: 'action',
      toolCallingMode: FunctionCallingConfigMode.ANY,
      isCompoundNavAndAction: false,
    };
  }

  if (hasInformationalQuestion && !hasAppSection && !hasOperationalTask) {
    return {
      resolvedMode: 'chat',
      toolCallingMode: FunctionCallingConfigMode.NONE,
      isCompoundNavAndAction: false,
    };
  }

  return {
    resolvedMode: 'auto',
    toolCallingMode: FunctionCallingConfigMode.AUTO,
    isCompoundNavAndAction: false,
  };
}

export interface ExecutedToolRecord {
  name: string;
  label: string;
  summary: string;
  steps?: string[];
}

export interface GeneratedDocumentPayload {
  documentType: string;
  title: string;
  recipient: string;
  date: string;
  subject: string;
  body: string;
  nextSteps: string[];
}

export function executeVoiceTool(
  name: string,
  rawArgs: Record<string, unknown>,
  uiActions: AssistantUiAction[],
  executedTools: ExecutedToolRecord[],
  docHolder: { doc: GeneratedDocumentPayload | null }
): Record<string, unknown> {
  const args = rawArgs ?? {};

  switch (name) {
    case 'navigateToModule':
    case 'navigate_app_module': {
      const rawModule = String(args.moduleId || 'home').trim().toLowerCase();
      const rawSubTab = String(args.subTab || '').trim().toLowerCase();
      const allowed = new Set(['home', 'students', 'teachers', 'admin', 'settings']);
      const teacherSubTabSet = new Set([
        'smartgate',
        'track',
        'omr',
        'subjective',
        'paper',
        'mdm',
        'studykit',
        'reportcard',
        'timetable',
        'smartbell',
        'syllabus',
        'panchapadi',
        'knowledge',
      ]);

      let validModule = allowed.has(rawModule) ? rawModule : 'home';
      let validSubTab: string | undefined;

      if (!allowed.has(rawModule)) {
        if (LEARNER_SUBTAB_ALIASES[rawModule]) {
          validSubTab = LEARNER_SUBTAB_ALIASES[rawModule];
          validModule = teacherSubTabSet.has(validSubTab) ? 'teachers' : 'students';
        } else if (
          rawModule.includes('admin') ||
          rawModule.includes('principal') ||
          rawModule.includes('analytics') ||
          rawModule.includes('calendar')
        ) {
          validModule = 'admin';
        } else if (
          rawModule.includes('teacher') ||
          rawModule.includes('panchapadi') ||
          rawModule.includes('panchpadi') ||
          rawModule.includes('knowledge')
        ) {
          validModule = 'teachers';
        } else if (
          rawModule.includes('school') ||
          rawModule.includes('student') ||
          rawModule.includes('learn')
        ) {
          validModule =
            rawSubTab && teacherSubTabSet.has(LEARNER_SUBTAB_ALIASES[rawSubTab] || rawSubTab)
              ? 'teachers'
              : 'students';
        } else if (rawModule.includes('setting') || rawModule.includes('profile') || rawModule.includes('pin')) {
          validModule = 'settings';
        }
      }

      if (rawSubTab) {
        if (
          (validModule === 'students' || validModule === 'teachers') &&
          LEARNER_SUBTAB_ALIASES[rawSubTab]
        ) {
          validSubTab = LEARNER_SUBTAB_ALIASES[rawSubTab];
          validModule = teacherSubTabSet.has(validSubTab) ? 'teachers' : 'students';
        } else {
          validSubTab = rawSubTab;
        }
      }

      const displayTarget = validSubTab ? `${validModule} → ${validSubTab}` : validModule;
      uiActions.push({
        type: 'navigate',
        payload: validModule,
        ...(validSubTab ? { subTab: validSubTab } : {}),
        label: `Open ${displayTarget}`,
      });
      executedTools.push({
        name: 'navigateToModule',
        label: 'App Navigation',
        summary: `Opening ${displayTarget}`,
      });
      return {
        status: 'navigated',
        moduleId: validModule,
        subTab: validSubTab ?? null,
        reason: String(args.reason || ''),
        nextStepHint:
          'Step 1 navigation completed. If the user command also requested an MDM calculation or document draft with parameters (e.g., student count, leave days), immediately call calculateMDM or draftDocument now before replying.',
      };
    }

    case 'switch_app_language': {
      const targetLang = String(args.targetLang || 'en').toLowerCase().startsWith('or') ? 'or' : 'en';
      uiActions.push({
        type: 'switch_language',
        payload: targetLang,
        label: targetLang === 'or' ? 'Switch UI to Odia' : 'Switch UI to English',
      });
      executedTools.push({
        name,
        label: 'Language Switch',
        summary: targetLang === 'or' ? 'Switched app interface to Odia' : 'Switched app interface to English',
      });
      return { status: 'switched', targetLang };
    }

    case 'trigger_app_action': {
      const rawAction = String(args.action || '').trim();
      const allowedActions = new Set(['open_smart_bell', 'enable_offline_demo', 'disable_offline_demo']);
      const action = allowedActions.has(rawAction) ? rawAction : 'open_smart_bell';
      uiActions.push({
        type: 'trigger_action',
        payload: action,
        label: action.replace(/_/g, ' '),
      });
      executedTools.push({
        name,
        label: 'App Control',
        summary: `Triggered ${action.replace(/_/g, ' ')}`,
      });
      return { status: 'triggered', action };
    }

    case 'calculateMDM':
    case 'calculate_mdm_ration_bill': {
      const hasPrimary = args.primaryStudents !== undefined && args.primaryStudents !== null && args.primaryStudents !== '';
      const hasUpper = args.upperPrimaryStudents !== undefined && args.upperPrimaryStudents !== null && args.upperPrimaryStudents !== '';
      const hasTotal = args.totalStudents !== undefined && args.totalStudents !== null && args.totalStudents !== '';

      let primary = 60;
      let upper = 40;
      if (hasPrimary || hasUpper) {
        primary = hasPrimary ? Math.max(0, Math.round(Number(args.primaryStudents) || 0)) : 0;
        upper = hasUpper ? Math.max(0, Math.round(Number(args.upperPrimaryStudents) || 0)) : 0;
      } else if (hasTotal) {
        primary = Math.max(0, Math.round(Number(args.totalStudents) || 0));
        upper = 0;
      }
      const days = Math.max(1, Math.round(Number(args.days) || 1));

      const primaryRiceKg = Math.round(primary * 0.1 * days * 100) / 100;
      const upperRiceKg = Math.round(upper * 0.15 * days * 100) / 100;
      const totalRiceKg = Math.round((primaryRiceKg + upperRiceKg) * 100) / 100;

      const primaryCostInr = Math.round(primary * 6.19 * days * 100) / 100;
      const upperCostInr = Math.round(upper * 9.29 * days * 100) / 100;
      const totalCostInr = Math.round((primaryCostInr + upperCostInr) * 100) / 100;

      const attendanceLabel =
        upper > 0 && primary > 0
          ? `${primary} Primary (Class 1–5) + ${upper} Upper Primary (Class 6–8) students`
          : upper > 0
            ? `${upper} Upper Primary (Class 6–8) students`
            : `${primary} Primary (Class 1–5) students`;

      const steps = [
        `Attendance: ${attendanceLabel} for ${days} day(s).`,
        upper > 0 && primary > 0
          ? `Rice Allocation: ${primaryRiceKg} kg (Primary @ 100g) + ${upperRiceKg} kg (Upper Primary @ 150g) = ${totalRiceKg} kg total rice.`
          : `Rice Allocation: ${totalRiceKg} kg total rice (${upper > 0 ? '150g' : '100g'} per student/day).`,
        upper > 0 && primary > 0
          ? `Cooking Cost (PM POSHAN): ₹${primaryCostInr.toFixed(2)} (Primary @ ₹6.19) + ₹${upperCostInr.toFixed(
              2
            )} (Upper Primary @ ₹9.29) = ₹${totalCostInr.toLocaleString('en-IN')} total bill.`
          : `Cooking Cost (PM POSHAN): ₹${totalCostInr.toLocaleString('en-IN')} total bill (${upper > 0 ? '₹9.29' : '₹6.19'} per student/day).`,
      ];

      executedTools.push({
        name: 'calculateMDM',
        label: 'PM POSHAN MDM Bill Calculator',
        summary: `${primary + upper} students · ${totalRiceKg} kg rice · ₹${totalCostInr.toLocaleString('en-IN')}`,
        steps,
      });

      return {
        primaryStudents: primary,
        upperPrimaryStudents: upper,
        totalStudents: primary + upper,
        days,
        totalRiceKg,
        totalCookingCostInr: totalCostInr,
        steps,
      };
    }

    case 'draftDocument':
    case 'generate_official_document': {
      const todayFormatted = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      const nextSteps = Array.isArray(args.nextSteps)
        ? args.nextSteps.map((s) => String(s)).filter(Boolean)
        : [];
      const doc: GeneratedDocumentPayload = {
        documentType: String(args.documentType || 'School Document'),
        title: String(args.title || 'Generated Document'),
        recipient: String(args.recipient || 'Concerned Authority'),
        date: todayFormatted,
        subject: String(args.subject || ''),
        body: String(args.body || ''),
        nextSteps,
      };
      docHolder.doc = doc;
      executedTools.push({
        name,
        label: `Document: ${doc.documentType}`,
        summary: doc.title,
        steps: nextSteps,
      });
      return {
        status: 'document_generated',
        document: doc,
      };
    }

    default:
      return { error: `Unknown or unsupported tool in School Sahayak: ${name}` };
  }
}

// ============================================================================
// REGISTER ROUTES ON EXPRESS
// ============================================================================
export function registerVoiceAssistantRoutes(app: Express): void {
  // 1. ODIA & SAMBALPURI TUNED ASR ENGINE (gemini-3.5-transcribe + dialect script normalizer)
  const handleAsrTranscribe = async (req: import('express').Request, res: import('express').Response) => {
    try {
      const {
        audioBase64,
        mimeType = 'audio/webm',
        preferredLanguage = 'odia-sambalpuri',
        browserTranscriptHint = '',
      } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        preferredLanguage?: string;
        browserTranscriptHint?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Audio recording is required for transcription.' });
      }

      const stripped = audioBase64.includes(';base64,')
        ? stripDataUrlPrefix(audioBase64)
        : { mimeType, data: audioBase64 };

      const rawBytes = Buffer.from(stripped.data, 'base64');
      if (rawBytes.length === 0 || rawBytes.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Audio recording is empty or exceeds 10 MB.' });
      }

      const asrResult = await transcribeOdiaSambalpuriAudio({
        audioBase64,
        mimeType: stripped.mimeType || mimeType,
        preferredLanguage,
        browserTranscriptHint:
          typeof browserTranscriptHint === 'string' ? browserTranscriptHint.slice(0, 600) : '',
      });

      return res.json(asrResult);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  };

  app.post('/api/voice-assistant/transcribe', handleAsrTranscribe);
  app.post('/api/asr/odia-sambalpuri', handleAsrTranscribe);

  // 2. EXPRESSIVE NEURAL VOICE SYNTHESIS (Gemini 3.8 Interactions API via v1beta + LRU cache)
  app.post('/api/voice-assistant/speak', async (req, res) => {
    try {
      const {
        text,
        language = 'auto',
        voiceName = 'Kore',
        prosodyMode = 'conversational',
      } = req.body as {
        text?: string;
        language?: string;
        voiceName?: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
        prosodyMode?: 'conversational' | 'announcer';
      };

      const trimmed = typeof text === 'string' ? text.trim() : '';
      if (!trimmed) {
        return res.status(400).json({ error: 'Text is required for voice output.' });
      }

      const safeText = trimmed.slice(0, 2400);
      const resolvedLang =
        language === 'auto' ? detectScriptLangCode(safeText, 'or-IN') : language;
      const safeVoice = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'].includes(voiceName)
        ? voiceName
        : 'Kore';
      const safeProsody = prosodyMode === 'announcer' ? 'announcer' : 'conversational';
      const cacheKey = `${safeVoice}:${resolvedLang}:${safeProsody}:${safeText}`;

      const cached = getCachedTts(cacheKey);
      if (cached) {
        return res.json({
          audioBase64: cached.wavBase64,
          mimeType: 'audio/wav',
          language: cached.lang,
          voiceName: safeVoice,
          model: cached.model,
          cached: true,
        });
      }

      const result = await synthesizeUnaryTts({
        text: safeText,
        resolvedLang,
        voiceName: safeVoice,
        prosodyMode: safeProsody,
      });

      setCachedTts(cacheKey, {
        wavBase64: result.wavBase64,
        pcmBuffer: result.pcmBuffer,
        lang: resolvedLang,
        model: result.modelUsed,
      });

      return res.json({
        audioBase64: result.wavBase64,
        mimeType: 'audio/wav',
        language: resolvedLang,
        voiceName: safeVoice,
        model: result.modelUsed,
        cached: false,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2B. LOW-LATENCY STREAMING NEURAL TTS (Raw 24kHz L16 PCM chunks as generated)
  app.post('/api/voice-assistant/speak-stream', async (req, res) => {
    const {
      text,
      language = 'auto',
      voiceName = 'Kore',
      prosodyMode = 'conversational',
    } = req.body as {
      text?: string;
      language?: string;
      voiceName?: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
      prosodyMode?: 'conversational' | 'announcer';
    };

    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return res.status(400).json({ error: 'Text is required for voice output.' });
    }

    const safeText = trimmed.slice(0, 2400);
    const resolvedLang =
      language === 'auto' ? detectScriptLangCode(safeText, 'or-IN') : language;
    const langMeta = LANGUAGE_LABELS[resolvedLang] ?? LANGUAGE_LABELS['or-IN'];
    const safeVoice = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'].includes(voiceName)
      ? voiceName
      : 'Kore';
    const safeProsody = prosodyMode === 'announcer' ? 'announcer' : 'conversational';
    const cacheKey = `${safeVoice}:${resolvedLang}:${safeProsody}:${safeText}`;

    // Instant <5ms cache hit if previously synthesized
    const cached = getCachedTts(cacheKey);
    if (cached && cached.pcmBuffer.length > 0) {
      res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
      res.setHeader('X-Voice-Language', resolvedLang);
      res.setHeader('X-Voice-Model', cached.model);
      res.setHeader('X-Voice-Cache', 'HIT');
      res.end(cached.pcmBuffer);
      return;
    }

    const style = buildTtsStyle(langMeta, safeProsody);
    const ttsAi = getTtsClient();
    let headersSent = false;
    let lastErr: unknown;

    for (const model of TTS_MODEL_ORDER) {
      const pcmChunks: Buffer[] = [];
      try {
        const stream = await ttsAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text: safeText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: langMeta.bcp47,
                voice: safeVoice,
              },
            ],
          },
          stream: true,
          store: false,
        });

        for await (const event of stream) {
          if (res.writableEnded || res.destroyed) return;
          if (event.event_type === 'step.delta' && event.delta.type === 'audio' && event.delta.data) {
            const chunk = Buffer.from(event.delta.data, 'base64');
            if (chunk.length === 0) continue;
            if (!headersSent) {
              headersSent = true;
              res.status(200);
              res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
              res.setHeader('Transfer-Encoding', 'chunked');
              res.setHeader('Cache-Control', 'no-store');
              res.setHeader('X-Voice-Language', resolvedLang);
              res.setHeader('X-Voice-Model', model);
              res.setHeader('X-Voice-Cache', 'MISS');
            }
            pcmChunks.push(chunk);
            res.write(chunk);
          }
        }

        if (headersSent && pcmChunks.length > 0) {
          const fullPcm = Buffer.concat(pcmChunks);
          const wavBase64 = wrapPcm16ToWavBase64(fullPcm.toString('base64'), 24000);
          setCachedTts(cacheKey, {
            wavBase64,
            pcmBuffer: fullPcm,
            lang: resolvedLang,
            model,
          });
          res.end();
          return;
        }
        lastErr = new Error(`${model} stream returned no audio chunks`);
      } catch (err) {
        lastErr = err;
        if (headersSent) {
          res.end();
          return;
        }
      }
    }

    if (!headersSent) {
      const { status, message } = formatGeminiError(lastErr);
      return res.status(status).json({ error: message });
    }
  });

  // 3. UNIFIED MULTILINGUAL VOICE + AUDIO + TEXT INTENT PIPELINE
  // Strictly scoped to School Sahayak (Students, Teachers, Admin).
  app.post('/api/voice-assistant/chat', async (req, res) => {
    try {
      const {
        message,
        audioBase64,
        mimeType = 'audio/webm',
        history = [],
        voiceLanguage = 'odia-sambalpuri',
        appLang = 'or',
        activeModule = 'home',
        assistantMode: requestedAssistantMode = 'auto',
        asrMetadata: incomingAsrMetadata,
      } = req.body as {
        message?: string;
        audioBase64?: string;
        mimeType?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        voiceLanguage?: string;
        appLang?: 'en' | 'or';
        activeModule?: string;
        assistantMode?: AssistantOperationMode;
        asrMetadata?: {
          rawTranscript?: string;
          normalizedOdia?: string;
          detectedDialect?: DetectedDialectCode;
          detectedLanguage?: string;
          glossaryMatches?: GlossaryMatch[];
          scriptCorrected?: boolean;
        };
      };

      const safeRequestedMode: AssistantOperationMode =
        requestedAssistantMode === 'action' || requestedAssistantMode === 'chat'
          ? requestedAssistantMode
          : 'auto';

      const hasAudioInput = typeof audioBase64 === 'string' && audioBase64.trim().length > 0;
      let userMessage = typeof message === 'string' ? message.trim() : '';
      let asrMetadata = incomingAsrMetadata;
      let audioInlinePart: { inlineData: { mimeType: string; data: string } } | null = null;

      if (!userMessage && !hasAudioInput) {
        return res.status(400).json({ error: 'Please speak, upload audio, or type a request.' });
      }

      if (hasAudioInput && audioBase64) {
        const stripped = audioBase64.includes(';base64,')
          ? stripDataUrlPrefix(audioBase64)
          : { mimeType, data: audioBase64 };
        const rawBytes = Buffer.from(stripped.data, 'base64');
        if (rawBytes.length === 0 || rawBytes.length > 10 * 1024 * 1024) {
          return res.status(400).json({ error: 'Audio recording is empty or exceeds 10 MB.' });
        }
        const cleanMime = normalizeGeminiAudioMime(stripped.mimeType || mimeType || 'audio/webm');
        audioInlinePart = {
          inlineData: {
            mimeType: cleanMime,
            data: stripped.data,
          },
        };
      }

      const dialectAnalysis = detectOdiaOrSambalpuriDialect(userMessage);
      const asrDialect = asrMetadata?.detectedDialect;
      const isExplicitNonOdiaSelected =
        voiceLanguage === 'en-IN' ||
        voiceLanguage === 'hi-IN' ||
        voiceLanguage === 'bn-IN' ||
        voiceLanguage === 'te-IN' ||
        voiceLanguage === 'ta-IN';

      const detectedOdiaOrSambalpuri =
        dialectAnalysis.isOdiaScript ||
        dialectAnalysis.isSambalpuriLexical ||
        dialectAnalysis.isRomanizedOdiaOrSambalpuri ||
        asrDialect === 'sambalpuri' ||
        asrDialect === 'odia' ||
        asrDialect === 'odia_english_mixed';

      const enforceOdiaNative =
        !hasAudioInput
          ? isOdiaFamilyPreference(voiceLanguage) ||
            detectedOdiaOrSambalpuri ||
            (!isExplicitNonOdiaSelected &&
              appLang === 'or' &&
              !dialectAnalysis.hasDevanagariOrBengali &&
              !/[\u0C00-\u0C7F\u0B80-\u0BFF]/.test(userMessage))
          : isOdiaFamilyPreference(voiceLanguage) && !isExplicitNonOdiaSelected;

      const resolvedDialect: DetectedDialectCode =
        asrDialect ||
        (dialectAnalysis.isSambalpuriLexical || voiceLanguage === 'sbp-IN'
          ? 'sambalpuri'
          : enforceOdiaNative
            ? dialectAnalysis.suggestedDialect === 'odia_english_mixed'
              ? 'odia_english_mixed'
              : 'odia'
            : dialectAnalysis.suggestedDialect);

      const isSambalpuriTone =
        resolvedDialect === 'sambalpuri' ||
        voiceLanguage === 'sbp-IN' ||
        asrMetadata?.detectedLanguage === 'sbp-IN' ||
        dialectAnalysis.isSambalpuriLexical;

      const targetLangCode = enforceOdiaNative
        ? isSambalpuriTone
          ? 'sbp-IN'
          : 'or-IN'
        : voiceLanguage && voiceLanguage !== 'auto'
          ? voiceLanguage
          : detectScriptLangCode(userMessage, appLang === 'or' ? 'or-IN' : 'en-IN');

      const targetLangInfo = LANGUAGE_LABELS[targetLangCode] ?? LANGUAGE_LABELS['or-IN'];

      const odiaNativeBlock = buildOdiaNativeSystemPromptBlock({
        enforceOdiaNative,
        detectedDialect: resolvedDialect,
        isSambalpuriTone,
        targetLangName: targetLangInfo.name,
      });

      const dualModeRoute = classifyDualModeIntent({
        text: userMessage,
        requestedMode: safeRequestedMode,
        hasAudioInput,
      });

      const modeDirectiveBlock =
        dualModeRoute.resolvedMode === 'chat'
          ? `MODE 2 (CHAT): Conversational tutor only. Do NOT call tools. Answer clearly in 1-2 short spoken sentences.`
          : dualModeRoute.resolvedMode === 'action'
            ? `MODE 1 (ACTION): Execute tools immediately (navigateToModule, calculateMDM, draftDocument, switch_app_language, trigger_app_action). Never give only verbal text for an action.`
            : `DUAL-MODE ROUTING:\n- Action/navigation/MDM/draft → Mode 1 (call tool immediately; chain navigateToModule FIRST then calculateMDM/draftDocument if parameters given).\n- Pure informational question (e.g. "What is photosynthesis?") → Mode 2 (NO tools, direct answer).`;

      const systemInstruction =
        `You are Sahayak AI (ସହାୟକ AI), the warm, ultra-fast voice assistant for School Sahayak (screen="${activeModule}", uiLang="${appLang}"). Modules ONLY: "learner" (subTabs: doubt, library, joyful, studio, planner, assembly, english, career, circulars, mdm, smartgate, omr, subjective, paper, track, studykit, reportcard, timetable, smartbell, energy), "home", "settings".\n` +
        `${modeDirectiveBlock}\n` +
        `${odiaNativeBlock}\n` +
        `STYLE: Reply in 1-2 short, warm, lively spoken sentences with natural commas for breath pacing, zero markdown (*, #, **). Never claim removed modules exist (no farming/mandi/weather/health/finance/traffic/chat).`;

      const contents: Content[] = [];
      const recentHistory = Array.isArray(history) ? history.slice(-4) : [];
      for (const turn of recentHistory) {
        if (!turn?.text) continue;
        contents.push({
          role: turn.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(turn.text).slice(0, 600) }],
        });
      }

      if (audioInlinePart) {
        const audioPromptText =
          dualModeRoute.resolvedMode === 'chat'
            ? `Listen to the attached voice recording. Answer the user's educational or informational question directly in 1-2 clear spoken sentences in the speaker's language. Do NOT invoke any app tools.`
            : dualModeRoute.resolvedMode === 'action'
              ? `Listen to the attached voice recording. If the command includes both navigation and calculation parameters (e.g., "open MDM and calculate for 45 students"), call navigateToModule first, then immediately call calculateMDM or draftDocument, and summarize concisely in 1-2 short spoken sentences.`
              : `Listen carefully to the attached voice recording (Odia, Sambalpuri, Hindi, or English). Apply Dual-Mode Switching Logic + Chained Execution for School Sahayak & Smart Routine: if it is an action/navigation/MDM calculation command, invoke navigateToModule first followed immediately by calculateMDM/draftDocument if needed; if it is purely informational (e.g., "What is photosynthesis?"), default to Mode 2 without calling tools and answer concisely in 1-2 sentences.`;
        contents.push({
          role: 'user',
          parts: [audioInlinePart, { text: audioPromptText }],
        });
      } else {
        let formattedUserTurn = userMessage;
        const normalizedOdia = asrMetadata?.normalizedOdia?.trim();
        if (normalizedOdia && normalizedOdia !== userMessage) {
          formattedUserTurn = `Spoken Utterance: ${userMessage}\nStandard Odia Parse: ${normalizedOdia}`;
        }
        contents.push({
          role: 'user',
          parts: [{ text: formattedUserTurn }],
        });
      }

      const uiActions: AssistantUiAction[] = [];
      const executedTools: ExecutedToolRecord[] = [];
      const docHolder: { doc: GeneratedDocumentPayload | null } = { doc: null };

      const lowLatencyModels = [
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-3.5-flash-lite',
        'gemini-4-hydrogen',
      ] as const;

      const NAV_TOOL_NAMES = new Set(['navigateToModule', 'navigate_app_module', 'switch_app_language']);
      const ACTION_TOOL_NAMES = VOICE_ASSISTANT_TOOLS.map((t) => t.name || '').filter(
        (n) => Boolean(n) && !NAV_TOOL_NAMES.has(n)
      );

      let finalResponseText = '';

      if (dualModeRoute.toolCallingMode === FunctionCallingConfigMode.NONE) {
        const chatResponse = await generateContentWithFallback(
          {
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingBudget: 0 },
            },
          },
          lowLatencyModels
        );
        finalResponseText = (chatResponse.text || '').trim();
      } else {
        for (let round = 0; round < 5; round++) {
          const hasNavExecuted = executedTools.some((t) => NAV_TOOL_NAMES.has(t.name));
          const hasActionExecuted = executedTools.some((t) => !NAV_TOOL_NAMES.has(t.name));

          let roundCallingMode: FunctionCallingConfigMode = FunctionCallingConfigMode.AUTO;
          let allowedFunctionNames: string[] | undefined;

          if (dualModeRoute.isCompoundNavAndAction) {
            if (round === 0 && !hasNavExecuted) {
              roundCallingMode = FunctionCallingConfigMode.ANY;
              allowedFunctionNames = ['navigateToModule'];
            } else if (hasNavExecuted && !hasActionExecuted && round <= 2) {
              roundCallingMode = FunctionCallingConfigMode.ANY;
              allowedFunctionNames = ACTION_TOOL_NAMES;
            } else {
              roundCallingMode = FunctionCallingConfigMode.AUTO;
            }
          } else if (round === 0) {
            roundCallingMode = dualModeRoute.toolCallingMode;
          }

          const response = await generateContentWithFallback(
            {
              contents,
              config: {
                systemInstruction,
                tools: [{ functionDeclarations: VOICE_ASSISTANT_TOOLS }],
                toolConfig: {
                  functionCallingConfig: {
                    mode: roundCallingMode,
                    ...(allowedFunctionNames ? { allowedFunctionNames } : {}),
                  },
                },
                thinkingConfig: { thinkingBudget: 0 },
              },
            },
            lowLatencyModels
          );

          const candidateContent = response.candidates?.[0]?.content;
          const functionCalls = response.functionCalls;

          if (functionCalls && functionCalls.length > 0 && candidateContent) {
            contents.push(candidateContent);

            const orderedCalls = [...functionCalls].sort((a, b) => {
              const aIsNav = NAV_TOOL_NAMES.has(a.name || '') ? 0 : 1;
              const bIsNav = NAV_TOOL_NAMES.has(b.name || '') ? 0 : 1;
              return aIsNav - bIsNav;
            });

            const responseParts = orderedCalls.map((fc) => {
              const toolResult = executeVoiceTool(
                fc.name || '',
                (fc.args as Record<string, unknown>) || {},
                uiActions,
                executedTools,
                docHolder
              );
              return {
                functionResponse: {
                  id: fc.id,
                  name: fc.name || 'unknown',
                  response: { result: toolResult },
                },
              };
            });

            contents.push({
              role: 'user',
              parts: responseParts,
            });
            continue;
          }

          finalResponseText = (response.text || '').trim();
          break;
        }
      }

      const resolvedTranscript = userMessage;

      const cleanReply = finalResponseText
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^#+\s*/gm, '')
        .trim();

      const transcriptAnalysis = detectOdiaOrSambalpuriDialect(resolvedTranscript);
      const shouldGuardOdia =
        (enforceOdiaNative || transcriptAnalysis.isOdiaScript || transcriptAnalysis.isSambalpuriLexical) &&
        !isExplicitNonOdiaSelected &&
        !/[\u0900-\u0963\u0966-\u097F]/.test(resolvedTranscript) &&
        !/^[a-zA-Z0-9\s.,?!₹%/-]+$/.test(resolvedTranscript);

      const aggregatedSteps = executedTools.flatMap((t) => t.steps || []);
      const doc = docHolder.doc;

      let spokenScript = cleanReply;
      if (!spokenScript) {
        spokenScript =
          executedTools.length > 0
            ? executedTools.map((t) => `${t.label}: ${t.summary}.`).join(' ')
            : shouldGuardOdia
              ? 'କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା।'
              : 'Done! How else can I help you?';
      }

      const detectedRespLang = detectScriptLangCode(
        spokenScript,
        asrMetadata?.detectedLanguage || targetLangCode
      );

      const activeMode: 'action' | 'chat' =
        executedTools.length > 0 || uiActions.length > 0
          ? 'action'
          : dualModeRoute.resolvedMode === 'action'
            ? 'action'
            : 'chat';

      return res.json({
        activeMode,
        userTranscript: resolvedTranscript || undefined,
        asrMetadata: asrMetadata || undefined,
        replyText: cleanReply || spokenScript,
        spokenScript,
        steps: aggregatedSteps,
        executedTools,
        uiActions,
        generatedDocument: doc,
        responseLanguage: detectedRespLang,
        detectedDialect: asrMetadata?.detectedDialect || resolvedDialect,
        enforceOdiaNative: shouldGuardOdia,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. ULTRA-LOW-LATENCY STREAMING SSE PIPELINE (gemini-2.5-flash, thinkingBudget: 0)
  // Emits tool UI actions immediately and flushes clause-by-clause text so TTS starts in <600-800ms!
  app.post('/api/voice-assistant/chat-stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const {
        message,
        audioBase64,
        mimeType = 'audio/webm',
        history = [],
        voiceLanguage = 'odia-sambalpuri',
        appLang = 'or',
        activeModule = 'home',
        assistantMode: requestedAssistantMode = 'auto',
      } = req.body as {
        message?: string;
        audioBase64?: string;
        mimeType?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        voiceLanguage?: string;
        appLang?: 'en' | 'or';
        activeModule?: string;
        assistantMode?: AssistantOperationMode;
      };

      const safeRequestedMode: AssistantOperationMode =
        requestedAssistantMode === 'action' || requestedAssistantMode === 'chat'
          ? requestedAssistantMode
          : 'auto';

      const hasAudioInput = typeof audioBase64 === 'string' && audioBase64.trim().length > 0;
      const userMessage = typeof message === 'string' ? message.trim() : '';

      if (!userMessage && !hasAudioInput) {
        sendEvent('error', { error: 'Please speak, upload audio, or type a request.' });
        res.end();
        return;
      }

      let audioInlinePart: { inlineData: { mimeType: string; data: string } } | null = null;
      if (hasAudioInput && audioBase64) {
        const stripped = audioBase64.includes(';base64,')
          ? stripDataUrlPrefix(audioBase64)
          : { mimeType, data: audioBase64 };
        const rawBytes = Buffer.from(stripped.data, 'base64');
        if (rawBytes.length === 0 || rawBytes.length > 10 * 1024 * 1024) {
          sendEvent('error', { error: 'Audio recording is empty or exceeds 10 MB.' });
          res.end();
          return;
        }
        audioInlinePart = {
          inlineData: {
            mimeType: normalizeGeminiAudioMime(stripped.mimeType || mimeType || 'audio/webm'),
            data: stripped.data,
          },
        };
      }

      const dialectAnalysis = detectOdiaOrSambalpuriDialect(userMessage);
      const isExplicitNonOdiaSelected =
        voiceLanguage === 'en-IN' ||
        voiceLanguage === 'hi-IN' ||
        voiceLanguage === 'bn-IN' ||
        voiceLanguage === 'te-IN' ||
        voiceLanguage === 'ta-IN';

      const enforceOdiaNative = !hasAudioInput
        ? isOdiaFamilyPreference(voiceLanguage) ||
          dialectAnalysis.isOdiaScript ||
          dialectAnalysis.isSambalpuriLexical ||
          dialectAnalysis.isRomanizedOdiaOrSambalpuri ||
          (!isExplicitNonOdiaSelected && appLang === 'or' && !dialectAnalysis.hasDevanagariOrBengali)
        : isOdiaFamilyPreference(voiceLanguage) && !isExplicitNonOdiaSelected;

      const isSambalpuriTone =
        voiceLanguage === 'sbp-IN' || dialectAnalysis.isSambalpuriLexical;

      const targetLangCode = enforceOdiaNative
        ? isSambalpuriTone
          ? 'sbp-IN'
          : 'or-IN'
        : voiceLanguage && voiceLanguage !== 'auto'
          ? voiceLanguage
          : detectScriptLangCode(userMessage, appLang === 'or' ? 'or-IN' : 'en-IN');

      const targetLangInfo = LANGUAGE_LABELS[targetLangCode] ?? LANGUAGE_LABELS['or-IN'];
      const odiaNativeBlock = buildOdiaNativeSystemPromptBlock({
        enforceOdiaNative,
        detectedDialect: isSambalpuriTone ? 'sambalpuri' : dialectAnalysis.suggestedDialect,
        isSambalpuriTone,
        targetLangName: targetLangInfo.name,
      });

      const dualModeRoute = classifyDualModeIntent({
        text: userMessage,
        requestedMode: safeRequestedMode,
        hasAudioInput,
      });

      const modeDirectiveBlock =
        dualModeRoute.resolvedMode === 'chat'
          ? `MODE 2 (CHAT): Conversational tutor only. Do NOT call tools. Reply in 1-2 short crisp spoken sentences.`
          : dualModeRoute.resolvedMode === 'action'
            ? `MODE 1 (ACTION): Execute tools immediately (navigateToModule, calculateMDM, draftDocument, switch_app_language, trigger_app_action). Never give only verbal text for an action.`
            : `DUAL-MODE:\n- Action/navigation/MDM/draft → Mode 1 (call tool immediately; chain navigateToModule FIRST then calculateMDM/draftDocument if parameters given).\n- Informational question → Mode 2 (NO tools).`;

      const systemInstruction =
        `You are Sahayak AI (ସହାୟକ AI), an ultra-fast voice assistant for School Sahayak (screen="${activeModule}", uiLang="${appLang}"). Modules ONLY: "learner" (subTabs: doubt, library, joyful, studio, planner, assembly, english, career, circulars, mdm, smartgate, omr, subjective, paper, track, studykit, reportcard, timetable, smartbell, energy), "home", "settings".\n` +
        `${modeDirectiveBlock}\n` +
        `${odiaNativeBlock}\n` +
        `DELIVERY: Start directly with the spoken answer in 1-2 short fluid sentences, zero markdown (*, #, **). No removed modules (farming/weather/health/finance/traffic/chat).`;

      const contents: Content[] = [];
      for (const turn of (Array.isArray(history) ? history.slice(-4) : [])) {
        if (!turn?.text) continue;
        contents.push({
          role: turn.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(turn.text).slice(0, 480) }],
        });
      }

      if (audioInlinePart) {
        contents.push({
          role: 'user',
          parts: [
            audioInlinePart,
            {
              text: `Respond immediately in the speaker's language (1-2 short spoken sentences). Execute School Sahayak / Smart Routine tools if requested; skip tools for general questions.`,
            },
          ],
        });
      } else {
        contents.push({ role: 'user', parts: [{ text: userMessage }] });
      }

      const uiActions: AssistantUiAction[] = [];
      const executedTools: ExecutedToolRecord[] = [];
      const docHolder: { doc: GeneratedDocumentPayload | null } = { doc: null };
      const lowLatencyModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'] as const;
      const NAV_TOOL_NAMES = new Set(['navigateToModule', 'navigate_app_module', 'switch_app_language']);
      const ACTION_TOOL_NAMES = VOICE_ASSISTANT_TOOLS.map((t) => t.name || '').filter(
        (n) => Boolean(n) && !NAV_TOOL_NAMES.has(n)
      );

      let fullText = '';
      let clauseBuffer = '';
      let clauseSeq = 0;

      const sanitizeClause = (s: string) =>
        s
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .replace(/`([^`]+)`/g, '$1')
          .replace(/^#+\s*/gm, '')
          .replace(/[*_#]+/g, '')
          .replace(/<break[^>]*\/?>/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const flushClause = (force = false) => {
        if (!clauseBuffer.trim()) return;
        // Split on natural clause boundaries so TTS starts speaking in <600-800ms
        const boundaryRegex = /([।.?!,;:\n]+)/g;
        let match: RegExpExecArray | null;
        let lastIdx = 0;
        while ((match = boundaryRegex.exec(clauseBuffer)) !== null) {
          const endIdx = match.index + match[0].length;
          const candidate = sanitizeClause(clauseBuffer.slice(lastIdx, endIdx));
          const isMajor = /[।.?!\n]/.test(match[0]);
          if (candidate && (isMajor || candidate.length >= 18)) {
            const cLang = detectScriptLangCode(candidate, targetLangCode);
            sendEvent('clause', { text: candidate, seq: clauseSeq++, responseLanguage: cLang });
            lastIdx = endIdx;
          }
        }
        clauseBuffer = clauseBuffer.slice(lastIdx);

        if (force) {
          const tail = sanitizeClause(clauseBuffer);
          clauseBuffer = '';
          if (tail) {
            const cLang = detectScriptLangCode(tail, targetLangCode);
            sendEvent('clause', { text: tail, seq: clauseSeq++, responseLanguage: cLang });
          }
        }
      };

      const maxRounds = dualModeRoute.toolCallingMode === FunctionCallingConfigMode.NONE ? 1 : 4;
      for (let round = 0; round < maxRounds; round++) {
        if (res.writableEnded || res.destroyed) return;
        const hasNavExecuted = executedTools.some((t) => NAV_TOOL_NAMES.has(t.name));
        const hasActionExecuted = executedTools.some((t) => !NAV_TOOL_NAMES.has(t.name));

        let roundCallingMode: FunctionCallingConfigMode = FunctionCallingConfigMode.AUTO;
        let allowedFunctionNames: string[] | undefined;

        if (dualModeRoute.toolCallingMode === FunctionCallingConfigMode.NONE) {
          roundCallingMode = FunctionCallingConfigMode.NONE;
        } else if (dualModeRoute.isCompoundNavAndAction) {
          if (round === 0 && !hasNavExecuted) {
            roundCallingMode = FunctionCallingConfigMode.ANY;
            allowedFunctionNames = ['navigateToModule'];
          } else if (hasNavExecuted && !hasActionExecuted && round <= 2) {
            roundCallingMode = FunctionCallingConfigMode.ANY;
            allowedFunctionNames = ACTION_TOOL_NAMES;
          }
        } else if (round === 0) {
          roundCallingMode = dualModeRoute.toolCallingMode;
        }

        const { stream } = await generateContentStreamWithFallback(
          {
            contents,
            config: {
              systemInstruction,
              ...(roundCallingMode !== FunctionCallingConfigMode.NONE
                ? {
                    tools: [{ functionDeclarations: VOICE_ASSISTANT_TOOLS }],
                    toolConfig: {
                      functionCallingConfig: {
                        mode: roundCallingMode,
                        ...(allowedFunctionNames ? { allowedFunctionNames } : {}),
                      },
                    },
                  }
                : {}),
              thinkingConfig: { thinkingBudget: 0 },
            },
          },
          lowLatencyModels
        );

        const roundFunctionCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> = [];
        const modelParts: Array<Record<string, unknown>> = [];

        for await (const chunk of stream) {
          if (res.writableEnded || res.destroyed) return;
          if (chunk.functionCalls && chunk.functionCalls.length > 0) {
            for (const fc of chunk.functionCalls) {
              roundFunctionCalls.push({
                id: fc.id,
                name: fc.name,
                args: (fc.args as Record<string, unknown>) || {},
              });
              modelParts.push({ functionCall: fc });
            }
          }
          const deltaText = chunk.text;
          if (deltaText) {
            fullText += deltaText;
            clauseBuffer += deltaText;
            sendEvent('delta', { text: deltaText });
            flushClause(false);
          }
        }

        if (roundFunctionCalls.length > 0) {
          contents.push({
            role: 'model',
            parts: modelParts as Content['parts'],
          });

          const orderedCalls = [...roundFunctionCalls].sort((a, b) => {
            const aNav = NAV_TOOL_NAMES.has(a.name || '') ? 0 : 1;
            const bNav = NAV_TOOL_NAMES.has(b.name || '') ? 0 : 1;
            return aNav - bNav;
          });

          const newUiActions: AssistantUiAction[] = [];
          const responseParts = orderedCalls.map((fc) => {
            const beforeLen = uiActions.length;
            const toolResult = executeVoiceTool(
              fc.name || '',
              fc.args || {},
              uiActions,
              executedTools,
              docHolder
            );
            for (let k = beforeLen; k < uiActions.length; k++) {
              newUiActions.push(uiActions[k]);
            }
            return {
              functionResponse: {
                id: fc.id,
                name: fc.name || 'unknown',
                response: { result: toolResult },
              },
            };
          });

          // Flush UI navigation immediately so screens change BEFORE speech finishes!
          if (newUiActions.length > 0) {
            sendEvent('action', { uiActions: newUiActions });
          }

          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        break;
      }

      flushClause(true);

      const cleanReply = sanitizeClause(fullText);
      const fallbackSpoken =
        executedTools.length > 0
          ? executedTools.map((t) => `${t.label}: ${t.summary}.`).join(' ')
          : enforceOdiaNative
            ? isSambalpuriTone
              ? 'ହଁ ବୋ, ହେଇଗଲା।'
              : 'କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା।'
            : 'Done! How else can I help you?';

      const finalSpoken = cleanReply || fallbackSpoken;
      if (clauseSeq === 0 && finalSpoken) {
        const cLang = detectScriptLangCode(finalSpoken, targetLangCode);
        sendEvent('clause', { text: finalSpoken, seq: 0, responseLanguage: cLang });
      }

      const detectedRespLang = detectScriptLangCode(finalSpoken, targetLangCode);
      const activeMode: 'action' | 'chat' =
        executedTools.length > 0 || uiActions.length > 0
          ? 'action'
          : dualModeRoute.resolvedMode === 'action'
            ? 'action'
            : 'chat';

      sendEvent('done', {
        activeMode,
        userTranscript: userMessage || undefined,
        replyText: finalSpoken,
        spokenScript: finalSpoken,
        steps: executedTools.flatMap((t) => t.steps || []),
        executedTools,
        uiActions,
        generatedDocument: docHolder.doc,
        responseLanguage: detectedRespLang,
        detectedDialect: isSambalpuriTone ? 'sambalpuri' : dialectAnalysis.suggestedDialect,
        enforceOdiaNative,
      });
      res.end();
    } catch (err) {
      const { message } = formatGeminiError(err);
      sendEvent('error', { error: message });
      res.end();
    }
  });
}
