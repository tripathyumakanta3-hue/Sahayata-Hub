import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lightbulb,
  Printer,
  RotateCcw,
  RotateCw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

// ============================================================================
// SHARED TYPES
// ============================================================================

export type K10Role = 'student' | 'teacher';
export type K10OutputLang = 'en' | 'or' | 'bilingual';
export type K10ArtifactType =
  | 'notes'
  | 'flashcards'
  | 'quiz'
  | 'slides'
  | 'lesson_plan'
  | 'question_paper'
  | 'answer_key';

export interface K10NotesContent {
  title: string;
  readingLevel: string;
  chapterOverview: string;
  coreConcepts: Array<{ heading: string; explanation: string; example: string }>;
  vocabularyList: Array<{ termEn: string; termOr: string; meaning: string }>;
  formulasOrRules: Array<{ label: string; expression: string; usage: string }>;
  quickRecapPoints: string[];
  examTips: string[];
}

export interface K10FlashcardsContent {
  deckTitle: string;
  subtitle: string;
  cards: Array<{
    cardNumber: number;
    category: string;
    front: string;
    back: string;
    hint: string;
    odiaTerm: string;
    localExample: string;
  }>;
}

export interface K10QuizContent {
  quizTitle: string;
  instructions: string;
  timeSuggestedMin: number;
  questions: Array<{
    questionNumber: number;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    conceptTag: string;
  }>;
}

export interface K10SlidesContent {
  deckTitle: string;
  subtitle: string;
  audienceNote: string;
  slides: Array<{
    slideNumber: number;
    title: string;
    bullets: string[];
    keyTakeaway: string;
    odishaExample: string;
    blackboardCue: string;
    speakerNotes: string;
  }>;
}

export interface K10LessonPlanContent {
  lessonTitle: string;
  durationMinutes: number;
  learningObjectives: string[];
  priorKnowledge: string[];
  teachingMaterials: string[];
  vocabularyFocus: Array<{ termEn: string; termOr: string }>;
  stages: Array<{
    phase: string;
    minutes: number;
    teacherActivity: string;
    studentActivity: string;
    boardWork: string;
  }>;
  localContextConnect: string;
  formativeCheckQuestions: string[];
  homeworkTask: string;
  differentiationTip: string;
}

export interface K10QuestionPaperContent {
  examTitle: string;
  boardLine: string;
  timeAllowed: string;
  totalMarks: number;
  generalInstructions: string[];
  sections: Array<{
    sectionCode: string;
    sectionTitle: string;
    sectionInstruction: string;
    sectionMarks: number;
    questions: Array<{
      qNo: string;
      questionText: string;
      options: string[];
      marks: number;
      questionType: string;
      difficulty: string;
    }>;
  }>;
}

export interface K10AnswerKeyContent {
  title: string;
  totalMarks: number;
  markingOverview: string;
  items: Array<{
    qNo: string;
    questionRef: string;
    marks: number;
    modelAnswer: string;
    markingPoints: string[];
    expectedKeywords: string[];
    commonMistakeToWatch: string;
  }>;
  examinerTips: string[];
}

