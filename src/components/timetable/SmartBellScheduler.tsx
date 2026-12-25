import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Bell,
  BellRing,
  Bluetooth,
  CheckCircle2,
  Clock,
  Edit3,
  Link2,
  Megaphone,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Speaker,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
  Monitor,
  Smartphone,
} from 'lucide-react';
import type { Language } from '../../types';
import { useSmartBell } from '../../context/SmartBellContext';
import {
  ALL_DAYS,
  formatTime12h,
  getProfileForDay,
  type DayId,
} from '../../utils/timetableEngine';
import {
  buildSpokenPreviewText,
  deleteCustomBellAudio,
  formatCountdownSeconds,
  getDefaultScriptsForEvent,
  saveCustomBellAudio,
  type BellAnnouncementMode,
  type BellChimeStyle,
  type SmartBellTrigger,
} from '../../utils/smartBellEngine';
import { TimetableImportPanel } from './TimetableImportPanel';
import {
  getCanonicalClasses1To10,
  normalizeBellClassLabel,
  subscribeEcosystemSync,
} from '../../utils/schoolMasterSync';
import { loadTimetableSource, type TimetableSourceInfo } from '../../utils/timetableImport';
import {
  ClassroomSmartPanelMode,
  type QuickStudyKitPrefill,
} from './ClassroomSmartPanelMode';
import { TeacherCompanionMode } from './TeacherCompanionMode';

export type SmartBellOperatingMode = 'panel' | 'phone' | 'bell';

interface SmartBellSchedulerProps {
  lang: Language;
  initialMode?: SmartBellOperatingMode;
  onQuickAiLessonKit?: (prefill: QuickStudyKitPrefill) => void;
}

const PA_PRESETS = [
  {
    id: 'assembly',
    labelEn: 'Morning Assembly',
    labelOr: 'ପ୍ରାର୍ଥନା ସଭା ଡାକରା',
    chimeCount: 2,
    textEn: 'Attention all students and teachers. Please assemble in the prayer ground immediately.',
    textOr: 'ସମସ୍ତ ଛାତ୍ରଛାତ୍ରୀ ଓ ଶିକ୍ଷକମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ। ତୁରନ୍ତ ପ୍ରାର୍ଥନା ପଡ଼ିଆରେ ଏକତ୍ରିତ ହୁଅନ୍ତୁ।',
    textHi: 'सभी छात्र और शिक्षक कृपया ध्यान दें। तुरंत प्रार्थना सभा मैदान में एकत्रित हों।',
  },
  {
    id: 'staff',
    labelEn: 'Staff Meeting',
    labelOr: 'ଶିକ୍ଷକ ବୈଠକ',
    chimeCount: 2,
    textEn: 'Attention all teachers. An urgent staff meeting will begin in the Headmaster room in five minutes.',
    textOr: 'ସମସ୍ତ ଶିକ୍ଷକମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ। ପାଞ୍ଚ ମିନିଟ୍ ମଧ୍ୟରେ ପ୍ରଧାନଶିକ୍ଷକଙ୍କ କକ୍ଷରେ ଏକ ଜରୁରୀ ବୈଠକ ଅନୁଷ୍ଠିତ ହେବ।',
    textHi: 'सभी शिक्षक कृपया ध्यान दें। पाँच मिनट में प्रधानाध्यापक कक्ष में आवश्यक बैठक प्रारंभ होगी।',
  },
  {
    id: 'mdm',
    labelEn: 'Mid-Day Meal Queue',
    labelOr: 'ମଧ୍ୟାହ୍ନ ଭୋଜନ',
    chimeCount: 3,
    textEn: 'Students, please wash your hands and form a neat line for Mid-Day Meal.',
    textOr: 'ଛାତ୍ରଛାତ୍ରୀମାନେ ଦୟାକରି ହାତ ଧୋଇ ଶୃଙ୍ଖଳିତ ଭାବେ ମଧ୍ୟାହ୍ନ ଭୋଜନ ପାଇଁ ଧାଡ଼ିରେ ଛିଡ଼ା ହୁଅନ୍ତୁ।',
    textHi: 'छात्र कृपया हाथ धोकर मध्याह्न भोजन के लिए व्यवस्थित पंक्ति बनाएँ।',
  },
  {
    id: 'dismissal_notice',
    labelEn: 'Safe Dismissal',
    labelOr: 'ଶୃଙ୍ଖଳିତ ଛୁଟି',
    chimeCount: 4,
    textEn: 'School is closed for the day. Students are advised to leave the campus safely in line.',
    textOr: 'ଆଜି ପାଇଁ ବିଦ୍ୟାଳୟ ଛୁଟି ହୋଇଗଲା। ଛାତ୍ରଛାତ୍ରୀମାନେ ଶୃଙ୍ଖଳିତ ଓ ନିରାପଦ ଭାବେ ଘରକୁ ଯାଆନ୍ତୁ।',
    textHi: 'विद्यालय आज के लिए समाप्त हो गया है। सभी छात्र सुरक्षित और पंक्ति में घर जाएँ।',
  },
] as const;

