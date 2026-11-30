import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  ImagePlus,
  Loader2,
  MessageSquareText,
  ScanSearch,
  Send,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../i18n/translations';
import { CameraUploadBox } from '../CameraUploadBox';
import { ReadAloudButton } from '../ReadAloudButton';
import {
  compressImageDataUrl,
  DOUBT_SOLVER_JPEG_QUALITY,
  DOUBT_SOLVER_MAX_WIDTH,
} from '../../utils/imageCompression';

export type DoubtAnswerLanguage = 'en' | 'or' | 'bilingual';

interface DoubtMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  image?: string | null;
  answerLang?: DoubtAnswerLanguage;
  elapsedMs?: number;
  imageMeta?: {
    width: number;
    height: number;
    payloadKb: number;
  };
}

interface SubjectMeta {
  id: string;
  en: string;
  or: string;
  promptEn: string;
  promptOr: string;
}

interface AiDoubtSolverProps {
  lang: Language;
  grade: string;
  subject: string;
  selectedSubjectMeta: SubjectMeta;
}

const GOOGLE_LENS_ANDROID_INTENT =
  'intent://lens.google.com/#Intent;scheme=https;package=com.google.ar.lens;S.browser_fallback_url=https%3A%2F%2Flens.google.com%2F;end';
const GOOGLE_LENS_WEB_URL = 'https://lens.google.com/';
const GOOGLE_LENS_ALT_WEB_URL = 'https://www.google.com/?olud';

