import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookHeart,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Delete,
  ImagePlus,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { createSpeechRecognition, type SpeechRecognitionLike } from '../../utils/speech';
import {
  buildDemoDiaryEntries,
  compressDiaryPhoto,
  DEFAULT_DEMO_PIN,
  deleteDiaryEntryById,
  DIARY_QUICK_TAGS,
  DIARY_STAR_LABELS,
  formatDiaryDateReadable,
  formatDiaryMonthLabel,
  getDiaryTodayIso,
  getQuickTagMeta,
  loadAllDiaryEntries,
  loadDiaryPinSettings,
  putDiaryEntry,
  replaceAllDiaryEntries,
  saveDiaryPinSettings,
  SECURITY_QUESTION_PRESETS,
  verifyDiaryPin,
  verifyDiaryRecoveryAnswer,
  type DiaryEntry,
  type DiaryPhotoAttachment,
  type DiaryPinSettings,
  type DiaryQuickTagId,
  type DiaryStarRating,
} from '../../utils/diaryStorage';

interface DailyDiaryPanelProps {
  lang: Language;
}

type LockScreenMode = 'unlock' | 'setup' | 'recover';

export function DailyDiaryPanel({ lang }: DailyDiaryPanelProps) {
  const isOr = lang === 'or';

  // PIN Lock & Security State
  const [pinSettings, setPinSettings] = useState<DiaryPinSettings | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [lockMode, setLockMode] = useState<LockScreenMode>('unlock');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccessMsg, setPinSuccessMsg] = useState<string | null>(null);

  // PIN Setup / Change / Recovery Form State
  const [showPinSettingsDrawer, setShowPinSettingsDrawer] = useState(false);
  const [newPinValue, setNewPinValue] = useState('');
  const [confirmPinValue, setConfirmPinValue] = useState('');
  const [secQuestionInput, setSecQuestionInput] = useState(SECURITY_QUESTION_PRESETS[0].en);
  const [secAnswerInput, setSecAnswerInput] = useState('');
  const [recoveryAnswerInput, setRecoveryAnswerInput] = useState('');

  // Diary Entries State (IndexedDB backed)
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);

  // Daily Entry Editor State
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState<string>(() => getDiaryTodayIso());
  const [entryRating, setEntryRating] = useState<DiaryStarRating>(4);
  const [selectedTags, setSelectedTags] = useState<DiaryQuickTagId[]>([]);
  const [highlights, setHighlights] = useState('');
  const [reflection, setReflection] = useState('');
  const [photos, setPhotos] = useState<DiaryPhotoAttachment[]>([]);
  const [compressingPhotos, setCompressingPhotos] = useState(false);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);

  // Voice-to-Text for Highlights or Reflection
  const [listeningField, setListeningField] = useState<'highlights' | 'reflection' | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Archive Filter & Timeline State
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterStar, setFilterStar] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Load PIN config on mount
  useEffect(() => {
    let active = true;
    void loadDiaryPinSettings().then((cfg) => {
      if (!active) return;
      setPinSettings(cfg);
      setSecQuestionInput(cfg.securityQuestion);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load IndexedDB entries only after unlocking (Privacy First!)
  useEffect(() => {
    if (!isUnlocked) return;
    let active = true;
    setLoadingEntries(true);
    void loadAllDiaryEntries()
      .then((list) => {
        if (!active) return;
        setEntries(list);
        if (list.length > 0 && !expandedEntryId) {
          setExpandedEntryId(list[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingEntries(false);
      });
    return () => {
      active = false;
    };
  }, [isUnlocked]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
    };
  }, []);

  // Attempt PIN verification once 4 digits are entered
  const attemptUnlock = useCallback(
    async (candidatePin: string) => {
      if (!pinSettings) return;
      const ok = await verifyDiaryPin(candidatePin, pinSettings);
      if (ok) {
        setPinError(null);
        setPinInput('');
        setIsUnlocked(true);
      } else {
        setPinError(
          isOr
            ? 'ଭୁଲ୍ ୪-ଅଙ୍କ ବିଶିଷ୍ଟ PIN। ଦୟାକରି ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
            : 'Incorrect 4-digit PIN. Please try again.'
        );
        window.setTimeout(() => setPinInput(''), 260);
      }
    },
    [pinSettings, isOr]
  );

  const handleKeypadDigit = useCallback(
    (digit: string) => {
      if (pinInput.length >= 4) return;
      setPinError(null);
      const next = `${pinInput}${digit}`;
      setPinInput(next);
      if (next.length === 4) {
        void attemptUnlock(next);
      }
    },
    [pinInput, attemptUnlock]
  );

  const handleKeypadBackspace = useCallback(() => {
    setPinError(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, []);

  // Allow keyboard numeric entry on the lock screen
  useEffect(() => {
    if (isUnlocked || lockMode !== 'unlock') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKeypadDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeypadBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUnlocked, lockMode, handleKeypadDigit, handleKeypadBackspace]);

  const handleLockDiary = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setListeningField(null);
    setIsUnlocked(false);
    setShowPinSettingsDrawer(false);
    setLockMode('unlock');
    setPinInput('');
    setPinError(null);
    setPinSuccessMsg(null);
  };

  // Save new custom 4-digit PIN + security question (works from Setup, Recovery, or Settings)
  const handleSaveCustomPin = async (e: React.FormEvent, requireRecoveryAnswer = false) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccessMsg(null);

    if (requireRecoveryAnswer && pinSettings) {
      const ok = await verifyDiaryRecoveryAnswer(recoveryAnswerInput, pinSettings);
      if (!ok) {
        setPinError(
          isOr
            ? 'ସୁରକ୍ଷା ପ୍ରଶ୍ନର ଉତ୍ତର ମେଳ ଖାଉନାହିଁ। ପୁନଃ ଯାଞ୍ଚ କରନ୍ତୁ।'
            : 'Security answer did not match. Please try again.'
        );
        return;
      }
    }

    if (!/^\d{4}$/.test(newPinValue)) {
      setPinError(
        isOr ? 'ଦୟାକରି ଠିକ୍ ୪ଟି ସଂଖ୍ୟା (0-9) ବିଶିଷ୍ଟ PIN ଦିଅନ୍ତୁ।' : 'Please enter an exact 4-digit numeric PIN.'
      );
      return;
    }

    if (newPinValue !== confirmPinValue) {
      setPinError(
        isOr ? 'ଦୁଇଟି PIN ସମାନ ନୁହେଁ। ପୁନଃ ଲେଖନ୍ତୁ।' : 'PIN and Confirm PIN do not match.'
      );
      return;
    }

    const answerToStore = secAnswerInput.trim() || (requireRecoveryAnswer ? recoveryAnswerInput.trim() : '');
    if (!answerToStore) {
      setPinError(
        isOr
          ? 'ଭବିଷ୍ୟତରେ PIN ପୁନରୁଦ୍ଧାର ପାଇଁ ସୁରକ୍ଷା ଉତ୍ତର ଲେଖନ୍ତୁ।'
          : 'Please enter a short recovery answer in case you forget your PIN.'
      );
      return;
    }

    const updated = await saveDiaryPinSettings(newPinValue, secQuestionInput, answerToStore);
    setPinSettings(updated);
    setNewPinValue('');
    setConfirmPinValue('');
    setSecAnswerInput('');
    setRecoveryAnswerInput('');
    setPinInput('');
    setPinSuccessMsg(
      isOr
        ? 'ଆପଣଙ୍କ ନୂଆ ୪-ଅଙ୍କ PIN ସୁରକ୍ଷିତ ଭାବେ ସେଭ୍ ହୋଇଛି!'
        : 'Your new 4-digit PIN and recovery question have been saved.'
    );

    if (!isUnlocked) {
      setLockMode('unlock');
      setIsUnlocked(true);
    } else {
      setShowPinSettingsDrawer(false);
    }
  };

  // Quick-select reflection chip toggle (appends/removes clean sentence cleanly)
  const handleToggleQuickTag = (tagId: DiaryQuickTagId) => {
    const meta = getQuickTagMeta(tagId);
    const sentence = isOr ? meta.sentenceOr : meta.sentenceEn;
    const isAlreadySelected = selectedTags.includes(tagId);

    if (isAlreadySelected) {
      setSelectedTags((prev) => prev.filter((id) => id !== tagId));
    } else {
      setSelectedTags((prev) => [...prev, tagId]);
      setReflection((prev) => {
        const trimmed = prev.trim();
        if (trimmed.includes(sentence)) return prev;
        return trimmed ? `${trimmed} ${sentence}` : sentence;
      });
    }
  };

  // Voice-to-text for Highlights or Reflection
  const handleToggleVoiceField = (field: 'highlights' | 'reflection') => {
    if (listeningField === field) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListeningField(null);
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }

    const rec = createSpeechRecognition(lang);
    if (!rec) {
      setEditorNotice(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ ଭଏସ୍ ଟାଇପିଂ ଉପଲବ୍ଧ ନାହିଁ — ଦୟାକରି ଟାଇପ୍ କରନ୍ତୁ।'
          : 'Voice-to-text is not supported in this browser — please type directly.'
      );
      return;
    }

    recognitionRef.current = rec;
    setEditorNotice(null);
    setListeningField(field);

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript?.trim() || '';
      setListeningField(null);
      if (!spoken) return;
      if (field === 'highlights') {
        setHighlights((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      } else {
        setReflection((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      }
    };

    rec.onerror = () => {
      setListeningField(null);
      setEditorNotice(
        isOr ? 'ସ୍ୱର ସ୍ପଷ୍ଟ ଭାବେ ଶୁଣାଗଲା ନାହିଁ।' : 'Could not capture voice clearly. Please try again.'
      );
    };

    rec.onend = () => {
      setListeningField(null);
    };

    try {
      rec.start();
    } catch {
      setListeningField(null);
    }
  };

  // Photo attachment handler (max 3 photos, auto-compressed client-side to max 800px width)
  const handlePhotoFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = Math.max(0, 3 - photos.length);
    if (remainingSlots === 0) {
      setEditorNotice(
        isOr ? 'ପ୍ରତି ଡାଏରୀ ଏଣ୍ଟ୍ରିରେ ସର୍ବାଧିକ ୩ଟି ଫଟୋ ଯୋଡ଼ିପାରିବେ।' : 'You can attach up to 3 photos per diary entry.'
      );
      return;
    }

    setCompressingPhotos(true);
    setEditorNotice(null);
    const filesToProcess = Array.from(fileList).slice(0, remainingSlots);
    const added: DiaryPhotoAttachment[] = [];

    for (const file of filesToProcess) {
      try {
        const compressed = await compressDiaryPhoto(file, 800, 0.78);
        added.push(compressed);
      } catch {
        // Skip invalid file
      }
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added].slice(0, 3));
    }
    setCompressingPhotos(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  // Save / Update Diary Entry in IndexedDB
  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!highlights.trim() && !reflection.trim() && selectedTags.length === 0 && photos.length === 0) {
      setEditorNotice(
        isOr
          ? 'ଦୟାକରି ଗୋଟିଏ କ୍ୱିକ୍-ଟ୍ୟାଗ୍ ବାଛନ୍ତୁ କିମ୍ବା ଦିନର ମୁଖ୍ୟ ଘଟଣା ଲେଖନ୍ତୁ।'
          : 'Please tap a quick reflection chip or write a brief highlight before saving.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const existingForId = editingEntryId
      ? entries.find((item) => item.id === editingEntryId)
      : undefined;

    const savedEntry: DiaryEntry = {
      id: editingEntryId || `diary-${Date.now()}`,
      date: entryDate || getDiaryTodayIso(),
      rating: entryRating,
      tags: selectedTags,
      highlights: highlights.trim(),
      reflection: reflection.trim(),
      photos,
      createdAt: existingForId?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    await putDiaryEntry(savedEntry);

    setEntries((prev) => {
      const exists = prev.some((item) => item.id === savedEntry.id);
      const next = exists
        ? prev.map((item) => (item.id === savedEntry.id ? savedEntry : item))
        : [savedEntry, ...prev];
      return [...next].sort(
        (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
      );
    });

    setExpandedEntryId(savedEntry.id);
    setEditingEntryId(null);
    setEntryDate(getDiaryTodayIso());
    setEntryRating(4);
    setSelectedTags([]);
    setHighlights('');
    setReflection('');
    setPhotos([]);
    setEditorNotice(
      existingForId
        ? isOr
          ? 'ଡାଏରୀ ସ୍ମୃତି ସଫଳତାର ସହ ଅପଡେଟ୍ ହୋଇଛି।'
          : 'Diary memory updated offline in IndexedDB.'
        : isOr
        ? 'ଆଜିର ଡାଏରୀ ସ୍ମୃତି ସୁରକ୍ଷିତ ଭାବେ ସେଭ୍ ହୋଇଛି।'
        : 'Diary entry saved securely offline.'
    );
  };

  const handleEditEntry = (entry: DiaryEntry) => {
    setEditingEntryId(entry.id);
    setEntryDate(entry.date);
    setEntryRating(entry.rating);
    setSelectedTags(entry.tags);
    setHighlights(entry.highlights);
    setReflection(entry.reflection);
    setPhotos(entry.photos || []);
    setEditorNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingEntryId(null);
    setEntryDate(getDiaryTodayIso());
    setEntryRating(4);
    setSelectedTags([]);
    setHighlights('');
    setReflection('');
    setPhotos([]);
    setEditorNotice(null);
  };

  const handleConfirmDelete = async (id: string) => {
    await deleteDiaryEntryById(id);
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (editingEntryId === id) handleCancelEdit();
    if (expandedEntryId === id) setExpandedEntryId(null);
    setPendingDeleteId(null);
  };

  const handleRestoreDemoEntries = async () => {
    const demo = buildDemoDiaryEntries();
    await replaceAllDiaryEntries(demo);
    setEntries(demo);
    setExpandedEntryId(demo[0]?.id || null);
    setEditorNotice(
      isOr ? 'ନମୁନା ଡାଏରୀ ସ୍ମୃତି ପୁନଃସ୍ଥାପିତ ହୋଇଛି।' : 'Sample diary entries restored.'
    );
  };

  // Dynamic Month & Year filter options
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const item of entries) {
      if (item.date && item.date.length >= 7) {
        set.add(item.date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  // Filtered chronological timeline
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterMonth !== 'all' && !item.date.startsWith(filterMonth)) return false;
      if (filterStar !== 'all' && item.rating !== Number(filterStar)) return false;
      if (!q) return true;
      const tagStrings = item.tags
        .map((id) => {
          const m = getQuickTagMeta(id);
          return `${m.labelEn} ${m.labelOr}`;
        })
        .join(' ')
        .toLowerCase();
      return (
        item.highlights.toLowerCase().includes(q) ||
        item.reflection.toLowerCase().includes(q) ||
        item.date.includes(q) ||
        tagStrings.includes(q)
      );
    });
  }, [entries, filterMonth, filterStar, searchQuery]);

  const averageRating = useMemo(() => {
    if (entries.length === 0) return '0.0';
    const sum = entries.reduce((acc, item) => acc + item.rating, 0);
    return (sum / entries.length).toFixed(1);
  }, [entries]);

  // ============================================================================
  // VIEW 1: PIN LOCK SECURITY SCREEN (PRIVACY FIRST)
  // ============================================================================
  if (!isUnlocked) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 max-w-lg mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
            {isOr ? 'ବ୍ୟକ୍ତିଗତ ଦୈନିକ ଡାଏରୀ (PIN ସୁରକ୍ଷିତ)' : 'Private Daily Diary'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            {lockMode === 'unlock'
              ? isOr
                ? 'ଆପଣଙ୍କ ସ୍ମୃତି ଦେଖିବା ପାଇଁ ୪-ଅଙ୍କ PIN ଦିଅନ୍ତୁ (୧୦୦% ଅଫଲାଇନ୍)'
                : 'Enter your 4-digit PIN to unlock entries · Stored privately offline'
              : lockMode === 'setup'
              ? isOr
                ? 'ଆପଣଙ୍କ ନିଜର ୪-ଅଙ୍କ PIN ଓ ସୁରକ୍ଷା ପ୍ରଶ୍ନ ସେଟ୍ କରନ୍ତୁ'
                : 'Set your personal 4-digit PIN and recovery security question'
              : isOr
              ? 'ସୁରକ୍ଷା ପ୍ରଶ୍ନର ଉତ୍ତର ଦେଇ ନୂଆ PIN ସେଟ୍ କରନ୍ତୁ'
              : 'Answer your security question to reset your 4-digit PIN'}
          </p>
        </div>

        {lockMode === 'unlock' && (
          <div className="space-y-5">
            {/* 4-Digit PIN Dots */}
            <div
              className="flex items-center justify-center gap-4 py-1"
              aria-label={`PIN entered: ${pinInput.length} of 4 digits`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pinInput.length;
                return (
                  <span
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-colors ${
                      filled
                        ? 'bg-emerald-800 border-emerald-800'
                        : 'bg-white border-slate-300'
                    }`}
                  />
                );
              })}
            </div>

            {pinError && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2 text-center"
              >
                {pinError}
              </p>
            )}

            {/* Clean 3x4 PIN Keypad */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadDigit(digit)}
                  className="app-tactile h-14 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-xl font-bold font-mono-tabular text-slate-950 cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setPinError(null);
                }}
                className="app-tactile h-14 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
              >
                {isOr ? 'ସଫା' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={() => handleKeypadDigit('0')}
                className="app-tactile h-14 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-xl font-bold font-mono-tabular text-slate-950 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleKeypadBackspace}
                aria-label="Backspace"
                className="app-tactile h-14 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {/* Demo PIN Hint (shown cleanly when using default demo PIN) */}
            {pinSettings?.isDefaultDemoPin && (
              <p className="text-center text-xs text-slate-500 font-mono-tabular">
                {isOr
                  ? `ଡେମୋ PIN: ${DEFAULT_DEMO_PIN} — ସେଟିଂସ୍‌ରେ ବଦଳାନ୍ତୁ`
                  : `Demo PIN: ${DEFAULT_DEMO_PIN} — Change in Settings`}
              </p>
            )}

            {/* Quick links for First-Time Custom Setup or Forgot PIN */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs">
              {pinSettings?.isDefaultDemoPin && (
                <button
                  type="button"
                  onClick={() => {
                    setLockMode('setup');
                    setPinError(null);
                  }}
                  className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  {isOr ? 'ନିଜର ନୂଆ PIN ସେଟ୍ କରନ୍ତୁ' : 'Set My Own PIN Now'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLockMode('recover');
                  setPinError(null);
                }}
                className="font-semibold text-slate-600 hover:text-slate-950 hover:underline cursor-pointer"
              >
                {isOr ? 'PIN ଭୁଲିଗଲେ? (ପୁନରୁଦ୍ଧାର)' : 'Forgot PIN? Reset via Security Question'}
              </button>
            </div>
          </div>
        )}

        {(lockMode === 'setup' || lockMode === 'recover') && (
          <form
            onSubmit={(e) => void handleSaveCustomPin(e, lockMode === 'recover')}
            className="space-y-4"
          >
            {lockMode === 'recover' && pinSettings && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ଆପଣଙ୍କ ସୁରକ୍ଷା ପ୍ରଶ୍ନ:' : 'Your Security Question:'}
                </p>
                <p className="text-sm font-bold text-slate-900">{pinSettings.securityQuestion}</p>
                <input
                  type="text"
                  required
                  value={recoveryAnswerInput}
                  onChange={(e) => setRecoveryAnswerInput(e.target.value)}
                  placeholder={
                    pinSettings.isDefaultDemoPin
                      ? isOr
                        ? 'ଉତ୍ତର ଲେଖନ୍ତୁ (ଡେମୋ ଉତ୍ତର: odisha)'
                        : 'Enter your answer (Demo answer: odisha)'
                      : isOr
                      ? 'ଆପଣଙ୍କ ସୁରକ୍ଷା ଉତ୍ତର ଲେଖନ୍ତୁ'
                      : 'Enter your saved answer'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[42px]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ନୂଆ ୪-ଅଙ୍କ PIN *' : 'New 4-Digit PIN *'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={newPinValue}
                  onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-lg font-mono-tabular tracking-widest text-slate-950 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'PIN ନିଶ୍ଚିତ କରନ୍ତୁ *' : 'Confirm PIN *'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={confirmPinValue}
                  onChange={(e) => setConfirmPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-lg font-mono-tabular tracking-widest text-slate-950 min-h-[44px]"
                />
              </div>
            </div>

            {lockMode === 'setup' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ସୁରକ୍ଷା ପ୍ରଶ୍ନ (PIN ପୁନରୁଦ୍ଧାର ପାଇଁ)' : 'Recovery Security Question'}
                  </label>
                  <select
                    value={secQuestionInput}
                    onChange={(e) => setSecQuestionInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                  >
                    {SECURITY_QUESTION_PRESETS.map((q) => (
                      <option key={q.en} value={isOr ? q.or : q.en}>
                        {isOr ? q.or : q.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ସୁରକ୍ଷା ଉତ୍ତର *' : 'Recovery Answer *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={secAnswerInput}
                    onChange={(e) => setSecAnswerInput(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: କଟକ / ପୁରୀ' : 'e.g., Cuttack, Puri, Mango'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                  />
                </div>
              </>
            )}

            {pinError && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2"
              >
                {pinError}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setLockMode('unlock');
                  setPinError(null);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
              >
                {isOr ? 'ପଛକୁ ଫେରନ୍ତୁ' : 'Back to Keypad'}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[42px]"
              >
                <Unlock className="w-4 h-4" />
                <span>{isOr ? 'PIN ସେଭ୍ କରି ଖୋଲନ୍ତୁ' : 'Save PIN & Unlock'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  // ============================================================================
  // VIEW 2: UNLOCKED DAILY DIARY WORKSPACE
  // ============================================================================
  return (
    <div className="space-y-6">
      {/* TOP BAR: DIARY SUMMARY + PIN SETTINGS + LOCK DIARY BUTTON */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
              <BookHeart className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                {isOr ? 'ବ୍ୟକ୍ତିଗତ ଦୈନିକ ଡାଏରୀ' : 'Personal Daily Diary'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-mono-tabular">
                <span>
                  {entries.length} {isOr ? 'ଟି ସ୍ମୃତି' : 'memories saved'}
                </span>
                <span aria-hidden="true"> · </span>
                <span>
                  {isOr ? 'ହାରାହାରି:' : 'Avg:'} {averageRating}★
                </span>
                <span aria-hidden="true"> · </span>
                <span>{isOr ? '୧୦୦% ଅଫଲାଇନ୍ IndexedDB' : '100% offline IndexedDB'}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowPinSettingsDrawer((v) => !v);
                setPinError(null);
                setPinSuccessMsg(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Settings2 className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'PIN ସେଟିଂସ୍' : 'PIN Settings'}</span>
            </button>

            <button
              type="button"
              onClick={handleLockDiary}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs sm:text-sm font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଡାଏରୀ ଲକ୍ କରନ୍ତୁ' : 'Lock Diary'}</span>
            </button>
          </div>
        </div>

        {pinSuccessMsg && (
          <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
            <span>{pinSuccessMsg}</span>
          </p>
        )}

        {/* COLLAPSIBLE PIN & SECURITY QUESTION SETTINGS DRAWER */}
        {showPinSettingsDrawer && (
          <form
            onSubmit={(e) => void handleSaveCustomPin(e, false)}
            className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-emerald-800" />
                <span>
                  {isOr ? '୪-ଅଙ୍କ PIN ଓ ସୁରକ୍ଷା ପ୍ରଶ୍ନ ବଦଳାନ୍ତୁ' : 'Change 4-Digit PIN & Recovery Question'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPinSettingsDrawer(false)}
                aria-label="Close PIN settings"
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ନୂଆ ୪-ଅଙ୍କ PIN *' : 'New 4-Digit PIN *'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={newPinValue}
                  onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular tracking-widest text-slate-950 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'PIN ନିଶ୍ଚିତ କରନ୍ତୁ *' : 'Confirm PIN *'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={confirmPinValue}
                  onChange={(e) => setConfirmPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular tracking-widest text-slate-950 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ସୁରକ୍ଷା ପ୍ରଶ୍ନ' : 'Security Question'}
                </label>
                <select
                  value={secQuestionInput}
                  onChange={(e) => setSecQuestionInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-950 min-h-[42px]"
                >
                  {SECURITY_QUESTION_PRESETS.map((q) => (
                    <option key={q.en} value={isOr ? q.or : q.en}>
                      {isOr ? q.or : q.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ସୁରକ୍ଷା ଉତ୍ତର *' : 'Security Answer *'}
                </label>
                <input
                  type="text"
                  required
                  value={secAnswerInput}
                  onChange={(e) => setSecAnswerInput(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: ପୁରୀ / କଟକ' : 'e.g., Puri, Cuttack'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[42px]"
                />
              </div>
            </div>

            {pinError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {pinError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPinSettingsDrawer(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[38px]"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[38px]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isOr ? 'PIN ଅପଡେଟ୍ କରନ୍ତୁ' : 'Update PIN'}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* MAIN TWO-COLUMN GRID: FAST DAILY ENTRY EDITOR (5 cols) + ARCHIVE TIMELINE (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (5 cols): FAST DAILY ENTRY EDITOR ("How Did Today Go?") */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-950">
                {editingEntryId
                  ? isOr
                    ? 'ଡାଏରୀ ସ୍ମୃତି ସମ୍ପାଦନା'
                    : 'Edit Diary Entry'
                  : isOr
                  ? 'ଆଜିର ଦିନ କେମିତି କଟିଲା?'
                  : 'How Did Today Go?'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ତାରକା ରେଟିଂ, କ୍ୱିକ୍-ଚିପ୍ସ ଓ ଫଟୋ ସହ ସହଜରେ ଲେଖନ୍ତୁ'
                  : 'Rate your day, tap reflection chips, or speak your notes'}
              </p>
            </div>

            {editingEntryId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveEntry(e)} className="space-y-4">
            {/* Date Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ତାରିଖ ବାଛନ୍ତୁ' : 'Entry Date'}
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-slate-950 min-h-[44px]"
              />
            </div>

            {/* 5-Star Day Rating */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ଆଜିର ଦିନ ରେଟିଂ (୧-୫ ତାରକା)' : '5-Star Day Rating'}
                </span>
                <span className={`text-xs font-bold ${DIARY_STAR_LABELS[entryRating].toneClass}`}>
                  {entryRating}★{' '}
                  {isOr ? DIARY_STAR_LABELS[entryRating].or : DIARY_STAR_LABELS[entryRating].en}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label={isOr ? 'ଦିନ ରେଟିଂ' : 'Day star rating'}
                className="grid grid-cols-5 gap-2"
              >
                {([1, 2, 3, 4, 5] as DiaryStarRating[]).map((star) => {
                  const filled = star <= entryRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={entryRating === star}
                      aria-label={`${star} star — ${DIARY_STAR_LABELS[star].en}`}
                      onClick={() => setEntryRating(star)}
                      className={`app-tactile flex flex-col items-center justify-center py-2.5 rounded-xl border transition-colors cursor-pointer min-h-[52px] ${
                        entryRating === star
                          ? 'border-amber-500 bg-amber-50'
                          : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                      }`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          filled ? 'text-amber-500 fill-amber-400' : 'text-slate-300'
                        }`}
                      />
                      <span className="text-[11px] font-bold font-mono-tabular text-slate-700 mt-0.5">
                        {star}★
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pre-Filled Quick-Select Chips (Interactive Buttons) */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                {isOr
                  ? 'ୱାନ୍-ଟ୍ୟାପ୍ ପ୍ରତିଫଳନ ଚିପ୍ସ (ଟ୍ୟାପ୍ କଲେ ବାକ୍ୟ ଯୋଡ଼ିହେବ)'
                  : 'One-Tap Quick Reflection Chips'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DIARY_QUICK_TAGS.map((chip) => {
                  const active = selectedTags.includes(chip.id);
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleQuickTag(chip.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer min-h-[34px] ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{isOr ? chip.labelOr : chip.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Key Events / Highlights of the Day */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ଦିନର ମୁଖ୍ୟ ଘଟଣା / ବିଶେଷତ୍ୱ' : 'Key Events / Highlights of the Day'}
                </label>
                <button
                  type="button"
                  onClick={() => handleToggleVoiceField('highlights')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                    listeningField === 'highlights'
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {listeningField === 'highlights' ? (
                    <>
                      <MicOff className="w-3 h-3" />
                      <span>{isOr ? 'ଶୁଣୁଛି...' : 'Stop'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3 h-3 text-emerald-800" />
                      <span>{isOr ? 'କହି ଲେଖନ୍ତୁ' : 'Speak'}</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={3}
                value={highlights}
                onChange={(e) => setHighlights(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଆଜି କେଉଁ ମୁଖ୍ୟ କାମ, ଭେଟଘାଟ ବା ଘଟଣା ଘଟିଲା...'
                    : 'Important events, milestones, meetings, or highlights today...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 resize-y"
              />
            </div>

            {/* Personal Reflection / Gratitude Notes */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ବ୍ୟକ୍ତିଗତ ଚିନ୍ତାଧାରା ଓ କୃତଜ୍ଞତା ନୋଟ୍' : 'Personal Reflection / Gratitude Notes'}
                </label>
                <button
                  type="button"
                  onClick={() => handleToggleVoiceField('reflection')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                    listeningField === 'reflection'
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {listeningField === 'reflection' ? (
                    <>
                      <MicOff className="w-3 h-3" />
                      <span>{isOr ? 'ଶୁଣୁଛି...' : 'Stop'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3 h-3 text-emerald-800" />
                      <span>{isOr ? 'କହି ଲେଖନ୍ତୁ' : 'Speak'}</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={3}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଆଜି ଆପଣ କ’ଣ ପାଇଁ କୃତଜ୍ଞ କିମ୍ବା ମନର କଥା ଲେଖନ୍ତୁ...'
                    : 'Thoughts, gratitude notes, or lessons learned today...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 resize-y"
              />
            </div>

            {/* Photo Memory Attachment (1–3 photos, auto-compressed max 800px) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? `ଫଟୋ ସ୍ମୃତି (${photos.length}/3)` : `Photo Memories (${photos.length}/3)`}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isOr ? 'ଅଟୋ-କମ୍ପ୍ରେସ୍ (≤800px)' : 'Auto-compressed ≤800px'}
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handlePhotoFilesSelected(e.target.files)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handlePhotoFilesSelected(e.target.files)}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={photos.length >= 3 || compressingPhotos}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[40px]"
                >
                  <ImagePlus className="w-4 h-4 text-emerald-800" />
                  <span>
                    {compressingPhotos
                      ? isOr
                        ? 'କମ୍ପ୍ରେସ୍ ହେଉଛି...'
                        : 'Compressing...'
                      : isOr
                      ? 'ଗ୍ୟାଲେରୀରୁ ଫଟୋ'
                      : 'Upload Photo'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={photos.length >= 3 || compressingPhotos}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[40px]"
                >
                  <Camera className="w-4 h-4 text-emerald-800" />
                  <span>{isOr ? 'ଫଟୋ ଉଠାନ୍ତୁ' : 'Capture Photo'}</span>
                </button>
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                    >
                      <img
                        src={photo.dataUrl}
                        alt="Diary memory attachment"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                        aria-label="Remove photo"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {editorNotice && (
              <p className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                {editorNotice}
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-semibold hover:bg-emerald-900 transition-colors cursor-pointer min-h-[46px]"
            >
              <Save className="w-4 h-4" />
              <span>
                {editingEntryId
                  ? isOr
                    ? 'ଡାଏରୀ ଅପଡେଟ୍ କରନ୍ତୁ'
                    : 'Update Diary Entry'
                  : isOr
                  ? 'ଡାଏରୀ ସ୍ମୃତି ସେଭ୍ କରନ୍ତୁ'
                  : 'Save Diary Entry'}
              </span>
            </button>
          </form>
        </section>

        {/* RIGHT (7 cols): DATE-WISE & MONTH-WISE ARCHIVE & SEARCH TIMELINE */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ଡାଏରୀ ସ୍ମୃତି ସମୟରେଖା (Archive)' : 'Diary Memories & Archive'}
                </h3>
                <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                  {filteredEntries.length} / {entries.length}{' '}
                  {isOr ? 'ଟି ଏଣ୍ଟ୍ରି ଦେଖାଯାଉଛି' : 'entries shown'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleRestoreDemoEntries()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ନମୁନା ଡାଏରୀ' : 'Reset Demo'}</span>
              </button>
            </div>

            {/* Month & Year Dropdown + Star Rating Filter + Keyword Search */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isOr ? 'ଘଟଣା, ନୋଟ୍ ବା ଟ୍ୟାଗ୍ ଖୋଜନ୍ତୁ...' : 'Search events, notes, or tags...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-950 min-h-[42px]"
                />
              </div>

              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                aria-label={isOr ? 'ମାସ ଓ ବର୍ଷ ଫିଲ୍ଟର୍' : 'Filter by month and year'}
                className="sm:col-span-4 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 min-h-[42px]"
              >
                <option value="all">{isOr ? 'ସବୁ ମାସ ଓ ବର୍ଷ' : 'All Months & Years'}</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatDiaryMonthLabel(ym, lang)}
                  </option>
                ))}
              </select>

              <select
                value={filterStar}
                onChange={(e) => setFilterStar(e.target.value)}
                aria-label={isOr ? 'ତାରକା ରେଟିଂ ଫିଲ୍ଟର୍' : 'Filter by star rating'}
                className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 min-h-[42px]"
              >
                <option value="all">{isOr ? 'ସବୁ ରେଟିଂ' : 'All Ratings'}</option>
                <option value="5">5★ {isOr ? 'ସ୍ମରଣୀୟ' : 'Great Days'}</option>
                <option value="4">4★ {isOr ? 'ଫଳପ୍ରଦ' : 'Productive'}</option>
                <option value="3">3★ {isOr ? 'ସାଧାରଣ' : 'Normal'}</option>
                <option value="2">2★ {isOr ? 'କମ୍' : 'Below Avg'}</option>
                <option value="1">1★ {isOr ? 'କଷ୍ଟକର' : 'Tough'}</option>
              </select>
            </div>
          </div>

          {/* Chronological Timeline List */}
          <div className="divide-y divide-slate-200">
            {loadingEntries ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isOr ? 'ଡାଏରୀ ଲୋଡ୍ ହେଉଛି...' : 'Loading private diary entries...'}
              </div>
            ) : filteredEntries.length > 0 ? (
              filteredEntries.map((entry) => {
                const isExpanded = expandedEntryId === entry.id;
                const ratingMeta = DIARY_STAR_LABELS[entry.rating];
                const tagLabels = entry.tags.map((id) => {
                  const m = getQuickTagMeta(id);
                  return isOr ? m.labelOr : m.labelEn;
                });

                return (
                  <article
                    key={entry.id}
                    className={`p-5 transition-colors ${
                      editingEntryId === entry.id ? 'bg-emerald-50/60' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    {/* Clickable Summary Header (Tap-to-Expand Full Memory Card) */}
                    <button
                      type="button"
                      onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                      aria-expanded={isExpanded}
                      className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Clean Unboxed Metadata Row */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono-tabular font-bold text-slate-900">
                            {formatDiaryDateReadable(entry.date, lang)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className={`inline-flex items-center gap-1 font-bold ${ratingMeta.toneClass}`}>
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                            <span>
                              {entry.rating}★ {isOr ? ratingMeta.or : ratingMeta.en}
                            </span>
                          </span>
                          {entry.photos.length > 0 && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-slate-500 font-mono-tabular">
                                {entry.photos.length} {isOr ? 'ଫଟୋ' : 'photo(s)'}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Highlights Preview */}
                        <p
                          className={`text-sm font-semibold text-slate-950 leading-relaxed ${
                            isExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {entry.highlights ||
                            entry.reflection ||
                            (isOr ? 'ଡାଏରୀ ସ୍ମୃତି' : 'Daily reflection entry')}
                        </p>

                        {/* Selected Quick-Tags (Unboxed typographic list) */}
                        {tagLabels.length > 0 && (
                          <p className="text-xs text-emerald-800 font-medium">
                            {tagLabels.join(' · ')}
                          </p>
                        )}
                      </div>

                      {/* Thumbnail Preview + Expand Chevron */}
                      <div className="flex items-center gap-2.5 shrink-0">
                        {!isExpanded && entry.photos[0] && (
                          <img
                            src={entry.photos[0].dataUrl}
                            alt="Memory thumbnail"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                          />
                        )}
                        <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </div>
                    </button>

                    {/* Expanded Full Memory View */}
                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-slate-200/80 space-y-4">
                        {entry.highlights && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-slate-500">
                              {isOr ? 'ମୁଖ୍ୟ ଘଟଣା / ବିଶେଷତ୍ୱ' : 'Key Events / Highlights'}
                            </p>
                            <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                              {entry.highlights}
                            </p>
                          </div>
                        )}

                        {entry.reflection && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-slate-500">
                              {isOr ? 'ବ୍ୟକ୍ତିଗତ ପ୍ରତିଫଳନ ଓ କୃତଜ୍ଞତା' : 'Personal Reflection & Gratitude'}
                            </p>
                            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                              {entry.reflection}
                            </p>
                          </div>
                        )}

                        {entry.photos.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {entry.photos.map((photo) => (
                              <a
                                key={photo.id}
                                href={photo.dataUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]"
                              >
                                <img
                                  src={photo.dataUrl}
                                  alt="Saved diary photo memory"
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            ))}
                          </div>
                        )}

                        {/* Edit & Delete Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span className="text-[11px] text-slate-400 font-mono-tabular">
                            {entry.date}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditEntry(entry)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[34px]"
                            >
                              <Pencil className="w-3.5 h-3.5 text-emerald-800" />
                              <span>{isOr ? 'ସମ୍ପାଦନା' : 'Edit'}</span>
                            </button>

                            {pendingDeleteId === entry.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDelete(entry.id)}
                                  className="rounded-lg bg-red-700 text-white px-3 py-1.5 text-xs font-semibold hover:bg-red-800 cursor-pointer min-h-[34px]"
                                >
                                  {isOr ? 'ନିଶ୍ଚିତ ବିଲୋପ' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer min-h-[34px]"
                                >
                                  {isOr ? 'ନାଁ' : 'Cancel'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(entry.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer min-h-[34px]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ବିଲୋପ' : 'Delete'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            ) : (
              <div className="p-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">
                  {isOr ? 'କୌଣସି ଡାଏରୀ ଏଣ୍ଟ୍ରି ମିଳିଲା ନାହିଁ' : 'No diary entries match your filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ଫିଲ୍ଟର୍ ବଦଳାନ୍ତୁ କିମ୍ବା ବାମ ପଟେ ଆଜିର ପ୍ରଥମ ସ୍ମୃତି ଲେଖନ୍ତୁ।'
                    : 'Try clearing a filter or write a new entry on the left.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
