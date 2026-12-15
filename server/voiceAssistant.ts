import type { Express } from 'express';
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import {
  formatGeminiError,
  generateContentWithFallback,
  stripDataUrlPrefix,
} from './gemini.ts';
import {
  buildOdiaNativeSystemPromptBlock,
  detectOdiaOrSambalpuriDialect,
  enforceOdiaScriptOutput,
  isOdiaFamilyPreference,
  transcribeOdiaSambalpuriAudio,
  type DetectedDialectCode,
  type GlossaryMatch,
} from './odiaSambalpuriAsr.ts';
import {
  calculateAge,
  calculateBmi,
  calculateConstructionEstimate,
  calculateDepositROI,
  calculateIncomeTax,
  convertUnitValue,
  DEFAULT_CURRENCY_UNITS,
  LAND_UNITS,
  MASS_UNITS,
  type CompoundingFreq,
  type DepositType,
} from '../src/utils/calculatorEngine.ts';
import {
  calculateFertilizerPlan,
  type AreaUnit,
  type CropType,
} from '../src/utils/fertilizer.ts';
import {
  getMandiCropRates,
  MANDI_STATES,
} from '../src/data/odishaMandiPrices.ts';
import { getVerifiedBuyersForCrop } from '../src/data/offlineAiDemoCache.ts';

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
// LANGUAGE & VOICE HELPERS
// ============================================================================
const LANGUAGE_LABELS: Record<string, { name: string; style: string }> = {
  'odia-sambalpuri': {
    name: 'Native Odia & Sambalpuri (ଓଡ଼ିଆ / ସମ୍ବଲପୁରୀ — strict Odia Unicode script)',
    style:
      'Speak in warm, crystal-clear native Odisha Odia / Sambalpuri cadence (or-IN) with authentic local phonetics, friendly rural warmth, and crisp reading of numbers, rupees, units, and steps.',
  },
  auto: {
    name: 'Same language as the user (auto-detect with Odia & Sambalpuri priority: Odia, Sambalpuri, English, Hindi, Bengali, Telugu, Tamil)',
    style:
      'Speak warmly, clearly, and naturally in the exact language of the text with authentic Indian pronunciation and clear pacing for numbers and steps.',
  },
  'en-IN': {
    name: 'Clear, accessible Indian English',
    style:
      'Speak in warm, articulate, friendly Indian English (en-IN) with natural cadence and crystal-clear reading of numbers, rupees, units, and steps.',
  },
  'or-IN': {
    name: 'Natural Odia script (ଓଡ଼ିଆ)',
    style:
      'Speak in warm, crystal-clear native Odia (or-IN) from Odisha with natural phonetics, gentle cadence, and clear pronunciation of numbers and terms.',
  },
  'sbp-IN': {
    name: 'Natural Sambalpuri / Western Odisha dialect written in Odia script (ସମ୍ବଲପୁରୀ)',
    style:
      'Speak in warm, natural Western Odisha Sambalpuri / Odia cadence with authentic rural clarity, friendly tone, and clear pronunciation of numbers.',
  },
  'hi-IN': {
    name: 'Natural Hindi in Devanagari script (हिन्दी)',
    style:
      'Speak in warm, clear, natural Hindi (hi-IN) with friendly cadence and accurate reading of Indian currency, steps, and official terms.',
  },
  'bn-IN': {
    name: 'Natural Bengali script (বাংলা)',
    style: 'Speak in warm, clear, natural Bengali (bn-IN) with expressive everyday pacing.',
  },
  'te-IN': {
    name: 'Natural Telugu script (తెలుగు)',
    style: 'Speak in warm, clear, natural Telugu (te-IN) with crisp pronunciation.',
  },
  'ta-IN': {
    name: 'Natural Tamil script (தமிழ்)',
    style: 'Speak in warm, clear, natural Tamil (ta-IN) with crisp pronunciation.',
  },
};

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
// EXTRA CONVERTERS (LENGTH & TEMPERATURE) COMBINED WITH calculatorEngine.ts
// ============================================================================
const LENGTH_TO_METERS: Record<string, number> = {
  m: 1,
  meter: 1,
  meters: 1,
  km: 1000,
  kilometer: 1000,
  kilometers: 1000,
  cm: 0.01,
  centimeter: 0.01,
  mm: 0.001,
  ft: 0.3048,
  feet: 0.3048,
  foot: 0.3048,
  inch: 0.0254,
  inches: 0.0254,
  in: 0.0254,
  yard: 0.9144,
  yd: 0.9144,
  mile: 1609.344,
  miles: 1609.344,
};

function normalizeUnitAlias(raw: string): string {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  const map: Record<string, string> = {
    decimals: 'decimal',
    dec: 'decimal',
    acres: 'acre',
    hectares: 'hectare',
    ha: 'hectare',
    squarefeet: 'sqft',
    'sq.ft': 'sqft',
    squarefoot: 'sqft',
    squaremeter: 'sqm',
    squaremeters: 'sqm',
    'sq.m': 'sqm',
    gunthas: 'guntha',
    bighas: 'bigha',
    kilogram: 'kg',
    kilograms: 'kg',
    kilo: 'kg',
    gram: 'g',
    grams: 'g',
    quintals: 'quintal',
    qtl: 'quintal',
    ton: 'tonne',
    tons: 'tonne',
    tonnes: 'tonne',
    metricton: 'tonne',
    pound: 'lb',
    pounds: 'lb',
    lbs: 'lb',
    ounce: 'oz',
    ounces: 'oz',
    rupee: 'INR',
    rupees: 'INR',
    inr: 'INR',
    rs: 'INR',
    dollar: 'USD',
    dollars: 'USD',
    usd: 'USD',
    euro: 'EUR',
    euros: 'EUR',
    eur: 'EUR',
    gbp: 'GBP',
    aed: 'AED',
    aud: 'AUD',
    jpy: 'JPY',
    celsius: 'c',
    centigrade: 'c',
    '°c': 'c',
    fahrenheit: 'f',
    '°f': 'f',
    kelvin: 'k',
  };
  return map[s] ?? s;
}

