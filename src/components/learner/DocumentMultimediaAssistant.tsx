import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Presentation,
  Headphones,
  BookOpenCheck,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  X,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Clock,
  FileCode2,
} from 'lucide-react';
import type {
  Language,
  MultimediaOutputLanguage,
  MultimediaSlideTheme,
  MultimediaStudyPack,
  StudyKitResult,
} from '../../types';
import {
  compressFileForUpload,
  MAX_UPLOAD_IMAGE_WIDTH,
  UPLOAD_JPEG_QUALITY,
} from '../../utils/imageCompression';
import {
  setActiveSpeechRate,
  speakText,
  stopSpeaking,
  containsOdiaScript,
} from '../../utils/speech';
import { downloadPlayablePresentation } from '../../utils/learnerExports';
import { ReadAloudButton } from '../ReadAloudButton';

interface DocumentMultimediaAssistantProps {
  lang: Language;
  selectedClass?: string;
  selectedSubject?: string;
}

interface UploadedAttachment {
  id: string;
  name: string;
  kind: 'pdf' | 'image';
  sizeKb: number;
  dataUrl: string;
}

const STORAGE_KEY_SAVED_PACKS = 'sahayata_multimedia_study_packs_v1';
const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5] as const;

const SAMPLE_CLASS10_CHAPTER = `Class 10 Science — Chapter: Electricity (BSE Odisha / NCERT)

1. Electric Current and Circuit:
Electric current (I) is the rate of flow of electric charge (Q) through a conductor cross-section in time (t).
Formula: I = Q / t. SI unit of electric current is Ampere (A). 1 Ampere = 1 Coulomb / 1 second.
Electric current is measured using an Ammeter connected in series in a circuit.

2. Electric Potential Difference (Voltage):
Potential difference (V) between two points in a current-carrying circuit is the work done (W) to move a unit charge (Q) from one point to the other.
Formula: V = W / Q. SI unit is Volt (V). 1 Volt = 1 Joule / 1 Coulomb.
Measured by a Voltmeter connected in parallel across the two points.

3. Ohm's Law & Resistance:
At constant temperature, the electric current flowing through a metallic conductor is directly proportional to the potential difference across its ends.
Formula: V = I * R, where R is Resistance (SI unit: Ohm, Ω).
Resistance depends on length (l), cross-sectional area (A), nature of material (resistivity ρ), and temperature:
Formula: R = ρ * (l / A).

4. Resistors in Series & Parallel:
- Series combination: Same current flows through each resistor. Equivalent resistance Rs = R1 + R2 + R3.
- Parallel combination: Same voltage across each branch. 1/Rp = 1/R1 + 1/R2 + 1/R3. Household circuits use parallel connections so each appliance works independently at 220V.

5. Heating Effect of Electric Current (Joule's Law) & Power:
Heat produced in a resistor: H = I² * R * t. Used in electric iron, toaster, electric kettle, and fuse wire.
Electric Power: P = V * I = I² * R = V² / R (SI unit: Watt, W).
Commercial unit of electrical energy: 1 kWh (1 unit) = 3.6 × 10⁶ Joules.`;

function getSlideThemeStyles(theme: MultimediaSlideTheme): {
  canvas: string;
  accentText: string;
  cueBox: string;
  bulletIndex: string;
  footerBar: string;
  labelEn: string;
  labelOr: string;
} {
  switch (theme) {
    case 'formula':
      return {
        canvas: 'bg-slate-950 text-white border-slate-800',
        accentText: 'text-amber-300',
        cueBox: 'bg-slate-900 border border-amber-400/40 text-amber-200',
        bulletIndex: 'bg-amber-400/20 text-amber-200',
        footerBar: 'bg-slate-900/90 border-t border-slate-800 text-slate-200',
        labelEn: 'Formula & Law',
        labelOr: 'ସୂତ୍ର ଓ ନିୟମ',
      };
    case 'process':
      return {
        canvas: 'bg-emerald-950 text-white border-emerald-900',
        accentText: 'text-emerald-300',
        cueBox: 'bg-emerald-900/70 border border-emerald-400/30 text-emerald-100',
        bulletIndex: 'bg-emerald-400/20 text-emerald-200',
        footerBar: 'bg-emerald-900/70 border-t border-emerald-800 text-emerald-100',
        labelEn: 'Step-by-Step Process',
        labelOr: 'କ୍ରମିକ ପ୍ରକ୍ରିୟା',
      };
    case 'comparison':
      return {
        canvas: 'bg-indigo-950 text-white border-indigo-900',
        accentText: 'text-sky-300',
        cueBox: 'bg-indigo-900/70 border border-sky-400/30 text-sky-100',
        bulletIndex: 'bg-sky-400/20 text-sky-200',
        footerBar: 'bg-indigo-900/70 border-t border-indigo-800 text-indigo-100',
        labelEn: 'Key Comparison',
        labelOr: 'ତୁଳନାତ୍ମକ ବିଶ୍ଳେଷଣ',
      };
    case 'summary':
      return {
        canvas: 'bg-slate-900 text-white border-slate-800',
        accentText: 'text-emerald-300',
        cueBox: 'bg-emerald-950/80 border border-emerald-500/35 text-emerald-100',
        bulletIndex: 'bg-emerald-500/20 text-emerald-200',
        footerBar: 'bg-slate-950/90 border-t border-slate-800 text-slate-200',
        labelEn: 'Exam Recap',
        labelOr: 'ପରୀକ୍ଷା ସାରାଂଶ',
      };
    default:
      return {
        canvas: 'bg-white text-slate-950 border-slate-200',
        accentText: 'text-emerald-800',
        cueBox: 'bg-slate-50 border border-slate-200 text-slate-900',
        bulletIndex: 'bg-emerald-100 text-emerald-900',
        footerBar: 'bg-slate-50 border-t border-slate-200 text-slate-700',
        labelEn: 'Core Concept',
        labelOr: 'ମୁଖ୍ୟ ଧାରଣା',
      };
  }
}

