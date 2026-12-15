import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { Language, ModuleId } from '../../types';
import {
  assistantVoicePlayer,
  blobToBase64DataUrl,
  VOICE_LANGUAGE_OPTIONS,
  VOICE_PERSONA_OPTIONS,
  type AssistantAsrMetadata,
  type AssistantAvatarState,
  type AssistantChatResponse,
  type AssistantMessage,
  type AssistantUiAction,
  type GeneratedDocumentPayload,
  type VoiceLanguageCode,
  type VoicePersonaName,
} from '../../utils/assistantVoiceEngine';
import {
  calculateDepositROI,
  convertUnitValue,
  LAND_UNITS,
} from '../../utils/calculatorEngine';
import { getMandiCropRates, MANDI_STATES } from '../../data/odishaMandiPrices';
import { getVerifiedBuyersForCrop } from '../../data/offlineAiDemoCache';
import { dispatchVoiceAction } from '../../utils/voiceCommands';
import { setOfflineDemoPreference, useOfflineDemoMode } from '../../utils/offlineDemoMode';
import {
  pickSupportedAudioMimeType,
  queryMicrophonePermissionState,
  requestVerifiedMicStream,
} from '../../utils/geminiMediaRecorderAsr';
import { AssistantAvatar } from './AssistantAvatar';

interface VoiceAiAssistantProps {
  lang: Language;
  activeModule: ModuleId;
  onNavigate: (moduleId: ModuleId, options?: { preserveSpeech?: boolean }) => void;
  onChangeLang: (lang: Language) => void;
  onOpenSmartBell: () => void;
}

interface QuickPromptItem {
  labelEn: string;
  labelOr: string;
  promptEn: string;
  promptOr: string;
}

const QUICK_VOICE_PROMPTS: QuickPromptItem[] = [
  {
    labelEn: 'Sambalpuri Land Calc',
    labelOr: 'ସମ୍ବଲପୁରୀ ଜମି ମାପ',
    promptEn: 'ଜୁହାର, ମୋର୍ ୨.୫ ଏକର୍ ଜମି କେତେ ଡିସିମିଲ୍ ଆଉ କେତେ ବର୍ଗ ଫୁଟ୍ ହେବା? ବୁଝାଇ କହିଦେ।',
    promptOr: 'ଜୁହାର, ମୋର୍ ୨.୫ ଏକର୍ ଜମି କେତେ ଡିସିମିଲ୍ ଆଉ କେତେ ବର୍ଗ ଫୁଟ୍ ହେବା? ବୁଝାଇ କହିଦେ।',
  },
  {
    labelEn: 'FD Maturity (Odia)',
    labelOr: 'FD ସୁଧ ହିସାବ',
    promptEn: '₹୧,୫୦,୦୦୦ ଟଙ୍କାର ୫ ବର୍ଷିଆ FD ୭.୪% ସୁଧରେ କେତେ ହେବ? ପଦକ୍ଷେପ ଅନୁସାରେ ଓଡ଼ିଆରେ ବୁଝାଇ କୁହ।',
    promptOr: '₹୧,୫୦,୦୦୦ ଟଙ୍କାର ୫ ବର୍ଷିଆ FD ୭.୪% ସୁଧରେ କେତେ ହେବ? ପଦକ୍ଷେପ ଅନୁସାରେ ବୁଝାଇ କୁହ।',
  },
  {
    labelEn: 'Draft Odia Leave',
    labelOr: 'ଦରଖାସ୍ତ ଲେଖନ୍ତୁ',
    promptEn: 'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
    promptOr: 'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
  },
  {
    labelEn: 'Subarnapur Mandi',
    labelOr: 'ମଣ୍ଡି ଦର ଓ କ୍ରେତା',
    promptEn: 'ସୁବର୍ଣ୍ଣପୁରରେ ଆଜିର ଧାନ ମଣ୍ଡି ଦର, ୨୦ କ୍ୱିଣ୍ଟାଲ୍ ମୂଲ୍ୟ ଓ ସର୍ବୋତ୍ତମ ଯାଞ୍ଚିତ କ୍ରେତା ବିଷୟରେ କୁହ।',
    promptOr: 'ସୁବର୍ଣ୍ଣପୁରରେ ଆଜିର ଧାନ ମଣ୍ଡି ଦର, ୨୦ କ୍ୱିଣ୍ଟାଲ୍ ମୂଲ୍ୟ ଓ ସର୍ବୋତ୍ତମ ଯାଞ୍ଚିତ କ୍ରେତା ବିଷୟରେ କୁହ।',
  },
];

interface OfflineVoiceDemoSample {
  id: 'land' | 'fd' | 'mandi' | 'leave';
  spokenSambalpuriOrOdia: string;
  normalizedOdia: string;
  dialect: 'sambalpuri' | 'odia';
  detectedLanguage: 'sbp-IN' | 'or-IN';
}

const OFFLINE_VOICE_DEMO_SAMPLES: OfflineVoiceDemoSample[] = [
  {
    id: 'land',
    spokenSambalpuriOrOdia:
      'ଜୁହାର, ମୋର୍ ୨.୫ ଏକର୍ ଜମି କେତେ ଡିସିମିଲ୍ ଆଉ କେତେ ବର୍ଗ ଫୁଟ୍ ହେବା? ବୁଝାଇ କହିଦେ।',
    normalizedOdia:
      'ନମସ୍କାର, ମୋର ୨.୫ ଏକର ଜମି କେତେ ଡିସିମିଲ୍ ଏବଂ କେତେ ବର୍ଗ ଫୁଟ୍ ହେବ? ବୁଝାଇ କହିଦିଅ।',
    dialect: 'sambalpuri',
    detectedLanguage: 'sbp-IN',
  },
  {
    id: 'fd',
    spokenSambalpuriOrOdia:
      '₹୧,୫୦,୦୦୦ ଟଙ୍କାର ୫ ବର୍ଷିଆ FD ୭.୪% ସୁଧରେ କେତେ ହେବ? ପଦକ୍ଷେପ ଅନୁସାରେ ଓଡ଼ିଆରେ ବୁଝାଇ କୁହ।',
    normalizedOdia:
      '₹୧,୫୦,୦୦୦ ଟଙ୍କାର ୫ ବର୍ଷିଆ FD ୭.୪% ସୁଧରେ କେତେ ହେବ? ପଦକ୍ଷେପ ଅନୁସାରେ ଓଡ଼ିଆରେ ବୁଝାଇ କୁହ।',
    dialect: 'odia',
    detectedLanguage: 'or-IN',
  },
  {
    id: 'mandi',
    spokenSambalpuriOrOdia:
      'ଜୁହାର, ସୁବର୍ଣ୍ଣପୁରରେ ଆଜିର ଧାନ୍ ମଣ୍ଡି ଦାମ୍ ଆଉ ୨୦ କ୍ୱିଣ୍ଟାଲ୍ ମୂଲ୍ୟ କେତେ ହେବା?',
    normalizedOdia:
      'ନମସ୍କାର, ସୁବର୍ଣ୍ଣପୁରରେ ଆଜିର ଧାନ ମଣ୍ଡି ଦର ଏବଂ ୨୦ କ୍ୱିଣ୍ଟାଲ୍ ମୂଲ୍ୟ କେତେ ହେବ?',
    dialect: 'sambalpuri',
    detectedLanguage: 'sbp-IN',
  },
  {
    id: 'leave',
    spokenSambalpuriOrOdia:
      'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
    normalizedOdia:
      'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
    dialect: 'odia',
    detectedLanguage: 'or-IN',
  },
];

// Manual two-state MediaRecorder capture (15s max safety limit, zero RMS/silence rejection)
const MAX_LISTEN_MS = 15_000;
const MIN_RECORD_DURATION_MS = 500;

