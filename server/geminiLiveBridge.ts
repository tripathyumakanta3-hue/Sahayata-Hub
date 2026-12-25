import type { Server as HttpServer } from 'node:http';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { buildOdiaNativeSystemPromptBlock, isOdiaFamilyPreference } from './odiaSambalpuriAsr.ts';
import {
  executeVoiceTool,
  LANGUAGE_LABELS,
  VOICE_ASSISTANT_TOOLS,
  type AssistantOperationMode,
  type AssistantUiAction,
  type ExecutedToolRecord,
  type GeneratedDocumentPayload,
} from './voiceAssistant.ts';

// Live API (BidiGenerateContent) requires a dedicated module-scope v1beta client
// because @google/genai 3.x defaults to v1 (which returns 404 on Live WebSockets).
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const LIVE_WS_PATH = '/api/voice-assistant/live';
const LIVE_MODEL = 'gemini-4-live';
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Zephyr']);

interface LiveStartMessage {
  type: 'start';
  voiceLanguage?: string;
  voicePersona?: string;
  appLang?: 'en' | 'or';
  activeModule?: string;
  assistantMode?: AssistantOperationMode;
}

interface LiveContextMessage {
  type: 'context';
  voiceLanguage?: string;
  appLang?: 'en' | 'or';
  activeModule?: string;
  assistantMode?: AssistantOperationMode;
}

interface LiveAudioMessage {
  type: 'audio';
  data: string; // base64 Int16 16kHz mono PCM
}

interface LiveTextMessage {
  type: 'text';
  text: string;
}

interface LiveCloseMessage {
  type: 'close';
}

type ClientLiveMessage =
  | LiveStartMessage
  | LiveContextMessage
  | LiveAudioMessage
  | LiveTextMessage
  | LiveCloseMessage;

