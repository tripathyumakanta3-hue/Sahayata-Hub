import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  HelpCircle,
  Layers,
  Loader2,
  Pause,
  Play,
  Presentation,
  Printer,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { Language, MultimediaSlideTheme, StudyKitResult } from '../../types';
import { CameraUploadBox } from '../CameraUploadBox';
import { ReadAloudButton } from '../ReadAloudButton';
import {
  formatPdfBytes,
  MAX_PDF_BYTES,
  streamPdfIntoChunks,
  validatePdfFile,
  type PdfStreamProgress,
} from '../../utils/pdfStreamIngestor';
import {
  compressFileForUpload,
  DOUBT_SOLVER_JPEG_QUALITY,
  DOUBT_SOLVER_MAX_WIDTH,
} from '../../utils/imageCompression';
import {
  containsOdiaScript,
  setActiveSpeechRate,
  speakText,
  stopSpeaking,
} from '../../utils/speech';
import { downloadPlayablePresentation } from '../../utils/learnerExports';

interface MultimediaStudyGeneratorProps {
  lang: Language;
  selectedClass: string;
  selectedSubject: string;
}

type StudioFormat = 'slides' | 'notes' | 'flashcards' | 'quiz' | 'test_questions';
type OutputLang = 'en' | 'or' | 'bilingual';

interface UploadedFileItem {
  id: string;
  name: string;
  kind: 'pdf' | 'image';
  sizeKb: number;
  dataUrl: string;
}

interface GeneratedSlidesData {
  deckTitle: string;
  subtitle: string;
  slides: Array<{
    title: string;
    bullets: string[];
    keyTakeaway: string;
    visualCue: string;
    speakerNotes: string;
    theme: MultimediaSlideTheme;
  }>;
}

interface GeneratedNotesData {
  title: string;
  chapterSummary: string;
  bulletedSummary: string[];
  keyDefinitions: Array<{ term: string; definition: string }>;
  formulasAndRules: Array<{ name: string; expression: string; usage: string }>;
  examTips: string[];
}

interface GeneratedFlashcardsData {
  deckTitle: string;
  cards: Array<{
    id: string;
    front: string;
    back: string;
    hint?: string;
    formula?: string;
  }>;
}

interface GeneratedQuizData {
  quizTitle: string;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

interface GeneratedTestQuestionsData {
  paperTitle: string;
  totalMarks: number;
  timeAllowed: string;
  oneMarkQuestions: Array<{ question: string; answer: string }>;
  twoMarkQuestions: Array<{ question: string; answer: string }>;
  fiveMarkQuestions: Array<{ question: string; answer: string; markingScheme: string }>;
}

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5] as const;

function getSlideThemeClasses(theme: MultimediaSlideTheme) {
  switch (theme) {
    case 'formula':
      return 'bg-slate-950 text-white border-slate-800';
    case 'process':
      return 'bg-emerald-950 text-white border-emerald-900';
    case 'comparison':
      return 'bg-indigo-950 text-white border-indigo-900';
    case 'summary':
      return 'bg-slate-900 text-white border-slate-800';
    default:
      return 'bg-white text-slate-950 border-slate-200';
  }
}