export function AiDoubtSolver({
  lang,
  grade,
  subject,
  selectedSubjectMeta,
}: AiDoubtSolverProps) {
  const t = TRANSLATIONS[lang];
  const isOr = lang === 'or';

  const [answerLang, setAnswerLang] = useState<DoubtAnswerLanguage>(
    lang === 'or' ? 'bilingual' : 'en'
  );
  const [messages, setMessages] = useState<DoubtMessage[]>([]);
  const [doubtInput, setDoubtInput] = useState('');
  const [doubtImage, setDoubtImage] = useState<string | null>(null);
  const [doubtImageName, setDoubtImageName] = useState<string | null>(null);
  const [attachedImageKb, setAttachedImageKb] = useState<number | null>(null);
  const [showDoubtAttach, setShowDoubtAttach] = useState(false);
  const [solveStage, setSolveStage] = useState<'idle' | 'compressing' | 'solving'>('idle');
  const [doubtError, setDoubtError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const isAndroid = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /android/i.test(navigator.userAgent);
  }, []);

  useEffect(() => {
    setAnswerLang((prev) => {
      if (prev === 'bilingual') return prev;
      return lang === 'or' ? 'or' : 'en';
    });
  }, [lang]);

  useEffect(() => {
    if (messages.length > 0 || solveStage !== 'idle') {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, solveStage]);

  const handleImageChange = (dataUrl: string | null, fileName?: string | null) => {
    setDoubtImage(dataUrl);
    setDoubtImageName(fileName || null);
    if (dataUrl) {
      setAttachedImageKb(Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)));
    } else {
      setAttachedImageKb(null);
    }
  };

  const handleSendDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (solveStage !== 'idle') return;
    if (!doubtInput.trim() && !doubtImage) return;

    const rawText = doubtInput.trim();
    const rawImage = doubtImage;
    const requestedAnswerLang = answerLang;

    setDoubtInput('');
    setDoubtImage(null);
    setDoubtImageName(null);
    setAttachedImageKb(null);
    setShowDoubtAttach(false);
    setDoubtError(null);

    let optimizedImage: string | null = rawImage;
    let imageMeta: DoubtMessage['imageMeta'] | undefined;

    if (rawImage) {
      setSolveStage('compressing');
      try {
        const result = await compressImageDataUrl(
          rawImage,
          DOUBT_SOLVER_MAX_WIDTH,
          DOUBT_SOLVER_JPEG_QUALITY
        );
        optimizedImage = result.dataUrl;
        if (result.width > 0) {
          imageMeta = {
            width: result.width,
            height: result.height,
            payloadKb: result.payloadKb,
          };
        }
      } catch {
        optimizedImage = rawImage;
      }
    }

    const userMsg: DoubtMessage = {
      id: String(Date.now()),
      role: 'user',
      text:
        rawText ||
        (isOr
          ? 'ଅପଲୋଡ୍ ହୋଇଥିବା ବହି ପ୍ରଶ୍ନର ସୋପାନ କ୍ରମେ ସମାଧାନ କରନ୍ତୁ।'
          : 'Solve the attached textbook problem step by step.'),
      image: optimizedImage,
      imageMeta,
    };

    const previousHistory = messages.slice(-4).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setSolveStage('solving');

    try {
      const contextualQuestion = `[${grade} · ${subject}] ${userMsg.text}`;
      const resp = await fetch('/api/learner/doubt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: contextualQuestion,
          image: optimizedImage,
          history: previousHistory,
          lang,
          answerLang: requestedAnswerLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not solve doubt');

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-ai`,
          role: 'assistant',
          text: data.answer,
          answerLang: requestedAnswerLang,
          elapsedMs: typeof data.elapsedMs === 'number' ? data.elapsedMs : undefined,
        },
      ]);
    } catch (err) {
      setDoubtError(err instanceof Error ? err.message : 'Failed to get response.');
    } finally {
      setSolveStage('idle');
    }
  };

  const primaryLensHref = isAndroid ? GOOGLE_LENS_ANDROID_INTENT : GOOGLE_LENS_WEB_URL;
  const fallbackLensHref = isAndroid ? GOOGLE_LENS_WEB_URL : GOOGLE_LENS_ALT_WEB_URL;

  const isBusy = solveStage !== 'idle';

  return (
    <div className="space-y-5">
      {/* PRIMARY FAST OPTION: INSTANT GOOGLE LENS LAUNCHER */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
              <ScanSearch className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-emerald-800">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ତୁରନ୍ତ ବିକଳ୍ପ · ଶୂନ୍ୟ ଅପେକ୍ଷା' : 'Instant Option · Zero Wait'}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{isAndroid ? (isOr ? 'Android ଆପ୍ ସିଧା ଖୋଲିବ' : 'Direct Android Lens App') : (isOr ? 'Google Lens ୱେବ୍' : 'Google Lens Web')}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                {isOr ? 'Google Lens ରେ ସନ୍ଦେହ ସ୍କାନ୍ କରନ୍ତୁ' : 'Scan Doubt with Google Lens'}
              </h2>
              <p className="text-sm text-slate-600">
                {isOr
                  ? 'ତୁରନ୍ତ ହୋମୱାର୍କ ଓ ଚିତ୍ର ସନ୍ଧାନ ପାଇଁ ସିଧାସଳଖ Google Lens କ୍ୟାମେରା ଖୋଲେ।'
                  : 'Opens Google Lens camera directly for instant homework & diagram search.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={primaryLensHref}
              {...(isAndroid ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-800 text-white text-sm sm:text-base font-semibold hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'Google Lens ଖୋଲନ୍ତୁ' : 'Scan Doubt with Google Lens'}</span>
              <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
            </a>
            <a
              href={fallbackLensHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
            >
              <span>{isOr ? 'ବ୍ରାଉଜରରେ ଖୋଲନ୍ତୁ' : 'Open Web Fallback'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500" />
            </a>
          </div>
        </div>
      </section>

      {/* SECONDARY OPTION: HIGH-SPEED BUILT-IN STEP-BY-STEP DOUBT SOLVER */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
        {/* Header with Class/Subject metadata & Output Language Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isOr
                  ? 'ଅନ୍ତର୍ନିର୍ମିତ ସୋପାନ-କ୍ରମ AI ସନ୍ଦେହ ସମାଧାନ'
                  : 'Built-In Step-by-Step Doubt Solver'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {grade} · {isOr ? selectedSubjectMeta.or : selectedSubjectMeta.en} ·{' '}
              {isOr ? '800px ଫଟୋ ସଙ୍କୋଚନ · 2–3 ସେକେଣ୍ଡ ଉତ୍ତର' : 'Auto 800px photo compression · Fast textbook steps'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Odia + English Output Language Toggle */}
            <div
              role="group"
              aria-label={isOr ? 'ଉତ୍ତର ଭାଷା ବାଛନ୍ତୁ' : 'Solution language'}
              className="inline-flex items-center rounded-xl border border-slate-300 bg-white p-1"
            >
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'or', label: 'ଓଡ଼ିଆ' },
                  { id: 'bilingual', label: isOr ? 'ଓଡ଼ିଆ + English' : 'Odia + English' },
                ] as const
              ).map((option) => {
                const active = answerLang === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setAnswerLang(option.id)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                      active
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.learner.clearChat}</span>
              </button>
            )}
          </div>
        </div>

        {/* Conversation Thread */}
        <div className="p-5 sm:p-6 space-y-5 min-h-[300px] max-h-[540px] overflow-y-auto">
          {messages.length === 0 && !isBusy ? (
            <div className="py-6 text-center max-w-xl mx-auto space-y-4">
              <MessageSquareText className="w-10 h-10 text-emerald-700 mx-auto" />
              <p className="text-base text-slate-700 font-medium">{t.learner.doubtEmpty}</p>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଫଟୋ ଅପଲୋଡ୍ କଲେ ସ୍ୱୟଂଚାଳିତ ଭାବେ 800px JPEG କୁ ସଙ୍କୁଚିତ ହୋଇ ଦ୍ରୁତ ଉତ୍ତର ମିଳେ।'
                  : 'Uploaded question photos are automatically compressed to 800px JPEG for 2–3 second step-by-step solutions.'}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setDoubtInput(
                      isOr ? selectedSubjectMeta.promptOr : selectedSubjectMeta.promptEn
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer min-h-[44px]"
                >
                  <span>
                    {isOr ? 'ନମୁନା ପ୍ରଶ୍ନ ଚେଷ୍ଟା କରନ୍ତୁ: ' : 'Try sample prompt: '}
                    “{isOr ? selectedSubjectMeta.promptOr : selectedSubjectMeta.promptEn}”
                  </span>
                </button>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-3xl rounded-2xl p-4 sm:p-5 space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-900'
                  }`}
                >
                  {msg.image && (
                    <div className="space-y-1.5">
                      <img
                        src={msg.image}
                        alt="Textbook problem"
                        referrerPolicy="no-referrer"
                        className="max-h-52 rounded-lg border border-white/20 object-contain bg-white"
                      />
                      {msg.imageMeta && (
                        <p className="text-[11px] text-emerald-100 font-mono-tabular">
                          {msg.imageMeta.width}×{msg.imageMeta.height}px · {msg.imageMeta.payloadKb} KB JPEG
                        </p>
                      )}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                    {msg.text}
                  </div>
                  {msg.role === 'assistant' && (
                    <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <ReadAloudButton
                        text={msg.text}
                        lang={msg.answerLang === 'or' ? 'or' : lang}
                      />
                      {typeof msg.elapsedMs === 'number' && (
                        <span className="text-xs text-slate-500 font-mono-tabular">
                          {isOr ? 'ସମୟ:' : 'Solved in'} {(msg.elapsedMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {/* INSTANT LOADING SKELETON & PROGRESS INDICATOR */}
          {isBusy && (
            <div
              role="status"
              aria-live="polite"
              className="max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-emerald-900">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
                  <span>
                    {solveStage === 'compressing'
                      ? isOr
                        ? 'ଫଟୋ ସଙ୍କୁଚିତ ହେଉଛି (800px JPEG)...'
                        : 'Compressing image (800px JPEG)...'
                      : isOr
                        ? 'ଫଟୋ ପ୍ରସ୍ତୁତ · ସୋପାନ କ୍ରମେ ସମାଧାନ ହେଉଛି...'
                        : 'Compressing image... Solving step-by-step...'}
                  </span>
                </div>
                <span className="text-xs font-semibold text-emerald-800 font-mono-tabular whitespace-nowrap shrink-0">
                  {solveStage === 'compressing' ? '1 / 2' : '2 / 2'}
                </span>
              </div>

              {/* Clean Progress Track */}
              <div className="h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-emerald-700 transition-all duration-300 ${
                    solveStage === 'compressing' ? 'w-2/5' : 'w-4/5'
                  }`}
                />
              </div>

              {/* Structured Step-by-Step Solution Skeleton */}
              <div className="space-y-3 pt-1 animate-pulse" aria-hidden="true">
                <div className="h-3.5 w-40 rounded bg-emerald-200/80" />
                <div className="space-y-2">
                  <div className="h-3 w-full rounded bg-slate-200/90" />
                  <div className="h-3 w-11/12 rounded bg-slate-200/90" />
                  <div className="h-3 w-4/5 rounded bg-slate-200/90" />
                </div>
                <div className="h-8 w-3/5 rounded-lg bg-emerald-100/90" />
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Composer Form */}
        <form
          onSubmit={handleSendDoubt}
          className="border-t border-slate-200 p-4 sm:p-5 bg-slate-50 space-y-4"
        >
          {showDoubtAttach && (
            <div className="space-y-2">
              <CameraUploadBox
                lang={lang}
                value={doubtImage}
                fileName={doubtImageName}
                onChange={handleImageChange}
                accept="image/*"
                maxImageWidth={DOUBT_SOLVER_MAX_WIDTH}
                jpegQuality={DOUBT_SOLVER_JPEG_QUALITY}
                helperText={
                  isOr
                    ? 'ପ୍ରଶ୍ନର ଫଟୋ ଉଠାନ୍ତୁ କିମ୍ବା ଗ୍ୟାଲେରୀରୁ ବାଛନ୍ତୁ — 800px JPEG କୁ ସ୍ୱୟଂଚାଳିତ ସଙ୍କୁଚିତ ହେବ।'
                    : 'Snap or upload your question photo — automatically resized to 800px JPEG (75% quality) for fast solving.'
                }
              />
              {doubtImage && attachedImageKb !== null && (
                <p className="text-xs text-emerald-800 font-medium font-mono-tabular">
                  {isOr
                    ? `ଫଟୋ ସଙ୍କୁଚିତ ଓ ପ୍ରସ୍ତୁତ: ~${attachedImageKb} KB (≤800px JPEG)`
                    : `Optimized & ready: ~${attachedImageKb} KB (≤800px JPEG)`}
                </p>
              )}
            </div>
          )}

          {doubtError && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {doubtError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setShowDoubtAttach((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[48px] ${
                showDoubtAttach || doubtImage
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              <ImagePlus className="w-4 h-4 shrink-0" />
              <span>
                {doubtImage
                  ? isOr
                    ? 'ଫଟୋ ସଂଯୁକ୍ତ ✓'
                    : 'Photo Attached ✓'
                  : t.learner.attachTextbook}
              </span>
            </button>
            <input
              type="text"
              value={doubtInput}
              onChange={(e) => setDoubtInput(e.target.value)}
              placeholder={t.learner.doubtPlaceholder}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 min-h-[48px]"
            />
            <button
              type="submit"
              disabled={isBusy || (!doubtInput.trim() && !doubtImage)}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-800 text-white text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[48px]"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{t.learner.sendQuestion}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
