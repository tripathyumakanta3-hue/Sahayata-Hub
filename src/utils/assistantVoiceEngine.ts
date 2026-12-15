import type { Language } from '../types';
import { speakText, stopSpeaking } from './speech';

export type VoiceLanguageCode =
  | 'odia-sambalpuri'
  | 'or-IN'
  | 'sbp-IN'
  | 'auto'
  | 'en-IN'
  | 'hi-IN'
  | 'bn-IN'
  | 'te-IN'
  | 'ta-IN';

export type VoicePersonaName = 'Kore' | 'Puck' | 'Zephyr';

export type AssistantAvatarState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface AssistantAsrMetadata {
  rawTranscript?: string;
  normalizedOdia?: string;
  detectedDialect?: 'sambalpuri' | 'odia' | 'odia_english_mixed' | 'english' | 'hindi' | 'other';
  detectedLanguage?: string;
  confidence?: number;
  glossaryMatches?: Array<{ sambalpuri: string; odia: string }>;
  scriptCorrected?: boolean;
  asrEngine?: string;
}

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

export interface AssistantChatResponse {
  replyText: string;
  spokenScript: string;
  steps: string[];
  executedTools: ExecutedToolRecord[];
  uiActions: AssistantUiAction[];
  generatedDocument: GeneratedDocumentPayload | null;
  responseLanguage: string;
  detectedDialect?: string;
  enforceOdiaNative?: boolean;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenScript?: string;
  responseLanguage?: string;
  asrMetadata?: AssistantAsrMetadata;
  steps?: string[];
  executedTools?: ExecutedToolRecord[];
  generatedDocument?: GeneratedDocumentPayload | null;
  timestamp: string;
  isError?: boolean;
}

export const VOICE_LANGUAGE_OPTIONS: Array<{
  code: VoiceLanguageCode;
  label: string;
  nativeLabel: string;
  bcp47: string;
}> = [
  {
    code: 'odia-sambalpuri',
    label: 'Odia + Sambalpuri ASR',
    nativeLabel: 'ଓଡ଼ିଆ + ସମ୍ବଲପୁରୀ',
    bcp47: 'or-IN',
  },
  { code: 'sbp-IN', label: 'Sambalpuri (Kosli)', nativeLabel: 'ସମ୍ବଲପୁରୀ', bcp47: 'or-IN' },
  { code: 'or-IN', label: 'Odia (Standard)', nativeLabel: 'ଓଡ଼ିଆ', bcp47: 'or-IN' },
  { code: 'auto', label: 'Auto Multilingual', nativeLabel: 'Auto (All)', bcp47: 'or-IN' },
  { code: 'en-IN', label: 'English (India)', nativeLabel: 'English', bcp47: 'en-IN' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', bcp47: 'bn-IN' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', bcp47: 'te-IN' },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', bcp47: 'ta-IN' },
];

export const VOICE_PERSONA_OPTIONS: Array<{
  id: VoicePersonaName;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'Kore', labelEn: 'Mitra (Warm)', labelOr: 'ମିତ୍ର (ମଧୁର)' },
  { id: 'Puck', labelEn: 'Sahayak (Bright)', labelOr: 'ସହାୟକ (ସ୍ପଷ୍ଟ)' },
  { id: 'Zephyr', labelEn: 'Guru (Calm)', labelOr: 'ଗୁରୁ (ଶାନ୍ତ)' },
];

// ============================================================================
// NATURAL VOICE PLAYER WITH REAL-TIME AUDIO AMPLITUDE FOR VISUAL AVATAR
// ============================================================================
class AssistantVoicePlayer {
  private sessionId = 0;
  private audioEl: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private rafId: number | null = null;
  private abortCtrl: AbortController | null = null;
  private fallbackTimer: number | null = null;
  private wavCache = new Map<string, string>();

