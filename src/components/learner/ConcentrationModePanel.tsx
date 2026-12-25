import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Languages,
  Library,
  Lock,
  MessageSquareText,
  PhoneCall,
  Shield,
  ShieldCheck,
  Smartphone,
  Target,
  Unlock,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  getLocalDateKey,
  loadActiveConcentrationSession,
  loadConcentrationHistory,
  loadConcentrationPrefs,
  playStudyChime,
  recordConcentrationHistory,
  saveActiveConcentrationSession,
  saveConcentrationPrefs,
  type ActiveConcentrationSession,
  type ConcentrationHistoryEntry,
  type PermittedAppId,
} from '../../utils/plannerStorage';

export interface ConcentrationToolShortcut {
  id: 'resources' | 'daily-test' | 'practice' | 'doubt' | 'english';
}

interface ConcentrationModePanelProps {
  lang: Language;
  defaultFocusGoal?: string;
  queuedAlertCount: number;
  onSessionCompleted: (minutesFocused: number) => void;
  onOpenPermittedTool?: (toolId: ConcentrationToolShortcut['id']) => void;
  onLockStateChange?: (active: boolean) => void;
}

interface AppOption {
  id: PermittedAppId;
  labelEn: string;
  labelOr: string;
  descEn: string;
  descOr: string;
  category: 'emergency' | 'study';
  icon: typeof PhoneCall;
  toolId?: ConcentrationToolShortcut['id'];
}

const PERMITTED_APP_OPTIONS: AppOption[] = [
  {
    id: 'emergency-call',
    labelEn: 'Emergency Calls (112)',
    labelOr: 'ଜରୁରୀ କଲ୍ (112)',
    descEn: 'Always reachable safety dialer',
    descOr: 'ସର୍ବଦା ଉପଲବ୍ଧ ସୁରକ୍ଷା କଲ୍',
    category: 'emergency',
    icon: PhoneCall,
  },
  {
    id: 'parent-call',
    labelEn: 'Parent / Guardian Call',
    labelOr: 'ଅଭିଭାବକ କଲ୍',
    descEn: 'Quick dial to trusted contact',
    descOr: 'ବିଶ୍ୱସ୍ତ ନମ୍ବରକୁ ତୁରନ୍ତ କଲ୍',
    category: 'emergency',
    icon: Smartphone,
  },
  {
    id: 'study-notes',
    labelEn: 'Focus Scratchpad',
    labelOr: 'ଅଧ୍ୟୟନ ନୋଟ୍‌ପ୍ୟାଡ୍',
    descEn: 'Distraction-free note taking inside shield',
    descOr: 'ସିଧା ନୋଟ୍ ଲେଖିବା ସୁବିଧା',
    category: 'study',
    icon: BookOpen,
  },
  {
    id: 'digital-library',
    labelEn: 'Digital Library',
    labelOr: 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ',
    descEn: 'Textbook chapters & study packs',
    descOr: 'ପାଠ୍ୟପୁସ୍ତକ ଓ ଅଧ୍ୟୟନ ସାମଗ୍ରୀ',
    category: 'study',
    icon: Library,
    toolId: 'resources',
  },
  {
    id: 'daily-test',
    labelEn: 'Daily Test & Syllabus',
    labelOr: 'ଦୈନିକ ଟେଷ୍ଟ୍',
    descEn: 'Syllabus-synced daily quiz',
    descOr: 'ସିଲାବସ୍ ଭିତ୍ତିକ କୁଇଜ୍',
    category: 'study',
    icon: BookOpenCheck,
    toolId: 'daily-test',
  },
  {
    id: 'practice-tests',
    labelEn: 'Practice Tests',
    labelOr: 'ଅଭ୍ୟାସ ଟେଷ୍ଟ୍',
    descEn: 'Timed mock quizzes',
    descOr: 'ମକ୍ ଅଭ୍ୟାସ ପରୀକ୍ଷା',
    category: 'study',
    icon: Target,
    toolId: 'practice',
  },
  {
    id: 'doubt-solver',
    labelEn: 'Doubt Solver',
    labelOr: 'ସନ୍ଦେହ ସମାଧାନ',
    descEn: 'Ask focused subject doubts',
    descOr: 'ବିଷୟଗତ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ',
    category: 'study',
    icon: MessageSquareText,
    toolId: 'doubt',
  },
  {
    id: 'english-tutor',
    labelEn: 'English Tutor',
    labelOr: 'ଇଂରାଜୀ ଅଭ୍ୟାସ',
    descEn: 'Guided English study practice',
    descOr: 'ଇଂରାଜୀ କଥନ ଅଭ୍ୟାସ',
    category: 'study',
    icon: Languages,
    toolId: 'english',
  },
];

