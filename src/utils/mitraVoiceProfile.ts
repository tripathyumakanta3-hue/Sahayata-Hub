import type { Language } from '../types';

export type MitraVoiceLanguageCode =
  | 'odia-sambalpuri'
  | 'or-IN'
  | 'sbp-IN'
  | 'auto'
  | 'en-IN'
  | 'hi-IN'
  | 'bn-IN'
  | 'te-IN'
  | 'ta-IN';

export type MitraVoicePersonaName = 'Kore' | 'Puck' | 'Zephyr';

export interface MitraVoiceProfile {
  voiceLanguage: MitraVoiceLanguageCode;
  voicePersona: MitraVoicePersonaName;
  playbackRate: number;
  prosodyMode: 'conversational';
}

const STORAGE_KEY = 'mitra_voice_profile_v1';

const DEFAULT_PROFILE: MitraVoiceProfile = {
  voiceLanguage: 'odia-sambalpuri',
  voicePersona: 'Kore',
  playbackRate: 1.1,
  prosodyMode: 'conversational',
};

const VALID_LANGUAGES = new Set<string>([
  'odia-sambalpuri',
  'or-IN',
  'sbp-IN',
  'auto',
  'en-IN',
  'hi-IN',
  'bn-IN',
  'te-IN',
  'ta-IN',
]);

const VALID_PERSONAS = new Set<string>(['Kore', 'Puck', 'Zephyr']);

function clampRate(rate: unknown): number {
  const num = typeof rate === 'number' ? rate : Number(rate);
  if (!Number.isFinite(num)) return DEFAULT_PROFILE.playbackRate;
  return Math.max(0.75, Math.min(1.45, num));
}

function readStoredProfile(): MitraVoiceProfile {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_PROFILE };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<MitraVoiceProfile>;
    return {
      voiceLanguage: VALID_LANGUAGES.has(String(parsed.voiceLanguage))
        ? (parsed.voiceLanguage as MitraVoiceLanguageCode)
        : DEFAULT_PROFILE.voiceLanguage,
      voicePersona: VALID_PERSONAS.has(String(parsed.voicePersona))
        ? (parsed.voicePersona as MitraVoicePersonaName)
        : DEFAULT_PROFILE.voicePersona,
      playbackRate: clampRate(parsed.playbackRate),
      prosodyMode: 'conversational',
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

let currentProfile: MitraVoiceProfile = readStoredProfile();
const listeners = new Set<(profile: MitraVoiceProfile) => void>();

export function getMitraVoiceProfile(): MitraVoiceProfile {
  return { ...currentProfile };
}

export function updateMitraVoiceProfile(
  patch: Partial<Pick<MitraVoiceProfile, 'voiceLanguage' | 'voicePersona' | 'playbackRate'>>
): MitraVoiceProfile {
  currentProfile = {
    voiceLanguage:
      patch.voiceLanguage && VALID_LANGUAGES.has(patch.voiceLanguage)
        ? patch.voiceLanguage
        : currentProfile.voiceLanguage,
    voicePersona:
      patch.voicePersona && VALID_PERSONAS.has(patch.voicePersona)
        ? patch.voicePersona
        : currentProfile.voicePersona,
    playbackRate:
      patch.playbackRate !== undefined ? clampRate(patch.playbackRate) : currentProfile.playbackRate,
    prosodyMode: 'conversational',
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentProfile));
    }
  } catch {
    // Ignore storage quota errors
  }

  for (const fn of listeners) {
    try {
      fn(getMitraVoiceProfile());
    } catch {
      // Ignore subscriber errors
    }
  }
  return getMitraVoiceProfile();
}

export function subscribeMitraVoiceProfile(
  listener: (profile: MitraVoiceProfile) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Resolves the exact BCP-47 / regional cadence code matching Sahayak AI's active profile.
 * Preserves Sambalpuri (sbp-IN) vs Standard Odia (or-IN) regional cadence automatically.
 */
export function resolveMitraAnnouncementLang(
  text: string,
  requestedLang: Language | 'hi',
  profile: MitraVoiceProfile = getMitraVoiceProfile()
): string {
  const sample = (text || '').trim();
  const hasOdia = /[\u0B00-\u0B7F]/.test(sample);
  const hasDevanagari = /[\u0900-\u097F]/.test(sample);
  const hasBengali = /[\u0980-\u09FF]/.test(sample);
  const hasTelugu = /[\u0C00-\u0C7F]/.test(sample);
  const hasTamil = /[\u0B80-\u0BFF]/.test(sample);

  if (hasOdia || requestedLang === 'or') {
    if (profile.voiceLanguage === 'sbp-IN') return 'sbp-IN';
    return 'or-IN';
  }
  if (hasDevanagari || requestedLang === 'hi') return 'hi-IN';
  if (hasBengali) return 'bn-IN';
  if (hasTelugu) return 'te-IN';
  if (hasTamil) return 'ta-IN';

  return 'en-IN';
}

// ============================================================================
// NON-CIRCULAR BRIDGE BETWEEN speech.ts AND assistantVoiceEngine.ts
// ============================================================================
export interface NeuralSpeechBridgeCallbacks {
  playbackRate?: number;
  onLoading?: () => void;
  onStart?: (engine: 'neural' | 'browser', langCode: string) => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface NeuralSpeechBridge {
  speak: (params: {
    text: string;
    appLang: Language;
    resolvedLang: string;
    profile: MitraVoiceProfile;
    callbacks?: NeuralSpeechBridgeCallbacks;
  }) => void;
  stop: () => void;
}

let activeBridge: NeuralSpeechBridge | null = null;

export function registerMitraNeuralSpeechBridge(bridge: NeuralSpeechBridge): void {
  activeBridge = bridge;
}

export function getMitraNeuralSpeechBridge(): NeuralSpeechBridge | null {
  return activeBridge;
}

/**
 * Retained as a no-op so standard device/OS speechSynthesis remains active for
 * system notifications and bell announcements while Sahayak AI handles app-specific
 * neural verbal responses.
 */
export function installOsTtsSuppressor(): void {
  // Intentionally leave native device/OS speechSynthesis untouched and enabled.
}

export function isOsTtsSuppressed(): boolean {
  return false;
}