function buildLocalOfflineResponse(query: string): AssistantChatResponse {
  const lower = query.toLowerCase();
  const isLand =
    query.includes('ଏକର') ||
    query.includes('ଏକର୍') ||
    query.includes('ଡିସିମିଲ୍') ||
    lower.includes('acre') ||
    lower.includes('decimal');
  const isFd =
    query.includes('FD') ||
    query.includes('ସୁଧ') ||
    lower.includes('fd') ||
    lower.includes('fixed deposit');
  const isMandi =
    query.includes('ମଣ୍ଡି') ||
    query.includes('ଧାନ') ||
    query.includes('ସୁବର୍ଣ୍ଣପୁର') ||
    lower.includes('mandi') ||
    lower.includes('paddy');

  if (isLand) {
    const dec = convertUnitValue(2.5, 'acre', 'decimal', LAND_UNITS);
    const sqft = convertUnitValue(2.5, 'acre', 'sqft', LAND_UNITS);
    const decVal = Math.round((Number.isFinite(dec) ? dec : 250) * 100) / 100;
    const sqftVal = Math.round(Number.isFinite(sqft) ? sqft : 108900);
    const replyText =
      `ଜୁହାର! ଅଫଲାଇନ୍ ଡେମୋ ମୋଡ୍‌ରେ ଆପଣଙ୍କ ଜମି ମାପର ସଠିକ୍ ହିସାବ ପ୍ରସ୍ତୁତ ଅଛି।\n\n` +
      `ପଦକ୍ଷେପ ୧: ୧ ଏକର ଜମି = ୧୦୦ ଡିସିମିଲ୍। ତେଣୁ ୨.୫ ଏକର ଜମି = ${decVal} ଡିସିମିଲ୍ ହେବ।\n` +
      `ପଦକ୍ଷେପ ୨: ୧ ଏକର = ୪୩,୫୬୦ ବର୍ଗ ଫୁଟ୍। ତେଣୁ ୨.୫ ଏକର = ${sqftVal.toLocaleString('en-IN')} ବର୍ଗ ଫୁଟ୍ ହେବ।`;
    return {
      replyText,
      spokenScript: replyText.replace(/\n+/g, ' '),
      steps: [
        `୧ ଏକର = ୧୦୦ ଡିସିମିଲ୍ → ୨.୫ × ୧୦୦ = ${decVal} ଡିସିମିଲ୍`,
        `୧ ଏକର = ୪୩,୫୬୦ ବର୍ଗ ଫୁଟ୍ → ୨.୫ × ୪୩,୫୬୦ = ${sqftVal.toLocaleString('en-IN')} ବର୍ଗ ଫୁଟ୍`,
      ],
      executedTools: [
        {
          name: 'convert_units',
          label: 'ଜମି ମାପ ରୂପାନ୍ତର (Offline)',
          summary: `2.5 Acre = ${decVal} Decimal (${sqftVal.toLocaleString('en-IN')} Sq.ft)`,
        },
      ],
      uiActions: [],
      generatedDocument: null,
      responseLanguage: 'sbp-IN',
      detectedDialect: 'sambalpuri',
      enforceOdiaNative: true,
    };
  }

  if (isFd) {
    const res = calculateDepositROI({
      type: 'fd',
      amount: 150000,
      annualRatePct: 7.4,
      years: 5,
      months: 0,
      compoundingPerYear: 4,
      seniorCitizenBonus: false,
    });
    const maturity = Math.round(res.maturityValue).toLocaleString('en-IN');
    const interest = Math.round(res.totalInterest).toLocaleString('en-IN');
    const replyText =
      `ନମସ୍କାର! ଅଫଲାଇନ୍ ଡେମୋ ମୋଡ୍‌ରେ ଆପଣଙ୍କ ₹୧,୫୦,୦୦୦ ଟଙ୍କାର ୫ ବର୍ଷିଆ FD ହିସାବ ପ୍ରସ୍ତୁତ ଅଛି।\n\n` +
      `ପଦକ୍ଷେପ ୧: ମୂଳ ଜମା ରାଶି ₹୧,୫୦,୦୦୦, ବାର୍ଷିକ ସୁଧ ହାର ୭.୪% (ତ୍ରୈମାସିକ ଚକ୍ରବୃଦ୍ଧି) ଏବଂ ସମୟ ୫ ବର୍ଷ।\n` +
      `ପଦକ୍ଷେପ ୨: ମୋଟ ସୁଧ ଆୟ ₹${interest} ଟଙ୍କା ହେବ।\n` +
      `ପଦକ୍ଷେପ ୩: ୫ ବର୍ଷ ପରେ ମୋଟ ମ୍ୟାଚୁରିଟି ରାଶି ₹${maturity} ଟଙ୍କା ମିଳିବ।`;
    return {
      replyText,
      spokenScript: replyText.replace(/\n+/g, ' '),
      steps: [
        'ମୂଳ ରାଶି: ₹୧,୫୦,୦୦୦ · ହାର: ୭.୪% (ତ୍ରୈମାସିକ) · ଅବଧି: ୫ ବର୍ଷ',
        `ମୋଟ ଅର୍ଜିତ ସୁଧ: ₹${interest}`,
        `ମ୍ୟାଚୁରିଟି ମୂଲ୍ୟ: ₹${maturity}`,
      ],
      executedTools: [
        {
          name: 'calculate_investment_roi',
          label: 'FD ସୁଧ ହିସାବ (Offline)',
          summary: `Maturity ₹${maturity} · Interest ₹${interest}`,
        },
      ],
      uiActions: [],
      generatedDocument: null,
      responseLanguage: 'or-IN',
      detectedDialect: 'odia',
      enforceOdiaNative: true,
    };
  }

  if (isMandi) {
    const odisha = MANDI_STATES.find((s) => s.id === 'odisha') ?? MANDI_STATES[0];
    const subarnapur =
      odisha.districts.find((d) => d.id.includes('subarnapur') || d.nameEn.toLowerCase().includes('subarnapur')) ??
      odisha.districts[0];
    const rates = getMandiCropRates({
      stateId: odisha.id,
      districtId: subarnapur.id,
      mandiId: subarnapur.markets[0]?.id ?? 'all',
    });
    const paddy =
      rates.find(
        (r) =>
          r.nameEn.toLowerCase().includes('paddy') || r.cropId.toLowerCase().includes('paddy')
      ) || rates[0];
    const modalPrice = paddy?.modalPrice ?? 2300;
    const total20 = (modalPrice * 20).toLocaleString('en-IN');
    const buyers = getVerifiedBuyersForCrop({
      districtId: subarnapur.id,
      category: paddy?.category ?? 'cereals',
      modalPrice,
      mspPrice: paddy?.mspPrice,
    });
    const topBuyer = buyers[0];
    const topOffer = topBuyer?.offerPrice ?? modalPrice + 120;
    const replyText =
      `ଜୁହାର! ସୁବର୍ଣ୍ଣପୁର ମଣ୍ଡିରେ ଆଜି ଧାନର ହାରାହାରି ଦର କ୍ୱିଣ୍ଟାଲ୍ ପିଛା ₹${modalPrice.toLocaleString('en-IN')} ଟଙ୍କା ଅଛି।\n\n` +
      `ପଦକ୍ଷେପ ୧: ୨୦ କ୍ୱିଣ୍ଟାଲ୍ ଧାନର ଆନୁମାନିକ ମୂଲ୍ୟ ₹${total20} ଟଙ୍କା ହେବ।\n` +
      `ପଦକ୍ଷେପ ୨: ସର୍ବୋତ୍ତମ ଯାଞ୍ଚିତ କ୍ରେତା ହେଉଛନ୍ତି ${topBuyer?.nameOr || topBuyer?.nameEn || 'ସୁବର୍ଣ୍ଣପୁର ଫାର୍ମର୍ ପ୍ରଡ୍ୟୁସର୍ କମ୍ପାନୀ'} (ପ୍ରସ୍ତାବିତ ଦର ₹${topOffer.toLocaleString('en-IN')}/କ୍ୱିଣ୍ଟାଲ୍)।`;
    return {
      replyText,
      spokenScript: replyText.replace(/\n+/g, ' '),
      steps: [
        `ସୁବର୍ଣ୍ଣପୁର ଧାନ ମଡାଲ୍ ଦର: ₹${modalPrice.toLocaleString('en-IN')}/କ୍ୱିଣ୍ଟାଲ୍`,
        `୨୦ କ୍ୱିଣ୍ଟାଲ୍ ମୂଲ୍ୟ: ₹${total20}`,
        `ଯାଞ୍ଚିତ କ୍ରେତା: ${topBuyer?.nameEn || 'Verified Buyer'} (₹${topOffer.toLocaleString('en-IN')}/Qtl)`,
      ],
      executedTools: [
        {
          name: 'lookup_mandi_prices_and_buyers',
          label: 'ମଣ୍ଡି ଦର ଓ କ୍ରେତା (Offline)',
          summary: `Paddy ₹${modalPrice}/qtl · 20 qtl = ₹${total20}`,
        },
      ],
      uiActions: [],
      generatedDocument: null,
      responseLanguage: 'sbp-IN',
      detectedDialect: 'sambalpuri',
      enforceOdiaNative: true,
    };
  }

  const today = new Date().toLocaleDateString('en-IN');
  const doc: GeneratedDocumentPayload = {
    documentType: 'ଛୁଟି ଦରଖାସ୍ତ',
    title: 'ସ୍ୱାସ୍ଥ୍ୟଗତ କାରଣରୁ ୨ ଦିନର ଛୁଟି ଦରଖାସ୍ତ',
    recipient: 'ମାନ୍ୟବର ପ୍ରଧାନଶିକ୍ଷକ, ଇଚ୍ଛାପୁର ଉଚ୍ଚ ବିଦ୍ୟାଳୟ',
    date: today,
    subject: 'ସ୍ୱାସ୍ଥ୍ୟଗତ କାରଣରୁ ୨ ଦିନର ଛୁଟି ମଞ୍ଜୁର ପାଇଁ ଆବେଦନ।',
    body:
      'ମହାଶୟ,\nବିନୀତ ନିବେଦନ ଏହିକି ଯେ, ମୋର ହଠାତ୍ ଜ୍ୱର ଓ ଅସୁସ୍ଥତା କାରଣରୁ ମୁଁ ଆଗାମୀ ୨ ଦିନ ବିଦ୍ୟାଳୟରେ ଉପସ୍ଥିତ ରହିପାରିବି ନାହିଁ। ଅତଏବ ଦୟାକରି ମୋତେ ୨ ଦିନର ଛୁଟି ମଞ୍ଜୁର କରିବାକୁ ବିନମ୍ର ଅନୁରୋଧ କରୁଅଛି।\n\nଇତି,\nଆପଣଙ୍କର ଆଜ୍ଞାଧୀନ ଛାତ୍ର/ଛାତ୍ରୀ',
    nextSteps: [
      'ଦରଖାସ୍ତରେ ନିଜ ନାମ, ଶ୍ରେଣୀ ଓ ରୋଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ।',
      'ଅଭିଭାବକଙ୍କ ସ୍ୱାକ୍ଷର ନେଇ ଶ୍ରେଣୀ ଶିକ୍ଷକଙ୍କୁ ପ୍ରଦାନ କରନ୍ତୁ।',
    ],
  };
  const replyText = `ନମସ୍କାର! ଆପଣଙ୍କର ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ପ୍ରସ୍ତୁତ ହୋଇଯାଇଛି। ପ୍ରତି: ${doc.recipient}। ବିଷୟ: ${doc.subject}। ${doc.body}`;
  return {
    replyText,
    spokenScript: `${replyText} ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ: ପଦକ୍ଷେପ ୧: ${doc.nextSteps[0]} ପଦକ୍ଷେପ ୨: ${doc.nextSteps[1]}`,
    steps: doc.nextSteps,
    executedTools: [
      {
        name: 'generate_official_document',
        label: 'ଦରଖାସ୍ତ ପ୍ରସ୍ତୁତ (Offline)',
        summary: doc.title,
      },
    ],
    uiActions: [],
    generatedDocument: doc,
    responseLanguage: 'or-IN',
    detectedDialect: 'odia',
    enforceOdiaNative: true,
  };
}

