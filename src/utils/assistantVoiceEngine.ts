import type { Language } from '../types';
import { stopSpeaking } from './speech';
import {
  getMitraVoiceProfile,
  isBrowserOnline,
  registerMitraNeuralSpeechBridge,
  resolveMitraAnnouncementLang,
} from './mitraVoiceProfile';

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

export interface LipSyncFrame {
  amplitude: number; // 0..1 overall vocal energy
  openness: number;  // 0..1 jaw drop (open vowels AA / O)
  width: number;     // 0..1 mouth stretch (wide vowels EE / I)
  round: number;     // 0..1 lip rounding (OO / U)
  consonant: number; // 0..1 crisp articulation / sibilance (S / T / P)
}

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

export type AssistantOperationMode = 'auto' | 'action' | 'chat';

export interface AssistantUiAction {
  type: 'navigate' | 'switch_language' | 'trigger_action';
  payload: string;
  subTab?: string;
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
  activeMode?: 'action' | 'chat';
  userTranscript?: string;
  asrMetadata?: AssistantAsrMetadata;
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
  activeMode?: 'action' | 'chat';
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

export type VoicePersonaGender = 'female' | 'male';

export const VOICE_PERSONA_OPTIONS: Array<{
  id: VoicePersonaName;
  gender: VoicePersonaGender;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'Kore', gender: 'female', labelEn: 'Sahayak AI (Female · Warm)', labelOr: 'ସହାୟକ AI (ମହିଳା · ମଧୁର)' },
  { id: 'Puck', gender: 'male', labelEn: 'Sahayak (Male · Bright)', labelOr: 'ସହାୟକ (ପୁରୁଷ · ସ୍ପଷ୍ଟ)' },
  { id: 'Zephyr', gender: 'male', labelEn: 'Guru (Male · Calm)', labelOr: 'ଗୁରୁ (ପୁରୁଷ · ଶାନ୍ତ)' },
];

export function getPersonaGender(voiceName: VoicePersonaName): VoicePersonaGender {
  const match = VOICE_PERSONA_OPTIONS.find((v) => v.id === voiceName);
  return match?.gender ?? 'female';
}

// ============================================================================
// NATURAL VOICE PLAYER WITH REAL-TIME AUDIO AMPLITUDE FOR VISUAL AVATAR
// ============================================================================
class AssistantVoicePlayer {
  private sessionId = 0;
  private audioEl: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private timeBuf: Uint8Array<ArrayBuffer> | null = null;
  private isAudioPlaying = false;
  private syntheticEnergy = 0;
  private syntheticPhase = 0;
  private rafId: number | null = null;
  private abortCtrl: AbortController | null = null;
  private fallbackTimer: number | null = null;
  private wavCache = new Map<string, string>();
  private pcmCache = new Map<string, ArrayBuffer>();
  private activeStreamSources = new Set<AudioBufferSourceNode>();
  private streamEndTimer: number | null = null;
  private queueAbortCtrls = new Set<AbortController>();
  private clauseQueue: Array<{
    text: string;
    language: string;
    voiceName: VoicePersonaName;
    rate: number;
    appLang: Language;
    prefetchPromise?: Promise<{ pcm?: ArrayBuffer; wav?: string; error?: boolean }>;
  }> = [];
  private clauseQueueActive = false;
  private clauseQueueFinishedAdding = false;
  private clauseQueuePlayingLoop = false;
  private clauseQueueCallbacks: {
    onLoading?: () => void;
    onStart?: (engine: 'neural' | 'browser') => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
  } | null = null;
  private clauseStartedOnce = false;
  private externalCtx: AudioContext | null = null;
  private externalAnalyser: AnalyserNode | null = null;
  private externalFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private externalTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private externalPlaying = false;

