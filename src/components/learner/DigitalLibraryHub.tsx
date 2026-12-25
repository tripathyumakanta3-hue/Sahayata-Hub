import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Film,
  Headphones,
  HelpCircle,
  Layers,
  Library,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCw,
  ShieldCheck,
  Trash2,
  Unlock,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { Language } from '../../types';
import { subscribeVaultIndexUpdates } from '../../utils/vaultIndexSync';
import { NumberedChapterTopicsList } from '../knowledge/NumberedChapterTopicsList';
import {
  cleanTopicList,
  filterRealChapters,
  formatNumberedChapterOption,
} from '../../utils/chapterDisplay';
import type {
  DigitalLibraryResource,
  LibraryClassName,
  LibraryFlashcard,
  LibraryQuizQuestion,
  LibraryResourceType,
  LibrarySlide,
  LibrarySubjectName,
} from '../../../server/digitalLibrary';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  getAllOfflineLibraryItems,
  removeLibraryResourceOffline,
  saveLibraryResourceOffline,
  type OfflineLibraryItem,
} from '../../utils/offlineLibraryDb';
import { ReadAloudButton } from '../ReadAloudButton';
import { speakText, stopSpeaking } from '../../utils/speech';
import { synthesizeMitraNeuralWavBase64 } from '../../utils/assistantVoiceEngine';

interface DigitalLibraryHubProps {
  lang: Language;
  selectedClass?: string;
  selectedSubject?: string;
  hideFilters?: boolean;
  externalChapterFilter?: string;
  externalTypeFilter?: string;
  externalSearchQuery?: string;
  externalOfflineOnly?: boolean;
  onOfflineCountChange?: (count: number) => void;
  onResourceCountChange?: (count: number) => void;
}

const LIBRARY_CLASSES: readonly LibraryClassName[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];

const LIBRARY_SUBJECTS: readonly LibrarySubjectName[] = [
  'Science',
  'Mathematics',
  'Social Studies',
  'English',
  'Odia',
];

const RESOURCE_TYPES: Array<{
  id: LibraryResourceType;
  labelEn: string;
  labelOr: string;
  icon: typeof BookOpen;
  accent: string;
}> = [
  { id: 'ppt', labelEn: 'PPT / Slides', labelOr: 'PPT / ସ୍ଲାଇଡ୍', icon: Layers, accent: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  { id: 'notes', labelEn: 'Study Notes', labelOr: 'ଅଧ୍ୟୟନ ନୋଟ୍ସ', icon: BookOpen, accent: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  { id: 'flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: RotateCw, accent: 'text-amber-800 bg-amber-50 border-amber-200' },
  { id: 'quiz', labelEn: 'Quizzes', labelOr: 'କୁଇଜ୍', icon: HelpCircle, accent: 'text-sky-800 bg-sky-50 border-sky-200' },
  { id: 'audio', labelEn: 'Audio Overview', labelOr: 'ଅଡିଓ ସାରାଂଶ', icon: Headphones, accent: 'text-teal-800 bg-teal-50 border-teal-200' },
  { id: 'video', labelEn: 'Video Overview', labelOr: 'ଭିଡିଓ ପାଠ', icon: Film, accent: 'text-rose-800 bg-rose-50 border-rose-200' },
];

const AUDIO_SPEEDS = [1, 1.25, 1.5] as const;

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function resolveVideoEmbed(rawUrl?: string): { kind: 'iframe' | 'video' | 'none'; src: string } {
  const safe = getSafeExternalUrl(rawUrl);
  if (!safe) return { kind: 'none', src: '' };
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();

    // YouTube watch / shorts / youtu.be
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let vid = '';
      if (host === 'youtu.be') {
        vid = u.pathname.replace('/', '').split('/')[0] || '';
      } else if (u.pathname.startsWith('/embed/')) {
        vid = u.pathname.replace('/embed/', '').split('/')[0] || '';
      } else if (u.pathname.startsWith('/shorts/')) {
        vid = u.pathname.replace('/shorts/', '').split('/')[0] || '';
      } else {
        vid = u.searchParams.get('v') || '';
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${vid}` };
      }
    }

    // Google Drive preview links
    if (host.includes('drive.google.com')) {
      const m = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (m?.[1]) {
        return { kind: 'iframe', src: `https://drive.google.com/file/d/${m[1]}/preview` };
      }
    }

    // Direct HTML5 video links
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u.pathname)) {
      return { kind: 'video', src: safe };
    }
  } catch {
    return { kind: 'none', src: '' };
  }
  return { kind: 'none', src: '' };
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Custom HTML5 Audio Overview Player with Play/Pause, Seek Bar, and 1x / 1.25x / 1.5x speed.
 * Supports direct uploaded audio URLs, cached offline audio blobs, and on-demand chapter voice playback.
 */
