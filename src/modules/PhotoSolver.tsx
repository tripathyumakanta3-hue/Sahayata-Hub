import { useState } from 'react';
import {
  Camera,
  Loader2,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Printer,
  Copy,
  Check,
} from 'lucide-react';
import type { Language, PhotoSolverResult } from '../types';
import { CameraUploadBox } from '../components/CameraUploadBox';
import { ReadAloudButton } from '../components/ReadAloudButton';

interface PhotoSolverProps {
  lang: Language;
}

const SUBJECT_OPTIONS = [
  { id: 'Auto-detect', en: 'Auto-detect Subject', or: 'ସ୍ୱୟଂଚାଳିତ ବିଷୟ ଚିହ୍ନଟ' },
  { id: 'Mathematics', en: 'Mathematics', or: 'ଗଣିତ (Mathematics)' },
  { id: 'Physics', en: 'Physics', or: 'ପଦାର୍ଥ ବିଜ୍ଞାନ (Physics)' },
  { id: 'Chemistry', en: 'Chemistry', or: 'ରସାୟନ ବିଜ୍ଞାନ (Chemistry)' },
  { id: 'Biology', en: 'Biology', or: 'ଜୀବ ବିଜ୍ଞାନ (Biology)' },
  { id: 'English / Grammar', en: 'English / Grammar', or: 'ଇଂରାଜୀ ବ୍ୟାକରଣ' },
  { id: 'Social Science', en: 'Social Science', or: 'ସାମାଜିକ ବିଜ୍ଞାନ' },
];

function createDemoTextbookProblemImage(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean textbook page paper background
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top rule
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 72);
  ctx.lineTo(720, 72);
  ctx.stroke();

  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('CLASS 10 SCIENCE  |  CHAPTER 10: LIGHT - REFLECTION & REFRACTION', 44, 52);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px serif';
  ctx.fillText('Exercise Question 4 (Numerical):', 44, 122);

  ctx.font = '22px serif';
  const lines = [
    'A convex lens has a focal length of 15 cm. At what distance',
    'should an object be placed from the lens so that it forms a',
    'real and inverted image at 30 cm on the other side of the lens?',
    'Also calculate the magnification produced by the lens.',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 44, 170 + idx * 38);
  });

  // Given box
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(44, 330, 672, 54);
  ctx.fillStyle = '#334155';
  ctx.font = 'italic 18px sans-serif';
  ctx.fillText('Hint: Use lens formula  1/f = 1/v - 1/u   and   m = v / u', 64, 363);

  return canvas.toDataURL('image/jpeg', 0.85);
}