  /**
   * Connects an external real-time Web Audio AnalyserNode (such as the 24kHz
   * Gemini Flash Live API playback stream) directly into the 3D avatar lip-sync sampler.
   */
  setExternalAnalyser(ctx: AudioContext | null, analyser: AnalyserNode | null, playing: boolean): void {
    this.externalCtx = ctx;
    this.externalAnalyser = analyser;
    this.externalPlaying = playing;
    if (analyser) {
      if (!this.externalFreqBuf || this.externalFreqBuf.length !== analyser.frequencyBinCount) {
        this.externalFreqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
      if (!this.externalTimeBuf || this.externalTimeBuf.length !== analyser.fftSize) {
        this.externalTimeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }
    } else {
      this.externalFreqBuf = null;
      this.externalTimeBuf = null;
    }
  }

  /**
   * Zero-allocation real-time spectral lip-sync sampler called from the 3D render loop.
   * Reads Web Audio API FFT bands when neural audio is playing, or smooth syllable
   * cadence when falling back to browser SpeechSynthesis.
   */
  getLipSyncFrame(out: LipSyncFrame): LipSyncFrame {
    const useExternal =
      this.externalPlaying &&
      this.externalAnalyser !== null &&
      this.externalFreqBuf !== null &&
      this.externalTimeBuf !== null &&
      this.externalCtx !== null &&
      this.externalCtx.state === 'running';

    if (!this.isAudioPlaying && !useExternal) {
      out.amplitude = 0;
      out.openness = 0;
      out.width = 0;
      out.round = 0;
      out.consonant = 0;
      return out;
    }

    const activeAnalyser = useExternal ? this.externalAnalyser : this.analyser;
    const activeCtx = useExternal ? this.externalCtx : this.audioCtx;
    const activeFreqBuf = useExternal ? this.externalFreqBuf : this.freqBuf;
    const activeTimeBuf = useExternal ? this.externalTimeBuf : this.timeBuf;

    if (activeAnalyser && activeFreqBuf && activeTimeBuf && activeCtx && activeCtx.state === 'running') {
      activeAnalyser.getByteFrequencyData(activeFreqBuf);
      activeAnalyser.getByteTimeDomainData(activeTimeBuf);

      // Overall RMS energy from time-domain waveform
      let sumSq = 0;
      const tLen = activeTimeBuf.length;
      for (let i = 0; i < tLen; i++) {
        const v = (activeTimeBuf[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / tLen);
      const amp = Math.min(1, Math.max(0, rms * 4.4));

      // Compute frequency bin width (~sampleRate / fftSize, e.g. 48000 / 512 ≈ 93.75 Hz/bin)
      const binHz = activeCtx.sampleRate / activeAnalyser.fftSize;
      const fLen = activeFreqBuf.length;

      let lowSum = 0, lowCount = 0;     // 120–420 Hz (lip rounding OO/U, fundamental)
      let jawSum = 0, jawCount = 0;     // 320–950 Hz (jaw open AA/O F1 formant)
      let midSum = 0, midCount = 0;     // 950–2400 Hz (wide smile EE/I F2 formant)
      let hiSum = 0, hiCount = 0;       // 2400–6200 Hz (consonants/sibilants S/T/K)

      for (let i = 1; i < fLen; i++) {
        const hz = i * binHz;
        const val = activeFreqBuf[i] / 255;
        if (hz >= 120 && hz < 420) {
          lowSum += val;
          lowCount++;
        }
        if (hz >= 320 && hz < 950) {
          jawSum += val;
          jawCount++;
        }
        if (hz >= 950 && hz < 2400) {
          midSum += val;
          midCount++;
        }
        if (hz >= 2400 && hz <= 6200) {
          hiSum += val;
          hiCount++;
        }
      }

      const lowE = lowCount ? lowSum / lowCount : 0;
      const jawE = jawCount ? jawSum / jawCount : 0;
      const midE = midCount ? midSum / midCount : 0;
      const hiE = hiCount ? hiSum / hiCount : 0;

      // Normalize gently for crisp syllable articulation even at moderate volume
      out.amplitude = amp;
      out.openness = Math.min(1, Math.max(0, jawE * 2.1 + amp * 0.35 - hiE * 0.25));
      out.width = Math.min(1, Math.max(0, midE * 2.25 - lowE * 0.35));
      out.round = Math.min(1, Math.max(0, (lowE * 1.9 - midE * 0.65) * (0.4 + amp * 0.8)));
      out.consonant = Math.min(1, Math.max(0, hiE * 2.6));
      return out;
    }

    // Fallback syllable-cadence synthesis for SpeechSynthesis (no Web Audio stream available)
    this.syntheticPhase += 0.24;
    const p = this.syntheticPhase;
    const syllable = Math.max(0, Math.sin(p * 1.35) * 0.6 + Math.sin(p * 2.9 + 0.7) * 0.4);
    const e = Math.min(1, this.syntheticEnergy * (0.45 + syllable * 0.8));
    out.amplitude = e;
    out.openness = e * (0.45 + 0.55 * Math.abs(Math.sin(p * 0.85)));
    out.width = e * (0.25 + 0.7 * Math.abs(Math.cos(p * 0.65)));
    out.round = e * (0.15 + 0.55 * Math.max(0, Math.sin(p * 0.52 + 1.4)));
    out.consonant = e * (0.2 + 0.5 * Math.max(0, Math.sin(p * 3.4)));
    return out;
  }

  stop(): void {
    this.sessionId += 1;
    this.isAudioPlaying = false;
    this.syntheticEnergy = 0;
    this.clauseQueue = [];
    this.clauseQueueActive = false;
    this.clauseQueueFinishedAdding = false;
    this.clauseQueuePlayingLoop = false;
    this.clauseQueueCallbacks = null;
    this.clauseStartedOnce = false;
    if (this.abortCtrl) {
      try {
        this.abortCtrl.abort();
      } catch {
        // ignore
      }
      this.abortCtrl = null;
    }
    for (const ctrl of Array.from(this.queueAbortCtrls)) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.queueAbortCtrls.clear();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.streamEndTimer !== null) {
      window.clearTimeout(this.streamEndTimer);
      this.streamEndTimer = null;
    }
    for (const src of Array.from(this.activeStreamSources)) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
      this.activeStreamSources.delete(src);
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
    stopSpeaking(true);
  }

  /**
   * Begins a low-latency streaming clause queue for real-time LLM -> TTS playback.
   * Half-duplex mic gating stays active until finishClauseQueue() is called AND
   * every queued clause completes playback.
   */
  startClauseQueue(callbacks: {
    onLoading?: () => void;
    onStart?: (engine: 'neural' | 'browser') => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
  }): number {
    this.stop();
    this.clauseQueueActive = true;
    this.clauseQueueFinishedAdding = false;
    this.clauseQueueCallbacks = callbacks;
    this.clauseStartedOnce = false;
    return this.sessionId;
  }

  enqueueClause(params: {
    sessionId: number;
    text: string;
    language: string;
    voiceName: VoicePersonaName;
    playbackRate?: number;
    appLang: Language;
  }): void {
    if (!this.clauseQueueActive || params.sessionId !== this.sessionId) return;
    const cleanText = params.text.trim();
    if (!cleanText) return;
    const rate = Math.max(0.75, Math.min(1.45, params.playbackRate ?? 1.1));
    const cacheKey = `${params.voiceName}:${params.language}:${cleanText.slice(0, 600)}`;

    const entry: {
      text: string;
      language: string;
      voiceName: VoicePersonaName;
      rate: number;
      appLang: Language;
      prefetchPromise?: Promise<{ pcm?: ArrayBuffer; wav?: string; error?: boolean }>;
    } = {
      text: cleanText,
      language: params.language || 'auto',
      voiceName: params.voiceName,
      rate,
      appLang: params.appLang,
    };

    // Prefetch subsequent clauses while Clause 0 is already speaking!
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (!isOffline && this.clauseQueue.length > 0 && !this.pcmCache.has(cacheKey) && !this.wavCache.has(cacheKey)) {
      entry.prefetchPromise = this.prefetchClauseAudio(
        cleanText,
        entry.language,
        entry.voiceName,
        cacheKey,
        params.sessionId
      );
    }

    this.clauseQueue.push(entry);
    if (!this.clauseQueuePlayingLoop) {
      void this.drainClauseQueue(params.sessionId);
    }
  }

  finishClauseQueue(sessionId: number): void {
    if (sessionId !== this.sessionId || !this.clauseQueueActive) return;
    this.clauseQueueFinishedAdding = true;
    if (!this.clauseQueuePlayingLoop && this.clauseQueue.length === 0) {
      const cb = this.clauseQueueCallbacks;
      this.clauseQueueActive = false;
      this.clauseQueueCallbacks = null;
      this.isAudioPlaying = false;
      cb?.onAmplitude?.(0);
      cb?.onEnd?.();
    }
  }

  private async prefetchClauseAudio(
    text: string,
    language: string,
    voiceName: VoicePersonaName,
    cacheKey: string,
    mySession: number
  ): Promise<{ pcm?: ArrayBuffer; wav?: string; error?: boolean }> {
    const controller = new AbortController();
    this.queueAbortCtrls.add(controller);
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch('/api/voice-assistant/speak-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          voiceName,
          prosodyMode: 'conversational',
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      if (mySession !== this.sessionId) return { error: true };
      if (!res.ok || !res.body) return { error: true };

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (mySession !== this.sessionId) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          return { error: true };
        }
        if (value && value.byteLength > 0) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      const evenLen = total - (total % 2);
      if (evenLen < 64) return { error: true };
      const full = new Uint8Array(evenLen);
      let off = 0;
      for (const c of chunks) {
        const take = Math.min(c.byteLength, evenLen - off);
        if (take <= 0) break;
        full.set(c.subarray(0, take), off);
        off += take;
      }
      this.pcmCache.set(cacheKey, full.buffer);
      if (this.pcmCache.size > 24) {
        const firstKey = this.pcmCache.keys().next().value;
        if (firstKey) this.pcmCache.delete(firstKey);
      }
      return { pcm: full.buffer };
    } catch {
      window.clearTimeout(timeoutId);
      return { error: true };
    } finally {
      this.queueAbortCtrls.delete(controller);
    }
  }

  private async drainClauseQueue(mySession: number): Promise<void> {
    if (this.clauseQueuePlayingLoop || mySession !== this.sessionId) return;
    this.clauseQueuePlayingLoop = true;

    const cb = this.clauseQueueCallbacks;
    const perClauseCallbacks = {
      onStart: (engine: 'neural' | 'browser') => {
        if (!this.clauseStartedOnce && mySession === this.sessionId) {
          this.clauseStartedOnce = true;
          cb?.onStart?.(engine);
        }
      },
      onAmplitude: (level: number) => {
        if (mySession === this.sessionId) cb?.onAmplitude?.(level);
      },
      onEnd: () => {
        // Individual clause completed; final onEnd fires only after queue is drained
      },
    };

    while (mySession === this.sessionId && this.clauseQueueActive) {
      const next = this.clauseQueue.shift();
      if (!next) {
        if (this.clauseQueueFinishedAdding) break;
        await new Promise((r) => window.setTimeout(r, 24));
        continue;
      }

      if (!this.clauseStartedOnce) {
        cb?.onLoading?.();
      }

      const cacheKey = `${next.voiceName}:${next.language}:${next.text.slice(0, 600)}`;
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      let played = false;
      if (!isOffline) {
        const cachedPcm = this.pcmCache.get(cacheKey);
        if (cachedPcm) {
          played = await this.playPcmBuffer(cachedPcm, next.rate, mySession, perClauseCallbacks);
        } else if (next.prefetchPromise) {
          const pref = await next.prefetchPromise;
          if (mySession !== this.sessionId) break;
          if (pref.pcm) {
            played = await this.playPcmBuffer(pref.pcm, next.rate, mySession, perClauseCallbacks);
          } else if (pref.wav) {
            played = await this.playNeuralWav(pref.wav, next.rate, mySession, perClauseCallbacks);
          }
        } else {
          const cachedWav = this.wavCache.get(cacheKey);
          if (cachedWav) {
            played = await this.playNeuralWav(cachedWav, next.rate, mySession, perClauseCallbacks);
          } else {
            played = await this.playStreamingPcm(
              next.text,
              next.language,
              next.voiceName,
              next.rate,
              cacheKey,
              mySession,
              perClauseCallbacks
            );
          }
        }

        // Unary WAV fallback if streaming failed on this clause
        if (!played && mySession === this.sessionId) {
          const ctrl = new AbortController();
          this.queueAbortCtrls.add(ctrl);
          const tid = window.setTimeout(() => ctrl.abort(), 9000);
          try {
            const res = await fetch('/api/voice-assistant/speak', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: next.text,
                language: next.language,
                voiceName: next.voiceName,
                prosodyMode: 'conversational',
              }),
              signal: ctrl.signal,
            });
            window.clearTimeout(tid);
            if (mySession === this.sessionId && res.ok) {
              const data = (await res.json()) as { audioBase64?: string };
              if (data.audioBase64) {
                this.wavCache.set(cacheKey, data.audioBase64);
                played = await this.playNeuralWav(data.audioBase64, next.rate, mySession, perClauseCallbacks);
              }
            }
          } catch {
            window.clearTimeout(tid);
          } finally {
            this.queueAbortCtrls.delete(ctrl);
          }
        }
      }

