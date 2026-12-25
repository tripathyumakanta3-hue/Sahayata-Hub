import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  getTlmLangMeta,
  getTlmStrings,
  getTlmTypeLabel,
  type TlmAsset,
  type TlmAudioOverviewContent,
  type TlmFlashcardsContent,
  type TlmLessonPlanContent,
  type TlmNotesContent,
  type TlmQuizContent,
  type TlmSimulationContent,
  type TlmSlidesContent,
  type TlmVideoOverviewContent,
} from '../../types/tlm';
import { ReadAloudButton } from '../ReadAloudButton';
import { TlmAssetActions } from './TlmAssetActions';
import { VideoOverviewPlayer } from './VideoOverviewPlayer';

/** Safely renders **bold** segments into React <strong> elements without raw HTML injection. */
function renderRichBoldText(text: string) {
  if (!text || !text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/** Strips inline TTS cue tags like <breath> or |mhm| for clean human-readable transcript bubbles. */
function cleanDialogueDisplay(line: string): string {
  return line
    .replace(/<(?:breath|laugh|gasp|sigh)>/gi, ' ')
    .replace(/\|([a-zA-Z\s]{1,12})\|/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

interface TlmAssetPreviewProps {
  asset: TlmAsset;
  lang: Language;
  editable?: boolean;
  onSaveEdit?: (patch: { title: string; summary: string; content: Record<string, unknown> }) => Promise<void>;
  onAssetUpdate?: (updated: TlmAsset) => void;
}

function isSafeExternalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function TlmAssetPreview({
  asset,
  lang,
  editable = false,
  onSaveEdit,
  onAssetUpdate,
}: TlmAssetPreviewProps) {
  const langMeta = getTlmLangMeta(asset.language);
  const s = getTlmStrings(asset.language);
  const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);

  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [revealedShort, setRevealedShort] = useState<Record<number, boolean>>({});
  const [shownHints, setShownHints] = useState<Record<number, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(asset.title);
  const [draftSummary, setDraftSummary] = useState(asset.summary);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setFlipped({});
    setPicks({});
    setRevealedShort({});
    setShownHints({});
    setSubmitted(false);
    setDraftTitle(asset.title);
    setDraftSummary(asset.summary);
    setEditing(false);
  }, [asset.id, asset.title, asset.summary]);

  const handleSaveTitleSummary = async () => {
    if (!onSaveEdit || !draftTitle.trim()) return;
    setSavingEdit(true);
    try {
      await onSaveEdit({
        title: draftTitle.trim(),
        summary: draftSummary.trim(),
        content: {
          ...asset.content,
          title: draftTitle.trim(),
          summary: draftSummary.trim(),
        },
      });
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const ttsLang = asset.language === 'en' ? 'en' : 'or';

  return (
    <article
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
      style={{ fontFamily: langMeta.fontCss }}
    >
      {/* Header + Always-visible PDF / PPTX / Share bar */}
      <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-800">
              <span>{typeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{asset.className}</span>
              <span aria-hidden="true">·</span>
              <span>{asset.subject}</span>
              <span aria-hidden="true">·</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900">
                {langMeta.nativeLabel}
              </span>
              {asset.status === 'published' && (
                <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white">
                  {lang === 'or' ? 'ପ୍ରକାଶିତ' : 'Published'}
                </span>
              )}
              {asset.status === 'draft' && (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
                  {lang === 'or' ? 'ଡ୍ରାଫ୍ଟ' : 'Draft'}
                </span>
              )}
            </div>

            {editing ? (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-950"
                />
                <textarea
                  rows={2}
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveTitleSummary()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    {savingEdit ? '...' : lang === 'or' ? 'ସଂରକ୍ଷଣ' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(asset.title);
                      setDraftSummary(asset.summary);
                      setEditing(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'or' ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-xl font-bold text-slate-950 leading-snug">{asset.title}</h3>
                {asset.summary && (
                  <p className="text-sm text-slate-600 leading-relaxed">{asset.summary}</p>
                )}
              </>
            )}
          </div>

          {editable && !editing && onSaveEdit && (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(asset.title);
                setDraftSummary(asset.summary);
                setEditing(true);
              }}
              className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer shrink-0"
            >
              {lang === 'or' ? 'ସମ୍ପାଦନା' : 'Edit Title'}
            </button>
          )}
        </div>

        <TlmAssetActions asset={asset} lang={lang} />
      </div>

      {/* Body Content */}
      <div className="p-5 sm:p-6 space-y-5">
        {asset.pdfUrl && isSafeExternalUrl(asset.pdfUrl) && (
          <a
            href={asset.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800"
          >
            <ExternalLink className="w-4 h-4" />
            <span>{lang === 'or' ? 'ଅଧ୍ୟାୟ PDF ଖୋଲନ୍ତୁ' : 'Open Attached Chapter PDF'}</span>
          </a>
        )}

        {asset.assetType === 'lesson_plan' && <LessonPlanBody content={asset.content as unknown as TlmLessonPlanContent} s={s} />}
        {(asset.assetType === 'notes' || asset.assetType === 'chapter_pdf') && (
          <NotesBody content={asset.content as unknown as TlmNotesContent} s={s} />
        )}
        {asset.assetType === 'slides' && (
          <SlidesBody content={asset.content as unknown as TlmSlidesContent} s={s} ttsLang={ttsLang} />
        )}
        {asset.assetType === 'flashcards' && (
          <FlashcardsBody
            content={asset.content as unknown as TlmFlashcardsContent}
            s={s}
            flipped={flipped}
            onToggle={(idx) => setFlipped((prev) => ({ ...prev, [idx]: !prev[idx] }))}
            onFlipAll={(total) => {
              const next: Record<number, boolean> = {};
              for (let i = 0; i < total; i += 1) next[i] = true;
              setFlipped(next);
            }}
            onResetAll={() => setFlipped({})}
          />
        )}
        {asset.assetType === 'quiz' && (
          <QuizBody
            content={asset.content as unknown as TlmQuizContent}
            s={s}
            picks={picks}
            revealedShort={revealedShort}
            shownHints={shownHints}
            submitted={submitted}
            onPick={(qIdx, oIdx) => setPicks((prev) => ({ ...prev, [qIdx]: oIdx }))}
            onToggleShort={(qIdx) => setRevealedShort((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))}
            onToggleHint={(qIdx) => setShownHints((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))}
            onSubmit={() => setSubmitted(true)}
            onReset={() => {
              setPicks({});
              setRevealedShort({});
              setShownHints({});
              setSubmitted(false);
            }}
          />
        )}
        {asset.assetType === 'simulation' && (
          <SimulationBody
            content={asset.content as unknown as TlmSimulationContent}
            s={s}
            assetTitle={asset.title}
          />
        )}
        {asset.assetType === 'audio_overview' && (
          <AudioBody
            asset={asset}
            content={asset.content as unknown as TlmAudioOverviewContent}
            s={s}
            ttsLang={ttsLang}
            onAssetUpdate={onAssetUpdate}
          />
        )}
        {asset.assetType === 'video_overview' && (
          <VideoOverviewPlayer
            asset={asset}
            content={asset.content as unknown as TlmVideoOverviewContent}
            ttsLang={ttsLang}
            onAssetUpdate={onAssetUpdate}
          />
        )}
      </div>
    </article>
  );
}

function LessonPlanBody({
  content,
  s,
}: {
  content: TlmLessonPlanContent;
  s: ReturnType<typeof getTlmStrings>;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
          <h4 className="text-sm font-bold text-emerald-950">{s.objectives}</h4>
          <ul className="space-y-1 text-sm text-slate-800 list-disc list-inside">
            {(content.learningObjectives ?? []).map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <h4 className="text-sm font-bold text-slate-900">{s.materials}</h4>
          <ul className="space-y-1 text-sm text-slate-800 list-disc list-inside">
            {(content.materialsNeeded ?? []).map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-emerald-900 text-white">
            <tr>
              <th className="p-3 text-left font-bold w-1/4">{s.phase}</th>
              <th className="p-3 text-left font-bold">{s.teacherAction}</th>
              <th className="p-3 text-left font-bold">{s.studentActivity}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(content.steps ?? []).map((st, idx) => (
              <tr key={idx} className="bg-white align-top">
                <td className="p-3 font-bold text-emerald-900">
                  {st.phaseTitle}
                  <div className="text-xs font-medium text-slate-500 mt-0.5">
                    {st.durationMinutes} {s.minutes}
                  </div>
                </td>
                <td className="p-3 text-slate-800 leading-relaxed">{st.teacherAction}</td>
                <td className="p-3 text-slate-800 leading-relaxed">{st.studentActivity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="rounded-xl border border-slate-200 p-4">
          <span className="font-bold text-emerald-900">{s.assessment}: </span>
          <span className="text-slate-800">{content.assessmentCheck}</span>
        </div>
        <div className="rounded-xl border border-slate-200 p-4">
          <span className="font-bold text-emerald-900">{s.homework}: </span>
          <span className="text-slate-800">{content.homeworkTask}</span>
        </div>
      </div>
    </div>
  );
}

function NotesBody({
  content,
  s,
}: {
  content: TlmNotesContent;
  s: ReturnType<typeof getTlmStrings>;
}) {
  return (
    <div className="space-y-4">
      {(content.sections ?? []).map((sec, idx) => (
        <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h4 className="text-base font-bold text-slate-950">{sec.heading}</h4>
          <ul className="space-y-1.5 text-sm text-slate-800 list-disc list-inside leading-relaxed">
            {(sec.points ?? []).map((p, pi) => (
              <li key={pi}>{renderRichBoldText(p)}</li>
            ))}
          </ul>
          {sec.example && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs sm:text-sm text-emerald-950 leading-relaxed">
              <strong className="font-bold">{s.example}: </strong>
              {renderRichBoldText(sec.example)}
            </div>
          )}
        </div>
      ))}

      {(content.keyTerms ?? []).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <h4 className="text-sm font-bold text-emerald-900">{s.keyTerms}</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
            {content.keyTerms.map((t, i) => (
              <div key={i} className="rounded-lg bg-white border border-slate-200 p-3">
                <p className="font-bold text-slate-900">{t.term}</p>
                <p className="text-slate-700 mt-0.5">{t.meaning}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {(content.recapPoints ?? []).length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1.5">
          <h4 className="text-sm font-bold text-emerald-950">{s.quickRecap}</h4>
          <ul className="space-y-1 text-sm text-emerald-950 list-disc list-inside">
            {content.recapPoints.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function SlidesBody({
  content,
  s,
  ttsLang,
}: {
  content: TlmSlidesContent;
  s: ReturnType<typeof getTlmStrings>;
  ttsLang: Language;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {(content.slides ?? []).map((sl, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-800">
                {s.slide} {sl.slideNumber ?? idx + 1}
              </span>
              <ReadAloudButton
                text={`${sl.heading}. ${(sl.bullets ?? []).join('. ')}. ${sl.speakerNotes || ''}`}
                lang={ttsLang}
              />
            </div>
            <h4 className="text-base font-bold text-slate-950">{sl.heading}</h4>
            {sl.layoutBlueprint && (
              <p className="text-[11px] font-semibold text-sky-800 uppercase tracking-wide">
                {s.layoutBlueprint}: <span className="normal-case text-slate-700 font-medium">{sl.layoutBlueprint}</span>
              </p>
            )}
            <ul className="space-y-1 text-sm text-slate-800 list-disc list-inside leading-relaxed">
              {(sl.bullets ?? []).map((b, bi) => (
                <li key={bi}>{renderRichBoldText(b)}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-slate-200 pt-2.5 text-xs text-slate-600 space-y-1">
            {sl.visualIdea && (
              <p>
                <strong className="text-slate-800">{s.visualIdea}:</strong> {sl.visualIdea}
              </p>
            )}
            {sl.speakerNotes && (
              <p>
                <strong className="text-slate-800">{s.speakerNotes}:</strong> {sl.speakerNotes}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function FlashcardsBody({
  content,
  s,
  flipped,
  onToggle,
  onFlipAll,
  onResetAll,
}: {
  content: TlmFlashcardsContent;
  s: ReturnType<typeof getTlmStrings>;
  flipped: Record<number, boolean>;
  onToggle: (idx: number) => void;
  onFlipAll: (total: number) => void;
  onResetAll: () => void;
}) {
  const cards = content.cards ?? [];
  return (
    <div className="space-y-4">
      {cards.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onFlipAll(cards.length)}
            className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            {s.flipAll}
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{s.resetDeck}</span>
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card, idx) => {
          const isBack = Boolean(flipped[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onToggle(idx)}
              aria-pressed={isBack}
              className="flip-card text-left w-full cursor-pointer focus-visible:outline-emerald-700"
            >
              <div className={`flip-card-inner ${isBack ? 'flip-card-flipped' : ''}`}>
                {/* Front Face */}
                <div className="flip-card-face rounded-2xl border-2 border-slate-200 hover:border-emerald-500 bg-white p-5 flex flex-col justify-between gap-3">
                  <div className="text-xs font-bold text-slate-500">
                    {s.card} {card.cardNumber ?? idx + 1} · {s.front}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-slate-950 leading-relaxed">
                    {card.front}
                  </p>
                  <div className="text-xs font-medium text-emerald-800">{s.tapToFlip}</div>
                </div>
                {/* Back Face */}
                <div className="flip-card-face flip-card-back rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-5 flex flex-col justify-between gap-3">
                  <div className="text-xs font-bold text-emerald-800">
                    {s.card} {card.cardNumber ?? idx + 1} · {s.back}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-emerald-950 leading-relaxed">
                    {card.back}
                  </p>
                  <div className="text-xs text-emerald-900/80">
                    {card.hint ? `${s.hint}: ${card.hint}` : s.tapToFlip}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  mcq: 'MCQ',
  true_false: 'True / False',
  assertion_reason: 'Assertion & Reason',
  short_concept: 'Concept Check',
};

function QuizBody({
  content,
  s,
  picks,
  revealedShort,
  shownHints,
  submitted,
  onPick,
  onToggleShort,
  onToggleHint,
  onSubmit,
  onReset,
}: {
  content: TlmQuizContent;
  s: ReturnType<typeof getTlmStrings>;
  picks: Record<number, number>;
  revealedShort: Record<number, boolean>;
  shownHints: Record<number, boolean>;
  submitted: boolean;
  onPick: (qIdx: number, oIdx: number) => void;
  onToggleShort: (qIdx: number) => void;
  onToggleHint: (qIdx: number) => void;
  onSubmit: () => void;
  onReset: () => void;
}) {
  const questions = content.questions ?? [];
  const scorable = questions.filter((q) => (q.options ?? []).length > 0);
  const score = scorable.reduce((acc, q) => {
    const qIdx = questions.indexOf(q);
    return picks[qIdx] === q.correctIndex ? acc + 1 : acc;
  }, 0);

  return (
    <div className="space-y-4">
      {submitted && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-base font-bold text-emerald-950 tabular-nums">
              {s.yourScore}: {score} / {scorable.length || questions.length}
            </div>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{s.resetQuiz}</span>
            </button>
          </div>
          <div className="text-xs text-emerald-900 flex flex-wrap gap-x-4 gap-y-1">
            <span className="font-bold">{s.answerKey}:</span>
            {questions.map((q, idx) => (
              <span key={idx} className="tabular-nums">
                Q{q.questionNumber ?? idx + 1}:{' '}
                <strong>
                  {(q.options ?? []).length > 0
                    ? String.fromCharCode(65 + q.correctIndex)
                    : 'Model'}
                </strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {questions.map((q, qIdx) => {
        const picked = picks[qIdx];
        const isShort = (q.options ?? []).length === 0;
        const typeLabel = QUESTION_TYPE_LABELS[q.questionType || 'mcq'] || 'MCQ';
        const diffLabel = q.difficulty ? q.difficulty.toUpperCase() : '';
        return (
          <div key={qIdx} className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
              <span>
                {s.question} {q.questionNumber ?? qIdx + 1} · {typeLabel}
                {diffLabel ? ` · ${diffLabel}` : ''}
              </span>
              {q.diagnosticHint && (
                <button
                  type="button"
                  onClick={() => onToggleHint(qIdx)}
                  className="inline-flex items-center gap-1 text-sky-800 hover:underline cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{s.diagnosticHint}</span>
                </button>
              )}
            </div>

            <h4 className="text-sm sm:text-base font-bold text-slate-950 leading-snug">
              {q.question}
            </h4>

            {shownHints[qIdx] && q.diagnosticHint && (
              <p className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-950">
                <strong>{s.diagnosticHint}: </strong>
                {q.diagnosticHint}
              </p>
            )}

            {isShort ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onToggleShort(qIdx)}
                  className="rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  {s.revealAnswer}
                </button>
                {(submitted || revealedShort[qIdx]) && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs sm:text-sm text-emerald-950 space-y-1">
                    <p>
                      <strong>{s.correctAnswer}: </strong>
                      {q.correctAnswerText || q.explanation}
                    </p>
                    {q.explanation && q.correctAnswerText && (
                      <p className="text-slate-700">{q.explanation}</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(q.options ?? []).map((opt, oIdx) => {
                  const isPicked = picked === oIdx;
                  const isRight = submitted && oIdx === q.correctIndex;
                  const isWrong = submitted && isPicked && oIdx !== q.correctIndex;
                  let cls = 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900';
                  if (isRight) cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                  else if (isWrong) cls = 'border-rose-500 bg-rose-50 text-rose-950 font-semibold';
                  else if (isPicked) cls = 'border-emerald-700 bg-emerald-50/60 text-slate-950 font-semibold';
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => onPick(qIdx, oIdx)}
                      className={`rounded-lg border px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      <span>
                        <strong className="mr-1.5">{String.fromCharCode(65 + oIdx)}.</strong>
                        {opt}
                      </span>
                      {isRight && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                      {isWrong && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {submitted && !isShort && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-700">
                <strong className="text-emerald-900">
                  {s.correctAnswer}: {String.fromCharCode(65 + q.correctIndex)}
                </strong>{' '}
                — {q.explanation}
              </div>
            )}
          </div>
        );
      })}

      {!submitted && questions.length > 0 && (
        <button
          type="button"
          onClick={onSubmit}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-sm font-bold cursor-pointer min-h-[44px]"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{s.checkScore}</span>
        </button>
      )}
    </div>
  );
}

function SimulationBody({
  content,
  s,
  assetTitle,
}: {
  content: TlmSimulationContent;
  s: ReturnType<typeof getTlmStrings>;
  assetTitle: string;
}) {
  const [expanded, setExpanded] = useState(false);

  const handleDownloadHtml = () => {
    const html = content.htmlCode || '';
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (assetTitle || 'simulation')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    a.download = `${slug || 'simulation'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
            <FlaskConical className="w-4 h-4 shrink-0" />
            <span>
              {s.learningGoal}
              {content.subjectTag ? ` · ${content.subjectTag}` : ''}
            </span>
          </div>
          <p className="text-sm text-slate-800">{content.learningGoal}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-950 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{s.expandPreview}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{s.downloadHtml}</span>
          </button>
        </div>
      </div>

      {/* Sandboxed Interactive HTML5 Simulation Viewport */}
      <div className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
        <iframe
          title={content.title || assetTitle}
          sandbox="allow-scripts"
          srcDoc={content.htmlCode || ''}
          className="w-full h-[520px] bg-white border-0 block"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
        {content.instructions && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="font-bold text-slate-900 block mb-1">{s.instructions}</span>
            <p className="text-slate-700 leading-relaxed">{content.instructions}</p>
          </div>
        )}
        {(content.variables ?? []).length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="font-bold text-slate-900 block mb-1">{s.variables}</span>
            <ul className="list-disc list-inside text-slate-700 space-y-0.5">
              {content.variables.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 p-4 flex flex-col gap-3"
          role="dialog"
          aria-modal="true"
          aria-label={content.title || assetTitle}
        >
          <div className="flex items-center justify-between gap-3 text-white">
            <h4 className="font-bold text-sm sm:text-base truncate">{content.title || assetTitle}</h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{s.downloadHtml}</span>
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{s.closePreview}</span>
              </button>
            </div>
          </div>
          <iframe
            title={`${content.title || assetTitle} full view`}
            sandbox="allow-scripts"
            srcDoc={content.htmlCode || ''}
            className="w-full flex-1 rounded-xl bg-white border-0"
          />
        </div>
      )}
    </div>
  );
}

function AudioBody({
  asset,
  content,
  s,
  ttsLang,
  onAssetUpdate,
}: {
  asset: TlmAsset;
  content: TlmAudioOverviewContent;
  s: ReturnType<typeof getTlmStrings>;
  ttsLang: Language;
  onAssetUpdate?: (updated: TlmAsset) => void;
}) {
  const { apiFetch } = useAuthRbac();
  const [synthesizing, setSynthesizing] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [localAudioPath, setLocalAudioPath] = useState<string | null>(content.audioUrl ?? null);

  useEffect(() => {
    setLocalAudioPath(content.audioUrl ?? null);
  }, [asset.id, content.audioUrl]);

  useEffect(() => {
    if (!localAudioPath) {
      setBlobUrl(null);
      return;
    }
    let revoked = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const resp = await apiFetch(localAudioPath);
        if (!resp.ok) return;
        const blob = await resp.blob();
        if (revoked) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      } catch {
        // Silent fallback to synthesize button or ReadAloudButton
      }
    })();
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [apiFetch, localAudioPath]);

  const handleSynthesize = async () => {
    setSynthesizing(true);
    setAudioError(null);
    try {
      const resp = await apiFetch('/api/tlm/audio/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.id }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        audioUrl?: string;
        asset?: TlmAsset;
        error?: string;
      };
      if (!resp.ok || !data.audioUrl) {
        throw new Error(data.error || 'Could not synthesize conversational audio.');
      }
      setLocalAudioPath(data.audioUrl);
      if (data.asset && onAssetUpdate) {
        onAssetUpdate(data.asset);
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Audio synthesis failed.');
    } finally {
      setSynthesizing(false);
    }
  };

  const fullScript = (content.dialogue ?? [])
    .map((d) => `${d.speaker}: ${cleanDialogueDisplay(d.line)}`)
    .join('. ');

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>
              {content.durationLabel || s.overview}
              {content.voicePair ? ` · ${content.voicePair}` : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={synthesizing}
              onClick={() => void handleSynthesize()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {synthesizing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{synthesizing ? s.synthesizingAudio : s.synthesizeAudio}</span>
            </button>
            <ReadAloudButton text={fullScript} lang={ttsLang} size="large" />
          </div>
        </div>

        {blobUrl && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <audio controls src={blobUrl} className="w-full sm:flex-1 h-10" />
            <a
              href={blobUrl}
              download={`${asset.id}.wav`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{s.downloadAudio}</span>
            </a>
          </div>
        )}

        {audioError && (
          <p className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {audioError}
          </p>
        )}
      </div>

      <div className="space-y-2.5">
        {(content.dialogue ?? []).map((turn, idx) => {
          const isTeacher =
            turn.role === 'teacher' || (!turn.role && idx % 2 === 0);
          return (
            <div
              key={idx}
              className={`rounded-xl border p-3.5 text-sm ${
                isTeacher
                  ? 'border-emerald-200 bg-emerald-50/50 mr-0 sm:mr-8'
                  : 'border-sky-200 bg-sky-50/50 ml-0 sm:ml-8'
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wide mb-1 text-slate-600">
                <span className={isTeacher ? 'text-emerald-900' : 'text-sky-900'}>
                  {turn.speaker || (isTeacher ? s.teacherSpeaker : s.studentSpeaker)}
                </span>
                {' · '}
                <span>{isTeacher ? s.teacherSpeaker : s.studentSpeaker}</span>
              </div>
              <p className="text-slate-800 leading-relaxed">
                {cleanDialogueDisplay(turn.line)}
              </p>
            </div>
          );
        })}
      </div>

      {(content.keyTakeaways ?? []).length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
          <h4 className="text-sm font-bold text-emerald-950">{s.takeaways}</h4>
          <ul className="space-y-1 text-sm text-emerald-950 list-disc list-inside">
            {content.keyTakeaways.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
