import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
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
  Maximize2,
} from 'lucide-react';
import type { Language, ModuleId } from '../../types';
import {
  assistantVoicePlayer,
  blobToBase64DataUrl,
  getPersonaGender,
  VOICE_LANGUAGE_OPTIONS,
  VOICE_PERSONA_OPTIONS,
  type AssistantAsrMetadata,
  type AssistantAvatarState,
  type AssistantChatResponse,
  type AssistantMessage,
  type AssistantOperationMode,
  type AssistantUiAction,
  type GeneratedDocumentPayload,
  type VoiceLanguageCode,
  type VoicePersonaName,
} from '../../utils/assistantVoiceEngine';
import {
  getMitraVoiceProfile,
  updateMitraVoiceProfile,
} from '../../utils/mitraVoiceProfile';
import { dispatchSubTabNavigation } from '../../utils/voiceCommands';
import {
  createCompressedAudioRecorder,
  isEmbeddedInIframe,
  pickSupportedAudioMimeType,
  queryMicrophonePermissionState,
  requestVerifiedMicStream,
} from '../../utils/geminiMediaRecorderAsr';
import { geminiLiveClient } from '../../utils/geminiLiveClient';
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
    labelEn: 'MDM Calculation (45)',
    labelOr: 'MDM ହିସାବ (୪୫)',
    promptEn: 'Open MDM and calculate for 45 students.',
    promptOr: 'MDM ଖୋଲ ଏବଂ ୪୫ ଜଣ ଛାତ୍ରଙ୍କ ପାଇଁ ହିସାବ କର।',
  },
  {
    labelEn: 'Open Doubt Solver',
    labelOr: 'ସନ୍ଦେହ ସମାଧାନ ଖୋଲନ୍ତୁ',
    promptEn: 'Open School Setup to manage classes and rosters.',
    promptOr: 'ଛାତ୍ର କେନ୍ଦ୍ରରେ AI ସନ୍ଦେହ ସମାଧାନ ଖୋଲ।',
  },
  {
    labelEn: 'Draft Odia Leave',
    labelOr: 'ଛୁଟି ଦରଖାସ୍ତ',
    promptEn: 'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
    promptOr: 'ସ୍କୁଲ୍ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ ପାଖକୁ ୨ ଦିନର ସ୍ୱାସ୍ଥ୍ୟଗତ ଛୁଟି ଦରଖାସ୍ତ ଓଡ଼ିଆରେ ଲେଖ ଏବଂ ପଢ଼ି ଶୁଣାଅ।',
  },
];

// Manual two-state MediaRecorder capture (15s max safety limit, zero RMS/silence/duration rejection)
const MAX_LISTEN_MS = 15_000;

type UserIntentInput =
  | {
      kind: 'text';
      text: string;
      detectedSpokenLang?: string;
      asrMetadata?: AssistantAsrMetadata;
      forceSpeak?: boolean;
    }
  | {
      kind: 'audio';
      blob: Blob;
      mimeType: string;
      label?: string;
      forceSpeak?: boolean;
    };

