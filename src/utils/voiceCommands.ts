import type { Language, ModuleId } from '../types';
import {
  isMediaRecorderAsrSupported,
  MediaRecorderGeminiRecognizer,
} from './geminiMediaRecorderAsr';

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

const SUBTAB_NAV_EVENT = 'sahayata-hub:navigate-subtab';
const SUBTAB_STORAGE_PREFIX = 'sahayata_pending_subtab_';

export interface SubTabNavDetail {
  moduleId: string;
  subTab: string;
}

export function dispatchSubTabNavigation(moduleId: string, subTab: string): void {
  if (typeof window === 'undefined' || !moduleId || !subTab) return;
  try {
    sessionStorage.setItem(`${SUBTAB_STORAGE_PREFIX}${moduleId}`, subTab);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(
    new CustomEvent<SubTabNavDetail>(SUBTAB_NAV_EVENT, {
      detail: { moduleId, subTab },
    })
  );
}

export function subscribeSubTabNavigation(
  moduleId: string,
  onSubTab: (subTab: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const storageKey = `${SUBTAB_STORAGE_PREFIX}${moduleId}`;

  const consumePending = () => {
    try {
      const pending = sessionStorage.getItem(storageKey);
      if (pending) {
        sessionStorage.removeItem(storageKey);
        onSubTab(pending);
      }
    } catch {
      // ignore storage errors
    }
  };

  consumePending();

  const handler = (event: Event) => {
    const detail = (event as CustomEvent<SubTabNavDetail>).detail;
    if (detail && detail.moduleId === moduleId && detail.subTab) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      onSubTab(detail.subTab);
    }
  };

  window.addEventListener(SUBTAB_NAV_EVENT, handler);
  return () => window.removeEventListener(SUBTAB_NAV_EVENT, handler);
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
  return isMediaRecorderAsrSupported();
}

export function createGlobalSpeechRecognition(lang: Language): WebSpeechRecognition | null {
  if (!isMediaRecorderAsrSupported()) return null;

  const recognition = new MediaRecorderGeminiRecognizer(
    lang === 'or' ? 'odia-sambalpuri' : 'en-IN'
  );
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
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

  // 2. Read Aloud / Stop Audio actions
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

  // 3. Language switching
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

  // 4. Scoped Module Navigation (Teachers Hub, Students Hub, Settings, Home)
  if (
    hasAnyPhrase(text, [
      'teacher',
      'teachers hub',
      'panchapadi',
      'panchpadi',
      'knowledge',
      'pdf',
      'omr',
      'mdm',
      'mid day meal',
      'timetable',
      'smart bell',
      'question paper',
      'attendance',
      'subjective',
      'report card',
      'ଶିକ୍ଷକ',
      'ପଞ୍ଚପଦୀ',
      'ମଧ୍ୟାହ୍ନ ଭୋଜନ',
      'ଉପସ୍ଥାନ',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'teachers',
      labelEn: 'Opening Teachers Hub',
      labelOr: 'ଶିକ୍ଷକ କେନ୍ଦ୍ର ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'school setup',
      'setup',
      'master roster',
      'roster',
      'udise',
      'add student',
      'add class',
      'classes',
      'ସେଟଅପ୍',
      'ରୋଷ୍ଟର୍',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'setup',
      labelEn: 'Opening School Setup',
      labelOr: 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'settings',
      'profile',
      'pin',
      'pin lock',
      'preferences',
      'ସେଟିଂସ୍',
      'ପ୍ରୋଫାଇଲ୍',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'settings',
      labelEn: 'Opening Settings & Profile',
      labelOr: 'ସେଟିଂସ୍ ଓ ପ୍ରୋଫାଇଲ୍ ଖୋଲୁଛି',
    };
  }

  if (
    hasAnyPhrase(text, [
      'home',
      'dashboard',
      'main menu',
      'go back',
      'ମୁଖ୍ୟ ପୃଷ୍ଠା',
      'ହୋମ୍',
    ])
  ) {
    return {
      kind: 'navigate',
      module: 'home',
      labelEn: 'Opening Home',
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
    phraseEn: '"School Setup" / "Roster"',
    phraseOr: '"ବିଦ୍ୟାଳୟ ସେଟଅପ୍" / "ରୋଷ୍ଟର୍"',
    descEn: 'Open School Setup & Class Rosters',
    descOr: 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍ ଖୋଲନ୍ତୁ',
    sampleCommand: 'school setup',
  },
  {
    phraseEn: '"Teachers Hub" / "OMR" / "MDM"',
    phraseOr: '"ଶିକ୍ଷକ କେନ୍ଦ୍ର" / "ପଞ୍ଚପଦୀ"',
    descEn: 'Open Teacher Tools & Knowledge Vault',
    descOr: 'ଶିକ୍ଷକ କେନ୍ଦ୍ର ଖୋଲନ୍ତୁ',
    sampleCommand: 'teachers hub',
  },
  {
    phraseEn: '"Settings" / "Profile"',
    phraseOr: '"ସେଟିଂସ୍" / "ପ୍ରୋଫାଇଲ୍"',
    descEn: 'Open Profile, PIN & Language Settings',
    descOr: 'ସେଟିଂସ୍ ଓ PIN ପରିଚାଳନା ଖୋଲନ୍ତୁ',
    sampleCommand: 'settings',
  },
  {
    phraseEn: '"Read Aloud"',
    phraseOr: '"ଶୁଣନ୍ତୁ" / "Read Aloud"',
    descEn: 'Speak current screen or result',
    descOr: 'ବର୍ତ୍ତମାନ ପୃଷ୍ଠା ବା ଫଳାଫଳ ଶୁଣାନ୍ତୁ',
    sampleCommand: 'read aloud',
  },
  {
    phraseEn: '"Home"',
    phraseOr: '"ମୁଖ୍ୟ ପୃଷ୍ଠା" / "Home"',
    descEn: 'Return to Role Selector Home',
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