      // OS default TTS is strictly suppressed globally — emit clean end/silence if neural API fails
      if (!played && mySession === this.sessionId) {
        this.handleNeuralUnavailable(mySession, perClauseCallbacks);
      }
    }

    this.clauseQueuePlayingLoop = false;
    if (mySession === this.sessionId && this.clauseQueueActive && this.clauseQueueFinishedAdding && this.clauseQueue.length === 0) {
      this.clauseQueueActive = false;
      this.clauseQueueCallbacks = null;
      this.isAudioPlaying = false;
      cb?.onAmplitude?.(0);
      cb?.onEnd?.();
    }
  }

  private hasNativeBrowserVoice(language: string, appLang: Language): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return false;
      const norm = (language || '').toLowerCase();
      if (norm.startsWith('or') || norm.startsWith('sbp') || norm === 'odia-sambalpuri') {
        return voices.some((v) => v.lang.toLowerCase().startsWith('or') || /odia|oriya/i.test(v.name));
      }
      if (norm.startsWith('hi')) {
        return voices.some((v) => v.lang.toLowerCase().startsWith('hi') || /hindi/i.test(v.name));
      }
      if (norm.startsWith('bn')) {
        return voices.some((v) => v.lang.toLowerCase().startsWith('bn'));
      }
      if (norm.startsWith('te')) {
        return voices.some((v) => v.lang.toLowerCase().startsWith('te'));
      }
      if (norm.startsWith('ta')) {
        return voices.some((v) => v.lang.toLowerCase().startsWith('ta'));
      }
      if (norm.startsWith('en') || appLang === 'en') {
        return voices.some((v) => v.lang.toLowerCase().startsWith('en'));
      }
    } catch {
      return false;
    }
    return false;
  }

  async speak(params: {
    text: string;
    language: string;
    voiceName: VoicePersonaName;
    playbackRate?: number;
    appLang: Language;
    preferInstantBrowser?: boolean;
    onLoading?: () => void;
    onStart?: (engine: 'neural' | 'browser') => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
    onError?: () => void;
  }): Promise<void> {
    const cleanText = params.text.trim();
    if (!cleanText) {
      params.onEnd?.();
      return;
    }

    this.stop();
    const mySession = this.sessionId;
    const rate = Math.max(0.75, Math.min(1.45, params.playbackRate ?? 1.1));

    const cacheKey = `${params.voiceName}:${params.language}:${cleanText.slice(0, 600)}`;

    // 1. Instant cached neural PCM / WAV replay (0ms latency!)
    const cachedPcm = this.pcmCache.get(cacheKey);
    if (cachedPcm) {
      const played = await this.playPcmBuffer(cachedPcm, rate, mySession, params);
      if (played || mySession !== this.sessionId) return;
    }

    const cachedWav = this.wavCache.get(cacheKey);
    if (cachedWav) {
      const played = await this.playNeuralWav(cachedWav, rate, mySession, params);
      if (played || mySession !== this.sessionId) return;
    }

    // 3. Low-latency progressive streaming neural TTS (/api/voice-assistant/speak-stream)
    // Starts warm human voice playback as soon as the first L16 PCM chunk arrives!
    params.onLoading?.();
    const streamed = await this.playStreamingPcm(
      cleanText,
      params.language || 'auto',
      params.voiceName,
      rate,
      cacheKey,
      mySession,
      params
    );
    if (streamed || mySession !== this.sessionId) return;

    // 4. Unary WAV fallback (/api/voice-assistant/speak)
    let audioBase64: string | null = null;
    const controller = new AbortController();
    this.abortCtrl = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch('/api/voice-assistant/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          language: params.language || 'auto',
          voiceName: params.voiceName,
          prosodyMode: 'conversational',
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      if (mySession !== this.sessionId) return;
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string };
        if (data.audioBase64) {
          audioBase64 = data.audioBase64;
          this.wavCache.set(cacheKey, audioBase64);
          if (this.wavCache.size > 20) {
            const firstKey = this.wavCache.keys().next().value;
            if (firstKey) this.wavCache.delete(firstKey);
          }
        }
      }
    } catch {
      window.clearTimeout(timeoutId);
    }

    if (mySession !== this.sessionId) return;

    if (audioBase64) {
      const played = await this.playNeuralWav(audioBase64, rate, mySession, params);
      if (played || mySession !== this.sessionId) return;
    }

    // 4. OS default TTS is strictly disabled app-wide — never fall back to robotic native voices.
    // Settle cleanly if offline or if the Gemini neural synthesis endpoint is unreachable.
    this.handleNeuralUnavailable(mySession, params);
  }

  private ensureAudioContext(): AudioContext | null {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtxCtor();
      this.analyser = null;
      this.freqBuf = null;
      this.timeBuf = null;
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    if (!this.analyser) {
      const node = this.audioCtx.createAnalyser();
      node.fftSize = 512;
      node.smoothingTimeConstant = 0.42;
      node.connect(this.audioCtx.destination);
      this.analyser = node;
      this.freqBuf = new Uint8Array(new ArrayBuffer(node.frequencyBinCount));
      this.timeBuf = new Uint8Array(new ArrayBuffer(node.fftSize));
    }
    return this.audioCtx;
  }

  private schedulePcmChunk(
    ctx: AudioContext,
    pcmBytes: Uint8Array,
    nextStartTime: number,
    rate: number,
    mySession: number,
    onAmplitude?: (level: number) => void
  ): { nextStartTime: number; durationSec: number } {
    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    if (sampleCount <= 0) return { nextStartTime, durationSec: 0 };

    const float32 = new Float32Array(sampleCount);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);
    let sumSq = 0;
    for (let i = 0; i < sampleCount; i++) {
      const s = view.getInt16(i * 2, true) / 32768;
      float32[i] = s;
      sumSq += s * s;
    }

    const buf = ctx.createBuffer(1, sampleCount, 24000);
    buf.getChannelData(0).set(float32);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    if (this.analyser) {
      src.connect(this.analyser);
    } else {
      src.connect(ctx.destination);
    }

    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTime);
    this.activeStreamSources.add(src);
    src.onended = () => {
      this.activeStreamSources.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(startAt);

    if (onAmplitude && mySession === this.sessionId) {
      const rms = Math.sqrt(sumSq / sampleCount);
      onAmplitude(Math.min(1, Math.max(0.1, rms * 3.8)));
    }

    const durationSec = buf.duration / rate;
    return { nextStartTime: startAt + durationSec, durationSec };
  }

  private async playPcmBuffer(
    rawBuf: ArrayBuffer,
    rate: number,
    mySession: number,
    callbacks: {
      onStart?: (engine: 'neural' | 'browser') => void;
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
    }
  ): Promise<boolean> {
    const ctx = this.ensureAudioContext();
    if (!ctx || mySession !== this.sessionId) return false;
    const pcmBytes = new Uint8Array(rawBuf);
    if (pcmBytes.byteLength < 64) return false;

    return new Promise((resolve) => {
      this.isAudioPlaying = true;
      callbacks.onStart?.('neural');
      const { nextStartTime, durationSec } = this.schedulePcmChunk(
        ctx,
        pcmBytes,
        ctx.currentTime + 0.02,
        rate,
        mySession,
        callbacks.onAmplitude
      );
      let phase = 0;
      this.fallbackTimer = window.setInterval(() => {
        if (mySession !== this.sessionId) return;
        phase += 0.45;
        callbacks.onAmplitude?.(0.24 + 0.54 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.55)));
      }, 90);
      const waitMs = Math.max(80, Math.ceil((nextStartTime - ctx.currentTime) * 1000) + 60);
      this.streamEndTimer = window.setTimeout(() => {
        if (this.fallbackTimer !== null) {
          window.clearInterval(this.fallbackTimer);
          this.fallbackTimer = null;
        }
        if (mySession === this.sessionId) this.isAudioPlaying = false;
        callbacks.onAmplitude?.(0);
        if (mySession === this.sessionId) callbacks.onEnd?.();
        resolve(durationSec > 0);
      }, waitMs);
    });
  }

  private async playStreamingPcm(
    text: string,
    language: string,
    voiceName: VoicePersonaName,
    rate: number,
    cacheKey: string,
    mySession: number,
    callbacks: {
      onStart?: (engine: 'neural' | 'browser') => void;
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
    }
  ): Promise<boolean> {
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    const controller = new AbortController();
    this.abortCtrl = controller;
    let firstByteTimer: number | null = window.setTimeout(() => controller.abort(), 6500);

    try {
      const res = await fetch('/api/voice-assistant/speak-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          voiceName,
          prosodyMode: 'conversational',
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        if (firstByteTimer !== null) window.clearTimeout(firstByteTimer);
        return false;
      }

      const reader = res.body.getReader();
      let started = false;
      let nextStartTime = ctx.currentTime + 0.04;
      let leftover = new Uint8Array(0);
      const collectedChunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (mySession !== this.sessionId) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          if (firstByteTimer !== null) window.clearTimeout(firstByteTimer);
          return false;
        }
        if (!value || value.byteLength === 0) continue;

        if (firstByteTimer !== null) {
          window.clearTimeout(firstByteTimer);
          firstByteTimer = null;
        }

        const merged = new Uint8Array(leftover.byteLength + value.byteLength);
        merged.set(leftover, 0);
        merged.set(value, leftover.byteLength);

        const evenLen = merged.byteLength - (merged.byteLength % 2);
        if (evenLen <= 0) {
          leftover = merged;
          continue;
        }
        const chunk = merged.slice(0, evenLen);
        leftover = merged.slice(evenLen);

        collectedChunks.push(chunk);
        totalBytes += chunk.byteLength;

        if (!started) {
          started = true;
          this.isAudioPlaying = true;
          callbacks.onStart?.('neural');
        }
        const resSched = this.schedulePcmChunk(
          ctx,
          chunk,
          nextStartTime,
          rate,
          mySession,
          callbacks.onAmplitude
        );
        nextStartTime = resSched.nextStartTime;
      }

      if (firstByteTimer !== null) window.clearTimeout(firstByteTimer);
      if (!started || totalBytes < 64) {
        if (mySession === this.sessionId) this.isAudioPlaying = false;
        return false;
      }

      // Save streamed PCM for instant 0ms replay
      const fullPcm = new Uint8Array(totalBytes);
      let offset = 0;
      for (const c of collectedChunks) {
        fullPcm.set(c, offset);
        offset += c.byteLength;
      }
      this.pcmCache.set(cacheKey, fullPcm.buffer);
      if (this.pcmCache.size > 20) {
        const firstKey = this.pcmCache.keys().next().value;
        if (firstKey) this.pcmCache.delete(firstKey);
      }

      const remainingMs = Math.max(40, Math.ceil((nextStartTime - ctx.currentTime) * 1000) + 80);
      await new Promise<void>((resolve) => {
        this.streamEndTimer = window.setTimeout(() => {
          if (mySession === this.sessionId) this.isAudioPlaying = false;
          callbacks.onAmplitude?.(0);
          if (mySession === this.sessionId) callbacks.onEnd?.();
          resolve();
        }, remainingMs);
      });
      return true;
    } catch {
      if (firstByteTimer !== null) window.clearTimeout(firstByteTimer);
      return false;
    }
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
        if ('preservesPitch' in audio) {
          audio.preservesPitch = true;
        }
        this.audioEl = audio;

        let analyser: AnalyserNode | null = null;
        try {
          const ctx = this.ensureAudioContext();
          if (ctx && this.analyser) {
            const source = ctx.createMediaElementSource(audio);
            source.connect(this.analyser);
            analyser = this.analyser;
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
          this.isAudioPlaying = true;
          callbacks.onStart?.('neural');
          startMeter();
        };

        audio.onended = () => {
          if (mySession === this.sessionId) this.isAudioPlaying = false;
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
          if (mySession === this.sessionId) this.isAudioPlaying = false;
          if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
          }
          if (this.fallbackTimer !== null) {
            window.clearInterval(this.fallbackTimer);
            this.fallbackTimer = null;
          }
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

  /**
   * Cleans up neural audio state and signals fallback when Sahayak AI's neural pipeline
   * is offline or unreachable, without disabling standard device/OS TTS.
   */
  private handleNeuralUnavailable(
    mySession: number,
    callbacks: {
      onAmplitude?: (level: number) => void;
      onEnd?: () => void;
      onError?: () => void;
    }
  ): void {
    if (mySession === this.sessionId) {
      this.isAudioPlaying = false;
      this.syntheticEnergy = 0;
    }
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    callbacks.onAmplitude?.(0);
    if (mySession === this.sessionId) {
      if (callbacks.onError) {
        callbacks.onError();
      } else {
        callbacks.onEnd?.();
      }
    }
  }
}