  stop(): void {
    this.sessionId += 1;
    if (this.abortCtrl) {
      try {
        this.abortCtrl.abort();
      } catch {
        // ignore
      }
      this.abortCtrl = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    stopSpeaking();
  }

  async speak(params: {
    text: string;
    language: string;
    voiceName: VoicePersonaName;
    playbackRate?: number;
    appLang: Language;
    onLoading?: () => void;
    onStart?: (engine: 'neural' | 'browser') => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
  }): Promise<void> {
    const cleanText = params.text.trim();
    if (!cleanText) {
      params.onEnd?.();
      return;
    }

    this.stop();
    const mySession = this.sessionId;
    const rate = Math.max(0.7, Math.min(1.5, params.playbackRate ?? 1.0));

    // If browser is offline, go straight to browser speech synthesis with organic cadence animation
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.playBrowserFallback(cleanText, params.appLang, rate, mySession, params);
      return;
    }

    params.onLoading?.();
    const cacheKey = `${params.voiceName}:${params.language}:${cleanText.slice(0, 600)}`;
    let audioBase64 = this.wavCache.get(cacheKey) || null;

    if (!audioBase64) {
      const controller = new AbortController();
      this.abortCtrl = controller;
      try {
        const res = await fetch('/api/voice-assistant/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            language: params.language || 'auto',
            voiceName: params.voiceName,
          }),
          signal: controller.signal,
        });
        if (mySession !== this.sessionId) return;
        if (res.ok) {
          const data = (await res.json()) as { audioBase64?: string };
          if (data.audioBase64) {
            audioBase64 = data.audioBase64;
            this.wavCache.set(cacheKey, audioBase64);
            if (this.wavCache.size > 16) {
              const firstKey = this.wavCache.keys().next().value;
              if (firstKey) this.wavCache.delete(firstKey);
            }
          }
        }
      } catch {
        // Fall through to browser speech synthesis cleanly
      }
    }

    if (mySession !== this.sessionId) return;

    if (audioBase64) {
      const played = await this.playNeuralWav(audioBase64, rate, mySession, params);
      if (played || mySession !== this.sessionId) return;
    }

    // Fallback to built-in bilingual speech engine if neural audio failed or was blocked
    this.playBrowserFallback(cleanText, params.appLang, rate, mySession, params);
  }

  private playNeuralWav(
    base64Audio: string,
    rate: number,
    mySession: number,
    callbacks: {
      onStart?: (engine: 'neural' | 'browser') => void;
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
    }
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (mySession !== this.sessionId) {
        resolve(false);
        return;
      }

      try {
        const binary = window.atob(base64Audio);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        this.objectUrl = url;

        const audio = new Audio(url);
        audio.playbackRate = rate;
        this.audioEl = audio;

        let analyser: AnalyserNode | null = null;
        try {
          const AudioCtxCtor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtxCtor) {
            if (!this.audioCtx || this.audioCtx.state === 'closed') {
              this.audioCtx = new AudioCtxCtor();
            }
            if (this.audioCtx.state === 'suspended') {
              void this.audioCtx.resume();
            }
            const source = this.audioCtx.createMediaElementSource(audio);
            analyser = this.audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            analyser.connect(this.audioCtx.destination);
          }
        } catch {
          analyser = null;
        }

        const startMeter = () => {
          if (analyser) {
            const dataArr = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (mySession !== this.sessionId || !this.audioEl || this.audioEl.paused) return;
              analyser?.getByteTimeDomainData(dataArr);
              let sumSq = 0;
              for (let i = 0; i < dataArr.length; i++) {
                const v = (dataArr[i] - 128) / 128;
                sumSq += v * v;
              }
              const rms = Math.sqrt(sumSq / dataArr.length);
              const normalized = Math.min(1, Math.max(0.08, rms * 3.8));
              callbacks.onAmplitude?.(normalized);
              this.rafId = requestAnimationFrame(tick);
            };
            this.rafId = requestAnimationFrame(tick);
          } else {
            let phase = 0;
            this.fallbackTimer = window.setInterval(() => {
              if (mySession !== this.sessionId) return;
              phase += 0.45;
              const wave = 0.25 + 0.55 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.6));
              callbacks.onAmplitude?.(wave);
            }, 90);
          }
        };

        audio.onplay = () => {
          if (mySession !== this.sessionId) {
            resolve(false);
            return;
          }
          callbacks.onStart?.('neural');
          startMeter();
        };

        audio.onended = () => {
          if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
          }
          if (this.fallbackTimer !== null) {
            window.clearInterval(this.fallbackTimer);
            this.fallbackTimer = null;
          }
          callbacks.onAmplitude?.(0);
          if (mySession === this.sessionId) {
            callbacks.onEnd?.();
          }
          resolve(true);
        };

        audio.onerror = () => {
          callbacks.onAmplitude?.(0);
          resolve(false);
        };

        audio.play().catch(() => {
          callbacks.onAmplitude?.(0);
          resolve(false);
        });
      } catch {
        resolve(false);
      }
    });
  }

  private playBrowserFallback(
    text: string,
    appLang: Language,
    rate: number,
    mySession: number,
    callbacks: {
      onStart?: (engine: 'neural' | 'browser') => void;
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
    }
  ): void {
    let phase = 0;
    const stopMeter = () => {
      if (this.fallbackTimer !== null) {
        window.clearInterval(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      callbacks.onAmplitude?.(0);
    };

    speakText(text, appLang, {
      playbackRate: rate,
      onStart: () => {
        if (mySession !== this.sessionId) return;
        callbacks.onStart?.('browser');
        this.fallbackTimer = window.setInterval(() => {
          if (mySession !== this.sessionId) {
            stopMeter();
            return;
          }
          phase += 0.55;
          const level = 0.22 + 0.62 * Math.abs(Math.sin(phase) * Math.sin(phase * 0.43 + 0.7));
          callbacks.onAmplitude?.(level);
        }, 90);
      },
      onEnd: () => {
        stopMeter();
        if (mySession === this.sessionId) {
          callbacks.onEnd?.();
        }
      },
      onError: () => {
        stopMeter();
        if (mySession === this.sessionId) {
          callbacks.onEnd?.();
        }
      },
    });
  }
}

export const assistantVoicePlayer = new AssistantVoicePlayer();

// ============================================================================
// UTILITY: CONVERT BLOB TO BASE64 DATA URL
// ============================================================================
export function blobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio blob.'));
      }
    };
    reader.onerror = () => reject(new Error('Audio read error.'));
    reader.readAsDataURL(blob);
  });
}
