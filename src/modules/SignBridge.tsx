import { useEffect, useRef, useState } from 'react';
import {
  Hand,
  MessageCircle,
  Mic,
  MicOff,
  Loader2,
  Wifi,
  WifiOff,
  ArrowRight,
  Heart,
  HelpCircle,
  Stethoscope,
  OctagonAlert,
  GlassWater,
  Utensils,
  Check,
  X,
  Hash,
  User,
} from 'lucide-react';
import type {
  Language,
  SignGuideResult,
  SignIconType,
  SignInterpretResult,
} from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import {
  BUILT_IN_OFFLINE_SIGNS,
  findOfflineSignMatch,
  loadOfflineSignCache,
  saveOfflineSignEntry,
  type CachedSignEntry,
} from '../data/offlineSigns';
import { CameraUploadBox } from '../components/CameraUploadBox';
import { ReadAloudButton } from '../components/ReadAloudButton';
import {
  createSpeechRecognition,
  speakText,
  type SpeechRecognitionLike,
} from '../utils/speech';

interface SignBridgeProps {
  lang: Language;
}

function SignVisualBadge({ type }: { type: SignIconType }) {
  const iconClass = 'w-10 h-10 text-emerald-900';
  switch (type) {
    case 'wave':
      return <Hand className={iconClass} />;
    case 'open_palm':
      return <Hand className={iconClass} />;
    case 'point_self':
      return <User className={iconClass} />;
    case 'point_forward':
      return <ArrowRight className={iconClass} />;
    case 'drink':
      return <GlassWater className={iconClass} />;
    case 'eat':
      return <Utensils className={iconClass} />;
    case 'heart':
      return <Heart className={iconClass} />;
    case 'help':
      return <HelpCircle className={iconClass} />;
    case 'stop':
      return <OctagonAlert className="w-10 h-10 text-red-700" />;
    case 'yes_nod':
      return <Check className={iconClass} />;
    case 'no_shake':
      return <X className="w-10 h-10 text-red-700" />;
    case 'question':
      return <HelpCircle className={iconClass} />;
    case 'medical':
      return <Stethoscope className="w-10 h-10 text-red-700" />;
    case 'number':
      return <Hash className={iconClass} />;
    default:
      return <Hand className={iconClass} />;
  }
}

