import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sunrise,
  CalendarClock,
  Moon,
  Bell,
  BellOff,
  BellRing,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Square,
  RefreshCw,
  Loader2,
  Sparkles,
  Smartphone,
  Music,
  BookOpen,
  CloudRain,
  Wind,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText, stopSpeaking } from '../utils/speech';
import {
  AmbientSoundPlayer,
  buildOfflineBriefing,
  composeCustomBriefingSpeech,
  formatHHMM12,
  getBuiltInBedtimeLibrary,
  loadAgendas,
  loadBedtimeConfig,
  loadCachedBriefing,
  loadWakeAlarms,
  playAgendaAlertChime,
  playBedtimeLullabyChime,
  playWakeAlarmTone,
  saveAgendas,
  saveBedtimeConfig,
  saveCachedBriefing,
  saveWakeAlarms,
  subtractMinutesFromHHMM,
  type AgendaCategory,
  type AgendaItem,
  type AmbientTrackId,
  type BedtimeAudioItem,
  type BedtimeConfig,
  type MorningBriefingData,
  type WakeAlarmItem,
  type WakeToneId,
} from '../utils/routineEngine';

interface SmartRoutineProps {
  lang: Language;
}

interface ActiveRoutineTrigger {
  kind: 'wake' | 'agenda' | 'winddown' | 'bedtime';
  id: string;
  title: string;
  subtitle: string;
  time: string;
  agendaId?: string;
}

const WEEKDAY_LABELS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_LABELS_OR = ['ର', 'ସୋ', 'ମ', 'ବୁ', 'ଗୁ', 'ଶୁ', 'ଶ'];

const BEDTIME_STORY_THEMES = [
  { id: 'jagannath', en: 'Lord Jagannath & Puri Devotion', or: 'ଶ୍ରୀଜଗନ୍ନାଥ ଓ ପୁରୀ ଭକ୍ତି କଥା' },
  { id: 'ramayana', en: 'Ramayana — Calm Wisdom', or: 'ରାମାୟଣ — ଶାନ୍ତି ଓ ଆଦର୍ଶ କଥା' },
  { id: 'mahabharata', en: 'Mahabharata & Bhagavad Gita Tales', or: 'ମହାଭାରତ ଓ ଗୀତା ଉପଦେଶ କଥା' },
  { id: 'puranas', en: 'Puranas — Prahlada, Dhruva & Nachiketa', or: 'ପୁରାଣ — ପ୍ରହ୍ଲାଦ ଓ ଧ୍ରୁବ କଥା' },
  { id: 'panchatantra', en: 'Panchatantra Gentle Moral Story', or: 'ପଞ୍ଚତନ୍ତ୍ର ଶାନ୍ତ ନୀତି କାହାଣୀ' },
];