// ============================================================================
// GEMINI FUNCTION DECLARATIONS (12 LIVE APP + CALC + CONVERSION + DOC TOOLS)
// ============================================================================
const VOICE_ASSISTANT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'navigate_app_module',
    description:
      'Navigate the user inside Sahayata Hub to any module or service screen. Use when the user asks to open, go to, show, or visit any section of the app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: {
          type: Type.STRING,
          description:
            'Target module ID: home, krishi (farming/soil/crop disease/mandi), learner (school/attendance/omr/science quest/smart bell), vision (smart camera reader), weather (Odisha weather & alerts), sign (sign language bridge), calculator (finance tracker, FD/RD investment calculator, AI advisor, tax, construction, unit converters), swasthya (health & symptom triage), routine (alarms & reminders), traffic (road & traffic AI), energy (classroom/home energy alert demo), regional (Sambalpuri/Odia social chat & dictionary), helpdesk, kaushal (skill training), rojgar (local jobs), civic (grievance reporting), career (jobs & scholarships), schemes (govt schemes like PM-KISAN, KALIA, Subhadra).',
        },
        reason: {
          type: Type.STRING,
          description: 'Brief explanation of why this module is being opened.',
        },
      },
      required: ['moduleId'],
    },
  },
  {
    name: 'switch_app_language',
    description: 'Switch the Sahayata Hub interface language between English (en) and Odia (or).',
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
      'Trigger a live app action such as starting/closing the camera, capturing a photo, opening the smart school bell scheduler, or toggling Offline Demo Mode.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: start_camera, capture_photo, close_camera, open_smart_bell, enable_offline_demo, disable_offline_demo.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'calculate_investment_roi',
    description:
      'Calculate exact Fixed Deposit (FD) or Recurring Deposit (RD) maturity value, total invested, total interest earned, and effective yield using Indian bank compounding.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          description: '"fd" for Fixed Deposit (lump sum) or "rd" for Recurring Deposit (monthly).',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Principal amount in INR for FD, or monthly deposit in INR for RD.',
        },
        annualRatePct: {
          type: Type.NUMBER,
          description: 'Annual interest rate percentage, e.g. 7.1.',
        },
        years: {
          type: Type.NUMBER,
          description: 'Tenure in whole years.',
        },
        months: {
          type: Type.NUMBER,
          description: 'Optional extra months (0 to 11). Defaults to 0.',
        },
        seniorCitizenBonus: {
          type: Type.BOOLEAN,
          description: 'Whether to add +0.50% senior citizen interest bonus.',
        },
      },
      required: ['type', 'amount', 'annualRatePct', 'years'],
    },
  },
  {
    name: 'calculate_income_tax',
    description:
      'Calculate and compare India FY 2025-26 New Tax Regime vs Old Tax Regime payable tax, standard deduction, Section 87A rebate, recommended regime, and exact annual savings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        annualIncome: {
          type: Type.NUMBER,
          description: 'Gross annual income in INR.',
        },
        isSalaried: {
          type: Type.BOOLEAN,
          description: 'True if salaried/pensioner (applies standard deduction). Defaults to true.',
        },
        deduction80C: {
          type: Type.NUMBER,
          description: 'Section 80C deductions (PPF, LIC, ELSS, etc., up to 150000). Defaults to 0.',
        },
        deduction80D: {
          type: Type.NUMBER,
          description: 'Section 80D health insurance deduction. Defaults to 0.',
        },
        otherDeductions: {
          type: Type.NUMBER,
          description: 'Other Old Regime deductions (HRA, home loan interest, NPS). Defaults to 0.',
        },
        ageBracket: {
          type: Type.STRING,
          description: '"below60", "60to80", or "above80". Defaults to "below60".',
        },
      },
      required: ['annualIncome'],
    },
  },
  {
    name: 'calculate_construction_estimate',
    description:
      'Estimate brickwork, cement bags, sand cft, flooring tiles, and itemized INR construction cost for a room or wall.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        wallLengthFt: { type: Type.NUMBER, description: 'Total wall length in feet.' },
        wallHeightFt: { type: Type.NUMBER, description: 'Wall height in feet (default 10).' },
        wallThicknessInch: {
          type: Type.NUMBER,
          description: 'Wall thickness: 9 (full brick) or 4.5 (partition). Default 9.',
        },
        floorAreaSqFt: {
          type: Type.NUMBER,
          description: 'Floor area for tiling in sq.ft (default 0 if wall only).',
        },
        includePlaster: {
          type: Type.BOOLEAN,
          description: 'Include both-side cement plaster. Defaults to true.',
        },
      },
      required: ['wallLengthFt'],
    },
  },
  {
    name: 'calculate_fertilizer_plan',
    description:
      'Calculate exact ICAR/OUAT fertilizer quantities (Urea, DAP, MOP, Zinc Sulphate in kg and 50kg bags, plus agricultural lime if acidic) from crop, land area, and soil NPK/pH values.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        crop: {
          type: Type.STRING,
          description: 'One of: paddy, wheat, maize, groundnut, pulses, vegetables, sugarcane.',
        },
        area: { type: Type.NUMBER, description: 'Field area number.' },
        unit: { type: Type.STRING, description: '"acres" or "hectares". Defaults to "acres".' },
        nitrogen: { type: Type.NUMBER, description: 'Available Soil N in kg/ha (default 210).' },
        phosphorus: { type: Type.NUMBER, description: 'Available Soil P in kg/ha (default 14).' },
        potassium: { type: Type.NUMBER, description: 'Available Soil K in kg/ha (default 145).' },
        ph: { type: Type.NUMBER, description: 'Soil pH (default 5.8).' },
        organicCarbon: { type: Type.NUMBER, description: 'Organic Carbon % (default 0.45).' },
      },
      required: ['crop', 'area'],
    },
  },
  {
    name: 'convert_units',
    description:
      'Convert values between Land units (decimal, acre, hectare, sqft, sqm, guntha, bigha), Mass/Weight units (kg, g, quintal, tonne, lb, oz), Currency (INR, USD, EUR, GBP, AED, AUD, JPY), Temperature (c, f, k), or Length (km, m, cm, ft, inch, mile).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'One of: land, mass, currency, temperature, length.',
        },
        value: { type: Type.NUMBER, description: 'Numeric value to convert.' },
        fromUnit: { type: Type.STRING, description: 'Source unit, e.g. acre, decimal, quintal, USD, c, km.' },
        toUnit: { type: Type.STRING, description: 'Target unit, e.g. decimal, sqft, kg, INR, f, ft.' },
      },
      required: ['category', 'value', 'fromUnit', 'toUnit'],
    },
  },
  {
    name: 'calculate_health_metrics',
    description:
      'Calculate BMI (Body Mass Index, healthy weight range, wellness advice) OR calculate exact Age (years, months, days, weekday born, days to next birthday).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        metricType: {
          type: Type.STRING,
          description: '"bmi" or "age".',
        },
        weightKg: { type: Type.NUMBER, description: 'Weight in kg (for bmi).' },
        heightCm: { type: Type.NUMBER, description: 'Height in cm (for bmi).' },
        dobIso: {
          type: Type.STRING,
          description: 'Date of birth in YYYY-MM-DD format (for age).',
        },
      },
      required: ['metricType'],
    },
  },
  {
    name: 'lookup_mandi_prices_and_buyers',
    description:
      'Look up live Odisha Mandi crop prices (Modal, Min, Max, Govt MSP), calculate harvest lot payout, and find the top verified direct buyer offer (FPO / Rice Mill / PACS).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        district: {
          type: Type.STRING,
          description: 'District name, e.g. Subarnapur, Sambalpur, Bargarh, Cuttack, Balangir, Koraput, Puri, Ganjam.',
        },
        cropQuery: {
          type: Type.STRING,
          description: 'Crop name to search, e.g. paddy, moong, arhar, groundnut, potato, tomato, onion, mustard.',
        },
        quantityQuintals: {
          type: Type.NUMBER,
          description: 'Optional farmer harvest lot size in quintals (default 10).',
        },
      },
      required: ['cropQuery'],
    },
  },
  {
    name: 'calculate_mdm_ration_bill',
    description:
      'Calculate PM POSHAN (Mid-Day Meal / MDM) rice requirement in kg and exact cooking cost bill in INR for Primary (Class 1-5) and Upper Primary (Class 6-8) school attendance.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        primaryStudents: {
          type: Type.NUMBER,
          description: 'Number of Class 1-5 students present (100g rice + ₹6.19 cooking cost per student/day).',
        },
        upperPrimaryStudents: {
          type: Type.NUMBER,
          description: 'Number of Class 6-8 students present (150g rice + ₹9.29 cooking cost per student/day).',
        },
        days: {
          type: Type.NUMBER,
          description: 'Number of school meal days (default 1).',
        },
      },
      required: ['primaryStudents'],
    },
  },
  {
    name: 'generate_official_document',
    description:
      'Draft a complete, ready-to-print official application, letter, school circular, civic grievance petition, farmer loan/KCC request, or summary document in the user’s language, along with clear submission steps. Always use this tool whenever the user asks to write, draft, create, or generate a letter, application, notice, circular, certificate request, or report.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentType: {
          type: Type.STRING,
          description:
            'Type of document, e.g. Leave Application, Civic Grievance Letter, School Circular, KCC Crop Loan Application, Income Certificate Request, Mandi Sale Summary.',
        },
        title: { type: Type.STRING, description: 'Clear document title in the target language.' },
        recipient: {
          type: Type.STRING,
          description: 'Addressee line, e.g. The Headmaster / Block Development Officer / Branch Manager.',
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
          description: '2 to 4 clear, numbered practical next steps to submit or use this document.',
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
  label: string;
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

function executeVoiceTool(
  name: string,
  rawArgs: Record<string, unknown>,
  uiActions: AssistantUiAction[],
  executedTools: ExecutedToolRecord[],
  docHolder: { doc: GeneratedDocumentPayload | null }
): Record<string, unknown> {
  const args = rawArgs ?? {};

  switch (name) {
    case 'navigate_app_module': {
      const moduleId = String(args.moduleId || 'home').trim().toLowerCase();
      const allowed = new Set([
        'home',
        'krishi',
        'learner',
        'vision',
        'weather',
        'sign',
        'calculator',
        'swasthya',
        'routine',
        'traffic',
        'energy',
        'regional',
        'helpdesk',
        'kaushal',
        'rojgar',
        'civic',
        'career',
        'schemes',
      ]);
      const validModule = allowed.has(moduleId) ? moduleId : 'home';
      uiActions.push({
        type: 'navigate',
        payload: validModule,
        label: `Open ${validModule}`,
      });
      executedTools.push({
        name,
        label: 'App Navigation',
        summary: `Navigating directly to ${validModule}`,
      });
      return {
        status: 'navigated',
        moduleId: validModule,
        reason: String(args.reason || ''),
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
      const action = String(args.action || '').trim();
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

    case 'calculate_investment_roi': {
      const type: DepositType = String(args.type || 'fd').toLowerCase() === 'rd' ? 'rd' : 'fd';
      const amount = Math.max(100, Number(args.amount) || 100000);
      const annualRatePct = Math.max(0.5, Math.min(25, Number(args.annualRatePct) || 7.1));
      const years = Math.max(0, Math.min(40, Number(args.years) || 5));
      const months = Math.max(0, Math.min(11, Number(args.months) || 0));
      const seniorCitizenBonus = Boolean(args.seniorCitizenBonus);
      const compoundingPerYear: CompoundingFreq = 4;

      const res = calculateDepositROI({
        type,
        amount,
        annualRatePct,
        years,
        months,
        compoundingPerYear,
        seniorCitizenBonus,
      });

      const steps = [
        `Deposit type: ${type.toUpperCase()} with ${
          type === 'fd' ? `₹${amount.toLocaleString('en-IN')} lump sum` : `₹${amount.toLocaleString('en-IN')}/month`
        } for ${years} years${months > 0 ? ` ${months} months` : ''}.`,
        `Effective annual rate: ${res.effectiveRatePct}% p.a. (quarterly Indian bank compounding${
          seniorCitizenBonus ? ', including +0.50% senior citizen bonus' : ''
        }).`,
        `Total invested: ₹${Math.round(res.totalInvested).toLocaleString('en-IN')}; Total interest earned: ₹${Math.round(
          res.totalInterest
        ).toLocaleString('en-IN')}.`,
        `Final Maturity Value: ₹${Math.round(res.maturityValue).toLocaleString('en-IN')} (Effective annual yield: ${
          res.effectiveAnnualYieldPct
        }%).`,
      ];

      executedTools.push({
        name,
        label: `${type.toUpperCase()} Investment Calculator`,
        summary: `Maturity ₹${Math.round(res.maturityValue).toLocaleString('en-IN')} (+₹${Math.round(
          res.totalInterest
        ).toLocaleString('en-IN')} interest)`,
        steps,
      });

      return {
        type: type.toUpperCase(),
        effectiveRatePct: res.effectiveRatePct,
        totalInvestedInr: Math.round(res.totalInvested),
        totalInterestInr: Math.round(res.totalInterest),
        maturityValueInr: Math.round(res.maturityValue),
        effectiveAnnualYieldPct: res.effectiveAnnualYieldPct,
        steps,
      };
    }

    case 'calculate_income_tax': {
      const annualIncome = Math.max(0, Number(args.annualIncome) || 1200000);
      const isSalaried = args.isSalaried === undefined ? true : Boolean(args.isSalaried);
      const deduction80C = Math.max(0, Number(args.deduction80C) || 0);
      const deduction80D = Math.max(0, Number(args.deduction80D) || 0);
      const otherDeductions = Math.max(0, Number(args.otherDeductions) || 0);
      const rawAge = String(args.ageBracket || 'below60');
      const ageBracket: 'below60' | '60to80' | 'above80' =
        rawAge === '60to80' || rawAge === 'above80' ? rawAge : 'below60';

      const tax = calculateIncomeTax({
        annualIncome,
        isSalaried,
        deduction80C,
        deduction80D,
        otherDeductions,
        ageBracket,
      });

      const steps = [
        `Gross Annual Income: ₹${Math.round(annualIncome).toLocaleString('en-IN')} (${isSalaried ? 'Salaried/Pensioner' : 'Non-Salaried'}).`,
        `New Tax Regime (FY 2025-26): Taxable income ₹${Math.round(tax.newRegime.taxableIncome).toLocaleString(
          'en-IN'
        )}, total tax payable ₹${Math.round(tax.newRegime.totalTax).toLocaleString('en-IN')}.`,
        `Old Tax Regime: Taxable income ₹${Math.round(tax.oldRegime.taxableIncome).toLocaleString(
          'en-IN'
        )}, total tax payable ₹${Math.round(tax.oldRegime.totalTax).toLocaleString('en-IN')}.`,
        `Recommendation: ${
          tax.recommended === 'equal'
            ? 'Both regimes have identical tax.'
            : `${tax.recommended === 'new' ? 'New Regime' : 'Old Regime'} saves ₹${Math.round(
                tax.savingsAmount
              ).toLocaleString('en-IN')} per year.`
        }`,
      ];

      executedTools.push({
        name,
        label: 'Income Tax Calculator (FY 25-26)',
        summary:
          tax.recommended === 'equal'
            ? `Tax ₹${Math.round(tax.newRegime.totalTax).toLocaleString('en-IN')} (Equal)`
            : `${tax.recommended === 'new' ? 'New' : 'Old'} Regime saves ₹${Math.round(
                tax.savingsAmount
              ).toLocaleString('en-IN')}`,
        steps,
      });

      return {
        newRegimeTotalTaxInr: Math.round(tax.newRegime.totalTax),
        oldRegimeTotalTaxInr: Math.round(tax.oldRegime.totalTax),
        recommendedRegime: tax.recommended,
        annualSavingsInr: Math.round(tax.savingsAmount),
        steps,
      };
    }

    case 'calculate_construction_estimate': {
      const wallLengthFt = Math.max(1, Number(args.wallLengthFt) || 40);
      const wallHeightFt = Math.max(1, Number(args.wallHeightFt) || 10);
      const wallThicknessInch: 4.5 | 9 = Number(args.wallThicknessInch) === 4.5 ? 4.5 : 9;
      const floorAreaSqFt = Math.max(0, Number(args.floorAreaSqFt) || 0);
      const includePlaster = args.includePlaster === undefined ? true : Boolean(args.includePlaster);

      const est = calculateConstructionEstimate({
        wallLengthFt,
        wallHeightFt,
        wallThicknessInch,
        deductionAreaSqFt: 0,
        mortarRatio: '1:5',
        includePlaster,
        floorAreaSqFt,
        tileWidthFt: 2,
        tileLengthFt: 2,
        tileWastagePct: 10,
        brickRate: 9,
        cementBagRate: 410,
        sandCftRate: 65,
        tileSqFtRate: 55,
        laborSqFtRate: 35,
      });

      const steps = [
        `Net Wall Area: ${est.netWallAreaSqFt} sq.ft (${wallThicknessInch}" brick wall${includePlaster ? ' with both-side plaster' : ''}).`,
        `Bricks needed (incl. 5% wastage): ${est.bricksWithWastage.toLocaleString('en-IN')} bricks.`,
        `Cement & Sand: ${est.totalCementBags} bags (50kg) cement and ${est.totalSandCft} cft sand.`,
        floorAreaSqFt > 0
          ? `Flooring (${floorAreaSqFt} sq.ft): ${est.tilesWithWastage} tiles (${est.tileBoxes} boxes).`
          : 'Flooring: Not included.',
        `Estimated Total Budget (materials + labor): ₹${est.costs.total.toLocaleString('en-IN')}.`,
      ];

      executedTools.push({
        name,
        label: 'Construction Estimator',
        summary: `${est.bricksWithWastage} bricks · ${est.totalCementBags} cement bags · ₹${est.costs.total.toLocaleString('en-IN')}`,
        steps,
      });

      return { ...est, steps };
    }

    case 'calculate_fertilizer_plan': {
      const rawCrop = String(args.crop || 'paddy').toLowerCase();
      const validCrops: CropType[] = [
        'paddy',
        'wheat',
        'maize',
        'groundnut',
        'pulses',
        'vegetables',
        'sugarcane',
      ];
      const crop: CropType = validCrops.includes(rawCrop as CropType)
        ? (rawCrop as CropType)
        : 'paddy';
      const area = Math.max(0.1, Number(args.area) || 2);
      const unit: AreaUnit = String(args.unit || 'acres').toLowerCase().startsWith('h')
        ? 'hectares'
        : 'acres';
      const nitrogen = Number(args.nitrogen) || 210;
      const phosphorus = Number(args.phosphorus) || 14;
      const potassium = Number(args.potassium) || 145;
      const ph = Number(args.ph) || 5.8;
      const organicCarbon = Number(args.organicCarbon) || 0.45;

      const plan = calculateFertilizerPlan({
        crop,
        area,
        unit,
        nitrogen,
        phosphorus,
        potassium,
        ph,
        organicCarbon,
      });

      const steps = [
        `Field: ${plan.areaInAcres} acres (${plan.areaInHectares} ha) of ${crop}. Soil status — N: ${plan.nStatus}, P: ${plan.pStatus}, K: ${plan.kStatus}, pH: ${plan.phStatus}.`,
        `Urea (46% N): ${plan.ureaKg} kg (approx. ${plan.ureaBags} bags of 50 kg).`,
        `DAP (18-46-0): ${plan.dapKg} kg (approx. ${plan.dapBags} bags of 50 kg).`,
        `MOP (60% K2O): ${plan.mopKg} kg (approx. ${plan.mopBags} bags of 50 kg) + Zinc Sulphate: ${plan.zincKg} kg.`,
        plan.limeNeededKg > 0
          ? `Soil is acidic (pH ${ph}): apply ${plan.limeNeededKg} kg Agricultural Lime during land preparation.`
          : 'Soil pH is suitable; no agricultural lime required.',
      ];

      executedTools.push({
        name,
        label: 'Soil NPK Fertilizer Plan',
        summary: `Urea ${plan.ureaKg}kg · DAP ${plan.dapKg}kg · MOP ${plan.mopKg}kg`,
        steps,
      });

      return { ...plan, steps };
    }

    case 'convert_units': {
      const category = String(args.category || 'land').toLowerCase();
      const value = Number(args.value);
      const safeVal = Number.isFinite(value) ? value : 1;
      const fromUnit = normalizeUnitAlias(String(args.fromUnit || ''));
      const toUnit = normalizeUnitAlias(String(args.toUnit || ''));

      let converted = 0;
      let formulaNote = '';

      if (category === 'temperature') {
        const f = fromUnit.toLowerCase();
        const t = toUnit.toLowerCase();
        let celsius = safeVal;
        if (f === 'f') celsius = ((safeVal - 32) * 5) / 9;
        else if (f === 'k') celsius = safeVal - 273.15;

        if (t === 'f') converted = (celsius * 9) / 5 + 32;
        else if (t === 'k') converted = celsius + 273.15;
        else converted = celsius;
        converted = Math.round(converted * 100) / 100;
        formulaNote = `${safeVal}°${f.toUpperCase()} = ${converted}°${t.toUpperCase()}`;
      } else if (category === 'length') {
        const fromM = LENGTH_TO_METERS[fromUnit.toLowerCase()] ?? 1;
        const toM = LENGTH_TO_METERS[toUnit.toLowerCase()] ?? 1;
        converted = Math.round(((safeVal * fromM) / toM) * 10000) / 10000;
        formulaNote = `${safeVal} ${fromUnit} = ${converted} ${toUnit}`;
      } else if (category === 'mass') {
        converted =
          Math.round(convertUnitValue(safeVal, fromUnit.toLowerCase(), toUnit.toLowerCase(), MASS_UNITS) * 10000) /
          10000;
        formulaNote = `${safeVal} ${fromUnit} = ${converted} ${toUnit}`;
      } else if (category === 'currency') {
        converted =
          Math.round(
            convertUnitValue(safeVal, fromUnit.toUpperCase(), toUnit.toUpperCase(), DEFAULT_CURRENCY_UNITS) * 100
          ) / 100;
        formulaNote = `${safeVal} ${fromUnit.toUpperCase()} = ${converted.toLocaleString('en-IN')} ${toUnit.toUpperCase()}`;
      } else {
        converted =
          Math.round(convertUnitValue(safeVal, fromUnit.toLowerCase(), toUnit.toLowerCase(), LAND_UNITS) * 10000) /
          10000;
        formulaNote = `${safeVal} ${fromUnit} = ${converted.toLocaleString('en-IN')} ${toUnit}`;
      }

      const steps = [
        `Category: ${category.toUpperCase()} conversion`,
        `Exact result: ${formulaNote}`,
      ];

      executedTools.push({
        name,
        label: 'Unit Converter',
        summary: formulaNote,
        steps,
      });

      return {
        category,
        inputValue: safeVal,
        fromUnit,
        toUnit,
        convertedValue: converted,
        formattedResult: formulaNote,
        steps,
      };
    }

    case 'calculate_health_metrics': {
      const metricType = String(args.metricType || 'bmi').toLowerCase();
      if (metricType === 'age') {
        const dobIso = String(args.dobIso || '2000-01-01');
        const todayIso = new Date().toISOString().slice(0, 10);
        const age = calculateAge(dobIso, todayIso);
        const steps = age.valid
          ? [
              `Date of Birth: ${dobIso} (born on a ${age.bornWeekday}).`,
              `Exact Age: ${age.years} years, ${age.months} months, and ${age.days} days (${age.totalDays.toLocaleString('en-IN')} total days).`,
              `Next birthday is in ${age.nextBirthdayDays} days.`,
            ]
          : ['Please provide a valid date of birth in YYYY-MM-DD format.'];

        executedTools.push({
          name,
          label: 'Exact Age Calculator',
          summary: age.valid ? `${age.years}y ${age.months}m ${age.days}d` : 'Invalid date',
          steps,
        });
        return { ...age, steps };
      }

      const weightKg = Math.max(10, Number(args.weightKg) || 65);
      const heightCm = Math.max(60, Number(args.heightCm) || 168);
      const bmi = calculateBmi(weightKg, heightCm);
      const steps = [
        `Inputs: Weight ${weightKg} kg, Height ${heightCm} cm.`,
        `Calculated BMI: ${bmi.bmi} (${bmi.labelEn}).`,
        `Healthy weight range for ${heightCm} cm: ${bmi.healthyMinKg} kg to ${bmi.healthyMaxKg} kg.`,
        `Guidance: ${bmi.adviceEn}`,
      ];

      executedTools.push({
        name,
        label: 'BMI Health Calculator',
        summary: `BMI ${bmi.bmi} · ${bmi.labelEn}`,
        steps,
      });
      return { ...bmi, steps };
    }

    case 'lookup_mandi_prices_and_buyers': {
      const distQuery = String(args.district || 'subarnapur').toLowerCase();
      const cropQuery = String(args.cropQuery || 'paddy').toLowerCase();
      const qty = Math.max(1, Number(args.quantityQuintals) || 10);

      const odisha = MANDI_STATES[0];
      const matchedDistrict =
        odisha.districts.find(
          (d) =>
            d.id.toLowerCase().includes(distQuery) ||
            d.nameEn.toLowerCase().includes(distQuery)
        ) ?? odisha.districts[0];

      const rates = getMandiCropRates({
        stateId: odisha.id,
        districtId: matchedDistrict.id,
        mandiId: matchedDistrict.markets[0]?.id ?? 'all',
      });

      const cropRate =
        rates.find(
          (r) =>
            r.nameEn.toLowerCase().includes(cropQuery) ||
            r.cropId.toLowerCase().includes(cropQuery) ||
            r.nameOr.includes(cropQuery)
        ) ?? rates[0];

      const buyers = getVerifiedBuyersForCrop({
        districtId: matchedDistrict.id,
        category: cropRate.category,
        modalPrice: cropRate.modalPrice,
        mspPrice: cropRate.mspPrice,
      });
      const topBuyer = buyers[0];

      const mandiPayout = Math.round(cropRate.modalPrice * qty);
      const buyerPayout = topBuyer ? Math.round(topBuyer.offerPrice * qty) : mandiPayout;

      const steps = [
        `District & Mandi: ${matchedDistrict.nameEn} (${cropRate.mandiNameEn}) · Crop: ${cropRate.nameEn} (${cropRate.varietyEn}).`,
        `Today's Rate: Modal ₹${cropRate.modalPrice}/Qtl (Min ₹${cropRate.minPrice}, Max ₹${cropRate.maxPrice})${
          cropRate.mspPrice ? ` · Govt MSP ₹${cropRate.mspPrice}/Qtl` : ''
        }.`,
        `Estimated Payout for ${qty} Qtl at Mandi: ₹${mandiPayout.toLocaleString('en-IN')}.`,
        topBuyer
          ? `Top Verified Direct Buyer: ${topBuyer.nameEn} offering ₹${topBuyer.offerPrice}/Qtl (₹${buyerPayout.toLocaleString(
              'en-IN'
            )} total · ${topBuyer.paymentSpeedEn}).`
          : 'Check Mandi Board for local buyers.',
      ];

      executedTools.push({
        name,
        label: 'Mandi Price & Buyer Lookup',
        summary: `${cropRate.nameEn}: ₹${cropRate.modalPrice}/Qtl · Top Buyer ₹${topBuyer?.offerPrice ?? cropRate.modalPrice}/Qtl`,
        steps,
      });

      return {
        district: matchedDistrict.nameEn,
        mandi: cropRate.mandiNameEn,
        cropName: cropRate.nameEn,
        modalPricePerQtl: cropRate.modalPrice,
        minPricePerQtl: cropRate.minPrice,
        maxPricePerQtl: cropRate.maxPrice,
        mspPricePerQtl: cropRate.mspPrice,
        quantityQuintals: qty,
        mandiLotPayoutInr: mandiPayout,
        topVerifiedBuyer: topBuyer
          ? {
              name: topBuyer.nameEn,
              offerPricePerQtl: topBuyer.offerPrice,
              lotPayoutInr: buyerPayout,
              paymentSpeed: topBuyer.paymentSpeedEn,
              pickupSupport: topBuyer.pickupSupport,
            }
          : null,
        steps,
      };
    }

    case 'calculate_mdm_ration_bill': {
      const primary = Math.max(0, Math.round(Number(args.primaryStudents) || 0));
      const upper = Math.max(0, Math.round(Number(args.upperPrimaryStudents) || 0));
      const days = Math.max(1, Math.round(Number(args.days) || 1));

      const primaryRiceKg = Math.round(primary * 0.1 * days * 100) / 100;
      const upperRiceKg = Math.round(upper * 0.15 * days * 100) / 100;
      const totalRiceKg = Math.round((primaryRiceKg + upperRiceKg) * 100) / 100;

      const primaryCostInr = Math.round(primary * 6.19 * days * 100) / 100;
      const upperCostInr = Math.round(upper * 9.29 * days * 100) / 100;
      const totalCostInr = Math.round((primaryCostInr + upperCostInr) * 100) / 100;

      const steps = [
        `Attendance: ${primary} Primary (Class 1–5) + ${upper} Upper Primary (Class 6–8) students for ${days} day(s).`,
        `Rice Allocation: ${primaryRiceKg} kg (Primary @ 100g) + ${upperRiceKg} kg (Upper Primary @ 150g) = ${totalRiceKg} kg total rice.`,
        `Cooking Cost (PM POSHAN): ₹${primaryCostInr.toFixed(2)} (Primary @ ₹6.19) + ₹${upperCostInr.toFixed(
          2
        )} (Upper Primary @ ₹9.29) = ₹${totalCostInr.toLocaleString('en-IN')} total bill.`,
      ];

      executedTools.push({
        name,
        label: 'PM POSHAN MDM Bill Calculator',
        summary: `${totalRiceKg} kg rice · ₹${totalCostInr.toLocaleString('en-IN')} cooking cost`,
        steps,
      });

      return {
        primaryStudents: primary,
        upperPrimaryStudents: upper,
        days,
        totalRiceKg,
        totalCookingCostInr: totalCostInr,
        steps,
      };
    }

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
        documentType: String(args.documentType || 'Official Document'),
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
      return { error: `Unknown tool: ${name}` };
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

  // 2. NATURAL MULTILINGUAL VOICE SYNTHESIS (gemini-3.8-flash-lite-tts via v1beta)
  app.post('/api/voice-assistant/speak', async (req, res) => {
    try {
      const {
        text,
        language = 'auto',
        voiceName = 'Kore',
      } = req.body as {
        text?: string;
        language?: string;
        voiceName?: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
      };

      const trimmed = typeof text === 'string' ? text.trim() : '';
      if (!trimmed) {
        return res.status(400).json({ error: 'Text is required for voice output.' });
      }

      const safeText = trimmed.slice(0, 2400);
      const resolvedLang =
        language === 'auto' ? detectScriptLangCode(safeText, 'en-IN') : language;
      const langMeta = LANGUAGE_LABELS[resolvedLang] ?? LANGUAGE_LABELS['en-IN'];
      const safeVoice = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'].includes(voiceName)
        ? voiceName
        : 'Kore';

      const ttsAi = getTtsClient();

      let response;
      try {
        response = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: safeText,
                  speechMetadata: {
                    style: langMeta.style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoice },
              },
            },
          },
        });
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (msg.includes('speechMetadata') || msg.includes('INVALID_ARGUMENT')) {
          response = await ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [{ text: `${langMeta.style}\n\nSpeak naturally verbatim:\n${safeText}` }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeVoice },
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
      if (!rawAudio) {
        return res.status(502).json({ error: 'Voice synthesis did not return audio.' });
      }

      const wavBase64 = wrapPcm16ToWavBase64(rawAudio, 24000);
      return res.json({
        audioBase64: wavBase64,
        mimeType: 'audio/wav',
        language: resolvedLang,
        voiceName: safeVoice,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. MULTILINGUAL AI ASSISTANT WITH GEMINI FUNCTION CALLING & NATIVE ODIA/SAMBALPURI ENFORCEMENT
  app.post('/api/voice-assistant/chat', async (req, res) => {
    try {
      const {
        message,
        history = [],
        voiceLanguage = 'odia-sambalpuri',
        appLang = 'or',
        activeModule = 'home',
        asrMetadata,
      } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        voiceLanguage?: string;
        appLang?: 'en' | 'or';
        activeModule?: string;
        asrMetadata?: {
          rawTranscript?: string;
          normalizedOdia?: string;
          detectedDialect?: DetectedDialectCode;
          detectedLanguage?: string;
          glossaryMatches?: GlossaryMatch[];
          scriptCorrected?: boolean;
        };
      };

      const userMessage = typeof message === 'string' ? message.trim() : '';
      if (!userMessage) {
        return res.status(400).json({ error: 'Please speak or type a request.' });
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

      // Enforce native Odia/Sambalpuri parsing, processing & Odia-script responding whenever:
      // 1) Odia/Sambalpuri ASR mode is active (default), OR
      // 2) Input contains Odia/Sambalpuri script or dialect (including Romanized Odia/Sambalpuri), OR
      // 3) Auto mode with Odia app UI and no explicit other-language script
      const enforceOdiaNative =
        isOdiaFamilyPreference(voiceLanguage) ||
        detectedOdiaOrSambalpuri ||
        (!isExplicitNonOdiaSelected &&
          appLang === 'or' &&
          !dialectAnalysis.hasDevanagariOrBengali &&
          !/[\u0C00-\u0C7F\u0B80-\u0BFF]/.test(userMessage));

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

      const systemInstruction =
        `You are Mitra (ମିତ୍ର), the warm, intelligent, voice-enabled AI assistant inside Sahayata Hub (a rural & citizen super-app for Odisha and India). ` +
        `Current screen module: "${activeModule}". App UI language: "${appLang}".\n\n` +
        `${odiaNativeBlock}\n` +
        `TOOL USE RULES:\n` +
        `- You have live function-calling tools for ALL app features: navigating modules, switching UI language, triggering camera/smart bell/offline demo, FD/RD investment calculations, India FY 25-26 income tax comparison, construction material & cost estimation, soil NPK fertilizer calculation, unit conversions (land, mass, currency, temperature, length), BMI & age health metrics, Odisha Mandi prices & verified direct buyers, PM POSHAN MDM ration bills, and drafting complete official documents.\n` +
        `- ALWAYS call the appropriate function tool(s) to compute exact numbers, perform conversions, navigate the app, or generate official documents instead of guessing in text.\n` +
        `- You may call multiple tools in one turn if the user asks for multiple things (for example, converting acres to decimals and calculating an FD maturity value).\n\n` +
        `CRITICAL VOICE ARTICULATION RULE:\n` +
        `- Your response will be read aloud verbatim by a natural voice avatar. Therefore, write clean, natural, human-spoken prose without markdown symbols (*, #, **, backticks).\n` +
        `- You MUST clearly articulate:\n` +
        `  1. Every calculated figure, currency amount, unit, and recommendation.\n` +
        `  2. Every step-by-step action clearly in spoken order (${enforceOdiaNative ? 'ପଦକ୍ଷେପ ୧..., ପଦକ୍ଷେପ ୨...' : 'Step 1..., Step 2...'}).\n` +
        `  3. Whenever you use generate_official_document, read aloud the document title, recipient, subject, the full drafted body text, and the next submission steps naturally so the user hears the complete document without needing to read the screen.`;

      const contents: Content[] = [];
      const recentHistory = Array.isArray(history) ? history.slice(-6) : [];
      for (const turn of recentHistory) {
        if (!turn?.text) continue;
        contents.push({
          role: turn.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(turn.text).slice(0, 1200) }],
        });
      }

      // Pass both raw Sambalpuri/Odia ASR transcript and normalized Standard Odia parse when available
      let formattedUserTurn = userMessage;
      const normalizedOdia = asrMetadata?.normalizedOdia?.trim();
      if (normalizedOdia && normalizedOdia !== userMessage) {
        const glossaryHint =
          asrMetadata?.glossaryMatches && asrMetadata.glossaryMatches.length > 0
            ? `\n[Dialect Terms: ${asrMetadata.glossaryMatches
                .map((g) => `${g.sambalpuri}=${g.odia}`)
                .join(', ')}]`
            : '';
        formattedUserTurn =
          `[Odia-Sambalpuri Tuned ASR · Dialect: ${resolvedDialect}]\n` +
          `Spoken Utterance: ${userMessage}\n` +
          `Normalized Standard Odia Parse: ${normalizedOdia}${glossaryHint}`;
      } else if (dialectAnalysis.matchedTerms.length > 0) {
        formattedUserTurn =
          `${userMessage}\n` +
          `[Detected Sambalpuri/Odia Terms: ${dialectAnalysis.matchedTerms
            .map((g) => `${g.sambalpuri}=${g.odia}`)
            .join(', ')}]`;
      }

      contents.push({
        role: 'user',
        parts: [{ text: formattedUserTurn }],
      });

      const uiActions: AssistantUiAction[] = [];
      const executedTools: ExecutedToolRecord[] = [];
      const docHolder: { doc: GeneratedDocumentPayload | null } = { doc: null };

      // Prefer gemini-4-hydrogen first for accurate multi-tool function calling
      const preferredToolModels = [
        'gemini-4-hydrogen',
        'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
      ] as const;

      let finalResponseText = '';

      for (let round = 0; round < 4; round++) {
        const response = await generateContentWithFallback(
          {
            contents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: VOICE_ASSISTANT_TOOLS }],
            },
          },
          preferredToolModels
        );

        const candidateContent = response.candidates?.[0]?.content;
        const functionCalls = response.functionCalls;

        if (functionCalls && functionCalls.length > 0 && candidateContent) {
          // Preserve exact model content (including thoughtSignature) before appending functionResponse
          contents.push(candidateContent);

          const responseParts = functionCalls.map((fc) => {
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

      // Clean any stray markdown artifacts so text and voice narration are crisp and human
      let cleanReply = finalResponseText
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^#+\s*/gm, '')
        .trim();

      // Script-integrity guard: when Odia-native mode is active, guarantee zero Hindi/Bengali/English drift
      if (enforceOdiaNative && cleanReply) {
        cleanReply = await enforceOdiaScriptOutput(cleanReply, isSambalpuriTone);
      }

      const aggregatedSteps = executedTools.flatMap((t) => t.steps || []);
      const doc = docHolder.doc;

      // Guarantee spokenScript ALWAYS articulates the full generated document & steps even if the model summarized briefly
      let spokenScript = cleanReply;
      if (!spokenScript) {
        if (enforceOdiaNative) {
          spokenScript =
            executedTools.length > 0
              ? await enforceOdiaScriptOutput(
                  executedTools.map((t) => `${t.label}: ${t.summary}.`).join(' '),
                  isSambalpuriTone
                )
              : 'କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା। ମୁଁ ଆପଣଙ୍କୁ ଆଉ କେମିତି ସାହାଯ୍ୟ କରିପାରିବି?';
        } else {
          spokenScript =
            executedTools.length > 0
              ? executedTools.map((t) => `${t.label}: ${t.summary}.`).join(' ')
              : 'Done. How else can I assist you?';
        }
      }

      if (doc) {
        const bodySnippet = doc.body.slice(0, 60).trim().toLowerCase();
        const alreadyIncludesDocBody =
          bodySnippet.length > 15 && spokenScript.toLowerCase().includes(bodySnippet);
        if (!alreadyIncludesDocBody) {
          if (enforceOdiaNative) {
            const stepsSpeech =
              doc.nextSteps.length > 0
                ? ` ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ: ${doc.nextSteps
                    .map((s, idx) => `ପଦକ୍ଷେପ ${idx + 1}: ${s}`)
                    .join('। ')}।`
                : '';
            spokenScript = `${spokenScript} ଏଠାରେ ଆପଣଙ୍କର ସମ୍ପୂର୍ଣ୍ଣ ${doc.documentType} ପ୍ରସ୍ତୁତ ଅଛି। ଶୀର୍ଷକ: ${doc.title}। ପ୍ରତି: ${doc.recipient}। ବିଷୟ: ${doc.subject}। ${doc.body}।${stepsSpeech}`;
          } else {
            const stepsSpeech =
              doc.nextSteps.length > 0
                ? ` Next steps: ${doc.nextSteps.map((s, idx) => `Step ${idx + 1}: ${s}`).join('. ')}.`
                : '';
            spokenScript = `${spokenScript} Here is your complete ${doc.documentType}, titled ${doc.title}. To: ${doc.recipient}. Subject: ${doc.subject}. ${doc.body}.${stepsSpeech}`;
          }
        }
      }

      const detectedRespLang = enforceOdiaNative
        ? isSambalpuriTone
          ? 'sbp-IN'
          : 'or-IN'
        : detectScriptLangCode(spokenScript, targetLangCode);

      return res.json({
        replyText: cleanReply || spokenScript,
        spokenScript,
        steps: aggregatedSteps,
        executedTools,
        uiActions,
        generatedDocument: doc,
        responseLanguage: detectedRespLang,
        detectedDialect: resolvedDialect,
        enforceOdiaNative,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });
}
