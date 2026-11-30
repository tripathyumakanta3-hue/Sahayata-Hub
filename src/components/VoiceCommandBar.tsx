import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  HelpCircle,
  X,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  Camera,
  Compass,
} from 'lucide-react';
import type { Language, ModuleId } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { isSpeakingActive, speakText, stopSpeaking } from '../utils/speech';
import {
  createGlobalSpeechRecognition,
  dispatchVoiceAction,
  isVoiceRecognitionSupported,
  parseVoiceCommand,
  VOICE_COMMAND_EXAMPLES,
  type ParsedVoiceCommand,
  type WebSpeechRecognition,
} from '../utils/voiceCommands';

interface VoiceCommandBarProps {
  lang: Language;
  activeModule: ModuleId;
  onNavigate: (moduleId: ModuleId) => void;
  onChangeLang: (lang: Language) => void;
}

interface FeedbackMessage {
  type: 'success' | 'info' | 'error';
  text: string;
}

export function VoiceCommandBar({
  lang,
  activeModule,
  onNavigate,
  onChangeLang,
}: VoiceCommandBarProps) {
  const isOr = lang === 'or';
  const supported = isVoiceRecognitionSupported();

  const [listening, setListening] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const recognitionRef = useRef<WebSpeechRecognition | null>(null);
  const shouldListenRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const pendingCameraTimerRef = useRef<number | null>(null);
  const lastCommandRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  // Keep latest props available inside SpeechRecognition event callbacks
  const latestRef = useRef({ lang, activeModule, onNavigate, onChangeLang });
  latestRef.current = { lang, activeModule, onNavigate, onChangeLang };

  const showFeedback = useCallback((type: FeedbackMessage['type'], text: string, durationMs = 4000) => {
    setFeedback({ type, text });
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, durationMs);
  }, []);

  const stopRecognition = useCallback(() => {
    shouldListenRef.current = false;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setLiveTranscript('');
  }, []);

  const readCurrentScreenFallback = useCallback((currentLang: Language, moduleId: ModuleId) => {
    const tr = TRANSLATIONS[currentLang];
    let textToSpeak = '';

    if (moduleId === 'home') {
      textToSpeak = `${tr.appName}. ${tr.hero.heading}. ${tr.hero.subtitle}`;
    } else {
      const mod = tr.modules[moduleId];
      const headingEl = document.querySelector('main h1');
      const headingText = headingEl?.textContent?.trim();
      textToSpeak = `${headingText || mod.title}. ${mod.subtitle}. ${mod.desc}`;
    }

    speakText(textToSpeak, currentLang);
  }, []);

  const executeCommand = useCallback(
    (command: ParsedVoiceCommand) => {
      const { lang: curLang, activeModule: curMod, onNavigate: nav, onChangeLang: setLanguage } =
        latestRef.current;
      const curIsOr = curLang === 'or';

      const commandKey =
        command.kind === 'navigate'
          ? `nav:${command.module}`
          : command.kind === 'action'
          ? `act:${command.action}`
          : command.kind === 'language'
          ? `lang:${command.targetLang}`
          : 'stop';

      const now = Date.now();
      if (lastCommandRef.current.key === commandKey && now - lastCommandRef.current.at < 1500) {
        return;
      }
      lastCommandRef.current = { key: commandKey, at: now };

      if (command.kind === 'stop_listening') {
        stopRecognition();
        showFeedback('info', curIsOr ? command.labelOr : command.labelEn);
        return;
      }

      if (command.kind === 'language') {
        setLanguage(command.targetLang);
        showFeedback('success', command.targetLang === 'or' ? command.labelOr : command.labelEn);
        return;
      }

      if (command.kind === 'navigate') {
        nav(command.module);
        showFeedback('success', curIsOr ? command.labelOr : command.labelEn);
        return;
      }

      if (command.kind === 'action') {
        if (command.action === 'start_camera') {
          const handled = dispatchVoiceAction('start_camera');
          if (handled) {
            showFeedback('success', curIsOr ? command.labelOr : command.labelEn);
          } else {
            // If current page has no camera box, switch to Smart Vision and launch its camera
            nav('vision');
            showFeedback(
              'success',
              curIsOr
                ? 'ଦିବ୍ୟ ଦୃଷ୍ଟି ଖୋଲି କ୍ୟାମେରା ଚାଲୁ କରାଯାଉଛି...'
                : 'Opening Smart Vision & starting camera...'
            );
            if (pendingCameraTimerRef.current !== null) {
              window.clearTimeout(pendingCameraTimerRef.current);
            }
            pendingCameraTimerRef.current = window.setTimeout(() => {
              dispatchVoiceAction('start_camera');
            }, 320);
          }
          return;
        }

        if (command.action === 'capture_photo') {
          const handled = dispatchVoiceAction('capture_photo');
          if (handled) {
            showFeedback('success', curIsOr ? command.labelOr : command.labelEn);
          } else {
            showFeedback(
              'info',
              curIsOr
                ? 'ପ୍ରଥମେ "କ୍ୟାମେରା ଖୋଲ" କହି କ୍ୟାମେରା ଚାଲୁ କରନ୍ତୁ।'
                : 'Say "Start Camera" first before capturing a photo.'
            );
          }
          return;
        }

        if (command.action === 'close_camera') {
          const handled = dispatchVoiceAction('close_camera');
          showFeedback(
            handled ? 'success' : 'info',
            handled
              ? curIsOr
                ? command.labelOr
                : command.labelEn
              : curIsOr
              ? 'କୌଣସି କ୍ୟାମେରା ଖୋଲା ନାହିଁ।'
              : 'No active camera is open.'
          );
          return;
        }

        if (command.action === 'read_aloud') {
          const handled = dispatchVoiceAction('read_aloud');
          if (!handled) {
            readCurrentScreenFallback(curLang, curMod);
          }
          showFeedback('success', curIsOr ? command.labelOr : command.labelEn);
          return;
        }

        if (command.action === 'stop_reading') {
          dispatchVoiceAction('stop_reading');
          stopSpeaking();
          showFeedback('info', curIsOr ? command.labelOr : command.labelEn);
        }
      }
    },
    [readCurrentScreenFallback, showFeedback, stopRecognition]
  );

  const startRecognition = useCallback(
    (targetLang: Language) => {
      if (!isVoiceRecognitionSupported()) {
        showFeedback(
          'error',
          targetLang === 'or'
            ? 'ଏହି ବ୍ରାଉଜରରେ ଭଏସ୍ କମାଣ୍ଡ ଉପଲବ୍ଧ ନାହିଁ। Chrome କିମ୍ବା Edge ବ୍ୟବହାର କରନ୍ତୁ।'
            : 'Voice commands are not supported in this browser. Try Chrome or Edge.'
        );
        return;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }

      const recognition = createGlobalSpeechRecognition(targetLang);
      if (!recognition) return;

      shouldListenRef.current = true;
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        let latestText = '';
        let matchedCommand: ParsedVoiceCommand | null = null;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res[0]?.transcript?.trim() || '';
          if (!transcript) continue;
          latestText = transcript;

          // Avoid self-echo while TTS (Web Speech or native Odia audio) is speaking, except allow "stop reading"
          const isTtsActive = isSpeakingActive();

          const parsed = parseVoiceCommand(transcript);
          if (parsed) {
            if (isTtsActive && !(parsed.kind === 'action' && parsed.action === 'stop_reading')) {
              continue;
            }
            if (res.isFinal || parsed.kind === 'action' || parsed.kind === 'navigate') {
              matchedCommand = parsed;
            }
          }
        }

        if (latestText) {
          setLiveTranscript(latestText);
        }

        if (matchedCommand) {
          executeCommand(matchedCommand);
        }
      };

      recognition.onerror = (event) => {
        const curIsOr = latestRef.current.lang === 'or';
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          shouldListenRef.current = false;
          setListening(false);
          showFeedback(
            'error',
            curIsOr
              ? 'ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ଦିଆଯାଇନାହିଁ। ଦୟାକରି ବ୍ରାଉଜରରେ ମାଇକ୍ ଅନୁମତି ଦିଅନ୍ତୁ।'
              : 'Microphone permission was blocked. Please allow microphone access in your browser.'
          );
        } else if (event.error === 'audio-capture') {
          shouldListenRef.current = false;
          setListening(false);
          showFeedback(
            'error',
            curIsOr
              ? 'କୌଣସି ମାଇକ୍ରୋଫୋନ୍ ମିଳିଲା ନାହିଁ।'
              : 'No microphone was detected on this device.'
          );
        }
        // 'no-speech' and 'aborted' are handled gracefully by onend auto-restart
      };

      recognition.onend = () => {
        if (shouldListenRef.current) {
          if (restartTimerRef.current !== null) {
            window.clearTimeout(restartTimerRef.current);
          }
          restartTimerRef.current = window.setTimeout(() => {
            if (shouldListenRef.current) {
              startRecognition(latestRef.current.lang);
            }
          }, 350);
        } else {
          setListening(false);
        }
      };

      try {
        recognition.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    },
    [executeCommand, showFeedback]
  );

  const toggleListening = useCallback(() => {
    if (listening || shouldListenRef.current) {
      stopRecognition();
      showFeedback(
        'info',
        isOr ? 'ଭଏସ୍ କମାଣ୍ଡ ବନ୍ଦ କରାଗଲା' : 'Voice commands stopped',
        2500
      );
    } else {
      startRecognition(lang);
      showFeedback(
        'info',
        isOr
          ? 'ଶୁଣୁଛି — "କୃଷି", "ପାଣିପାଗ", "କ୍ୟାମେରା ଖୋଲ" କିମ୍ବା "ଶୁଣନ୍ତୁ" କୁହନ୍ତୁ'
          : 'Listening — say "Krishi", "Learner", "Weather", "Start Camera", or "Read Aloud"',
        4500
      );
    }
  }, [isOr, lang, listening, showFeedback, startRecognition, stopRecognition]);

  // Restart recognition in the new language if active when user toggles English/Odia
  useEffect(() => {
    if (shouldListenRef.current) {
      startRecognition(lang);
    }
  }, [lang, startRecognition]);

  // Global keyboard shortcut Alt+V for hands-free accessibility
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
      toggleListening();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecognition();
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (pendingCameraTimerRef.current !== null) window.clearTimeout(pendingCameraTimerRef.current);
    };
  }, [stopRecognition]);

  const handleRunSample = (samplePhrase: string) => {
    const parsed = parseVoiceCommand(samplePhrase);
    if (parsed) {
      executeCommand(parsed);
      setGuideOpen(false);
    }
  };

  return (
    <aside
      aria-label={isOr ? 'ଭଏସ୍ କମାଣ୍ଡ ସହାୟକ' : 'Global voice command controller'}
      className="no-print print:hidden fixed bottom-[80px] right-3.5 sm:bottom-[86px] sm:right-6 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-1.75rem)]"
    >
      {/* Expandable Voice Command Guide & Quick-Trigger Drawer */}
      {guideOpen && (
        <div className="app-sheet-enter w-[360px] max-w-[calc(100vw-1.75rem)] rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="px-4 py-3.5 bg-slate-950 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={2.5} />
              <h2 className="text-sm font-extrabold">
                {isOr ? 'ଭଏସ୍ କମାଣ୍ଡ ନିର୍ଦ୍ଦେଶିକା' : 'Voice Command Guide'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close guide'}
              className="app-tactile w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 max-h-[55vh] overflow-y-auto">
            <p className="text-xs text-slate-600 leading-relaxed">
              {isOr
                ? 'ମାଇକ୍ ଚାଲୁ କରି ତଳ ଶବ୍ଦଗୁଡ଼ିକ କୁହନ୍ତୁ (କିମ୍ବା ପରୀକ୍ଷା କରିବାକୁ ଯେକୌଣସି କମାଣ୍ଡରେ କ୍ଲିକ୍ କରନ୍ତୁ)। ଶର୍ଟକଟ୍: Alt + V'
                : 'Turn on Voice Control and speak any keyword below, or tap any command to trigger it directly. Shortcut: Alt + V'}
            </p>

            {!supported && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  {isOr
                    ? 'ଏହି ବ୍ରାଉଜରରେ Web Speech API ସମର୍ଥିତ ନୁହେଁ। ତଥାପି ଆପଣ ତଳେ କ୍ଲିକ୍ କରି କମାଣ୍ଡ ବ୍ୟବହାର କରିପାରିବେ।'
                    : 'Web Speech API is unavailable in this browser. You can still tap any command below to run it.'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {VOICE_COMMAND_EXAMPLES.map((item) => {
                const isCameraCmd = item.sampleCommand.includes('camera') || item.sampleCommand.includes('capture');
                const isReadCmd = item.sampleCommand.includes('read');
                return (
                  <button
                    key={item.sampleCommand}
                    type="button"
                    onClick={() => handleRunSample(item.sampleCommand)}
                    className="app-tactile text-left rounded-2xl border border-slate-200 bg-slate-50 hover:border-emerald-600 hover:bg-emerald-50/60 px-3 py-2.5 cursor-pointer space-y-0.5 min-h-[56px]"
                  >
                    <p className="text-xs font-bold text-slate-950 flex items-center gap-1.5">
                      {isCameraCmd ? (
                        <Camera className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : isReadCmd ? (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <Compass className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span className="truncate">{isOr ? item.phraseOr : item.phraseEn}</span>
                    </p>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {isOr ? item.descOr : item.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Live Transcript / Command Execution Feedback Card */}
      {(listening || feedback) && (
        <div
          role="status"
          aria-live="polite"
          className={`app-view-enter w-[320px] max-w-[calc(100vw-1.75rem)] rounded-2xl border shadow-xl px-4 py-3 text-sm ${
            feedback?.type === 'error'
              ? 'bg-red-50 border-red-300 text-red-950'
              : feedback?.type === 'success'
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {feedback && (
            <div className="flex items-start gap-2">
              {feedback.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              ) : feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <Mic className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              )}
              <p className="font-bold leading-snug text-xs sm:text-sm">{feedback.text}</p>
            </div>
          )}

          {listening && (
            <div className={`${feedback ? 'mt-2 pt-2 border-t border-slate-200/80' : ''} space-y-1`}>
              <p className="text-[11px] font-extrabold text-emerald-800">
                {isOr ? 'ମାଇକ୍ ସକ୍ରିୟ · ଓଡ଼ିଆ / English' : 'Mic Active · English / Odia'}
              </p>
              <p className="text-xs text-slate-700 truncate">
                {liveTranscript
                  ? `"${liveTranscript}"`
                  : isOr
                  ? 'କୁହନ୍ତୁ: "କୃଷି", "ଶିକ୍ଷାର୍ଥୀ", "ପାଣିପାଗ", "କ୍ୟାମେରା ଖୋଲ"...'
                  : 'Try: "Krishi", "Learner", "Weather", "Start Camera", "Read Aloud"'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Floating Native App Action Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          aria-expanded={guideOpen}
          aria-label={isOr ? 'ଭଏସ୍ କମାଣ୍ଡ ତାଲିକା ଦେଖନ୍ତୁ' : 'View voice command list'}
          title={isOr ? 'ଭଏସ୍ କମାଣ୍ଡ ତାଲିକା' : 'Voice command list'}
          className={`app-tactile inline-flex items-center justify-center w-12 h-12 rounded-2xl border shadow-lg cursor-pointer ${
            guideOpen
              ? 'bg-slate-950 text-white border-slate-950'
              : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <HelpCircle className="w-5 h-5" strokeWidth={2.4} />
        </button>

        <button
          type="button"
          onClick={toggleListening}
          aria-pressed={listening}
          className={`app-tactile inline-flex items-center gap-2 rounded-2xl px-4 sm:px-5 min-h-[48px] text-sm font-extrabold shadow-xl border whitespace-nowrap cursor-pointer ${
            listening
              ? 'bg-emerald-800 text-white border-emerald-950 hover:bg-emerald-900 ring-2 ring-emerald-300'
              : 'bg-slate-950 text-white border-slate-900 hover:bg-slate-800'
          }`}
        >
          {listening ? (
            <>
              <MicOff className="w-5 h-5 shrink-0" strokeWidth={2.4} />
              <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop'}</span>
            </>
          ) : (
            <>
              <Mic className="w-5 h-5 shrink-0 text-emerald-400" strokeWidth={2.4} />
              <span className="hidden sm:inline">{isOr ? 'ଭଏସ୍ କମାଣ୍ଡ' : 'Voice'}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