export function PhotoSolver({ lang }: PhotoSolverProps) {
  const isOr = lang === 'or';

  const [image, setImage] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [subjectHint, setSubjectHint] = useState('Auto-detect');
  const [studentFocus, setStudentFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PhotoSolverResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleLoadDemo = () => {
    const demoDataUrl = createDemoTextbookProblemImage();
    if (!demoDataUrl) return;
    setImage(demoDataUrl);
    setFileName('demo-class10-convex-lens-problem.jpg');
    setSubjectHint('Physics');
    setStudentFocus(
      isOr
        ? 'ପ୍ରତ୍ୟେକ ପଦକ୍ଷେପ ସହଜରେ ବୁଝାନ୍ତୁ ଓ ଚଷମା ବା ଆବର୍ତ୍ତକ କାଚର ଉଦାହରଣ ଦିଅନ୍ତୁ।'
        : 'Explain each step clearly with sign convention and a daily-life example.'
    );
    setResult(null);
    setError(null);
  };

  const handleSolve = async () => {
    if (!image) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const resp = await fetch('/api/learner/photo-solver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image,
          subjectHint,
          studentFocus: studentFocus.trim(),
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to solve the textbook problem.');
      }
      setResult(data as PhotoSolverResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not analyze problem photo.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopySolution = async () => {
    if (!result) return;
    const text = [
      `Problem: ${result.detectedProblem}`,
      `Final Answer: ${result.finalAnswer}`,
      '',
      'Step-by-Step Solution:',
      ...result.steps.map(
        (s) => `Step ${s.stepNumber}: ${s.title}\n${s.working}\n${s.explanation}`
      ),
      '',
      `Core Concept (${result.coreConceptTitle}): ${result.coreConceptExplanation}`,
      `Daily-Life Example: ${result.dailyLifeExample}`,
      `Exam Tip: ${result.commonMistakeTip}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Input Column (Hidden in print) */}
      <section className="no-print print:hidden lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-950">
              {isOr ? 'ତୁରନ୍ତ ଫଟୋ ସମାଧାନ (Instant Photo Solver)' : 'Instant Photo Solver'}
            </h2>
            <p className="text-sm text-slate-600">
              {isOr
                ? 'ପାଠ୍ୟପୁସ୍ତକ ଅଭ୍ୟାସ କିମ୍ବା ହାତଲେଖା ପ୍ରଶ୍ନର ଫଟୋ ଉଠାନ୍ତୁ — Gemini Vision ସଠିକ୍ ପଦକ୍ଷେପ ଓ ଦୈନନ୍ଦିନ ଉଦାହରଣ ସହ ସମାଧାନ କରିବ।'
                : 'Capture or upload a textbook exercise or handwritten doubt. Gemini Vision detects the problem and walks you through step-by-step with a daily-life example.'}
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isOr ? 'ନମୁନା ପ୍ରଶ୍ନ ଲୋଡ୍ କରନ୍ତୁ' : 'Load Demo Textbook Problem'}</span>
          </button>
        </div>

        <CameraUploadBox
          lang={lang}
          value={image}
          fileName={fileName}
          onChange={(data, name) => {
            setImage(data);
            setFileName(name || null);
            setResult(null);
            setError(null);
          }}
          helperText={
            isOr
              ? 'ବହି ପୃଷ୍ଠା କିମ୍ବା ଖାତା ପ୍ରଶ୍ନର ସ୍ପଷ୍ଟ ଫଟୋ ଉଠାନ୍ତୁ (ଆପେ କମ୍ପ୍ରେସ୍ ହୋଇ ଦ୍ରୁତ ବିଶ୍ଳେଷଣ ହେବ)।'
              : 'Capture a flat, well-lit photo of the math, science, or textbook question.'
          }
        />

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ବିଷୟ (ବୈକଳ୍ପିକ)' : 'Subject Hint (Optional)'}
            </label>
            <select
              value={subjectHint}
              onChange={(e) => setSubjectHint(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {isOr ? opt.or : opt.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ନିର୍ଦ୍ଦିଷ୍ଟ ସନ୍ଦେହ ବା ପ୍ରଶ୍ନ ନମ୍ବର (ବୈକଳ୍ପିକ)' : 'Specific Doubt or Question Number (Optional)'}
            </label>
            <input
              type="text"
              value={studentFocus}
              onChange={(e) => setStudentFocus(e.target.value)}
              placeholder={
                isOr
                  ? 'ଯଥା: କେବଳ ପ୍ରଶ୍ନ ୩ ସମାଧାନ କରନ୍ତୁ କିମ୍ବା ଚିହ୍ନ ନିୟମ ବୁଝାନ୍ତୁ'
                  : 'e.g., Solve Q4 only, or explain the formula derivation'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleSolve}
          disabled={!image || loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3.5 text-base font-bold hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[52px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{isOr ? 'ପ୍ରଶ୍ନ ପଢ଼ି ସମାଧାନ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Detecting problem & solving step-by-step...'}</span>
            </>
          ) : (
            <>
              <Camera className="w-5 h-5" />
              <span>{isOr ? 'ଫଟୋ ପ୍ରଶ୍ନ ସମାଧାନ କରନ୍ତୁ' : 'Solve Problem from Photo'}</span>
            </>
          )}
        </button>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Right Result Column */}
      <section className="lg:col-span-7">
        {result ? (
          <article className="print-paper-sheet rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                  {result.subject} · {result.topic} · {result.difficulty}
                </p>
                <h3 className="text-xl font-bold text-slate-950">
                  {isOr ? 'ଚିହ୍ନଟ ହୋଇଥିବା ପ୍ରଶ୍ନ ଓ ସମାଧାନ' : 'Detected Problem & Step-by-Step Solution'}
                </h3>
              </div>

              <div className="no-print print:hidden flex flex-wrap items-center gap-2 shrink-0">
                <ReadAloudButton text={result.spokenSummary} lang={lang} />
                <button
                  type="button"
                  onClick={handleCopySolution}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? (isOr ? 'କପି ହେଲା' : 'Copied') : isOr ? 'କପି' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
                </button>
              </div>
            </div>

            {/* Detected Problem */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'ଫଟୋରୁ ପଢ଼ାଯାଇଥିବା ପ୍ରଶ୍ନ' : 'Detected Problem'}
              </p>
              <p className="text-base font-semibold text-slate-950 leading-relaxed whitespace-pre-wrap">
                {result.detectedProblem}
              </p>
            </div>

            {/* Final Answer */}
            <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-800 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                  {isOr ? 'ସଠିକ୍ ଚୂଡ଼ାନ୍ତ ଉତ୍ତର' : 'Final Answer'}
                </p>
                <p className="text-lg font-bold text-slate-950 font-mono-tabular">
                  {result.finalAnswer}
                </p>
              </div>
            </div>

            {/* Step-by-Step Solution */}
            <div className="space-y-3">
              <h4 className="text-base font-bold text-slate-950">
                {isOr ? 'ପଦକ୍ଷେପ ଅନୁସାରେ ସମାଧାନ' : 'Step-by-Step Working'}
              </h4>
              <ol className="space-y-3">
                {result.steps.map((step) => (
                  <li
                    key={step.stepNumber}
                    className="print-avoid-break rounded-xl border border-slate-200 bg-white p-4 space-y-2"
                  >
                    <p className="text-sm font-bold text-slate-950">
                      <span className="font-mono-tabular text-emerald-800 mr-2">
                        {isOr ? `ପଦକ୍ଷେପ ${step.stepNumber}:` : `Step ${step.stepNumber}:`}
                      </span>
                      {step.title}
                    </p>
                    {step.working && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 whitespace-pre-wrap">
                        {step.working}
                      </div>
                    )}
                    <p className="text-sm text-slate-700 leading-relaxed">{step.explanation}</p>
                  </li>
                ))}
              </ol>
            </div>

            {/* Core Concept & Daily-Life Example */}
            <div className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                  {isOr ? 'ମୂଳ ସିଦ୍ଧାନ୍ତ (Core Concept)' : 'Core Concept'}
                </p>
                <p className="text-base font-bold text-slate-950">{result.coreConceptTitle}</p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {result.coreConceptExplanation}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{isOr ? 'ଦୈନନ୍ଦିନ ଜୀବନର ଉଦାହରଣ' : 'Daily-Life Example'}</span>
                </p>
                <p className="text-sm text-amber-950 leading-relaxed font-medium">
                  {result.dailyLifeExample}
                </p>
              </div>
            </div>

            {/* Common Mistake Tip */}
            <div className="print-avoid-break rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
              <strong className="text-slate-950">
                {isOr ? 'ପରୀକ୍ଷା ସତର୍କତା (Common Mistake Tip): ' : 'Exam Tip to Avoid Mistakes: '}
              </strong>
              {result.commonMistakeTip}
            </div>
          </article>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <img
              src="/src/assets/images/module_learner_study_1795049035792.jpg"
              alt="Open science notebook and textbook study desk"
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 space-y-2">
              <h3 className="text-lg font-bold text-slate-950">
                {isOr ? 'ଯେକୌଣସି ବହି ପ୍ରଶ୍ନର ତୁରନ୍ତ ସମାଧାନ' : 'Instant Visual Problem Solving'}
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {isOr
                  ? 'ଗଣିତ, ବିଜ୍ଞାନ କିମ୍ବା ପାଠ୍ୟପୁସ୍ତକ ପ୍ରଶ୍ନର ଫଟୋ ଉଠାନ୍ତୁ କିମ୍ବା "ନମୁନା ପ୍ରଶ୍ନ ଲୋଡ୍ କରନ୍ତୁ" କ୍ଲିକ୍ କରନ୍ତୁ। Gemini Vision ପ୍ରଶ୍ନକୁ ପଢ଼ି ପଦକ୍ଷେପ ଅନୁସାରେ ଉତ୍ତର, ମୂଳ ତତ୍ତ୍ୱ ଓ ଦୈନନ୍ଦିନ ଉଦାହରଣ ଦେବ।'
                  : 'Take a clear photo of any math, physics, chemistry, or textbook exercise — or click "Load Demo Textbook Problem" — to get a verified step-by-step solution, core concept explanation, and everyday example.'}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