const BLOCKED_CATEGORIES = [
  { en: 'Social Media (Instagram, YouTube, X, Snapchat, Facebook)', or: 'ସୋସିଆଲ୍ ମିଡିଆ (Instagram, YouTube, Facebook)' },
  { en: 'Messaging & Group Chats (WhatsApp, Telegram, SMS popups)', or: 'ମେସେଜିଂ ଓ ଗ୍ରୁପ୍ ଚାଟ୍ (WhatsApp, Telegram)' },
  { en: 'Short Video Reels, Games & Entertainment Apps', or: 'ସର୍ଟ ଭିଡିଓ, ଗେମ୍ ଓ ମନୋରଞ୍ଜନ ଆପ୍' },
  { en: 'Non-Essential Notifications, Alerts & Browser Popups', or: 'ଅନାବଶ୍ୟକ ନୋଟିଫିକେସନ୍ ଓ ଆଲର୍ଟ' },
];

const DURATION_PRESETS = [15, 25, 45, 60, 90];

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ConcentrationModePanel({
  lang,
  defaultFocusGoal = '',
  queuedAlertCount,
  onSessionCompleted,
  onOpenPermittedTool,
  onLockStateChange,
}: ConcentrationModePanelProps) {
  const isOr = lang === 'or';
  const prefs = useMemo(() => loadConcentrationPrefs(), []);

  const [durationMinutes, setDurationMinutes] = useState<number>(prefs.durationMinutes);
  const [permittedApps, setPermittedApps] = useState<PermittedAppId[]>(prefs.permittedApps);
  const [emergencyPhone, setEmergencyPhone] = useState<string>(prefs.emergencyPhone);
  const [focusGoal, setFocusGoal] = useState<string>(defaultFocusGoal);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<ActiveConcentrationSession | null>(() =>
    loadActiveConcentrationSession()
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const existing = loadActiveConcentrationSession();
    return existing ? Math.max(0, Math.ceil((existing.endAtMs - Date.now()) / 1000)) : 0;
  });

  const [history, setHistory] = useState<ConcentrationHistoryEntry[]>(() =>
    loadConcentrationHistory()
  );
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchpadText, setScratchpadText] = useState('');
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [awayBanner, setAwayBanner] = useState(false);
  const [completionBanner, setCompletionBanner] = useState<{
    minutes: number;
    distractions: number;
  } | null>(null);

  const sessionRef = useRef<ActiveConcentrationSession | null>(activeSession);
  sessionRef.current = activeSession;

  useEffect(() => {
    if (defaultFocusGoal && !activeSession) {
      setFocusGoal(defaultFocusGoal);
    }
  }, [defaultFocusGoal, activeSession]);

  useEffect(() => {
    saveConcentrationPrefs({ durationMinutes, permittedApps, emergencyPhone });
  }, [durationMinutes, permittedApps, emergencyPhone]);

  useEffect(() => {
    onLockStateChange?.(Boolean(activeSession));
  }, [activeSession, onLockStateChange]);

  // Countdown tick based on wall-clock endAtMs so refresh or tab sleep never skews the timer
  useEffect(() => {
    if (!activeSession) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((activeSession.endAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        const entry: ConcentrationHistoryEntry = {
          id: `conc-${Date.now()}`,
          date: getLocalDateKey(),
          durationMinutes: activeSession.durationMinutes,
          permittedApps: activeSession.permittedApps,
          distractionCount: activeSession.distractionCount,
          completedFull: true,
          focusGoal: activeSession.focusGoal,
          endedAtMs: Date.now(),
        };
        setHistory(recordConcentrationHistory(entry));
        saveActiveConcentrationSession(null);
        setActiveSession(null);
        setShowUnlockModal(false);
        setShowScratchpad(false);
        setAwayBanner(false);
        setCompletionBanner({
          minutes: activeSession.durationMinutes,
          distractions: activeSession.distractionCount,
        });
        playStudyChime('pomodoro');
        onSessionCompleted(activeSession.durationMinutes);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeSession, onSessionCompleted]);

  // Tab-switch / leave-app guard while Concentration Mode is active
  useEffect(() => {
    if (!activeSession) return;
    const onVisibility = () => {
      if (document.hidden && sessionRef.current) {
        const next: ActiveConcentrationSession = {
          ...sessionRef.current,
          distractionCount: sessionRef.current.distractionCount + 1,
        };
        saveActiveConcentrationSession(next);
        setActiveSession(next);
        setAwayBanner(true);
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [activeSession]);

  const togglePermittedApp = (appId: PermittedAppId) => {
    setSelectionNotice(null);
    setPermittedApps((prev) => {
      if (prev.includes(appId)) {
        if (prev.length <= 1) {
          setSelectionNotice(
            isOr
              ? 'ଅତି କମ୍‌ରେ ୧ଟି ଅନୁମତିପ୍ରାପ୍ତ ଆପ୍ ବାଛିବା ଜରୁରୀ।'
              : 'Keep at least 1 permitted app selected.'
          );
          return prev;
        }
        return prev.filter((id) => id !== appId);
      }
      if (prev.length >= 3) {
        setSelectionNotice(
          isOr
            ? 'ଆପଣ ସର୍ବାଧିକ ୩ଟି ଅନୁମତିପ୍ରାପ୍ତ ଆପ୍ ବାଛିପାରିବେ।'
            : 'You can select up to 3 permitted apps only.'
        );
        return prev;
      }
      return [...prev, appId];
    });
  };

  const handleStartConcentration = () => {
    const safeMinutes = Math.max(5, Math.min(180, Math.round(durationMinutes || 25)));
    const safeApps =
      permittedApps.length >= 1 && permittedApps.length <= 3
        ? permittedApps
        : (['emergency-call'] as PermittedAppId[]);
    const now = Date.now();
    const next: ActiveConcentrationSession = {
      active: true,
      startedAtMs: now,
      endAtMs: now + safeMinutes * 60 * 1000,
      durationMinutes: safeMinutes,
      permittedApps: safeApps,
      focusGoal: focusGoal.trim() || (isOr ? 'ଏକାଗ୍ର ଅଧ୍ୟୟନ' : 'Focused Study Session'),
      emergencyPhone: emergencyPhone.replace(/[^\d+]/g, '').slice(0, 16),
      distractionCount: 0,
    };
    setCompletionBanner(null);
    setAwayBanner(false);
    setShowUnlockModal(false);
    setUnlockInput('');
    saveActiveConcentrationSession(next);
    setActiveSession(next);
    setSecondsLeft(safeMinutes * 60);
    playStudyChime('reminder');
  };

  const handleConfirmEarlyUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    if (unlockInput.trim().toUpperCase() !== 'END') return;
    const elapsedMin = Math.max(
      1,
      Math.round((Date.now() - activeSession.startedAtMs) / 60000)
    );
    const entry: ConcentrationHistoryEntry = {
      id: `conc-${Date.now()}`,
      date: getLocalDateKey(),
      durationMinutes: Math.min(activeSession.durationMinutes, elapsedMin),
      permittedApps: activeSession.permittedApps,
      distractionCount: activeSession.distractionCount,
      completedFull: false,
      focusGoal: activeSession.focusGoal,
      endedAtMs: Date.now(),
    };
    setHistory(recordConcentrationHistory(entry));
    saveActiveConcentrationSession(null);
    setActiveSession(null);
    setShowUnlockModal(false);
    setShowScratchpad(false);
    setUnlockInput('');
  };

  const handleOpenAllowedApp = (app: AppOption) => {
    if (app.id === 'emergency-call') {
      window.location.href = 'tel:112';
      return;
    }
    if (app.id === 'parent-call') {
      const cleaned = (activeSession?.emergencyPhone || emergencyPhone).replace(/[^\d+]/g, '');
      if (cleaned.length >= 6) {
        window.location.href = `tel:${cleaned}`;
      }
      return;
    }
    if (app.id === 'study-notes') {
      setShowScratchpad((prev) => !prev);
      return;
    }
    if (app.toolId && onOpenPermittedTool) {
      onOpenPermittedTool(app.toolId);
    }
  };

  const totalSessionSeconds = (activeSession?.durationMinutes || durationMinutes) * 60;
  const elapsedPct = activeSession
    ? Math.min(100, Math.max(0, Math.round(((totalSessionSeconds - secondsLeft) / totalSessionSeconds) * 100)))
    : 0;
  const selectedAppOptions = PERMITTED_APP_OPTIONS.filter((opt) =>
    (activeSession?.permittedApps ?? permittedApps).includes(opt.id)
  );
  const needsParentPhone = permittedApps.includes('parent-call');

  return (
    <>
      {/* Configuration Card inside Study Planner */}
      <section className="liquid-glass-elevated rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-2xl bg-teal-800 text-white inline-flex items-center justify-center shrink-0 shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                {isOr ? 'ଏକାଗ୍ରତା ସୁରକ୍ଷା କବଚ' : 'Enhanced Concentration Mode'}
              </p>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
                {isOr
                  ? 'ବିଚଳନ ମୁକ୍ତ ଅଧ୍ୟୟନ ଲକ୍'
                  : 'Block Distractions & Social Media'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 max-w-2xl">
                {isOr
                  ? 'ସମୟସୀମା ସ୍ଥିର କରନ୍ତୁ ଓ ୧ ରୁ ୩ଟି ଅନୁମତିପ୍ରାପ୍ତ ଆପ୍ ବାଛନ୍ତୁ। ଅଧ୍ୟୟନ ସମୟରେ ଅନ୍ୟ ସମସ୍ତ ନୋଟିଫିକେସନ୍ ଓ ସୋସିଆଲ୍ ମିଡିଆ ସ୍ୱୟଂଚାଳିତ ଭାବେ ବନ୍ଦ ରହିବ।'
                  : 'Set your timer and choose 1 to 3 permitted apps. All other apps and notifications, including social media, are blocked for the entire duration.'}
              </p>
            </div>
          </div>

          <span className="text-xs font-mono font-bold text-teal-900 tabular-nums">
            {permittedApps.length} / 3 {isOr ? 'ଆପ୍ ବଛାଯାଇଛି' : 'permitted'}
          </span>
        </div>

        {completionBanner && (
          <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <p className="text-sm font-bold text-emerald-950 tabular-nums">
                {isOr
                  ? `${completionBanner.minutes} ମିନିଟ୍ ଏକାଗ୍ର ଅଧ୍ୟୟନ ସମ୍ପୂର୍ଣ୍ଣ! (${completionBanner.distractions} ବିଚଳନ)`
                  : `Completed ${completionBanner.minutes} min of locked focus (${completionBanner.distractions} tab exits).`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCompletionBanner(null)}
              className="text-xs font-bold text-emerald-900 hover:underline cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Step 1: Timer Duration & Goal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              {isOr ? '୧. ଅଧ୍ୟୟନ ସମୟ (ମିନିଟ୍)' : '1. Study Timer Duration'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDurationMinutes(min)}
                  className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold font-mono tabular-nums cursor-pointer transition-colors min-h-[40px] ${
                    durationMinutes === min
                      ? 'bg-teal-800 text-white shadow-sm'
                      : 'liquid-glass-control text-slate-800 hover:bg-white'
                  }`}
                >
                  {min}m
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 ml-1">
                <span className="sr-only">Custom minutes</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) =>
                    setDurationMinutes(Math.max(5, Math.min(180, Number(e.target.value) || 25)))
                  }
                  className="w-20 min-h-[40px] rounded-xl liquid-glass-control px-2.5 text-center text-sm font-mono font-bold text-slate-950 tabular-nums"
                />
                <span className="text-xs font-semibold text-slate-600">min</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              {isOr ? 'ଅଧ୍ୟୟନ ଲକ୍ଷ୍ୟ (ବୈକଳ୍ପିକ)' : 'Session Goal (Optional)'}
            </label>
            <input
              type="text"
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value)}
              placeholder={
                isOr
                  ? 'ଉଦା: ଗଣିତ ଦ୍ୱିଘାତ ସମୀକରଣ ଅଭ୍ୟାସ'
                  : 'e.g., Revise Light chapter & solve 10 MCQs'
              }
              className="w-full min-h-[40px] rounded-xl liquid-glass-control px-3.5 text-sm font-semibold text-slate-950 focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        {/* Step 2: Select 1 to 3 Permitted Applications */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {isOr
                ? '୨. ୧ ରୁ ୩ଟି ଅନୁମତିପ୍ରାପ୍ତ ଆପ୍ ବାଛନ୍ତୁ'
                : '2. Select 1 to 3 Permitted Applications'}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">
              {isOr
                ? 'ଅନ୍ୟ ସମସ୍ତ ଆପ୍ ଓ ନୋଟିଫିକେସନ୍ ବ୍ଲକ୍ ହେବ'
                : 'Everything else is blocked automatically'}
            </p>
          </div>

          {selectionNotice && (
            <p
              role="status"
              className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900"
            >
              {selectionNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {PERMITTED_APP_OPTIONS.map((app) => {
              const Icon = app.icon;
              const selected = permittedApps.includes(app.id);
              const disabled = !selected && permittedApps.length >= 3;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => togglePermittedApp(app.id)}
                  aria-pressed={selected}
                  className={`text-left rounded-2xl border p-3.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-teal-800/95 border-teal-900 text-white shadow-sm'
                      : disabled
                      ? 'bg-white/40 border-white/70 text-slate-400 hover:border-amber-300'
                      : 'bg-white/70 border-white/90 text-slate-900 hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-white/15 text-teal-100'
                        : app.category === 'emergency'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-teal-50 text-teal-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold leading-snug flex items-center justify-between gap-1">
                      <span className="truncate">{isOr ? app.labelOr : app.labelEn}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-200" />}
                    </p>
                    <p
                      className={`text-[11px] leading-snug mt-0.5 line-clamp-2 ${
                        selected ? 'text-teal-100/90' : 'text-slate-500'
                      }`}
                    >
                      {isOr ? app.descOr : app.descEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {needsParentPhone && (
            <div className="pt-1 max-w-sm">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isOr
                  ? 'ଅଭିଭାବକଙ୍କ ଜରୁରୀ ଫୋନ୍ ନମ୍ବର'
                  : 'Parent / Guardian Emergency Number'}
              </label>
              <input
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full min-h-[40px] rounded-xl liquid-glass-control px-3.5 text-sm font-mono text-slate-950"
              />
            </div>
          )}
        </div>

        {/* Automatically Blocked List Summary */}
        <div className="rounded-2xl bg-slate-900/[0.04] border border-slate-900/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <BellOff className="w-4 h-4 text-rose-700 shrink-0" />
              <span>
                {isOr
                  ? 'ସ୍ୱୟଂଚାଳିତ ଭାବେ ବ୍ଲକ୍ ହେବ:'
                  : 'Automatically Blocked During Focus:'}
              </span>
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {BLOCKED_CATEGORIES.map((b) => (isOr ? b.or : b.en)).join(' · ')}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOr
                ? 'ଟିପ୍: ସମ୍ପୂର୍ଣ୍ଣ ଫୋନ୍-ସ୍ତରର ବ୍ଲକିଂ ପାଇଁ ଡିଭାଇସ୍‌ରେ Do Not Disturb / Focus Mode ମଧ୍ୟ ଚାଲୁ ରଖନ୍ତୁ।'
                : 'Tip: Turn on your phone’s Do Not Disturb / Focus Mode too for system-level app & notification silencing.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleStartConcentration}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white px-6 py-3 text-sm font-extrabold min-h-[48px] cursor-pointer shadow-sm whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? `ଏକାଗ୍ରତା ମୋଡ୍ ଆରମ୍ଭ (${durationMinutes} ମି.)`
                : `Start Concentration Mode (${durationMinutes}m)`}
            </span>
          </button>
        </div>

        {/* Recent Concentration Sessions */}
        {history.length > 0 && (
          <div className="pt-2 border-t border-slate-900/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
            <span className="font-bold text-slate-800">
              {isOr ? 'ସଦ୍ୟ ସମାପ୍ତ:' : 'Recent Focus Sessions:'}
            </span>
            <span className="font-mono">
              {history
                .slice(0, 3)
                .map(
                  (h) =>
                    `${h.durationMinutes}m${h.completedFull ? '' : ' (early)'} · ${h.date.slice(5)}`
                )
                .join('  |  ')}
            </span>
          </div>
        )}
      </section>

      {/* Active Full-Screen Concentration Lock Shield */}
      {activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Concentration Mode Active"
          className="fixed inset-0 z-[120] overflow-y-auto bg-gradient-to-br from-[#07262d] via-[#0a363c] to-[#081f29] text-white"
        >
          <div className="min-h-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex flex-col justify-between gap-6">
            {/* Shield Top Bar */}
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-200">
                <Shield className="w-4 h-4 shrink-0" />
                <span>
                  {isOr ? 'ଏକାଗ୍ରତା ମୋଡ୍ ସକ୍ରିୟ' : 'Concentration Mode Active'}
                </span>
                <span className="text-teal-400">·</span>
                <span className="text-rose-200 inline-flex items-center gap-1">
                  <BellOff className="w-3.5 h-3.5" />
                  {isOr ? 'ନୋଟିଫିକେସନ୍ ବ୍ଲକ୍' : 'Notifications Blocked'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setUnlockInput('');
                  setShowUnlockModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଶୀଘ୍ର ଅନଲକ୍' : 'Unlock Early'}</span>
              </button>
            </header>

            {/* Center Countdown Display */}
            <div className="text-center space-y-5 my-auto py-4">
              {awayBanner && (
                <div className="inline-flex items-center gap-2 rounded-2xl bg-amber-500/20 border border-amber-300/40 px-4 py-2 text-xs font-bold text-amber-100">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {isOr
                      ? `ଫେରିଆସିଥିବାରୁ ଧନ୍ୟବାଦ! ଆପଣ ${activeSession.distractionCount} ଥର ଟ୍ୟାବ୍ ଛାଡ଼ିଥିଲେ।`
                      : `Welcome back — stay focused (${activeSession.distractionCount} distraction${activeSession.distractionCount === 1 ? '' : 's'} detected).`}
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-sm font-semibold text-teal-200">
                  {activeSession.focusGoal}
                </p>
                <p className="text-6xl sm:text-8xl font-extrabold font-mono tracking-tight tabular-nums text-white drop-shadow-sm">
                  {formatCountdown(secondsLeft)}
                </p>
                <p className="text-xs font-semibold text-teal-200/80 tabular-nums">
                  {elapsedPct}% {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'complete'}
                  {queuedAlertCount > 0
                    ? ` · ${queuedAlertCount} ${isOr ? 'ଆଲର୍ଟ ଅଟକାଯାଇଛି' : 'alert(s) muted until done'}`
                    : ''}
                </p>
              </div>

              <div className="max-w-md mx-auto h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-300 to-emerald-400 transition-all duration-700"
                  style={{ width: `${elapsedPct}%` }}
                />
              </div>

              {/* Permitted Apps (Strictly 1–3) */}
              <div className="space-y-3 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-200">
                  {isOr
                    ? `ଅନୁମତିପ୍ରାପ୍ତ ଆପ୍ (${selectedAppOptions.length})`
                    : `Permitted Applications (${selectedAppOptions.length})`}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
                  {selectedAppOptions.map((app) => {
                    const Icon = app.icon;
                    const isEmergency = app.category === 'emergency';
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => handleOpenAllowedApp(app)}
                        className={`rounded-2xl border p-4 text-left flex items-center gap-3 backdrop-blur-md transition-colors cursor-pointer ${
                          isEmergency
                            ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-300/40'
                            : 'bg-white/12 hover:bg-white/20 border-white/25'
                        }`}
                      >
                        <span className="w-10 h-10 rounded-xl bg-white/15 inline-flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-white" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-white truncate">
                            {isOr ? app.labelOr : app.labelEn}
                          </p>
                          <p className="text-[11px] text-teal-100/80 truncate">
                            {app.id === 'parent-call' && activeSession.emergencyPhone
                              ? activeSession.emergencyPhone
                              : isOr
                              ? app.descOr
                              : app.descEn}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Built-in Distraction-Free Scratchpad if permitted */}
              {showScratchpad && activeSession.permittedApps.includes('study-notes') && (
                <div className="max-w-2xl mx-auto rounded-2xl bg-white/10 border border-white/20 p-4 text-left space-y-2 backdrop-blur-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-teal-100">
                      {isOr ? 'ଏକାଗ୍ର ଅଧ୍ୟୟନ ନୋଟ୍‌ପ୍ୟାଡ୍' : 'Focus Scratchpad'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowScratchpad(false)}
                      className="text-teal-200 hover:text-white cursor-pointer"
                      aria-label="Close scratchpad"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={scratchpadText}
                    onChange={(e) => setScratchpadText(e.target.value)}
                    placeholder={
                      isOr
                        ? 'ଏଠାରେ ସୂତ୍ର, ମୁଖ୍ୟ ପଏଣ୍ଟ କିମ୍ବା ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ...'
                        : 'Jot down formulas, key points, or questions while studying...'
                    }
                    className="w-full rounded-xl bg-slate-950/35 border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-teal-200/50 focus:outline-none focus:border-teal-300"
                  />
                </div>
              )}
            </div>

            {/* Footer showing actively blocked categories */}
            <footer className="rounded-2xl bg-black/25 border border-white/15 px-4 py-3 text-center space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-200">
                {isOr
                  ? 'ଏହି ସମୟ ପାଇଁ ସମ୍ପୂର୍ଣ୍ଣ ବ୍ଲକ୍'
                  : 'Blocked Until Timer Completes'}
              </p>
              <p className="text-xs text-teal-100/80">
                {isOr
                  ? 'Instagram · YouTube · WhatsApp · Facebook · ଗେମ୍ · ସମସ୍ତ ନୋଟିଫିକେସନ୍ ଓ ପପ-ଅପ୍'
                  : 'Social Media · Messaging & Reels · Games · Entertainment · All Non-Essential Notifications'}
              </p>
            </footer>
          </div>

          {/* Protected Early Unlock Confirmation Modal */}
          {showUnlockModal && (
            <div className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleConfirmEarlyUnlock}
                className="w-full max-w-sm rounded-3xl bg-white text-slate-950 p-6 space-y-4 shadow-2xl"
              >
                <div className="space-y-1">
                  <h4 className="text-lg font-extrabold">
                    {isOr ? 'ସମୟ ପୂର୍ବରୁ ବନ୍ଦ କରିବେ କି?' : 'End Concentration Early?'}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                    {isOr
                      ? `ଆହୁରି ${formatCountdown(secondsLeft)} ବାକି ଅଛି। ବନ୍ଦ କରିବାକୁ ନିଶ୍ଚିତ ହେବାକୁ END ଲେଖନ୍ତୁ।`
                      : `${formatCountdown(secondsLeft)} remaining. Type END below to confirm unlocking distractions.`}
                  </p>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={unlockInput}
                  onChange={(e) => setUnlockInput(e.target.value)}
                  placeholder="Type END"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono font-bold uppercase text-slate-950 focus:border-teal-700 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowUnlockModal(false)}
                    className="rounded-xl px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {isOr ? 'ଜାରି ରଖନ୍ତୁ' : 'Stay Focused'}
                  </button>
                  <button
                    type="submit"
                    disabled={unlockInput.trim().toUpperCase() !== 'END'}
                    className="rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    {isOr ? 'ଅନଲକ୍ କରନ୍ତୁ' : 'Unlock Session'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </>
  );
}