export const assistantVoicePlayer = new AssistantVoicePlayer();

// Register non-circular neural speech bridge so app-specific verbal responses route
// through Sahayak AI's neural voice engine while leaving standard device/OS TTS active
// for system notifications, bell announcements, and offline fallback.
const mitraNeuralBridge = {
  speak: ({
    text,
    appLang,
    resolvedLang,
    profile,
    callbacks,
  }: Parameters<Parameters<typeof registerMitraNeuralSpeechBridge>[0]['speak']>[0]) => {
    void assistantVoicePlayer.speak({
      text,
      language: resolvedLang,
      voiceName: profile.voicePersona,
      playbackRate: callbacks?.playbackRate ?? profile.playbackRate,
      appLang,
      onLoading: callbacks?.onLoading,
      onStart: (engine) => callbacks?.onStart?.(engine, resolvedLang),
      onEnd: callbacks?.onEnd,
      onError: callbacks?.onError,
    });
  },
  stop: () => {
    assistantVoicePlayer.stop();
  },
};

registerMitraNeuralSpeechBridge(mitraNeuralBridge);

/**
 * Ensures the global Sahayak AI neural voice engine bridge is eagerly initialized at app boot.
 */
export function initMitraNeuralVoiceEngine(): void {
  registerMitraNeuralSpeechBridge(mitraNeuralBridge);
}