function buildLocalOfflineResponse(query: string): AssistantChatResponse {
  const lower = query.toLowerCase();
  const isMdm =
    query.includes('ମଧ୍ୟାହ୍ନ') ||
    query.includes('MDM') ||
    lower.includes('mdm') ||
    lower.includes('mid day') ||
    lower.includes('mid-day');
  const isStudyQuestion =
    query.includes('ସଂଶ୍ଳେଷଣ') ||
    query.includes('ବୁଝାଇ') ||
    lower.includes('photosynthesis') ||
    lower.includes('what is');

  if (isMdm) {
    const numMatch = query.match(/\d+/);
    const students = numMatch ? Math.max(1, parseInt(numMatch[0], 10)) : 45;
    const riceKg = Math.round(students * 0.1 * 100) / 100;
    const costInr = Math.round(students * 6.19 * 100) / 100;
    const replyText =
      `ଜୁହାର! ଅଫଲାଇନ୍ ମୋଡ୍‌ରେ ${students} ଜଣ ପ୍ରାଥମିକ ଛାତ୍ରଙ୍କ ପାଇଁ PM POSHAN (MDM) ହିସାବ ପ୍ରସ୍ତୁତ ଅଛି।\n\n` +
      `ପଦକ୍ଷେପ ୧: ଛାତ୍ର ପିଛା ୧୦୦ ଗ୍ରାମ୍ ହିସାବରେ ମୋଟ ଚାଉଳ = ${riceKg} କି.ଗ୍ରା.।\n` +
      `ପଦକ୍ଷେପ ୨: ଛାତ୍ର ପିଛା ₹୬.୧୯ ହିସାବରେ ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ = ₹${costInr.toFixed(2)} ଟଙ୍କା।`;
    return {
      activeMode: 'action',
      replyText,
      spokenScript: replyText.replace(/\n+/g, ' '),
      steps: [
        `${students} Primary students × 100g rice = ${riceKg} kg rice`,
        `${students} Primary students × ₹6.19 = ₹${costInr.toFixed(2)} cooking cost`,
      ],
      executedTools: [
        {
          name: 'calculateMDM',
          label: 'PM POSHAN MDM Calculator (Offline)',
          summary: `${students} students · ${riceKg} kg rice · ₹${costInr.toFixed(2)}`,
        },
      ],
      uiActions: [
        {
          type: 'navigate',
          payload: 'teachers',
          subTab: 'mdm',
          label: 'Open Teachers Hub → MDM',
        },
      ],
      generatedDocument: null,
      responseLanguage: 'or-IN',
      detectedDialect: 'odia',
      enforceOdiaNative: true,
    };
  }

  if (isStudyQuestion) {
    const replyText =
      'ଆଲୋକ ସଂଶ୍ଳେଷଣ (Photosynthesis) ହେଉଛି ସେହି ପ୍ରକ୍ରିୟା ଯାହା ଦ୍ୱାରା ସବୁଜ ଉଦ୍ଭିଦ ସୂର୍ଯ୍ୟାଲୋକ, ପାଣି ଏବଂ ଅଙ୍ଗାରକାମ୍ଳ (CO₂) ବ୍ୟବହାର କରି ନିଜର ଖାଦ୍ୟ (ଗ୍ଲୁକୋଜ୍) ପ୍ରସ୍ତୁତ କରନ୍ତି ଏବଂ ଅମ୍ଳଜାନ (O₂) ଛାଡ଼ନ୍ତି।';
    return {
      activeMode: 'chat',
      replyText,
      spokenScript: replyText,
      steps: [],
      executedTools: [],
      uiActions: [],
      generatedDocument: null,
      responseLanguage: 'or-IN',
      detectedDialect: 'odia',
      enforceOdiaNative: true,
    };
  }

  const today = new Date().toLocaleDateString('en-IN');
  const doc: GeneratedDocumentPayload = {
    documentType: 'ଛୁଟି ଦରଖାସ୍ତ',
    title: 'ସ୍ୱାସ୍ଥ୍ୟଗତ କାରଣରୁ ୨ ଦିନର ଛୁଟି ଦରଖାସ୍ତ',
    recipient: 'ମାନ୍ୟବର ପ୍ରଧାନଶିକ୍ଷକ, ଉଚ୍ଚ ବିଦ୍ୟାଳୟ',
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
    activeMode: 'action',
    replyText,
    spokenScript: `${replyText} ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ: ପଦକ୍ଷେପ ୧: ${doc.nextSteps[0]} ପଦକ୍ଷେପ ୨: ${doc.nextSteps[1]}`,
    steps: doc.nextSteps,
    executedTools: [
      {
        name: 'draftDocument',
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

  const [isOpen, setIsOpen] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [overlayFading, setOverlayFading] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [avatarState, setAvatarState] = useState<AssistantAvatarState>('idle');
  const [amplitude, setAmplitude] = useState(0);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguageCode>(
    () => getMitraVoiceProfile().voiceLanguage
  );
  const [voicePersona, setVoicePersona] = useState<VoicePersonaName>(
    () => getMitraVoiceProfile().voicePersona
  );
  const voiceGender = getPersonaGender(voicePersona);
  const [assistantMode, setAssistantMode] = useState<AssistantOperationMode>('auto');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(
    () => getMitraVoiceProfile().playbackRate
  );

  const [inputText, setInputText] = useState('');
  const [statusDetail, setStatusDetail] = useState('');
  const [listenSeconds, setListenSeconds] = useState(0);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micPermissionBlocked, setMicPermissionBlocked] = useState(false);
  const [isIframeMicBlocked, setIsIframeMicBlocked] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const isListeningSessionRef = useRef<boolean>(false);
  const liveModeRef = useRef<boolean>(false);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  const discardOnStopRef = useRef<boolean>(false);
  const autoResumeTimerRef = useRef<number | null>(null);
  const speechDetectedInTurnRef = useRef<boolean>(false);
  const lastSpeechAtRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.012);
  const startListeningRef = useRef<(() => Promise<void>) | null>(null);
  const listeningStartedAtRef = useRef<number>(0);
  const maxListenTimerRef = useRef<number | null>(null);
  const listenTickerRef = useRef<number | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const liveApiActiveRef = useRef<boolean>(false);
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveUserTextRef = useRef<string>('');
  const liveAssistantMsgIdRef = useRef<string | null>(null);
  const liveAssistantTextRef = useRef<string>('');
  const messagesRef = useRef<AssistantMessage[]>(messages);
  messagesRef.current = messages;
  const overlayFadeTimerRef = useRef<number | null>(null);
  const overlayHideTimerRef = useRef<number | null>(null);

  const latestPropsRef = useRef({
    lang,
    activeModule,
    voiceLanguage,
    voicePersona,
    assistantMode,
    autoSpeak,
    playbackRate,
    onNavigate,
    onChangeLang,
    onOpenSmartBell,
  });
  latestPropsRef.current = {
    lang,
    activeModule,
    voiceLanguage,
    voicePersona,
    assistantMode,
    autoSpeak,
    playbackRate,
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

  const clearAutoResumeTimer = useCallback(() => {
    if (autoResumeTimerRef.current !== null) {
      window.clearTimeout(autoResumeTimerRef.current);
      autoResumeTimerRef.current = null;
    }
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
    clearAutoResumeTimer();
    if (streamAbortRef.current) {
      try {
        streamAbortRef.current.abort();
      } catch {
        // ignore
      }
      streamAbortRef.current = null;
    }
    geminiLiveClient.clearPlaybackQueue();
    assistantVoicePlayer.stop();
    setAmplitude(0);
    setAvatarState((prev) => (prev === 'speaking' ? 'idle' : prev));
    setStatusDetail('');
  }, [clearAutoResumeTimer]);

  const stopLiveSession = useCallback(
    (statusNotice?: string) => {
      liveModeRef.current = false;
      liveApiActiveRef.current = false;
      liveUserMsgIdRef.current = null;
      liveUserTextRef.current = '';
      liveAssistantMsgIdRef.current = null;
      liveAssistantTextRef.current = '';
      setLiveMode(false);
      clearAutoResumeTimer();
      clearListeningTimers();

      if (streamAbortRef.current) {
        try {
          streamAbortRef.current.abort();
        } catch {
          // ignore
        }
        streamAbortRef.current = null;
      }

      geminiLiveClient.disconnect();

      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        discardOnStopRef.current = true;
        try {
          recorder.stop();
        } catch {
          discardOnStopRef.current = false;
          mediaRecorderRef.current = null;
        }
      }
      stopMicResources();
      assistantVoicePlayer.stop();
      setAmplitude(0);
      setAvatarState('idle');
      setStatusDetail(statusNotice || '');
    },
    [clearAutoResumeTimer, clearListeningTimers, stopMicResources]
  );

  const scheduleLiveResume = useCallback(
    (delayMs = 240) => {
      clearAutoResumeTimer();
      if (!liveModeRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      autoResumeTimerRef.current = window.setTimeout(() => {
        autoResumeTimerRef.current = null;
        if (!liveModeRef.current) return;
        if (isListeningSessionRef.current) return;
        void startListeningRef.current?.();
      }, delayMs);
    },
    [clearAutoResumeTimer]
  );

  // Dynamic non-blocking overlay lifecycle:
  // Show compact floating 3D overlay while active; automatically fade & dismiss after speech ends.
  useEffect(() => {
    const clearOverlayTimers = () => {
      if (overlayFadeTimerRef.current !== null) {
        window.clearTimeout(overlayFadeTimerRef.current);
        overlayFadeTimerRef.current = null;
      }
      if (overlayHideTimerRef.current !== null) {
        window.clearTimeout(overlayHideTimerRef.current);
        overlayHideTimerRef.current = null;
      }
    };

    if (isOpen) {
      clearOverlayTimers();
      setOverlayFading(false);
      setOverlayVisible(false);
      return clearOverlayTimers;
    }

    const isActiveTurn =
      avatarState === 'speaking' ||
      avatarState === 'thinking' ||
      avatarState === 'listening';

    if (isActiveTurn) {
      clearOverlayTimers();
      setOverlayFading(false);
      setOverlayVisible(true);
    } else if (overlayVisible && !liveMode) {
      // Spoken audio completed — smoothly fade out & restore unobstructed primary screen
      clearOverlayTimers();
      overlayFadeTimerRef.current = window.setTimeout(() => {
        setOverlayFading(true);
        overlayHideTimerRef.current = window.setTimeout(() => {
          setOverlayVisible(false);
          setOverlayFading(false);
        }, 360);
      }, 1100);
    } else if (overlayVisible && liveMode && avatarState === 'idle') {
      // Pause briefly before gentle fade when waiting in hands-free mode
      clearOverlayTimers();
      overlayFadeTimerRef.current = window.setTimeout(() => {
        setOverlayFading(true);
        overlayHideTimerRef.current = window.setTimeout(() => {
          setOverlayVisible(false);
          setOverlayFading(false);
        }, 360);
      }, 1600);
    }

    return clearOverlayTimers;
  }, [avatarState, isOpen, liveMode, overlayVisible]);

  useEffect(() => {
    return () => {
      liveModeRef.current = false;
      liveApiActiveRef.current = false;
      clearAutoResumeTimer();
      if (streamAbortRef.current) {
        try {
          streamAbortRef.current.abort();
        } catch {
          // ignore
        }
        streamAbortRef.current = null;
      }
      geminiLiveClient.disconnect();
      discardOnStopRef.current = true;
      stopMicResources();
      assistantVoicePlayer.stop();
    };
  }, [clearAutoResumeTimer, stopMicResources]);

  // Keep live Gemini Flash Live API speed & context synchronized with zero reconnect overhead
  useEffect(() => {
    geminiLiveClient.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    if (liveApiActiveRef.current && geminiLiveClient.active) {
      geminiLiveClient.updateContext({
        voiceLanguage,
        appLang: lang,
        activeModule,
        assistantMode,
      });
    }
  }, [voiceLanguage, lang, activeModule, assistantMode]);

  const speakUtterance = useCallback(
    async (
      text: string,
      responseLanguage?: string,
      options?: { allowLiveResume?: boolean }
    ) => {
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
        preferInstantBrowser: false,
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
                ? 'ସହାୟକ AI କହୁଛନ୍ତି...'
                : 'Sahayak AI is speaking...'
              : props.lang === 'or'
                ? 'ସହାୟକ AI କହୁଛନ୍ତି'
                : 'Sahayak AI is speaking'
          );
        },
        onAmplitude: (level) => setAmplitude(level),
        onEnd: () => {
          setAmplitude(0);
          setAvatarState('idle');
          setStatusDetail('');
          if (options?.allowLiveResume && liveModeRef.current) {
            scheduleLiveResume(240);
          }
        },
      });
    },
    [scheduleLiveResume]
  );

  const executeUiActions = useCallback((actions: AssistantUiAction[]) => {
    const props = latestPropsRef.current;
    const allowedModules = new Set<ModuleId>([
      'home',
      'setup',
      'teachers',
      'settings',
    ]);
    const teacherSubTabs = new Set([
      'track',
      'omr',
      'subjective',
      'paper',
      'mdm',
      'studykit',
      'reportcard',
      'timetable',
      'smartbell',
      'syllabus',
      'panchapadi',
      'knowledge',
    ]);
    for (const act of actions) {
      if (act.type === 'navigate') {
        const rawTarget = String(act.payload || '').toLowerCase();
        const targetMod: ModuleId =
          rawTarget === 'learner'
            ? act.subTab && teacherSubTabs.has(act.subTab.toLowerCase())
              ? 'teachers'
              : 'setup'
            : allowedModules.has(rawTarget as ModuleId)
              ? (rawTarget as ModuleId)
              : 'home';
        if (act.subTab) {
          dispatchSubTabNavigation(targetMod, act.subTab);
        }
        props.onNavigate(targetMod, { preserveSpeech: true });
      } else if (act.type === 'switch_language') {
        props.onChangeLang(act.payload === 'or' ? 'or' : 'en');
      } else if (act.type === 'trigger_action') {
        if (act.payload === 'open_smart_bell') {
          props.onOpenSmartBell();
        }
      }
    }
  }, []);

  // ============================================================================
  // UNIFIED processUserIntent(input) PIPELINE
  // Routes typed text, live MediaRecorder voice blobs, AND uploaded audio files
  // through the exact same /api/voice-assistant/chat Gemini Function Calling flow
  // (gemini-2.5-flash, thinkingBudget: 0, instant UI actions + instant voice TTS)
  // ============================================================================
  const processUserIntent = useCallback(
    async (input: UserIntentInput) => {
      const props = latestPropsRef.current;
      const isOdiaMode =
        props.lang === 'or' ||
        props.voiceLanguage === 'odia-sambalpuri' ||
        props.voiceLanguage === 'or-IN' ||
        props.voiceLanguage === 'sbp-IN';

      if (input.kind === 'text' && !input.text.trim()) return;

      const shouldSpeak = Boolean(input.forceSpeak) || props.autoSpeak;
      stopVoicePlayback();
      setMicError(null);
      if (input.kind === 'text') {
        setInputText('');
      }

      const userMsgId = `u-${Date.now()}`;
      const placeholderUserText =
        input.kind === 'text'
          ? input.text.trim()
          : input.label
            ? `🎙️ ${input.label}`
            : props.lang === 'or'
              ? '🎙️ ଭଏସ୍ କମାଣ୍ଡ ବିଶ୍ଳେଷଣ ହେଉଛି...'
              : '🎙️ Processing voice command...';

      const userMsg: AssistantMessage = {
        id: userMsgId,
        role: 'user',
        text: placeholderUserText,
        asrMetadata: input.kind === 'text' ? input.asrMetadata : undefined,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const historyPayload = messagesRef.current.slice(-6).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('model' as const),
        text: m.text,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setAvatarState('thinking');
      setStatusDetail(
        input.kind === 'audio'
          ? isOdiaMode
            ? 'ଭଏସ୍ ବୁଝି ଆପ୍ ଟୁଲ୍ ଚଲାଉଛି...'
            : 'Understanding voice & running tools...'
          : isOdiaMode
            ? 'ଓଡ଼ିଆ/ସମ୍ବଲପୁରୀ ବିଶ୍ଳେଷଣ ଓ ଆପ୍ ଟୁଲ୍ ଚାଲୁଅଛି...'
            : 'Thinking & running app tools...'
      );

      try {
        // True offline execution path for text queries
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          if (input.kind === 'text') {
            const offlineData = buildLocalOfflineResponse(input.text.trim());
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
              void speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage);
            } else {
              setAvatarState('idle');
              setStatusDetail('');
            }
            return;
          }
          // Offline audio fallback notice
          const msgText =
            props.lang === 'or'
              ? 'ଇଣ୍ଟରନେଟ୍ ସଂଯୋଗ ନାହିଁ। ଅଫଲାଇନ୍‌ରେ ଟେକ୍ସଟ୍ କମାଣ୍ଡ ଲେଖନ୍ତୁ କିମ୍ବା ଇଣ୍ଟରନେଟ୍ ଚାଲୁ କରନ୍ତୁ।'
              : 'You appear to be offline. Connect to the internet to use voice commands, or type a quick command below.';
          setMessages((prev) => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: 'assistant',
              text: msgText,
              spokenScript: msgText,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              isError: true,
            },
          ]);
          setAvatarState('idle');
          setStatusDetail('');
          return;
        }

        // Build unified payload for ultra-low-latency /api/voice-assistant/chat-stream
        const requestBody: Record<string, unknown> = {
          history: historyPayload,
          voiceLanguage:
            props.voiceLanguage !== 'auto'
              ? props.voiceLanguage
              : input.kind === 'text' && input.detectedSpokenLang
                ? input.detectedSpokenLang
                : 'odia-sambalpuri',
          appLang: props.lang,
          activeModule: props.activeModule,
          assistantMode: props.assistantMode,
        };

        if (input.kind === 'audio') {
          const audioBase64 = await blobToBase64DataUrl(input.blob);
          const audioMime = input.blob.type || input.mimeType || 'audio/webm;codecs=opus';
          requestBody.audioBase64 = audioBase64;
          requestBody.mimeType = audioMime;
        } else {
          requestBody.message = input.text.trim();
          requestBody.asrMetadata = input.asrMetadata;
        }

        const sseCtrl = new AbortController();
        streamAbortRef.current = sseCtrl;

        let streamedSuccessfully = false;
        const assistantMsgId = `a-${Date.now()}`;
        const assistantTimestamp = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        let queueSessionId = -1;
        let accumulatedText = '';
        let clauseCount = 0;

        const isMalePersona = getPersonaGender(props.voicePersona) === 'male';
        const speakerNameEn = isMalePersona ? 'Sahayak' : 'Sahayak AI';
        const speakerNameOr = isMalePersona ? 'ସହାୟକ' : 'ସହାୟକ AI';

        if (shouldSpeak) {
          queueSessionId = assistantVoicePlayer.startClauseQueue({
            onLoading: () => {
              setAvatarState('thinking');
              setStatusDetail(
                props.lang === 'or'
                  ? 'ପ୍ରାକୃତିକ ସ୍ୱର ପ୍ରସ୍ତୁତ ହେଉଛି...'
                  : 'Preparing natural voice...'
              );
            },
            onStart: () => {
              setAvatarState('speaking');
              setStatusDetail(
                props.lang === 'or'
                  ? `${speakerNameOr} କହୁଛନ୍ତି...`
                  : `${speakerNameEn} is speaking...`
              );
            },
            onAmplitude: (level) => setAmplitude(level),
            onEnd: () => {
              setAmplitude(0);
              setAvatarState('idle');
              setStatusDetail('');
              if (liveModeRef.current) {
                scheduleLiveResume(180);
              }
            },
          });
        }

        const defaultTargetLang =
          props.voiceLanguage === 'odia-sambalpuri'
            ? 'or-IN'
            : props.voiceLanguage !== 'auto'
              ? props.voiceLanguage
              : props.lang === 'or'
                ? 'or-IN'
                : 'en-IN';

        try {
          const streamRes = await fetch('/api/voice-assistant/chat-stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody),
            signal: sseCtrl.signal,
          });

          if (streamRes.ok && streamRes.body) {
            const reader = streamRes.body.getReader();
            const decoder = new TextDecoder();
            let rawBuffer = '';
            let currentEvent = 'message';
            let bubbleInserted = false;
            const streamState: {
              donePayload: (Partial<AssistantChatResponse> & { error?: string }) | null;
              streamError: string | null;
            } = { donePayload: null, streamError: null };

            const handleSseBlock = (eventName: string, dataStr: string) => {
              if (!dataStr) return;
              let payload: Record<string, unknown>;
              try {
                payload = JSON.parse(dataStr) as Record<string, unknown>;
              } catch {
                return;
              }

              if (eventName === 'action') {
                const acts = payload.uiActions as AssistantUiAction[] | undefined;
                if (Array.isArray(acts) && acts.length > 0) {
                  executeUiActions(acts);
                }
              } else if (eventName === 'delta') {
                const delta = typeof payload.text === 'string' ? payload.text : '';
                if (delta) {
                  accumulatedText += delta;
                  if (!bubbleInserted) {
                    bubbleInserted = true;
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: assistantMsgId,
                        role: 'assistant',
                        text: accumulatedText,
                        timestamp: assistantTimestamp,
                      },
                    ]);
                  } else {
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantMsgId ? { ...m, text: accumulatedText } : m
                      )
                    );
                  }
                }
              } else if (eventName === 'clause') {
                const clauseText = typeof payload.text === 'string' ? payload.text.trim() : '';
                const clauseLang =
                  typeof payload.responseLanguage === 'string'
                    ? payload.responseLanguage
                    : defaultTargetLang;
                if (shouldSpeak && clauseText && queueSessionId >= 0) {
                  clauseCount += 1;
                  assistantVoicePlayer.enqueueClause({
                    sessionId: queueSessionId,
                    text: clauseText,
                    language: clauseLang,
                    voiceName: props.voicePersona,
                    playbackRate: props.playbackRate,
                    appLang: clauseLang === 'or-IN' || clauseLang === 'sbp-IN' ? 'or' : props.lang,
                  });
                }
              } else if (eventName === 'done') {
                streamState.donePayload = payload as Partial<AssistantChatResponse>;
              } else if (eventName === 'error') {
                streamState.streamError =
                  typeof payload.error === 'string'
                    ? payload.error
                    : 'Streaming assistant failed.';
              }
            };

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              rawBuffer += decoder.decode(value, { stream: true });
              const lines = rawBuffer.split(/\r?\n/);
              rawBuffer = lines.pop() ?? '';
              for (const line of lines) {
                if (line.startsWith('event:')) {
                  currentEvent = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                  handleSseBlock(currentEvent, line.slice(5).trim());
                } else if (line.trim() === '') {
                  currentEvent = 'message';
                }
              }
            }

            if (streamState.streamError && !streamState.donePayload && !accumulatedText) {
              throw new Error(streamState.streamError);
            }

            const finalDone = streamState.donePayload;
            if (finalDone || accumulatedText) {
              streamedSuccessfully = true;
              const finalText =
                finalDone?.replyText || finalDone?.spokenScript || accumulatedText || '';
              if (input.kind === 'audio' && finalDone?.userTranscript) {
                const tr = finalDone.userTranscript.trim();
                if (tr) {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === userMsgId ? { ...m, text: tr } : m))
                  );
                }
              } else if (input.kind === 'audio') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === userMsgId && m.text.includes('Processing voice command')
                      ? {
                          ...m,
                          text: props.lang === 'or' ? '🎙️ ଭଏସ୍ ପ୍ରଶ୍ନ' : '🎙️ Voice command',
                        }
                      : m
                  )
                );
              }

              const finalizedMsg: AssistantMessage = {
                id: assistantMsgId,
                role: 'assistant',
                text: finalText,
                activeMode: finalDone?.activeMode,
                spokenScript: finalDone?.spokenScript || finalText,
                responseLanguage: finalDone?.responseLanguage || defaultTargetLang,
                steps: finalDone?.steps || [],
                executedTools: finalDone?.executedTools || [],
                generatedDocument: finalDone?.generatedDocument || null,
                timestamp: assistantTimestamp,
              };

              if (!bubbleInserted) {
                setMessages((prev) => [...prev, finalizedMsg]);
              } else {
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantMsgId ? finalizedMsg : m))
                );
              }

              if (shouldSpeak && queueSessionId >= 0) {
                if (clauseCount === 0 && finalizedMsg.spokenScript) {
                  assistantVoicePlayer.enqueueClause({
                    sessionId: queueSessionId,
                    text: finalizedMsg.spokenScript,
                    language: finalizedMsg.responseLanguage || defaultTargetLang,
                    voiceName: props.voicePersona,
                    playbackRate: props.playbackRate,
                    appLang:
                      finalizedMsg.responseLanguage === 'or-IN' ||
                      finalizedMsg.responseLanguage === 'sbp-IN'
                        ? 'or'
                        : props.lang,
                  });
                }
                assistantVoicePlayer.finishClauseQueue(queueSessionId);
              } else {
                setAvatarState('idle');
                setStatusDetail('');
                if (liveModeRef.current) {
                  scheduleLiveResume(200);
                }
              }
            }
          }
        } catch (streamErr) {
          if (sseCtrl.signal.aborted) {
            return;
          }
          console.warn('[Sahayak AI] SSE stream unavailable, falling back to /chat:', streamErr);
        } finally {
          if (streamAbortRef.current === sseCtrl) {
            streamAbortRef.current = null;
          }
        }

        if (streamedSuccessfully) return;

        // Clean unary fallback only if /chat-stream was unreachable
        const res = await fetch('/api/voice-assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });

        const data = (await res.json()) as Partial<AssistantChatResponse> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Assistant request failed (HTTP ${res.status}).`);
        }

        if (input.kind === 'audio') {
          const recognizedText =
            data.userTranscript?.trim() || data.asrMetadata?.rawTranscript?.trim();
          if (recognizedText) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === userMsgId
                  ? {
                      ...m,
                      text: recognizedText,
                      asrMetadata: data.asrMetadata || m.asrMetadata,
                    }
                  : m
              )
            );
          }
        }

        const assistantMsg: AssistantMessage = {
          id: assistantMsgId,
          role: 'assistant',
          text: data.replyText || data.spokenScript || '',
          activeMode: data.activeMode,
          spokenScript: data.spokenScript || data.replyText || '',
          responseLanguage: data.responseLanguage,
          steps: data.steps || [],
          executedTools: data.executedTools || [],
          generatedDocument: data.generatedDocument || null,
          timestamp: assistantTimestamp,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (Array.isArray(data.uiActions) && data.uiActions.length > 0) {
          executeUiActions(data.uiActions);
        }

        if (shouldSpeak && assistantMsg.spokenScript) {
          if (queueSessionId >= 0) {
            assistantVoicePlayer.enqueueClause({
              sessionId: queueSessionId,
              text: assistantMsg.spokenScript,
              language: assistantMsg.responseLanguage || defaultTargetLang,
              voiceName: props.voicePersona,
              playbackRate: props.playbackRate,
              appLang:
                assistantMsg.responseLanguage === 'or-IN' ||
                assistantMsg.responseLanguage === 'sbp-IN'
                  ? 'or'
                  : props.lang,
            });
            assistantVoicePlayer.finishClauseQueue(queueSessionId);
          } else {
            void speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage, {
              allowLiveResume: liveModeRef.current,
            });
          }
        } else {
          setAvatarState('idle');
          setStatusDetail('');
          if (liveModeRef.current) {
            scheduleLiveResume(200);
          }
        }
      } catch (err) {
        if (input.kind === 'text' && input.forceSpeak) {
          const offlineData = buildLocalOfflineResponse(input.text.trim());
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
            void speakUtterance(assistantMsg.spokenScript, assistantMsg.responseLanguage);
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
        // Pause Live Mode on API error to prevent infinite error retry loops
        liveModeRef.current = false;
        setLiveMode(false);
        clearAutoResumeTimer();
        setAvatarState('idle');
        setStatusDetail('');
      }
    },
    [clearAutoResumeTimer, executeUiActions, scheduleLiveResume, speakUtterance, stopVoicePlayback]
  );

  // Thin wrapper for typed text & quick prompt buttons
  // When a Gemini Flash Live API socket is already open, send text directly for <600ms native voice!
  const submitQuery = useCallback(
    async (
      rawQuery: string,
      detectedSpokenLang?: string,
      asrMetadata?: AssistantAsrMetadata,
      options?: { forceSpeak?: boolean }
    ) => {
      const clean = rawQuery.trim();
      if (!clean) return;
      if (
        liveApiActiveRef.current &&
        geminiLiveClient.active &&
        !options?.forceSpeak &&
        !asrMetadata &&
        latestPropsRef.current.autoSpeak
      ) {
        setInputText('');
        liveUserMsgIdRef.current = null;
        liveUserTextRef.current = '';
        liveAssistantMsgIdRef.current = null;
        liveAssistantTextRef.current = '';
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: 'user', text: clean, timestamp: ts },
        ]);
        setAvatarState('thinking');
        const sent = geminiLiveClient.sendText(clean);
        if (sent) return;
      }
      await processUserIntent({
        kind: 'text',
        text: rawQuery,
        detectedSpokenLang,
        asrMetadata,
        forceSpeak: options?.forceSpeak,
      });
    },
    [processUserIntent]
  );

  // ============================================================================
  // MANUAL TWO-STATE MediaRecorder (16kbps opus) -> UNIFIED processUserIntent()
  // - Tap 1: Start recording (Android WebView safe constraints, 16kbps bitrate)
  // - Tap 2: Immediately stop MediaRecorder & send compressed blob to Gemini
  // - ZERO RMS / decibel / duration silence rejection!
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
        console.warn('[Sahayak AI] recorder.requestData skipped:', err);
      }
      recorder.stop();
      return;
    }

    stopMicResources();
    setAvatarState('idle');
    setStatusDetail('');
  }, [clearListeningTimers, stopMicResources]);

  const startListening = useCallback(async () => {
    const props = latestPropsRef.current;
    stopVoicePlayback();
    setMicError(null);
    setMicPermissionBlocked(false);
    setIsIframeMicBlocked(false);

    // 1. Check browser / WebView MediaRecorder + getUserMedia availability
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      console.warn('[Sahayak AI] MediaRecorder or getUserMedia unavailable in this WebView/browser.');
      const inIframe = isEmbeddedInIframe();
      setMicPermissionBlocked(true);
      setIsIframeMicBlocked(inIframe);
      setMicError(
        props.lang === 'or'
          ? inIframe
            ? 'ଏହି ଏମ୍ବେଡେଡ୍ ଫ୍ରେମ୍‌ରେ ମାଇକ୍ ବ୍ଲକ୍ ଅଛି। ମାଇକ୍ ବ୍ୟବହାର ପାଇଁ ତଳେ "ନୂଆ ଟ୍ୟାବ୍‌ରେ ଖୋଲନ୍ତୁ" କିମ୍ବା "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" ଦବାନ୍ତୁ।'
            : 'ଏହି ବ୍ରାଉଜର/WebView ରେ ସିଧା ମାଇକ୍ ରେକର୍ଡିଂ ଉପଲବ୍ଧ ନାହିଁ। ତଳେ "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" ବ୍ୟବହାର କରନ୍ତୁ।'
          : inIframe
            ? 'Microphone recording is blocked inside this embedded frame. Open the app in a full browser tab for live mic access, or use Record / Upload Audio below.'
            : 'Live MediaRecorder is unavailable in this browser/WebView. Use Record / Upload Audio below.'
      );
      return;
    }

    // 2. If truly offline right when mic is tapped, notify clearly
    if (!navigator.onLine) {
      setMicError(
        props.lang === 'or'
          ? 'ଇଣ୍ଟରନେଟ୍ ସଂଯୋଗ ନାହିଁ। ଭଏସ୍ ବ୍ୟବହାର ପାଇଁ ଦୟାକରି ଇଣ୍ଟରନେଟ୍ ଚାଲୁ କରନ୍ତୁ।'
          : 'You are currently offline. Connect to the internet to use live voice input.'
      );
      return;
    }

    // 3. Request mic stream wrapped in try/catch inspecting error.name (NotAllowedError, NotFoundError, SecurityError)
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
      const errName =
        permErr instanceof DOMException
          ? permErr.name
          : permErr instanceof Error
            ? permErr.name
            : 'MicError';
      const errDetail = permErr instanceof Error ? permErr.message : String(permErr);
      const inIframe = isEmbeddedInIframe();
      console.warn('[Sahayak AI] Microphone access blocked or unavailable:', {
        errName,
        errDetail,
        permState,
        inIframe,
      });
      stopMicResources();
      liveModeRef.current = false;
      setLiveMode(false);
      clearAutoResumeTimer();
      setAvatarState('idle');
      setStatusDetail('');

      const isDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError' ||
        permState === 'denied';
      const isMissing = errName === 'NotFoundError' || errName === 'DevicesNotFoundError';
      const isBusy = errName === 'NotReadableError' || errName === 'TrackStartError';

      setMicPermissionBlocked(true);
      setIsIframeMicBlocked(isDenied && (inIframe || errName === 'SecurityError'));
      if (isDenied) {
        setMicError(
          inIframe || errName === 'SecurityError'
            ? props.lang === 'or'
              ? 'ଏହି preview/iframe ନୀତି ମାଇକ୍ରୋଫୋନ୍‌କୁ ବ୍ଲକ୍ କରୁଛି। ସିଧା ମାଇକ୍ ବ୍ୟବହାର ପାଇଁ "ନୂଆ ଟ୍ୟାବ୍‌ରେ ଖୋଲନ୍ତୁ" ଦବାନ୍ତୁ କିମ୍ବା "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" ବ୍ୟବହାର କରନ୍ତୁ।'
              : 'Microphone is blocked by this iframe or WebView permission policy. Tap "Open in Full Tab" to use your live mic, or use Record / Upload Audio below.'
            : props.lang === 'or'
              ? 'ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ବ୍ଲକ୍ ଅଛି। ବ୍ରାଉଜର address bar (🔒) ରେ Microphone = Allow କରନ୍ତୁ, ନଚେତ୍ "ନୂଆ ଟ୍ୟାବ୍‌ରେ ଖୋଲନ୍ତୁ" କିମ୍ବା "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" ବ୍ୟବହାର କରନ୍ତୁ।'
              : 'Microphone permission was denied. Allow Microphone in your browser site settings (🔒), open in a full tab, or use Record / Upload Audio below.'
        );
      } else if (isMissing) {
        setMicError(
          props.lang === 'or'
            ? 'କୌଣସି ମାଇକ୍ରୋଫୋନ୍ ଡିଭାଇସ୍ ମିଳିଲା ନାହିଁ (NotFoundError)। ତଳେ ଅଡିଓ ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ଭଏସ୍ ଡେମୋ ଚଲାନ୍ତୁ।'
            : 'No microphone device found (NotFoundError). Connect a mic, upload an audio clip, or tap Try Voice Demo below.'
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

    // 4. Verified live mic stream acquired! Start low-bitrate 16kbps MediaRecorder (audio/webm;codecs=opus)
    mediaStreamRef.current = stream;
    recordedChunksRef.current = [];
    isListeningSessionRef.current = true;
    listeningStartedAtRef.current = Date.now();

    const preferredMime = pickSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = createCompressedAudioRecorder(stream, preferredMime);
    } catch (fallbackRecErr) {
      console.warn('[Sahayak AI] MediaRecorder initialization unavailable:', fallbackRecErr);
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

    mediaRecorderRef.current = recorder;

    recorder.onerror = (ev) => {
      const recErr = (ev as unknown as { error?: DOMException }).error;
      console.warn('[Sahayak AI] MediaRecorder runtime event:', recErr || ev);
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
      const finalMime = recorder.mimeType || preferredMime || 'audio/webm;codecs=opus';
      recordedChunksRef.current = [];
      mediaRecorderRef.current = null;
      stopMicResources();

      if (discardOnStopRef.current) {
        discardOnStopRef.current = false;
        setAvatarState('idle');
        setStatusDetail('');
        return;
      }

      const curProps = latestPropsRef.current;
      if (!navigator.onLine) {
        liveModeRef.current = false;
        setLiveMode(false);
        setMicError(
          curProps.lang === 'or'
            ? 'ଇଣ୍ଟରନେଟ୍ ସଂଯୋଗ ନାହିଁ। ଭଏସ୍ ବ୍ୟବହାର ପାଇଁ ଇଣ୍ଟରନେଟ୍ ଚାଲୁ କରନ୍ତୁ।'
            : 'You are currently offline. Connect to the internet to process voice audio.'
        );
        setAvatarState('idle');
        setStatusDetail('');
        return;
      }

      const blob = new Blob(chunks, { type: finalMime });
      if (blob.size === 0) {
        console.warn('[Sahayak AI] MediaRecorder produced 0-byte audio blob', {
          elapsedMs,
          chunkCount: chunks.length,
          finalMime,
        });
        liveModeRef.current = false;
        setLiveMode(false);
        setMicError(
          curProps.lang === 'or'
            ? `ମାଇକ୍ରୋଫୋନ୍ ରୁ ଅଡିଓ ଡାଟା ଆସିଲା ନାହିଁ (0 bytes, ${finalMime})। "ଅଡିଓ ରେକର୍ଡ୍ / ଅପଲୋଡ୍" ବ୍ୟବହାର କରନ୍ତୁ।`
            : `Audio recorder returned 0 bytes (${finalMime}, ${Math.round(elapsedMs)}ms). Use Record / Upload Audio below.`
        );
        setAvatarState('idle');
        setStatusDetail('');
        return;
      }

      await processUserIntent({
        kind: 'audio',
        blob,
        mimeType: blob.type || finalMime,
      });
    };

    // Start MediaRecorder with 250ms timeslice so every chunk is captured reliably across browsers & WebViews
    try {
      recorder.start(250);
    } catch (startErr) {
      console.warn('[Sahayak AI] MediaRecorder.start(250) failed:', startErr);
      stopMicResources();
      liveModeRef.current = false;
      setLiveMode(false);
      setAvatarState('idle');
      setStatusDetail('');
      setMicError(
        props.lang === 'or'
          ? `ଅଡିଓ ରେକର୍ଡିଂ ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ (${startErr instanceof Error ? startErr.message : String(startErr)})।`
          : `Could not start audio recording (${startErr instanceof Error ? startErr.message : String(startErr)}).`
      );
      return;
    }

    // Reset VAD state for the new turn
    speechDetectedInTurnRef.current = false;
    lastSpeechAtRef.current = 0;
    noiseFloorRef.current = 0.012;
    discardOnStopRef.current = false;

    setAvatarState('listening');
    setListenSeconds(0);
    setStatusDetail(
      liveModeRef.current
        ? props.lang === 'or'
          ? 'ଲାଇଭ୍ ମୋଡ୍ · କୁହନ୍ତୁ (ଚୁପ୍ ରହିଲେ ~୦.୭s ରେ ଅଟୋ-ପଠାଯିବ)'
          : 'Live Mode · Speak naturally (auto-sends after ~0.7s pause)'
        : props.lang === 'or'
          ? 'ଶୁଣୁଛି... କଥା କହି ସାରିଲେ "ପଠାନ୍ତୁ" ଦବାନ୍ତୁ'
          : 'Listening... Tap to Send when finished'
    );

    // Visual waveform meter + Ultra-fast adaptive Hands-Free VAD (<0.8s silence timeout)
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

        const VAD_SILENCE_MS = 720;
        const VAD_NO_SPEECH_TIMEOUT_MS = 12000;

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

          if (liveModeRef.current) {
            const now = Date.now();
            const elapsed = now - listeningStartedAtRef.current;
            // Adaptive noise floor during initial ~260ms settle period
            if (elapsed < 260) {
              noiseFloorRef.current = Math.min(0.03, Math.max(noiseFloorRef.current, rms * 1.15));
            } else {
              const speechThreshold = Math.max(0.032, noiseFloorRef.current * 2.5);
              if (rms > speechThreshold) {
                if (!speechDetectedInTurnRef.current) {
                  speechDetectedInTurnRef.current = true;
                }
                lastSpeechAtRef.current = now;
              } else if (
                speechDetectedInTurnRef.current &&
                now - lastSpeechAtRef.current >= VAD_SILENCE_MS
              ) {
                // Adaptive VAD (<0.8s pause): auto-stop & dispatch utterance immediately!
                stopListeningAndSend();
                return;
              } else if (
                !speechDetectedInTurnRef.current &&
                elapsed >= VAD_NO_SPEECH_TIMEOUT_MS
              ) {
                // Graceful idle pause if nobody spoke for 12s (never spins endlessly)
                stopLiveSession(
                  latestPropsRef.current.lang === 'or'
                    ? 'କୌଣସି ଶବ୍ଦ ମିଳିଲା ନାହିଁ · ପୁଣି ଆରମ୍ଭ କରିବାକୁ ମାଇକ୍ ଦବାନ୍ତୁ'
                    : 'No speech detected · Tap mic to start again'
                );
                return;
              }
            }
          }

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
  }, [
    clearAutoResumeTimer,
    processUserIntent,
    stopListeningAndSend,
    stopLiveSession,
    stopMicResources,
    stopVoicePlayback,
  ]);

  startListeningRef.current = startListening;

  // Launch direct Gemini Flash Live API (gemini-4-live) WebSocket session:
  // ZERO sequential STT -> LLM -> TTS round-trips, ZERO MediaRecorder wait, <600ms first syllable!
  const startDirectLiveSession = useCallback(async (): Promise<boolean> => {
    const props = latestPropsRef.current;
    if (
      typeof navigator === 'undefined' ||
      !navigator.onLine ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return false;
    }

    stopVoicePlayback();
    setMicError(null);
    setMicPermissionBlocked(false);
    setIsIframeMicBlocked(false);
    setAvatarState('thinking');
    setStatusDetail(
      props.lang === 'or'
        ? 'ଲାଇଭ୍ ଷ୍ଟ୍ରିମିଂ ସଂଯୋଗ ହେଉଛି...'
        : 'Connecting real-time Flash Live stream...'
    );

    let stream: MediaStream;
    try {
      stream = await requestVerifiedMicStream();
    } catch {
      // Let startListening handle full permission recovery banner cleanly
      setAvatarState('idle');
      setStatusDetail('');
      return false;
    }

    const speakerNameEn = getPersonaGender(props.voicePersona) === 'male' ? 'Sahayak' : 'Sahayak AI';
    const speakerNameOr = getPersonaGender(props.voicePersona) === 'male' ? 'ସହାୟକ' : 'ସହାୟକ AI';

    try {
      await geminiLiveClient.connect({
        voiceLanguage: props.voiceLanguage,
        voicePersona: props.voicePersona,
        appLang: props.lang,
        activeModule: props.activeModule,
        assistantMode: props.assistantMode,
        playbackRate: props.playbackRate,
        onInputTranscript: (chunk) => {
          const text = chunk.trim();
          if (!text) return;
          liveUserTextRef.current = `${liveUserTextRef.current} ${text}`.replace(/\s+/g, ' ').trim();
          const currentText = liveUserTextRef.current;
          const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          if (!liveUserMsgIdRef.current) {
            const id = `lu-${Date.now()}`;
            liveUserMsgIdRef.current = id;
            setMessages((prev) => [...prev, { id, role: 'user', text: currentText, timestamp: ts }]);
          } else {
            const id = liveUserMsgIdRef.current;
            setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: currentText } : m)));
          }
        },
        onOutputTranscript: (chunk) => {
          if (!chunk) return;
          liveAssistantTextRef.current += chunk;
          const currentText = liveAssistantTextRef.current;
          const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          if (!liveAssistantMsgIdRef.current) {
            const id = `la-${Date.now()}`;
            liveAssistantMsgIdRef.current = id;
            setMessages((prev) => [
              ...prev,
              { id, role: 'assistant', text: currentText, timestamp: ts },
            ]);
          } else {
            const id = liveAssistantMsgIdRef.current;
            setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: currentText } : m)));
          }
        },
        onAudioStart: () => {
          setAvatarState('speaking');
          setStatusDetail(
            latestPropsRef.current.lang === 'or'
              ? `${speakerNameOr} ସିଧା କହୁଛନ୍ତି...`
              : `${speakerNameEn} speaking live...`
          );
        },
        onAudioEnd: () => {
          setAmplitude(0);
          if (liveApiActiveRef.current) {
            setAvatarState('listening');
            setStatusDetail(
              latestPropsRef.current.lang === 'or'
                ? 'ଲାଇଭ୍ ମୋଡ୍ · ସିଧା କଥା ହୁଅନ୍ତୁ'
                : 'Live Stream · Speak naturally'
            );
          } else {
            setAvatarState('idle');
            setStatusDetail('');
          }
        },
        onInterrupted: () => {
          setAmplitude(0);
          liveAssistantMsgIdRef.current = null;
          liveAssistantTextRef.current = '';
          if (liveApiActiveRef.current) {
            setAvatarState('listening');
          }
        },
        onTurnComplete: () => {
          liveUserMsgIdRef.current = null;
          liveUserTextRef.current = '';
          liveAssistantMsgIdRef.current = null;
          liveAssistantTextRef.current = '';
        },
        onAmplitude: (level) => setAmplitude(level),
        onToolResult: ({ uiActions, executedTools, generatedDocument }) => {
          if (uiActions.length > 0) {
            executeUiActions(uiActions);
          }
          if (executedTools.length > 0 || generatedDocument) {
            const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            if (liveAssistantMsgIdRef.current) {
              const id = liveAssistantMsgIdRef.current;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === id
                    ? {
                        ...m,
                        activeMode: 'action',
                        executedTools: [...(m.executedTools || []), ...executedTools],
                        generatedDocument: generatedDocument || m.generatedDocument,
                      }
                    : m
                )
              );
            } else {
              const id = `la-${Date.now()}`;
              liveAssistantMsgIdRef.current = id;
              setMessages((prev) => [
                ...prev,
                {
                  id,
                  role: 'assistant',
                  text: liveAssistantTextRef.current || executedTools.map((t) => t.summary).join(' · '),
                  activeMode: 'action',
                  executedTools,
                  generatedDocument,
                  timestamp: ts,
                },
              ]);
            }
          }
        },
        onError: (message, shouldFallback) => {
          console.warn('[Sahayak AI Live API] Error:', message);
          if (shouldFallback) {
            liveApiActiveRef.current = false;
            geminiLiveClient.disconnect();
            void startListeningRef.current?.();
          }
        },
        onClose: () => {
          if (liveApiActiveRef.current) {
            liveApiActiveRef.current = false;
            liveModeRef.current = false;
            setLiveMode(false);
            setAvatarState('idle');
            setStatusDetail('');
          }
        },
      });

      await geminiLiveClient.startMicStreaming(stream);
      liveApiActiveRef.current = true;
      liveModeRef.current = true;
      setLiveMode(true);
      setAvatarState('listening');
      setStatusDetail(
        props.lang === 'or'
          ? 'ଲାଇଭ୍ ମୋଡ୍ · ସିଧା କଥା ହୁଅନ୍ତୁ'
          : 'Live Stream · Speak naturally'
      );
      return true;
    } catch (liveErr) {
      console.warn('[Sahayak AI Live API] Direct WS unavailable, falling back to SSE stream:', liveErr);
      stream.getTracks().forEach((t) => t.stop());
      geminiLiveClient.disconnect();
      liveApiActiveRef.current = false;
      return false;
    }
  }, [executeUiActions, stopVoicePlayback]);

  const handleToggleMic = useCallback(() => {
    if (liveApiActiveRef.current) {
      stopLiveSession();
      return;
    }
    if (avatarState === 'listening') {
      stopListeningAndSend();
    } else if (avatarState !== 'thinking') {
      // Launch in non-blocking floating overlay mode (do NOT block the school app screen!)
      liveModeRef.current = true;
      setLiveMode(true);
      setOverlayFading(false);
      setOverlayVisible(true);
      void startDirectLiveSession().then((connected) => {
        if (!connected && liveModeRef.current) {
          void startListening();
        }
      });
    }
  }, [avatarState, startDirectLiveSession, startListening, stopListeningAndSend, stopLiveSession]);

  // Global Alt+V shortcut to summon Sahayak AI & start voice capture hands-free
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

  const latestAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');
  const latestUserMsg = [...messages]
    .reverse()
    .find((m) => m.role === 'user');
  const overlayCaptionText =
    avatarState === 'listening'
      ? latestUserMsg?.text ||
        (isOr
          ? 'କଥା କୁହନ୍ତୁ — ମୁଁ ଶୁଣୁଛି...'
          : 'Speak naturally — I am listening...')
      : avatarState === 'thinking'
        ? isOr
          ? 'ଉତ୍ତର ପ୍ରସ୍ତୁତ ହେଉଛି...'
          : 'Preparing instant response...'
        : latestAssistantMsg?.text || defaultHeroStatus;

  return (
    <aside
      aria-label={isOr ? 'ସହାୟକ AI ଭଏସ୍ ସହାୟକ' : 'Sahayak AI Voice Assistant'}
      className="no-print print:hidden pointer-events-none fixed bottom-[76px] right-3.5 sm:bottom-[82px] sm:right-6 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-1.5rem)]"
    >
      {/* DYNAMIC NON-BLOCKING FLOATING OVERLAY (Background UI stays 100% clear & interactable) */}
      {!isOpen && overlayVisible && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-auto w-[312px] sm:w-[356px] max-w-[calc(100vw-1.5rem)] rounded-2xl border shadow-2xl overflow-hidden transition-all duration-350 ease-out bg-white/95 ${
            overlayFading
              ? 'opacity-0 translate-y-2 pointer-events-none'
              : 'opacity-100 translate-y-0'
          } ${
            avatarState === 'listening'
              ? 'border-rose-500/80'
              : avatarState === 'speaking'
                ? 'border-emerald-700/80'
                : 'border-slate-200'
          }`}
        >
          <div className="p-2.5 flex items-center gap-3">
            {/* Compact live 3D WebGL presenter avatar (NO backdrop-filter over WebGL!) */}
            <div className="w-[74px] h-[74px] rounded-xl overflow-hidden border border-slate-200 bg-[#d5e4d6] shrink-0 flex items-center justify-center">
              <AssistantAvatar
                state={avatarState}
                gender={voiceGender}
                amplitude={amplitude}
                size="compact"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-slate-900 truncate">
                  {voiceGender === 'male'
                    ? isOr
                      ? 'ସହାୟକ AI'
                      : 'Sahayak AI'
                    : isOr
                      ? 'ସହାୟକ AI'
                      : 'Sahayak AI'}
                  <span className="font-normal text-slate-500">
                    {' · '}
                    {avatarState === 'speaking'
                      ? isOr
                        ? 'କହୁଛନ୍ତି'
                        : 'Speaking'
                      : avatarState === 'listening'
                        ? isOr
                          ? 'ଶୁଣୁଛି'
                          : 'Listening'
                        : avatarState === 'thinking'
                          ? isOr
                            ? 'ଚିନ୍ତା କରୁଛି'
                            : 'Working'
                          : isOr
                            ? 'ସମ୍ପୂର୍ଣ୍ଣ'
                            : 'Done'}
                  </span>
                </p>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    aria-label={isOr ? 'ପୂର୍ଣ୍ଣ ଚାଟ୍ ଖୋଲନ୍ତୁ' : 'Expand full chat'}
                    title={isOr ? 'ପୂର୍ଣ୍ଣ ଚାଟ୍' : 'Expand Chat'}
                    className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopLiveSession();
                      setOverlayVisible(false);
                      setOverlayFading(false);
                    }}
                    aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss overlay'}
                    title={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
                    className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-700 leading-snug line-clamp-2">
                {overlayCaptionText}
              </p>

              <div className="flex items-center gap-1.5 pt-0.5">
                {avatarState === 'speaking' && (
                  <button
                    type="button"
                    onClick={stopVoicePlayback}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[10.5px] font-semibold text-slate-800 cursor-pointer"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>{isOr ? 'ଥମ୍' : 'Stop'}</span>
                  </button>
                )}
                {liveMode && (
                  <button
                    type="button"
                    onClick={() => {
                      stopLiveSession();
                      setOverlayVisible(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[10.5px] font-semibold text-white cursor-pointer"
                  >
                    <MicOff className="w-2.5 h-2.5" />
                    <span>{isOr ? 'ମ୍ୟୁଟ୍' : 'Mute'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPANDED MULTILINGUAL VOICE AI STUDIO PANEL (On-Demand, Zero Dimming Backdrop) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={isOr ? 'ସହାୟକ AI ଭଏସ୍ ସହାୟକ' : 'Sahayak AI Voice Assistant'}
          className="pointer-events-auto app-sheet-enter w-[420px] sm:w-[456px] max-w-[calc(100vw-1.5rem)] max-h-[82vh] sm:max-h-[84vh] rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Top Bar */}
          <div className="px-4 py-3 bg-slate-950 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight truncate">
                {voiceGender === 'male'
                  ? isOr
                    ? 'ସହାୟକ AI · ଭଏସ୍ ସହାୟକ'
                    : 'Sahayak AI · Voice Assistant'
                  : isOr
                    ? 'ସହାୟକ AI · ଭଏସ୍ ସହାୟକ'
                    : 'Sahayak AI · Voice Assistant'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {isOr
                  ? 'ସ୍କୁଲ୍ ସହାୟକ · ସ୍ମାର୍ଟ ରୁଟିନ୍ · MDM · ଦସ୍ତାବିଜ୍'
                  : 'School Sahayak · Smart Routine · MDM · Study Help'}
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
                  stopLiveSession();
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
                onChange={(e) => {
                  const next = e.target.value as VoiceLanguageCode;
                  setVoiceLanguage(next);
                  updateMitraVoiceProfile({ voiceLanguage: next });
                }}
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
              onChange={(e) => {
                const next = e.target.value as VoicePersonaName;
                setVoicePersona(next);
                updateMitraVoiceProfile({ voicePersona: next });
                latestPropsRef.current.voicePersona = next;
                if (liveApiActiveRef.current) {
                  geminiLiveClient.disconnect();
                  liveApiActiveRef.current = false;
                  void startDirectLiveSession();
                }
              }}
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
              onChange={(e) => {
                const next = Number(e.target.value);
                setPlaybackRate(next);
                updateMitraVoiceProfile({ playbackRate: next });
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono-tabular font-bold text-slate-900 min-h-[36px]"
            >
              <option value={1}>1.00×</option>
              <option value={1.08}>1.08×</option>
              <option value={1.1}>1.10×</option>
              <option value={1.15}>1.15×</option>
              <option value={1.22}>1.22×</option>
            </select>
          </div>

          {/* Dual-Mode Explicit Task Routing Bar (Auto / Mode 1 App Control / Mode 2 General Chat) */}
          <div
            role="radiogroup"
            aria-label={isOr ? 'ସହାୟକ ମୋଡ୍' : 'Assistant routing mode'}
            className="px-4 py-2 bg-white border-b border-slate-200 grid grid-cols-3 gap-1.5 shrink-0"
          >
            {(
              [
                {
                  id: 'auto' as const,
                  labelEn: 'Auto Route',
                  labelOr: 'ଅଟୋ ରୁଟିଂ',
                  icon: Sparkles,
                },
                {
                  id: 'action' as const,
                  labelEn: 'App Control',
                  labelOr: 'ଆପ୍ କଣ୍ଟ୍ରୋଲ୍',
                  icon: Wrench,
                },
                {
                  id: 'chat' as const,
                  labelEn: 'General Chat',
                  labelOr: 'ସାଧାରଣ ଚାଟ୍',
                  icon: MessageSquare,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = assistantMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAssistantMode(opt.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer min-h-[34px] border ${
                    selected
                      ? opt.id === 'action'
                        ? 'bg-emerald-900 text-white border-emerald-950'
                        : opt.id === 'chat'
                          ? 'bg-slate-900 text-white border-slate-950'
                          : 'bg-emerald-50 text-emerald-950 border-emerald-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isOr ? opt.labelOr : opt.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Visual Photorealistic 3D Presenter Avatar Stage */}
          <div className="px-3 pt-3 pb-2.5 bg-gradient-to-b from-slate-50 to-white border-b border-slate-200/80 flex flex-col items-center gap-2 shrink-0">
            <AssistantAvatar
              state={avatarState}
              gender={voiceGender}
              amplitude={amplitude}
              size="hero"
              statusLabel={defaultHeroStatus}
            />

            {avatarState === 'listening' && (
              <div className="flex flex-col items-center gap-2 w-full">
                <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular text-center">
                  {liveApiActiveRef.current
                    ? isOr
                      ? 'ସିଧା ଲାଇଭ୍ ଷ୍ଟ୍ରିମିଂ ଚାଲୁଛି · ମୁକ୍ତ ଭାବରେ କଥା ହୁଅନ୍ତୁ'
                      : 'Direct Flash Live Stream · Speak naturally (zero-delay audio)'
                    : liveMode
                      ? isOr
                        ? `ଲାଇଭ୍ ମୋଡ୍ · 0:${String(listenSeconds).padStart(2, '0')} · ଚୁପ୍ ରହିଲେ ଅଟୋ-ପଠାଯିବ`
                        : `Live Mode · 0:${String(listenSeconds).padStart(2, '0')} · Auto-sends after pause`
                      : isOr
                        ? `ରେକର୍ଡିଂ ଚାଲିଛି · 0:${String(listenSeconds).padStart(2, '0')} / 0:${Math.floor(MAX_LISTEN_MS / 1000)}`
                        : `Recording · 0:${String(listenSeconds).padStart(2, '0')} / 0:${Math.floor(MAX_LISTEN_MS / 1000)}`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!liveApiActiveRef.current && (
                    <button
                      type="button"
                      onClick={stopListeningAndSend}
                      className="app-tactile inline-flex items-center gap-1.5 rounded-xl border border-emerald-800 bg-emerald-800 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-900 shadow-sm cursor-pointer min-h-[40px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଏବେ ପଠାନ୍ତୁ' : 'Send Now'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => stopLiveSession()}
                    className="app-tactile inline-flex items-center gap-1.5 rounded-xl border border-rose-700 bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700 shadow-sm cursor-pointer min-h-[40px]"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop / Mute'}</span>
                  </button>
                </div>
              </div>
            )}

            {avatarState !== 'listening' && (liveMode || avatarState === 'speaking') && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {avatarState === 'speaking' && (
                  <button
                    type="button"
                    onClick={stopVoicePlayback}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[36px]"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{isOr ? 'ଶୁଣା ବନ୍ଦ' : 'Skip Speech'}</span>
                  </button>
                )}
                {liveMode && (
                  <button
                    type="button"
                    onClick={() => stopLiveSession()}
                    className="app-tactile inline-flex items-center gap-1.5 rounded-xl border border-rose-700 bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700 shadow-sm cursor-pointer min-h-[38px]"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଲାଇଭ୍ ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop / Mute'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Conversation Feed */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 bg-white">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-600 leading-relaxed text-center">
                  {isOr
                    ? 'ମାଇକ୍ ଦବାଇ ଓଡ଼ିଆ, ସମ୍ବଲପୁରୀ, ହିନ୍ଦୀ କିମ୍ବା English ରେ କୁହନ୍ତୁ — ମୁଁ ପାଠ୍ୟ ସନ୍ଦେହ ବୁଝାଇବି, MDM ହିସାବ କରିବି ଓ ସ୍କୁଲ୍ ସହାୟକ / ରୁଟିନ୍ ଖୋଲିବି।'
                    : 'Tap the mic to speak in Odia, Sambalpuri, Hindi, or English — Sahayak AI opens School Sahayak or Smart Routine tools, calculates MDM, and explains concepts aloud.'}
                </p>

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
                      {/* Dual-Mode Attribution + Executed Tool Metadata (clean unboxed text) */}
                      {msg.activeMode && !msg.isError && (
                        <p
                          className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                            msg.activeMode === 'action' ? 'text-emerald-800' : 'text-slate-500'
                          }`}
                        >
                          {msg.activeMode === 'action' ? (
                            <>
                              <Wrench className="w-3 h-3 shrink-0" />
                              <span>
                                {isOr ? 'ମୋଡ୍ ୧ · ଆପ୍ କଣ୍ଟ୍ରୋଲ୍' : 'Mode 1 · App Control'}
                              </span>
                            </>
                          ) : (
                            <>
                              <MessageSquare className="w-3 h-3 shrink-0" />
                              <span>
                                {isOr ? 'ମୋଡ୍ ୨ · ସାଧାରଣ ଚାଟ୍' : 'Mode 2 · General Chat'}
                              </span>
                            </>
                          )}
                        </p>
                      )}

                      {msg.executedTools && msg.executedTools.length > 0 && (
                        <div className="space-y-1 pb-2 border-b border-slate-200/80">
                          {msg.executedTools.map((tool, tIdx) => (
                            <p
                              key={`${tool.name}-${tIdx}`}
                              className="text-[11px] font-semibold text-emerald-900 flex items-start gap-1.5"
                            >
                              {msg.executedTools!.length > 1 ? (
                                <span className="font-mono-tabular font-extrabold text-emerald-800 shrink-0">
                                  {tIdx + 1}.
                                </span>
                              ) : (
                                <Wrench className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                              )}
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

          {/* Hidden native OS audio recorder / file picker fallback (routed through unified processUserIntent) */}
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
                setIsIframeMicBlocked(false);
                void processUserIntent({
                  kind: 'audio',
                  blob: file,
                  mimeType: file.type || 'audio/mp4',
                  label: file.name,
                });
              }
            }}
          />

          {/* Mic Permission / Iframe Recovery Banner */}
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
                {(isIframeMicBlocked || micPermissionBlocked) && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer min-h-[34px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {isOr ? 'ନୂଆ ଟ୍ୟାବ୍‌ରେ ଖୋଲନ୍ତୁ (ମାଇକ୍ ପାଇଁ)' : 'Open in Full Tab for Mic'}
                    </span>
                  </a>
                )}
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
                  onClick={() => void startListening()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-100 cursor-pointer min-h-[34px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {micPermissionBlocked
                      ? isOr
                        ? 'ମାଇକ୍ ପୁଣି ଯାଞ୍ଚ କରନ୍ତୁ'
                        : 'Retry Mic'
                      : isOr
                        ? 'ପୁଣି କୁହନ୍ତୁ'
                        : 'Retry Mic'}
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
                    : 'Speak to Sahayak AI'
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

            {liveMode && (
              <button
                type="button"
                onClick={() => stopLiveSession()}
                aria-label={isOr ? 'ଲାଇଭ୍ ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop and mute live voice'}
                title={isOr ? 'ଲାଇଭ୍ ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop / Mute Live Voice'}
                className="app-tactile w-12 h-12 rounded-2xl bg-rose-600 text-white hover:bg-rose-700 inline-flex items-center justify-center shrink-0 cursor-pointer shadow-md shadow-rose-900/20"
              >
                <MicOff className="w-5 h-5" />
              </button>
            )}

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
      <div className="pointer-events-auto flex items-center gap-2">
        {liveMode && (
          <button
            type="button"
            onClick={() => stopLiveSession()}
            aria-label={isOr ? 'ଲାଇଭ୍ ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop and mute live voice'}
            title={isOr ? 'ଲାଇଭ୍ ବନ୍ଦ / ମ୍ୟୁଟ୍' : 'Stop / Mute'}
            className="app-tactile inline-flex items-center justify-center gap-1.5 h-12 px-3 rounded-2xl border border-rose-800 bg-rose-600 text-white text-xs font-extrabold shadow-lg cursor-pointer hover:bg-rose-700"
          >
            <MicOff className="w-4 h-4" />
            <span className="hidden sm:inline">{isOr ? 'ବନ୍ଦ' : 'Mute'}</span>
          </button>
        )}

        {/* Direct 1-Tap Quick-Talk Live Mic Trigger */}
        <button
          type="button"
          onClick={handleToggleMic}
          aria-pressed={avatarState === 'listening' || liveMode}
          aria-label={
            avatarState === 'listening'
              ? isOr
                ? 'ଭଏସ୍ ବନ୍ଦ କରି ପଠାନ୍ତୁ'
                : 'Stop listening and send'
              : isOr
                ? 'ସିଧା ଲାଇଭ୍ କଥା ଆରମ୍ଭ କରନ୍ତୁ (Alt+V)'
                : 'Start hands-free live voice (Alt+V)'
          }
          title={isOr ? 'ଲାଇଭ୍ କଥା କୁହନ୍ତୁ (Alt+V)' : 'Hands-free Live Voice (Alt+V)'}
          className={`app-tactile inline-flex items-center justify-center w-12 h-12 rounded-2xl border shadow-lg cursor-pointer ${
            avatarState === 'listening'
              ? 'bg-rose-600 text-white border-rose-800 ring-2 ring-rose-300'
              : liveMode
                ? 'bg-emerald-700 text-white border-emerald-900 ring-2 ring-emerald-300'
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
          <AssistantAvatar
            state={avatarState}
            gender={voiceGender}
            amplitude={amplitude}
            size="fab"
          />
          <div className="hidden sm:block text-left pr-0.5">
            <p className="text-xs font-extrabold leading-tight whitespace-nowrap">
              {voiceGender === 'male'
                ? isOr
                  ? 'ସହାୟକ AI'
                  : 'Sahayak AI'
                : isOr
                  ? 'ସହାୟକ AI'
                  : 'Sahayak AI'}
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
