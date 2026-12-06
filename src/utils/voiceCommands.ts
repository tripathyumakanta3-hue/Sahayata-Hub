import type { Language, ModuleId } from '../types';

export type VoiceActionType =
  | 'start_camera'
  | 'capture_photo'
  | 'close_camera'
  | 'read_aloud'
  | 'stop_reading';

export type ParsedVoiceCommand =
  | {
      kind: 'navigate';
      module: ModuleId;
      labelEn: string;
      labelOr: string;
    }
  | {
      kind: 'action';
      action: VoiceActionType;
      labelEn: string;
      labelOr: string;
    }
  | {
      kind: 'language';
      targetLang: Language;
      labelEn: string;
      labelOr: string;
    }
  | {
      kind: 'stop_listening';
      labelEn: string;
      labelOr: string;
    };

export interface VoiceActionEventDetail {
  action: VoiceActionType;
  handled: boolean;
}

const VOICE_ACTION_EVENT = 'sahayata-hub:voice-action';

export function dispatchVoiceAction(action: VoiceActionType): boolean {
  if (typeof window === 'undefined') return false;
  const detail: VoiceActionEventDetail = { action, handled: false };
  window.dispatchEvent(new CustomEvent<VoiceActionEventDetail>(VOICE_ACTION_EVENT, { detail }));
  return detail.handled;
}

export function subscribeVoiceAction(
  listener: (detail: VoiceActionEventDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<VoiceActionEventDetail>;
    if (custom.detail) {
      listener(custom.detail);
    }
  };
  window.addEventListener(VOICE_ACTION_EVENT, handler);
  return () => window.removeEventListener(VOICE_ACTION_EVENT, handler);
}

export interface WebSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: { transcript: string; confidence: number };
}

export interface WebSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<WebSpeechRecognitionResult>;
}

export interface WebSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: WebSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function isVoiceRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: new () => WebSpeechRecognition;
    webkitSpeechRecognition?: new () => WebSpeechRecognition;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function createGlobalSpeechRecognition(lang: Language): WebSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => WebSpeechRecognition;
    webkitSpeechRecognition?: new () => WebSpeechRecognition;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = lang === 'or' ? 'or-IN' : 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 2;
  return recognition;
}