function buildLiveSystemInstruction(params: {
  voiceLanguage: string;
  appLang: 'en' | 'or';
  activeModule: string;
  assistantMode: AssistantOperationMode;
}): string {
  const enforceOdiaNative =
    isOdiaFamilyPreference(params.voiceLanguage) ||
    (params.voiceLanguage === 'auto' && params.appLang === 'or');
  const isSambalpuriTone = params.voiceLanguage === 'sbp-IN';
  const resolvedLang = isSambalpuriTone
    ? 'sbp-IN'
    : enforceOdiaNative
      ? 'or-IN'
      : params.voiceLanguage !== 'auto'
        ? params.voiceLanguage
        : params.appLang === 'or'
          ? 'or-IN'
          : 'en-IN';
  const langMeta = LANGUAGE_LABELS[resolvedLang] ?? LANGUAGE_LABELS['or-IN'];

  const odiaNativeBlock = buildOdiaNativeSystemPromptBlock({
    enforceOdiaNative,
    detectedDialect: isSambalpuriTone ? 'sambalpuri' : enforceOdiaNative ? 'odia' : 'english',
    isSambalpuriTone,
    targetLangName: langMeta.name,
  });

  const modeRule =
    params.assistantMode === 'chat'
      ? 'MODE 2 (CHAT): Answer conversationally in 1-2 short spoken sentences. Do not call tools.'
      : params.assistantMode === 'action'
        ? 'MODE 1 (ACTION): Call the appropriate tool immediately (navigateToModule, calculateMDM, draftDocument, switch_app_language, trigger_app_action) while briefly confirming aloud.'
        : 'DUAL-MODE: Call School Sahayak tools immediately when the user asks to open a module, calculate MDM, draft a letter/application, switch language, or open Smart Bell. For general study/everyday questions, answer directly in speech without calling tools.';

  return (
    `You are Sahayak AI (ସହାୟକ AI) — or Sahayak AI when speaking in a male voice — a real-time, ultra-low-latency voice assistant for School Sahayak (current screen="${params.activeModule}", uiLang="${params.appLang}"). ` +
    `Allowed modules ONLY: "learner" (subTabs: doubt, library, joyful, studio, planner, assembly, english, career, circulars, mdm, smartgate, omr, subjective, paper, track, studykit, reportcard, timetable, smartbell, syllabus, energy), "admin" (Administrator Console: school-wide notifications, academic calendar, academic analytics, syllabus oversight), "home", "settings". Never invent removed modules (routine, diary, farming, weather, health, finance, traffic, chat).\n` +
    `${modeRule}\n` +
    `${odiaNativeBlock}\n` +
    `REAL-TIME DELIVERY RULES: Begin speaking IMMEDIATELY with the direct answer — ZERO filler throat-clearing, ZERO markdown, 1-2 crisp natural spoken sentences per turn. ` +
    `PROSODY: ${langMeta.style}`
  );
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

export function attachGeminiLiveWebSocket(httpServer: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  // Route ONLY /api/voice-assistant/live upgrades so Vite HMR WebSockets are never intercepted
  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const host = req.headers.host || 'localhost:3000';
      const parsed = new URL(req.url || '/', `http://${host}`);
      if (parsed.pathname !== LIVE_WS_PATH) {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Session | null = null;
    let sessionPromise: Promise<Session> | null = null;
    let closed = false;
    let activeMeta = {
      voiceLanguage: 'odia-sambalpuri',
      voicePersona: 'Kore',
      appLang: 'or' as 'en' | 'or',
      activeModule: 'home',
      assistantMode: 'auto' as AssistantOperationMode,
    };

    const closeAll = () => {
      if (closed) return;
      closed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
      sessionPromise = null;
    };

    const openLiveSession = (cfg: LiveStartMessage): Promise<Session> => {
      if (!process.env.GEMINI_API_KEY) {
        return Promise.reject(
          new Error('GEMINI_API_KEY is not configured. Check Settings > Secrets.')
        );
      }

      activeMeta = {
        voiceLanguage: cfg.voiceLanguage || 'odia-sambalpuri',
        voicePersona:
          cfg.voicePersona && ALLOWED_VOICES.has(cfg.voicePersona) ? cfg.voicePersona : 'Kore',
        appLang: cfg.appLang === 'en' ? 'en' : 'or',
        activeModule: cfg.activeModule || 'home',
        assistantMode:
          cfg.assistantMode === 'action' || cfg.assistantMode === 'chat'
            ? cfg.assistantMode
            : 'auto',
      };

      const systemInstruction = buildLiveSystemInstruction(activeMeta);

      return liveAi.live
        .connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: activeMeta.voicePersona,
                },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ functionDeclarations: VOICE_ASSISTANT_TOOLS }],
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              if (!closed) {
                safeSend(clientWs, {
                  type: 'ready',
                  model: LIVE_MODEL,
                  voicePersona: activeMeta.voicePersona,
                });
              }
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;

              const serverContent = message.serverContent;

              // Stream user speech transcription concurrently as the user speaks
              if (serverContent?.inputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'input_transcript',
                  text: serverContent.inputTranscription.text,
                });
              }

              // Stream assistant spoken transcript concurrently with 24kHz PCM audio
              if (serverContent?.outputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'output_transcript',
                  text: serverContent.outputTranscription.text,
                });
              }

              // Zero-buffer pass-through: forward every 24kHz raw PCM chunk immediately
              const parts = serverContent?.modelTurn?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data) {
                  safeSend(clientWs, {
                    type: 'audio',
                    data: part.inlineData.data,
                  });
                }
              }

              if (serverContent?.interrupted) {
                safeSend(clientWs, { type: 'interrupted' });
              }

              if (serverContent?.turnComplete) {
                safeSend(clientWs, { type: 'turn_complete' });
              }

              // Concurrent in-session tool execution (navigation, MDM, document drafting, language)
              const calls = message.toolCall?.functionCalls ?? [];
              if (calls.length > 0 && session) {
                const uiActions: AssistantUiAction[] = [];
                const executedTools: ExecutedToolRecord[] = [];
                const docHolder: { doc: GeneratedDocumentPayload | null } = { doc: null };

                const functionResponses = calls.map((fc) => {
                  const result = executeVoiceTool(
                    fc.name || '',
                    (fc.args as Record<string, unknown>) || {},
                    uiActions,
                    executedTools,
                    docHolder
                  );
                  return {
                    id: fc.id,
                    name: fc.name || 'unknown',
                    response: { result },
                  };
                });

                // Push UI actions straight to browser immediately (never wait for speech to finish)
                if (uiActions.length > 0 || executedTools.length > 0 || docHolder.doc) {
                  safeSend(clientWs, {
                    type: 'tool_result',
                    uiActions,
                    executedTools,
                    generatedDocument: docHolder.doc,
                  });
                }

                try {
                  session.sendToolResponse({ functionResponses });
                } catch (toolErr) {
                  console.warn('[Gemini Live] Failed to send tool response:', toolErr);
                }
              }
            },
            onerror: (err) => {
              const msg =
                err instanceof Error
                  ? err.message
                  : typeof err === 'object' && err !== null && 'message' in err
                    ? String((err as { message?: unknown }).message)
                    : 'Live API connection error.';
              console.warn('[Gemini Live] Upstream error:', msg);
              safeSend(clientWs, { type: 'error', message: msg, fallback: true });
            },
            onclose: () => {
              if (!closed) {
                safeSend(clientWs, { type: 'closed' });
              }
              closeAll();
            },
          },
        })
        .then((connected) => {
          if (closed) {
            try {
              connected.close();
            } catch {
              // ignore
            }
            return connected;
          }
          session = connected;
          return connected;
        });
    };

    clientWs.on('message', (raw) => {
      let msg: ClientLiveMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientLiveMessage;
      } catch {
        return;
      }

      if (msg.type === 'start') {
        if (session) {
          try {
            session.close();
          } catch {
            // ignore
          }
          session = null;
        }
        sessionPromise = openLiveSession(msg);
        sessionPromise.catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          console.warn('[Gemini Live] Failed to open session:', message);
          safeSend(clientWs, {
            type: 'error',
            message,
            fallback: true,
          });
        });
        return;
      }

      if (msg.type === 'close') {
        closeAll();
        return;
      }

      if (msg.type === 'context' && session) {
        activeMeta = {
          ...activeMeta,
          voiceLanguage: msg.voiceLanguage ?? activeMeta.voiceLanguage,
          appLang: msg.appLang ?? activeMeta.appLang,
          activeModule: msg.activeModule ?? activeMeta.activeModule,
          assistantMode: msg.assistantMode ?? activeMeta.assistantMode,
        };
        try {
          session.sendContextUpdate({
            systemInstruction: buildLiveSystemInstruction(activeMeta),
          });
        } catch {
          // ignore transient context update failure
        }
        return;
      }

      if (!sessionPromise) return;

      if (msg.type === 'audio' && msg.data) {
        sessionPromise
          .then((s) => {
            if (!closed) {
              s.sendRealtimeInput({
                audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
              });
            }
          })
          .catch(() => {});
        return;
      }

      if (msg.type === 'text' && msg.text.trim()) {
        sessionPromise
          .then((s) => {
            if (!closed) {
              s.sendRealtimeInput({
                text: msg.text.trim(),
              });
            }
          })
          .catch(() => {});
      }
    });

    clientWs.on('close', closeAll);
    clientWs.on('error', closeAll);
  });
}