function LibraryAudioPlayer({
  resource,
  cachedAudioDataUrl,
  lang,
  onAudioGenerated,
}: {
  resource: DigitalLibraryResource;
  cachedAudioDataUrl?: string;
  lang: Language;
  onAudioGenerated?: (dataUrl: string) => void;
}) {
  const isOr = lang === 'or';
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const safeUrl = getSafeExternalUrl(resource.resourceUrl);

  const [audioSrc, setAudioSrc] = useState<string | null>(cachedAudioDataUrl || safeUrl || null);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [fallbackSpeaking, setFallbackSpeaking] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [playerError, setPlayerError] = useState<string | null>(null);

  useEffect(() => {
    setAudioSrc(cachedAudioDataUrl || safeUrl || null);
  }, [cachedAudioDataUrl, safeUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, audioSrc]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleTogglePlay = async () => {
    setPlayerError(null);

    if (fallbackSpeaking) {
      stopSpeaking();
      setFallbackSpeaking(false);
      return;
    }

    const audioEl = audioRef.current;
    if (audioSrc && audioEl) {
      if (playing) {
        audioEl.pause();
        setPlaying(false);
      } else {
        audioEl.playbackRate = speed;
        try {
          await audioEl.play();
          setPlaying(true);
        } catch {
          setPlayerError(
            isOr ? 'ଅଡିଓ ଚଲାଇବାରେ ଅସୁବିଧା ହେଲା।' : 'Could not play audio stream in this browser.'
          );
        }
      }
      return;
    }

    // No external MP3 URL — synthesize playable WAV audio for HTML5 player from chapter transcript
    if (resource.audioTranscript) {
      if (!navigator.onLine) {
        // Offline fallback using browser speech synthesis
        setFallbackSpeaking(true);
        try {
          await new Promise<void>((resolve) => {
            const res = speakText(resource.audioTranscript || '', lang, {
              playbackRate: speed,
              onEnd: () => resolve(),
              onError: () => resolve(),
            });
            if (!res.started) resolve();
          });
        } finally {
          setFallbackSpeaking(false);
        }
        return;
      }

      setGeneratingAudio(true);
      try {
        const data = await synthesizeMitraNeuralWavBase64({
          text: resource.audioTranscript || '',
          lang,
          timeoutMs: 15000,
        });
        if (!data?.audioBase64) {
          throw new Error('Voice audio unavailable');
        }
        const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        setAudioSrc(dataUrl);
        onAudioGenerated?.(dataUrl);
        window.setTimeout(() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = speed;
            audioRef.current.play().then(() => setPlaying(true)).catch(() => {});
          }
        }, 80);
      } catch {
        // Graceful browser speech fallback
        setFallbackSpeaking(true);
        try {
          await new Promise<void>((resolve) => {
            const res = speakText(resource.audioTranscript || '', lang, {
              playbackRate: speed,
              onEnd: () => resolve(),
              onError: () => resolve(),
            });
            if (!res.started) resolve();
          });
        } finally {
          setFallbackSpeaking(false);
        }
      } finally {
        setGeneratingAudio(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4">
        {audioSrc && (
          <audio
            ref={audioRef}
            src={audioSrc}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onEnded={() => setPlaying(false)}
            className="hidden"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={generatingAudio}
            onClick={() => void handleTogglePlay()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            {generatingAudio ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : playing || fallbackSpeaking ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            <span>
              {generatingAudio
                ? isOr
                  ? 'ଅଡିଓ ପ୍ରସ୍ତୁତ ହେଉଛି...'
                  : 'Preparing Audio...'
                : playing || fallbackSpeaking
                  ? isOr
                    ? 'ବିରତି'
                    : 'Pause'
                  : isOr
                    ? 'ଅଡିଓ ଶୁଣନ୍ତୁ'
                    : 'Play Audio'}
            </span>
          </button>

          {/* Playback speed 1x / 1.25x / 1.5x */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white p-1">
            {AUDIO_SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeed(spd)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold font-mono-tabular cursor-pointer min-h-[32px] ${
                  speed === spd
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* Seek Bar */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.5}
            value={duration > 0 ? currentTime : 0}
            disabled={!audioSrc || duration <= 0}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTime(next);
              if (audioRef.current) audioRef.current.currentTime = next;
            }}
            aria-label={isOr ? 'ଅଡିଓ ସମୟ ସୀମା' : 'Audio seek bar'}
            className="w-full accent-emerald-800 cursor-pointer disabled:opacity-40"
          />
          <div className="flex items-center justify-between text-xs text-slate-500 font-mono-tabular">
            <span>{formatSeconds(currentTime)}</span>
            <span>{duration > 0 ? formatSeconds(duration) : resource.durationLabel || 'Audio'}</span>
          </div>
        </div>

        {playerError && <p className="text-xs font-medium text-red-700">{playerError}</p>}
      </div>

      {resource.audioTranscript && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ଅଡିଓ ପାଠ୍ୟ ସାରାଂଶ (Transcript)' : 'Chapter Audio Transcript'}
          </p>
          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
            {resource.audioTranscript}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Clean Markdown text renderer (no dangerouslySetInnerHTML / zero XSS risk)
 */
function CleanNotesRenderer({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n');
  return (
    <div className="space-y-2.5 text-sm sm:text-base text-slate-800 leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('# ')) {
          return (
            <h3 key={i} className="text-lg sm:text-xl font-bold text-slate-950 pt-1">
              {trimmed.slice(2)}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h4 key={i} className="text-base font-bold text-emerald-900 pt-2 border-t border-slate-100">
              {trimmed.slice(3)}
            </h4>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="text-emerald-700 font-bold" aria-hidden="true">•</span>
              <span>{trimmed.slice(2).replace(/\*\*/g, '')}</span>
            </div>
          );
        }
        return <p key={i}>{trimmed.replace(/\*\*/g, '')}</p>;
      })}
    </div>
  );
}

export function DigitalLibraryHub({
  lang,
  selectedClass,
  selectedSubject,
  hideFilters = false,
  externalChapterFilter,
  externalTypeFilter,
  externalSearchQuery = '',
  externalOfflineOnly,
  onOfflineCountChange,
  onResourceCountChange,
}: DigitalLibraryHubProps) {
  const isOr = lang === 'or';

  const initialClassFilter: LibraryClassName | 'ALL' = LIBRARY_CLASSES.includes(
    selectedClass as LibraryClassName
  )
    ? (selectedClass as LibraryClassName)
    : 'Class 9';

  const initialSubjectFilter: LibrarySubjectName | 'ALL' = LIBRARY_SUBJECTS.includes(
    selectedSubject as LibrarySubjectName
  )
    ? (selectedSubject as LibrarySubjectName)
    : 'Science';

  const [resources, setResources] = useState<DigitalLibraryResource[]>([]);
  const [vaultChapters, setVaultChapters] = useState<
    Array<{
      indexKey: string;
      className: string;
      subject: string;
      chapterName: string;
      chapterNumber?: number;
      chapter_number?: number;
      chapter_title?: string;
      topics: string[];
      pageRange?: string;
      ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
      isPartial?: boolean;
      locked?: boolean;
      topicsIndexed?: boolean;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cascading filters + Offline Saved toggle
  const [classFilter, setClassFilter] = useState<LibraryClassName | 'ALL'>(initialClassFilter);
  const [subjectFilter, setSubjectFilter] = useState<LibrarySubjectName | 'ALL'>(initialSubjectFilter);
  const [chapterFilter, setChapterFilter] = useState<string>('ALL');
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Offline Saved Map (IndexedDB + localStorage fallback)
  const [offlineMap, setOfflineMap] = useState<Record<string, OfflineLibraryItem>>({});
  const [savingOfflineId, setSavingOfflineId] = useState<string | null>(null);

  // Active Viewer Modal State
  const [activeResource, setActiveResource] = useState<DigitalLibraryResource | null>(null);
  const [viewerSlideIdx, setViewerSlideIdx] = useState(0);
  const [viewerCardIdx, setViewerCardIdx] = useState(0);
  const [viewerCardFlipped, setViewerCardFlipped] = useState(false);
  const [viewerQuizAnswers, setViewerQuizAnswers] = useState<Record<number, number>>({});
  const [viewerQuizSubmitted, setViewerQuizSubmitted] = useState(false);

  // Admin PIN-Protected State (token held strictly in React memory — never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminAuthMode, setAdminAuthMode] = useState<'loading' | 'setup_required' | 'pin_required'>('loading');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);

  // Admin Add / Edit Form Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formClass, setFormClass] = useState<LibraryClassName>('Class 9');
  const [formSubject, setFormSubject] = useState<LibrarySubjectName>('Science');
  const [formChapter, setFormChapter] = useState('');
  const [formType, setFormType] = useState<LibraryResourceType>('notes');
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formDuration, setFormDuration] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formAudioTranscript, setFormAudioTranscript] = useState('');
  const [formFlashcardsText, setFormFlashcardsText] = useState('');
  const [formSlidesText, setFormSlidesText] = useState('');
  const [formQuizJson, setFormQuizJson] = useState('');
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Track online/offline state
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

  // Load offline items + remote resources (server API + Firestore fallback)
  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    const offlineItems = await getAllOfflineLibraryItems();
    setOfflineMap(offlineItems);

    try {
      const resp = await fetch('/api/library/resources');
      if (!resp.ok) throw new Error('Could not reach library server');
      const data = await resp.json();
      const serverItems: DigitalLibraryResource[] = Array.isArray(data.resources)
        ? data.resources
        : [];

      // Also merge any public Firestore resources if present
      let merged = [...serverItems];
      try {
        const snap = await getDocs(
          query(collection(db, 'studyLibraryResources'), where('isPublic', '==', true))
        );
        const existingIds = new Set(merged.map((r) => r.id));
        snap.forEach((docSnap) => {
          const item = docSnap.data() as Partial<DigitalLibraryResource>;
          if (item.id && !existingIds.has(item.id) && item.title && item.className && item.subject) {
            merged.push(item as DigitalLibraryResource);
          }
        });
      } catch {
        // Offline or Firestore unavailable — server items already loaded
      }

      setResources(merged);
    } catch {
      const cachedResources = Object.values(offlineItems).map((entry) => entry.resource);
      if (cachedResources.length > 0) {
        setResources(cachedResources);
      } else {
        setLoadError(
          isOr
            ? 'ଅଫଲାଇନ୍ ଅଛନ୍ତି — ଆଗରୁ ସଞ୍ଚିତ କୌଣସି ପାଠ୍ୟ ସାମଗ୍ରୀ ମିଳିଲା ନାହିଁ।'
            : 'Unable to load online library and no offline materials are saved yet.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isOr]);

  const loadVaultIndex = useCallback(async () => {
    try {
      const resp = await fetch('/api/practice/vault-chapters');
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.chapters)) {
        setVaultChapters(data.chapters);
      }
    } catch {
      // non-fatal when offline
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
    void loadVaultIndex();
    const onLibUpdate = () => {
      void loadLibrary();
      void loadVaultIndex();
    };
    window.addEventListener('sahayata-library-updated', onLibUpdate);
    const unsubVault = subscribeVaultIndexUpdates(onLibUpdate);
    return () => {
      window.removeEventListener('sahayata-library-updated', onLibUpdate);
      unsubVault();
    };
  }, [loadLibrary, loadVaultIndex]);

  const classSubjectVaultChapters = useMemo(() => {
    if (classFilter === 'ALL' || subjectFilter === 'ALL') return [];
    const cLow = classFilter.toLowerCase();
    const sLow = subjectFilter.toLowerCase();
    const matched = vaultChapters.filter(
      (ch) =>
        ch.className.toLowerCase() === cLow &&
        (ch.subject.toLowerCase() === sLow ||
          ch.subject.toLowerCase().includes(sLow) ||
          sLow.includes(ch.subject.toLowerCase()))
    );
    return filterRealChapters(matched, subjectFilter);
  }, [vaultChapters, classFilter, subjectFilter]);

  // Keep class/subject filter synced with LearnerHub dropdowns if within Class 6-10
  useEffect(() => {
    if (selectedClass && LIBRARY_CLASSES.includes(selectedClass as LibraryClassName)) {
      setClassFilter(selectedClass as LibraryClassName);
      setChapterFilter('ALL');
    }
  }, [selectedClass]);

  useEffect(() => {
    if (selectedSubject && LIBRARY_SUBJECTS.includes(selectedSubject as LibrarySubjectName)) {
      setSubjectFilter(selectedSubject as LibrarySubjectName);
      setChapterFilter('ALL');
    }
  }, [selectedSubject]);

  const effectiveOfflineOnly =
    hideFilters && externalOfflineOnly !== undefined ? externalOfflineOnly : offlineOnly;

  // Combined resources list (when offlineOnly is active, pull directly from IndexedDB map)
  const workingResources = useMemo(() => {
    if (effectiveOfflineOnly) {
      return Object.values(offlineMap).map((entry) => entry.resource);
    }
    return resources;
  }, [effectiveOfflineOnly, offlineMap, resources]);

  const availableChapters = useMemo(() => {
    const filtered = workingResources.filter((r) => {
      const matchClass = classFilter === 'ALL' || r.className === classFilter;
      const matchSubject = subjectFilter === 'ALL' || r.subject === subjectFilter;
      return matchClass && matchSubject;
    });
    const options: Array<{ value: string; label: string }> = [];
    const seen = new Set<string>();
    classSubjectVaultChapters.forEach((ch, idx) => {
      const key = ch.chapterName.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push({
          value: ch.chapterName,
          label: formatNumberedChapterOption(
            ch.chapter_number ?? ch.chapterNumber,
            ch.chapter_title || ch.chapterName,
            idx
          ),
        });
      }
    });
    filtered.forEach((r) => {
      const key = r.chapterName.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push({
          value: r.chapterName,
          label: formatNumberedChapterOption(undefined, r.chapterName, options.length),
        });
      }
    });
    return options;
  }, [workingResources, classFilter, subjectFilter, classSubjectVaultChapters]);

  const effectiveChapterFilter =
    hideFilters && externalChapterFilter ? externalChapterFilter : chapterFilter;

  const visibleResources = useMemo(() => {
    const q = externalSearchQuery.trim().toLowerCase();
    const typeFilter = hideFilters ? (externalTypeFilter || 'all') : 'all';
    const normalizeTypeMatch = (resType: LibraryResourceType): boolean => {
      if (typeFilter === 'all') return true;
      if (typeFilter === 'slides' && resType === 'ppt') return true;
      if (typeFilter === 'audio_overview' && resType === 'audio') return true;
      if (typeFilter === 'video_overview' && resType === 'video') return true;
      return resType === typeFilter;
    };
    return workingResources.filter((r) => {
      const matchClass = classFilter === 'ALL' || r.className === classFilter;
      const matchSubject = subjectFilter === 'ALL' || r.subject === subjectFilter;
      const matchChapter =
        effectiveChapterFilter === 'ALL' ||
        r.chapterName === effectiveChapterFilter ||
        r.chapterName.toLowerCase().includes(effectiveChapterFilter.toLowerCase()) ||
        effectiveChapterFilter.toLowerCase().includes(r.chapterName.toLowerCase());
      const matchType = normalizeTypeMatch(r.resourceType);
      const matchSearch =
        !q ||
        `${r.title} ${r.description || ''} ${r.chapterName} ${r.subject}`
          .toLowerCase()
          .includes(q);
      return matchClass && matchSubject && matchChapter && matchType && matchSearch;
    });
  }, [
    workingResources,
    classFilter,
    subjectFilter,
    effectiveChapterFilter,
    hideFilters,
    externalTypeFilter,
    externalSearchQuery,
  ]);

  useEffect(() => {
    onResourceCountChange?.(visibleResources.length);
  }, [visibleResources.length, onResourceCountChange]);

  // Group visible resources by Chapter
  const groupedByChapter = useMemo(() => {
    const map = new Map<
      string,
      { className: LibraryClassName; subject: LibrarySubjectName; chapterName: string; items: DigitalLibraryResource[] }
    >();
    for (const item of visibleResources) {
      const key = `${item.className}__${item.subject}__${item.chapterName}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          className: item.className,
          subject: item.subject,
          chapterName: item.chapterName,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [visibleResources]);

  const handleToggleOfflineSave = async (resource: DigitalLibraryResource) => {
    if (offlineMap[resource.id]) {
      await removeLibraryResourceOffline(resource.id);
      setOfflineMap((prev) => {
        const next = { ...prev };
        delete next[resource.id];
        return next;
      });
      return;
    }

    setSavingOfflineId(resource.id);
    try {
      let cachedAudio: string | undefined;
      // If saving an Audio Overview with a transcript (no direct MP3 URL), pre-fetch spoken audio for true offline listening
      if (
        resource.resourceType === 'audio' &&
        !resource.resourceUrl &&
        resource.audioTranscript &&
        navigator.onLine
      ) {
        try {
          const data = await synthesizeMitraNeuralWavBase64({
            text: resource.audioTranscript,
            lang,
            timeoutMs: 15000,
          });
          if (data?.audioBase64) {
            cachedAudio = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          }
        } catch {
          // Still save transcript & metadata offline
        }
      }

      const saved = await saveLibraryResourceOffline(resource, cachedAudio);
      setOfflineMap((prev) => ({ ...prev, [resource.id]: saved }));
    } finally {
      setSavingOfflineId(null);
    }
  };

  const openResourceViewer = (resource: DigitalLibraryResource) => {
    setActiveResource(resource);
    setViewerSlideIdx(0);
    setViewerCardIdx(0);
    setViewerCardFlipped(false);
    setViewerQuizAnswers({});
    setViewerQuizSubmitted(false);
  };

  // Admin Lock / Unlock Modal Handlers
  const handleOpenAdminModal = async () => {
    setAdminModalOpen(true);
    setAdminAuthError(null);
    setPinInput('');
    setPinConfirmInput('');
    setAdminAuthMode('loading');
    try {
      const resp = await fetch('/api/library/admin/status');
      const data = await resp.json();
      setAdminAuthMode(data.mode === 'setup_required' ? 'setup_required' : 'pin_required');
    } catch {
      setAdminAuthMode('pin_required');
    }
  };

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    const pin = pinInput.trim();
    if (pin.length < 4) {
      setAdminAuthError(
        isOr ? 'ଅତିକମରେ ୪ ଅକ୍ଷରର PIN ଦିଅନ୍ତୁ।' : 'Please enter a PIN of at least 4 characters.'
      );
      return;
    }
    if (adminAuthMode === 'setup_required' && pin !== pinConfirmInput.trim()) {
      setAdminAuthError(isOr ? 'ଦୁଇଟି PIN ସମାନ ନୁହେଁ।' : 'PIN confirmation does not match.');
      return;
    }

    setAdminAuthBusy(true);
    try {
      const endpoint =
        adminAuthMode === 'setup_required'
          ? '/api/library/admin/setup'
          : '/api/library/admin/unlock';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.token) {
        throw new Error(data.error || 'Admin unlock failed.');
      }
      setAdminToken(data.token);
      setAdminModalOpen(false);
      setPinInput('');
      setPinConfirmInput('');
    } catch (err) {
      setAdminAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const openAddResourceModal = () => {
    setEditingId(null);
    setFormClass(classFilter === 'ALL' ? 'Class 9' : classFilter);
    setFormSubject(subjectFilter === 'ALL' ? 'Science' : subjectFilter);
    setFormChapter(chapterFilter === 'ALL' ? '' : chapterFilter);
    setFormType('notes');
    setFormTitle('');
    setFormDesc('');
    setFormUrl('');
    setFormDuration('');
    setFormNotes('');
    setFormAudioTranscript('');
    setFormFlashcardsText('');
    setFormSlidesText('');
    setFormQuizJson('');
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditResourceModal = (res: DigitalLibraryResource) => {
    setEditingId(res.id);
    setFormClass(res.className);
    setFormSubject(res.subject);
    setFormChapter(res.chapterName);
    setFormType(res.resourceType);
    setFormTitle(res.title);
    setFormDesc(res.description);
    setFormUrl(res.resourceUrl || '');
    setFormDuration(res.durationLabel || '');
    setFormNotes(res.notesMarkdown || '');
    setFormAudioTranscript(res.audioTranscript || '');
    setFormFlashcardsText(
      res.flashcards
        ? res.flashcards.map((c) => `${c.front} | ${c.back}${c.formula ? ` | ${c.formula}` : ''}`).join('\n')
        : ''
    );
    setFormSlidesText(
      res.slides
        ? res.slides.map((s) => `${s.title} :: ${s.bullets.join('; ')}`).join('\n')
        : ''
    );
    setFormQuizJson(res.quizQuestions ? JSON.stringify(res.quizQuestions, null, 2) : '');
    setEditorError(null);
    setEditorOpen(true);
  };

  const syncResourceToFirestoreIfAdmin = async (
    resource: DigitalLibraryResource,
    mode: 'upsert' | 'delete'
  ) => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;
    const docRef = doc(db, 'studyLibraryResources', resource.id);
    try {
      if (mode === 'delete') {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, {
          ...resource,
          uploadedByUid: user.uid,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      // Only log via structured handler when user is the configured admin
      if (user.email === 'tripathyumakanta3@gmail.com') {
        try {
          handleFirestoreError(
            err,
            mode === 'delete' ? OperationType.DELETE : OperationType.WRITE,
            `studyLibraryResources/${resource.id}`
          );
        } catch {
          // Server storage already succeeded; swallow after structured log
        }
      }
    }
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setEditorError(null);

    if (!formChapter.trim() || !formTitle.trim()) {
      setEditorError(
        isOr ? 'ଅଧ୍ୟାୟ ନାମ ଏବଂ ଶୀର୍ଷକ ଆବଶ୍ୟକ।' : 'Chapter name and resource title are required.'
      );
      return;
    }

    if (formUrl.trim() && !getSafeExternalUrl(formUrl)) {
      setEditorError(
        isOr ? 'URL ଟି https:// କିମ୍ବା http:// ରୁ ଆରମ୍ଭ ହେବା ଆବଶ୍ୟକ।' : 'Resource URL must start with https:// or http://.'
      );
      return;
    }

    let slides: LibrarySlide[] | undefined;
    if (formType === 'ppt' && formSlidesText.trim()) {
      slides = formSlidesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 30)
        .map((line, i) => {
          const [titlePart, bulletsPart] = line.split('::');
          return {
            title: (titlePart || `Slide ${i + 1}`).trim(),
            bullets: (bulletsPart || '')
              .split(';')
              .map((b) => b.trim())
              .filter(Boolean),
          };
        });
    }

    let flashcards: LibraryFlashcard[] | undefined;
    if (formType === 'flashcards' && formFlashcardsText.trim()) {
      flashcards = formFlashcardsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 60)
        .map((line, idx) => {
          const [front, back, formula] = line.split('|').map((s) => s.trim());
          return {
            id: `fc_${Date.now()}_${idx}`,
            front: front || '',
            back: back || '',
            ...(formula ? { formula } : {}),
          };
        })
        .filter((c) => c.front && c.back);
    }

    let quizQuestions: LibraryQuizQuestion[] | undefined;
    if (formType === 'quiz' && formQuizJson.trim()) {
      try {
        const parsed = JSON.parse(formQuizJson);
        if (!Array.isArray(parsed)) throw new Error('Quiz JSON must be an array.');
        quizQuestions = parsed as LibraryQuizQuestion[];
      } catch {
        setEditorError(
          isOr
            ? 'କୁଇଜ୍ JSON ଫର୍ମାଟ୍ ଠିକ୍ ନାହିଁ।'
            : 'Quiz JSON must be a valid array of { question, options, correctIndex, explanation }.'
        );
        return;
      }
    }

    setEditorSaving(true);
    try {
      const payload = {
        className: formClass,
        subject: formSubject,
        chapterName: formChapter.trim(),
        resourceType: formType,
        title: formTitle.trim(),
        description: formDesc.trim(),
        resourceUrl: formUrl.trim() || undefined,
        durationLabel: formDuration.trim() || undefined,
        notesMarkdown: formType === 'notes' ? formNotes : undefined,
        audioTranscript: formType === 'audio' ? formAudioTranscript : undefined,
        slides,
        flashcards,
        quizQuestions,
      };

      const url = editingId ? `/api/library/resources/${editingId}` : '/api/library/resources';
      const method = editingId ? 'PUT' : 'POST';

      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (resp.status === 401) {
        setAdminToken(null);
        throw new Error(data.error || 'Admin session expired. Please unlock again.');
      }
      if (!resp.ok || !data.resource) {
        throw new Error(data.error || 'Could not save resource.');
      }

      const savedResource = data.resource as DigitalLibraryResource;
      setResources((prev) =>
        editingId
          ? prev.map((r) => (r.id === editingId ? savedResource : r))
          : [savedResource, ...prev]
      );
      void syncResourceToFirestoreIfAdmin(savedResource, 'upsert');
      setClassFilter(savedResource.className);
      setSubjectFilter(savedResource.subject);
      setChapterFilter(savedResource.chapterName);
      setEditorOpen(false);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setEditorSaving(false);
    }
  };

  const handleDeleteResource = async (resource: DigitalLibraryResource) => {
    if (!adminToken) return;
    try {
      const resp = await fetch(`/api/library/resources/${resource.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (resp.status === 401) {
        setAdminToken(null);
        return;
      }
      if (!resp.ok) return;
      setResources((prev) => prev.filter((r) => r.id !== resource.id));
      void syncResourceToFirestoreIfAdmin(resource, 'delete');
    } catch {
      // ignore network failure
    }
  };

  const offlineSavedCount = Object.keys(offlineMap).length;

  useEffect(() => {
    onOfflineCountChange?.(offlineSavedCount);
  }, [offlineSavedCount, onOfflineCountChange]);

  return (
    <div className="space-y-5">
      {/* HEADER + CASCADING FILTERS + DISCREET ADMIN MANAGE LOCK */}
      {!hideFilters && (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800">
              <Library className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? 'ସ୍କୁଲ୍ ସହାୟକ ଡିଜିଟାଲ୍ ପାଠାଗାର · ଶ୍ରେଣୀ ୬–୧୦'
                  : 'School Sahayak Digital Repository · Classes 6–10'}
              </span>
              {!isOnline && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-800">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଅଫଲାଇନ୍ ମୋଡ୍' : 'Offline Mode'}</span>
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ (ଅଧ୍ୟାୟ ଭଣ୍ଡାର)' : 'Digital Library'}
            </h2>
            <p className="text-sm text-slate-600">
              {isOr
                ? 'ଶ୍ରେଣୀ, ବିଷୟ ଓ ଅଧ୍ୟାୟ ଅନୁସାରେ ସ୍ଲାଇଡ୍, ନୋଟ୍ସ, ଫ୍ଲାସ୍‌କାର୍ଡ, କୁଇଜ୍, ଅଡିଓ ଓ ଭିଡିଓ ପାଠ ପଢ଼ନ୍ତୁ ଏବଂ ଅଫଲାଇନ୍ ପାଇଁ ସଞ୍ଚୟ କରନ୍ତୁ।'
                : 'Browse curated Slides, Notes, Flashcards, Quizzes, Audio Overviews, and Video Lessons by Class, Subject, and Chapter — online or saved offline.'}
            </p>
          </div>

          {/* Discreet Admin Manage Lock Button (top-right) */}
          <div className="flex items-center gap-2 shrink-0 self-start">
            {adminToken ? (
              <>
                <button
                  type="button"
                  onClick={openAddResourceModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ନୂଆ ସାମଗ୍ରୀ ଯୋଡ଼ନ୍ତୁ' : 'Add Resource'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminToken(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? 'ଆଡମିନ୍ ଲକ୍ କରନ୍ତୁ' : 'Lock Admin'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleOpenAdminModal()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'ଆଡମିନ୍ ପରିଚାଳନା' : 'Admin Manage'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Cascading Filters: Class -> Subject -> Chapter + Offline Saved Toggle */}
        <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isOr ? 'ଶ୍ରେଣୀ (Class)' : 'Class (6–10)'}
            </label>
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value as LibraryClassName | 'ALL');
                setChapterFilter('ALL');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              <option value="ALL">{isOr ? 'ସବୁ ଶ୍ରେଣୀ (୬–୧୦)' : 'All Classes (6–10)'}</option>
              {LIBRARY_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isOr ? 'ବିଷୟ (Subject)' : 'Subject'}
            </label>
            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value as LibrarySubjectName | 'ALL');
                setChapterFilter('ALL');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              <option value="ALL">{isOr ? 'ସବୁ ବିଷୟ' : 'All Subjects'}</option>
              {LIBRARY_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isOr ? 'ଅଧ୍ୟାୟ (Chapter)' : 'Chapter'}
            </label>
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px] font-odia"
            >
              <option value="ALL">
                {isOr
                  ? `ସବୁ ଅଧ୍ୟାୟ (${availableChapters.length})`
                  : `All Chapters (${availableChapters.length})`}
              </option>
              {availableChapters.map((ch) => (
                <option key={ch.value} value={ch.value}>
                  {ch.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setOfflineOnly((v) => !v)}
            aria-pressed={offlineOnly}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
              offlineOnly
                ? 'border-emerald-800 bg-emerald-800 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {isOr ? 'ଅଫଲାଇନ୍ ସଞ୍ଚିତ' : 'Offline Saved'} ({offlineSavedCount})
            </span>
          </button>
        </div>

        {/* Synchronized Numbered Chapter & Topic Index after Class and Subject Selection */}
        {classFilter !== 'ALL' && subjectFilter !== 'ALL' && classSubjectVaultChapters.length > 0 && (
          <div className="pt-2">
            <NumberedChapterTopicsList
              chapters={classSubjectVaultChapters.map((ch, idx) => ({
                id: ch.chapterName,
                chapterNumber: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                chapter_number: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                chapter_title: ch.chapter_title || ch.chapterName,
                titleEn: ch.chapter_title || ch.chapterName,
                titleOr: ch.chapter_title || ch.chapterName,
                topics: cleanTopicList(ch.topics),
                pageRange: ch.pageRange,
                ingestionStatus: ch.ingestionStatus,
                isPartial: ch.isPartial,
                locked: ch.locked,
                topicsIndexed: ch.topicsIndexed,
              }))}
              isOr={isOr}
              heading={
                isOr
                  ? `${classFilter} · ${subjectFilter} — ଇଣ୍ଡେକ୍ସ ହୋଇଥିବା ଅଧ୍ୟାୟ ଓ ଟପିକ୍ (${classSubjectVaultChapters.length})`
                  : `${classFilter} · ${subjectFilter} — Indexed Chapters & Topics (${classSubjectVaultChapters.length})`
              }
              selectedChapterId={chapterFilter === 'ALL' ? undefined : chapterFilter}
              onSelectChapter={(ch) => setChapterFilter(ch.id)}
              maxHeightClass="max-h-60"
              compact
            />
          </div>
        )}
      </section>
      )}

      {/* LOADING / ERROR / EMPTY STATES */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 flex items-center justify-center gap-3 text-sm font-semibold text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>{isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ ଲୋଡ୍ ହେଉଛି...' : 'Loading Digital Library...'}</span>
        </div>
      ) : loadError ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-medium text-amber-950">
          {loadError}
        </div>
      ) : groupedByChapter.length === 0 ? (
        hideFilters ? null : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <Library className="w-10 h-10 text-slate-400 mx-auto" />
            <p className="text-base font-semibold text-slate-800">
              {effectiveOfflineOnly
                ? isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଫଲାଇନ୍ ସାମଗ୍ରୀ ସଞ୍ଚିତ ହୋଇନାହିଁ।'
                  : 'No materials saved for offline study under this filter yet.'
                : isOr
                  ? 'ଏହି ଶ୍ରେଣୀ ଓ ବିଷୟ ପାଇଁ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଧ୍ୟାୟ ଅପଲୋଡ୍ ହୋଇନାହିଁ।'
                  : 'No chapters uploaded for this Class and Subject yet.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setClassFilter('ALL');
                  setSubjectFilter('ALL');
                  setChapterFilter('ALL');
                  setOfflineOnly(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[42px]"
              >
                {isOr ? 'ସବୁ ଉପଲବ୍ଧ ଅଧ୍ୟାୟ ଦେଖନ୍ତୁ' : 'Show All Available Chapters'}
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-6">
          {groupedByChapter.map((group) => (
            <section
              key={`${group.className}-${group.subject}-${group.chapterName}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {group.className} · {group.subject} ·{' '}
                    <span className="font-mono-tabular">{group.items.length}</span>{' '}
                    {isOr ? 'ଟି ଅଧ୍ୟୟନ ଫର୍ମାଟ୍' : 'learning formats'}
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                    {group.chapterName}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.items.map((item) => {
                  const meta =
                    RESOURCE_TYPES.find((r) => r.id === item.resourceType) ?? RESOURCE_TYPES[0];
                  const Icon = meta.icon;
                  const isSavedOffline = Boolean(offlineMap[item.id]);
                  const isSavingThis = savingOfflineId === item.id;

                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-4 hover:bg-white hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${meta.accent}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-slate-500 truncate">
                              {isOr ? meta.labelOr : meta.labelEn}
                              {item.durationLabel ? ` · ${item.durationLabel}` : ''}
                            </p>
                            {isSavedOffline && (
                              <p className="text-[11px] font-semibold text-emerald-700">
                                {isOr ? '✓ ଅଫଲାଇନ୍ ଉପଲବ୍ଧ' : '✓ Available Offline'}
                              </p>
                            )}
                          </div>
                        </div>

                        <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                          {item.title}
                        </h4>
                        {item.description && (
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openResourceViewer(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap cursor-pointer min-h-[38px]"
                        >
                          <Play className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {item.resourceType === 'audio' || item.resourceType === 'video'
                              ? isOr
                                ? 'ଚଲାନ୍ତୁ'
                                : 'Play'
                              : item.resourceType === 'quiz' || item.resourceType === 'flashcards'
                                ? isOr
                                  ? 'ଅଭ୍ୟାସ କରନ୍ତୁ'
                                  : 'Practice'
                                : isOr
                                  ? 'ଖୋଲନ୍ତୁ'
                                  : 'Open'}
                          </span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSavingThis}
                            onClick={() => void handleToggleOfflineSave(item)}
                            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[38px] ${
                              isSavedOffline
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                            title={isSavedOffline ? 'Remove offline copy' : 'Save for offline study'}
                          >
                            {isSavingThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isSavedOffline
                                ? isOr
                                  ? 'ସଞ୍ଚିତ'
                                  : 'Saved'
                                : isOr
                                  ? 'ଅଫଲାଇନ୍'
                                  : 'Save Offline'}
                            </span>
                          </button>

                          {/* STRICT ADMIN-ONLY EDIT / DELETE CONTROLS */}
                          {adminToken && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditResourceModal(item)}
                                className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:text-emerald-800 cursor-pointer min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                                aria-label="Edit resource"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteResource(item)}
                                className="p-2 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                                aria-label="Delete resource"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* IN-APP RESOURCE VIEWER MODAL (PPT, NOTES, FLASHCARDS, QUIZ, AUDIO, VIDEO) */}
      {/* ===================================================================== */}
      {activeResource && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
        >
          <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  {activeResource.className} · {activeResource.subject} · {activeResource.chapterName}
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-950 mt-0.5">
                  {activeResource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setActiveResource(null);
                }}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center shrink-0"
                aria-label="Close viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {/* 1. PPT / SLIDES VIEWER */}
              {activeResource.resourceType === 'ppt' && (
                <div className="space-y-4">
                  {activeResource.slides && activeResource.slides.length > 0 ? (
                    <>
                      <div className="rounded-2xl bg-slate-950 text-white p-6 space-y-4 min-h-[260px] flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-slate-400 font-mono-tabular">
                            <span>{activeResource.chapterName}</span>
                            <span>
                              {viewerSlideIdx + 1} / {activeResource.slides.length}
                            </span>
                          </div>
                          <h4 className="text-xl font-bold">
                            {activeResource.slides[viewerSlideIdx]?.title}
                          </h4>
                          <ul className="space-y-2 text-sm sm:text-base text-slate-100">
                            {activeResource.slides[viewerSlideIdx]?.bullets.map((b, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-400 font-bold" aria-hidden="true">•</span>
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        {activeResource.slides[viewerSlideIdx]?.note && (
                          <p className="pt-3 border-t border-slate-800 text-xs text-slate-300">
                            {isOr ? 'ଟିପ୍ପଣୀ: ' : 'Note: '}
                            {activeResource.slides[viewerSlideIdx]?.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={viewerSlideIdx === 0}
                          onClick={() => setViewerSlideIdx((i) => Math.max(0, i - 1))}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>{isOr ? 'ପୂର୍ବ ସ୍ଲାଇଡ୍' : 'Previous'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={viewerSlideIdx + 1 >= activeResource.slides.length}
                          onClick={() =>
                            setViewerSlideIdx((i) =>
                              Math.min((activeResource.slides?.length ?? 1) - 1, i + 1)
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]"
                        >
                          <span>{isOr ? 'ପରବର୍ତ୍ତୀ ସ୍ଲାଇଡ୍' : 'Next'}</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  ) : null}

                  {getSafeExternalUrl(activeResource.resourceUrl) && (
                    <a
                      href={getSafeExternalUrl(activeResource.resourceUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm font-semibold hover:bg-emerald-100"
                    >
                      <span>{isOr ? 'ବାହ୍ୟ ସ୍ଲାଇଡ୍ ଲିଙ୍କ୍ ଖୋଲନ୍ତୁ' : 'Open External Presentation Link'}</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              )}

              {/* 2. STUDY NOTES VIEWER */}
              {activeResource.resourceType === 'notes' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeResource.notesMarkdown && (
                      <ReadAloudButton text={activeResource.notesMarkdown} lang={lang} />
                    )}
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                    >
                      <Printer className="w-4 h-4" />
                      <span>{isOr ? 'ପ୍ରିଣ୍ଟ / PDF' : 'Print / Save PDF'}</span>
                    </button>
                    {getSafeExternalUrl(activeResource.resourceUrl) && (
                      <a
                        href={getSafeExternalUrl(activeResource.resourceUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs sm:text-sm font-semibold"
                      >
                        <span>{isOr ? 'PDF ଖୋଲନ୍ତୁ' : 'Open Attached PDF'}</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                  {activeResource.notesMarkdown && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                      <CleanNotesRenderer markdown={activeResource.notesMarkdown} />
                    </div>
                  )}
                </div>
              )}

              {/* 3. INTERACTIVE FLASHCARDS VIEWER */}
              {activeResource.resourceType === 'flashcards' &&
                activeResource.flashcards &&
                activeResource.flashcards.length > 0 && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setViewerCardFlipped((f) => !f)}
                      className={`w-full text-left rounded-2xl border p-6 min-h-[220px] flex flex-col justify-between gap-4 cursor-pointer transition-colors ${
                        viewerCardFlipped
                          ? 'border-emerald-300 bg-emerald-50'
                          : 'border-slate-200 bg-slate-50 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>
                          {viewerCardFlipped
                            ? isOr
                              ? 'ଉତ୍ତର / ସଂଜ୍ଞା'
                              : 'Answer / Definition'
                            : isOr
                              ? 'ପ୍ରଶ୍ନ / ପଦ'
                              : 'Question / Term'}
                        </span>
                        <span className="font-mono-tabular">
                          {viewerCardIdx + 1} / {activeResource.flashcards.length}
                        </span>
                      </div>
                      <div className="space-y-3">
                        <p className="text-lg font-bold text-slate-900 leading-relaxed">
                          {viewerCardFlipped
                            ? activeResource.flashcards[viewerCardIdx]?.back
                            : activeResource.flashcards[viewerCardIdx]?.front}
                        </p>
                        {viewerCardFlipped && activeResource.flashcards[viewerCardIdx]?.formula && (
                          <p className="inline-block rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-mono text-sm font-bold text-emerald-900">
                            {activeResource.flashcards[viewerCardIdx]?.formula}
                          </p>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ଓଲଟାଇବା ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ' : 'Tap card to flip'}</span>
                      </p>
                    </button>

                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        disabled={viewerCardIdx === 0}
                        onClick={() => {
                          setViewerCardIdx((i) => Math.max(0, i - 1));
                          setViewerCardFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>{isOr ? 'ପୂର୍ବ' : 'Prev'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={viewerCardIdx + 1 >= activeResource.flashcards.length}
                        onClick={() => {
                          setViewerCardIdx((i) =>
                            Math.min((activeResource.flashcards?.length ?? 1) - 1, i + 1)
                          );
                          setViewerCardFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-800 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]"
                      >
                        <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next'}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

              {/* 4. INTERACTIVE QUIZ VIEWER */}
              {activeResource.resourceType === 'quiz' &&
                activeResource.quizQuestions &&
                activeResource.quizQuestions.length > 0 && (
                  <div className="space-y-4">
                    {activeResource.quizQuestions.map((q, qIdx) => {
                      const chosen = viewerQuizAnswers[qIdx];
                      const correct = chosen === q.correctIndex;
                      return (
                        <div
                          key={qIdx}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                        >
                          <p className="text-sm sm:text-base font-bold text-slate-900">
                            <span className="font-mono-tabular text-emerald-800 mr-1.5">
                              Q{qIdx + 1}.
                            </span>
                            {q.question}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              let cls = 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400';
                              if (viewerQuizSubmitted) {
                                if (oIdx === q.correctIndex) {
                                  cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                                } else if (chosen === oIdx) {
                                  cls = 'border-red-400 bg-red-50 text-red-900';
                                }
                              } else if (chosen === oIdx) {
                                cls = 'border-emerald-700 bg-emerald-800 text-white font-semibold';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  disabled={viewerQuizSubmitted}
                                  onClick={() =>
                                    setViewerQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                  }
                                  className={`text-left px-3 py-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer min-h-[42px] ${cls}`}
                                >
                                  {String.fromCharCode(65 + oIdx)}. {opt}
                                </button>
                              );
                            })}
                          </div>
                          {viewerQuizSubmitted && (
                            <div className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 pt-1">
                              {correct ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                              ) : (
                                <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                              )}
                              <span>{q.explanation}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between pt-2">
                      {viewerQuizSubmitted ? (
                        <>
                          <p className="text-sm font-bold text-emerald-900 font-mono-tabular">
                            {isOr ? 'ଆପଣଙ୍କ ସ୍କୋର୍:' : 'Score:'}{' '}
                            {activeResource.quizQuestions.reduce(
                              (acc, q, idx) => (viewerQuizAnswers[idx] === q.correctIndex ? acc + 1 : acc),
                              0
                            )}{' '}
                            / {activeResource.quizQuestions.length}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setViewerQuizAnswers({});
                              setViewerQuizSubmitted(false);
                            }}
                            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold cursor-pointer min-h-[42px]"
                          >
                            {isOr ? 'ପୁନଃ ଚେଷ୍ଟା' : 'Retry'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={Object.keys(viewerQuizAnswers).length === 0}
                          onClick={() => setViewerQuizSubmitted(true)}
                          className="ml-auto px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer min-h-[44px]"
                        >
                          {isOr ? 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ' : 'Check Answers'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {/* 5. AUDIO OVERVIEW PLAYER */}
              {activeResource.resourceType === 'audio' && (
                <LibraryAudioPlayer
                  resource={activeResource}
                  cachedAudioDataUrl={offlineMap[activeResource.id]?.cachedAudioDataUrl}
                  lang={lang}
                  onAudioGenerated={(dataUrl) => {
                    if (offlineMap[activeResource.id]) {
                      void saveLibraryResourceOffline(activeResource, dataUrl).then((saved) => {
                        setOfflineMap((prev) => ({ ...prev, [activeResource.id]: saved }));
                      });
                    }
                  }}
                />
              )}

              {/* 6. VIDEO OVERVIEW PLAYER */}
              {activeResource.resourceType === 'video' && (() => {
                const embed = resolveVideoEmbed(activeResource.resourceUrl);
                const safeLink = getSafeExternalUrl(activeResource.resourceUrl);
                return (
                  <div className="space-y-4">
                    {embed.kind === 'iframe' ? (
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                        <iframe
                          src={embed.src}
                          title={activeResource.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </div>
                    ) : embed.kind === 'video' ? (
                      <video
                        controls
                        src={embed.src}
                        className="w-full rounded-xl border border-slate-200 bg-slate-950 max-h-[420px]"
                      />
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                        {isOr
                          ? 'ଏହି ଭିଡିଓ ବାହ୍ୟ ଲିଙ୍କ୍ ରେ ଉପଲବ୍ଧ।'
                          : 'This video lesson opens directly in your browser.'}
                      </div>
                    )}
                    {safeLink && (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <span>{isOr ? 'ଭିଡିଓ ଲିଙ୍କ୍ ଖୋଲନ୍ତୁ' : 'Open Video Link'}</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADMIN PIN UNLOCK / FIRST-RUN SETUP MODAL                              */}
      {/* ===================================================================== */}
      {adminModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleAdminAuthSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                <h3 className="text-lg font-bold text-slate-900">
                  {adminAuthMode === 'setup_required'
                    ? isOr
                      ? 'ଆଡମିନ୍ PIN ସେଟ୍ କରନ୍ତୁ (ପ୍ରଥମ ଥର)'
                      : 'Set Digital Library Admin PIN'
                    : isOr
                      ? 'ଆଡମିନ୍ ପରିଚାଳନା ଅନଲକ୍ କରନ୍ତୁ'
                      : 'Unlock Admin Manage Mode'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adminAuthMode === 'loading' ? (
              <div className="py-6 flex items-center justify-center gap-2 text-sm text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking admin status...</span>
              </div>
            ) : (
              <>
                <p className="text-xs sm:text-sm text-slate-600">
                  {adminAuthMode === 'setup_required'
                    ? isOr
                      ? 'ପ୍ରଥମ ଥର ପାଇଁ ଏକ ସୁରକ୍ଷିତ ଆଡମିନ୍ PIN (୪–୩୨ ଅକ୍ଷର) ବାଛନ୍ତୁ। ଏହା ସର୍ଭରରେ ଏନକ୍ରିପ୍ଟ ହୋଇ ସଞ୍ଚିତ ରହିବ।'
                      : 'First-run setup: choose a secure Admin PIN (4–32 characters) to protect library uploads and edits.'
                    : isOr
                      ? 'ଅଧ୍ୟାୟ ସାମଗ୍ରୀ ଯୋଡ଼ିବା, ସମ୍ପାଦନ କରିବା କିମ୍ବା ହଟାଇବା ପାଇଁ ଆଡମିନ୍ PIN ଦିଅନ୍ତୁ।'
                      : 'Enter your Admin PIN to upload, edit, or delete Digital Library chapter resources.'}
                </p>

                <div className="space-y-3">
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={isOr ? 'ଆଡମିନ୍ PIN ଲେଖନ୍ତୁ' : 'Enter Admin PIN'}
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 min-h-[46px]"
                  />
                  {adminAuthMode === 'setup_required' && (
                    <input
                      type="password"
                      value={pinConfirmInput}
                      onChange={(e) => setPinConfirmInput(e.target.value)}
                      placeholder={isOr ? 'PIN ପୁଣି ଥରେ ଲେଖନ୍ତୁ' : 'Confirm Admin PIN'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 min-h-[46px]"
                    />
                  )}
                </div>

                {adminAuthError && (
                  <p role="alert" className="text-sm font-medium text-red-700">
                    {adminAuthError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAdminModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer min-h-[44px]"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={adminAuthBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[44px]"
                  >
                    {adminAuthBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {adminAuthMode === 'setup_required'
                        ? isOr
                          ? 'PIN ସେଟ୍ ଓ ଅନଲକ୍'
                          : 'Set PIN & Unlock'
                        : isOr
                          ? 'ଅନଲକ୍ କରନ୍ତୁ'
                          : 'Unlock'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADMIN ADD / EDIT CHAPTER RESOURCE MODAL                               */}
      {/* ===================================================================== */}
      {editorOpen && adminToken && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
        >
          <form
            onSubmit={handleSaveResource}
            className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {editingId
                  ? isOr
                    ? 'ଅଧ୍ୟାୟ ସାମଗ୍ରୀ ସମ୍ପାଦନ'
                    : 'Edit Chapter Resource'
                  : isOr
                    ? 'ନୂଆ ଅଧ୍ୟାୟ ସାମଗ୍ରୀ ଯୋଡ଼ନ୍ତୁ'
                    : 'Add Chapter Resource'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                  <select
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value as LibraryClassName)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[42px]"
                  >
                    {LIBRARY_CLASSES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                  <select
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value as LibrarySubjectName)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[42px]"
                  >
                    {LIBRARY_SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Format</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as LibraryResourceType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[42px]"
                  >
                    {RESOURCE_TYPES.map((r) => (
                      <option key={r.id} value={r.id}>{r.labelEn}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Chapter Name *</label>
                  <input
                    type="text"
                    required
                    value={formChapter}
                    onChange={(e) => setFormChapter(e.target.value)}
                    placeholder="e.g., Matter in Our Surroundings"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Resource Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Chapter Revision Notes"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Resource URL (Optional — https:// YouTube, Drive, PDF, Audio)
                  </label>
                  <input
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Duration / Label</label>
                  <input
                    type="text"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    placeholder="e.g., 6 Slides / 5 min"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Short Description</label>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Brief overview for students..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm min-h-[42px]"
                />
              </div>

              {formType === 'notes' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Study Notes (Markdown / Plain Text)</label>
                  <textarea
                    rows={5}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="# Chapter Title&#10;- Key point 1&#10;- Key point 2"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm font-mono"
                  />
                </div>
              )}

              {formType === 'ppt' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Slides (one per line: Slide Title :: Bullet 1; Bullet 2; Bullet 3)
                  </label>
                  <textarea
                    rows={4}
                    value={formSlidesText}
                    onChange={(e) => setFormSlidesText(e.target.value)}
                    placeholder="1. Introduction :: Point A; Point B; Point C"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm font-mono"
                  />
                </div>
              )}

              {formType === 'flashcards' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Flashcards (one per line: Question | Answer | Optional Formula)
                  </label>
                  <textarea
                    rows={4}
                    value={formFlashcardsText}
                    onChange={(e) => setFormFlashcardsText(e.target.value)}
                    placeholder="What is Ohm's Law? | V is directly proportional to I at constant temperature | V = I * R"
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm font-mono"
                  />
                </div>
              )}

              {formType === 'quiz' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Quiz Questions JSON Array
                  </label>
                  <textarea
                    rows={4}
                    value={formQuizJson}
                    onChange={(e) => setFormQuizJson(e.target.value)}
                    placeholder='[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]'
                    className="w-full rounded-xl border border-slate-300 p-3 text-xs font-mono"
                  />
                </div>
              )}

              {formType === 'audio' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Audio Overview Transcript (enables offline reading & built-in audio playback)
                  </label>
                  <textarea
                    rows={4}
                    value={formAudioTranscript}
                    onChange={(e) => setFormAudioTranscript(e.target.value)}
                    placeholder="Paste spoken chapter overview script..."
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                  />
                </div>
              )}

              {editorError && (
                <p role="alert" className="text-sm font-medium text-red-700">
                  {editorError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editorSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[42px]"
              >
                {editorSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{editingId ? 'Save Changes' : 'Publish to Library'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