export function SmartRoutine({ lang }: SmartRoutineProps) {
  const isOr = lang === 'or';
  const [activeTab, setActiveTab] = useState<'wake' | 'agenda' | 'bedtime'>('wake');

  // Live Clock (updates every second)
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Browser notification permission state
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Active Trigger Banner
  const [activeTrigger, setActiveTrigger] = useState<ActiveRoutineTrigger | null>(null);
  const firedMinuteKeysRef = useRef<Set<string>>(new Set());
  const snoozeTimeoutRef = useRef<number | null>(null);

  // ============================================================================
  // 1. WAKE ALARMS & AUDIO BRIEFING STATE
  // ============================================================================
  const [wakeAlarms, setWakeAlarms] = useState<WakeAlarmItem[]>(() => loadWakeAlarms());
  const [showWakeForm, setShowWakeForm] = useState(false);
  const [newWakeLabel, setNewWakeLabel] = useState('');
  const [newWakeTime, setNewWakeTime] = useState('06:30');
  const [newWakeTone, setNewWakeTone] = useState<WakeToneId>('sunrise');
  const [newWakeDays, setNewWakeDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);

  const [briefing, setBriefing] = useState<MorningBriefingData>(
    () => loadCachedBriefing(lang) || buildOfflineBriefing(lang)
  );
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [speakingBriefing, setSpeakingBriefing] = useState(false);

  // ============================================================================
  // 2. TIMED AGENDA ALERTS STATE
  // ============================================================================
  const [agendas, setAgendas] = useState<AgendaItem[]>(() => loadAgendas());
  const [agendaFilter, setAgendaFilter] = useState<'all' | 'main' | 'pending' | 'done'>('all');
  const [newAgendaTitle, setNewAgendaTitle] = useState('');
  const [newAgendaTime, setNewAgendaTime] = useState('10:00');
  const [newAgendaCategory, setNewAgendaCategory] = useState<AgendaCategory>('main');
  const [newAgendaIsMain, setNewAgendaIsMain] = useState(true);
  const [newAgendaAlert, setNewAgendaAlert] = useState(true);
  const [newAgendaNotes, setNewAgendaNotes] = useState('');

  // ============================================================================
  // 3. BEDTIME ROUTINE & RELAXING AUDIO STATE
  // ============================================================================
  const [bedtimeCfg, setBedtimeCfg] = useState<BedtimeConfig>(() => loadBedtimeConfig());
  const [bedtimeChecklist, setBedtimeChecklist] = useState<Record<string, boolean>>({
    dimLights: false,
    silencePhone: false,
    warmWater: false,
    devicesAway: false,
  });

  const builtInLibrary = useMemo(() => getBuiltInBedtimeLibrary(lang), [lang]);
  const [customAiItems, setCustomAiItems] = useState<BedtimeAudioItem[]>([]);
  const fullBedtimeLibrary = useMemo(
    () => [...customAiItems, ...builtInLibrary],
    [customAiItems, builtInLibrary]
  );

  const [bedtimeAudioTab, setBedtimeAudioTab] = useState<'ambient' | 'bhajan' | 'story'>('ambient');
  const [ambientPlayingTrack, setAmbientPlayingTrack] = useState<AmbientTrackId | null>(null);
  const [ambientVolume, setAmbientVolume] = useState<number>(0.35);
  const ambientPlayerRef = useRef<AmbientSoundPlayer | null>(null);

  const [speakingItemId, setSpeakingItemId] = useState<string | null>(null);
  const [generatingBedtimeMode, setGeneratingBedtimeMode] = useState<'bhajan' | 'story' | null>(null);
  const [storyTheme, setStoryTheme] = useState<string>(BEDTIME_STORY_THEMES[0].en);
  const [bedtimeAiError, setBedtimeAiError] = useState<string | null>(null);

  // Sleep Timer countdown (seconds)
  const [sleepTimerSecondsLeft, setSleepTimerSecondsLeft] = useState<number | null>(null);

  // Sync briefing when language toggles
  useEffect(() => {
    setBriefing(loadCachedBriefing(lang) || buildOfflineBriefing(lang));
  }, [lang]);

  // Persist locally
  useEffect(() => {
    saveWakeAlarms(wakeAlarms);
  }, [wakeAlarms]);

  useEffect(() => {
    saveAgendas(agendas);
  }, [agendas]);

  useEffect(() => {
    saveBedtimeConfig(bedtimeCfg);
  }, [bedtimeCfg]);

  // Cleanup Web Audio & TTS on unmount
  useEffect(() => {
    return () => {
      ambientPlayerRef.current?.stop();
      stopSpeaking();
      if (snoozeTimeoutRef.current) window.clearTimeout(snoozeTimeoutRef.current);
    };
  }, []);

  // Sleep timer countdown effect
  useEffect(() => {
    if (sleepTimerSecondsLeft === null) return;
    if (sleepTimerSecondsLeft <= 0) {
      ambientPlayerRef.current?.stop();
      setAmbientPlayingTrack(null);
      stopSpeaking();
      setSpeakingItemId(null);
      setSleepTimerSecondsLeft(null);
      return;
    }
    const id = window.setInterval(() => {
      setSleepTimerSecondsLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerSecondsLeft]);

  // Helper: Ambient sound controls
  const startAmbientTrack = (track: AmbientTrackId, withSleepTimer = false) => {
    if (!ambientPlayerRef.current) {
      ambientPlayerRef.current = new AmbientSoundPlayer();
    }
    ambientPlayerRef.current.start(track, ambientVolume);
    setAmbientPlayingTrack(track);
    if (withSleepTimer && bedtimeCfg.sleepTimerMinutes > 0) {
      setSleepTimerSecondsLeft(bedtimeCfg.sleepTimerMinutes * 60);
    }
  };

  const stopAmbientTrack = () => {
    ambientPlayerRef.current?.stop();
    setAmbientPlayingTrack(null);
  };

  const handleVolumeChange = (val: number) => {
    setAmbientVolume(val);
    ambientPlayerRef.current?.setVolume(val);
  };

  const notifyIfAllowed = (title: string, body: string) => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch {
        // Ignore iframe notification restrictions
      }
    }
  };

  // Speak Morning Briefing helper
  const playMorningBriefingAudio = (alarm?: WakeAlarmItem) => {
    stopSpeaking();
    const opts = alarm
      ? {
          includeQuote: alarm.includeQuote,
          includeNews: alarm.includeNews,
          includeDateSignificance: alarm.includeDateSignificance,
        }
      : { includeQuote: true, includeNews: true, includeDateSignificance: true };

    const script =
      alarm && (!alarm.includeQuote || !alarm.includeNews || !alarm.includeDateSignificance)
        ? composeCustomBriefingSpeech(briefing, opts, lang)
        : briefing.spokenScript;

    setSpeakingBriefing(true);
    speakText(script, lang, {
      onEnd: () => setSpeakingBriefing(false),
      onError: () => setSpeakingBriefing(false),
    });
  };

  const playBedtimeNarrative = (item: BedtimeAudioItem, alsoStartTanpura = false) => {
    stopSpeaking();
    setSpeakingBriefing(false);
    setSpeakingItemId(item.id);
    if (alsoStartTanpura && !ambientPlayingTrack) {
      startAmbientTrack(bedtimeCfg.ambientTrack || 'tanpura', true);
    } else if (bedtimeCfg.sleepTimerMinutes > 0 && sleepTimerSecondsLeft === null) {
      setSleepTimerSecondsLeft(bedtimeCfg.sleepTimerMinutes * 60);
    }
    speakText(item.spokenScript, lang, {
      onEnd: () => setSpeakingItemId(null),
      onError: () => setSpeakingItemId(null),
    });
  };

  const triggerBedtimeSequence = (kind: 'winddown' | 'bedtime') => {
    playBedtimeLullabyChime();
    const title =
      kind === 'winddown'
        ? isOr
          ? 'ଶୋଇବା ପୂର୍ବରୁ ପ୍ରସ୍ତୁତି ସମୟ (Wind-Down)'
          : 'Time to Wind Down for Sleep'
        : isOr
        ? 'ଶୋଇବା ସମୟ — ଫୋନ୍ ଓ ଯନ୍ତ୍ରପାତି ବନ୍ଦ କରନ୍ତୁ'
        : 'Bedtime Alarm — Put Devices Away & Rest';

    const subtitle =
      kind === 'winddown'
        ? isOr
          ? `${bedtimeCfg.windDownMinutesBefore} ମିନିଟ୍ ପରେ ଶୋଇବା ସମୟ (${formatHHMM12(bedtimeCfg.bedtime)})। ଆଲୋକ କମ୍ କରନ୍ତୁ।`
          : `Bedtime is in ${bedtimeCfg.windDownMinutesBefore} minutes (${formatHHMM12(bedtimeCfg.bedtime)}). Dim screens and relax.`
        : isOr
        ? 'ଫୋନ୍ ସାଇଲେଣ୍ଟ କରି ଦୂରରେ ରଖନ୍ତୁ। ଶାନ୍ତ ମନରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ।'
        : 'Silence notifications, set your phone aside, and unwind peacefully.';

    setActiveTrigger({
      kind,
      id: `${kind}-${Date.now()}`,
      title,
      subtitle,
      time: kind === 'winddown'
        ? subtractMinutesFromHHMM(bedtimeCfg.bedtime, bedtimeCfg.windDownMinutesBefore)
        : bedtimeCfg.bedtime,
    });

    notifyIfAllowed(title, subtitle);

    if (bedtimeCfg.autoPlayMode === 'ambient') {
      startAmbientTrack(bedtimeCfg.ambientTrack, true);
    } else if (bedtimeCfg.autoPlayMode === 'bhajan' || bedtimeCfg.autoPlayMode === 'story') {
      const match =
        fullBedtimeLibrary.find((i) => i.id === bedtimeCfg.selectedContentId) ||
        fullBedtimeLibrary.find((i) => i.mode === bedtimeCfg.autoPlayMode);
      if (match) {
        playBedtimeNarrative(match, true);
      }
    } else if (bedtimeCfg.deviceOffPrompt) {
      speakText(
        isOr
          ? 'ଶୋଇବାର ସମୟ ହୋଇଛି। ଦୟାକରି ଫୋନ୍ ଓ ଅନ୍ୟ ଯନ୍ତ୍ରପାତି ବନ୍ଦ କରି ଶାନ୍ତିରେ ବିଶ୍ରାମ ନିଅନ୍ତୁ।'
          : 'It is bedtime. Please wind down, put away your devices, and prepare for restful sleep.',
        lang
      );
    }
  };

  // ============================================================================
  // MASTER ROUTINE CLOCK WATCHER (POLLS EVERY 10 SECONDS)
  // ============================================================================
  useEffect(() => {
    const checkAllAlarms = () => {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayOfWeek = now.getDay();

      // 1. Check Wake Alarms
      for (const alarm of wakeAlarms) {
        if (!alarm.enabled || alarm.time !== hhmm) continue;
        if (alarm.days.length > 0 && !alarm.days.includes(dayOfWeek)) continue;
        const key = `${dateStr}_wake_${alarm.id}_${hhmm}`;
        if (firedMinuteKeysRef.current.has(key)) continue;
        firedMinuteKeysRef.current.add(key);

        playWakeAlarmTone(alarm.tone);
        setActiveTrigger({
          kind: 'wake',
          id: alarm.id,
          title: alarm.label || (isOr ? 'ସକାଳ ଆଲାର୍ମ' : 'Morning Wake-Up Alarm'),
          subtitle: isOr
            ? 'ଆଜିର ପ୍ରେରଣାଦାୟକ ବାଣୀ, ଖବର ଓ ତାରିଖ ବିଶେଷତ୍ୱ ଶୁଣନ୍ତୁ।'
            : 'Playing your morning motivational quote, date significance, and daily headlines.',
          time: alarm.time,
        });
        notifyIfAllowed(
          isOr ? `ସକାଳ ଆଲାର୍ମ: ${alarm.label}` : `Wake-Up Alarm: ${alarm.label}`,
          briefing.motivationalQuote
        );
        window.setTimeout(() => playMorningBriefingAudio(alarm), 1100);
        return;
      }

      // 2. Check Timed Agenda Alerts
      for (const task of agendas) {
        if (task.completed || !task.alertEnabled || task.time !== hhmm) continue;
        const key = `${dateStr}_agenda_${task.id}_${hhmm}`;
        if (firedMinuteKeysRef.current.has(key)) continue;
        firedMinuteKeysRef.current.add(key);

        playAgendaAlertChime();
        setActiveTrigger({
          kind: 'agenda',
          id: task.id,
          agendaId: task.id,
          title: task.title,
          subtitle:
            task.notes ||
            (isOr
              ? `ନିର୍ଦ୍ଧାରିତ ସମୟ (${formatHHMM12(task.time)}) — ମୁଖ୍ୟ କାର୍ଯ୍ୟ ଆରମ୍ଭ କରନ୍ତୁ।`
              : `Scheduled for ${formatHHMM12(task.time)} — time to begin your planned agenda.`),
          time: task.time,
        });
        notifyIfAllowed(
          isOr ? `କାର୍ଯ୍ୟ ସୂଚୀ ଆଲର୍ଟ: ${task.title}` : `Agenda Alert: ${task.title}`,
          formatHHMM12(task.time)
        );
        window.setTimeout(() => {
          speakText(
            isOr
              ? `କାର୍ଯ୍ୟ ସୂଚୀ ସ୍ମାରକ: ${task.title}। ବର୍ତ୍ତମାନ ସମୟ ${formatHHMM12(task.time)}।`
              : `Agenda reminder: ${task.title}. Scheduled for ${formatHHMM12(task.time)}.`,
            lang
          );
        }, 700);
        return;
      }

      // 3. Check Bedtime Wind-Down & Bedtime Alarm
      if (bedtimeCfg.enabled) {
        const windDownTime = subtractMinutesFromHHMM(
          bedtimeCfg.bedtime,
          bedtimeCfg.windDownMinutesBefore
        );
        if (bedtimeCfg.windDownMinutesBefore > 0 && hhmm === windDownTime) {
          const key = `${dateStr}_winddown_${hhmm}`;
          if (!firedMinuteKeysRef.current.has(key)) {
            firedMinuteKeysRef.current.add(key);
            triggerBedtimeSequence('winddown');
            return;
          }
        }
        if (hhmm === bedtimeCfg.bedtime) {
          const key = `${dateStr}_bedtime_${hhmm}`;
          if (!firedMinuteKeysRef.current.has(key)) {
            firedMinuteKeysRef.current.add(key);
            triggerBedtimeSequence('bedtime');
          }
        }
      }
    };

    checkAllAlarms();
    const intervalId = window.setInterval(checkAllAlarms, 10_000);
    return () => window.clearInterval(intervalId);
  }, [wakeAlarms, agendas, bedtimeCfg, briefing, lang, isOr]);

  // ============================================================================
  // API HANDLERS: LIVE AI BRIEFING & AI BEDTIME BHAJAN / STORY
  // ============================================================================
  const handleRefreshAiBriefing = async () => {
    setLoadingBriefing(true);
    setBriefingError(null);
    try {
      const resp = await fetch('/api/routine/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateIso: new Date().toISOString(),
          lang,
          region: 'Odisha & India',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not refresh daily briefing.');
      const nextBriefing: MorningBriefingData = {
        ...data,
        source: 'ai',
      };
      setBriefing(nextBriefing);
      saveCachedBriefing(lang, nextBriefing);
    } catch (err) {
      setBriefingError(
        err instanceof Error ? err.message : 'Unable to fetch fresh AI briefing right now.'
      );
    } finally {
      setLoadingBriefing(false);
    }
  };

  const handleGenerateBedtimeAi = async (mode: 'bhajan' | 'story') => {
    setGeneratingBedtimeMode(mode);
    setBedtimeAiError(null);
    try {
      const resp = await fetch('/api/routine/bedtime-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          theme: storyTheme,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate bedtime audio.');
      const created: BedtimeAudioItem = {
        id: `ai-${mode}-${Date.now()}`,
        mode,
        title: data.title,
        subtitle: data.subtitle,
        paragraphs: Array.isArray(data.paragraphs) ? data.paragraphs : [],
        moralOrBlessing: data.moralOrBlessing || '',
        spokenScript: data.spokenScript || '',
        isAiGenerated: true,
      };
      setCustomAiItems((prev) => [created, ...prev]);
      setBedtimeAudioTab(mode);
      setBedtimeCfg((prev) => ({ ...prev, selectedContentId: created.id }));
    } catch (err) {
      setBedtimeAiError(
        err instanceof Error ? err.message : 'Could not generate bedtime bhajan or story.'
      );
    } finally {
      setGeneratingBedtimeMode(null);
    }
  };

  // ============================================================================
  // WAKE ALARM & AGENDA CRUD HANDLERS
  // ============================================================================
  const handleAddWakeAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    const item: WakeAlarmItem = {
      id: `wake-${Date.now()}`,
      label:
        newWakeLabel.trim() || (isOr ? 'ସକାଳ ଉଠିବା ଆଲାର୍ମ' : 'Morning Wake-Up & Briefing'),
      time: newWakeTime,
      enabled: true,
      days: newWakeDays.length > 0 ? [...newWakeDays].sort() : [0, 1, 2, 3, 4, 5, 6],
      tone: newWakeTone,
      includeQuote: true,
      includeNews: true,
      includeDateSignificance: true,
    };
    setWakeAlarms((prev) => [...prev, item].sort((a, b) => a.time.localeCompare(b.time)));
    setNewWakeLabel('');
    setShowWakeForm(false);
  };

  const handleAddAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgendaTitle.trim()) return;
    const item: AgendaItem = {
      id: `ag-${Date.now()}`,
      title: newAgendaTitle.trim(),
      time: newAgendaTime,
      category: newAgendaCategory,
      isMainAgenda: newAgendaIsMain,
      alertEnabled: newAgendaAlert,
      completed: false,
      notes: newAgendaNotes.trim() || undefined,
    };
    setAgendas((prev) => [...prev, item].sort((a, b) => a.time.localeCompare(b.time)));
    setNewAgendaTitle('');
    setNewAgendaNotes('');
  };

  const handleSnoozeActiveTrigger = () => {
    if (!activeTrigger) return;
    const copy = { ...activeTrigger };
    stopSpeaking();
    setSpeakingBriefing(false);
    setActiveTrigger(null);
    if (snoozeTimeoutRef.current) window.clearTimeout(snoozeTimeoutRef.current);
    snoozeTimeoutRef.current = window.setTimeout(() => {
      setActiveTrigger(copy);
      if (copy.kind === 'wake') {
        playWakeAlarmTone('sunrise');
      } else if (copy.kind === 'agenda') {
        playAgendaAlertChime();
      } else {
        playBedtimeLullabyChime();
      }
    }, 5 * 60 * 1000);
  };

  const filteredAgendas = useMemo(() => {
    const sorted = [...agendas].sort((a, b) => a.time.localeCompare(b.time));
    if (agendaFilter === 'main') return sorted.filter((a) => a.isMainAgenda);
    if (agendaFilter === 'pending') return sorted.filter((a) => !a.completed);
    if (agendaFilter === 'done') return sorted.filter((a) => a.completed);
    return sorted;
  }, [agendas, agendaFilter]);

  const completedAgendasCount = agendas.filter((a) => a.completed).length;
  const agendaProgressPct =
    agendas.length > 0 ? Math.round((completedAgendasCount / agendas.length) * 100) : 0;

  const windDownTimePreview = subtractMinutesFromHHMM(
    bedtimeCfg.bedtime,
    bedtimeCfg.windDownMinutesBefore
  );

  const formattedClock = nowClock.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const formatTimerMMSS = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const categoryLabels: Record<AgendaCategory, { en: string; or: string }> = {
    main: { en: 'Main Work', or: 'ମୁଖ୍ୟ କାର୍ଯ୍ୟ' },
    health: { en: 'Health', or: 'ସ୍ୱାସ୍ଥ୍ୟ' },
    family: { en: 'Family', or: 'ପରିବାର' },
    learning: { en: 'Learning', or: 'ଅଧ୍ୟୟନ' },
    errand: { en: 'Errand', or: 'ଅନ୍ୟାନ୍ୟ' },
  };

  return (
    <div className="space-y-8">
      {/* HEADER & LIVE CLOCK BAR */}
      <div className="space-y-5 border-b border-slate-200 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-emerald-800">
              {isOr
                ? 'ସକାଳ ଅଡିଓ ବ୍ରିଫିଂ, ସମୟ-ଭିତ୍ତିକ କାର୍ଯ୍ୟ ସୂଚୀ ଓ ଶୋଇବା ରୁଟିନ୍'
                : 'Morning Audio Briefings, Timed Agenda Alerts & Bedtime Wind-Down'}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">
              {isOr ? 'ସ୍ମାର୍ଟ ରୁଟିନ୍ ଓ ଦୈନିକ ଯୋଜନା' : 'Smart Routine & Daily Planner'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular leading-none">
                {formattedClock}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {briefing.dateLabel}
              </p>
            </div>
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const p = await Notification.requestPermission();
                    setNotifPerm(p);
                  } catch {
                    setNotifPerm('denied');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
              >
                <Bell className="w-4 h-4 text-emerald-800" />
                <span>{isOr ? 'ଆଲର୍ଟ ଅନୁମତି' : 'Enable Alerts'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Native Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Smart Routine sections"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(
            [
              {
                id: 'wake',
                icon: Sunrise,
                label: isOr ? 'ସକାଳ ଆଲାର୍ମ ଓ ଅଡିଓ ବ୍ରିଫିଂ' : 'Wake Alarm & Audio Briefing',
              },
              {
                id: 'agenda',
                icon: CalendarClock,
                label: isOr ? 'ସମୟ-ଭିତ୍ତିକ କାର୍ଯ୍ୟ ସୂଚୀ' : 'Timed Agenda Alerts',
              },
              {
                id: 'bedtime',
                icon: Moon,
                label: isOr ? 'ରାତ୍ରି ରୁଟିନ୍, ଭଜନ ଓ କାହାଣୀ' : 'Bedtime Routine & Audio',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`app-tactile inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[48px] border ${
                  active
                    ? 'bg-violet-800 text-white border-violet-900 shadow-md shadow-violet-950/15'
                    : 'bg-white text-slate-800 border-slate-200/90 shadow-2xs hover:bg-slate-50'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0 ${
                    active ? 'bg-violet-600 text-white' : 'bg-violet-50 text-violet-700'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    strokeWidth={2.3}
                    fill="currentColor"
                    fillOpacity={0.2}
                  />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* LIVE ROUTINE ALARM TRIGGER BANNER */}
      {activeTrigger && (
        <section
          role="alert"
          aria-live="assertive"
          className={`rounded-2xl border-2 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            activeTrigger.kind === 'bedtime' || activeTrigger.kind === 'winddown'
              ? 'border-indigo-400 bg-indigo-50'
              : 'border-amber-500 bg-amber-50'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 ${
                activeTrigger.kind === 'bedtime' || activeTrigger.kind === 'winddown'
                  ? 'bg-indigo-700'
                  : 'bg-amber-600'
              }`}
            >
              {activeTrigger.kind === 'bedtime' || activeTrigger.kind === 'winddown' ? (
                <Moon className="w-6 h-6" />
              ) : (
                <BellRing className="w-6 h-6" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700 font-mono-tabular">
                {formatHHMM12(activeTrigger.time)}
              </p>
              <h2 className="text-xl font-bold text-slate-950 mt-0.5">{activeTrigger.title}</h2>
              <p className="text-sm text-slate-700 mt-0.5">{activeTrigger.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTrigger.kind === 'agenda' && activeTrigger.agendaId && (
              <button
                type="button"
                onClick={() => {
                  setAgendas((prev) =>
                    prev.map((a) =>
                      a.id === activeTrigger.agendaId ? { ...a, completed: true } : a
                    )
                  );
                  stopSpeaking();
                  setActiveTrigger(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ଚିହ୍ନଟ' : 'Mark Done'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSnoozeActiveTrigger}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-900 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 cursor-pointer min-h-[44px]"
            >
              <Clock className="w-4 h-4" />
              <span>{isOr ? '୫ ମି. ପରେ' : 'Snooze 5 min'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setSpeakingBriefing(false);
                setActiveTrigger(null);
              }}
              className="rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[44px]"
            >
              {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
            </button>
          </div>
        </section>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: INTELLIGENT WAKE ALARM & MORNING AUDIO BRIEFING               */}
      {/* ==================================================================== */}
      <div key={activeTab} className="app-view-enter">
      {activeTab === 'wake' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT (5 cols): CONFIGURABLE WAKE-UP ALARMS */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ସକାଳ ଉଠିବା ଆଲାର୍ମ' : 'Wake-Up Alarms'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ନିର୍ଦ୍ଧାରିତ ସମୟରେ ଅଡିଓ ବ୍ରିଫିଂ ଆପେ ଚାଲିବ'
                    : 'Triggers tone + synthetic morning briefing automatically'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWakeForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[42px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isOr ? 'ନୂଆ ଆଲାର୍ମ' : 'Add Alarm'}</span>
              </button>
            </div>

            {showWakeForm && (
              <form
                onSubmit={handleAddWakeAlarm}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଆଲାର୍ମ ସମୟ' : 'Wake Time'}
                    </label>
                    <input
                      type="time"
                      required
                      value={newWakeTime}
                      onChange={(e) => setNewWakeTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-mono-tabular font-bold text-slate-950 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଆଲାର୍ମ ସ୍ୱର' : 'Wake Tone'}
                    </label>
                    <select
                      value={newWakeTone}
                      onChange={(e) => setNewWakeTone(e.target.value as WakeToneId)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                    >
                      <option value="sunrise">{isOr ? 'ସୂର୍ଯ୍ୟୋଦୟ ସୁର' : 'Sunrise Chime'}</option>
                      <option value="temple_bell">{isOr ? 'ମନ୍ଦିର ଘଣ୍ଟି' : 'Temple Bell'}</option>
                      <option value="gentle_harp">{isOr ? 'ମୃଦୁ ବୀଣା' : 'Gentle Harp'}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ଆଲାର୍ମ ନାମ' : 'Alarm Label'}
                  </label>
                  <input
                    type="text"
                    value={newWakeLabel}
                    onChange={(e) => setNewWakeLabel(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: ସକାଳ ଯୋଗ ଓ ଖବର' : 'e.g., Morning Walk & Briefing'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {isOr ? 'କେଉଁ ଦିନ ବାଜିବ' : 'Repeat Days'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(isOr ? WEEKDAY_LABELS_OR : WEEKDAY_LABELS_EN).map((lbl, dIdx) => {
                      const active = newWakeDays.includes(dIdx);
                      return (
                        <button
                          key={dIdx}
                          type="button"
                          onClick={() =>
                            setNewWakeDays((prev) =>
                              prev.includes(dIdx)
                                ? prev.filter((x) => x !== dIdx)
                                : [...prev, dIdx].sort()
                            )
                          }
                          className={`w-9 h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                            active
                              ? 'bg-emerald-800 text-white border-emerald-800'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWakeForm(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer min-h-[40px]"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[40px]"
                  >
                    {isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Save Alarm'}
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-200">
              {wakeAlarms.map((alarm) => (
                <div key={alarm.id} className="py-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <input
                          type="time"
                          value={alarm.time}
                          onChange={(e) =>
                            setWakeAlarms((prev) =>
                              prev.map((a) =>
                                a.id === alarm.id ? { ...a, time: e.target.value } : a
                              )
                            )
                          }
                          aria-label={`Change time for ${alarm.label}`}
                          className="text-2xl font-bold font-mono-tabular text-slate-950 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-700 outline-none"
                        />
                      </div>
                      <p className="text-sm font-semibold text-slate-800 mt-0.5">{alarm.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {alarm.days
                          .map((d) => (isOr ? WEEKDAY_LABELS_OR[d] : WEEKDAY_LABELS_EN[d]))
                          .join(' ')}
                        <span aria-hidden="true"> · </span>
                        <span>
                          {alarm.tone === 'temple_bell'
                            ? isOr
                              ? 'ମନ୍ଦିର ଘଣ୍ଟି'
                              : 'Temple Bell'
                            : alarm.tone === 'gentle_harp'
                            ? isOr
                              ? 'ମୃଦୁ ବୀଣା'
                              : 'Gentle Harp'
                            : isOr
                            ? 'ସୂର୍ଯ୍ୟୋଦୟ ସୁର'
                            : 'Sunrise Chime'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setWakeAlarms((prev) =>
                            prev.map((a) =>
                              a.id === alarm.id ? { ...a, enabled: !a.enabled } : a
                            )
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer min-h-[38px] ${
                          alarm.enabled
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {alarm.enabled ? (isOr ? 'ଚାଲୁ' : 'ON') : isOr ? 'ବନ୍ଦ' : 'OFF'}
                      </button>
                      {wakeAlarms.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setWakeAlarms((prev) => prev.filter((a) => a.id !== alarm.id))
                          }
                          aria-label={`Delete ${alarm.label}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Briefing content toggles */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alarm.includeQuote}
                        onChange={(e) =>
                          setWakeAlarms((prev) =>
                            prev.map((a) =>
                              a.id === alarm.id ? { ...a, includeQuote: e.target.checked } : a
                            )
                          )
                        }
                        className="accent-emerald-800"
                      />
                      <span>{isOr ? 'ସୁବିଚାର' : 'Quote'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alarm.includeNews}
                        onChange={(e) =>
                          setWakeAlarms((prev) =>
                            prev.map((a) =>
                              a.id === alarm.id ? { ...a, includeNews: e.target.checked } : a
                            )
                          )
                        }
                        className="accent-emerald-800"
                      />
                      <span>{isOr ? 'ଖବର' : 'Headlines'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alarm.includeDateSignificance}
                        onChange={(e) =>
                          setWakeAlarms((prev) =>
                            prev.map((a) =>
                              a.id === alarm.id
                                ? { ...a, includeDateSignificance: e.target.checked }
                                : a
                            )
                          )
                        }
                        className="accent-emerald-800"
                      />
                      <span>{isOr ? 'ତାରିଖ ମହତ୍ତ୍ୱ' : 'Date Significance'}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        playWakeAlarmTone(alarm.tone);
                        setActiveTrigger({
                          kind: 'wake',
                          id: alarm.id,
                          title: alarm.label,
                          subtitle: isOr
                            ? 'ସକାଳ ଅଡିଓ ବ୍ରିଫିଂ ଚାଲିଛି...'
                            : 'Playing your morning audio briefing...',
                          time: alarm.time,
                        });
                        window.setTimeout(() => playMorningBriefingAudio(alarm), 1000);
                      }}
                      className="ml-auto inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ପରୀକ୍ଷା କରନ୍ତୁ' : 'Ring & Test'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* RIGHT (7 cols): TODAY'S SYNTHETIC MORNING AUDIO BRIEFING */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-emerald-800">
                  {briefing.source === 'ai'
                    ? isOr
                      ? 'ଆଜିର AI ଅଡିଓ ବ୍ରିଫିଂ'
                      : 'Fresh AI Morning Briefing'
                    : isOr
                    ? 'ଅଫଲାଇନ୍ ପ୍ରସ୍ତୁତ ସକାଳ ବ୍ରିଫିଂ'
                    : 'Ready Offline Morning Briefing'}
                  <span aria-hidden="true"> · </span>
                  <span>{briefing.dateLabel}</span>
                </p>
                <h2 className="text-xl font-bold text-slate-950 mt-1">{briefing.greeting}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loadingBriefing}
                  onClick={handleRefreshAiBriefing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[44px]"
                >
                  {loadingBriefing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>{isOr ? 'ନୂଆ AI ବ୍ରିଫିଂ' : 'Refresh AI Briefing'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (speakingBriefing) {
                      stopSpeaking();
                      setSpeakingBriefing(false);
                    } else {
                      playWakeAlarmTone('sunrise');
                      window.setTimeout(() => playMorningBriefingAudio(), 900);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                >
                  {speakingBriefing ? (
                    <>
                      <Square className="w-4 h-4" />
                      <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop Briefing'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>{isOr ? 'ଅଡିଓ ବ୍ରିଫିଂ ଶୁଣନ୍ତୁ' : 'Play Audio Briefing'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {briefingError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-900">
                {briefingError}
              </div>
            )}

            {/* Motivational Quote Block */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                {isOr ? 'ଆଜିର ପ୍ରେରଣାଦାୟକ ବାଣୀ' : 'Motivational Quote'}
              </p>
              <blockquote className="text-lg font-semibold text-slate-950 leading-relaxed">
                “{briefing.motivationalQuote}”
              </blockquote>
              <p className="text-sm font-medium text-emerald-800">— {briefing.quoteAuthor}</p>
            </div>

            {/* Date Significance */}
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900">
                {isOr ? 'ଆଜିର ତାରିଖର ବିଶେଷତ୍ୱ' : 'Date Significance'}
              </h3>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                {briefing.dateSignificance}
              </p>
            </div>

            {/* Daily News Headlines */}
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <h3 className="text-sm font-bold text-slate-900">
                {isOr ? 'ଆଜିର ମୁଖ୍ୟ ଖବର ଓ ସୂଚନା' : "Today's News & Awareness Headlines"}
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {briefing.newsHeadlines.map((item, idx) => (
                  <div key={idx} className="p-4 bg-white space-y-1">
                    <p className="text-xs font-bold text-emerald-800">
                      0{idx + 1}. {item.topic}
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed">{item.headline}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: TIMED AGENDA ALERTS (DAILY PLANNER)                           */}
      {/* ==================================================================== */}
      {activeTab === 'agenda' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT (5 cols): ADD TIMED AGENDA FORM */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-lg font-bold text-slate-950">
                {isOr ? 'ନୂଆ କାର୍ଯ୍ୟ ଓ ଆଲର୍ଟ ଯୋଡ଼ନ୍ତୁ' : 'Schedule Timed Agenda'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOr
                  ? 'ଠିକ୍ ସମୟରେ ଘଣ୍ଟି ଓ ସ୍ୱର ମାଧ୍ୟମରେ ଆପଣଙ୍କ ମୁଖ୍ୟ କାର୍ଯ୍ୟ ମନେପକାଇ ଦେବ।'
                  : 'Set exact start times to receive spoken audio alerts for your key daily agendas.'}
              </p>
            </div>

            <form onSubmit={handleAddAgenda} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'କାର୍ଯ୍ୟ / ଏଜେଣ୍ଡା *' : 'Agenda / Task Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={newAgendaTitle}
                  onChange={(e) => setNewAgendaTitle(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯଥା: ବ୍ୟାଙ୍କ କାମ / ଜମି ପରିଦର୍ଶନ / ଅଧ୍ୟୟନ'
                      : 'e.g., Client call, Bank visit, Evening revision'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ଆଲର୍ଟ ସମୟ *' : 'Alert Time *'}
                  </label>
                  <input
                    type="time"
                    required
                    value={newAgendaTime}
                    onChange={(e) => setNewAgendaTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular font-bold text-slate-950 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ବର୍ଗ' : 'Category'}
                  </label>
                  <select
                    value={newAgendaCategory}
                    onChange={(e) => setNewAgendaCategory(e.target.value as AgendaCategory)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                  >
                    <option value="main">{isOr ? 'ମୁଖ୍ୟ କାର୍ଯ୍ୟ' : 'Main Work'}</option>
                    <option value="health">{isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ' : 'Health'}</option>
                    <option value="family">{isOr ? 'ପରିବାର' : 'Family'}</option>
                    <option value="learning">{isOr ? 'ଅଧ୍ୟୟନ' : 'Learning'}</option>
                    <option value="errand">{isOr ? 'ଅନ୍ୟାନ୍ୟ' : 'Errand'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଟିପ୍ପଣୀ (ଐଚ୍ଛିକ)' : 'Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={newAgendaNotes}
                  onChange={(e) => setNewAgendaNotes(e.target.value)}
                  placeholder={isOr ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ସୂଚନା ଲେଖନ୍ତୁ' : 'Preparation details or location'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAgendaIsMain}
                    onChange={(e) => setNewAgendaIsMain(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>{isOr ? 'ମୁଖ୍ୟ ଏଜେଣ୍ଡା (Main Agenda)' : 'Mark as Main Agenda'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAgendaAlert}
                    onChange={(e) => setNewAgendaAlert(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>{isOr ? 'ଅଡିଓ ଆଲର୍ଟ ଚାଲୁ' : 'Audible Voice Alert'}</span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[48px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isOr ? 'କାର୍ଯ୍ୟ ସୂଚୀରେ ଯୋଡ଼ନ୍ତୁ' : 'Add to Daily Schedule'}</span>
              </button>
            </form>
          </section>

          {/* RIGHT (7 cols): CHRONOLOGICAL AGENDA LIST & COMPLETION BAR */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="space-y-3 border-b border-slate-200 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {isOr ? 'ଆଜିର ସମୟ-ଭିତ୍ତିକ କାର୍ଯ୍ୟ ସୂଚୀ' : "Today's Timed Agenda"}
                  </h2>
                  <p className="text-xs text-slate-600 font-mono-tabular mt-0.5">
                    {completedAgendasCount} / {agendas.length} {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'completed'} (
                    {agendaProgressPct}%)
                  </p>
                </div>

                {/* Filter Segmented Control */}
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {(
                    [
                      { id: 'all', label: isOr ? 'ସମସ୍ତ' : 'All' },
                      { id: 'main', label: isOr ? 'ମୁଖ୍ୟ' : 'Main' },
                      { id: 'pending', label: isOr ? 'ବାକି' : 'Pending' },
                      { id: 'done', label: isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Done' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAgendaFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        agendaFilter === f.id
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-700 transition-[width] duration-300"
                  style={{ width: `${agendaProgressPct}%` }}
                />
              </div>
            </div>

            {filteredAgendas.length > 0 ? (
              <div className="divide-y divide-slate-200">
                {filteredAgendas.map((item) => (
                  <div
                    key={item.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setAgendas((prev) =>
                            prev.map((a) =>
                              a.id === item.id ? { ...a, completed: !a.completed } : a
                            )
                          )
                        }
                        aria-label={`Toggle ${item.title}`}
                        className="mt-0.5 text-emerald-800 hover:text-emerald-950 cursor-pointer shrink-0 p-1"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          <span className="font-mono-tabular font-bold text-slate-900">
                            {formatHHMM12(item.time)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{categoryLabels[item.category][isOr ? 'or' : 'en']}</span>
                          {item.isMainAgenda && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-semibold text-emerald-800">
                                {isOr ? 'ମୁଖ୍ୟ ଏଜେଣ୍ଡା' : 'Main Agenda'}
                              </span>
                            </>
                          )}
                        </p>
                        <h3
                          className={`text-base font-bold mt-0.5 ${
                            item.completed ? 'line-through text-slate-400' : 'text-slate-950'
                          }`}
                        >
                          {item.title}
                        </h3>
                        {item.notes && (
                          <p className="text-xs text-slate-600 mt-0.5">{item.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          playAgendaAlertChime();
                          window.setTimeout(() => {
                            speakText(
                              isOr
                                ? `କାର୍ଯ୍ୟ ସୂଚୀ: ${item.title}। ସମୟ ${formatHHMM12(item.time)}।`
                                : `Agenda alert: ${item.title}, scheduled at ${formatHHMM12(item.time)}.`,
                              lang
                            );
                          }, 500);
                        }}
                        title={isOr ? 'ଆଲର୍ଟ ଶୁଣନ୍ତୁ' : 'Test audible alert'}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setAgendas((prev) =>
                            prev.map((a) =>
                              a.id === item.id ? { ...a, alertEnabled: !a.alertEnabled } : a
                            )
                          )
                        }
                        title={item.alertEnabled ? 'Mute alert' : 'Enable alert'}
                        className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border cursor-pointer ${
                          item.alertEnabled
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-400'
                        }`}
                      >
                        {item.alertEnabled ? (
                          <Bell className="w-4 h-4" />
                        ) : (
                          <BellOff className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setAgendas((prev) => prev.filter((a) => a.id !== item.id))
                        }
                        aria-label={`Delete ${item.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                {isOr
                  ? 'ଏହି ଫିଲ୍ଟର୍‌ରେ କୌଣସି କାର୍ଯ୍ୟ ନାହିଁ।'
                  : 'No agenda tasks match this filter.'}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: BEDTIME ROUTINE, WIND-DOWN & RELAXING AUDIO / BHAJANS / LORE  */}
      {/* ==================================================================== */}
      {activeTab === 'bedtime' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT (5 cols): BEDTIME ALARM & DEVICE-OFF WIND-DOWN */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ରାତ୍ରି ଶୋଇବା ଆଲାର୍ମ' : 'Bedtime & Wind-Down Alarm'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ଫୋନ୍ ବନ୍ଦ କରିବା ଏବଂ ଶାନ୍ତ ନିଦ୍ରା ପାଇଁ ସ୍ମାରକ'
                    : 'Prompts winding down, turning off devices, and starting sleep audio'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBedtimeCfg((p) => ({ ...p, enabled: !p.enabled }))}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer min-h-[40px] ${
                  bedtimeCfg.enabled
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-slate-100 text-slate-600 border-slate-300'
                }`}
              >
                {bedtimeCfg.enabled ? (isOr ? 'ଚାଲୁ' : 'ON') : isOr ? 'ବନ୍ଦ' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଶୋଇବା ସମୟ' : 'Target Bedtime'}
                </label>
                <input
                  type="time"
                  value={bedtimeCfg.bedtime}
                  onChange={(e) => setBedtimeCfg((p) => ({ ...p, bedtime: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-lg font-mono-tabular font-bold text-slate-950 min-h-[46px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ପୂର୍ବ ସ୍ମାରକ (Wind-Down)' : 'Wind-Down Prompt'}
                </label>
                <select
                  value={bedtimeCfg.windDownMinutesBefore}
                  onChange={(e) =>
                    setBedtimeCfg((p) => ({
                      ...p,
                      windDownMinutesBefore: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[46px]"
                >
                  <option value={0}>{isOr ? 'କେବଳ ଶୋଇବା ସମୟ' : 'At bedtime only'}</option>
                  <option value={15}>15 {isOr ? 'ମି. ପୂର୍ବରୁ' : 'min before'}</option>
                  <option value={30}>30 {isOr ? 'ମି. ପୂର୍ବରୁ' : 'min before'}</option>
                  <option value={45}>45 {isOr ? 'ମି. ପୂର୍ବରୁ' : 'min before'}</option>
                </select>
              </div>
            </div>

            <p className="text-xs text-slate-600 font-mono-tabular">
              {isOr ? 'ପ୍ରସ୍ତୁତି ଆଲର୍ଟ:' : 'Wind-Down Alert:'}{' '}
              <strong className="text-slate-900">{formatHHMM12(windDownTimePreview)}</strong>
              <span aria-hidden="true"> · </span>
              {isOr ? 'ଶୋଇବା ଆଲାର୍ମ:' : 'Bedtime:'}{' '}
              <strong className="text-slate-900">{formatHHMM12(bedtimeCfg.bedtime)}</strong>
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଆପେ ଅଡିଓ ଚାଲିବ' : 'Auto-Play at Bedtime'}
                </label>
                <select
                  value={bedtimeCfg.autoPlayMode}
                  onChange={(e) =>
                    setBedtimeCfg((p) => ({
                      ...p,
                      autoPlayMode: e.target.value as BedtimeConfig['autoPlayMode'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-950 min-h-[44px]"
                >
                  <option value="none">{isOr ? 'କେବଳ ଆଲାର୍ମ' : 'Prompt Only'}</option>
                  <option value="ambient">{isOr ? 'ଶାନ୍ତ ପ୍ରକୃତି ସ୍ୱର' : 'Ambient Sound'}</option>
                  <option value="bhajan">{isOr ? 'ସନ୍ଧ୍ୟା ଭଜନ' : 'Evening Bhajan'}</option>
                  <option value="story">{isOr ? 'ପୌରାଣିକ କାହାଣୀ' : 'Mythological Story'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ସ୍ଲିପ୍ ଟାଇମର୍' : 'Sleep Timer'}
                </label>
                <select
                  value={bedtimeCfg.sleepTimerMinutes}
                  onChange={(e) =>
                    setBedtimeCfg((p) => ({
                      ...p,
                      sleepTimerMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                >
                  <option value={10}>10 min</option>
                  <option value={15}>15 min</option>
                  <option value={20}>20 min</option>
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                </select>
              </div>
            </div>

            {/* Device-Off Wind-Down Checklist */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Smartphone className="w-4 h-4 text-indigo-700" />
                <span>{isOr ? 'ଶୋଇବା ପୂର୍ବରୁ ଅଭ୍ୟାସ ତାଲିକା' : 'Device-Off Wind-Down Checklist'}</span>
              </div>
              {[
                {
                  key: 'dimLights',
                  en: 'Dim room lights and reduce screen brightness',
                  or: 'ଘରର ଆଲୋକ ଓ ମୋବାଇଲ୍ ବ୍ରାଇଟନେସ୍ କମ୍ କରନ୍ତୁ',
                },
                {
                  key: 'silencePhone',
                  en: 'Switch phone to Do Not Disturb / Silent mode',
                  or: 'ଫୋନ୍‌କୁ ସାଇଲେଣ୍ଟ କିମ୍ବା DND ମୋଡ୍‌ରେ ରଖନ୍ତୁ',
                },
                {
                  key: 'warmWater',
                  en: 'Take evening medications & sip warm water',
                  or: 'ରାତିର ଔଷଧ ଖାଇ ଉଷୁମ ପାଣି ପିଅନ୍ତୁ',
                },
                {
                  key: 'devicesAway',
                  en: 'Place phone away from pillow before sleeping',
                  or: 'ଶୋଇବା ପୂର୍ବରୁ ଫୋନ୍ ତକିଆଠାରୁ ଦୂରରେ ରଖନ୍ତୁ',
                },
              ].map((step) => (
                <label
                  key={step.key}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer py-0.5"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(bedtimeChecklist[step.key])}
                    onChange={(e) =>
                      setBedtimeChecklist((prev) => ({ ...prev, [step.key]: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-emerald-800 shrink-0"
                  />
                  <span className={bedtimeChecklist[step.key] ? 'line-through text-slate-400' : ''}>
                    {isOr ? step.or : step.en}
                  </span>
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => triggerBedtimeSequence('bedtime')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[46px]"
            >
              <Moon className="w-4 h-4" />
              <span>{isOr ? 'ରାତ୍ରି ରୁଟିନ୍ ଆରମ୍ଭ / ପରୀକ୍ଷା କରନ୍ତୁ' : 'Start / Test Bedtime Routine Now'}</span>
            </button>
          </section>

          {/* RIGHT (7 cols): RELAXING AMBIENT SOUNDS, BHAJANS & MYTHOLOGICAL STORIES */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ଶାନ୍ତ ଅଡିଓ, ଭଜନ ଓ ପୌରାଣିକ କାହାଣୀ'
                    : 'Relaxing Sounds, Bhajans & Mythological Stories'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ପ୍ରକୃତି ସ୍ୱର, ତାନପୁରା, ଭଜନ ଓ କାହାଣୀ ଶୁଣି ଶାନ୍ତ ନିଦ୍ରା ପାଆନ୍ତୁ।'
                    : 'Offline Web Audio soundscapes paired with devotional bhajans and timeless bedtime tales.'}
                </p>
              </div>

              {sleepTimerSecondsLeft !== null && (
                <div className="flex items-center gap-2 text-xs font-mono-tabular font-bold text-indigo-900">
                  <span>
                    {isOr ? 'ଟାଇମର୍:' : 'Sleep Timer:'} {formatTimerMMSS(sleepTimerSecondsLeft)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSleepTimerSecondsLeft(null)}
                    className="underline text-slate-600 hover:text-slate-950 cursor-pointer"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>

            {/* Audio Mode Segmented Control */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'ambient', icon: Music, label: isOr ? 'ଶାନ୍ତ ସ୍ୱର' : 'Ambient Sounds' },
                  { id: 'bhajan', icon: Volume2, label: isOr ? 'ଭଜନ ଓ ପ୍ରାର୍ଥନା' : 'Bhajans' },
                  { id: 'story', icon: BookOpen, label: isOr ? 'ପୌରାଣିକ କାହାଣୀ' : 'Stories' },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBedtimeAudioTab(m.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[40px] ${
                      bedtimeAudioTab === m.id
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* SUB-VIEW A: AMBIENT SOUNDSCAPES (100% OFFLINE WEB AUDIO) */}
            {bedtimeAudioTab === 'ambient' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {(
                    [
                      {
                        id: 'tanpura',
                        icon: Music,
                        titleEn: 'Meditative Tanpura Drone',
                        titleOr: 'ଶାନ୍ତ ତାନପୁରା ସ୍ୱର (ସା-ପା-ସା)',
                        descEn: 'Warm classical harmonic drone for prayers & deep calm',
                        descOr: 'ଧ୍ୟାନ, ଭଜନ ଓ ଶାନ୍ତ ନିଦ୍ରା ପାଇଁ ଶାସ୍ତ୍ରୀୟ ତାନପୁରା',
                      },
                      {
                        id: 'rain',
                        icon: CloudRain,
                        titleEn: 'Gentle Monsoon Rain',
                        titleOr: 'ମୃଦୁ ବର୍ଷା ଶବ୍ଦ',
                        descEn: 'Soft steady rain soundscape for masking night noise',
                        descOr: 'ରାତିର ଶାନ୍ତ ବର୍ଷା ଶବ୍ଦ ଯାହା ମନକୁ ଶୀତଳ କରେ',
                      },
                      {
                        id: 'night_breeze',
                        icon: Wind,
                        titleEn: 'Calm Night Breeze',
                        titleOr: 'ଶୀତଳ ରାତ୍ରି ପବନ',
                        descEn: 'Slow low-frequency wind wave for effortless relaxation',
                        descOr: 'ଧୀର ରାତ୍ରି ପବନର ଶାନ୍ତ ତରଙ୍ଗ',
                      },
                      {
                        id: 'evening_chimes',
                        icon: Bell,
                        titleEn: 'Soft Evening Chimes',
                        titleOr: 'ସନ୍ଧ୍ୟା ଘଣ୍ଟି ତରଙ୍ଗ',
                        descEn: 'Spaced harmonic chimes over a warm soothing drone',
                        descOr: 'ମୃଦୁ ସନ୍ଧ୍ୟା ଘଣ୍ଟି ଓ ଶାନ୍ତ ସଙ୍ଗୀତ',
                      },
                    ] as const
                  ).map((track) => {
                    const Icon = track.icon;
                    const playing = ambientPlayingTrack === track.id;
                    return (
                      <div
                        key={track.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                          playing
                            ? 'border-emerald-700 bg-emerald-50/70'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              playing
                                ? 'bg-emerald-800 text-white'
                                : 'bg-white border border-slate-200 text-slate-700'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-950">
                              {isOr ? track.titleOr : track.titleEn}
                            </h3>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {isOr ? track.descOr : track.descEn}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setBedtimeCfg((p) => ({ ...p, ambientTrack: track.id }));
                              if (playing) {
                                stopAmbientTrack();
                              } else {
                                startAmbientTrack(track.id, true);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                              playing
                                ? 'bg-slate-900 text-white'
                                : 'bg-emerald-800 text-white hover:bg-emerald-900'
                            }`}
                          >
                            {playing ? (
                              <>
                                <Square className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop'}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ବଜାନ୍ତୁ' : 'Play Sound'}</span>
                              </>
                            )}
                          </button>

                          {bedtimeCfg.ambientTrack === track.id && (
                            <span className="text-[11px] font-semibold text-emerald-800">
                              {isOr ? 'ଡିଫଲ୍ଟ' : 'Default'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Volume & Global Stop Control */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                    {ambientPlayingTrack ? (
                      <Volume2 className="w-4 h-4 text-emerald-800 shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {isOr ? 'ସ୍ୱର ମାତ୍ରା:' : 'Volume:'}
                    </label>
                    <input
                      type="range"
                      min={0.05}
                      max={0.85}
                      step={0.05}
                      value={ambientVolume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      className="flex-1 accent-emerald-800 cursor-pointer"
                    />
                    <span className="text-xs font-mono-tabular font-semibold text-slate-700 w-9 text-right">
                      {Math.round(ambientVolume * 100)}%
                    </span>
                  </div>

                  {ambientPlayingTrack && (
                    <button
                      type="button"
                      onClick={stopAmbientTrack}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[38px]"
                    >
                      {isOr ? 'ସବୁ ଅଡିଓ ବନ୍ଦ' : 'Stop Sound'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* SUB-VIEW B & C: BHAJANS OR MYTHOLOGICAL STORIES */}
            {(bedtimeAudioTab === 'bhajan' || bedtimeAudioTab === 'story') && (
              <div className="space-y-4">
                {/* Generate Fresh AI Bhajan / Story Bar */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <select
                    value={storyTheme}
                    onChange={(e) => setStoryTheme(e.target.value)}
                    aria-label="Theme for bedtime bhajan or story"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                  >
                    {BEDTIME_STORY_THEMES.map((th) => (
                      <option key={th.id} value={th.en}>
                        {isOr ? th.or : th.en}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={generatingBedtimeMode !== null}
                    onClick={() => handleGenerateBedtimeAi(bedtimeAudioTab)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    {generatingBedtimeMode === bedtimeAudioTab ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isOr ? 'ତିଆରି ହେଉଛି...' : 'Generating...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>
                          {bedtimeAudioTab === 'bhajan'
                            ? isOr
                              ? 'ନୂଆ ଭଜନ ତିଆରି (AI)'
                              : 'Generate Fresh Bhajan'
                            : isOr
                            ? 'ନୂଆ କାହାଣୀ ତିଆରି (AI)'
                            : 'Generate Mythological Story'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {bedtimeAiError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900">
                    {bedtimeAiError}
                  </div>
                )}

                <div className="space-y-4">
                  {fullBedtimeLibrary
                    .filter((item) => item.mode === bedtimeAudioTab)
                    .map((item) => {
                      const isSpeakingThis = speakingItemId === item.id;
                      return (
                        <article
                          key={item.id}
                          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-medium text-emerald-800">
                                {item.subtitle}
                                {item.isAiGenerated && ` · ${isOr ? 'ନୂଆ AI ରଚନା' : 'AI Generated'}`}
                              </p>
                              <h3 className="text-base sm:text-lg font-bold text-slate-950 mt-0.5">
                                {item.title}
                              </h3>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isSpeakingThis) {
                                    stopSpeaking();
                                    setSpeakingItemId(null);
                                  } else {
                                    setBedtimeCfg((p) => ({ ...p, selectedContentId: item.id }));
                                    playBedtimeNarrative(item, true);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px] ${
                                  isSpeakingThis
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-emerald-800 text-white hover:bg-emerald-900'
                                }`}
                              >
                                {isSpeakingThis ? (
                                  <>
                                    <Square className="w-3.5 h-3.5" />
                                    <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Stop Audio'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3.5 h-3.5" />
                                    <span>
                                      {isOr ? 'ଶୁଣନ୍ତୁ (ତାନପୁରା ସହ)' : 'Listen with Calm Audio'}
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
                            {item.paragraphs.map((p, idx) => (
                              <p key={idx}>{p}</p>
                            ))}
                          </div>

                          {item.moralOrBlessing && (
                            <p className="text-xs font-semibold text-emerald-900 pt-2 border-t border-slate-100">
                              {item.moralOrBlessing}
                            </p>
                          )}
                        </article>
                      );
                    })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
      </div>
    </div>
  );
}
