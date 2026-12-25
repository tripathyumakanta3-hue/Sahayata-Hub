import type { Language, ModuleId } from '../types';
import {
  assistantVoicePlayer,
  type AssistantOperationMode,
  type AssistantUiAction,
  type ExecutedToolRecord,
  type GeneratedDocumentPayload,
  type VoicePersonaName,
} from './assistantVoiceEngine';

export interface GeminiLiveSessionConfig {
  voiceLanguage: string;
  voicePersona: VoicePersonaName;
  appLang: Language;
  activeModule: ModuleId;
  assistantMode: AssistantOperationMode;
  playbackRate: number;
  onReady?: () => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onAudioStart?: () => void;
  onAudioEnd?: () => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onAmplitude?: (level: number) => void;
  onToolResult?: (payload: {
    uiActions: AssistantUiAction[];
    executedTools: ExecutedToolRecord[];
    generatedDocument: GeneratedDocumentPayload | null;
  }) => void;
  onError?: (message: string, shouldFallback: boolean) => void;
  onClose?: () => void;
}

const LIVE_INPUT_RATE = 16000;
const LIVE_OUTPUT_RATE = 24000;

function downsampleTo16kInt16(input: Float32Array, srcRate: number): Int16Array {
  if (srcRate === LIVE_INPUT_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = srcRate / LIVE_INPUT_RATE;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[idx + 1] ?? a;
    const sample = Math.max(-1, Math.min(1, a + (b - a) * frac));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const sampleCount = Math.floor(len / 2);
  const bytes = new Uint8Array(sampleCount * 2);
  for (let i = 0; i < sampleCount * 2; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Direct bidirectional WebSocket client for Gemini Flash Live API (gemini-4-live).
 * - Streams 16kHz Int16 PCM mic frames immediately with zero MediaRecorder buffering
 * - Plays 24kHz raw PCM chunks gaplessly via Web Audio API the instant they arrive (<600ms)
 * - Drives photorealistic 3D lip-sync through assistantVoicePlayer.setExternalAnalyser
 * - Executes tool actions concurrently with live spoken output
 */
export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private config: GeminiLiveSessionConfig | null = null;
  private inCtx: AudioContext | null = null;
  private outCtx: AudioContext | null = null;
  private outAnalyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micProcessor: ScriptProcessorNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private isReady = false;
  private isPlayingAudio = false;
  private playbackEndTimer: number | null = null;
  private ampRafId: number | null = null;
  private ampBuf: Uint8Array<ArrayBuffer> | null = null;
  private playbackRate = 1.1;
  private connectedPersona: VoicePersonaName = 'Kore';
  private closedManually = false;

  get active(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN && this.isReady;
  }

  get persona(): VoicePersonaName {
    return this.connectedPersona;
  }

  get speaking(): boolean {
    return this.isPlayingAudio;
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.85, Math.min(1.4, rate));
  }

  private ensureOutputContext(): AudioContext | null {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    if (!this.outCtx || this.outCtx.state === 'closed') {
      try {
        this.outCtx = new AudioCtxCtor({ sampleRate: LIVE_OUTPUT_RATE });
      } catch {
        this.outCtx = new AudioCtxCtor();
      }
      const analyser = this.outCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.42;
      analyser.connect(this.outCtx.destination);
      this.outAnalyser = analyser;
      this.ampBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    }
    if (this.outCtx.state === 'suspended') {
      void this.outCtx.resume().catch(() => {});
    }
    return this.outCtx;
  }

  private startOutputAmpLoop(): void {
    if (this.ampRafId !== null) return;
    const poll = () => {
      if (!this.isPlayingAudio || !this.outAnalyser || !this.ampBuf) {
        this.ampRafId = null;
        return;
      }
      this.outAnalyser.getByteTimeDomainData(this.ampBuf);
      let sumSq = 0;
      for (let i = 0; i < this.ampBuf.length; i++) {
        const v = (this.ampBuf[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / this.ampBuf.length);
      this.config?.onAmplitude?.(Math.min(1, Math.max(0.08, rms * 4.2)));
      this.ampRafId = requestAnimationFrame(poll);
    };
    this.ampRafId = requestAnimationFrame(poll);
  }

  private stopOutputAmpLoop(): void {
    if (this.ampRafId !== null) {
      cancelAnimationFrame(this.ampRafId);
      this.ampRafId = null;
    }
  }

  private schedulePlaybackEndTimer(): void {
    if (!this.outCtx) return;
    if (this.playbackEndTimer !== null) {
      window.clearTimeout(this.playbackEndTimer);
      this.playbackEndTimer = null;
    }
    const remainingSec = Math.max(0, this.nextStartTime - this.outCtx.currentTime);
    this.playbackEndTimer = window.setTimeout(() => {
      this.playbackEndTimer = null;
      if (this.activeSources.size === 0 || (this.outCtx && this.outCtx.currentTime >= this.nextStartTime - 0.02)) {
        this.isPlayingAudio = false;
        this.stopOutputAmpLoop();
        assistantVoicePlayer.setExternalAnalyser(this.outCtx, this.outAnalyser, false);
        this.config?.onAmplitude?.(0);
        this.config?.onAudioEnd?.();
      } else {
        this.schedulePlaybackEndTimer();
      }
    }, Math.ceil(remainingSec * 1000) + 95);
  }

  private playPcmChunk(base64: string): void {
    const ctx = this.ensureOutputContext();
    if (!ctx) return;
    const float32 = base64ToFloat32Pcm(base64);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, LIVE_OUTPUT_RATE);
    buffer.getChannelData(0).set(float32);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = this.playbackRate;
    if (this.outAnalyser) {
      src.connect(this.outAnalyser);
    } else {
      src.connect(ctx.destination);
    }

    // Immediate gapless scheduling: zero stall on first syllable!
    const startAt = Math.max(ctx.currentTime + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration / this.playbackRate;

    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    };

    if (!this.isPlayingAudio) {
      this.isPlayingAudio = true;
      assistantVoicePlayer.setExternalAnalyser(ctx, this.outAnalyser, true);
      this.config?.onAudioStart?.();
      this.startOutputAmpLoop();
    }

    src.start(startAt);
    this.schedulePlaybackEndTimer();
  }

  clearPlaybackQueue(): void {
    if (this.playbackEndTimer !== null) {
      window.clearTimeout(this.playbackEndTimer);
      this.playbackEndTimer = null;
    }
    for (const src of Array.from(this.activeSources)) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
      this.activeSources.delete(src);
    }
    this.nextStartTime = 0;
    this.isPlayingAudio = false;
    this.stopOutputAmpLoop();
    assistantVoicePlayer.setExternalAnalyser(this.outCtx, this.outAnalyser, false);
    this.config?.onAmplitude?.(0);
  }

  async connect(cfg: GeminiLiveSessionConfig): Promise<void> {
    this.disconnect();
    this.closedManually = false;
    this.config = cfg;
    this.playbackRate = Math.max(0.85, Math.min(1.4, cfg.playbackRate || 1.1));
    this.connectedPersona = cfg.voicePersona;
    this.ensureOutputContext();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/voice-assistant/live`;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      const connectTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Gemini Live WebSocket timed out.'));
          this.disconnect();
        }
      }, 6500);

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceLanguage: cfg.voiceLanguage,
            voicePersona: cfg.voicePersona,
            appLang: cfg.appLang,
            activeModule: cfg.activeModule,
            assistantMode: cfg.assistantMode,
          })
        );
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = msg.type;

        if (type === 'ready') {
          this.isReady = true;
          window.clearTimeout(connectTimeout);
          if (!settled) {
            settled = true;
            resolve();
          }
          this.config?.onReady?.();
          return;
        }

        if (type === 'audio' && typeof msg.data === 'string') {
          this.playPcmChunk(msg.data);
          return;
        }

        if (type === 'input_transcript' && typeof msg.text === 'string') {
          this.config?.onInputTranscript?.(msg.text);
          return;
        }

        if (type === 'output_transcript' && typeof msg.text === 'string') {
          this.config?.onOutputTranscript?.(msg.text);
          return;
        }

        if (type === 'tool_result') {
          this.config?.onToolResult?.({
            uiActions: (msg.uiActions as AssistantUiAction[]) || [],
            executedTools: (msg.executedTools as ExecutedToolRecord[]) || [],
            generatedDocument: (msg.generatedDocument as GeneratedDocumentPayload | null) || null,
          });
          return;
        }

        if (type === 'interrupted') {
          this.clearPlaybackQueue();
          this.config?.onInterrupted?.();
          return;
        }

        if (type === 'turn_complete') {
          this.config?.onTurnComplete?.();
          return;
        }

        if (type === 'error') {
          const message = typeof msg.message === 'string' ? msg.message : 'Live API error.';
          const shouldFallback = Boolean(msg.fallback);
          window.clearTimeout(connectTimeout);
          if (!settled) {
            settled = true;
            reject(new Error(message));
          } else {
            this.config?.onError?.(message, shouldFallback);
          }
          return;
        }

        if (type === 'closed') {
          this.isReady = false;
          if (!this.closedManually) {
            this.config?.onClose?.();
          }
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        if (!settled) {
          settled = true;
          reject(new Error('Could not connect to Gemini Live WebSocket.'));
        }
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        this.isReady = false;
        this.stopMicStreaming();
        if (!settled) {
          settled = true;
          reject(new Error('Gemini Live WebSocket closed before ready.'));
        } else if (!this.closedManually) {
          this.config?.onClose?.();
        }
      };
    });
  }

  async startMicStreaming(stream: MediaStream): Promise<void> {
    this.stopMicStreaming();
    this.micStream = stream;

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) {
      throw new Error('Web Audio API is unavailable.');
    }

    let ctx: AudioContext;
    try {
      ctx = new AudioCtxCtor({ sampleRate: LIVE_INPUT_RATE });
    } catch {
      ctx = new AudioCtxCtor();
    }
    this.inCtx = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const src = ctx.createMediaStreamSource(stream);
    // 2048 samples (~128ms @ 16kHz) for ultra-low-latency direct streaming with zero MediaRecorder delay
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;

    processor.onaudioprocess = (e) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isReady) return;
      const samples = e.inputBuffer.getChannelData(0);

      // Compute lightweight RMS for live listening waveform
      let sumSq = 0;
      for (let i = 0; i < samples.length; i += 4) {
        sumSq += samples[i] * samples[i];
      }
      const rms = Math.sqrt(sumSq / (samples.length / 4));

      // Echo-safe half-duplex gate while speaker output is active (prevents feedback loop on tablets)
      const speakerActive =
        this.isPlayingAudio ||
        (this.outCtx !== null && this.outCtx.currentTime < this.nextStartTime + 0.08);
      if (speakerActive) {
        return;
      }

      this.config?.onAmplitude?.(Math.min(1, Math.max(0.08, rms * 4.5)));

      const pcm16 = downsampleTo16kInt16(samples, ctx.sampleRate);
      const b64 = int16ToBase64(pcm16);
      try {
        this.ws.send(JSON.stringify({ type: 'audio', data: b64 }));
      } catch {
        // ignore transient send error
      }
    };

    src.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(ctx.destination);

    this.micSource = src;
    this.micProcessor = processor;
  }

  stopMicStreaming(): void {
    if (this.micProcessor) {
      try {
        this.micProcessor.onaudioprocess = null;
        this.micProcessor.disconnect();
      } catch {
        // ignore
      }
      this.micProcessor = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.inCtx && this.inCtx.state !== 'closed') {
      void this.inCtx.close().catch(() => {});
      this.inCtx = null;
    }
  }

  sendText(text: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isReady) return false;
    const clean = text.trim();
    if (!clean) return false;
    this.ws.send(JSON.stringify({ type: 'text', text: clean }));
    return true;
  }

  updateContext(ctx: {
    voiceLanguage?: string;
    appLang?: Language;
    activeModule?: ModuleId;
    assistantMode?: AssistantOperationMode;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isReady) return;
    this.ws.send(JSON.stringify({ type: 'context', ...ctx }));
  }

  disconnect(): void {
    this.closedManually = true;
    this.isReady = false;
    this.stopMicStreaming();
    this.clearPlaybackQueue();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'close' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.outCtx && this.outCtx.state !== 'closed') {
      void this.outCtx.close().catch(() => {});
      this.outCtx = null;
      this.outAnalyser = null;
    }
    assistantVoicePlayer.setExternalAnalyser(null, null, false);
  }
}

export const geminiLiveClient = new GeminiLiveClient();