export interface K10Metadata {
  board: string;
  className: string;
  classLabelOr: string;
  stage: string;
  subject: string;
  subjectOr: string;
  textbook: string;
  chapterId: string;
  chapterNumber?: number;
  chapterTitle: string;
  chapterTitleOr: string;
  customTopic: string | null;
  role: K10Role;
  artifactType: K10ArtifactType;
  lang: K10OutputLang;
  difficulty: string;
  totalMarks?: number;
  generatedAt: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadSlideDeckHtml(data: K10SlidesContent, meta: K10Metadata): void {
  const slidesHtml = data.slides
    .map(
      (s) => `
      <section class="slide">
        <div class="meta">${escapeHtml(meta.board)} · ${escapeHtml(meta.className)} · ${escapeHtml(meta.subject)} · Slide ${s.slideNumber} of ${data.slides.length}</div>
        <h2>${escapeHtml(s.title)}</h2>
        <ul>${(s.bullets ?? []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
        <div class="box"><strong>Key Takeaway:</strong> ${escapeHtml(s.keyTakeaway)}</div>
        <div class="meta-grid">
          <div><strong>Odisha Example:</strong> ${escapeHtml(s.odishaExample)}</div>
          <div><strong>Board Cue:</strong> ${escapeHtml(s.blackboardCue)}</div>
        </div>
        <div class="notes"><strong>Speaker Notes:</strong> ${escapeHtml(s.speakerNotes)}</div>
      </section>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(data.deckTitle)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background:#f8fafc; color:#0f172a; margin:0; padding:24px; line-height:1.6; }
  .header { max-width:900px; margin:0 auto 24px; border-bottom:1px solid #cbd5e1; padding-bottom:16px; }
  .slide { max-width:900px; margin:0 auto 24px; background:#fff; border:1px solid #cbd5e1; border-radius:12px; padding:28px; page-break-after:always; }
  .meta { font-size:12px; color:#475569; margin-bottom:8px; }
  h1 { margin:0 0 6px; font-size:24px; }
  h2 { margin:0 0 14px; font-size:22px; color:#0f172a; }
  ul { padding-left:20px; margin:0 0 16px; }
  li { margin-bottom:8px; font-size:16px; }
  .box { background:#f1f5f9; padding:12px 14px; border-radius:8px; margin-bottom:12px; font-size:14px; }
  .meta-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; font-size:13px; color:#334155; margin-bottom:12px; }
  .notes { border-top:1px solid #e2e8f0; padding-top:10px; font-size:13px; color:#475569; }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(data.deckTitle)}</h1>
    <div class="meta">${escapeHtml(data.subtitle)} · ${escapeHtml(meta.className)} ${escapeHtml(meta.subject)} · ${escapeHtml(meta.chapterTitle)}</div>
  </div>
  ${slidesHtml}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${meta.className}-${meta.subject}-slides.html`.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================================
// 1. STUDENT VIEW: SIMPLIFIED NOTES
// ============================================================================

export function K10NotesView({
  data,
  lang,
}: {
  data: K10NotesContent;
  lang: Language;
}) {
  const isOr = lang === 'or';
  const speechText = [
    data.title,
    data.chapterOverview,
    ...(data.coreConcepts ?? []).map((c) => `${c.heading}. ${c.explanation}. ${c.example}`),
    ...(data.quickRecapPoints ?? []),
  ].join('. ');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {isOr ? 'ସରଳ ରିଭିଜନ୍ ନୋଟ୍ସ' : 'Simplified Revision Notes'} · {data.readingLevel}
          </p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-950">{data.title}</h3>
          <p className="text-sm sm:text-base text-slate-700 max-w-3xl leading-relaxed">
            {data.chapterOverview}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ReadAloudButton text={speechText} lang={lang} />
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print print:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
          </button>
        </div>
      </div>

      {/* Core Concepts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {(data.coreConcepts ?? []).map((concept, idx) => (
          <article
            key={idx}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-2.5"
          >
            <p className="text-xs font-semibold text-slate-500 tabular-nums">
              {String(idx + 1).padStart(2, '0')} · {isOr ? 'ମୁଖ୍ୟ ଧାରଣା' : 'Core Concept'}
            </p>
            <h4 className="text-base sm:text-lg font-bold text-slate-950">{concept.heading}</h4>
            <p className="text-sm text-slate-700 leading-relaxed">{concept.explanation}</p>
            <p className="pt-2 border-t border-slate-200 text-xs sm:text-sm text-slate-600">
              <span className="font-semibold text-slate-900">
                {isOr ? 'ଉଦାହରଣ: ' : 'Example: '}
              </span>
              {concept.example}
            </p>
          </article>
        ))}
      </div>

      {/* Bilingual Vocabulary Table */}
      {(data.vocabularyList ?? []).length > 0 && (
        <div className="space-y-3">
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? 'ଅଧ୍ୟାୟର ମୁଖ୍ୟ ଶବ୍ଦକୋଷ (ଇଂରାଜୀ ↔ ଓଡ଼ିଆ)' : 'Key Chapter Vocabulary (English ↔ Odia)'}
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold">{isOr ? 'ଇଂରାଜୀ ଶବ୍ଦ' : 'English Term'}</th>
                  <th className="py-2.5 px-4 font-semibold">{isOr ? 'ଓଡ଼ିଆ ଶବ୍ଦ' : 'Odia Term'}</th>
                  <th className="py-2.5 px-4 font-semibold">{isOr ? 'ସରଳ ଅର୍ଥ' : 'Simple Meaning'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.vocabularyList.map((v, i) => (
                  <tr key={i}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{v.termEn}</td>
                    <td className="py-2.5 px-4 font-medium text-emerald-900">{v.termOr}</td>
                    <td className="py-2.5 px-4 text-slate-700">{v.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Formulas / Rules */}
      {(data.formulasOrRules ?? []).length > 0 && (
        <div className="space-y-3">
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? 'ମୁଖ୍ୟ ସୂତ୍ର, ନିୟମ ଓ ତଥ୍ୟ' : 'Key Formulas, Rules & Dates'}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.formulasOrRules.map((rule, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">{rule.label}</p>
                <p className="font-mono text-sm sm:text-base font-semibold text-slate-950 break-words">
                  {rule.expression}
                </p>
                <p className="text-xs text-slate-600">{rule.usage}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Recap + Exam Tips */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-200">
        <div className="space-y-2.5">
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? 'ଦ୍ରୁତ ପୁନରାବୃତ୍ତି' : 'Quick Recap'}
          </h4>
          <ul className="space-y-2 text-sm text-slate-700">
            {(data.quickRecapPoints ?? []).map((pt, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="font-mono text-xs font-semibold text-emerald-800 mt-0.5 tabular-nums">
                  {i + 1}.
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2.5">
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? 'BSE ଓଡ଼ିଶା ପରୀକ୍ଷା ଟିପ୍ସ' : 'BSE Odisha Exam Tips'}
          </h4>
          <ul className="space-y-2 text-sm text-slate-700">
            {(data.examTips ?? []).map((tip, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="font-mono text-xs font-semibold text-sky-800 mt-0.5 tabular-nums">
                  {i + 1}.
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. STUDENT VIEW: INTERACTIVE FLASHCARDS
// ============================================================================

export function K10FlashcardsView({
  data,
  lang,
}: {
  data: K10FlashcardsContent;
  lang: Language;
}) {
  const isOr = lang === 'or';
  const [order, setOrder] = useState<number[]>(() => (data.cards ?? []).map((_, i) => i));
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [mastered, setMastered] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setOrder((data.cards ?? []).map((_, i) => i));
    setCursor(0);
    setFlipped(false);
    setShowHint(false);
    setMastered({});
  }, [data]);

  const cards = data.cards ?? [];
  const total = cards.length;
  const activeOriginalIdx = order[cursor] ?? 0;
  const card = cards[activeOriginalIdx];
  const masteredCount = Object.values(mastered).filter(Boolean).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        setFlipped(false);
        setShowHint(false);
        setCursor((c) => (c + 1) % Math.max(1, total));
      } else if (e.key === 'ArrowLeft') {
        setFlipped(false);
        setShowHint(false);
        setCursor((c) => (c - 1 + Math.max(1, total)) % Math.max(1, total));
      } else if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  if (!card) return null;

  const handleShuffle = () => {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
    setCursor(0);
    setFlipped(false);
    setShowHint(false);
  };

  const isMastered = Boolean(mastered[activeOriginalIdx]);
  const pct = total > 0 ? Math.round((masteredCount / total) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-950">{data.deckTitle}</h3>
          <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
            {data.subtitle} · {isOr ? 'ଆୟତ୍ତ ହୋଇଛି' : 'Mastered'}: {masteredCount}/{total} ({pct}%)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{isOr ? 'ମିଶ୍ରଣ କରନ୍ତୁ' : 'Shuffle'}</span>
          </button>
          <ReadAloudButton
            text={`${card.front}. ${flipped ? `${card.back}. ${card.localExample}` : ''}`}
            lang={lang}
          />
        </div>
      </div>

      {/* Progress Line */}
      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
        <div
          className="h-full bg-emerald-700 transition-transform duration-300 origin-left"
          style={{ transform: `scaleX(${total > 0 ? masteredCount / total : 0})` }}
        />
      </div>

      {/* Interactive Flip Card Stage */}
      <div className="max-w-2xl mx-auto">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-pressed={flipped}
          className={`w-full text-left rounded-2xl border p-7 sm:p-10 min-h-[260px] flex flex-col justify-between transition-colors cursor-pointer ${
            flipped
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-slate-300 bg-white hover:bg-slate-50/70'
          }`}
        >
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
            <span className="font-semibold">
              {card.category} · {isOr ? 'କାର୍ଡ' : 'Card'} {cursor + 1} / {total}
            </span>
            <span>
              {flipped
                ? isOr
                  ? 'ଉତ୍ତର ପାର୍ଶ୍ୱ'
                  : 'Answer side'
                : isOr
                  ? 'ପ୍ରଶ୍ନ ପାର୍ଶ୍ୱ · ଦେଖିବାକୁ ଟ୍ୟାପ୍ କରନ୍ତୁ'
                  : 'Question side · Click to flip'}
            </span>
          </div>

          <div className="my-6 space-y-3 text-center">
            <p className="text-xl sm:text-2xl font-bold text-slate-950 leading-snug">
              {flipped ? card.back : card.front}
            </p>
            {flipped && card.odiaTerm && (
              <p className="text-sm font-semibold text-emerald-900">
                {isOr ? 'ଓଡ଼ିଆ ଶବ୍ଦ: ' : 'Odia term: '}
                {card.odiaTerm}
              </p>
            )}
            {flipped && card.localExample && (
              <p className="text-xs sm:text-sm text-slate-700 max-w-lg mx-auto pt-2 border-t border-emerald-200/80">
                {isOr ? 'ଉଦାହରଣ: ' : 'Odisha Example: '}
                {card.localExample}
              </p>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
            <RotateCw className="w-3.5 h-3.5" />
            <span>{isOr ? 'ଓଲଟାଇବା ପାଇଁ କ୍ଲିକ୍ କିମ୍ବା Space ଦବାନ୍ତୁ' : 'Click card or press Space to flip'}</span>
          </div>
        </button>

        {/* Hint & Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setShowHint(false);
                setCursor((c) => (c - 1 + total) % total);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{isOr ? 'ପୂର୍ବ' : 'Previous'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setShowHint(false);
                setCursor((c) => (c + 1) % total);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] cursor-pointer"
            >
              <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px] cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{showHint ? (isOr ? 'ସଙ୍କେତ ଲୁଚାନ୍ତୁ' : 'Hide Hint') : isOr ? 'ସଙ୍କେତ' : 'Hint'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setMastered((prev) => ({
                  ...prev,
                  [activeOriginalIdx]: !prev[activeOriginalIdx],
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[42px] cursor-pointer transition-colors ${
                isMastered
                  ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                  : 'border border-emerald-700 bg-white text-emerald-900 hover:bg-emerald-50'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {isMastered
                  ? isOr
                    ? 'ଆୟତ୍ତ ହୋଇଛି'
                    : 'Mastered'
                  : isOr
                    ? 'ଆୟତ୍ତ ଚିହ୍ନଟ କରନ୍ତୁ'
                    : 'Mark Mastered'}
              </span>
            </button>
          </div>
        </div>

        {showHint && card.hint && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950">
            <span className="font-semibold">{isOr ? 'ସଙ୍କେତ: ' : 'Hint: '}</span>
            {card.hint}
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. STUDENT VIEW: CHAPTER QUIZ RUNNER
// ============================================================================

export function K10QuizView({
  data,
  lang,
}: {
  data: K10QuizContent;
  lang: Language;
}) {
  const isOr = lang === 'or';
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setSelected({});
    setSubmitted(false);
  }, [data]);

  const questions = data.questions ?? [];
  const answeredCount = Object.keys(selected).length;
  const score = questions.reduce(
    (sum, q, idx) => (selected[idx] === q.correctIndex ? sum + 1 : sum),
    0
  );
  const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 tabular-nums">
            {questions.length} {isOr ? 'ପ୍ରଶ୍ନ' : 'questions'} · ~{data.timeSuggestedMin}{' '}
            {isOr ? 'ମିନିଟ୍' : 'min'} · {answeredCount}/{questions.length}{' '}
            {isOr ? 'ଉତ୍ତର ଦିଆଯାଇଛି' : 'answered'}
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-slate-950">{data.quizTitle}</h3>
          <p className="text-sm text-slate-600">{data.instructions}</p>
        </div>
        {submitted && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-3 flex items-center gap-4">
            <div>
              <p className="text-xs font-semibold text-emerald-900">
                {isOr ? 'ମୋଟ ସ୍କୋର' : 'Your Score'}
              </p>
              <p className="text-2xl font-bold text-slate-950 tabular-nums">
                {score} / {questions.length}{' '}
                <span className="text-sm font-semibold text-emerald-800">({pct}%)</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelected({});
                setSubmitted(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[40px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isOr ? 'ପୁଣି ଚେଷ୍ଟା' : 'Retry'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const picked = selected[qIdx];
          const isCorrect = submitted && picked === q.correctIndex;
          const isWrong = submitted && picked !== undefined && picked !== q.correctIndex;

          return (
            <div key={qIdx} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 tabular-nums">
                    {isOr ? 'ପ୍ରଶ୍ନ' : 'Question'} {qIdx + 1} · {q.conceptTag}
                  </p>
                  <h4 className="text-base font-bold text-slate-950">{q.question}</h4>
                </div>
                <ReadAloudButton
                  text={`${q.question}. ${(q.options ?? []).join('. ')}`}
                  lang={lang}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(q.options ?? []).map((opt, oIdx) => {
                  const isPicked = picked === oIdx;
                  const isRightOpt = submitted && oIdx === q.correctIndex;
                  const isWrongPick = submitted && isPicked && oIdx !== q.correctIndex;

                  let cls = 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                  if (isRightOpt) cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                  else if (isWrongPick) cls = 'border-red-500 bg-red-50 text-red-950 font-semibold';
                  else if (isPicked) cls = 'border-slate-900 bg-slate-100 text-slate-950 font-semibold';

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => setSelected((prev) => ({ ...prev, [qIdx]: oIdx }))}
                      className={`text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-center justify-between gap-2 min-h-[46px] cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      <span>
                        <span className="font-mono font-bold mr-2">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        {opt}
                      </span>
                      {isRightOpt && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                      {isWrongPick && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div
                  className={`rounded-lg p-3.5 text-sm border ${
                    isCorrect
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : isWrong
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <p className="font-semibold">
                    {isOr ? 'ସଠିକ୍ ଉତ୍ତର' : 'Correct Answer'}:{' '}
                    {String.fromCharCode(65 + q.correctIndex)}
                    {isCorrect
                      ? isOr
                        ? ' · ସଠିକ୍'
                        : ' · Correct'
                      : isWrong
                        ? isOr
                          ? ' · ଭୁଲ୍'
                          : ' · Needs review'
                        : isOr
                          ? ' · ଉତ୍ତର ଦିଆଯାଇନାହିଁ'
                          : ' · Skipped'}
                  </p>
                  <p className="mt-1">{q.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!submitted && (
        <button
          type="button"
          onClick={() => setSubmitted(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-sm font-semibold hover:bg-emerald-900 min-h-[48px] cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{isOr ? 'କୁଇଜ୍ ଦାଖଲ କରନ୍ତୁ' : 'Submit Quiz & View Score'}</span>
        </button>
      )}
    </div>
  );
}

// ============================================================================
// 4. SHARED VIEW: INTERACTIVE SLIDE DECK (STUDENT & TEACHER)
// ============================================================================

export function K10SlidesView({
  data,
  meta,
  lang,
}: {
  data: K10SlidesContent;
  meta: K10Metadata;
  lang: Language;
}) {
  const isOr = lang === 'or';
  const [idx, setIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(meta.role === 'teacher');

  useEffect(() => {
    setIdx(0);
    setShowNotes(meta.role === 'teacher');
  }, [data, meta.role]);

  const slides = data.slides ?? [];
  const slide = slides[idx];
  if (!slide) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs text-slate-500">
            {meta.className} · {meta.subject} · {slides.length} {isOr ? 'ସ୍ଲାଇଡ୍' : 'slides'}
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-slate-950">{data.deckTitle}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ReadAloudButton
            text={`${slide.title}. ${(slide.bullets ?? []).join('. ')}. ${slide.speakerNotes}`}
            lang={lang}
          />
          <button
            type="button"
            onClick={() => downloadSlideDeckHtml(data, meta)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{isOr ? 'HTML ଡାଉନଲୋଡ୍' : 'Export Deck'}</span>
          </button>
        </div>
      </div>

      {/* Main Slide Canvas */}
      <div className="rounded-2xl border border-slate-300 bg-slate-950 text-white p-6 sm:p-10 min-h-[340px] flex flex-col justify-between">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-300 tabular-nums">
            <span>
              {meta.board} · {meta.chapterTitle}
            </span>
            <span>
              {isOr ? 'ସ୍ଲାଇଡ୍' : 'Slide'} {idx + 1} / {slides.length}
            </span>
          </div>

          <h4 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {slide.title}
          </h4>

          <ul className="space-y-3 text-base sm:text-lg text-slate-100 max-w-3xl">
            {(slide.bullets ?? []).map((b, i) => (
              <li key={i} className="flex gap-3 items-start">
                <span className="text-emerald-400 font-bold mt-0.5 tabular-nums">{i + 1}.</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 pt-5 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-300">
          <div>
            <p className="font-semibold text-emerald-300 mb-1">
              {isOr ? 'ମୁଖ୍ୟ ଶିକ୍ଷା' : 'Key Takeaway'}
            </p>
            <p>{slide.keyTakeaway}</p>
          </div>
          <div>
            <p className="font-semibold text-sky-300 mb-1">
              {isOr ? 'ଓଡ଼ିଶା ଉଦାହରଣ' : 'Odisha Context'}
            </p>
            <p>{slide.odishaExample}</p>
          </div>
        </div>
      </div>

      {/* Controls & Slide Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 min-h-[42px] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isOr ? 'ପୂର୍ବ' : 'Previous'}</span>
          </button>
          <button
            type="button"
            disabled={idx >= slides.length - 1}
            onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 min-h-[42px] cursor-pointer"
          >
            <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowNotes((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px] cursor-pointer"
        >
          {showNotes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>
            {showNotes
              ? isOr
                ? 'ବକ୍ତବ୍ୟ ନୋଟ୍ ଲୁଚାନ୍ତୁ'
                : 'Hide Speaker Notes'
              : isOr
                ? 'ବକ୍ତବ୍ୟ ନୋଟ୍ ଦେଖନ୍ତୁ'
                : 'Show Speaker Notes'}
          </span>
        </button>
      </div>

      {/* Numbered Slide Switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {slides.map((s, sIdx) => (
          <button
            key={sIdx}
            type="button"
            onClick={() => setIdx(sIdx)}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
              sIdx === idx
                ? 'bg-slate-950 text-white border-slate-950'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {sIdx + 1}. {s.title.length > 22 ? `${s.title.slice(0, 22)}…` : s.title}
          </button>
        ))}
      </div>

      {showNotes && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-1">
              {isOr ? 'ବକ୍ତବ୍ୟ ନୋଟ୍' : 'Presenter / Speaker Notes'}
            </p>
            <p className="text-slate-800 leading-relaxed">{slide.speakerNotes}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-1">
              {isOr ? 'କଳାପଟା ସଙ୍କେତ' : 'Blackboard / Visual Cue'}
            </p>
            <p className="text-slate-800 leading-relaxed">{slide.blackboardCue}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. TEACHER VIEW: LESSON PLANNING OUTLINE
// ============================================================================

export function K10LessonPlanView({
  data,
  meta,
  lang,
}: {
  data: K10LessonPlanContent;
  meta: K10Metadata;
  lang: Language;
}) {
  const isOr = lang === 'or';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 tabular-nums">
            {meta.className} · {meta.subject} · {data.durationMinutes} {isOr ? 'ମିନିଟ୍ ପିରିୟଡ୍' : 'min period'}
          </p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-950">{data.lessonTitle}</h3>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print print:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px] cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>{isOr ? 'ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Outline'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ଶିକ୍ଷଣ ଲକ୍ଷ୍ୟ' : 'Learning Objectives'}
          </h4>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {(data.learningObjectives ?? []).map((obj, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-xs text-emerald-800 mt-0.5 tabular-nums">{i + 1}.</span>
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ପୂର୍ବଜ୍ଞାନ' : 'Prior Knowledge'}
          </h4>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {(data.priorKnowledge ?? []).map((pk, i) => (
              <li key={i}>· {pk}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ଶିକ୍ଷଣ ସାମଗ୍ରୀ (TLM)' : 'Classroom Materials (TLM)'}
          </h4>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {(data.teachingMaterials ?? []).map((m, i) => (
              <li key={i}>· {m}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Period Stage Timeline */}
      <div className="space-y-3">
        <h4 className="text-base font-bold text-slate-950">
          {isOr ? 'ସମୟ-ବିଭାଜିତ ଶ୍ରେଣୀଗୃହ ଯୋଜନା' : 'Timed Classroom Execution Plan'}
        </h4>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2.5 px-3 font-semibold">{isOr ? 'ପର୍ଯ୍ୟାୟ' : 'Stage'}</th>
                <th className="py-2.5 px-3 font-semibold w-20 text-right">{isOr ? 'ସମୟ' : 'Time'}</th>
                <th className="py-2.5 px-3 font-semibold">{isOr ? 'ଶିକ୍ଷକ କାର୍ଯ୍ୟ' : 'Teacher Activity'}</th>
                <th className="py-2.5 px-3 font-semibold">{isOr ? 'ଛାତ୍ର କାର୍ଯ୍ୟ' : 'Student Activity'}</th>
                <th className="py-2.5 px-3 font-semibold">{isOr ? 'କଳାପଟା କାମ' : 'Board Work'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white align-top">
              {(data.stages ?? []).map((st, i) => (
                <tr key={i}>
                  <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">{st.phase}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {st.minutes}m
                  </td>
                  <td className="py-3 px-3 text-slate-700">{st.teacherActivity}</td>
                  <td className="py-3 px-3 text-slate-700">{st.studentActivity}</td>
                  <td className="py-3 px-3 text-slate-600">{st.boardWork}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vocabulary, Assessment & Homework */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-200">
        <div className="space-y-2.5">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ପ୍ରଶ୍ନୋତ୍ତର ଯାଞ୍ଚ (Formative Check)' : 'Formative Check Questions'}
          </h4>
          <ol className="space-y-1.5 text-sm text-slate-700 list-decimal list-inside">
            {(data.formativeCheckQuestions ?? []).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
          <p className="text-xs text-slate-600 pt-2">
            <span className="font-semibold text-slate-900">
              {isOr ? 'ଓଡ଼ିଶା ପ୍ରସଙ୍ଗ: ' : 'Odisha Context: '}
            </span>
            {data.localContextConnect}
          </p>
        </div>
        <div className="space-y-2.5 text-sm text-slate-700">
          <div>
            <h4 className="font-bold text-slate-950 mb-1">
              {isOr ? 'ଗୃହକାର୍ଯ୍ୟ' : 'Homework Task'}
            </h4>
            <p>{data.homeworkTask}</p>
          </div>
          <div>
            <h4 className="font-bold text-slate-950 mb-1">
              {isOr ? 'ଭିନ୍ନ କ୍ଷମତା ଛାତ୍ରଙ୍କ ପାଇଁ ଟିପ୍' : 'Differentiation Support'}
            </h4>
            <p>{data.differentiationTip}</p>
          </div>
          {(data.vocabularyFocus ?? []).length > 0 && (
            <p className="text-xs text-slate-600 pt-1">
              <span className="font-semibold text-slate-900">
                {isOr ? 'ଶବ୍ଦକୋଷ: ' : 'Key Vocabulary: '}
              </span>
              {data.vocabularyFocus.map((v) => `${v.termEn} (${v.termOr})`).join(' · ')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. TEACHER VIEW: PRINTABLE QUESTION PAPER
// ============================================================================

export function K10QuestionPaperView({
  data,
  meta,
  lang,
  onGenerateMatchingAnswerKey,
  generatingAnswerKey,
}: {
  data: K10QuestionPaperContent;
  meta: K10Metadata;
  lang: Language;
  onGenerateMatchingAnswerKey: () => void;
  generatingAnswerKey: boolean;
}) {
  const isOr = lang === 'or';

  return (
    <div className="space-y-5">
      <div className="no-print print:hidden flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600 tabular-nums">
          {data.boardLine} · {data.totalMarks} {isOr ? 'ମାର୍କ' : 'marks'} · {data.timeAllowed}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generatingAnswerKey}
            onClick={onGenerateMatchingAnswerKey}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 min-h-[42px] cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {generatingAnswerKey
                ? isOr
                  ? 'ଉତ୍ତର ସୂଚୀ ତିଆରି ହେଉଛି...'
                  : 'Generating Key...'
                : isOr
                  ? 'ସଂଯୁକ୍ତ ଉତ୍ତର ସୂଚୀ ତିଆରି କରନ୍ତୁ'
                  : 'Generate Matching Answer Key'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{isOr ? 'ପ୍ରଶ୍ନପତ୍ର ପ୍ରିଣ୍ଟ' : 'Print Paper'}</span>
          </button>
        </div>
      </div>

      {/* Printable A4-Style Sheet */}
      <article className="rounded-xl border border-slate-300 bg-white p-6 sm:p-10 space-y-6">
        <header className="text-center border-b border-slate-900 pb-4 space-y-1.5">
          <p className="text-xs font-semibold text-slate-600">{data.boardLine}</p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-950">{data.examTitle}</h3>
          <p className="text-sm text-slate-700">
            {meta.chapterTitle} ({meta.chapterTitleOr})
          </p>
          <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-900 pt-2 tabular-nums">
            <span>
              {isOr ? 'ସମୟ:' : 'Time:'} {data.timeAllowed}
            </span>
            <span>
              {isOr ? 'ପୂର୍ଣ୍ଣ ମାର୍କ:' : 'Full Marks:'} {data.totalMarks}
            </span>
          </div>
        </header>

        {(data.generalInstructions ?? []).length > 0 && (
          <div className="text-xs sm:text-sm text-slate-700 space-y-1 border-b border-slate-200 pb-4">
            <p className="font-bold text-slate-900">
              {isOr ? 'ସାଧାରଣ ନିର୍ଦ୍ଦେଶାବଳୀ:' : 'General Instructions:'}
            </p>
            <ul className="list-disc list-inside space-y-0.5">
              {data.generalInstructions.map((inst, i) => (
                <li key={i}>{inst}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-6">
          {(data.sections ?? []).map((sec, sIdx) => (
            <section key={sIdx} className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 border-b border-slate-300 pb-1.5">
                <h4 className="text-base font-bold text-slate-950">
                  {sec.sectionCode}: {sec.sectionTitle}
                </h4>
                <span className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  [{sec.sectionMarks} {isOr ? 'ମାର୍କ' : 'Marks'}]
                </span>
              </div>
              <p className="text-xs text-slate-600">{sec.sectionInstruction}</p>

              <div className="space-y-3.5">
                {(sec.questions ?? []).map((q, qIdx) => (
                  <div key={qIdx} className="flex items-start justify-between gap-4 text-sm">
                    <div className="space-y-1.5 flex-1">
                      <p className="text-slate-900">
                        <span className="font-bold tabular-nums mr-2">{q.qNo}</span>
                        {q.questionText}
                      </p>
                      {(q.options ?? []).length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pl-6 text-slate-700">
                          {q.options.map((opt, oIdx) => (
                            <p key={oIdx}>
                              <span className="font-semibold mr-1.5">
                                ({String.fromCharCode(65 + oIdx)})
                              </span>
                              {opt}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      [{q.marks}]
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}

// ============================================================================
// 7. TEACHER VIEW: ANSWER KEY & MARKING RUBRIC
// ============================================================================

export function K10AnswerKeyView({
  data,
  meta,
  lang,
}: {
  data: K10AnswerKeyContent;
  meta: K10Metadata;
  lang: Language;
}) {
  const isOr = lang === 'or';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 tabular-nums">
            {meta.className} · {meta.subject} · {data.totalMarks} {isOr ? 'ମାର୍କ' : 'marks'}
          </p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-950">{data.title}</h3>
          <p className="text-sm text-slate-600">{data.markingOverview}</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print print:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>{isOr ? 'ଉତ୍ତର ସୂଚୀ ପ୍ରିଣ୍ଟ' : 'Print Answer Key'}</span>
        </button>
      </div>

      <div className="space-y-3.5">
        {(data.items ?? []).map((item, idx) => (
          <article key={idx} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5">
              <div>
                <p className="text-xs text-slate-500 tabular-nums">
                  {item.qNo} · {item.questionRef}
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-900 tabular-nums whitespace-nowrap">
                {item.marks} {isOr ? 'ମାର୍କ' : item.marks === 1 ? 'mark' : 'marks'}
              </span>
            </div>

            <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-line">
              {item.modelAnswer}
            </p>

            {(item.markingPoints ?? []).length > 0 && (
              <div className="space-y-1 text-xs sm:text-sm text-slate-700">
                <p className="font-semibold text-slate-900">
                  {isOr ? 'ମାର୍କ ବିଭାଜନ:' : 'Step-wise Marking Allocation:'}
                </p>
                <ul className="space-y-0.5 pl-1">
                  {item.markingPoints.map((mp, i) => (
                    <li key={i}>· {mp}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span>
                <strong className="text-slate-800">
                  {isOr ? 'ଆଶାକୃତ ଶବ୍ଦ: ' : 'Keywords: '}
                </strong>
                {(item.expectedKeywords ?? []).join(', ')}
              </span>
              {item.commonMistakeToWatch && (
                <span>
                  <strong className="text-amber-800">
                    {isOr ? 'ସାଧାରଣ ଭୁଲ୍: ' : 'Watch for: '}
                  </strong>
                  {item.commonMistakeToWatch}
                </span>
              )}
            </div>
          </article>
        ))}
      </div>

      {(data.examinerTips ?? []).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-sm text-slate-700">
          <p className="font-bold text-slate-950">
            {isOr ? 'ମୂଲ୍ୟାଙ୍କନ ପରାମର୍ଶ' : 'Examiner Grading Tips'}
          </p>
          <ul className="space-y-1">
            {data.examinerTips.map((t, i) => (
              <li key={i}>· {t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