export function VoiceAiAssistant({
  lang,
  activeModule,
  onNavigate,
  onChangeLang,
  onOpenSmartBell,
}: VoiceAiAssistantProps) {
  const isOr = lang === 'or';
  const { isOfflineDemoActive } = useOfflineDemoMode();

  const [isOpen, setIsOpen] = useState(false);
  const [avatarState, setAvatarState] = useState<AssistantAvatarState>('idle');
  const [amplitude, setAmplitude] = useState(0);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguageCode>('odia-sambalpuri');
  const [voicePersona, setVoicePersona] = useState<VoicePersonaName>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);

  const [inputText, setInputText] = useState('');
  const [statusDetail, setStatusDetail] = useState('');
  const [listenSeconds, setListenSeconds] = useState(0);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micPermissionBlocked, setMicPermissionBlocked] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const isListeningSessionRef = useRef<boolean>(false);
  const listeningStartedAtRef = useRef<number>(0);
  const maxListenTimerRef = useRef<number | null>(null);
  const listenTickerRef = useRef<number | null>(null);
  const offlineDemoIndexRef = useRef<number>(0);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesRef = useRef<AssistantMessage[]>(messages);
  messagesRef.current = messages;

  const latestPropsRef = useRef({
    lang,
    activeModule,
    voiceLanguage,
    voicePersona,
    autoSpeak,
    playbackRate,
    isOfflineDemoActive,
    onNavigate,
    onChangeLang,
    onOpenSmartBell,
  });
  latestPropsRef.current = {
    lang,
    activeModule,
    voiceLanguage,
    voicePersona,
    autoSpeak,
    playbackRate,
    isOfflineDemoActive,
    onNavigate,
    onChangeLang,
    onOpenSmartBell,
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const clearListeningTimers = useCallback(() => {
    if (maxListenTimerRef.current !== null) {
      window.clearTimeout(maxListenTimerRef.current);
      maxListenTimerRef.current = null;
    }
    if (listenTickerRef.current !== null) {
      window.clearInterval(listenTickerRef.current);
      listenTickerRef.current = null;
    }
    setListenSeconds(0);
  }, []);

  const stopMicResources = useCallback(() => {
    isListeningSessionRef.current = false;
    clearListeningTimers();

    if (micRafRef.current !== null) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (micAudioCtxRef.current && micAudioCtxRef.current.state !== 'closed') {
      void micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    setAmplitude(0);
  }, [clearListeningTimers]);

  const stopVoicePlayback = useCallback(() => {
    assistantVoicePlayer.stop();
    setAmplitude(0);
    setAvatarState((prev) => (prev === 'speaking' ? 'idle' : prev));
    setStatusDetail('');
  }, []);

  useEffect(() => {
    return () => {
      stopMicResources();
      assistantVoicePlayer.stop();
    };
  }, [stopMicResources]);

  const speakUtterance = useCallback(
    async (text: string, responseLanguage?: string) => {
      const props = latestPropsRef.current;
      const targetLang =
        responseLanguage ||
        (props.voiceLanguage === 'odia-sambalpuri'
          ? 'or-IN'
          : props.voiceLanguage !== 'auto'
            ? props.voiceLanguage
            : props.lang === 'or'
              ? 'or-IN'
              : 'en-IN');

      await assistantVoicePlayer.speak({
        text,
        language: targetLang,
        voiceName: props.voicePersona,
        playbackRate: props.playbackRate,
        appLang: targetLang === 'or-IN' || targetLang === 'sbp-IN' ? 'or' : props.lang,
        onLoading: () => {
          setAvatarState('thinking');
          setStatusDetail(
            props.lang === 'or' ? 'ପ୍ରାକୃତିକ ସ୍ୱର ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Preparing natural voice...'
          );
        },
        onStart: (engine) => {
          setAvatarState('speaking');
          setStatusDetail(
            engine === 'neural'
              ? props.lang === 'or'
                ? 'ମିତ୍ର କହୁଛନ୍ତି (Natural AI Voice)'
                : 'Mitra is speaking (Natural AI Voice)'
              : props.lang === 'or'
                ? 'ମିତ୍ର କହୁଛନ୍ତି'
                : 'Mitra is speaking'
          );
        },
        onAmplitude: (level) => setAmplitude(level),
        onEnd: () => {
          setAmplitude(0);
          setAvatarState('idle');
          setStatusDetail('');
        },
      });
    },
    []
  );

  const executeUiActions = useCallback((actions: AssistantUiAction[]) => {
    const props = latestPropsRef.current;
    for (const act of actions) {
      if (act.type === 'navigate') {
        props.onNavigate(act.payload as ModuleId, { preserveSpeech: true });
      } else if (act.type === 'switch_language') {
        props.onChangeLang(act.payload === 'or' ? 'or' : 'en');
      } else if (act.type === 'trigger_action') {
        if (act.payload === 'start_camera') {
          const handled = dispatchVoiceAction('start_camera');
          if (!handled) {
            props.onNavigate('vision', { preserveSpeech: true });
            window.setTimeout(() => dispatchVoiceAction('start_camera'), 360);
          }
        } else if (act.payload === 'capture_photo') {
          dispatchVoiceAction('capture_photo');
        } else if (act.payload === 'close_camera') {
          dispatchVoiceAction('close_camera');
        } else if (act.payload === 'open_smart_bell') {
          props.onOpenSmartBell();
        } else if (act.payload === 'enable_offline_demo') {
          setOfflineDemoPreference(true);
        } else if (act.payload === 'disable_offline_demo') {
          setOfflineDemoPreference(false);
        }
      }
    }
  }, []);

  const submitQuery = useCallback(
    async (
      rawQuery: string,
      detectedSpokenLang?: string,
      asrMetadata?: AssistantAsrMetadata,
      options?: { forceSpeak?: boolean }
    ) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;

      const props = latestPropsRef.current;
      const shouldSpeak = Boolean(options?.forceSpeak) || props.autoSpeak;
      stopVoicePlayback();
      setMicError(null);
      setInputText('');

      const userMsg: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
        asrMetadata,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const historyPayload = messagesRef.current.slice(-6).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('model' as const),
        text: m.text,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setAvatarState('thinking');
      setStatusDetail(
        props.lang === 'or' || props.voiceLanguage === 'odia-sambalpuri' || props.voiceLanguage === 'or-IN' || props.voiceLanguage === 'sbp-IN'
          ? 'ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ବିଶ୍ଳେଷଣ ଓ ଆପ୍ ଟୁଲ୍ ଚାଲୁଅଛି...'
          : 'Thinking & running app tools...'
      );

      try {
        // True offline execution path: use genuine local calculators/mandi data when browser has no internet
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const offlineData = buildLocalOfflineResponse(trimmed);
          const assistantMsg: AssistantMessage = {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: offlineData.replyText,
            spokenScript: offlineData.spokenScript,
            responseLanguage: offlineData.responseLanguage,
            steps: offlineData.steps,
            executedTools: offlineData.executedTools,
            generatedDocument: offlineData.generatedDocument,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          if (shouldSpeak && assistantMsg.spokenScript) {
            await speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage);
          } else {
            setAvatarState('idle');
            setStatusDetail('');
          }
          return;
        }

        const res = await fetch('/api/voice-assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            voiceLanguage:
              props.voiceLanguage !== 'auto'
                ? props.voiceLanguage
                : detectedSpokenLang || 'odia-sambalpuri',
            appLang: props.lang,
            activeModule: props.activeModule,
            asrMetadata,
          }),
        });

        const data = (await res.json()) as Partial<AssistantChatResponse> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Assistant request failed.');
        }

        const assistantMsg: AssistantMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.replyText || data.spokenScript || '',
          spokenScript: data.spokenScript || data.replyText || '',
          responseLanguage: data.responseLanguage,
          steps: data.steps || [],
          executedTools: data.executedTools || [],
          generatedDocument: data.generatedDocument || null,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        setMessages((prev) => [...prev, assistantMsg]);

        // Execute live UI actions (navigate / switch language / trigger camera or offline demo)
        if (Array.isArray(data.uiActions) && data.uiActions.length > 0) {
          executeUiActions(data.uiActions);
        }

        // Crucially articulate all results, steps, and generated documents back in natural voice
        if (shouldSpeak && assistantMsg.spokenScript) {
          await speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage);
        } else {
          setAvatarState('idle');
          setStatusDetail('');
        }
      } catch (err) {
        // If Offline Demo Mode is active or forced voice demo, fall back cleanly to local Odia computation + TTS
        if (props.isOfflineDemoActive || options?.forceSpeak) {
          const offlineData = buildLocalOfflineResponse(trimmed);
          const assistantMsg: AssistantMessage = {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: offlineData.replyText,
            spokenScript: offlineData.spokenScript,
            responseLanguage: offlineData.responseLanguage,
            steps: offlineData.steps,
            executedTools: offlineData.executedTools,
            generatedDocument: offlineData.generatedDocument,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          if (shouldSpeak && assistantMsg.spokenScript) {
            await speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage);
          } else {
            setAvatarState('idle');
            setStatusDetail('');
          }
          return;
        }

        const errMessage =
          err instanceof Error
            ? err.message
            : props.lang === 'or'
              ? 'ଏହି ସମୟରେ ଉତ୍ତର ଆଣିହେଲା ନାହିଁ। ଦୟାକରି ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'Could not reach the AI assistant right now. Please try again.';

        const errMsg: AssistantMessage = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: errMessage,
          spokenScript: errMessage,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        };
        setMessages((prev) => [...prev, errMsg]);
        setAvatarState('idle');
        setStatusDetail('');
      }
    },
    [executeUiActions, speakUtterance, stopVoicePlayback]
  );

  // Immediately run a realistic Odia/Sambalpuri voice query with guaranteed spoken TTS output
  const triggerPreloadedVoiceDemo = useCallback(
    (reasonNotice?: string) => {
      const idx = offlineDemoIndexRef.current % OFFLINE_VOICE_DEMO_SAMPLES.length;
      offlineDemoIndexRef.current += 1;
      const sample = OFFLINE_VOICE_DEMO_SAMPLES[idx];
      setAutoSpeak(true);
      setMicError(reasonNotice || null);
      setMicPermissionBlocked(false);
      const demoMeta: AssistantAsrMetadata = {
        rawTranscript: sample.spokenSambalpuriOrOdia,
        normalizedOdia: sample.normalizedOdia,
        detectedDialect: sample.dialect,
        detectedLanguage: sample.detectedLanguage,
        confidence: 0.99,
        asrEngine: 'offline-odia-sambalpuri-demo',
      };
      void submitQuery(sample.spokenSambalpuriOrOdia, sample.detectedLanguage, demoMeta, {
        forceSpeak: true,
      });
    },
    [submitQuery]
  );

  // ============================================================================
  // MANUAL TWO-STATE MediaRecorder -> Base64 -> GEMINI MULTIMODAL AUDIO PIPELINE
  // - Tap 1: Start recording (Android WebView safe constraints, 15s max ceiling)
  // - Tap 2: Immediately stop MediaRecorder & send Base64 audio directly to Gemini
  // - ZERO RMS / decibel silence rejection so soft voices always reach Gemini!
  // ============================================================================
  const stopListeningAndSend = useCallback(() => {
    isListeningSessionRef.current = false;
    clearListeningTimers();

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        if (typeof recorder.requestData === 'function') {
          recorder.requestData();
        }
      } catch (err) {
        console.warn('[Mitra AI] recorder.requestData skipped:', err);
      }
      recorder.stop();
      return;
    }

    stopMicResources();
    if (latestPropsRef.current.isOfflineDemoActive || !navigator.onLine) {
      triggerPreloadedVoiceDemo();
    } else {
      setAvatarState('idle');
      setStatusDetail('');
    }
  }, [clearListeningTimers, stopMicResources, triggerPreloadedVoiceDemo]);

  const sendAudioBlobToGemini = useCallback(
    async (blob: Blob, mimeType: string, elapsedMs: number) => {
      const curProps = latestPropsRef.current;
      const isOdiaOrSambalpuriMode =
        curProps.voiceLanguage === 'odia-sambalpuri' ||
        curProps.voiceLanguage === 'or-IN' ||
        curProps.voiceLanguage === 'sbp-IN';

      setAvatarState('thinking');
      setStatusDetail(
        isOdiaOrSambalpuriMode || curProps.lang === 'or'
          ? 'Gemini ଅଡିଓ ବିଶ୍ଳେଷଣ ଚାଲିଛି (ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ/ହିନ୍ଦୀ/English)...'
          : 'Sending audio directly to Gemini multimodal ASR...'
      );

      try {
        const audioBase64 = await blobToBase64DataUrl(blob);
        const sttRes = await fetch('/api/voice-assistant/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: blob.type || mimeType || 'audio/webm',
            preferredLanguage: curProps.voiceLanguage,
          }),
        });

        const sttData = (await sttRes.json()) as AssistantAsrMetadata & {
          transcript?: string;
          error?: string;
        };

        if (!sttRes.ok) {
          console.warn('[Mitra AI] /api/voice-assistant/transcribe non-OK:', sttRes.status, sttData);
          if (curProps.isOfflineDemoActive) {
            triggerPreloadedVoiceDemo();
            return;
          }
          setMicError(
            sttData.error ||
              (curProps.lang === 'or'
                ? `Gemini ଅଡିଓ ଟ୍ରାନ୍ସକ୍ରିପ୍ସନ୍ ବିଫଳ ହେଲା (HTTP ${sttRes.status})।`
                : `Gemini audio transcription error (HTTP ${sttRes.status}).`)
          );
          setAvatarState('idle');
          setStatusDetail('');
          return;
        }

        const finalTranscript = (sttData.rawTranscript || sttData.transcript || '').trim();
        if (finalTranscript) {
          const asrMeta: AssistantAsrMetadata = {
            rawTranscript: sttData.rawTranscript || finalTranscript,
            normalizedOdia: sttData.normalizedOdia,
            detectedDialect: sttData.detectedDialect,
            detectedLanguage: sttData.detectedLanguage,
            confidence: sttData.confidence,
            glossaryMatches: sttData.glossaryMatches,
            scriptCorrected: sttData.scriptCorrected,
            asrEngine: sttData.asrEngine,
          };
          void submitQuery(finalTranscript, sttData.detectedLanguage, asrMeta);
          return;
        }

        console.warn('[Mitra AI] Gemini returned empty transcript for audio blob:', {
          bytes: blob.size,
          mime: blob.type || mimeType,
          elapsedMs,
        });

        if (curProps.isOfflineDemoActive) {
          triggerPreloadedVoiceDemo(
            curProps.lang === 'or'
              ? 'ଅଫଲାଇନ୍ ଡେମୋ ମୋଡ୍: ପ୍ରି-ଲୋଡେଡ୍ ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ପ୍ରଶ୍ନ ଚାଲୁଅଛି।'
              : 'Offline Demo Mode: running pre-loaded Odia/Sambalpuri voice demo query.'
          );
          return;
        }

        setMicError(
          curProps.lang === 'or'
            ? `ଅଡିଓ ପଠାଗଲା (${Math.round(blob.size / 1024)} KB) କିନ୍ତୁ Gemini କୌଣସି କଥା ଶୁଣିପାରିଲା ନାହିଁ। ମାଇକ୍ ଅନମ୍ୟୁଟ୍ ଅଛି କି ଯାଞ୍ଚ କରନ୍ତୁ କିମ୍ବା ତଳେ ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।`
            : `Audio (${Math.round(blob.size / 1024)} KB) reached Gemini but contained no spoken words. Check if your mic is muted, or tap Try Odia/Sambalpuri Voice Demo below.`
        );
        setAvatarState('idle');
        setStatusDetail('');
      } catch (uploadErr) {
        console.warn('[Mitra AI] Audio upload/transcription exception:', uploadErr);
        if (curProps.isOfflineDemoActive) {
          triggerPreloadedVoiceDemo();
          return;
        }
        setMicError(
          curProps.lang === 'or'
            ? 'ନେଟୱାର୍କ ତ୍ରୁଟି ହେତୁ ଅଡିଓ ପଠାଯାଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।'
            : 'Could not upload audio to Gemini. Check connection or tap Try Odia/Sambalpuri Voice Demo below.'
        );
        setAvatarState('idle');
        setStatusDetail('');
      }
    },
    [submitQuery, triggerPreloadedVoiceDemo]
  );

  const startListening = useCallback(async () => {
    const props = latestPropsRef.current;
    stopVoicePlayback();
    setMicError(null);
    setMicPermissionBlocked(false);

    // 1. Check browser / WebView MediaRecorder + getUserMedia availability
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      console.warn('[Mitra AI] MediaRecorder or getUserMedia unavailable in this WebView/browser.');
      if (props.isOfflineDemoActive || !navigator.onLine) {
        triggerPreloadedVoiceDemo(
          props.lang === 'or'
            ? 'ଅଫଲାଇନ୍ ଡେମୋ ମୋଡ୍: ପ୍ରି-ଲୋଡେଡ୍ ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ପ୍ରଶ୍ନ ଚାଲୁଅଛି।'
            : 'Offline Demo Mode: running pre-loaded Odia/Sambalpuri voice demo query.'
        );
        return;
      }
      setMicPermissionBlocked(true);
      setMicError(
        props.lang === 'or'
          ? 'ଏହି ବ୍ରାଉଜର/WebView ରେ ସିଧା ମାଇକ୍ ରେକର୍ଡିଂ ଉପଲବ୍ଧ ନାହିଁ। ତଳେ "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" କିମ୍ବା "ଭଏସ୍ ଡେମୋ" ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Live MediaRecorder is unavailable in this browser/WebView. Use Record / Upload Audio or Try Voice Demo below.'
      );
      return;
    }

    // 2. If truly offline right when mic is tapped, immediately run spoken Odia/Sambalpuri voice demo
    if (!navigator.onLine) {
      triggerPreloadedVoiceDemo(
        props.lang === 'or'
          ? 'ଅଫଲାଇନ୍ ମୋଡ୍: ପ୍ରି-ଲୋଡେଡ୍ ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ଡେମୋ ପ୍ରଶ୍ନ ଚାଲୁଅଛି।'
          : 'Offline Mode: running pre-loaded Odia/Sambalpuri voice demo query.'
      );
      return;
    }

    // 3. Request mic stream using WebView/Android-safe constraints
    // (echoCancellation: false, noiseSuppression: false, autoGainControl: true)
    const permState = await queryMicrophonePermissionState();
    setAvatarState('thinking');
    setStatusDetail(
      props.lang === 'or'
        ? 'ମାଇକ୍ରୋଫୋନ୍ ଆରମ୍ଭ ହେଉଛି...'
        : 'Opening microphone...'
    );

    let stream: MediaStream;
    try {
      stream = await requestVerifiedMicStream();
    } catch (permErr) {
      const errName = permErr instanceof DOMException ? permErr.name : permErr instanceof Error ? permErr.name : 'MicError';
      const errDetail = permErr instanceof Error ? permErr.message : String(permErr);
      console.warn('[Mitra AI] Microphone access blocked or unavailable:', {
        errName,
        errDetail,
        permState,
      });
      stopMicResources();
      setAvatarState('idle');
      setStatusDetail('');

      const isDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError' ||
        permState === 'denied';
      const isMissing = errName === 'NotFoundError' || errName === 'DevicesNotFoundError';
      const isBusy = errName === 'NotReadableError' || errName === 'TrackStartError';

      if (props.isOfflineDemoActive && !isDenied) {
        triggerPreloadedVoiceDemo(
          props.lang === 'or'
            ? 'ମାଇକ୍ ନଥିବାରୁ ଅଫଲାଇନ୍ ଡେମୋ ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ପ୍ରଶ୍ନ ଚାଲୁଅଛି।'
            : 'No mic detected — running pre-loaded Odia/Sambalpuri Offline Voice Demo.'
        );
        return;
      }

      setMicPermissionBlocked(true);
      if (isDenied) {
        setMicError(
          props.lang === 'or'
            ? 'ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ବ୍ଲକ୍ ଅଛି। ବ୍ରାଉଜର address bar (🔒) କିମ୍ବା Android App Settings ରେ Microphone = Allow କରନ୍ତୁ, ନଚେତ୍ ତଳେ "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" କିମ୍ବା "ଭଏସ୍ ଡେମୋ" ଚଲାନ୍ତୁ।'
            : 'Microphone permission is blocked in this browser/preview. Allow Microphone in site settings (🔒 icon) or Android app settings, or use Record / Upload Audio or Try Voice Demo below.'
        );
      } else if (isMissing) {
        setMicError(
          props.lang === 'or'
            ? 'କୌଣସି ମାଇକ୍ରୋଫୋନ୍ ଡିଭାଇସ୍ ମିଳିଲା ନାହିଁ। ତଳେ ଅଡିଓ ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।'
            : 'No microphone device found. Connect a mic, upload an audio clip, or tap Try Voice Demo below.'
        );
      } else if (isBusy) {
        setMicError(
          props.lang === 'or'
            ? 'ମାଇକ୍ରୋଫୋନ୍ ଅନ୍ୟ ଆପ୍‌ରେ ବ୍ୟସ୍ତ ଅଛି। ଅନ୍ୟ ଅଡିଓ ଆପ୍ ବନ୍ଦ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
            : 'Microphone is busy in another app. Close other audio apps and retry, or use Record / Upload Audio below.'
        );
      } else {
        setMicError(
          props.lang === 'or'
            ? `ମାଇକ୍ରୋଫୋନ୍ ଉପଲବ୍ଧ ନାହିଁ (${errName})। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ତଳେ ଅଡିଓ ଅପଲୋଡ୍ / ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।`
            : `Microphone unavailable (${errName}). Tap Retry Mic, Record / Upload Audio, or Try Voice Demo below.`
        );
      }
      return;
    }

    // 4. Verified live mic stream acquired! Start MediaRecorder (with MIME fallback: webm/opus, mp4, ogg)
    mediaStreamRef.current = stream;
    recordedChunksRef.current = [];
    isListeningSessionRef.current = true;
    listeningStartedAtRef.current = Date.now();

    const preferredMime = pickSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch (recInitErr) {
      console.warn('[Mitra AI] MediaRecorder constructor fallback:', recInitErr, 'preferredMime=', preferredMime);
      try {
        recorder = new MediaRecorder(stream);
      } catch (fallbackRecErr) {
        console.warn('[Mitra AI] MediaRecorder default constructor unavailable:', fallbackRecErr);
        stopMicResources();
        setAvatarState('idle');
        setStatusDetail('');
        const msg = fallbackRecErr instanceof Error ? fallbackRecErr.message : String(fallbackRecErr);
        setMicError(
          props.lang === 'or'
            ? `MediaRecorder ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ (${msg})। ତଳେ ଅଡିଓ ରେକର୍ଡ୍ / ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।`
            : `MediaRecorder failed to initialize (${msg}). Use Record / Upload Audio or Try Voice Demo below.`
        );
        return;
      }
    }

    mediaRecorderRef.current = recorder;

    recorder.onerror = (ev) => {
      const recErr = (ev as unknown as { error?: DOMException }).error;
      console.warn('[Mitra AI] MediaRecorder runtime event:', recErr || ev);
      setMicError(
        latestPropsRef.current.lang === 'or'
          ? `ଅଡିଓ ରେକର୍ଡିଂ ତ୍ରୁଟି (${recErr?.name || 'MediaRecorderError'})। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।`
          : `MediaRecorder error (${recErr?.name || 'MediaRecorderError'}). Tap Retry Mic or Record / Upload Audio below.`
      );
    };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      const elapsedMs = Date.now() - listeningStartedAtRef.current;
      const chunks = [...recordedChunksRef.current];
      const finalMime = recorder.mimeType || preferredMime || 'audio/webm';
      recordedChunksRef.current = [];
      mediaRecorderRef.current = null;
      stopMicResources();

      const curProps = latestPropsRef.current;
      if (!navigator.onLine) {
        triggerPreloadedVoiceDemo(
          curProps.lang === 'or'
            ? 'ଅଫଲାଇନ୍ ମୋଡ୍: ପ୍ରି-ଲୋଡେଡ୍ ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ଡେମୋ ପ୍ରଶ୍ନ ଚାଲୁଅଛି।'
            : 'Offline Mode: running pre-loaded Odia/Sambalpuri voice demo query.'
        );
        return;
      }

      // Always encode & send recorded MediaRecorder blob as Base64 to Gemini multimodal API
      // (no RMS/volume threshold rejection!) as long as chunks exist or recording >= 0.5s
      const blob = new Blob(chunks, { type: finalMime });
      if (blob.size === 0) {
        console.warn('[Mitra AI] MediaRecorder produced 0-byte audio blob', {
          elapsedMs,
          chunkCount: chunks.length,
          finalMime,
        });
        if (curProps.isOfflineDemoActive) {
          triggerPreloadedVoiceDemo();
          return;
        }
        setMicError(
          curProps.lang === 'or'
            ? `ମାଇକ୍ରୋଫୋନ୍ ରୁ ଅଡିଓ ଡାଟା ଆସିଲା ନାହିଁ (0 bytes, ${finalMime})। "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" କିମ୍ବା "ଭଏସ୍ ଡେମୋ" ଚଲାନ୍ତୁ।`
            : `Audio recorder returned 0 bytes (${finalMime}, ${Math.round(elapsedMs)}ms). Use Record / Upload Audio or Try Voice Demo below.`
        );
        setAvatarState('idle');
        setStatusDetail('');
        return;
      }

      if (elapsedMs < MIN_RECORD_DURATION_MS && blob.size < 800) {
        setMicError(
          curProps.lang === 'or'
            ? 'ଦୟାକରି ଅତି କମ୍‌ରେ ଅଧ ସେକେଣ୍ଡ (0.5s) କହି ତାପରେ "ପଠାନ୍ତୁ" ଦବାନ୍ତୁ।'
            : 'Please speak for at least 0.5 seconds before tapping Send.'
        );
        setAvatarState('idle');
        setStatusDetail('');
        return;
      }

      await sendAudioBlobToGemini(blob, blob.type || finalMime, elapsedMs);
    };

    // Start MediaRecorder with 250ms timeslice so every chunk is captured reliably across browsers & WebViews
    try {
      recorder.start(250);
    } catch (startErr) {
      console.warn('[Mitra AI] MediaRecorder.start(250) failed:', startErr);
      stopMicResources();
      setAvatarState('idle');
      setStatusDetail('');
      setMicError(
        props.lang === 'or'
          ? `ଅଡିଓ ରେକର୍ଡିଂ ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ (${startErr instanceof Error ? startErr.message : String(startErr)})।`
          : `Could not start audio recording (${startErr instanceof Error ? startErr.message : String(startErr)}).`
      );
      return;
    }

    setAvatarState('listening');
    setListenSeconds(0);
    setStatusDetail(
      props.lang === 'or'
        ? 'ଶୁଣୁଛି... କଥା କହି ସାରିଲେ "ପଠାନ୍ତୁ" ଦବାନ୍ତୁ'
        : 'Listening... Tap to Send when finished'
    );

    // Visual-only avatar waveform meter (NEVER used to reject or auto-stop recording!)
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        const ctx = new AudioCtxCtor();
        micAudioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const pollWaveform = () => {
          if (!mediaStreamRef.current || !isListeningSessionRef.current) return;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          setAmplitude(Math.min(1, Math.max(0.12, rms * 4.5)));
          micRafRef.current = requestAnimationFrame(pollWaveform);
        };
        micRafRef.current = requestAnimationFrame(pollWaveform);
      }
    } catch {
      // Purely visual; recording works identically without AudioContext
    }

    listenTickerRef.current = window.setInterval(() => {
      if (!isListeningSessionRef.current) return;
      const elapsedSec = Math.min(
        Math.floor(MAX_LISTEN_MS / 1000),
        Math.floor((Date.now() - listeningStartedAtRef.current) / 1000)
      );
      setListenSeconds(elapsedSec);
    }, 500);

    // 15-second max safety limit (manual tap-to-stop sends immediately anytime before 15s)
    maxListenTimerRef.current = window.setTimeout(() => {
      if (isListeningSessionRef.current) {
        stopListeningAndSend();
      }
    }, MAX_LISTEN_MS);
  }, [sendAudioBlobToGemini, stopListeningAndSend, stopMicResources, stopVoicePlayback, triggerPreloadedVoiceDemo]);

  const handleToggleMic = useCallback(() => {
    if (avatarState === 'listening') {
      stopListeningAndSend();
    } else if (avatarState !== 'thinking') {
      setIsOpen(true);
      void startListening();
    }
  }, [avatarState, startListening, stopListeningAndSend]);

  // Global Alt+V shortcut to summon Mitra & start voice capture hands-free
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.key.toLowerCase() !== 'v') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      handleToggleMic();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleMic]);

  // ============================================================================
  // DOCUMENT HELPERS (SPEAK FULL DOCUMENT, COPY, DOWNLOAD)
  // ============================================================================
  const formatDocumentPlainText = (doc: GeneratedDocumentPayload): string => {
    const stepsBlock =
      doc.nextSteps.length > 0
        ? `\n\nNext Steps:\n${doc.nextSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
        : '';
    return `${doc.title}\nDate: ${doc.date}\nTo: ${doc.recipient}\nSubject: ${doc.subject}\n\n${doc.body}${stepsBlock}`;
  };

  const handleSpeakDocument = (doc: GeneratedDocumentPayload, respLang?: string) => {
    const stepsSpeech =
      doc.nextSteps.length > 0
        ? ` ${isOr ? 'ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ:' : 'Next steps:'} ${doc.nextSteps
            .map((s, i) => `${isOr ? `ପଦକ୍ଷେପ ${i + 1}:` : `Step ${i + 1}:`} ${s}`)
            .join('. ')}.`
        : '';
    const fullNarration = `${doc.title}. ${doc.recipient}. ${doc.subject}. ${doc.body}.${stepsSpeech}`;
    void speakUtterance(fullNarration, respLang);
  };

  const handleCopyDocument = async (msgId: string, doc: GeneratedDocumentPayload) => {
    try {
      await navigator.clipboard.writeText(formatDocumentPlainText(doc));
      setCopiedDocId(msgId);
      window.setTimeout(() => setCopiedDocId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadDocument = (doc: GeneratedDocumentPayload) => {
    const blob = new Blob([formatDocumentPlainText(doc)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.documentType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const defaultHeroStatus =
    statusDetail ||
    (avatarState === 'idle'
      ? isOr
        ? 'ଓଡ଼ିଆ ଓ ସମ୍ବଲପୁରୀ ASR ସକ୍ରିୟ · ସ୍ୱାଭାବିକ ଓଡ଼ିଆରେ କଥା ହୁଅନ୍ତୁ'
        : 'Odia & Sambalpuri Tuned ASR Ready · Native Odia Voice & Tools'
      : '');

  return (
    <aside
      aria-label={isOr ? 'ମିତ୍ର AI ଭଏସ୍ ସହାୟକ' : 'Mitra Voice AI Assistant'}
      className="no-print print:hidden fixed bottom-[80px] right-3.5 sm:bottom-[86px] sm:right-6 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-1.5rem)]"
    >
      {/* EXPANDED MULTILINGUAL VOICE AI STUDIO PANEL */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={isOr ? 'ମିତ୍ର ଭଏସ୍ AI ସହାୟକ' : 'Mitra Voice AI Assistant'}
          className="app-sheet-enter w-[430px] max-w-[calc(100vw-1.5rem)] max-h-[78vh] sm:max-h-[80vh] rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Top Bar */}
          <div className="px-4 py-3 bg-slate-950 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight truncate">
                {isOr ? 'ମିତ୍ର AI · ଭଏସ୍ ସହାୟକ' : 'Mitra AI · Voice Assistant'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {isOr
                  ? 'ବହୁଭାଷୀ ଭଏସ୍ · ଆପ୍ ନିୟନ୍ତ୍ରଣ · ହିସାବ · ଦସ୍ତାବିଜ୍'
                  : 'Multilingual Voice · Tools · Calculations · Docs'}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeak;
                  setAutoSpeak(next);
                  if (!next) stopVoicePlayback();
                }}
                aria-pressed={autoSpeak}
                title={
                  autoSpeak
                    ? isOr
                      ? 'ସ୍ୱୟଂ ଭଏସ୍ ଉତ୍ତର ଚାଲୁ'
                      : 'Auto-Speak ON'
                    : isOr
                      ? 'ସ୍ୱୟଂ ଭଏସ୍ ଉତ୍ତର ବନ୍ଦ'
                      : 'Auto-Speak OFF'
                }
                className={`w-10 h-10 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors ${
                  autoSpeak
                    ? 'bg-emerald-800 text-white hover:bg-emerald-700'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopVoicePlayback();
                    setMessages([]);
                  }}
                  aria-label={isOr ? 'ଚାଟ୍ ସଫା କରନ୍ତୁ' : 'Clear conversation'}
                  title={isOr ? 'ଚାଟ୍ ସଫା କରନ୍ତୁ' : 'Clear conversation'}
                  className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (avatarState === 'listening') stopMicResources();
                  setIsOpen(false);
                }}
                aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close assistant'}
                className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Language, Voice Persona & Speed Controls Strip */}
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 flex-1 min-w-[140px]">
              <Globe className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <select
                aria-label={isOr ? 'ଭଏସ୍ ଭାଷା' : 'Voice language'}
                value={voiceLanguage}
                onChange={(e) => setVoiceLanguage(e.target.value as VoiceLanguageCode)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900 min-h-[36px]"
              >
                {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel} — {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <select
              aria-label={isOr ? 'ସ୍ୱର ବାଛନ୍ତୁ' : 'Voice persona'}
              value={voicePersona}
              onChange={(e) => setVoicePersona(e.target.value as VoicePersonaName)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900 min-h-[36px]"
            >
              {VOICE_PERSONA_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {isOr ? v.labelOr : v.labelEn}
                </option>
              ))}
            </select>

            <select
              aria-label={isOr ? 'ଗତି' : 'Speech speed'}
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono-tabular font-bold text-slate-900 min-h-[36px]"
            >
              <option value={0.85}>0.85×</option>
              <option value={1}>1.0×</option>
              <option value={1.15}>1.15×</option>
            </select>
          </div>

          {/* Visual Avatar Stage */}
          <div className="px-4 py-4 bg-gradient-to-b from-slate-50 to-white border-b border-slate-200/80 flex flex-col items-center gap-2 shrink-0">
            <AssistantAvatar
              state={avatarState}
              amplitude={amplitude}
              size="hero"
              statusLabel={defaultHeroStatus}
            />

            {avatarState === 'listening' && (
              <div className="flex flex-col items-center gap-2 w-full">
                <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular text-center">
                  {isOr
                    ? `ରେକର୍ଡିଂ ଚାଲିଛି · 0:${String(listenSeconds).padStart(2, '0')} / 0:${Math.floor(MAX_LISTEN_MS / 1000)}`
                    : `Recording · 0:${String(listenSeconds).padStart(2, '0')} / 0:${Math.floor(MAX_LISTEN_MS / 1000)}`}
                </p>
                <button
                  type="button"
                  onClick={stopListeningAndSend}
                  className="app-tactile inline-flex items-center gap-2 rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 shadow-sm cursor-pointer min-h-[40px]"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isOr ? 'ଶୁଣୁଛି... ପଠାଇବାକୁ ଟ୍ୟାପ୍ କରନ୍ତୁ' : 'Listening... Tap to Send'}</span>
                </button>
              </div>
            )}

            {avatarState === 'speaking' && (
              <button
                type="button"
                onClick={stopVoicePlayback}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-900 hover:bg-rose-100 cursor-pointer min-h-[36px]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{isOr ? 'କହିବା ବନ୍ଦ କରନ୍ତୁ' : 'Stop Speaking'}</span>
              </button>
            )}
          </div>

          {/* Conversation Feed */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 bg-white">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-600 leading-relaxed text-center">
                  {isOr
                    ? 'ମାଇକ୍ ଦବାଇ ଓଡ଼ିଆ, ସମ୍ବଲପୁରୀ, ହିନ୍ଦୀ କିମ୍ବା English ରେ କୁହନ୍ତୁ, ତାପରେ "ପଠାନ୍ତୁ" ଦବାନ୍ତୁ — ମୁଁ ହିସାବ କରିବି, ମାପ ବଦଳାଇବି ଓ ଦସ୍ତାବିଜ୍ ପଢ଼ି ଶୁଣାଇବି।'
                    : 'Tap the mic to speak in Odia, Sambalpuri, Hindi, or English, then tap Send — Mitra runs live calculations, conversions, and reads answers aloud.'}
                </p>

                <button
                  type="button"
                  onClick={() => triggerPreloadedVoiceDemo()}
                  className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-900 cursor-pointer min-h-[42px]"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {isOr
                      ? 'ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ (ସ୍ୱର ସହିତ)'
                      : 'Try Odia/Sambalpuri Voice Demo (with Spoken Reply)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  {QUICK_VOICE_PROMPTS.map((item) => (
                    <button
                      key={item.labelEn}
                      type="button"
                      onClick={() => void submitQuery(isOr ? item.promptOr : item.promptEn)}
                      className="text-left rounded-xl border border-slate-200 bg-slate-50 hover:border-emerald-600 hover:bg-emerald-50/50 p-3 transition-colors cursor-pointer space-y-1 min-h-[68px]"
                    >
                      <p className="text-xs font-bold text-emerald-900">
                        {isOr ? item.labelOr : item.labelEn}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-snug">
                        {isOr ? item.promptOr : item.promptEn}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'user') {
                  const dialectLabel =
                    msg.asrMetadata?.detectedDialect === 'sambalpuri'
                      ? isOr
                        ? 'ସମ୍ବଲପୁରୀ ASR'
                        : 'Sambalpuri ASR'
                      : msg.asrMetadata?.detectedDialect === 'odia' ||
                          msg.asrMetadata?.detectedDialect === 'odia_english_mixed'
                        ? isOr
                          ? 'ଓଡ଼ିଆ ASR'
                          : 'Odia ASR'
                        : null;
                  const showNormalized =
                    Boolean(msg.asrMetadata?.normalizedOdia) &&
                    msg.asrMetadata?.normalizedOdia !== msg.text;

                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 text-white px-3.5 py-2.5 text-sm leading-relaxed space-y-1">
                        <p>{msg.text}</p>
                        {showNormalized && (
                          <p className="text-[11px] text-emerald-300/95 leading-snug pt-1 border-t border-slate-700/80">
                            {isOr ? 'ଓଡ଼ିଆ ରୂପ: ' : 'Odia parse: '}
                            {msg.asrMetadata!.normalizedOdia}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400 text-right font-mono-tabular">
                          {dialectLabel ? `${dialectLabel} · ` : ''}
                          {msg.timestamp}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="space-y-2.5">
                    <div
                      className={`rounded-2xl rounded-bl-md border p-3.5 space-y-3 ${
                        msg.isError
                          ? 'border-red-200 bg-red-50 text-red-950'
                          : 'border-slate-200 bg-slate-50/80 text-slate-900'
                      }`}
                    >
                      {/* Executed Function Call Metadata (clean unboxed text, zero static pills) */}
                      {msg.executedTools && msg.executedTools.length > 0 && (
                        <div className="space-y-1 pb-2 border-b border-slate-200/80">
                          {msg.executedTools.map((tool, tIdx) => (
                            <p
                              key={`${tool.name}-${tIdx}`}
                              className="text-[11px] font-semibold text-emerald-900 flex items-start gap-1.5"
                            >
                              <Wrench className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                              <span>
                                <strong>{tool.label}</strong> · {tool.summary}
                              </span>
                            </p>
                          ))}
                        </div>
                      )}

                      <p className="text-sm leading-relaxed whitespace-pre-line">{msg.text}</p>

                      {/* Numbered Calculation / Action Steps */}
                      {msg.steps && msg.steps.length > 0 && !msg.generatedDocument && (
                        <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700">
                              {isOr ? 'ପଦକ୍ଷେପ ବିବରଣୀ' : 'Step-by-Step Breakdown'}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void speakUtterance(
                                  msg.steps!
                                    .map((s, idx) => `Step ${idx + 1}: ${s}`)
                                    .join('. '),
                                  msg.responseLanguage
                                )
                              }
                              className="text-[11px] font-bold text-emerald-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{isOr ? 'ପଦକ୍ଷେପ ଶୁଣନ୍ତୁ' : 'Read Steps'}</span>
                            </button>
                          </div>
                          <ol className="space-y-1 list-decimal list-inside text-xs text-slate-700 leading-relaxed">
                            {msg.steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Generated Official Document Card */}
                      {msg.generatedDocument && (
                        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {msg.generatedDocument.documentType} · {msg.generatedDocument.date}
                                </span>
                              </p>
                              <h4 className="text-sm font-extrabold text-slate-950 mt-0.5">
                                {msg.generatedDocument.title}
                              </h4>
                            </div>
                          </div>

                          <div className="text-xs text-slate-700 space-y-1">
                            <p>
                              <strong className="text-slate-900">
                                {isOr ? 'ପ୍ରତି:' : 'To:'}
                              </strong>{' '}
                              {msg.generatedDocument.recipient}
                            </p>
                            <p>
                              <strong className="text-slate-900">
                                {isOr ? 'ବିଷୟ:' : 'Subject:'}
                              </strong>{' '}
                              {msg.generatedDocument.subject}
                            </p>
                          </div>

                          <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-3 text-xs text-slate-800 leading-relaxed whitespace-pre-line max-h-44 overflow-y-auto">
                            {msg.generatedDocument.body}
                          </div>

                          {msg.generatedDocument.nextSteps.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-[11px] font-bold text-slate-700">
                                {isOr ? 'ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ:' : 'Submission Next Steps:'}
                              </p>
                              <ol className="list-decimal list-inside text-xs text-slate-700 space-y-0.5">
                                {msg.generatedDocument.nextSteps.map((st, sIdx) => (
                                  <li key={sIdx}>{st}</li>
                                ))}
                              </ol>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleSpeakDocument(msg.generatedDocument!, msg.responseLanguage)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 text-white px-3 py-2 text-xs font-bold hover:bg-emerald-900 cursor-pointer min-h-[38px]"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{isOr ? 'ପୂର୍ଣ୍ଣ ଦସ୍ତାବିଜ୍ ଶୁଣନ୍ତୁ' : 'Read Document Aloud'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyDocument(msg.id, msg.generatedDocument!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[38px]"
                            >
                              {copiedDocId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {copiedDocId === msg.id
                                  ? isOr
                                    ? 'କପି ହେଲା'
                                    : 'Copied'
                                  : isOr
                                    ? 'କପି'
                                    : 'Copy'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownloadDocument(msg.generatedDocument!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[38px]"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{isOr ? 'ଡାଉନଲୋଡ୍' : 'Download'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Footer Replay Voice Action */}
                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span className="font-mono-tabular">{msg.timestamp}</span>
                        {msg.spokenScript && (
                          <button
                            type="button"
                            onClick={() =>
                              void speakUtterance(msg.spokenScript!, msg.responseLanguage)
                            }
                            className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer py-1 px-2 rounded-md hover:bg-emerald-50"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ପୁଣି ଶୁଣନ୍ତୁ' : 'Speak Again'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Hidden native OS audio recorder / file picker fallback (works even when WebView/iframe blocks getUserMedia) */}
          <input
            ref={audioFileInputRef}
            type="file"
            accept="audio/*"
            capture="user"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                setMicError(null);
                setMicPermissionBlocked(false);
                void sendAudioBlobToGemini(file, file.type || 'audio/mp4', 1000);
              }
            }}
          />

          {/* Mic Permission / Recovery Banner */}
          {micError && (
            <div
              role="alert"
              className="px-4 py-2.5 bg-amber-50 border-t border-amber-200 text-xs text-amber-950 space-y-2 shrink-0"
            >
              <div className="flex items-start gap-2 font-semibold leading-snug">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{micError}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => void startListening()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-100 cursor-pointer min-h-[34px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {micPermissionBlocked
                      ? isOr
                        ? 'ମାଇକ୍ ଅନୁମତି ପୁଣି ଯାଞ୍ଚ କରନ୍ତୁ'
                        : 'Retry Mic Permission'
                      : isOr
                        ? 'ପୁଣି କୁହନ୍ତୁ'
                        : 'Retry Mic'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer min-h-[34px]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍' : 'Record / Upload Audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerPreloadedVoiceDemo()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-900 cursor-pointer min-h-[34px]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isOr ? 'ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ' : 'Try Odia/Sambalpuri Voice Demo'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Thumb-Zone Voice + Text Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuery(inputText);
            }}
            className="p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={avatarState === 'thinking'}
              aria-pressed={avatarState === 'listening'}
              aria-label={
                avatarState === 'listening'
                  ? isOr
                    ? 'ରେକର୍ଡିଂ ବନ୍ଦ କରି ପଠାନ୍ତୁ'
                    : 'Stop recording and send'
                  : isOr
                    ? 'କଥା କୁହନ୍ତୁ'
                    : 'Speak to Mitra'
              }
              className={`app-tactile w-12 h-12 rounded-2xl inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                avatarState === 'listening'
                  ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-md shadow-rose-900/20'
                  : 'bg-emerald-800 text-white hover:bg-emerald-900 shadow-md shadow-emerald-950/15'
              }`}
            >
              {avatarState === 'listening' ? (
                <Square className="w-5 h-5 fill-current" />
              ) : avatarState === 'thinking' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={avatarState === 'thinking'}
              placeholder={
                isOr
                  ? 'ଓଡ଼ିଆ, ହିନ୍ଦୀ ବା English ରେ ପଚାରନ୍ତୁ...'
                  : 'Speak or type in any language...'
              }
              className="flex-1 min-w-0 h-12 rounded-2xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || avatarState === 'thinking'}
              aria-label={isOr ? 'ପଠାନ୍ତୁ' : 'Send message'}
              className="app-tactile w-12 h-12 rounded-2xl bg-slate-950 text-white hover:bg-slate-800 disabled:opacity-40 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* FLOATING VISUAL AVATAR LAUNCHER (Single Unified Voice Companion) */}
      <div className="flex items-center gap-2">
        {/* Direct 1-Tap Quick-Talk Mic Trigger */}
        <button
          type="button"
          onClick={handleToggleMic}
          aria-pressed={avatarState === 'listening'}
          aria-label={
            avatarState === 'listening'
              ? isOr
                ? 'ଭଏସ୍ ବନ୍ଦ କରି ପଠାନ୍ତୁ'
                : 'Stop listening and send'
              : isOr
                ? 'ସିଧା କଥା କୁହନ୍ତୁ (Alt+V)'
                : 'Quick voice talk (Alt+V)'
          }
          title={isOr ? 'ସିଧା କଥା କୁହନ୍ତୁ (Alt+V)' : 'Speak to Mitra AI (Alt+V)'}
          className={`app-tactile inline-flex items-center justify-center w-12 h-12 rounded-2xl border shadow-lg cursor-pointer ${
            avatarState === 'listening'
              ? 'bg-rose-600 text-white border-rose-800 ring-2 ring-rose-300'
              : 'bg-white text-emerald-900 border-slate-200 hover:border-emerald-600 hover:bg-emerald-50'
          }`}
        >
          {avatarState === 'listening' ? (
            <Square className="w-5 h-5 fill-current" />
          ) : (
            <Mic className="w-5 h-5" strokeWidth={2.4} />
          )}
        </button>

        {/* Visual Avatar Launcher Pill-Free Tactile Button */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="app-tactile inline-flex items-center gap-2.5 rounded-2xl bg-slate-950 text-white pl-1.5 pr-3.5 sm:pr-4 py-1.5 border border-slate-800 shadow-xl hover:bg-slate-900 cursor-pointer min-h-[56px]"
        >
          <AssistantAvatar state={avatarState} amplitude={amplitude} size="fab" />
          <div className="hidden sm:block text-left pr-0.5">
            <p className="text-xs font-extrabold leading-tight whitespace-nowrap">
              {isOr ? 'ମିତ୍ର AI' : 'Mitra AI'}
            </p>
            <p className="text-[10px] font-medium text-emerald-300 leading-tight whitespace-nowrap">
              {avatarState === 'speaking'
                ? isOr
                  ? 'କହୁଛନ୍ତି...'
                  : 'Speaking...'
                : avatarState === 'listening'
                  ? isOr
                    ? 'ଶୁଣୁଛି...'
                    : 'Listening...'
                  : avatarState === 'thinking'
                    ? isOr
                      ? 'ହିସାବ ଚାଲିଛି...'
                      : 'Working...'
                    : isOr
                      ? 'ଭଏସ୍ ସହାୟକ'
                      : 'Voice Assistant'}
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
}