export function MultimediaStudyGenerator({
  lang,
  selectedClass,
  selectedSubject,
}: MultimediaStudyGeneratorProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Input Source state
  const [topic, setTopic] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showCameraBox, setShowCameraBox] = useState(false);
  const [cameraPhoto, setCameraPhoto] = useState<string | null>(null);
  const [cameraPhotoName, setCameraPhotoName] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<UploadedFileItem[]>([]);
  const [outputLang, setOutputLang] = useState<OutputLang>(lang === 'or' ? 'bilingual' : 'en');

  // Active Format & Generated Results Cache (so students can switch formats seamlessly)
  const [activeFormat, setActiveFormat] = useState<StudioFormat>('slides');
  const [generatingFormat, setGeneratingFormat] = useState<StudioFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdfProgress, setPdfProgress] = useState<PdfStreamProgress | null>(null);

  const [slidesData, setSlidesData] = useState<GeneratedSlidesData | null>(null);
  const [notesData, setNotesData] = useState<GeneratedNotesData | null>(null);
  const [flashcardsData, setFlashcardsData] = useState<GeneratedFlashcardsData | null>(null);
  const [quizData, setQuizData] = useState<GeneratedQuizData | null>(null);
  const [testPaperData, setTestPaperData] = useState<GeneratedTestQuestionsData | null>(null);

  // Slide Player State
  const [slideIdx, setSlideIdx] = useState(0);
  const [slidePlaying, setSlidePlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const slideSessionRef = useRef(0);
  const autoAdvanceRef = useRef(autoAdvance);
  const speedRef = useRef(playbackSpeed);

  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
    setActiveSpeechRate(playbackSpeed);
  }, [playbackSpeed]);

  // Flashcards interactive state
  const [fcIdx, setFcIdx] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);
  const [fcShowHint, setFcShowHint] = useState(false);
  const [masteredCardIds, setMasteredCardIds] = useState<string[]>([]);

  // Quiz interactive state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Test Questions answer key toggle
  const [showAnswerKey, setShowAnswerKey] = useState(true);

  const stopSlideNarration = useCallback(() => {
    slideSessionRef.current += 1;
    stopSpeaking();
    setSlidePlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopSlideNarration();
    };
  }, [stopSlideNarration]);

  const narrateSlide = useCallback(
    async (index: number, deck: GeneratedSlidesData) => {
      const slide = deck.slides[index];
      if (!slide) {
        setSlidePlaying(false);
        return;
      }
      const sessionId = ++slideSessionRef.current;
      setSlideIdx(index);
      setSlidePlaying(true);

      const narrationText = `${slide.title}. ${slide.speakerNotes}`;
      const speechLang: Language =
        outputLang === 'or' || containsOdiaScript(narrationText) ? 'or' : 'en';

      try {
        await new Promise<void>((resolve) => {
          const res = speakText(narrationText, speechLang, {
            playbackRate: speedRef.current,
            onEnd: () => resolve(),
            onError: () => resolve(),
          });
          if (!res.started) resolve();
        });
      } catch {
        // Fallback already handled inside speakText
      }

      if (slideSessionRef.current !== sessionId) return;

      if (autoAdvanceRef.current && index + 1 < deck.slides.length) {
        window.setTimeout(() => {
          if (slideSessionRef.current === sessionId) {
            void narrateSlide(index + 1, deck);
          }
        }, 550);
      } else {
        setSlidePlaying(false);
      }
    },
    [outputLang]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    e.target.value = '';
    if (!fileList || fileList.length === 0) return;
    setError(null);

    const added: UploadedFileItem[] = [];
    for (const file of Array.from(fileList).slice(0, 4)) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImg = file.type.startsWith('image/');
      if (!isPdf && !isImg) continue;
      if (isPdf) {
        const validation = validatePdfFile(file);
        if (!validation.ok) {
          setError(
            isOr
              ? validation.errorOr || `PDF ଫାଇଲ୍ ${formatPdfBytes(MAX_PDF_BYTES)} ରୁ କମ୍ ହେବା ଆବଶ୍ୟକ।`
              : validation.errorEn || `PDF file must be under ${formatPdfBytes(MAX_PDF_BYTES)}.`
          );
          continue;
        }
        const MAX_TEXT_WINDOW = 19000;
        let collected = 0;
        let parts: string[] = [];
        try {
          await streamPdfIntoChunks({
            file,
            chapterName: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Study PDF',
            onProgress: (prog) => setPdfProgress(prog),
            onFlushBatch: async (chunks) => {
              for (const chunk of chunks) {
                if (collected >= MAX_TEXT_WINDOW) break;
                const slice = chunk.content.slice(0, MAX_TEXT_WINDOW - collected);
                parts.push(slice);
                collected += slice.length + 2;
              }
            },
          });
          const merged = parts.join('\n\n').trim();
          parts = [];
          if (merged) {
            setPastedText((prev) =>
              (prev ? `${prev}\n\n${merged}` : merged).slice(0, MAX_TEXT_WINDOW)
            );
            if (!topic.trim()) {
              setTopic(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 120));
            }
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : isOr
              ? 'PDF ଷ୍ଟ୍ରିମିଂରେ ତ୍ରୁଟି ହେଲା।'
              : 'Could not stream the selected PDF.'
          );
        } finally {
          parts = [];
          setPdfProgress(null);
        }
        continue;
      }
      try {
        const dataUrl = await compressFileForUpload(
          file,
          DOUBT_SOLVER_MAX_WIDTH,
          DOUBT_SOLVER_JPEG_QUALITY
        );
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          kind: 'image',
          sizeKb: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)),
          dataUrl,
        });
      } catch {
        setError(isOr ? 'ଫାଇଲ୍ ପଢ଼ିବାରେ ତ୍ରୁଟି ହେଲା।' : 'Could not read the selected file.');
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 4));
    }
  };

  const hasSourceInput =
    Boolean(topic.trim()) ||
    Boolean(pastedText.trim()) ||
    attachments.length > 0 ||
    Boolean(cameraPhoto);

  const handleGenerate = async (targetFormat: StudioFormat) => {
    setActiveFormat(targetFormat);
    if (!hasSourceInput) {
      setError(
        isOr
          ? 'ଦୟାକରି ଏକ ବିଷୟ ନାମ ଲେଖନ୍ତୁ, PDF ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ପାଠ୍ୟପୁସ୍ତକ ଫଟୋ ଉଠାନ୍ତୁ।'
          : 'Please enter a topic name, upload a PDF, or snap a textbook page photo first.'
      );
      return;
    }

    stopSlideNarration();
    setGeneratingFormat(targetFormat);
    setError(null);

    const allFiles = [
      ...attachments.map((a) => ({ dataUrl: a.dataUrl, name: a.name })),
      ...(cameraPhoto ? [{ dataUrl: cameraPhoto, name: cameraPhotoName || 'textbook-page.jpg' }] : []),
    ].slice(0, 4);

    try {
      const resp = await fetch('/api/learner/study-generator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: targetFormat,
          topic: topic.trim(),
          text: pastedText.trim(),
          files: allFiles,
          grade: selectedClass,
          subject: selectedSubject,
          outputLang,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Generation failed.');

      if (targetFormat === 'slides') {
        setSlidesData(json.data as GeneratedSlidesData);
        setSlideIdx(0);
      } else if (targetFormat === 'notes') {
        setNotesData(json.data as GeneratedNotesData);
      } else if (targetFormat === 'flashcards') {
        setFlashcardsData(json.data as GeneratedFlashcardsData);
        setFcIdx(0);
        setFcFlipped(false);
        setFcShowHint(false);
        setMasteredCardIds([]);
      } else if (targetFormat === 'quiz') {
        setQuizData(json.data as GeneratedQuizData);
        setQuizAnswers({});
        setQuizSubmitted(false);
      } else if (targetFormat === 'test_questions') {
        setTestPaperData(json.data as GeneratedTestQuestionsData);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate study material.');
    } finally {
      setGeneratingFormat(null);
    }
  };

  const handleDownloadSlidesHtml = () => {
    if (!slidesData) return;
    const studyKitAdapter: StudyKitResult = {
      kitTitle: slidesData.deckTitle,
      summary: slidesData.subtitle,
      slides: slidesData.slides.map((s, idx) => ({
        slideNumber: idx + 1,
        title: s.title,
        bullets: s.bullets,
        speakerNotes: s.speakerNotes,
      })),
      quiz: [],
      audioScript: {
        title: slidesData.deckTitle,
        durationEstimate: `${Math.max(2, slidesData.slides.length)} min`,
        dialogue: slidesData.slides.map((s, idx) => ({
          speaker: `Slide ${idx + 1}`,
          line: s.speakerNotes,
        })),
      },
    };
    downloadPlayablePresentation(studyKitAdapter, lang);
  };

  const formatOptions: Array<{
    id: StudioFormat;
    labelEn: string;
    labelOr: string;
    subEn: string;
    subOr: string;
    icon: typeof Presentation;
    hasOutput: boolean;
  }> = [
    {
      id: 'slides',
      labelEn: 'Generate PPT / Slides',
      labelOr: 'PPT / ସ୍ଲାଇଡ୍ ତିଆରି',
      subEn: 'Voice-synced slides',
      subOr: 'ସ୍ୱର-ସଂଯୁକ୍ତ ସ୍ଲାଇଡ୍',
      icon: Presentation,
      hasOutput: Boolean(slidesData),
    },
    {
      id: 'notes',
      labelEn: 'Generate Revision Notes',
      labelOr: 'ସଂକ୍ଷିପ୍ତ ନୋଟ୍ସ',
      subEn: 'Summary & formulas',
      subOr: 'ସାରାଂଶ ଓ ସୂତ୍ର',
      icon: BookOpen,
      hasOutput: Boolean(notesData),
    },
    {
      id: 'flashcards',
      labelEn: 'Generate Flashcards',
      labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ',
      subEn: 'Tap-to-flip Q&A',
      subOr: 'ଫ୍ଲିପ୍ ପ୍ରଶ୍ନ-ଉତ୍ତର',
      icon: Layers,
      hasOutput: Boolean(flashcardsData),
    },
    {
      id: 'quiz',
      labelEn: 'Generate Interactive Quiz',
      labelOr: 'ଅଭ୍ୟାସ କୁଇଜ୍',
      subEn: 'MCQs & instant score',
      subOr: 'MCQ ଓ ତୁରନ୍ତ ସ୍କୋର୍',
      icon: HelpCircle,
      hasOutput: Boolean(quizData),
    },
    {
      id: 'test_questions',
      labelEn: 'Generate Test Questions',
      labelOr: 'ପରୀକ୍ଷା ପ୍ରଶ୍ନପତ୍ର',
      subEn: '1, 2 & 5-mark paper',
      subOr: '୧, ୨ ଓ ୫ ନମ୍ବର ପ୍ରଶ୍ନ',
      icon: FileText,
      hasOutput: Boolean(testPaperData),
    },
  ];

  const activeSlide = slidesData?.slides[slideIdx];
  const activeCard = flashcardsData?.cards[fcIdx];
  const quizScore = quizData
    ? quizData.questions.reduce(
        (acc, q, i) => (quizAnswers[i] === q.correctIndex ? acc + 1 : acc),
        0
      )
    : 0;

  return (
    <div className="space-y-5">
      {/* SOURCE INPUT CARD (Hidden during print of test paper) */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {selectedClass} · {selectedSubject} ·{' '}
                {isOr ? 'ଅନ୍-ଡିମାଣ୍ଡ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ ସୃଷ୍ଟିକର୍ତ୍ତା' : 'On-Demand AI Study Creator'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              {isOr ? 'ମଲ୍ଟିମିଡ଼ିଆ ଅଧ୍ୟୟନ ଜେନେରେଟର' : 'Multimedia Study Generator'}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଅଧ୍ୟାୟ PDF ଅପଲୋଡ୍ କରନ୍ତୁ, ପାଠ୍ୟପୁସ୍ତକ ଫଟୋ ଉଠାନ୍ତୁ କିମ୍ବା ବିଷୟ ନାମ ଲେଖି ନିଜ ପସନ୍ଦର ଅଧ୍ୟୟନ ଫର୍ମାଟ୍ ତିଆରି କରନ୍ତୁ।'
                : 'Upload a chapter PDF, snap a textbook page, or type a topic name — then generate Slides, Notes, Flashcards, Quiz, or a Practice Test on demand.'}
            </p>
          </div>

          {/* Output Language Toggle */}
          <div
            role="group"
            aria-label={isOr ? 'ଭାଷା ବାଛନ୍ତୁ' : 'Output Language'}
            className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 p-1 shrink-0 self-start"
          >
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'or', label: 'ଓଡ଼ିଆ' },
                { id: 'bilingual', label: isOr ? 'ଓଡ଼ିଆ + English' : 'Odia + English' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOutputLang(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                  outputLang === opt.id
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Topic Input + Quick Sample + PDF/Camera Buttons */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                isOr
                  ? 'ବିଷୟ ବା ଅଧ୍ୟାୟ ନାମ ଲେଖନ୍ତୁ (ଯଥା: ବିଦ୍ୟୁତ୍, ଆଲୋକ ପ୍ରତିଫଳନ, ଜୀବନ ପ୍ରକ୍ରିୟା)...'
                  : 'Enter topic or chapter name (e.g., Electricity, Light Reflection, Life Processes)...'
              }
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm sm:text-base text-slate-900 min-h-[48px]"
            />
            <button
              type="button"
              onClick={() =>
                setTopic(
                  selectedClass === 'Class 9'
                    ? 'Matter in Our Surroundings'
                    : 'Electricity — Ohm’s Law, Resistance & Power'
                )
              }
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[48px]"
            >
              {isOr ? 'ନମୁନା ବିଷୟ ଭରନ୍ତୁ' : 'Fill Sample Topic'}
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/*"
            multiple
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <FileUp className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `PDF (50 MB ପର୍ଯ୍ୟନ୍ତ) / ଫଟୋ`
                  : `Upload PDF (up to ${formatPdfBytes(MAX_PDF_BYTES)}) / Image`}
              </span>
            </button>

            {pdfProgress && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 tabular-nums">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  {pdfProgress.processedPages}/{pdfProgress.totalPages || '…'} ({pdfProgress.percent}%)
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCameraBox((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                showCameraBox || cameraPhoto
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>
                {cameraPhoto
                  ? isOr
                    ? 'କ୍ୟାମେରା ଫଟୋ ସଂଯୁକ୍ତ ✓'
                    : 'Textbook Photo Ready ✓'
                  : isOr
                    ? 'ବହି ପୃଷ୍ଠା ଫଟୋ ଉଠାନ୍ତୁ'
                    : 'Snap Textbook Page'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <span>{showPasteBox ? (isOr ? 'ଟେକ୍ସଟ୍ ବକ୍ସ ଲୁଚାନ୍ତୁ' : 'Hide Notes Box') : (isOr ? 'ପାଠ୍ୟ ପେଷ୍ଟ କରନ୍ତୁ' : 'Paste Chapter Text')}</span>
            </button>
          </div>

          {showCameraBox && (
            <CameraUploadBox
              lang={lang}
              value={cameraPhoto}
              fileName={cameraPhotoName}
              onChange={(d, n) => {
                setCameraPhoto(d);
                setCameraPhotoName(n || null);
              }}
              accept="image/*"
              maxImageWidth={DOUBT_SOLVER_MAX_WIDTH}
              jpegQuality={DOUBT_SOLVER_JPEG_QUALITY}
            />
          )}

          {showPasteBox && (
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={4}
              placeholder={
                isOr
                  ? 'ଅଧ୍ୟାୟର ମୁଖ୍ୟ ଅନୁଚ୍ଛେଦ ବା ନୋଟ୍ସ ଏଠାରେ ପେଷ୍ଟ କରନ୍ତୁ...'
                  : 'Paste chapter paragraphs or textbook notes here...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900"
            />
          )}

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((file) => (
                <div
                  key={file.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="max-w-[180px] truncate">{file.name}</span>
                  <span className="text-slate-500 font-mono-tabular">{file.sizeKb} KB</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== file.id))}
                    className="text-slate-500 hover:text-red-700 cursor-pointer"
                    aria-label="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5 ON-DEMAND FORMAT GENERATOR BUTTONS */}
        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <p className="text-xs font-semibold text-slate-500">
            {isOr
              ? 'ଆବଶ୍ୟକୀୟ ଅଧ୍ୟୟନ ଫର୍ମାଟ୍ ବାଛି ତୁରନ୍ତ ତିଆରି କରନ୍ତୁ:'
              : 'Choose a study format to generate on demand:'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {formatOptions.map((opt) => {
              const Icon = opt.icon;
              const isSelected = activeFormat === opt.id;
              const isLoading = generatingFormat === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={generatingFormat !== null}
                  onClick={() => {
                    if (opt.hasOutput && activeFormat !== opt.id) {
                      setActiveFormat(opt.id);
                    } else {
                      void handleGenerate(opt.id);
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 cursor-pointer min-h-[82px] disabled:opacity-60 ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-800 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50/80 hover:bg-white hover:border-emerald-300 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        isSelected ? 'text-emerald-200' : 'text-emerald-700'
                      }`}
                    />
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : opt.hasOutput ? (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-emerald-200' : 'text-emerald-600'
                        }`}
                      />
                    ) : null}
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold leading-snug">
                      {isOr ? opt.labelOr : opt.labelEn}
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        isSelected ? 'text-emerald-100' : 'text-slate-500'
                      }`}
                    >
                      {isOr ? opt.subOr : opt.subEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </section>

      {/* LOADING SKELETON FOR ACTIVE FORMAT */}
      {generatingFormat && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5 text-sm sm:text-base font-semibold text-emerald-900">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-700 shrink-0" />
            <span>
              {isOr
                ? 'ଆପଣଙ୍କ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ ପ୍ରସ୍ତୁତ ହେଉଛି...'
                : `Generating ${
                    formatOptions.find((f) => f.id === generatingFormat)?.labelEn ?? 'study material'
                  }...`}
            </span>
          </div>
          <div className="space-y-3 animate-pulse" aria-hidden="true">
            <div className="h-5 w-1/3 rounded bg-emerald-100" />
            <div className="h-28 w-full rounded-xl bg-slate-100" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-10 rounded-lg bg-slate-100" />
              <div className="h-10 rounded-lg bg-slate-100" />
              <div className="h-10 rounded-lg bg-slate-100" />
            </div>
          </div>
        </div>
      )}

      {/* OUTPUT 1: PPT / SLIDES PLAYER WITH VOICE-SYNCED NARRATION */}
      {!generatingFormat && activeFormat === 'slides' && slidesData && activeSlide && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 font-mono-tabular">
                {isOr ? 'ସ୍ଲାଇଡ୍' : 'Slide'} {slideIdx + 1} / {slidesData.slides.length} ·{' '}
                {slidesData.subtitle}
              </p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                {slidesData.deckTitle}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSlidesHtml}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ସ୍ଲାଇଡ୍ ଡାଉନଲୋଡ୍' : 'Export Slides'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerate('slides')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs sm:text-sm font-semibold text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ପୁନଃ ତିଆରି' : 'Regenerate'}</span>
              </button>
            </div>
          </div>

          {/* Slide Canvas */}
          <div
            className={`rounded-2xl border p-6 sm:p-8 min-h-[300px] flex flex-col justify-between gap-5 ${getSlideThemeClasses(
              activeSlide.theme
            )}`}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xl sm:text-2xl font-bold leading-snug">
                  {activeSlide.title}
                </h4>
                <span className="text-xs font-mono-tabular opacity-75">
                  {slideIdx + 1} / {slidesData.slides.length}
                </span>
              </div>

              <ul className="space-y-2.5 text-sm sm:text-base leading-relaxed">
                {activeSlide.bullets.map((bullet, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="font-mono-tabular font-bold opacity-75 shrink-0">
                      0{i + 1}.
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-current/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <p className="font-semibold">
                {isOr ? 'ମୁଖ୍ୟ ସୂତ୍ର / ସାରାଂଶ: ' : 'Key Takeaway: '}
                {activeSlide.keyTakeaway}
              </p>
              {activeSlide.visualCue && (
                <p className="font-mono-tabular opacity-85">{activeSlide.visualCue}</p>
              )}
            </div>
          </div>

          {/* Voice-Synced Controls */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => {
                  stopSlideNarration();
                  setSlideIdx((i) => Math.max(0, i - 1));
                }}
                className="p-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 disabled:opacity-40 cursor-pointer min-h-[42px] min-w-[42px] inline-flex items-center justify-center"
                aria-label="Previous slide"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (slidePlaying) {
                    stopSlideNarration();
                  } else {
                    void narrateSlide(slideIdx, slidesData);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                {slidePlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>
                  {slidePlaying
                    ? isOr
                      ? 'ବିରତି'
                      : 'Pause Narration'
                    : isOr
                      ? 'ସ୍ୱର ସହ ଚଲାନ୍ତୁ'
                      : 'Play Voice-Synced'}
                </span>
              </button>

              <button
                type="button"
                disabled={slideIdx + 1 >= slidesData.slides.length}
                onClick={() => {
                  stopSlideNarration();
                  setSlideIdx((i) => Math.min(slidesData.slides.length - 1, i + 1));
                }}
                className="p-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 disabled:opacity-40 cursor-pointer min-h-[42px] min-w-[42px] inline-flex items-center justify-center"
                aria-label="Next slide"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAdvance}
                  onChange={(e) => setAutoAdvance(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>{isOr ? 'ସ୍ୱୟଂଚାଳିତ ପରବର୍ତ୍ତୀ ସ୍ଲାଇଡ୍' : 'Auto-Advance'}</span>
              </label>

              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-0.5">
                {PLAYBACK_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`px-2 py-1 rounded text-xs font-semibold font-mono-tabular cursor-pointer ${
                      playbackSpeed === spd
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Speaker Notes */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>{isOr ? 'ବକ୍ତା ନୋଟ୍ସ (ଅଡିଓ ପାଠ)' : 'Voice Narration Notes'}</span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">{activeSlide.speakerNotes}</p>
          </div>
        </section>
      )}

      {/* OUTPUT 2: REVISION NOTES */}
      {!generatingFormat && activeFormat === 'notes' && notesData && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">{notesData.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedClass} · {selectedSubject} · {isOr ? 'ସଂକ୍ଷିପ୍ତ ରିଭିଜନ୍ ନୋଟ୍ସ' : 'Revision Notes'}
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2">
              <ReadAloudButton
                text={`${notesData.title}. ${notesData.chapterSummary}. ${notesData.bulletedSummary.join('. ')}`}
                lang={outputLang === 'or' ? 'or' : lang}
              />
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <Printer className="w-4 h-4" />
                <span>{isOr ? 'ପ୍ରିଣ୍ଟ / PDF' : 'Print / PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerate('notes')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs sm:text-sm font-semibold text-emerald-900 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOr ? 'ପୁନଃ ତିଆରି' : 'Regenerate'}</span>
              </button>
            </div>
          </div>

          <p className="text-sm sm:text-base text-slate-800 leading-relaxed bg-slate-50 rounded-xl p-4 border border-slate-200">
            {notesData.chapterSummary}
          </p>

          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900">
              {isOr ? 'ମୁଖ୍ୟ ପଏଣ୍ଟ ସାରାଂଶ' : 'Key Bulleted Summary'}
            </h4>
            <ul className="space-y-2 text-sm text-slate-800">
              {notesData.bulletedSummary.map((pt, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="text-emerald-700 font-bold" aria-hidden="true">•</span>
                  <span className="leading-relaxed">{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          {notesData.keyDefinitions.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <h4 className="text-sm font-bold text-slate-900">
                {isOr ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ସଂଜ୍ଞା (Key Definitions)' : 'Key Definitions'}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {notesData.keyDefinitions.map((item, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1"
                  >
                    <p className="text-sm font-bold text-emerald-900">{item.term}</p>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {item.definition}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {notesData.formulasAndRules.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <h4 className="text-sm font-bold text-slate-900">
                {isOr ? 'ସୂତ୍ର ଓ ନିୟମ (Formulas & Rules)' : 'Formulas & Core Rules'}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {notesData.formulasAndRules.map((f, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-slate-500">{f.name}</p>
                    <p className="text-sm sm:text-base font-bold font-mono text-slate-950">
                      {f.expression}
                    </p>
                    <p className="text-xs text-slate-600">{f.usage}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {notesData.examTips.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <h4 className="text-sm font-bold text-slate-900">
                {isOr ? 'ପରୀକ୍ଷା ପାଇଁ ଟିପ୍ସ' : 'Board Exam Tips'}
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {notesData.examTips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-emerald-700 font-bold" aria-hidden="true">→</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* OUTPUT 3: INTERACTIVE TAP-TO-FLIP FLASHCARDS */}
      {!generatingFormat && activeFormat === 'flashcards' && flashcardsData && activeCard && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 font-mono-tabular">
                {isOr ? 'କାର୍ଡ' : 'Card'} {fcIdx + 1} / {flashcardsData.cards.length} ·{' '}
                {masteredCardIds.length} {isOr ? 'ଆୟତ୍ତ' : 'mastered'}
              </p>
              <h3 className="text-lg font-bold text-slate-900">{flashcardsData.deckTitle}</h3>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerate('flashcards')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs sm:text-sm font-semibold text-emerald-900 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isOr ? 'ନୂଆ କାର୍ଡ' : 'Regenerate Deck'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFcFlipped((f) => !f)}
            className={`w-full text-left rounded-2xl border p-6 sm:p-8 min-h-[240px] flex flex-col justify-between gap-4 transition-colors cursor-pointer ${
              fcFlipped
                ? 'border-emerald-300 bg-emerald-50/70 text-slate-900'
                : 'border-slate-200 bg-slate-50 hover:bg-white text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>
                {fcFlipped
                  ? isOr
                    ? 'ଉତ୍ତର / ବ୍ୟାଖ୍ୟା'
                    : 'Answer / Explanation'
                  : isOr
                    ? 'ପ୍ରଶ୍ନ / ଧାରଣା'
                    : 'Question / Concept'}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-800">
                <RotateCw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଓଲଟାଇବା ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ' : 'Tap to flip'}</span>
              </span>
            </div>

            <div className="space-y-3">
              <p className="text-lg sm:text-xl font-bold leading-relaxed">
                {fcFlipped ? activeCard.back : activeCard.front}
              </p>
              {fcFlipped && activeCard.formula && (
                <p className="rounded-lg bg-white border border-emerald-200 px-3.5 py-2 font-mono text-sm font-bold text-emerald-900 inline-block">
                  {activeCard.formula}
                </p>
              )}
              {!fcFlipped && fcShowHint && activeCard.hint && (
                <p className="text-xs sm:text-sm text-emerald-800 font-medium">
                  {isOr ? 'ସଂକେତ: ' : 'Hint: '}
                  {activeCard.hint}
                </p>
              )}
            </div>

            <div className="text-xs text-slate-500">
              {masteredCardIds.includes(activeCard.id)
                ? isOr
                  ? '✓ ଆୟତ୍ତ ହୋଇଛି'
                  : '✓ Marked as mastered'
                : isOr
                  ? 'ଅଭ୍ୟାସ ଚାଲିଛି'
                  : 'In review'}
            </div>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={fcIdx === 0}
                onClick={() => {
                  setFcIdx((i) => Math.max(0, i - 1));
                  setFcFlipped(false);
                  setFcShowHint(false);
                }}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 disabled:opacity-40 cursor-pointer min-h-[44px]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{isOr ? 'ପୂର୍ବ' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={fcIdx + 1 >= flashcardsData.cards.length}
                onClick={() => {
                  setFcIdx((i) => Math.min(flashcardsData.cards.length - 1, i + 1));
                  setFcFlipped(false);
                  setFcShowHint(false);
                }}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 disabled:opacity-40 cursor-pointer min-h-[44px]"
              >
                <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {!fcFlipped && activeCard.hint && (
                <button
                  type="button"
                  onClick={() => setFcShowHint((h) => !h)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[44px]"
                >
                  {fcShowHint ? (isOr ? 'ସଂକେତ ଲୁଚାନ୍ତୁ' : 'Hide Hint') : (isOr ? 'ସଂକେତ ଦେଖନ୍ତୁ' : 'Show Hint')}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setMasteredCardIds((prev) =>
                    prev.includes(activeCard.id)
                      ? prev.filter((id) => id !== activeCard.id)
                      : [...prev, activeCard.id]
                  )
                }
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px] ${
                  masteredCardIds.includes(activeCard.id)
                    ? 'bg-emerald-800 text-white'
                    : 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {masteredCardIds.includes(activeCard.id)
                    ? isOr
                      ? 'ଆୟତ୍ତ ହୋଇଛି'
                      : 'Mastered'
                    : isOr
                      ? 'ଆୟତ୍ତ ଭାବେ ଚିହ୍ନଟ'
                      : 'Mark Mastered'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* OUTPUT 4: INTERACTIVE MCQ QUIZ */}
      {!generatingFormat && activeFormat === 'quiz' && quizData && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">{quizData.quizTitle}</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                {quizData.questions.length} {isOr ? 'ଟି ପ୍ରଶ୍ନ' : 'Questions'}
                {quizSubmitted ? ` · ${isOr ? 'ସ୍କୋର୍' : 'Score'}: ${quizScore}/${quizData.questions.length}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {quizSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizAnswers({});
                    setQuizSubmitted(false);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer min-h-[40px]"
                >
                  {isOr ? 'ପୁନଃ ଚେଷ୍ଟା' : 'Retry Quiz'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleGenerate('quiz')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs sm:text-sm font-semibold text-emerald-900 cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOr ? 'ନୂଆ କୁଇଜ୍' : 'New Quiz'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {quizData.questions.map((q, qIdx) => {
              const selected = quizAnswers[qIdx];
              const isCorrect = selected === q.correctIndex;
              return (
                <div
                  key={qIdx}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                >
                  <p className="text-sm sm:text-base font-bold text-slate-900">
                    <span className="font-mono-tabular text-emerald-800 mr-1.5">Q{qIdx + 1}.</span>
                    {q.question}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => {
                      const chosen = selected === oIdx;
                      let stateStyle = 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400';
                      if (quizSubmitted) {
                        if (oIdx === q.correctIndex) {
                          stateStyle = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                        } else if (chosen && oIdx !== q.correctIndex) {
                          stateStyle = 'border-red-400 bg-red-50 text-red-900';
                        }
                      } else if (chosen) {
                        stateStyle = 'border-emerald-700 bg-emerald-800 text-white font-semibold';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer min-h-[44px] ${stateStyle}`}
                        >
                          <span className="font-mono-tabular mr-2 opacity-75">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {quizSubmitted && (
                    <div
                      className={`rounded-lg p-3 text-xs sm:text-sm flex items-start gap-2 ${
                        isCorrect
                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                          : 'bg-amber-50 text-amber-950 border border-amber-200'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <span>{q.explanation}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!quizSubmitted && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={Object.keys(quizAnswers).length === 0}
                onClick={() => setQuizSubmitted(true)}
                className="px-6 py-3 rounded-xl bg-emerald-800 text-white text-sm sm:text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[48px]"
              >
                {isOr ? 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ' : 'Submit & Check Score'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* OUTPUT 5: PRINTABLE EXAM-STYLE TEST QUESTIONS (1m, 2m, 5m) */}
      {!generatingFormat && activeFormat === 'test_questions' && testPaperData && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {selectedClass} · {selectedSubject} · {testPaperData.timeAllowed} ·{' '}
                <span className="font-mono-tabular">
                  {isOr ? 'ମୋଟ ନମ୍ବର:' : 'Max Marks:'} {testPaperData.totalMarks}
                </span>
              </p>
              <h3 className="text-xl font-bold text-slate-950 mt-1">{testPaperData.paperTitle}</h3>
            </div>

            <div className="no-print print:hidden flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAnswerKey((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                {showAnswerKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>
                  {showAnswerKey
                    ? isOr
                      ? 'ଉତ୍ତର ସୂଚୀ ଲୁଚାନ୍ତୁ'
                      : 'Hide Answer Key'
                    : isOr
                      ? 'ଉତ୍ତର ସୂଚୀ ଦେଖନ୍ତୁ'
                      : 'Show Answer Key'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 text-white hover:bg-emerald-900 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <Printer className="w-4 h-4" />
                <span>{isOr ? 'ପ୍ରଶ୍ନପତ୍ର ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Practice Paper'}</span>
              </button>
            </div>
          </div>

          {/* Section A: 1-Mark Questions */}
          <div className="space-y-3">
            <h4 className="text-sm sm:text-base font-bold text-slate-900">
              {isOr
                ? 'ବିଭାଗ-କ: ଅତି ସଂକ୍ଷିପ୍ତ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ (ପ୍ରତ୍ୟେକ ୧ ନମ୍ବର)'
                : 'Section A: Very Short Answer Questions (1 Mark Each)'}
            </h4>
            <ol className="space-y-3 list-decimal list-inside text-sm sm:text-base text-slate-900">
              {testPaperData.oneMarkQuestions.map((item, idx) => (
                <li key={idx} className="space-y-1">
                  <span className="font-medium">{item.question}</span>
                  {showAnswerKey && (
                    <p className="ml-5 text-xs sm:text-sm text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2">
                      <span className="font-semibold">{isOr ? 'ଉତ୍ତର: ' : 'Answer: '}</span>
                      {item.answer}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>

          {/* Section B: 2-Mark Questions */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            <h4 className="text-sm sm:text-base font-bold text-slate-900">
              {isOr
                ? 'ବିଭାଗ-ଖ: ସଂକ୍ଷିପ୍ତ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ (ପ୍ରତ୍ୟେକ ୨ ନମ୍ବର)'
                : 'Section B: Short Answer Questions (2 Marks Each)'}
            </h4>
            <ol className="space-y-3 list-decimal list-inside text-sm sm:text-base text-slate-900">
              {testPaperData.twoMarkQuestions.map((item, idx) => (
                <li key={idx} className="space-y-1.5">
                  <span className="font-medium">{item.question}</span>
                  {showAnswerKey && (
                    <p className="ml-5 text-xs sm:text-sm text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2 whitespace-pre-wrap">
                      <span className="font-semibold">{isOr ? 'ଆଦର୍ଶ ଉତ୍ତର: ' : 'Model Answer: '}</span>
                      {item.answer}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>

          {/* Section C: 5-Mark Questions */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            <h4 className="text-sm sm:text-base font-bold text-slate-900">
              {isOr
                ? 'ବିଭାଗ-ଗ: ଦୀର୍ଘ ଉତ୍ତରମୂଳକ ପ୍ରଶ୍ନ (ପ୍ରତ୍ୟେକ ୫ ନମ୍ବର)'
                : 'Section C: Long Answer Questions (5 Marks Each)'}
            </h4>
            <ol className="space-y-4 list-decimal list-inside text-sm sm:text-base text-slate-900">
              {testPaperData.fiveMarkQuestions.map((item, idx) => (
                <li key={idx} className="space-y-1.5">
                  <span className="font-medium">{item.question}</span>
                  {showAnswerKey && (
                    <div className="ml-5 text-xs sm:text-sm text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 space-y-1.5 whitespace-pre-wrap">
                      <p>
                        <span className="font-semibold">{isOr ? 'ଆଦର୍ଶ ଉତ୍ତର: ' : 'Model Answer: '}</span>
                        {item.answer}
                      </p>
                      <p className="text-xs text-slate-600 font-medium">
                        {isOr ? 'ମାର୍କିଂ ଯୋଜନା: ' : 'Marking Scheme: '}
                        {item.markingScheme}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </div>
  );
}