export function SignBridge({ lang }: SignBridgeProps) {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<'signToSpeech' | 'textToSign'>('signToSpeech');

  // Online / Offline status
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Sub-tab A: Sign-to-Text/Speech
  const [gestureImage, setGestureImage] = useState<string | null>(null);
  const [gestureFileName, setGestureFileName] = useState<string | null>(null);
  const [interpreting, setInterpreting] = useState(false);
  const [signResult, setSignResult] = useState<SignInterpretResult | null>(null);
  const [signError, setSignError] = useState<string | null>(null);

  // Sub-tab B: Text/Speech-to-Sign Guide (with Offline Caching)
  const [sentenceInput, setSentenceInput] = useState('');
  const [listening, setListening] = useState(false);
  const [converting, setConverting] = useState(false);
  const [guideResult, setGuideResult] = useState<SignGuideResult | null>(
    () => BUILT_IN_OFFLINE_SIGNS[0][lang]
  );
  const [loadedFromCache, setLoadedFromCache] = useState(true);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [savedCache, setSavedCache] = useState<CachedSignEntry[]>(() => loadOfflineSignCache());

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleInterpretSign = async () => {
    if (!gestureImage) return;
    setInterpreting(true);
    setSignError(null);
    setSignResult(null);

    try {
      const resp = await fetch('/api/sign/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: gestureImage, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not interpret gesture');
      const result = data as SignInterpretResult;
      setSignResult(result);
      // Automatically speak aloud for seamless communication
      speakText(result.spokenPhrase, lang);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Sign recognition failed.');
    } finally {
      setInterpreting(false);
    }
  };

  const handleConvertSentence = async (customSentence?: string) => {
    const textToConvert = (customSentence ?? sentenceInput).trim();
    if (!textToConvert) return;

    setGuideError(null);

    // 1. Check offline phrasebook & localStorage cache first for instant zero-latency offline support
    const offlineMatch = findOfflineSignMatch(textToConvert, lang);
    if (offlineMatch) {
      setGuideResult(offlineMatch);
      setLoadedFromCache(true);
      return;
    }

    if (!isOnline) {
      setGuideError(t.sign.offlineModeNotice);
      return;
    }

    setConverting(true);
    setLoadedFromCache(false);
    try {
      const resp = await fetch('/api/sign/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sentence: textToConvert, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate sign guide');
      const result = data as SignGuideResult;
      setGuideResult(result);
      const updated = saveOfflineSignEntry(textToConvert, lang, result);
      setSavedCache(updated);
    } catch (err) {
      setGuideError(err instanceof Error ? err.message : 'Failed to generate sign guide.');
    } finally {
      setConverting(false);
    }
  };

  const handleToggleSpeechInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = createSpeechRecognition(lang);
    if (!recognition) {
      setGuideError(t.sign.speechUnsupported);
      return;
    }

    setGuideError(null);
    recognitionRef.current = recognition;
    setListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setSentenceInput(transcript);
        handleConvertSentence(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const langCachedEntries = savedCache.filter((c) => c.lang === lang);

  return (
    <div className="space-y-6">
      {/* Native App Tool Switcher */}
      <div className="app-elevated-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-bold text-teal-800 px-1">
          {t.modules.sign.subtitle}
        </p>

        <div
          role="tablist"
          aria-label={t.modules.sign.title}
          className="grid grid-cols-2 sm:inline-flex gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'signToSpeech'}
            onClick={() => setActiveTab('signToSpeech')}
            className={`app-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border whitespace-nowrap cursor-pointer min-h-[48px] ${
              activeTab === 'signToSpeech'
                ? 'bg-teal-800 text-white border-teal-900 shadow-md shadow-teal-950/15'
                : 'bg-slate-100/90 text-slate-800 border-slate-200/80 hover:bg-slate-200/70'
            }`}
          >
            <Hand className="w-4 h-4 shrink-0" strokeWidth={2.4} fill="currentColor" fillOpacity={0.2} />
            <span>{t.sign.tabSignToSpeech}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'textToSign'}
            onClick={() => setActiveTab('textToSign')}
            className={`app-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border whitespace-nowrap cursor-pointer min-h-[48px] ${
              activeTab === 'textToSign'
                ? 'bg-teal-800 text-white border-teal-900 shadow-md shadow-teal-950/15'
                : 'bg-slate-100/90 text-slate-800 border-slate-200/80 hover:bg-slate-200/70'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.4} fill="currentColor" fillOpacity={0.2} />
            <span>{t.sign.tabTextToSign}</span>
          </button>
        </div>
      </div>

      <div key={activeTab} className="app-view-enter">
      {/* SUB-TAB A: SIGN-TO-TEXT / SPEECH */}
      {activeTab === 'signToSpeech' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <CameraUploadBox
              lang={lang}
              value={gestureImage}
              fileName={gestureFileName}
              defaultFacingMode="user"
              onChange={(d, n) => {
                setGestureImage(d);
                setGestureFileName(n || null);
                setSignResult(null);
                setSignError(null);
              }}
              accept="image/*"
              helperText={t.sign.signCaptureDesc}
            />

            <button
              type="button"
              disabled={!gestureImage || interpreting}
              onClick={handleInterpretSign}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-4 text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[54px]"
            >
              {interpreting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{t.sign.interpreting}</span>
                </>
              ) : (
                <>
                  <Hand className="w-5 h-5" />
                  <span>{t.sign.interpretBtn}</span>
                </>
              )}
            </button>

            {signError && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900">
                {t.errorPrefix} {signError}
              </div>
            )}
          </section>

          <section className="lg:col-span-6">
            {signResult ? (
              <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <p className="text-xs font-semibold text-emerald-800">
                      {t.sign.detectedSignLabel} · {signResult.confidence}
                    </p>
                    <h2 className="text-3xl font-bold text-slate-900 mt-1">
                      {signResult.detectedSign}
                    </h2>
                  </div>
                  <ReadAloudButton text={signResult.spokenPhrase} lang={lang} size="large" />
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                  <p className="text-xs font-bold text-emerald-900 mb-1">
                    {t.sign.spokenPhraseLabel}
                  </p>
                  <p className="text-2xl font-bold text-slate-900">{signResult.spokenPhrase}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-700">{t.sign.gestureObservedLabel}</p>
                  <p className="text-base text-slate-700">{signResult.gestureObserved}</p>
                </div>

                {signResult.alternatives.length > 0 && (
                  <div className="border-t border-slate-200 pt-4">
                    <p className="text-sm font-bold text-slate-700 mb-1">
                      {t.sign.alternativesLabel}
                    </p>
                    <p className="text-sm text-slate-600">{signResult.alternatives.join('  ·  ')}</p>
                  </div>
                )}
              </article>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-4">
                <Hand className="w-10 h-10 text-emerald-800" />
                <h2 className="text-xl font-bold text-slate-900">{t.sign.tabSignToSpeech}</h2>
                <p className="text-base text-slate-600 leading-relaxed">{t.sign.signCaptureDesc}</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB B: TEXT / SPEECH-TO-SIGN GUIDE WITH OFFLINE CACHING */}
      {activeTab === 'textToSign' && (
        <div className="space-y-6">
          {/* Input & Offline Status Bar */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="inline-flex items-center gap-2 font-semibold text-slate-700">
                {isOnline ? (
                  <Wifi className="w-4 h-4 text-emerald-700" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-700" />
                )}
                <span>{isOnline ? t.sign.offlineReadyBadge : t.sign.offlineModeNotice}</span>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConvertSentence();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={sentenceInput}
                onChange={(e) => setSentenceInput(e.target.value)}
                placeholder={t.sign.textToSignPlaceholder}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-3.5 text-base text-slate-900 min-h-[52px]"
              />

              <button
                type="button"
                onClick={handleToggleSpeechInput}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border text-base font-semibold whitespace-nowrap cursor-pointer min-h-[52px] ${
                  listening
                    ? 'bg-red-700 text-white border-red-800'
                    : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-emerald-800" />}
                <span>{listening ? t.sign.listeningBtn : t.sign.speakSentenceBtn}</span>
              </button>

              <button
                type="submit"
                disabled={converting || !sentenceInput.trim()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-800 text-white text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap cursor-pointer min-h-[52px]"
              >
                {converting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Hand className="w-5 h-5" />
                )}
                <span>{converting ? t.sign.convertingSign : t.sign.convertToSignBtn}</span>
              </button>
            </form>

            {guideError && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950">
                {guideError}
              </div>
            )}

            {/* Instant Built-In Offline Emergency & Daily Phrase Buttons */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-600">{t.sign.quickOfflinePhrases}</p>
              <div className="flex flex-wrap gap-2">
                {BUILT_IN_OFFLINE_SIGNS.map((phrase) => (
                  <button
                    key={phrase.id}
                    type="button"
                    onClick={() => {
                      const label = lang === 'or' ? phrase.labelOr : phrase.labelEn;
                      setSentenceInput(label);
                      setGuideResult(phrase[lang]);
                      setLoadedFromCache(true);
                      setGuideError(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900 hover:bg-emerald-50 hover:border-emerald-400 transition-colors cursor-pointer min-h-[42px]"
                  >
                    {lang === 'or' ? phrase.labelOr : phrase.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {langCachedEntries.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-600">{t.sign.savedOfflinePhrases}</p>
                <div className="flex flex-wrap gap-2">
                  {langCachedEntries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => {
                        setSentenceInput(entry.result.originalSentence);
                        setGuideResult(entry.result);
                        setLoadedFromCache(true);
                        setGuideError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-sm font-medium text-emerald-950 hover:bg-emerald-100 cursor-pointer"
                    >
                      {entry.result.originalSentence}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Visual Step-by-Step Sign Output */}
          {guideResult && (
            <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-emerald-800">
                    {t.sign.glossLabel}: {guideResult.simplifiedGloss}
                    {loadedFromCache ? `  ·  ${t.sign.cachedSourceNotice}` : ''}
                  </p>
                  <h2 className="text-2xl font-bold text-slate-900">
                    {guideResult.originalSentence}
                  </h2>
                </div>
                <ReadAloudButton
                  text={`${guideResult.originalSentence}. ${guideResult.steps
                    .map((s, idx) => `${t.sign.stepLabel} ${idx + 1}: ${s.word}. ${s.instruction}`)
                    .join('. ')}`}
                  lang={lang}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {guideResult.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-mono-tabular font-bold text-emerald-800">
                          {t.sign.stepLabel} {idx + 1}
                        </span>
                        <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center">
                          <SignVisualBadge type={step.visualIconType} />
                        </div>
                      </div>

                      <h3 className="text-xl font-bold text-slate-900">{step.word}</h3>
                      <p className="text-base text-slate-800 font-medium leading-relaxed">
                        {step.instruction}
                      </p>
                    </div>

                    <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm text-slate-700">
                      <p>
                        <span className="font-semibold text-slate-900">{t.sign.handShape}: </span>
                        {step.handShape}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">{t.sign.movement}: </span>
                        {step.movement}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">{t.sign.expression}: </span>
                        {step.facialExpression}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
