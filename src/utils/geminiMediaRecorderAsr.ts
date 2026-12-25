// ============================================================================
// STANDARD MediaRecorder -> Base64 -> GEMINI MULTIMODAL AUDIO ASR
// - Uses WebView/Android-safe audio constraints (echoCancellation: false,
//   noiseSuppression: false, autoGainControl: true) so mic input is never zeroed.
// - Never rejects recordings on low volume / RMS thresholds.
// - Supports manual tap-to-stop control with a 15-second max safety ceiling.
// ============================================================================

export interface GeminiSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: { transcript: string; confidence: number };
}

export interface GeminiSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<GeminiSpeechRecognitionResult>;
}

export interface GeminiAsrTranscriptionPayload {
  transcript?: string;
  rawTranscript?: string;
  normalizedOdia?: string;
  detectedDialect?: string;
  detectedLanguage?: string;
  confidence?: number;
  glossaryMatches?: Array<{ sambalpuri: string; odia: string }>;
  scriptCorrected?: boolean;
  asrEngine?: string;
  error?: string;
}

export function isMediaRecorderAsrSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export async function queryMicrophonePermissionState(): Promise<
  'granted' | 'denied' | 'prompt' | 'unknown'
> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
  } catch {
    // Some WebViews / Safari versions do not support querying 'microphone'
  }
  return 'unknown';
}

export const LOW_BITRATE_AUDIO_BPS = 16_000;

export function isEmbeddedInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

/**
 * Creates a compressed low-bitrate MediaRecorder (audio/webm;codecs=opus @ 16000 bps)
 * for instant uploads on rural/mobile connections, with safe fallbacks for Safari & Android WebViews.
 */
export function createCompressedAudioRecorder(
  stream: MediaStream,
  preferredMime = pickSupportedAudioMimeType()
): MediaRecorder {
  if (preferredMime) {
    try {
      return new MediaRecorder(stream, {
        mimeType: preferredMime,
        audioBitsPerSecond: LOW_BITRATE_AUDIO_BPS,
      });
    } catch {
      try {
        return new MediaRecorder(stream, { mimeType: preferredMime });
      } catch {
        // Fall through to default constructor
      }
    }
  }
  try {
    return new MediaRecorder(stream, { audioBitsPerSecond: LOW_BITRATE_AUDIO_BPS });
  } catch {
    return new MediaRecorder(stream);
  }
}

export function audioBlobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio blob to Base64.'));
      }
    };
    reader.onerror = () => reject(new Error('Audio read error.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Android WebView & Desktop safe microphone capture:
 * Disables aggressive echoCancellation & noiseSuppression (which often zero out
 * audio on Android WebViews / APK wrappers) while keeping autoGainControl: true.
 */
export async function requestVerifiedMicStream(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new DOMException(
      'navigator.mediaDevices.getUserMedia is unavailable in this browser/WebView.',
      'NotSupportedError'
    );
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
  } catch (err) {
    console.warn('[Sahayata Audio] Constraint getUserMedia failed, retrying plain { audio: true }:', err);
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'OverconstrainedError' || name === 'TypeError' || name === 'NotReadableError') {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } else {
      throw err;
    }
  }

  const tracks = stream.getAudioTracks();
  const hasLiveTrack = tracks.length > 0 && tracks.some((t) => t.readyState === 'live');
  if (!hasLiveTrack) {
    stream.getTracks().forEach((t) => t.stop());
    throw new DOMException('Microphone stream has no live audio track.', 'NotFoundError');
  }
  return stream;
}

export async function transcribeAudioBlobViaGemini(params: {
  blob: Blob;
  preferredLanguage: string;
}): Promise<GeminiAsrTranscriptionPayload> {
  const audioBase64 = await audioBlobToBase64DataUrl(params.blob);
  const res = await fetch('/api/asr/odia-sambalpuri', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: params.blob.type || 'audio/webm',
      preferredLanguage: params.preferredLanguage,
    }),
  });

  const data = (await res.json()) as GeminiAsrTranscriptionPayload;
  if (!res.ok) {
    throw new Error(data.error || `Gemini audio transcription failed (HTTP ${res.status}).`);
  }
  return data;
}

/**
 * Drop-in MediaRecorder + Gemini API recognizer for secondary modules
 * (SignBridge, FinanceTracker, DailyDiaryPanel, EnglishSpeakingTutor, VoiceCommandBar).
 * Manual tap-to-stop with 15-second max safety limit — never aborts on low volume.
 */