// Shared LRU cache for unary neural WAV synthesis (Smart Bell PA sink & Digital Library downloads)
const sharedNeuralWavCache = new Map<string, { audioBase64: string; mimeType: string }>();

/**
 * Synthesizes WAV audio through Sahayak AI's exact neural voice engine & active prosody profile
 * (/api/voice-assistant/speak with conversational regional cadence and selected voice persona).
 */
export async function synthesizeMitraNeuralWavBase64(params: {
  text: string;
  lang: Language | 'hi';
  languageOverride?: string;
  voiceNameOverride?: VoicePersonaName;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{ audioBase64: string; mimeType: string; resolvedLang: string } | null> {
  const cleanText = params.text.trim();
  if (!cleanText || !isBrowserOnline()) return null;

  const profile = getMitraVoiceProfile();
  const resolvedLang =
    params.languageOverride || resolveMitraAnnouncementLang(cleanText, params.lang, profile);
  const voiceName = params.voiceNameOverride || profile.voicePersona;
  const cacheKey = `${voiceName}:${resolvedLang}:${profile.prosodyMode}:${cleanText.slice(0, 600)}`;

  const hit = sharedNeuralWavCache.get(cacheKey);
  if (hit) {
    sharedNeuralWavCache.delete(cacheKey);
    sharedNeuralWavCache.set(cacheKey, hit);
    return { ...hit, resolvedLang };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), params.timeoutMs ?? 12000);
  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch('/api/voice-assistant/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        language: resolvedLang,
        voiceName,
        prosodyMode: profile.prosodyMode,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onExternalAbort);
    if (!res.ok) return null;

    const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64) return null;

    const entry = { audioBase64: data.audioBase64, mimeType: data.mimeType || 'audio/wav' };
    sharedNeuralWavCache.set(cacheKey, entry);
    if (sharedNeuralWavCache.size > 32) {
      const oldestKey = sharedNeuralWavCache.keys().next().value;
      if (oldestKey) sharedNeuralWavCache.delete(oldestKey);
    }
    return { ...entry, resolvedLang };
  } catch {
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onExternalAbort);
    return null;
  }
}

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