export function DocumentMultimediaAssistant({
  lang,
  selectedClass,
  selectedSubject,
}: DocumentMultimediaAssistantProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slideStageRef = useRef<HTMLDivElement | null>(null);

  // Upload & options state
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [rawText, setRawText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [outputLanguage, setOutputLanguage] = useState<MultimediaOutputLanguage>(
    lang === 'or' ? 'or' : 'bilingual'
  );
  const [classLevel, setClassLevel] = useState<'Class 9' | 'Class 10'>(
    selectedClass === 'Class 9' ? 'Class 9' : 'Class 10'
  );
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Study pack result & recent history
  const [pack, setPack] = useState<MultimediaStudyPack | null>(null);
  const [savedPacks, setSavedPacks] = useState<MultimediaStudyPack[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SAVED_PACKS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  });
  const [activeView, setActiveView] = useState<'slides' | 'audio' | 'notes'>('slides');

  // Shared TTS playback speed
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const playbackSpeedRef = useRef<number>(1);
  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    setActiveSpeechRate(playbackSpeed);
  }, [playbackSpeed]);

  // Slide Presentation Player state
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [slidePlaying, setSlidePlaying] = useState(false);
  const [slideVoiceLoading, setSlideVoiceLoading] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [advancingNext, setAdvancingNext] = useState(false);
  const [showSpeakerNotes, setShowSpeakerNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const autoAdvanceRef = useRef(autoAdvance);
  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);
  const slideSessionRef = useRef(0);
  const advanceTimerRef = useRef<number | null>(null);

  // Interactive Audio Overview state
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [activeAudioIdx, setActiveAudioIdx] = useState<number>(0);
  const audioSessionRef = useRef(0);

  // Sync Class 9/10 if student switches global class selector
  useEffect(() => {
    if (selectedClass === 'Class 9' || selectedClass === 'Class 10') {
      setClassLevel(selectedClass);
    }
  }, [selectedClass]);

  const stopAllPlayback = useCallback(() => {
    slideSessionRef.current += 1;
    audioSessionRef.current += 1;
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    stopSpeaking();
    setSlidePlaying(false);
    setSlideVoiceLoading(false);
    setAdvancingNext(false);
    setAudioPlaying(false);
    setAudioLoading(false);
  }, []);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      stopAllPlayback();
    };
  }, [stopAllPlayback]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const persistPack = (nextPack: MultimediaStudyPack) => {
    setSavedPacks((prev) => {
      const updated = [nextPack, ...prev.filter((p) => p.id !== nextPack.id)].slice(0, 5);
      try {
        localStorage.setItem(STORAGE_KEY_SAVED_PACKS, JSON.stringify(updated));
      } catch {
        // ignore storage quota limits
      }
      return updated;
    });
  };

  // Handle incoming PDFs / multiple textbook page images
  const ingestFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);

    const nextItems: UploadedAttachment[] = [];
    const remainingSlots = Math.max(0, 6 - attachments.length);
    if (remainingSlots === 0) {
      setError(
        isOr
          ? 'ସର୍ବାଧିକ ୬ଟି ଫାଇଲ୍ ଅପଲୋଡ୍ କରିପାରିବେ। ନୂଆ ଯୋଡ଼ିବାକୁ ପୁରୁଣା ଫାଇଲ୍ ହଟାନ୍ତୁ।'
          : 'You can attach up to 6 files (PDFs or textbook page images) at once.'
      );
      return;
    }

    for (const file of files.slice(0, remainingSlots)) {
      if (file.size > 16 * 1024 * 1024) {
        setError(
          isOr
            ? `"${file.name}" 16 MB ରୁ ବଡ଼ ଅଛି। ଦୟାକରି ଛୋଟ ଫାଇଲ୍ ବାଛନ୍ତୁ।`
            : `"${file.name}" exceeds the 16 MB limit. Please pick a smaller file.`
        );
        continue;
      }

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Could not read PDF'));
          reader.onerror = () => reject(new Error('Could not read PDF'));
          reader.readAsDataURL(file);
        }).catch(() => '');

        if (dataUrl) {
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: 'pdf',
            sizeKb: Math.max(1, Math.round(file.size / 1024)),
            dataUrl,
          });
        }
      } else if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressFileForUpload(
            file,
            MAX_UPLOAD_IMAGE_WIDTH,
            UPLOAD_JPEG_QUALITY
          );
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: 'image',
            sizeKb: Math.max(1, Math.round((compressed.length * 3) / 4 / 1024)),
            dataUrl: compressed,
          });
        } catch {
          setError(
            isOr
              ? `"${file.name}" ଫଟୋ ପ୍ରକ୍ରିୟାକରଣ ହୋଇପାରିଲା ନାହିଁ।`
              : `Could not process image "${file.name}".`
          );
        }
      } else if (
        file.type === 'text/plain' ||
        file.name.toLowerCase().endsWith('.txt') ||
        file.name.toLowerCase().endsWith('.md')
      ) {
        try {
          const text = await file.text();
          setRawText((prev) => (prev ? `${prev}\n\n${text}` : text));
          setShowPasteBox(true);
        } catch {
          // ignore
        }
      } else {
        setError(
          isOr
            ? 'କେବଳ PDF, JPG, PNG କିମ୍ବା WebP ଫାଇଲ୍ ସମର୍ଥିତ।'
            : 'Only PDF documents and textbook page images (JPG, PNG, WebP) are supported.'
        );
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems].slice(0, 6));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void ingestFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void ingestFiles(e.dataTransfer.files);
    }
  };

  const handleLoadSampleChapter = () => {
    stopAllPlayback();
    setAttachments([]);
    setRawText(SAMPLE_CLASS10_CHAPTER);
    setShowPasteBox(true);
    setClassLevel('Class 10');
    setError(null);
  };

  const handleProcessDocument = async () => {
    if (attachments.length === 0 && !rawText.trim()) return;
    stopAllPlayback();
    setProcessing(true);
    setError(null);

    try {
      const resp = await fetch('/api/learner/multimedia-study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachments: attachments.map((a) => ({ name: a.name, dataUrl: a.dataUrl })),
          rawText: rawText.trim(),
          outputLanguage,
          classLevel,
          subjectHint: selectedSubject || '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not process uploaded study material.');
      }
      const nextPack: MultimediaStudyPack = {
        ...(data as MultimediaStudyPack),
        id: `mpack-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setPack(nextPack);
      persistPack(nextPack);
      setCurrentSlideIdx(0);
      setActiveAudioIdx(0);
      setActiveView('slides');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ବିଶ୍ଳେଷଣ ବିଫଳ ହେଲା।'
          : 'Failed to process document.'
      );
    } finally {
      setProcessing(false);
    }
  };

  // ============================================================================
  // VISUAL SLIDE PLAYER WITH SYNCHRONIZED VOICE NARRATION + AUTO-ADVANCE
  // ============================================================================
  const resolveSpeechLang = (text: string, hint?: 'or' | 'en'): Language => {
    if (containsOdiaScript(text)) return 'or';
    if (hint) return hint;
    if (pack?.outputLanguage === 'or') return 'or';
    return 'en';
  };

  const speakSlideAt = useCallback(
    (slideIndex: number, studyPack: MultimediaStudyPack) => {
      const slides = studyPack.slides;
      if (slideIndex < 0 || slideIndex >= slides.length) {
        stopAllPlayback();
        return;
      }

      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }

      const mySession = ++slideSessionRef.current;
      audioSessionRef.current += 1;
      setAudioPlaying(false);
      setAudioLoading(false);

      setCurrentSlideIdx(slideIndex);
      setSlidePlaying(true);
      setAdvancingNext(false);

      const slide = slides[slideIndex];
      const narrationText =
        slide.speakerNotes.trim() ||
        `${slide.title}. ${slide.bullets.join('. ')}. ${slide.keyTakeaway}`;
      const speechLang = resolveSpeechLang(narrationText);

      speakText(narrationText, speechLang, {
        playbackRate: playbackSpeedRef.current,
        onLoading: () => {
          if (slideSessionRef.current !== mySession) return;
          setSlideVoiceLoading(true);
        },
        onStart: () => {
          if (slideSessionRef.current !== mySession) return;
          setSlideVoiceLoading(false);
          setSlidePlaying(true);
        },
        onEnd: () => {
          if (slideSessionRef.current !== mySession) return;
          setSlideVoiceLoading(false);
          if (autoAdvanceRef.current && slideIndex + 1 < slides.length) {
            setAdvancingNext(true);
            advanceTimerRef.current = window.setTimeout(() => {
              if (slideSessionRef.current !== mySession) return;
              setAdvancingNext(false);
              speakSlideAt(slideIndex + 1, studyPack);
            }, 950);
          } else {
            setSlidePlaying(false);
            setAdvancingNext(false);
          }
        },
        onError: () => {
          if (slideSessionRef.current !== mySession) return;
          setSlideVoiceLoading(false);
          setSlidePlaying(false);
          setAdvancingNext(false);
        },
      });
    },
    [stopAllPlayback]
  );

  const handleToggleSlidePlay = () => {
    if (!pack || pack.slides.length === 0) return;
    if (slidePlaying || slideVoiceLoading || advancingNext) {
      stopAllPlayback();
    } else {
      speakSlideAt(currentSlideIdx, pack);
    }
  };

  const handleJumpToSlide = (nextIdx: number) => {
    if (!pack) return;
    const clamped = Math.max(0, Math.min(pack.slides.length - 1, nextIdx));
    if (slidePlaying || slideVoiceLoading || advancingNext) {
      speakSlideAt(clamped, pack);
    } else {
      setCurrentSlideIdx(clamped);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && slideStageRef.current) {
        await slideStageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  const handleExportHtmlDeck = () => {
    if (!pack) return;
    const compatKit: StudyKitResult = {
      kitTitle: pack.title,
      summary: pack.chapterSummary,
      slides: pack.slides.map((s) => ({
        slideNumber: s.slideNumber,
        title: s.title,
        bullets: s.bullets,
        speakerNotes: s.speakerNotes,
      })),
      quiz: [],
      audioScript: {
        title: pack.audioOverview.title,
        durationEstimate: pack.audioOverview.durationEstimate,
        dialogue: pack.audioOverview.segments.map((seg) => ({
          speaker: seg.speaker,
          line: seg.text,
        })),
      },
    };
    downloadPlayablePresentation(compatKit, lang);
  };

  // ============================================================================
  // INTERACTIVE AUDIO OVERVIEW PLAYER (SEQUENTIAL CONVERSATIONAL TTS)
  // ============================================================================
  const playAudioSegmentAt = useCallback(
    (segIndex: number, studyPack: MultimediaStudyPack) => {
      const segments = studyPack.audioOverview.segments;
      if (segIndex < 0 || segIndex >= segments.length) {
        stopAllPlayback();
        return;
      }

      const mySession = ++audioSessionRef.current;
      slideSessionRef.current += 1;
      setSlidePlaying(false);
      setSlideVoiceLoading(false);
      setAdvancingNext(false);

      setActiveAudioIdx(segIndex);
      setAudioPlaying(true);

      const seg = segments[segIndex];
      const speechLang = resolveSpeechLang(seg.text, seg.langHint);

      speakText(seg.text, speechLang, {
        playbackRate: playbackSpeedRef.current,
        onLoading: () => {
          if (audioSessionRef.current !== mySession) return;
          setAudioLoading(true);
        },
        onStart: () => {
          if (audioSessionRef.current !== mySession) return;
          setAudioLoading(false);
          setAudioPlaying(true);
        },
        onEnd: () => {
          if (audioSessionRef.current !== mySession) return;
          setAudioLoading(false);
          if (segIndex + 1 < segments.length) {
            advanceTimerRef.current = window.setTimeout(() => {
              if (audioSessionRef.current !== mySession) return;
              playAudioSegmentAt(segIndex + 1, studyPack);
            }, 420);
          } else {
            setAudioPlaying(false);
          }
        },
        onError: () => {
          if (audioSessionRef.current !== mySession) return;
          setAudioLoading(false);
          setAudioPlaying(false);
        },
      });
    },
    [stopAllPlayback]
  );

  const handleToggleAudioOverview = () => {
    if (!pack || pack.audioOverview.segments.length === 0) return;
    if (audioPlaying || audioLoading) {
      stopAllPlayback();
    } else {
      playAudioSegmentAt(activeAudioIdx, pack);
    }
  };

  const handleSpeedChange = (nextRate: number) => {
    setPlaybackSpeed(nextRate);
    playbackSpeedRef.current = nextRate;
    setActiveSpeechRate(nextRate);
    // Restart current Web Speech segment smoothly at new speed if currently playing
    if (pack && slidePlaying && !slideVoiceLoading) {
      speakSlideAt(currentSlideIdx, pack);
    } else if (pack && audioPlaying && !audioLoading) {
      playAudioSegmentAt(activeAudioIdx, pack);
    }
  };

  const handleDownloadNotesMarkdown = () => {
    if (!pack) return;
    const lines = [
      `# ${pack.title}`,
      `${pack.classLevel} · ${pack.subject} · ~${pack.estimatedStudyMinutes} min study`,
      '',
      '## Chapter Summary',
      pack.chapterSummary,
      '',
      '## Key Concepts',
      ...pack.keyConcepts.flatMap((c) => [
        `### ${c.title}`,
        c.explanation,
        `Example: ${c.realLifeExample}`,
        '',
      ]),
      '## Formulas & Laws',
      ...pack.formulas.flatMap((f) => [
        `- **${f.name}**: \`${f.expression}\` (${f.variables}) — ${f.usageNote}`,
      ]),
      '',
      '## Key Definitions',
      ...pack.definitions.map((d) => `- **${d.term}**: ${d.definition} *(Hint: ${d.memoryHint})*`),
      '',
      '## Slide Deck Outline',
      ...pack.slides.flatMap((s) => [
        `### Slide ${s.slideNumber}: ${s.title}`,
        ...s.bullets.map((b) => `- ${b}`),
        `Speaker Notes: ${s.speakerNotes}`,
        '',
      ]),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'multimedia-study-pack'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activeSlide = pack?.slides[currentSlideIdx] ?? null;
  const activeSlideTheme = activeSlide ? getSlideThemeStyles(activeSlide.layoutTheme) : null;
  const activeAudioSeg = pack?.audioOverview.segments[activeAudioIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* 1. DOCUMENT UPLOAD STUDIO */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
              {isOr
                ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ରୁ ଅଡିଓ ଓ ସ୍ଲାଇଡ୍ ଅଧ୍ୟୟନ ସହାୟକ'
                : 'Document to Multimedia Study Assistant'}
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              {isOr
                ? 'ବହୁ-ପୃଷ୍ଠା PDF କିମ୍ବା ପାଠ୍ୟପୁସ୍ତକ ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ — ନବମ ଓ ଦଶମ ଶ୍ରେଣୀ ପାଇଁ ମୁଖ୍ୟ ଧାରଣା, ସୂତ୍ର, ଶିକ୍ଷକ-ଶୈଳୀ ଅଡିଓ ସାରାଂଶ ଏବଂ ସ୍ୱର ସହ ସ୍ୱୟଂଚାଳିତ ଚାଲୁଥିବା ୫-୮ଟି ଭିଜୁଆଲ୍ ସ୍ଲାଇଡ୍ ତିଆରି ହେବ।'
                : 'Upload multi-page PDFs or textbook page images to extract Class 9 & 10 concepts, formulas, a conversational tutor audio overview, and an auto-advancing 5–8 slide visual presentation.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadSampleChapter}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] self-start"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ନମୁନା ଦଶମ ବିଜ୍ଞାନ ଅଧ୍ୟାୟ' : 'Load Sample Class 10 Chapter'}</span>
          </button>
        </div>

        {/* Language Toggle + Class 9/10 Selector Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              {isOr ? 'ଆଉଟପୁଟ୍ ଭାଷା ବାଛନ୍ତୁ (Output Language)' : 'Output Language Mode'}
            </label>
            <div
              role="radiogroup"
              aria-label={isOr ? 'ଆଉଟପୁଟ୍ ଭାଷା' : 'Output Language'}
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              {(
                [
                  { id: 'or', labelEn: 'Odia (ଓଡ଼ିଆ)', labelOr: 'ଓଡ଼ିଆ (Odia)' },
                  { id: 'en', labelEn: 'English', labelOr: 'ଇଂରାଜୀ (English)' },
                  { id: 'bilingual', labelEn: 'Bilingual', labelOr: 'ଦ୍ୱିଭାଷୀ (Bilingual)' },
                ] as const
              ).map((opt) => {
                const active = outputLanguage === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setOutputLanguage(opt.id)}
                    className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[42px] ${
                      active
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-slate-950'
                    }`}
                  >
                    {isOr ? opt.labelOr : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              {isOr ? 'ଲକ୍ଷ୍ୟ ଶ୍ରେଣୀ (Class Level)' : 'Tailored Syllabus Level'}
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(['Class 9', 'Class 10'] as const).map((cls) => {
                const active = classLevel === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setClassLevel(cls)}
                    className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[42px] ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-slate-950'
                    }`}
                  >
                    {cls === 'Class 9'
                      ? isOr
                        ? 'ନବମ ଶ୍ରେଣୀ (Class 9)'
                        : 'Class 9'
                      : isOr
                      ? 'ଦଶମ ଶ୍ରେଣୀ (Class 10)'
                      : 'Class 10'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Hidden multi-file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,image/*,.txt,.md"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Drag & Drop Multi-Page PDF / Textbook Image Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            isDragging
              ? 'border-emerald-600 bg-emerald-50/70'
              : 'border-slate-300 bg-slate-50/80 hover:border-emerald-500'
          }`}
        >
          <div className="max-w-lg mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-emerald-800 inline-flex items-center justify-center shadow-2xs">
              <FileUp className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-bold text-slate-950">
                {isOr
                  ? 'ବହୁ-ପୃଷ୍ଠା PDF କିମ୍ବା ପାଠ୍ୟପୁସ୍ତକ ପୃଷ୍ଠାର ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ'
                  : 'Drop multi-page PDFs or textbook page photos here'}
              </p>
              <p className="text-xs sm:text-sm text-slate-500">
                {isOr
                  ? 'ସର୍ବାଧିକ ୬ଟି ଫାଇଲ୍ (PDF, JPG, PNG · ପ୍ରତି ଫାଇଲ୍ ୧୬ MB ପର୍ଯ୍ୟନ୍ତ)'
                  : 'Up to 6 files (PDF, JPG, PNG, WebP · up to 16 MB each) · Supports multi-page chapters'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm font-bold hover:bg-slate-800 cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                <FileUp className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'PDF / ଫଟୋ ବାଛନ୍ତୁ' : 'Choose PDF or Page Images'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                <FileCode2 className="w-4 h-4 shrink-0" />
                <span>
                  {showPasteBox
                    ? isOr
                      ? 'ଟେକ୍ସଟ୍ ବକ୍ସ ଲୁଚାନ୍ତୁ'
                      : 'Hide Text Input'
                    : isOr
                    ? 'କିମ୍ବା ପାଠ୍ୟ ପେଷ୍ଟ୍ କରନ୍ତୁ'
                    : 'Or Paste Chapter Text'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Uploaded Attachments Strip */}
        {attachments.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span className="font-mono-tabular">
                {isOr
                  ? `ଅପଲୋଡ୍ ହୋଇଥିବା ଫାଇଲ୍: ${attachments.length} / 6`
                  : `Attached study files: ${attachments.length} / 6`}
              </span>
              <button
                type="button"
                onClick={() => setAttachments([])}
                className="text-red-700 hover:underline font-bold cursor-pointer"
              >
                {isOr ? 'ସବୁ ହଟାନ୍ତୁ' : 'Clear all'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {att.kind === 'image' ? (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                      />
                    ) : (
                      <span className="w-11 h-11 rounded-lg bg-white border border-emerald-200 text-emerald-800 inline-flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{att.name}</p>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        {att.kind === 'pdf' ? 'PDF' : 'Image'} · {att.sizeKb} KB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Optional Paste Text Area */}
        {showPasteBox && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              {isOr ? 'ଅଧ୍ୟାୟ ପାଠ୍ୟ / ଅତିରିକ୍ତ ନୋଟ୍ସ' : 'Chapter Text / Additional Study Notes'}
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                isOr
                  ? 'ଏଠାରେ ନବମ କିମ୍ବା ଦଶମ ଶ୍ରେଣୀର ଅଧ୍ୟାୟ ପାଠ୍ୟ ପେଷ୍ଟ୍ କରନ୍ତୁ...'
                  : 'Paste textbook chapter text or revision notes here...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 leading-relaxed"
            />
          </div>
        )}

        {/* Primary Generate Action + Recent Saved Packs */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <button
            type="button"
            disabled={processing || (attachments.length === 0 && !rawText.trim())}
            onClick={handleProcessDocument}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-sm sm:text-base font-bold hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[52px]"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                <span>
                  {isOr
                    ? 'Gemini ବିଶ୍ଳେଷଣ କରି ସ୍ଲାଇଡ୍, ଅଡିଓ ଓ ନୋଟ୍ସ ତିଆରି କରୁଛି...'
                    : 'Generating slides, audio overview & study pack...'}
                </span>
              </>
            ) : (
              <>
                <Presentation className="w-5 h-5 shrink-0" />
                <span>
                  {isOr
                    ? 'ମଲ୍ଟିମିଡିଆ ଅଧ୍ୟୟନ ପ୍ୟାକ୍ ତିଆରି କରନ୍ତୁ'
                    : 'Generate Multimedia Study Pack'}
                </span>
              </>
            )}
          </button>

          <p className="text-xs text-slate-500">
            {isOr
              ? 'ସଂଯୁକ୍ତ: ଧାରଣା + ସୂତ୍ର + ଅଡିଓ ସାରାଂଶ + ୫–୮ ସ୍ଲାଇଡ୍ ପ୍ଲେୟାର୍'
              : 'Generates: Concepts · Formulas · Tutor Audio Overview · 5–8 Interactive Slides'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{error}</span>
          </div>
        )}

        {/* Quick Recent Study Packs Selector */}
        {savedPacks.length > 0 && (
          <div className="pt-3 border-t border-slate-200/80 space-y-2">
            <p className="text-xs font-bold text-slate-500">
              {isOr ? 'ସମ୍ପ୍ରତି ପ୍ରସ୍ତୁତ ଅଧ୍ୟୟନ ପ୍ୟାକ୍:' : 'Recent Multimedia Study Packs:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {savedPacks.map((item) => {
                const isSelected = pack?.id === item.id;
                return (
                  <button
                    key={item.id || item.title}
                    type="button"
                    onClick={() => {
                      stopAllPlayback();
                      setPack(item);
                      setCurrentSlideIdx(0);
                      setActiveAudioIdx(0);
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate max-w-[200px]">{item.title}</span>
                    <span className="text-slate-400 font-mono-tabular">
                      · {item.slides.length}s
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. GENERATED MULTIMEDIA WORKSPACE */}
      {pack && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {/* Pack Header & Output Mode Tabs */}
          <div className="no-print print:hidden p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-800 font-mono-tabular">
                  {pack.classLevel} · {pack.subject} · {pack.slides.length}{' '}
                  {isOr ? 'ସ୍ଲାଇଡ୍' : 'Slides'} · ~{pack.estimatedStudyMinutes}{' '}
                  {isOr ? 'ମିନିଟ୍' : 'min'} ·{' '}
                  {pack.outputLanguage === 'or'
                    ? 'ଓଡ଼ିଆ'
                    : pack.outputLanguage === 'en'
                    ? 'English'
                    : isOr
                    ? 'ଦ୍ୱିଭାଷୀ'
                    : 'Bilingual'}
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 text-balance">
                  {pack.title}
                </h3>
              </div>

              {/* Shared Playback Speed Control */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                  {isOr ? 'ସ୍ୱର ଗତି:' : 'Voice Speed:'}
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200">
                  {PLAYBACK_SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSpeedChange(spd)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold font-mono-tabular cursor-pointer whitespace-nowrap min-h-[34px] ${
                        playbackSpeed === spd
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3 Primary Studio Sub-Tabs */}
            <div
              role="tablist"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 border border-slate-200">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'slides'}
                  onClick={() => {
                    stopAllPlayback();
                    setActiveView('slides');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px] ${
                    activeView === 'slides'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <Presentation className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>
                    {isOr ? `ଭିଜୁଆଲ୍ ସ୍ଲାଇଡ୍ (${pack.slides.length})` : `Slide Player (${pack.slides.length})`}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'audio'}
                  onClick={() => {
                    stopAllPlayback();
                    setActiveView('audio');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px] ${
                    activeView === 'audio'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <Headphones className="w-4 h-4 shrink-0 text-indigo-700" />
                  <span>{isOr ? 'ଅଡିଓ ସାରାଂଶ (Tutor Audio)' : 'Audio Overview'}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'notes'}
                  onClick={() => {
                    stopAllPlayback();
                    setActiveView('notes');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px] ${
                    activeView === 'notes'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <BookOpenCheck className="w-4 h-4 shrink-0 text-amber-700" />
                  <span>{isOr ? 'ଧାରଣା, ସୂତ୍ର ଓ ସାରାଂଶ' : 'Concepts, Formulas & Summary'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHtmlDeck}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[40px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ସ୍ଲାଇଡ୍ (.html)' : 'Slides (.html)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadNotesMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[40px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ନୋଟ୍ସ (.md)' : 'Notes (.md)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('notes');
                    window.setTimeout(() => window.print(), 120);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-bold hover:bg-slate-800 cursor-pointer min-h-[40px] whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* ================================================================ */}
          {/* VIEW A: INTERACTIVE VISUAL SLIDE PRESENTATION PLAYER              */}
          {/* ================================================================ */}
          {activeView === 'slides' && activeSlide && activeSlideTheme && (
            <div className="p-5 sm:p-6 space-y-5">
              {/* 16:9 Presentation Stage */}
              <div
                ref={slideStageRef}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${activeSlideTheme.canvas} ${
                  isFullscreen ? 'min-h-screen rounded-none' : 'min-h-[420px] sm:min-h-[470px]'
                }`}
              >
                {/* Slide Top Metadata Row */}
                <div className="px-6 sm:px-9 pt-6 pb-4 flex items-center justify-between gap-4">
                  <p className={`text-xs font-bold font-mono-tabular ${activeSlideTheme.accentText}`}>
                    {isOr ? 'ସ୍ଲାଇଡ୍' : 'Slide'}{' '}
                    {String(activeSlide.slideNumber).padStart(2, '0')} /{' '}
                    {String(pack.slides.length).padStart(2, '0')} ·{' '}
                    {isOr ? activeSlideTheme.labelOr : activeSlideTheme.labelEn} · {pack.classLevel}
                  </p>

                  <div className="flex items-center gap-2">
                    {(slidePlaying || slideVoiceLoading || advancingNext) && (
                      <span className={`text-xs font-semibold ${activeSlideTheme.accentText}`}>
                        {slideVoiceLoading
                          ? isOr
                            ? 'ସ୍ୱର ପ୍ରସ୍ତୁତ ହେଉଛି...'
                            : 'Preparing voice...'
                          : advancingNext
                          ? isOr
                            ? 'ପରବର୍ତ୍ତୀ ସ୍ଲାଇଡ୍ ଆସୁଛି...'
                            : 'Next slide...'
                          : isOr
                          ? `ବର୍ଣ୍ଣନା ଚାଲିଛି · ${playbackSpeed}×`
                          : `Narrating · ${playbackSpeed}×`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen presentation'}
                      className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-black/10 cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Slide Body */}
                <div className="px-6 sm:px-9 py-2 flex-1 flex flex-col justify-center space-y-5">
                  <div className="space-y-1.5">
                    <h4 className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance">
                      {activeSlide.title}
                    </h4>
                    {activeSlide.subtitle && (
                      <p className="text-sm sm:text-base opacity-80 leading-relaxed">
                        {activeSlide.subtitle}
                      </p>
                    )}
                  </div>

                  {/* Two-Column Visual Cue + Bulleted Key Points */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div
                      className={`${
                        activeSlide.visualCue ? 'lg:col-span-7' : 'lg:col-span-12'
                      } space-y-3`}
                    >
                      {activeSlide.bullets.map((bullet, bIdx) => (
                        <div key={bIdx} className="flex items-start gap-3">
                          <span
                            className={`w-6 h-6 rounded-md inline-flex items-center justify-center text-xs font-bold font-mono-tabular shrink-0 mt-0.5 ${activeSlideTheme.bulletIndex}`}
                          >
                            {bIdx + 1}
                          </span>
                          <p className="text-sm sm:text-base leading-relaxed font-medium">
                            {bullet}
                          </p>
                        </div>
                      ))}
                    </div>

                    {activeSlide.visualCue && (
                      <div className={`lg:col-span-5 rounded-xl p-4 sm:p-5 space-y-2 ${activeSlideTheme.cueBox}`}>
                        <p className="text-xs font-bold opacity-80">
                          {isOr ? 'ମୁଖ୍ୟ ସୂତ୍ର / ଭିଜୁଆଲ୍ ସଂକେତ' : 'Key Formula / Visual Focus'}
                        </p>
                        <p className="text-base sm:text-lg font-bold font-mono-tabular leading-snug break-words">
                          {activeSlide.visualCue}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Slide Bottom Key Takeaway & Progress Line */}
                <div>
                  {activeSlide.keyTakeaway && (
                    <div className={`px-6 sm:px-9 py-3.5 text-xs sm:text-sm font-semibold ${activeSlideTheme.footerBar}`}>
                      <span className="opacity-75 mr-1.5">
                        {isOr ? 'ମନେ ରଖନ୍ତୁ:' : 'Key Takeaway:'}
                      </span>
                      {activeSlide.keyTakeaway}
                    </div>
                  )}
                  <div className="h-1.5 w-full bg-black/15">
                    <div
                      className="h-full bg-emerald-500 transition-transform origin-left duration-300"
                      style={{
                        transform: `scaleX(${(currentSlideIdx + 1) / Math.max(1, pack.slides.length)})`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Synchronized Voice Narration & Transport Bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleJumpToSlide(currentSlideIdx - 1)}
                    disabled={currentSlideIdx === 0}
                    aria-label={isOr ? 'ପୂର୍ବ ସ୍ଲାଇଡ୍' : 'Previous slide'}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer min-h-[44px]"
                  >
                    <SkipBack className="w-4 h-4" />
                    <span className="hidden sm:inline">{isOr ? 'ପୂର୍ବ' : 'Prev'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSlidePlay}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold cursor-pointer min-h-[44px] whitespace-nowrap ${
                      slidePlaying || slideVoiceLoading || advancingNext
                        ? 'bg-red-700 text-white hover:bg-red-800'
                        : 'bg-emerald-800 text-white hover:bg-emerald-900'
                    }`}
                  >
                    {slideVoiceLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : slidePlaying || advancingNext ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>
                      {slidePlaying || slideVoiceLoading || advancingNext
                        ? isOr
                          ? 'ବର୍ଣ୍ଣନା ରୋକନ୍ତୁ'
                          : 'Pause Narration'
                        : isOr
                        ? 'ସ୍ୱର ସହ ସ୍ଲାଇଡ୍ ଚଲାନ୍ତୁ'
                        : 'Play with Voice'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJumpToSlide(currentSlideIdx + 1)}
                    disabled={currentSlideIdx >= pack.slides.length - 1}
                    aria-label={isOr ? 'ପରବର୍ତ୍ତୀ ସ୍ଲାଇଡ୍' : 'Next slide'}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer min-h-[44px]"
                  >
                    <span className="hidden sm:inline">{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => speakSlideAt(currentSlideIdx, pack)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{isOr ? 'ପୁଣି ଶୁଣନ୍ତୁ' : 'Replay Slide'}</span>
                  </button>
                </div>

                {/* Auto-Advance Toggle & Speaker Notes Toggle */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoAdvance}
                    onClick={() => setAutoAdvance((v) => !v)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[42px] whitespace-nowrap ${
                      autoAdvance
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    {autoAdvance ? (
                      <Volume2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span>
                      {isOr
                        ? autoAdvance
                          ? 'ସ୍ୱର ସହ ସ୍ୱୟଂଚାଳିତ ଆଗକୁ: ଚାଲୁ'
                          : 'ସ୍ୱୟଂଚାଳିତ ଆଗକୁ: ବନ୍ଦ'
                        : autoAdvance
                        ? 'Auto-Advance Sync: ON'
                        : 'Auto-Advance Sync: OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSpeakerNotes((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[42px] whitespace-nowrap"
                  >
                    {showSpeakerNotes ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                    <span>{isOr ? 'ବକ୍ତବ୍ୟ ନୋଟ୍' : 'Speaker Notes'}</span>
                  </button>
                </div>
              </div>

              {/* Speaker Notes Drawer */}
              {showSpeakerNotes && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-600">
                      {isOr
                        ? `ସ୍ଲାଇଡ୍ ${activeSlide.slideNumber} — ଶିକ୍ଷକଙ୍କ ବକ୍ତବ୍ୟ ନୋଟ୍ (Voice Narration Script)`
                        : `Slide ${activeSlide.slideNumber} · Speaker Notes (Narrated Aloud)`}
                    </p>
                    <span className="text-xs font-mono-tabular text-slate-500">
                      {playbackSpeed}×
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
                    {activeSlide.speakerNotes}
                  </p>
                </div>
              )}

              {/* Slide Thumbnail Filmstrip */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {isOr ? 'ସମସ୍ତ ସ୍ଲାଇଡ୍ (ବାଛିବାକୁ କ୍ଲିକ୍ କରନ୍ତୁ)' : 'All Slides (Click any slide to jump)'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {pack.slides.map((sl, idx) => {
                    const isCurrent = idx === currentSlideIdx;
                    return (
                      <button
                        key={sl.slideNumber}
                        type="button"
                        onClick={() => handleJumpToSlide(idx)}
                        className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                          isCurrent
                            ? 'border-emerald-700 bg-emerald-50/80'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-mono-tabular font-bold text-emerald-800">
                          {String(sl.slideNumber).padStart(2, '0')} ·{' '}
                          {isOr
                            ? getSlideThemeStyles(sl.layoutTheme).labelOr
                            : getSlideThemeStyles(sl.layoutTheme).labelEn}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {sl.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* VIEW B: INTERACTIVE TUTOR AUDIO OVERVIEW                         */}
          {/* ================================================================ */}
          {activeView === 'audio' && (
            <div className="p-5 sm:p-6 space-y-6">
              {/* Conversational Audio Player Deck */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950 text-white p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-300 font-mono-tabular">
                      {isOr ? 'ଶିକ୍ଷକ-ଶୈଳୀ ଅଡିଓ ସାରାଂଶ' : 'Conversational Tutor Audio Overview'} ·{' '}
                      {pack.audioOverview.durationEstimate} · {pack.audioOverview.segments.length}{' '}
                      {isOr ? 'ଭାଗ' : 'segments'}
                    </p>
                    <h4 className="text-xl sm:text-2xl font-bold text-white">
                      {pack.audioOverview.title}
                    </h4>
                    {activeAudioSeg && (
                      <p className="text-sm text-slate-300">
                        {isOr ? 'ବର୍ତ୍ତମାନ:' : 'Now playing:'} {activeAudioSeg.speaker} —{' '}
                        {activeAudioSeg.heading}
                      </p>
                    )}
                  </div>

                  {/* Playback Speed Pills inside Audio Player */}
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleSpeedChange(spd)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono-tabular cursor-pointer min-h-[34px] ${
                          playbackSpeed === spd
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                </div>

                {/* Segment Progress Track */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
                    <span>
                      {isOr ? 'ଭାଗ' : 'Part'} {activeAudioIdx + 1} /{' '}
                      {Math.max(1, pack.audioOverview.segments.length)}
                    </span>
                    <span>
                      {audioLoading
                        ? isOr
                          ? 'ସ୍ୱର ଲୋଡ୍ ହେଉଛି...'
                          : 'Synthesizing voice...'
                        : audioPlaying
                        ? isOr
                          ? `ଚାଲିଛି · ${playbackSpeed}×`
                          : `Playing · ${playbackSpeed}×`
                        : isOr
                        ? 'ପ୍ରସ୍ତୁତ'
                        : 'Ready'}
                    </span>
                  </div>
                  <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, pack.audioOverview.segments.length)}, minmax(0, 1fr))` }}>
                    {pack.audioOverview.segments.map((seg, idx) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => playAudioSegmentAt(idx, pack)}
                        aria-label={`Play part ${idx + 1}: ${seg.heading}`}
                        className={`h-2 rounded-full transition-colors cursor-pointer ${
                          idx < activeAudioIdx
                            ? 'bg-emerald-400'
                            : idx === activeAudioIdx
                            ? 'bg-amber-400'
                            : 'bg-slate-700 hover:bg-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Audio Transport Controls */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={activeAudioIdx === 0}
                    onClick={() => playAudioSegmentAt(Math.max(0, activeAudioIdx - 1), pack)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer min-h-[44px]"
                  >
                    <SkipBack className="w-4 h-4" />
                    <span>{isOr ? 'ପୂର୍ବ' : 'Previous'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAudioOverview}
                    className={`inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold cursor-pointer min-h-[44px] ${
                      audioPlaying || audioLoading
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500'
                    }`}
                  >
                    {audioLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : audioPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>
                      {audioPlaying || audioLoading
                        ? isOr
                          ? 'ରୋକନ୍ତୁ'
                          : 'Pause Audio'
                        : isOr
                        ? 'ଅଡିଓ ସାରାଂଶ ଶୁଣନ୍ତୁ'
                        : 'Play Tutor Overview'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={activeAudioIdx >= pack.audioOverview.segments.length - 1}
                    onClick={() =>
                      playAudioSegmentAt(
                        Math.min(pack.audioOverview.segments.length - 1, activeAudioIdx + 1),
                        pack
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer min-h-[44px]"
                  >
                    <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => playAudioSegmentAt(0, pack)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer min-h-[44px]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{isOr ? 'ପ୍ରଥମରୁ' : 'Restart'}</span>
                  </button>
                </div>
              </div>

              {/* Interactive Transcript (Click any line to play from there) */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-600">
                  {isOr
                    ? 'ସମ୍ପୂର୍ଣ୍ଣ ଅଡିଓ ସ୍କ୍ରିପ୍ଟ (ଯେକୌଣସି ଭାଗ ଶୁଣିବାକୁ କ୍ଲିକ୍ କରନ୍ତୁ)'
                    : 'Interactive Audio Transcript (Click any turn to jump playback)'}
                </p>
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {pack.audioOverview.segments.map((seg, idx) => {
                    const isCurrent = idx === activeAudioIdx && (audioPlaying || audioLoading);
                    const isTutor = seg.speaker === 'Tutor';
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => playAudioSegmentAt(idx, pack)}
                        className={`w-full text-left p-4 sm:p-5 transition-colors cursor-pointer flex items-start justify-between gap-4 ${
                          isCurrent
                            ? 'bg-emerald-50/90'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <p className="text-xs font-bold text-slate-500 font-mono-tabular">
                            <span className={isTutor ? 'text-emerald-800' : 'text-indigo-700'}>
                              {isTutor
                                ? isOr
                                  ? 'ଶିକ୍ଷକ (Tutor)'
                                  : 'Tutor'
                                : isOr
                                ? 'ଛାତ୍ର (Student)'
                                : 'Student'}
                            </span>
                            {' · '}
                            {seg.heading}
                            {' · '}
                            {seg.langHint === 'or' ? 'or-IN' : 'en-IN'}
                          </p>
                          <p className="text-sm sm:text-base text-slate-900 leading-relaxed">
                            {seg.text}
                          </p>
                        </div>
                        <span
                          className={`w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 mt-0.5 ${
                            isCurrent
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isCurrent ? <Volume2 className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* VIEW C: EXTRACTED CONCEPTS, DEFINITIONS, FORMULAS & SUMMARY      */}
          {/* ================================================================ */}
          {activeView === 'notes' && (
            <article className="print-paper-sheet p-5 sm:p-8 space-y-8">
              {/* Chapter Summary */}
              <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      {isOr ? 'ଅଧ୍ୟାୟର ମୁଖ୍ୟ ସାରାଂଶ' : 'Chapter Summary'} · {pack.classLevel} ·{' '}
                      {pack.subject}
                    </span>
                  </div>
                  <div className="no-print print:hidden">
                    <ReadAloudButton
                      text={pack.chapterSummary}
                      lang={resolveSpeechLang(pack.chapterSummary)}
                    />
                  </div>
                </div>
                <p className="text-sm sm:text-base text-slate-900 leading-relaxed">
                  {pack.chapterSummary}
                </p>
              </section>

              {/* Key Formulas & Equations */}
              {pack.formulas.length > 0 && (
                <section className="space-y-3">
                  <h4 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                    {isOr ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ସୂତ୍ର, ସମୀକରଣ ଓ ନିୟମ' : 'Key Formulas, Equations & Laws'}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pack.formulas.map((f, idx) => (
                      <div
                        key={idx}
                        className="print-avoid-break rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                      >
                        <p className="text-sm font-bold text-slate-950">{f.name}</p>
                        <div className="rounded-lg bg-slate-900 text-amber-200 px-3.5 py-2.5 font-mono-tabular text-sm sm:text-base font-bold overflow-x-auto">
                          {f.expression}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          <strong className="text-slate-900">
                            {isOr ? 'ପ୍ରତୀକ: ' : 'Variables: '}
                          </strong>
                          {f.variables}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{f.usageNote}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Key Concepts */}
              {pack.keyConcepts.length > 0 && (
                <section className="space-y-3">
                  <h4 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                    {isOr ? 'ମୁଖ୍ୟ ଧାରଣା ଓ ଦୈନନ୍ଦିନ ଉଦାହରଣ' : 'Key Concepts & Daily-Life Examples'}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pack.keyConcepts.map((c, idx) => (
                      <div
                        key={idx}
                        className="print-avoid-break rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h5 className="text-base font-bold text-slate-950">
                            <span className="font-mono-tabular text-emerald-800 mr-2">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {c.title}
                          </h5>
                          <div className="no-print print:hidden shrink-0">
                            <ReadAloudButton
                              text={`${c.title}. ${c.explanation}. ${c.realLifeExample}`}
                              lang={resolveSpeechLang(c.explanation)}
                            />
                          </div>
                        </div>
                        <p className="text-sm text-slate-800 leading-relaxed">{c.explanation}</p>
                        <p className="text-xs text-emerald-900 bg-emerald-50/70 rounded-lg px-3 py-2 leading-relaxed">
                          <strong>{isOr ? 'ଉଦାହରଣ: ' : 'Real-life example: '}</strong>
                          {c.realLifeExample}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Key Definitions */}
              {pack.definitions.length > 0 && (
                <section className="space-y-3">
                  <h4 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                    {isOr ? 'ମୁଖ୍ୟ ସଂଜ୍ଞା ଓ ମନେ ରଖିବା ଟିପ୍ସ' : 'Essential Definitions & Memory Hints'}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {pack.definitions.map((d, idx) => (
                      <div
                        key={idx}
                        className="print-avoid-break rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5"
                      >
                        <p className="text-sm sm:text-base font-bold text-emerald-900">{d.term}</p>
                        <p className="text-sm text-slate-800 leading-relaxed">{d.definition}</p>
                        {d.memoryHint && (
                          <p className="text-xs text-slate-600 pt-1">
                            <strong className="text-slate-800">
                              {isOr ? 'ମନେ ରଖିବା ସୂତ୍ର: ' : 'Memory tip: '}
                            </strong>
                            {d.memoryHint}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Board Exam Tips */}
              {pack.examTips.length > 0 && (
                <section className="print-avoid-break rounded-xl border border-amber-200 bg-amber-50/60 p-5 space-y-2.5">
                  <h4 className="text-base font-bold text-amber-950">
                    {isOr ? 'ବୋର୍ଡ ପରୀକ୍ଷା ସଫଳତା ଟିପ୍ସ' : 'Board Exam Scoring Tips'}
                  </h4>
                  <ul className="space-y-2 text-sm text-amber-950">
                    {pack.examTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </article>
          )}
        </section>
      )}
    </div>
  );
}