export class MediaRecorderGeminiRecognizer {
  lang = 'odia-sambalpuri';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;

  onstart: (() => void) | null = null;
  onresult: ((event: GeminiSpeechRecognitionEvent) => void) | null = null;
  onerror: ((event: { error: string; message?: string }) => void) | null = null;
  onend: (() => void) | null = null;

  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private maxTimerId: number | null = null;
  private isActive = false;
  private wasAborted = false;

  constructor(defaultLang = 'odia-sambalpuri') {
    this.lang = defaultLang;
  }

  start(): void {
    if (this.isActive) return;
    this.wasAborted = false;
    this.isActive = true;
    void this.beginRecording();
  }

  stop(): void {
    if (!this.isActive) return;
    this.isActive = false;
    this.clearTimers();

    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        if (typeof this.recorder.requestData === 'function') {
          this.recorder.requestData();
        }
      } catch {
        // ignore
      }
      this.recorder.stop();
    } else {
      this.releaseStream();
      this.onend?.();
    }
  }

  abort(): void {
    this.wasAborted = true;
    this.stop();
  }

  private clearTimers(): void {
    if (this.maxTimerId !== null) {
      window.clearTimeout(this.maxTimerId);
      this.maxTimerId = null;
    }
  }

  private releaseStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  private async beginRecording(): Promise<void> {
    try {
      const stream = await requestVerifiedMicStream();
      if (!this.isActive || this.wasAborted) {
        stream.getTracks().forEach((t) => t.stop());
        this.onend?.();
        return;
      }

      this.stream = stream;
      this.chunks = [];

      const mimeType = pickSupportedAudioMimeType();
      const recorder = createCompressedAudioRecorder(stream, mimeType);
      this.recorder = recorder;

      recorder.onerror = (ev) => {
        console.error('[MediaRecorderGeminiRecognizer] MediaRecorder error:', ev);
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const recorded = [...this.chunks];
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        this.chunks = [];
        this.recorder = null;
        this.clearTimers();
        this.releaseStream();

        if (this.wasAborted) {
          this.onend?.();
          return;
        }

        if (recorded.length === 0) {
          this.onerror?.({ error: 'audio-capture', message: 'Empty audio recording.' });
          this.onend?.();
          return;
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.onerror?.({ error: 'network', message: 'Offline — cannot reach Gemini ASR.' });
          this.onend?.();
          return;
        }

        try {
          const blob = new Blob(recorded, { type: finalMime });
          const preferredLang =
            this.lang === 'or-IN' || this.lang === 'or'
              ? 'odia-sambalpuri'
              : this.lang || 'odia-sambalpuri';

          const asr = await transcribeAudioBlobViaGemini({
            blob,
            preferredLanguage: preferredLang,
          });
          const transcript = (asr.rawTranscript || asr.transcript || '').trim();

          if (transcript) {
            const resultObj: GeminiSpeechRecognitionResult = {
              isFinal: true,
              length: 1,
              0: {
                transcript,
                confidence: typeof asr.confidence === 'number' ? asr.confidence : 0.94,
              },
            };
            this.onresult?.({
              resultIndex: 0,
              results: [resultObj],
            });
          } else {
            this.onerror?.({ error: 'no-speech', message: 'Gemini returned an empty transcript.' });
          }
        } catch (err) {
          console.error('[MediaRecorderGeminiRecognizer] Transcription failed:', err);
          this.onerror?.({
            error: 'network',
            message: err instanceof Error ? err.message : 'Gemini transcription error.',
          });
        } finally {
          this.onend?.();
        }
      };

      recorder.start(250);
      this.onstart?.();

      // 15-second max safety limit (manual stop() sends immediately anytime before that)
      this.maxTimerId = window.setTimeout(() => {
        if (this.isActive) {
          this.stop();
        }
      }, 15_000);
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      console.warn('[MediaRecorderGeminiRecognizer] Mic access unavailable:', errName || err);
      this.isActive = false;
      this.clearTimers();
      this.releaseStream();
      const mapped =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'not-allowed'
          : errName === 'NotFoundError'
            ? 'audio-capture'
            : 'service-not-allowed';
      this.onerror?.({
        error: mapped,
        message: err instanceof Error ? err.message : 'Microphone access failed.',
      });
      this.onend?.();
    }
  }
}