function normalizeTranscript(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[.,!?;:'"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasAnyPhrase(text: string, phrases: string[]): boolean {
  for (const phrase of phrases) {
    if (phrase.length <= 4 && /^[a-z]+$/.test(phrase)) {
      const regex = new RegExp(`(?:^|\\s)${phrase}(?:$|\\s)`, 'i');
      if (regex.test(text)) return true;
    } else if (text.includes(phrase)) {
      return true;
    }
  }
  return false;
}

/**
 * Parses a spoken English or Odia transcript into a structured global navigation or action command.
 * Ordered so specific multi-word actions take precedence over broader single-word keywords.
 */
export function parseVoiceCommand(rawTranscript: string): ParsedVoiceCommand | null {
  const text = normalizeTranscript(rawTranscript);
  if (!text) return null;

  // 1. Stop voice listener
  if (
    hasAnyPhrase(text, [
      'stop listening',
      'turn off voice',
      'voice off',
      'mic off',
      'disable voice',
      'close voice',
      'ଭଏସ୍ ବନ୍ଦ',
      'ମାଇକ୍ ବନ୍ଦ',
    ])
  ) {
    return {
      kind: 'stop_listening',
      labelEn: 'Voice Assistant Paused',
      labelOr: 'ଭଏସ୍ ସହାୟକ ବନ୍ଦ ହେଲା',
    };
  }

  // 2. Camera actions
  if (
    hasAnyPhrase(text, [
      'close camera',
      'stop camera',
      'cancel camera',
      'turn off camera',
      'exit camera',
      'କ୍ୟାମେରା ବନ୍ଦ',
    ])
  ) {
    return {
      kind: 'action',
      action: 'close_camera',
      labelEn: 'Close Camera',
      labelOr: 'କ୍ୟାମେରା ବନ୍ଦ କରନ୍ତୁ',
    };
  }

  if (
    hasAnyPhrase(text, [
      'capture photo',
      'take photo',
      'take picture',
      'click photo',
      'capture image',
      'snap photo',
      'capture',
      'ଫଟୋ ଉଠା',
      'ଫଟୋ ନିଅ',
    ])
  ) {
    return {
      kind: 'action',
      action: 'capture_photo',
      labelEn: 'Capture Photo',
      labelOr: 'ଫଟୋ ଉଠାନ୍ତୁ',
    };
  }

  if (
    hasAnyPhrase(text, [
      'start camera',
      'open camera',
      'launch camera',
      'turn on camera',
      'camera on',
      'camera',
      'କ୍ୟାମେରା ଖୋଲ',
      'କ୍ୟାମେରା',
    ])
  ) {
    return {
      kind: 'action',
      action: 'start_camera',
      labelEn: 'Start Camera',
      labelOr: 'କ୍ୟାମେରା ଖୋଲନ୍ତୁ',
    };
  }

  // 3. Read Aloud / Stop Audio actions
  if (
    hasAnyPhrase(text, [
      'stop reading',
      'stop speaking',
      'stop audio',
      'stop voice',
      'be quiet',
      'quiet',
      'silence',
      'mute',
      'ପଢ଼ା ବନ୍ଦ',
      'ଶୁଣା ବନ୍ଦ',
      'ଚୁପ୍',
    ])
  ) {
    return {
      kind: 'action',
      action: 'stop_reading',
      labelEn: 'Stop Reading',
      labelOr: 'ପଢ଼ା ବନ୍ଦ କରନ୍ତୁ',
    };
  }

  if (
    hasAnyPhrase(text, [
      'read aloud',
      'read this',
      'read page',
      'read result',
      'speak aloud',
      'speak result',
      'replay audio',
      'narrate',
      'read',
      'ଶୁଣାଅ',
      'ଶୁଣନ୍ତୁ',
      'ପଢ଼ନ୍ତୁ',
      'ପଢ଼',
    ])
  ) {
    return {
      kind: 'action',
      action: 'read_aloud',
      labelEn: 'Read Aloud',
      labelOr: 'ଶୁଣନ୍ତୁ (Read Aloud)',
    };
  }

  // 4. Language switching
  if (
    hasAnyPhrase(text, [
      'switch to odia',
      'odia language',
      'speak odia',
      'odia',
      'oriya',
      'ଓଡ଼ିଆ',
    ])
  ) {
    return {
      kind: 'language',
      targetLang: 'or',
      labelEn: 'Switched to Odia (ଓଡ଼ିଆ)',
      labelOr: 'ଓଡ଼ିଆ ଭାଷା ଚୟନ ହେଲା',
    };
  }

  if (
    hasAnyPhrase(text, [
      'switch to english',
      'english language',
      'speak english',
      'english',
      'ଇଂରାଜୀ',
    ])
  ) {
    return {
      kind: 'language',
      targetLang: 'en',
      labelEn: 'Switched to English',
      labelOr: 'ଇଂରାଜୀ ଭାଷା ଚୟନ ହେଲା',
    };
  }

  // 5. Module Navigation
  if (
    hasAnyPhrase(text, [
      'krishi',
      'krushi',
      'kisan',
      'farmer',
      'farming',
      'crop',
      'paddy',
      'rice',
      'soil',
      'fertilizer',
      'agriculture',
      'କୃଷି',
      'କୃଷି ମିତ୍ର',
      'ଚାଷୀ',
      'ଧାନ',
      'ମାଟି',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'krishi',
      labelEn: 'Opening Krishi Mitra',
      labelOr: 'କୃଷି ମିତ୍ର ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'learner',
      'learning',
      'learn',
      'student',
      'study',
      'school',
      'teacher',
      'quiz',
      'omr',
      'timetable',
      'planner',
      'question paper',
      'homework',
      'ଶିକ୍ଷାର୍ଥୀ',
      'ପାଠପଢ଼ା',
      'ବିଦ୍ୟାଳୟ',
      'ଛାତ୍ର',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'learner',
      labelEn: 'Opening Learner Hub',
      labelOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'vision',
      'smart vision',
      'blind',
      'elderly',
      'medicine',
      'expiry',
      'currency',
      'scene',
      'ଦିବ୍ୟ ଦୃଷ୍ଟି',
      'ଦୃଷ୍ଟି',
      'ଔଷଧ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'vision',
      labelEn: 'Opening Smart Vision',
      labelOr: 'ଦିବ୍ୟ ଦୃଷ୍ଟି ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'weather',
      'forecast',
      'rain',
      'storm',
      'cyclone',
      'disaster',
      'temperature',
      'ପାଣିପାଗ',
      'ବର୍ଷା',
      'ବାତ୍ୟା',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'weather',
      labelEn: 'Opening Weather Alert',
      labelOr: 'ପାଣିପାଗ ସତର୍କତା ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'sign bridge',
      'sign language',
      'sign',
      'gesture',
      'deaf',
      'hand sign',
      'ସଙ୍କେତ',
      'ସଙ୍କେତ ସେତୁ',
      'ହାତ ଠାର',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'sign',
      labelEn: 'Opening Sign Bridge',
      labelOr: 'ସଙ୍କେତ ସେତୁ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'rojgar',
      'rozgar',
      'rojgar seba',
      'plumber',
      'electrician',
      'carpenter',
      'mason',
      'daily wage',
      'labor',
      'labour',
      'worker',
      'ରୋଜଗାର',
      'ରୋଜଗାର ସେବା',
      'ଶ୍ରମିକ',
      'ପ୍ଲମ୍ବର',
      'ଇଲେକ୍ଟ୍ରିସିଆନ୍',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'rojgar',
      labelEn: 'Opening Rojgar Seba in HELPDESK',
      labelOr: 'ହେଲ୍ପଡେସ୍କରେ ରୋଜଗାର ସେବା ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'finance',
      'expense',
      'expenses',
      'budget',
      'money',
      'income',
      'savings',
      'kharcha',
      'wallet',
      'calculator',
      'calculate',
      'construction',
      'bricks',
      'cement',
      'income tax',
      'tax',
      'bmi',
      'mid day meal',
      'mdm',
      'ration',
      'converter',
      'ଅର୍ଥ',
      'ଖର୍ଚ୍ଚ',
      'ସଞ୍ଚୟ',
      'କାଲକୁଲେଟର',
      'ହିସାବ',
      'ଆୟକର',
      'ମଧ୍ୟାହ୍ନ ଭୋଜନ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'calculator',
      labelEn: 'Opening Finance & Calculators',
      labelOr: 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'swasthya',
      'swastha',
      'health',
      'medication',
      'pill',
      'pills',
      'dosage',
      'water intake',
      'hydration',
      'step counter',
      'steps',
      'pedometer',
      'emergency',
      'ambulance',
      'medical id',
      'doctor',
      'ସ୍ୱାସ୍ଥ୍ୟ',
      'ଆମ୍ବୁଲାନ୍ସ',
      'ଜରୁରୀକାଳୀନ',
      'ପାଣି',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'swasthya',
      labelEn: 'Opening Swasthya Health Care',
      labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ସେବା ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'routine',
      'smart routine',
      'daily routine',
      'diary',
      'daily diary',
      'journal',
      'alarm',
      'wake up',
      'briefing',
      'morning briefing',
      'agenda',
      'bedtime',
      'sleep',
      'bhajan',
      'story',
      'stories',
      'ରୁଟିନ୍',
      'ଡାଏରୀ',
      'ଆଲାର୍ମ',
      'ଭଜନ',
      'କାହାଣୀ',
      'ଶୋଇବା',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'routine',
      labelEn: 'Opening Smart Routine & Daily Planner',
      labelOr: 'ସ୍ମାର୍ଟ ରୁଟିନ୍ ଓ ଦୈନିକ ଯୋଜନା ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'kaushal',
      'kaushal hub',
      'skill course',
      'skill courses',
      'vocational',
      'pmkvy',
      'certification',
      'କୌଶଳ',
      'କୌଶଳ ହବ୍',
      'ପ୍ରଶିକ୍ଷଣ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'kaushal',
      labelEn: 'Opening Kaushal Hub in HELPDESK',
      labelOr: 'ହେଲ୍ପଡେସ୍କରେ କୌଶଳ ହବ୍ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'scheme',
      'schemes',
      'government scheme',
      'welfare',
      'yojana',
      'subhadra',
      'pension',
      'scholarship',
      'pm kisan',
      'ayushman',
      'ଯୋଜନା',
      'ସରକାରୀ ଯୋଜନା',
      'ସୁଭଦ୍ରା',
      'ଭତ୍ତା',
      'ଛାତ୍ରବୃତ୍ତି',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'schemes',
      labelEn: 'Opening Scheme Helpdesk in HELPDESK',
      labelOr: 'ହେଲ୍ପଡେସ୍କରେ ଯୋଜନା ହେଲ୍ପଡେସ୍କ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'helpdesk',
      'help desk',
      'citizen helpdesk',
      'citizen services',
      'ହେଲ୍ପଡେସ୍କ',
      'ନାଗରିକ ସେବା',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'helpdesk',
      labelEn: 'Opening HELPDESK',
      labelOr: 'ହେଲ୍ପଡେସ୍କ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'career',
      'opportunity',
      'vacancy',
      'vacancies',
      'govt job',
      'government job',
      'private job',
      'jobs',
      'recruitment',
      'ossc',
      'opsc',
      'osssc',
      'ଚାକିରି',
      'କ୍ୟାରିଅର',
      'ନିଯୁକ୍ତି',
      'ସୁଯୋଗ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'career',
      labelEn: 'Opening Career & Opportunity',
      labelOr: 'କ୍ୟାରିଅର ଓ ସୁଯୋଗ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'civic',
      'civic issue',
      'grievance',
      'complaint',
      'pothole',
      'sanitation',
      'garbage',
      'streetlight',
      'street light',
      'municipal',
      'panchayat',
      'ନାଗରିକ',
      'ଅଭିଯୋଗ',
      'ପରିମଳ',
      'ଷ୍ଟ୍ରିଟଲାଇଟ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'civic',
      labelEn: 'Opening Civic Issues Reporter',
      labelOr: 'ନାଗରିକ ସମସ୍ୟା ରିପୋର୍ଟର ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'home',
      'dashboard',
      'main menu',
      'go back',
      'all services',
      'ମୁଖ୍ୟ ପୃଷ୍ଠା',
      'ହୋମ୍',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'home',
      labelEn: 'Opening Home Dashboard',
      labelOr: 'ମୁଖ୍ୟ ପୃଷ୍ଠା ଖୋଲୁଛି',
    };
  }

  return null;
}

export interface VoiceCommandExample {
  phraseEn: string;
  phraseOr: string;
  descEn: string;
  descOr: string;
  sampleCommand: string;
}

export const VOICE_COMMAND_EXAMPLES: VoiceCommandExample[] = [
  {
    phraseEn: '"HELPDESK"',
    phraseOr: '"ହେଲ୍ପଡେସ୍କ" / "HELPDESK"',
    descEn: 'Open unified HELPDESK',
    descOr: 'ସମନ୍ୱିତ ହେଲ୍ପଡେସ୍କ ଖୋଲନ୍ତୁ',
    sampleCommand: 'helpdesk',
  },
  {
    phraseEn: '"Kaushal" / "Skills"',
    phraseOr: '"କୌଶଳ" / "Kaushal"',
    descEn: 'Open Kaushal Hub in HELPDESK',
    descOr: 'ହେଲ୍ପଡେସ୍କରେ କୌଶଳ ହବ୍ ଖୋଲନ୍ତୁ',
    sampleCommand: 'kaushal',
  },
  {
    phraseEn: '"Civic" / "Grievance"',
    phraseOr: '"ନାଗରିକ" / "ଅଭିଯୋଗ"',
    descEn: 'Open Civic Report in HELPDESK',
    descOr: 'ହେଲ୍ପଡେସ୍କରେ ନାଗରିକ ରିପୋର୍ଟ ଖୋଲନ୍ତୁ',
    sampleCommand: 'civic',
  },
  {
    phraseEn: '"Career" / "Jobs"',
    phraseOr: '"ଚାକିରି" / "Career"',
    descEn: 'Open Career & Job in HELPDESK',
    descOr: 'ହେଲ୍ପଡେସ୍କରେ କ୍ୟାରିଅର ଓ ଚାକିରି ଖୋଲନ୍ତୁ',
    sampleCommand: 'career',
  },
  {
    phraseEn: '"Schemes" / "Yojana"',
    phraseOr: '"ଯୋଜନା" / "Schemes"',
    descEn: 'Open Scheme Helpdesk in HELPDESK',
    descOr: 'ହେଲ୍ପଡେସ୍କରେ ସରକାରୀ ଯୋଜନା ଖୋଲନ୍ତୁ',
    sampleCommand: 'schemes',
  },
  {
    phraseEn: '"Krishi"',
    phraseOr: '"କୃଷି" / "Krishi"',
    descEn: 'Open Krishi Mitra',
    descOr: 'କୃଷି ମିତ୍ର ଖୋଲନ୍ତୁ',
    sampleCommand: 'krishi',
  },
  {
    phraseEn: '"Learner"',
    phraseOr: '"ଶିକ୍ଷାର୍ଥୀ" / "Learner"',
    descEn: 'Open Learner Hub',
    descOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର ଖୋଲନ୍ତୁ',
    sampleCommand: 'learner',
  },
  {
    phraseEn: '"Vision"',
    phraseOr: '"ଦୃଷ୍ଟି" / "Vision"',
    descEn: 'Open Smart Vision',
    descOr: 'ଦିବ୍ୟ ଦୃଷ୍ଟି ଖୋଲନ୍ତୁ',
    sampleCommand: 'vision',
  },
  {
    phraseEn: '"Weather"',
    phraseOr: '"ପାଣିପାଗ" / "Weather"',
    descEn: 'Open Weather Alert',
    descOr: 'ପାଣିପାଗ ସତର୍କତା ଖୋଲନ୍ତୁ',
    sampleCommand: 'weather',
  },
  {
    phraseEn: '"Sign"',
    phraseOr: '"ସଙ୍କେତ" / "Sign"',
    descEn: 'Open Sign Bridge',
    descOr: 'ସଙ୍କେତ ସେତୁ ଖୋଲନ୍ତୁ',
    sampleCommand: 'sign',
  },
  {
    phraseEn: '"Rojgar"',
    phraseOr: '"ରୋଜଗାର" / "Rojgar"',
    descEn: 'Open Rojgar & Machinery Bazar',
    descOr: 'ରୋଜଗାର ବଜାର ଖୋଲନ୍ତୁ',
    sampleCommand: 'rojgar',
  },
  {
    phraseEn: '"Finance" / "Calculator" / "MDM"',
    phraseOr: '"ଖର୍ଚ୍ଚ" / "କାଲକୁଲେଟର" / "Finance"',
    descEn: 'Open Finance & Calculators',
    descOr: 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍ ଖୋଲନ୍ତୁ',
    sampleCommand: 'finance',
  },
  {
    phraseEn: '"Swasthya" / "Emergency"',
    phraseOr: '"ସ୍ୱାସ୍ଥ୍ୟ" / "Swasthya"',
    descEn: 'Open Swasthya Health & Emergency',
    descOr: 'ସ୍ୱାସ୍ଥ୍ୟ ଓ ଜରୁରୀକାଳୀନ ସେବା ଖୋଲନ୍ତୁ',
    sampleCommand: 'swasthya',
  },
  {
    phraseEn: '"Routine" / "Alarm" / "Bhajan"',
    phraseOr: '"ରୁଟିନ୍" / "ଭଜନ" / "Alarm"',
    descEn: 'Open Smart Routine & Daily Planner',
    descOr: 'ସ୍ମାର୍ଟ ରୁଟିନ୍ ଓ ଦୈନିକ ଯୋଜନା ଖୋଲନ୍ତୁ',
    sampleCommand: 'routine',
  },
  {
    phraseEn: '"Start Camera"',
    phraseOr: '"କ୍ୟାମେରା ଖୋଲ" / "Start Camera"',
    descEn: 'Launch active camera scanner',
    descOr: 'କ୍ୟାମେରା ସ୍କାନର୍ ଚାଲୁ କରନ୍ତୁ',
    sampleCommand: 'start camera',
  },
  {
    phraseEn: '"Capture Photo"',
    phraseOr: '"ଫଟୋ ଉଠା" / "Capture Photo"',
    descEn: 'Snap photo when camera is open',
    descOr: 'କ୍ୟାମେରା ଖୋଲା ଥିଲେ ଫଟୋ ଉଠାନ୍ତୁ',
    sampleCommand: 'capture photo',
  },
  {
    phraseEn: '"Read Aloud"',
    phraseOr: '"ଶୁଣନ୍ତୁ" / "Read Aloud"',
    descEn: 'Speak current screen or result',
    descOr: 'ବର୍ତ୍ତମାନ ପୃଷ୍ଠା ବା ଫଳାଫଳ ଶୁଣାନ୍ତୁ',
    sampleCommand: 'read aloud',
  },
  {
    phraseEn: '"Stop Reading"',
    phraseOr: '"ପଢ଼ା ବନ୍ଦ" / "Stop Reading"',
    descEn: 'Stop voice narration',
    descOr: 'ସ୍ୱର ପଠନ ବନ୍ଦ କରନ୍ତୁ',
    sampleCommand: 'stop reading',
  },
  {
    phraseEn: '"Home"',
    phraseOr: '"ମୁଖ୍ୟ ପୃଷ୍ଠା" / "Home"',
    descEn: 'Return to Home Dashboard',
    descOr: 'ମୁଖ୍ୟ ପୃଷ୍ଠାକୁ ଫେରନ୍ତୁ',
    sampleCommand: 'home',
  },
  {
    phraseEn: '"Odia" / "English"',
    phraseOr: '"ଓଡ଼ିଆ" / "English"',
    descEn: 'Switch interface language',
    descOr: 'ଆପ୍ ଭାଷା ବଦଳାନ୍ତୁ',
    sampleCommand: 'odia',
  },
];