export function SmartBellScheduler({
  lang,
  initialMode,
  onQuickAiLessonKit,
}: SmartBellSchedulerProps) {
  const isOr = lang === 'or';
  const [operatingMode, setOperatingMode] = useState<SmartBellOperatingMode>(
    initialMode ?? 'panel'
  );

  useEffect(() => {
    if (initialMode) {
      setOperatingMode(initialMode);
    }
  }, [initialMode]);
  const {
    timetableConfig,
    settings,
    logs,
    now,
    todayDayId,
    nextBell,
    isRinging,
    activeEventLabel,
    wakeLockSupported,
    wakeLockActive,
    workerActive,
    audioKeepAliveActive,
    outputDevices,
    getTriggersForDay,
    toggleActive,
    updateSettings,
    updateTriggerOverride,
    resetTriggerOverrides,
    addCustomTrigger,
    updateCustomTrigger,
    deleteCustomTrigger,
    testTrigger,
    broadcastPaAnnouncement,
    stopPlayback,
    refreshAudioDevices,
    clearLogs,
    syncFromTimetable,
  } = useSmartBell();

  const [selectedDay, setSelectedDay] = useState<DayId>(todayDayId ?? 'mon');
  const [editingTriggerId, setEditingTriggerId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [sourceInfo, setSourceInfo] = useState<TimetableSourceInfo | null>(() =>
    loadTimetableSource()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [unifiedClasses, setUnifiedClasses] = useState<string[]>(() =>
    getCanonicalClasses1To10(timetableConfig.classes)
  );

  useEffect(() => {
    setUnifiedClasses(getCanonicalClasses1To10(timetableConfig.classes));
  }, [timetableConfig.classes]);

  useEffect(() => {
    const refreshSource = () => setSourceInfo(loadTimetableSource());
    const unsubEcosystem = subscribeEcosystemSync(['roster', 'timetable'], () => {
      setUnifiedClasses(getCanonicalClasses1To10(timetableConfig.classes));
      refreshSource();
    });
    window.addEventListener('sahayata-timetable-imported', refreshSource);
    window.addEventListener('sahayata-timetable-updated', refreshSource);
    return () => {
      unsubEcosystem();
      window.removeEventListener('sahayata-timetable-imported', refreshSource);
      window.removeEventListener('sahayata-timetable-updated', refreshSource);
    };
  }, []);

  // Add custom bell form state
  const [newTime, setNewTime] = useState('12:00');
  const [newLabelEn, setNewLabelEn] = useState('Water Break');
  const [newLabelOr, setNewLabelOr] = useState('ଜଳ ବିରତି');
  const [newChimes, setNewChimes] = useState(1);
  const [newAllDays, setNewAllDays] = useState(true);
  const [newEnScript, setNewEnScript] = useState(
    'Attention students. This is a five-minute water break.'
  );
  const [newOrScript, setNewOrScript] = useState(
    'ଛାତ୍ରଛାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ। ଏହା ପାଞ୍ଚ ମିନିଟ୍ ଜଳ ବିରତି ସମୟ।'
  );
  const [newHiScript, setNewHiScript] = useState(
    'छात्र कृपया ध्यान दें। यह पाँच मिनट का जल अंतराल है।'
  );

  // Instant PA broadcast state
  const [paChimes, setPaChimes] = useState(2);
  const [paTextEn, setPaTextEn] = useState('');
  const [paTextOr, setPaTextOr] = useState('');
  const [paTextHi, setPaTextHi] = useState('');

  const dayTriggers = useMemo(
    () => getTriggersForDay(selectedDay),
    [getTriggersForDay, selectedDay]
  );
  const selectedDayProfile = useMemo(
    () => getProfileForDay(timetableConfig, selectedDay),
    [timetableConfig, selectedDay]
  );

  const liveClockFormatted = useMemo(
    () =>
      now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
    [now]
  );

  const liveDateFormatted = useMemo(
    () =>
      now.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    [now]
  );

  const showBriefNotice = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleFieldUpdate = (
    trigger: SmartBellTrigger,
    patch: Partial<{
      time: string;
      chimeCount: number;
      enabled: boolean;
      announcementEn: string;
      announcementOr: string;
      announcementHi: string;
      customAudioId?: string;
      customAudioName?: string;
    }>
  ) => {
    if (trigger.source === 'custom') {
      updateCustomTrigger(trigger.id, patch);
    } else {
      updateTriggerOverride(trigger.id, patch);
    }
  };

  const handleUploadCustomAudio = async (
    trigger: SmartBellTrigger,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showBriefNotice(
        isOr ? 'ଅଡିଓ ଫାଇଲ୍ 8 MB ରୁ କମ୍ ହେବା ଆବଶ୍ୟକ।' : 'Audio clip must be smaller than 8 MB.'
      );
      return;
    }
    const audioId = `clip_${trigger.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    try {
      await saveCustomBellAudio(audioId, file);
      handleFieldUpdate(trigger, {
        customAudioId: audioId,
        customAudioName: file.name,
      });
      showBriefNotice(
        isOr
          ? `"${file.name}" ଅଡିଓ ସଫଳତାର ସହ ସଂଯୁକ୍ତ ହେଲା।`
          : `Attached pre-recorded clip "${file.name}".`
      );
    } catch {
      showBriefNotice(
        isOr ? 'ଅଡିଓ ସେଭ୍ କରିବାରେ ତ୍ରୁଟି ହେଲା।' : 'Could not store audio clip in browser.'
      );
    }
  };

  const handleRemoveCustomAudio = async (trigger: SmartBellTrigger) => {
    if (trigger.customAudioId) {
      await deleteCustomBellAudio(trigger.customAudioId);
    }
    handleFieldUpdate(trigger, {
      customAudioId: undefined,
      customAudioName: undefined,
    });
    showBriefNotice(
      isOr ? 'TTS ଭଏସ୍ ଘୋଷଣାକୁ ପୁନଃସ୍ଥାପନ କରାଗଲା।' : 'Switched back to bilingual TTS voice.'
    );
  };

  const handleCreateCustomBell = () => {
    if (!newTime || !newLabelEn.trim()) return;
    addCustomTrigger({
      days: newAllDays ? [] : [selectedDay],
      time: newTime,
      labelEn: newLabelEn.trim(),
      labelOr: newLabelOr.trim() || newLabelEn.trim(),
      chimeCount: newChimes,
      announcementEn: newEnScript.trim() || getDefaultScriptsForEvent('custom', undefined, newLabelEn).en,
      announcementOr: newOrScript.trim() || getDefaultScriptsForEvent('custom', undefined, newLabelOr).or,
      announcementHi: newHiScript.trim() || getDefaultScriptsForEvent('custom', undefined, newLabelEn).hi,
      enabled: true,
    });
    setShowAddForm(false);
    showBriefNotice(isOr ? 'ନୂଆ କଷ୍ଟମ୍ ବେଲ୍ ଯୋଡ଼ାଗଲା।' : 'Custom bell trigger added to schedule.');
  };

  const handleQuickSystemAudioTest = () => {
    void broadcastPaAnnouncement({
      titleEn: 'Audio System Check',
      titleOr: 'ଅଡିଓ ସିଷ୍ଟମ୍ ଯାଞ୍ଚ',
      chimeCount: 2,
      textEn: 'Attention please. School Sahayak Smart Bell audio system is connected and active.',
      textOr: 'ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ। ସ୍କୁଲ୍ ସହାୟକ ସ୍ମାର୍ଟ ବେଲ୍ ଅଡିଓ ସିଷ୍ଟମ୍ ସଫଳତାର ସହ ସଂଯୁକ୍ତ ହୋଇଛି।',
      textHi: 'कृपया ध्यान दें। स्कूल सहायक स्मार्ट बेल ऑडियो सिस्टम सफलतापूर्वक जुड़ा हुआ है।',
    });
  };

  const handleBroadcastCustomPa = () => {
    if (!paTextEn.trim() && !paTextOr.trim() && !paTextHi.trim()) return;
    void broadcastPaAnnouncement({
      titleEn: 'Live PA Announcement',
      titleOr: 'ତୁରନ୍ତ ଘୋଷଣା (PA)',
      chimeCount: paChimes,
      textEn: paTextEn.trim() || paTextOr.trim(),
      textOr: paTextOr.trim() || paTextEn.trim(),
      textHi: paTextHi.trim() || paTextEn.trim(),
    });
  };

  const chimeStyleOptions: Array<{ id: BellChimeStyle; labelEn: string; labelOr: string }> = [
    { id: 'gong', labelEn: 'School Gong', labelOr: 'ପିତ୍ତଳ ଘଣ୍ଟ (Gong)' },
    { id: 'brass', labelEn: 'Brass Bell', labelOr: 'ପିତ୍ତଳ ଘଣ୍ଟି' },
    { id: 'tubular', labelEn: 'Tubular Chime', labelOr: 'ଟ୍ୟୁବୁଲାର୍ ଚାଇମ୍' },
    { id: 'electronic', labelEn: 'Acoustic PA', labelOr: 'PA ଚାଇମ୍' },
  ];

  const announcementModeOptions: Array<{
    id: BellAnnouncementMode;
    labelEn: string;
    labelOr: string;
  }> = [
    { id: 'en_or', labelEn: 'English + Odia', labelOr: 'ଇଂରାଜୀ + ଓଡ଼ିଆ' },
    { id: 'en_hi', labelEn: 'English + Hindi', labelOr: 'ଇଂରାଜୀ + ହିନ୍ଦୀ' },
    { id: 'or_only', labelEn: 'Odia Only', labelOr: 'କେବଳ ଓଡ଼ିଆ' },
    { id: 'en_only', labelEn: 'English Only', labelOr: 'କେବଳ ଇଂରାଜୀ' },
  ];

  const kindAccentClass = (kind: SmartBellTrigger['kind']): string => {
    switch (kind) {
      case 'prayer':
        return 'text-indigo-800 bg-indigo-50 border-indigo-200';
      case 'short_recess':
      case 'lunch_break':
        return 'text-amber-900 bg-amber-50 border-amber-200';
      case 'dismissal':
        return 'text-rose-900 bg-rose-50 border-rose-200';
      case 'custom':
        return 'text-sky-900 bg-sky-50 border-sky-200';
      default:
        return 'text-emerald-900 bg-emerald-50 border-emerald-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* DUAL-DEVICE OPERATING MODE SWITCHER (CLASSROOM SMART PANEL + TEACHER SMARTPHONE + BELL PA CONSOLE) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        {[
          {
            id: 'panel' as const,
            icon: Monitor,
            label: isOr ? 'କ୍ଲାସରୁମ୍ ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍ (IFP)' : 'Classroom Smart Panel (IFP)',
            sub: isOr ? 'ଅଣ-ବାଧାକାରୀ ଗ୍ରେସ୍ ଓ ସ୍ୱୟଂଚାଳିତ ସ୍ଲାଇଡ୍' : 'Grace Banner & Auto Study Slides',
          },
          {
            id: 'phone' as const,
            icon: Smartphone,
            label: isOr ? 'ଶିକ୍ଷକ ସ୍ମାର୍ଟଫୋନ୍ ଆଲର୍ଟ' : 'Teacher Smartphone Companion',
            sub: isOr ? '୨ ମିନିଟ୍ ପୂର୍ବ ଆଲର୍ଟ ଓ ବଦଳି ସୂଚନା' : '2-Min Alerts, Substitute & On My Way',
          },
          {
            id: 'bell' as const,
            icon: BellRing,
            label: isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ଓ PA ସୂଚୀ' : 'Bell Schedule & PA Console',
            sub: isOr ? 'ଅଟୋ ବେଲ୍, ବ୍ଲୁଟୁଥ୍ / Aux ଓ ଅପଲୋଡ୍' : 'Master Bell Timings, Bluetooth & PA',
          },
        ].map((mode) => {
          const Icon = mode.icon;
          const active = operatingMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => setOperatingMode(mode.id)}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'bg-white text-slate-800 hover:bg-slate-50 border border-slate-200/80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  active ? 'bg-white/15 text-emerald-300' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold truncate">{mode.label}</p>
                <p
                  className={`text-[11px] truncate ${
                    active ? 'text-emerald-200' : 'text-slate-500'
                  }`}
                >
                  {mode.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* MODE 1: CLASSROOM SMART PANEL (IFP FULL-SCREEN VIEW + GRACE BANNER + 5-SEC DEMO) */}
      {operatingMode === 'panel' && (
        <ClassroomSmartPanelMode
          lang={lang}
          chimeStyle={settings.chimeStyle}
          onSwitchToPhoneCompanion={() => setOperatingMode('phone')}
        />
      )}

      {/* MODE 2: TEACHER SMARTPHONE COMPANION MODE (2-MIN ALERTS + SUBSTITUTE SYNC) */}
      {operatingMode === 'phone' && (
        <TeacherCompanionMode
          lang={lang}
          onSwitchToSmartPanel={() => setOperatingMode('panel')}
          onQuickAiLessonKit={onQuickAiLessonKit}
        />
      )}

      {/* MODE 3: MASTER BELL SCHEDULE & PA ANNOUNCEMENT CONSOLE */}
      {operatingMode === 'bell' && (
        <div className="space-y-6">
      {/* 1. COMMAND DECK: MASTER SERVICE CONTROL, LIVE CLOCK & NEXT SCHEDULED BELL */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div
          className={`px-5 py-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b ${
            isRinging
              ? 'bg-amber-900 text-white border-amber-800'
              : settings.isActive
              ? 'bg-emerald-950 text-white border-emerald-900'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>
                {isRinging
                  ? isOr
                    ? `ବେଲ୍ ଓ ଘୋଷଣା ଚାଲୁଛି · ${activeEventLabel ?? ''}`
                    : `BROADCASTING NOW · ${activeEventLabel ?? ''}`
                  : settings.isActive
                  ? isOr
                    ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସକ୍ରିୟ (SMART BELL ACTIVE)'
                    : 'SMART BELL ACTIVE · TIMETABLE SYNCED'
                  : isOr
                  ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସ୍ଥଗିତ ଅଛି (STANDBY)'
                  : 'SMART BELL STANDBY · READY TO ARM'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {isOr
                ? 'ସ୍ୱୟଂଚାଳିତ ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଘୋଷଣା ବ୍ୟବସ୍ଥା'
                : 'Automated Smart Bell & PA Announcement Scheduler'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {timetableConfig.schoolName} · {selectedDayProfile.name}
              {sourceInfo && sourceInfo.kind !== 'generated' && (
                <span className="ml-2 inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <Link2 className="w-3.5 h-3.5 inline shrink-0" />
                  <span>{sourceInfo.label}</span>
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowImportPanel((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[46px] transition-colors"
            >
              {showImportPanel ? (
                <X className="w-4 h-4 shrink-0" />
              ) : (
                <Upload className="w-4 h-4 shrink-0" />
              )}
              <span>
                {showImportPanel
                  ? isOr
                    ? 'ଅପଲୋଡ୍ ପ୍ୟାନେଲ୍ ବନ୍ଦ'
                    : 'Close Import'
                  : isOr
                  ? 'ସମୟସାରଣୀ ଅପଲୋଡ୍ / ଲିଙ୍କ୍'
                  : 'Upload / Link Timetable'}
              </span>
            </button>

            {isRinging && (
              <button
                type="button"
                onClick={stopPlayback}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold whitespace-nowrap cursor-pointer min-h-[46px]"
              >
                <Square className="w-4 h-4 fill-current shrink-0" />
                <span>{isOr ? 'ଅଡିଓ ବନ୍ଦ କରନ୍ତୁ' : 'Stop Audio'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void toggleActive()}
              className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[46px] transition-colors ${
                settings.isActive
                  ? 'bg-white text-emerald-950 hover:bg-emerald-50'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {settings.isActive ? (
                <>
                  <Pause className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ସ୍ଥଗିତ କରନ୍ତୁ' : 'Pause Smart Bell'}</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>{isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ଚାଲୁ କରନ୍ତୁ' : 'Activate Smart Bell'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showImportPanel && (
          <div className="p-5 sm:p-6 bg-slate-50 border-b border-slate-200">
            <TimetableImportPanel
              lang={lang}
              currentConfig={timetableConfig}
              compact
              onSynced={({ source }) => {
                setSourceInfo(source);
                syncFromTimetable();
                setStatusMessage(
                  isOr
                    ? `ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଦୈନିକ ବ୍ୟବସ୍ଥା "${source.label}" ସହିତ ସଫଳତାର ସହ ସିଙ୍କ୍ ହେଲା।`
                    : `Smart Bell & Adjustment Class synced with "${source.label}".`
                );
              }}
            />
          </div>
        )}

        {/* 3-Column Live Telemetry Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {/* Live School Clock */}
          <div className="p-5 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isOr ? 'ବର୍ତ୍ତମାନ ବିଦ୍ୟାଳୟ ସମୟ' : 'Live School Clock'}
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-mono-tabular tracking-tight">
              {liveClockFormatted}
            </p>
            <p className="text-xs font-medium text-slate-600">{liveDateFormatted}</p>
          </div>

          {/* Next Scheduled Bell */}
          <div className="p-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isOr ? 'ପରବର୍ତ୍ତୀ ନିର୍ଦ୍ଧାରିତ ବେଲ୍' : 'Next Scheduled Event'}
              </p>
              {nextBell && (
                <button
                  type="button"
                  onClick={() => void testTrigger(nextBell.trigger)}
                  className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer whitespace-nowrap"
                >
                  {isOr ? 'ବର୍ତ୍ତମାନ ବଜାନ୍ତୁ' : 'Ring Now'}
                </button>
              )}
            </div>
            {nextBell ? (
              <>
                <p className="text-lg font-extrabold text-slate-950 truncate">
                  {isOr ? nextBell.trigger.labelOr : nextBell.trigger.labelEn}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-slate-700 font-mono-tabular">
                  {nextBell.time12h} ·{' '}
                  <span className="text-emerald-800 font-extrabold">
                    {isOr ? 'ବାକି' : 'in'} {formatCountdownSeconds(nextBell.secondsUntil)}
                  </span>{' '}
                  · {nextBell.trigger.chimeCount}× {isOr ? 'ଚାଇମ୍' : 'chimes'}
                </p>
              </>
            ) : !todayDayId ? (
              <p className="text-sm font-semibold text-slate-700">
                {isOr ? 'ଆଜି ରବିବାର ଛୁଟି — ସୋମବାର ଆରମ୍ଭ ହେବ' : 'Sunday Holiday — Auto-resumes Monday'}
              </p>
            ) : (
              <p className="text-sm font-semibold text-slate-700">
                {isOr ? 'ଆଜିର ସମସ୍ତ ବେଲ୍ ସମାପ୍ତ ହୋଇଛି' : 'All bells completed for today'}
              </p>
            )}
          </div>

          {/* Background Service & Power Management */}
          <div className="p-5 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isOr ? 'ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ଓ ପାୱାର୍ ସୁରକ୍ଷା' : 'Background & Power Service'}
            </p>
            <div className="space-y-1 text-xs font-semibold text-slate-700">
              <p className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    workerActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>
                  {workerActive
                    ? isOr
                      ? 'ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ଟାଇମର୍: ସକ୍ରିୟ (ମିନିମାଇଜ୍ ହେଲେ ବି ଚାଲିବ)'
                      : 'Background Worker: Running (minimized safe)'
                    : isOr
                    ? 'ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ଟାଇମର୍: ନିଷ୍କ୍ରିୟ'
                    : 'Background Worker: Standby'}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    wakeLockActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>
                  {wakeLockActive
                    ? isOr
                      ? 'ସ୍କ୍ରିନ୍ ୱେକ୍-ଲକ୍: ସକ୍ରିୟ'
                      : 'Screen Wake Lock: Active'
                    : wakeLockSupported
                    ? isOr
                      ? 'ସ୍କ୍ରିନ୍ ୱେକ୍-ଲକ୍: ପ୍ରସ୍ତୁତ'
                      : 'Screen Wake Lock: Standby'
                    : isOr
                    ? 'ୱେକ୍-ଲକ୍ ଉପଲବ୍ଧ ନାହିଁ (ଅଡିଓ କିପ୍-ଆଲାଇଭ୍ ବ୍ୟବହାର ହେଉଛି)'
                    : 'Wake Lock N/A (Audio Keep-Alive active)'}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Bluetooth
                  className={`w-4 h-4 shrink-0 ${
                    audioKeepAliveActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>
                  {audioKeepAliveActive
                    ? isOr
                      ? 'ବ୍ଲୁଟୁଥ୍ / Aux କିପ୍-ଆଲାଇଭ୍: ସକ୍ରିୟ'
                      : 'Bluetooth / Aux Keep-Alive: Active'
                    : isOr
                    ? 'ବ୍ଲୁଟୁଥ୍ / Aux କିପ୍-ଆଲାଇଭ୍: ସ୍ଥଗିତ'
                    : 'Bluetooth / Aux Keep-Alive: Standby'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* 2. AUDIO SYSTEM (BLUETOOTH / AUX), CHIME LOGIC & BILINGUAL VOICE CONFIGURATION */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Hardware Audio Routing & Chime Configuration */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Speaker className="w-5 h-5 text-emerald-800 shrink-0" />
              <h3 className="text-base font-extrabold text-slate-950">
                {isOr ? 'ଅଡିଓ ସିଷ୍ଟମ୍ (Bluetooth / Aux) ଓ ଚାଇମ୍' : 'Audio Output (Bluetooth / Aux) & Chime'}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleQuickSystemAudioTest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[36px]"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ସାଉଣ୍ଡ ଯାଞ୍ଚ' : 'Test Speaker'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="bell-output-device"
                className="text-xs font-bold text-slate-700"
              >
                {isOr
                  ? 'ସଂଯୁକ୍ତ ସ୍ପିକର୍ / ଆମ୍ପ୍ଲିଫାୟର୍ (Bluetooth / Aux)'
                  : 'Connected Speaker / Amplifier (Bluetooth / Aux Cable)'}
              </label>
              <button
                type="button"
                onClick={() => void refreshAudioDevices()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ରିଫ୍ରେସ୍' : 'Refresh'}</span>
              </button>
            </div>
            <select
              id="bell-output-device"
              value={settings.audioSinkId}
              onChange={(e) => updateSettings({ audioSinkId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 min-h-[44px]"
            >
              <option value="">
                {isOr
                  ? 'ସିଷ୍ଟମ୍ ଡିଫଲ୍ଟ ଆଉଟପୁଟ୍ (Bluetooth / 3.5mm Aux)'
                  : 'System Default Audio Output (Bluetooth / 3.5mm Aux)'}
              </option>
              {outputDevices
                .filter((d) => d.deviceId && d.deviceId !== 'default')
                .map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
            </select>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଆପଣଙ୍କ କମ୍ପ୍ୟୁଟର୍ କିମ୍ବା ଟାବଲେଟ୍ ସହିତ Bluetooth କିମ୍ବା 3.5mm Aux କେବୁଲ୍ ଦ୍ୱାରା PA ଆମ୍ପ୍ଲିଫାୟର୍ ସଂଯୋଗ କରନ୍ତୁ।'
                : 'Pair your PA amplifier via Bluetooth or connect via 3.5mm Aux cable; Smart Bell routes all chimes and announcements directly.'}
            </p>
          </div>

          {/* Smart TV / IFP Class Binding */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label
              htmlFor="bell-bound-class"
              className="block text-xs font-bold text-slate-700"
            >
              {isOr
                ? 'ସ୍ମାର୍ଟ TV / ଡିଭାଇସ୍ ବନ୍ଧିତ ଶ୍ରେଣୀ (Class Binding)'
                : 'Smart TV Device Class Binding'}
            </label>
            <select
              id="bell-bound-class"
              value={normalizeBellClassLabel(settings.boundClass) || settings.boundClass || ''}
              onChange={(e) => updateSettings({ boundClass: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 min-h-[44px]"
            >
              <option value="">
                {isOr ? 'ସମସ୍ତ ଶ୍ରେଣୀ (କେନ୍ଦ୍ରୀୟ PA ବେଲ୍)' : 'All Classes (Central School PA Bell)'}
              </option>
              {unifiedClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'କୌଣସି ନିର୍ଦ୍ଦିଷ୍ଟ ଶ୍ରେଣୀ ବାଛିଲେ ଏହି ଡିଭାଇସ୍ କେବଳ ସେହି ଶ୍ରେଣୀର ପିରିଅଡ୍‌ରେ ବେଲ୍ ବଜାଇବ।'
                : 'Bind this device to a single class (e.g., Classes 6–10) so automated bells trigger only for that class.'}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">
              {isOr ? 'ଆକୌଷ୍ଟିକ୍ ସ୍କୁଲ୍ ଘଣ୍ଟ / ଚାଇମ୍' : 'Acoustic School Gong & Bell Style'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {chimeStyleOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ chimeStyle: opt.id })}
                  className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px] transition-colors ${
                    settings.chimeStyle === opt.id
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  {isOr ? opt.labelOr : opt.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <label htmlFor="bell-volume-range">
                {isOr ? 'ମାଷ୍ଟର୍ ଭଲ୍ୟୁମ୍ (Chime Volume)' : 'Master Chime & Audio Volume'}
              </label>
              <span className="font-mono-tabular text-emerald-900">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
            <input
              id="bell-volume-range"
              type="range"
              min={0.2}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </div>
        </div>

        {/* Bilingual Voice Announcements & Power Management */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-800 shrink-0" />
            <h3 className="text-base font-extrabold text-slate-950">
              {isOr ? 'ଦ୍ୱିଭାଷୀ ଘୋଷଣା ଓ ପାୱାର୍ ପରିଚାଳନା' : 'Bilingual Voice Announcements & Power Guard'}
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">
              {isOr ? 'ଘୋଷଣା ଭାଷା ମୋଡ୍' : 'Voice Announcement Language Mode'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {announcementModeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ announcementMode: opt.id })}
                  className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px] transition-colors ${
                    settings.announcementMode === opt.id
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  {isOr ? opt.labelOr : opt.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <label htmlFor="bell-speech-rate">
                {isOr ? 'ଭଏସ୍ ଘୋଷଣା ବେଗ (Speech Pace)' : 'Announcement Speech Pace'}
              </label>
              <span className="font-mono-tabular text-emerald-900">
                {settings.speechRate.toFixed(2)}×
              </span>
            </div>
            <input
              id="bell-speech-rate"
              type="range"
              min={0.78}
              max={1.15}
              step={0.02}
              value={settings.speechRate}
              onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </div>

          <div className="pt-1 space-y-2.5 border-t border-slate-200">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableWakeLock}
                onChange={(e) => updateSettings({ enableWakeLock: e.target.checked })}
                className="mt-1 w-4 h-4 accent-emerald-800 rounded cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-slate-800 leading-snug">
                <strong className="font-bold text-slate-950 block">
                  {isOr ? 'ସ୍କ୍ରିନ୍ ୱେକ୍-ଲକ୍ (Prevent Sleep)' : 'Prevent Host Sleep (Screen Wake Lock)'}
                </strong>
                {isOr
                  ? 'ବିଦ୍ୟାଳୟ ସମୟରେ କମ୍ପ୍ୟୁଟର୍ / ଟାବଲେଟ୍ ସ୍କ୍ରିନ୍ ବନ୍ଦ ହେବାକୁ ଅଟକାଏ।'
                  : 'Keeps the host computer awake during school hours so bells trigger on the exact second.'}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableAudioKeepAlive}
                onChange={(e) => updateSettings({ enableAudioKeepAlive: e.target.checked })}
                className="mt-1 w-4 h-4 accent-emerald-800 rounded cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-slate-800 leading-snug">
                <strong className="font-bold text-slate-950 block">
                  {isOr
                    ? 'ବ୍ୟାକଗ୍ରାଉଣ୍ଡ ଓ ବ୍ଲୁଟୁଥ୍ ଅଡିଓ କିପ୍-ଆଲାଇଭ୍'
                    : 'Background Tab & Bluetooth Speaker Keep-Alive'}
                </strong>
                {isOr
                  ? 'ବ୍ରାଉଜର୍ ମିନିମାଇଜ୍ ଥିଲେ ବି ବେଲ୍ ଚାଲୁ ରଖେ ଏବଂ ବ୍ଲୁଟୁଥ୍ ସ୍ପିକର୍ ସ୍ଲିପ୍ ହେବାକୁ ଦିଏ ନାହିଁ।'
                  : 'Prevents browser tab throttling when minimized and stops Bluetooth speakers from auto-sleeping.'}
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* 3. TIMETABLE-SYNCED DAILY BELL SCHEDULE */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold text-slate-950">
              {isOr ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀ ସହ ସଂଯୁକ୍ତ ବେଲ୍ ସୂଚୀ' : 'Timetable-Synced Bell & Announcement Schedule'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {isOr
                ? 'ପ୍ରତ୍ୟେକ ପିରିୟଡ୍ ସଂଖ୍ୟା ଅନୁଯାୟୀ ପ୍ରକୃତ ପିତ୍ତଳ ଘଣ୍ଟ ବାଜେ (Period 1 = 1×, Period 2 = 2×...) ଏବଂ ତା’ପରେ ପ୍ରାକୃତିକ ମାନବ ସ୍ୱରରେ ଘୋଷଣା ଶୁଣାଯାଏ।'
                : 'Real physical school gong strikes match each period number (Period 1 = 1×, Period 2 = 2×...) followed by warm human voice clips offline.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                syncFromTimetable();
                showBriefNotice(
                  isOr ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀରୁ ସମୟ ପୁନଃ-ସିଙ୍କ୍ ହେଲା।' : 'Synced latest timings from Master Timetable.'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ସମୟସାରଣୀ ସିଙ୍କ୍' : 'Sync Timetable'}</span>
            </button>

            {Object.keys(settings.overrides).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetTriggerOverrides();
                  showBriefNotice(
                    isOr ? 'ସମସ୍ତ କଷ୍ଟମ୍ ପରିବର୍ତ୍ତନ ପୁନଃସ୍ଥାପନ ହେଲା।' : 'Restored default timetable bell schedule.'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'ଡିଫଲ୍ଟ ଫେରାନ୍ତୁ' : 'Reset Overrides'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ନୂଆ କଷ୍ଟମ୍ ବେଲ୍' : 'Add Custom Bell'}</span>
            </button>
          </div>
        </div>

        {/* Day Selector Strip */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ALL_DAYS.map((dayObj) => {
              const isSelected = selectedDay === dayObj.id;
              const isToday = todayDayId === dayObj.id;
              return (
                <button
                  key={dayObj.id}
                  type="button"
                  onClick={() => setSelectedDay(dayObj.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
                    isSelected
                      ? 'bg-slate-950 text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  {isOr ? dayObj.shortOr : dayObj.shortEn}
                  {isToday ? (isOr ? ' (ଆଜି)' : ' · Today') : ''}
                </button>
              );
            })}
          </div>
          <p className="text-xs font-semibold text-slate-600 font-mono-tabular">
            {dayTriggers.filter((t) => t.enabled).length} / {dayTriggers.length}{' '}
            {isOr ? 'ବେଲ୍ ସକ୍ରିୟ' : 'bells active'} · {selectedDayProfile.name}
          </p>
        </div>

        {/* Collapsible Add Custom Bell Form */}
        {showAddForm && (
          <div className="p-5 bg-emerald-50/60 border-b border-emerald-200 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-emerald-950">
                {isOr ? 'ନୂଆ କଷ୍ଟମ୍ ବେଲ୍ କିମ୍ବା ଘୋଷଣା ଯୋଡ଼ନ୍ତୁ' : 'Add Custom Bell / Scheduled Announcement'}
              </h4>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
              >
                {isOr ? 'ବନ୍ଦ' : 'Cancel'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ସମୟ (24h)' : 'Bell Time'}
                </label>
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଇଭେଣ୍ଟ୍ ନାମ (English)' : 'Event Name (English)'}
                </label>
                <input
                  type="text"
                  value={newLabelEn}
                  onChange={(e) => setNewLabelEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଇଭେଣ୍ଟ୍ ନାମ (ଓଡ଼ିଆ)' : 'Event Name (Odia)'}
                </label>
                <input
                  type="text"
                  value={newLabelOr}
                  onChange={(e) => setNewLabelOr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଚାଇମ୍ ସଂଖ୍ୟା' : 'Sequential Chimes'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={newChimes}
                  onChange={(e) => setNewChimes(Math.max(0, Math.min(10, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  English Announcement
                </label>
                <input
                  type="text"
                  value={newEnScript}
                  onChange={(e) => setNewEnScript(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ଓଡ଼ିଆ ଘୋଷଣା (Odia)
                </label>
                <input
                  type="text"
                  value={newOrScript}
                  onChange={(e) => setNewOrScript(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  हिन्दी घोषणा (Hindi)
                </label>
                <input
                  type="text"
                  value={newHiScript}
                  onChange={(e) => setNewHiScript(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAllDays}
                  onChange={(e) => setNewAllDays(e.target.checked)}
                  className="w-4 h-4 accent-emerald-800"
                />
                <span>
                  {isOr
                    ? 'ସମସ୍ତ କାର୍ଯ୍ୟଦିବସ (ସୋମ–ଶନି) ପାଇଁ ଲାଗୁ କରନ୍ତୁ'
                    : 'Repeat on all working days (Mon–Sat)'}
                </span>
              </label>

              <button
                type="button"
                onClick={handleCreateCustomBell}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isOr ? 'ବେଲ୍ ସେଭ୍ କରନ୍ତୁ' : 'Save Bell Trigger'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Trigger Rows */}
        <div className="divide-y divide-slate-200">
          {dayTriggers.map((trigger) => {
            const isNext = nextBell?.trigger.id === trigger.id && selectedDay === todayDayId;
            const isEditing = editingTriggerId === trigger.id;
            const previewText = buildSpokenPreviewText(trigger, settings.announcementMode);

            return (
              <div
                key={trigger.id}
                className={`p-4 sm:px-5 transition-colors ${
                  isNext
                    ? 'bg-emerald-50/70'
                    : !trigger.enabled
                    ? 'bg-slate-50/80 opacity-65'
                    : 'bg-white hover:bg-slate-50/60'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                  {/* Left: Enable toggle + Time + Event Label */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={trigger.enabled}
                      onChange={(e) => handleFieldUpdate(trigger, { enabled: e.target.checked })}
                      aria-label={`Enable ${trigger.labelEn}`}
                      className="w-4 h-4 accent-emerald-800 cursor-pointer shrink-0"
                    />

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="time"
                        value={trigger.time}
                        onChange={(e) => {
                          if (e.target.value) {
                            handleFieldUpdate(trigger, { time: e.target.value });
                          }
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold font-mono-tabular text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                      <span className="hidden sm:inline text-xs font-semibold text-slate-500 font-mono-tabular w-[68px]">
                        {formatTime12h(trigger.time)}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase tracking-wide ${kindAccentClass(
                            trigger.kind
                          )}`}
                        >
                          {trigger.kind === 'period'
                            ? `P${trigger.periodNumber}`
                            : trigger.kind.replace('_', ' ')}
                        </span>
                        <p className="text-sm font-extrabold text-slate-950 truncate">
                          {isOr ? trigger.labelOr : trigger.labelEn}
                        </p>
                        {isNext && (
                          <span className="text-xs font-extrabold text-emerald-800">
                            · {isOr ? 'ପରବର୍ତ୍ତୀ' : 'NEXT UP'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 truncate mt-0.5">
                        {trigger.customAudioName ? (
                          <span className="font-semibold text-indigo-800">
                            {isOr ? 'ଅପଲୋଡ୍ ଅଡିଓ:' : 'Pre-recorded audio:'} {trigger.customAudioName}
                          </span>
                        ) : (
                          previewText
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Right: Sequential Chime Stepper + Ring Test + Edit */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Sequential Chime Stepper */}
                    <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          handleFieldUpdate(trigger, {
                            chimeCount: Math.max(0, trigger.chimeCount - 1),
                          })
                        }
                        aria-label="Decrease chimes"
                        className="px-2 py-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[36px]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-extrabold font-mono-tabular text-slate-900 whitespace-nowrap">
                        {trigger.chimeCount}× {isOr ? 'ଚାଇମ୍' : 'chime'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleFieldUpdate(trigger, {
                            chimeCount: Math.min(10, trigger.chimeCount + 1),
                          })
                        }
                        aria-label="Increase chimes"
                        className="px-2 py-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[36px]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void testTrigger(trigger)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer min-h-[36px]"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      <span>{isOr ? 'ବଜାନ୍ତୁ' : 'Ring Now'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingTriggerId(isEditing ? null : trigger.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer min-h-[36px] ${
                        isEditing
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>{isOr ? 'ସମ୍ପାଦନ' : 'Script / Audio'}</span>
                    </button>

                    {trigger.source === 'custom' && (
                      <button
                        type="button"
                        onClick={() => deleteCustomTrigger(trigger.id)}
                        aria-label="Delete custom trigger"
                        className="inline-flex items-center justify-center p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer min-h-[36px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Inline Script & Pre-Recorded Audio Clip Editor */}
                {isEditing && (
                  <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          English Voice Announcement
                        </label>
                        <textarea
                          rows={2}
                          value={trigger.announcementEn}
                          onChange={(e) =>
                            handleFieldUpdate(trigger, { announcementEn: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          ଓଡ଼ିଆ ଘୋଷଣା (Odia Voice)
                        </label>
                        <textarea
                          rows={2}
                          value={trigger.announcementOr}
                          onChange={(e) =>
                            handleFieldUpdate(trigger, { announcementOr: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          हिन्दी घोषणा (Hindi Voice)
                        </label>
                        <textarea
                          rows={2}
                          value={trigger.announcementHi}
                          onChange={(e) =>
                            handleFieldUpdate(trigger, { announcementHi: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer min-h-[38px]">
                          <Upload className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                          <span>
                            {isOr
                              ? 'ପୂର୍ବ-ରେକର୍ଡ ଅଡିଓ ଅପଲୋଡ୍ (MP3/WAV)'
                              : 'Upload Pre-Recorded Audio (MP3/WAV)'}
                          </span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => void handleUploadCustomAudio(trigger, e)}
                            className="hidden"
                          />
                        </label>

                        {trigger.customAudioId && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveCustomAudio(trigger)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-red-700 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {isOr
                                ? `ଅଡିଓ ହଟାନ୍ତୁ (${trigger.customAudioName})`
                                : `Remove clip (${trigger.customAudioName})`}
                            </span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingTriggerId(null)}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer min-h-[36px]"
                      >
                        {isOr ? 'ସମାପ୍ତ' : 'Done'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. INSTANT PA ANNOUNCEMENT DESK & ACTIVITY LOG */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Instant PA Broadcast */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-800 shrink-0" />
            <h3 className="text-base font-extrabold text-slate-950">
              {isOr ? 'ତୁରନ୍ତ ବିଦ୍ୟାଳୟ PA ଘୋଷଣା (Instant PA Desk)' : 'Instant School PA Announcement Desk'}
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  void broadcastPaAnnouncement({
                    titleEn: preset.labelEn,
                    titleOr: preset.labelOr,
                    textEn: preset.textEn,
                    textOr: preset.textOr,
                    textHi: preset.textHi,
                    chimeCount: preset.chimeCount,
                  })
                }
                className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-emerald-700 hover:bg-emerald-50 text-left transition-colors cursor-pointer min-h-[52px]"
              >
                <p className="text-xs font-extrabold text-slate-900 leading-tight">
                  {isOr ? preset.labelOr : preset.labelEn}
                </p>
                <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                  {preset.chimeCount}× {isOr ? 'ଚାଇମ୍' : 'chimes'}
                </p>
              </button>
            ))}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  English PA Message
                </label>
                <textarea
                  rows={2}
                  value={paTextEn}
                  onChange={(e) => setPaTextEn(e.target.value)}
                  placeholder="Type live English announcement..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {settings.announcementMode === 'en_hi'
                    ? 'हिन्दी घोषणा (Hindi PA Message)'
                    : 'ଓଡ଼ିଆ ଘୋଷଣା (Odia PA Message)'}
                </label>
                <textarea
                  rows={2}
                  value={settings.announcementMode === 'en_hi' ? paTextHi : paTextOr}
                  onChange={(e) =>
                    settings.announcementMode === 'en_hi'
                      ? setPaTextHi(e.target.value)
                      : setPaTextOr(e.target.value)
                  }
                  placeholder={
                    settings.announcementMode === 'en_hi'
                      ? 'हिन्दी घोषणा लिखें...'
                      : 'ଓଡ଼ିଆ ଘୋଷଣା ଲେଖନ୍ତୁ...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">
                  {isOr ? 'ପୂର୍ବ-ଚାଇମ୍:' : 'Attention Chimes:'}
                </span>
                {[0, 1, 2, 3].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPaChimes(count)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold font-mono-tabular cursor-pointer min-h-[34px] ${
                      paChimes === count
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {count}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleBroadcastCustomPa}
                disabled={!paTextEn.trim() && !paTextOr.trim() && !paTextHi.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-300 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed min-h-[42px]"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ଏବେ ଘୋଷଣା କରନ୍ତୁ' : 'Broadcast Over PA'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bell Execution Log */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-800 shrink-0" />
                <h3 className="text-base font-extrabold text-slate-950">
                  {isOr ? 'ବେଲ୍ ଇତିହାସ (Activity Log)' : 'Recent Bell Activity Log'}
                </h3>
              </div>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={clearLogs}
                  className="text-xs font-bold text-slate-600 hover:text-slate-950 underline cursor-pointer"
                >
                  {isOr ? 'ସଫା କରନ୍ତୁ' : 'Clear'}
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500 py-8 text-center">
                {isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବେଲ୍ ବଜାଯାଇ ନାହିଁ। "Activate Smart Bell" କିମ୍ବା "Ring Now" କ୍ଲିକ୍ କରନ୍ତୁ।'
                  : 'No bells triggered yet. Activate Smart Bell or click "Ring Now" on any event to test.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 max-h-[260px] overflow-y-auto pr-1">
                {logs.slice(0, 12).map((entry) => {
                  const firedTime = new Date(entry.triggeredAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  });
                  return (
                    <li
                      key={entry.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          {isOr ? entry.labelOr : entry.labelEn}
                        </p>
                        <p className="text-slate-500 font-mono-tabular">
                          {entry.chimeCount}× {isOr ? 'ଚାଇମ୍' : 'chimes'} ·{' '}
                          {entry.mode === 'auto'
                            ? isOr
                              ? 'ସ୍ୱୟଂଚାଳିତ'
                              : 'Auto'
                            : entry.mode === 'pa'
                            ? 'PA'
                            : isOr
                            ? 'ମାନୁଆଲ୍ ଟେଷ୍ଟ'
                            : 'Manual'}
                        </p>
                      </div>
                      <span className="font-mono-tabular font-semibold text-slate-600 shrink-0">
                        {firedTime}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
        </div>
      )}
    </div>
  );
}
