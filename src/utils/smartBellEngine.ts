import {
  formatTime12h,
  getActivePeriodCountForDay,
  getProfileForDay,
  parseTimeToMinutes,
  type DayId,
  type TimetableConfig,
} from './timetableEngine';
import { stopSpeaking } from './speech';
import { synthesizeMitraNeuralWavBase64 } from './assistantVoiceEngine';
import {
  getMitraVoiceProfile,
  isBrowserOnline,
  resolveMitraAnnouncementLang,
} from './mitraVoiceProfile';

export type SmartBellEventKind =
  | 'prayer'
  | 'period'
  | 'short_recess'
  | 'lunch_break'
  | 'dismissal'
  | 'custom';

export type BellChimeStyle = 'gong' | 'brass' | 'tubular' | 'electronic';

export type BellAnnouncementMode = 'en_or' | 'en_hi' | 'or_only' | 'en_only';

export interface SmartBellTrigger {
  id: string;
  time: string; // 24-hour HH:MM
  kind: SmartBellEventKind;
  periodNumber?: number;
  labelEn: string;
  labelOr: string;
  chimeCount: number;
  announcementEn: string;
  announcementOr: string;
  announcementHi: string;
  enabled: boolean;
  source: 'timetable' | 'custom';
  customAudioId?: string;
  customAudioName?: string;
}

export interface SmartBellTriggerOverride {
  time?: string;
  chimeCount?: number;
  announcementEn?: string;
  announcementOr?: string;
  announcementHi?: string;
  enabled?: boolean;
  customAudioId?: string;
  customAudioName?: string;
}

export interface SmartBellCustomTrigger {
  id: string;
  days: DayId[]; // empty = all working days
  time: string;
  labelEn: string;
  labelOr: string;
  chimeCount: number;
  announcementEn: string;
  announcementOr: string;
  announcementHi: string;
  enabled: boolean;
  customAudioId?: string;
  customAudioName?: string;
}

export interface SmartBellLogEntry {
  id: string;
  triggeredAt: string; // ISO string
  scheduledTime: string;
  labelEn: string;
  labelOr: string;
  chimeCount: number;
  mode: 'auto' | 'manual' | 'pa';
}

export interface SmartBellSettings {
  isActive: boolean;
  chimeStyle: BellChimeStyle;
  announcementMode: BellAnnouncementMode;
  volume: number; // 0.1 - 1.0
  speechRate: number; // 0.75 - 1.25
  audioSinkId: string; // '' = default system output (Aux / Bluetooth)
  /** Optional class binding for Smart TV / Classroom IFP devices (e.g., "Class 6" .. "Class 10"). */
  boundClass?: string;
  enableAudioKeepAlive: boolean;
  enableWakeLock: boolean;
  overrides: Record<string, SmartBellTriggerOverride>; // key = `${dayId}::${eventKey}` or `${eventKey}`
  customTriggers: SmartBellCustomTrigger[];
}

export const SMART_BELL_SETTINGS_KEY = 'sahayata_smart_bell_settings_v1';
export const SMART_BELL_LOGS_KEY = 'sahayata_smart_bell_logs_v1';
export const SMART_BELL_FIRED_KEY = 'sahayata_smart_bell_fired_v1';

export const DEFAULT_SMART_BELL_SETTINGS: SmartBellSettings = {
  isActive: false,
  chimeStyle: 'gong',
  announcementMode: 'en_or',
  volume: 0.9,
  speechRate: 0.98,
  audioSinkId: '',
  boundClass: '',
  enableAudioKeepAlive: true,
  enableWakeLock: true,
  overrides: {},
  customTriggers: [],
};

const EN_PERIOD_WORDS = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

const OR_PERIOD_ORDINALS = [
  'ପ୍ରଥମ',
  'ଦ୍ୱିତୀୟ',
  'ତୃତୀୟ',
  'ଚତୁର୍ଥ',
  'ପଞ୍ଚମ',
  'ଷଷ୍ଠ',
  'ସପ୍ତମ',
  'ଅଷ୍ଟମ',
  'ନବମ',
  'ଦଶମ',
];

const HI_PERIOD_ORDINALS = [
  'पहला',
  'दूसरा',
  'तीसरा',
  'चौथा',
  'पाँचवाँ',
  'छठा',
  'सातवाँ',
  'आठवाँ',
  'नौवाँ',
  'दसवाँ',
];

export function getTodayDayId(): DayId | null {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  const map: Record<number, DayId> = {
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  return map[jsDay] ?? null;
}

export function getDefaultScriptsForEvent(
  kind: SmartBellEventKind,
  periodNumber?: number,
  customLabel?: string
): { en: string; or: string; hi: string } {
  if (kind === 'prayer') {
    return {
      en: 'This is starting time for Morning Prayer.',
      or: 'ପ୍ରାର୍ଥନାର ସମୟ ହୋଇଗଲା। ଦୟାକରି ପ୍ରାର୍ଥନା ସଭାରେ ଯୋଗ ଦିଅନ୍ତୁ।',
      hi: 'प्रार्थना का समय हो गया है।',
    };
  }
  if (kind === 'period') {
    const num = Math.max(1, periodNumber ?? 1);
    const enWord = EN_PERIOD_WORDS[num - 1] ?? String(num);
    const orWord = OR_PERIOD_ORDINALS[num - 1] ?? `${num} ନମ୍ବର`;
    const hiWord = HI_PERIOD_ORDINALS[num - 1] ?? `${num}`;
    return {
      en: `Attention please, this is Period ${enWord}.`,
      or: `ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଏହା ${orWord} ପିରିୟଡ୍।`,
      hi: `कृपया ध्यान दें, यह ${hiWord} कालांश है।`,
    };
  }
  if (kind === 'short_recess') {
    return {
      en: 'This is short recess.',
      or: 'ଏହା ଛୋଟ ବିରତିର ସମୟ।',
      hi: 'यह छोटा अंतराल है।',
    };
  }
  if (kind === 'lunch_break') {
    return {
      en: 'This is lunch break.',
      or: 'ଏହା ମଧ୍ୟାହ୍ନ ଭୋଜନ ବିରତିର ସମୟ।',
      hi: 'यह मध्यांतर है।',
    };
  }
  if (kind === 'dismissal') {
    return {
      en: 'School is closed for the day.',
      or: 'ଆଜି ପାଇଁ ବିଦ୍ୟାଳୟ ଛୁଟି ହୋଇଗଲା।',
      hi: 'विद्यालय आज के लिए समाप्त हो गया है।',
    };
  }
  return {
    en: customLabel ? `Attention please. ${customLabel}.` : 'Attention please. School announcement.',
    or: customLabel ? `ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ। ${customLabel}।` : 'ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ।',
    hi: customLabel ? `कृपया ध्यान दें। ${customLabel}।` : 'कृपया ध्यान दें।',
  };
}

/**
 * Builds the chronological Smart Bell trigger schedule for any working day
 * directly from the active Master Timetable profile + user overrides + custom triggers.
 */
export function buildTriggersFromTimetable(
  config: TimetableConfig,
  day: DayId,
  settings: SmartBellSettings
): SmartBellTrigger[] {
  const profile = getProfileForDay(config, day);
  const triggers: SmartBellTrigger[] = [];
  let periodCounter = 0;

  for (const ev of profile.events) {
    if (ev.type === 'prayer') {
      const baseId = `tt::${day}::prayer::${ev.id}`;
      const ov = settings.overrides[baseId] ?? {};
      const scripts = getDefaultScriptsForEvent('prayer');
      triggers.push({
        id: baseId,
        time: ov.time ?? ev.startTime,
        kind: 'prayer',
        labelEn: ev.label || 'Morning Prayer',
        labelOr: 'ପ୍ରାର୍ଥନା ସଭା (Morning Prayer)',
        chimeCount: ov.chimeCount ?? 2,
        announcementEn: ov.announcementEn ?? scripts.en,
        announcementOr: ov.announcementOr ?? scripts.or,
        announcementHi: ov.announcementHi ?? scripts.hi,
        enabled: ov.enabled ?? true,
        source: 'timetable',
        customAudioId: ov.customAudioId,
        customAudioName: ov.customAudioName,
      });
    } else if (ev.type === 'period') {
      periodCounter += 1;
      const pNum = ev.periodNumber ?? periodCounter;
      const baseId = `tt::${day}::period::${pNum}`;
      const ov = settings.overrides[baseId] ?? {};
      const scripts = getDefaultScriptsForEvent('period', pNum);
      triggers.push({
        id: baseId,
        time: ov.time ?? ev.startTime,
        kind: 'period',
        periodNumber: pNum,
        labelEn: `Period ${pNum}`,
        labelOr: `ପିରିୟଡ୍ ${pNum}`,
        chimeCount: ov.chimeCount ?? pNum, // Sequential chime logic matching period number
        announcementEn: ov.announcementEn ?? scripts.en,
        announcementOr: ov.announcementOr ?? scripts.or,
        announcementHi: ov.announcementHi ?? scripts.hi,
        enabled: ov.enabled ?? true,
        source: 'timetable',
        customAudioId: ov.customAudioId,
        customAudioName: ov.customAudioName,
      });
    } else if (ev.type === 'break') {
      const upper = `${ev.label} ${ev.shortLabel ?? ''}`.toUpperCase();
      const duration = parseTimeToMinutes(ev.endTime) - parseTimeToMinutes(ev.startTime);
      const isLunch =
        upper.includes('LUNCH') ||
        upper.includes('MDM') ||
        upper.includes('MEAL') ||
        upper.includes('LONG') ||
        duration >= 25;
      const kind: SmartBellEventKind = isLunch ? 'lunch_break' : 'short_recess';
      const baseId = `tt::${day}::${kind}::${ev.id}`;
      const ov = settings.overrides[baseId] ?? {};
      const scripts = getDefaultScriptsForEvent(kind);
      triggers.push({
        id: baseId,
        time: ov.time ?? ev.startTime,
        kind,
        labelEn: ev.label || (isLunch ? 'Long Lunch Recess' : 'Short Recess'),
        labelOr: isLunch ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ ବିରତି (Lunch Break)' : 'ଛୋଟ ବିରତି (Short Recess)',
        chimeCount: ov.chimeCount ?? (isLunch ? 3 : 2),
        announcementEn: ov.announcementEn ?? scripts.en,
        announcementOr: ov.announcementOr ?? scripts.or,
        announcementHi: ov.announcementHi ?? scripts.hi,
        enabled: ov.enabled ?? true,
        source: 'timetable',
        customAudioId: ov.customAudioId,
        customAudioName: ov.customAudioName,
      });
    }
  }

  // Automatic School Dismissal bell at endTime of the final scheduled event
  if (profile.events.length > 0) {
    const lastEv = profile.events[profile.events.length - 1];
    const baseId = `tt::${day}::dismissal`;
    const ov = settings.overrides[baseId] ?? {};
    const scripts = getDefaultScriptsForEvent('dismissal');
    const activeCount = getActivePeriodCountForDay(config, day);
    triggers.push({
      id: baseId,
      time: ov.time ?? lastEv.endTime,
      kind: 'dismissal',
      labelEn: `School Dismissal (After P${activeCount})`,
      labelOr: `ବିଦ୍ୟାଳୟ ଛୁଟି (P${activeCount} ପରେ)`,
      chimeCount: ov.chimeCount ?? 4,
      announcementEn: ov.announcementEn ?? scripts.en,
      announcementOr: ov.announcementOr ?? scripts.or,
      announcementHi: ov.announcementHi ?? scripts.hi,
      enabled: ov.enabled ?? true,
      source: 'timetable',
      customAudioId: ov.customAudioId,
      customAudioName: ov.customAudioName,
    });
  }

  // Append any custom user-added triggers applicable to this day
  for (const custom of settings.customTriggers) {
    if (custom.days.length > 0 && !custom.days.includes(day)) continue;
    triggers.push({
      id: custom.id,
      time: custom.time,
      kind: 'custom',
      labelEn: custom.labelEn,
      labelOr: custom.labelOr || custom.labelEn,
      chimeCount: custom.chimeCount,
      announcementEn: custom.announcementEn,
      announcementOr: custom.announcementOr,
      announcementHi: custom.announcementHi,
      enabled: custom.enabled,
      source: 'custom',
      customAudioId: custom.customAudioId,
      customAudioName: custom.customAudioName,
    });
  }

  return triggers.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
}

export function loadSmartBellSettings(): SmartBellSettings {
  try {
    const raw = localStorage.getItem(SMART_BELL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SMART_BELL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SmartBellSettings>;
    const validStyles: BellChimeStyle[] = ['gong', 'brass', 'tubular', 'electronic'];
    const chimeStyle: BellChimeStyle =
      parsed.chimeStyle && validStyles.includes(parsed.chimeStyle)
        ? parsed.chimeStyle
        : 'gong';
    return {
      ...DEFAULT_SMART_BELL_SETTINGS,
      ...parsed,
      chimeStyle,
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      customTriggers: Array.isArray(parsed.customTriggers) ? parsed.customTriggers : [],
    };
  } catch {
    return DEFAULT_SMART_BELL_SETTINGS;
  }
}

export function saveSmartBellSettings(settings: SmartBellSettings): void {
  try {
    localStorage.setItem(SMART_BELL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSmartBellLogs(): SmartBellLogEntry[] {
  try {
    const raw = localStorage.getItem(SMART_BELL_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SmartBellLogEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function saveSmartBellLogs(logs: SmartBellLogEntry[]): void {
  try {
    localStorage.setItem(SMART_BELL_LOGS_KEY, JSON.stringify(logs.slice(0, 40)));
  } catch {
    // Ignore
  }
}

export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadFiredEventKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SMART_BELL_FIRED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== getDateKey()) return new Set();
    return new Set(Array.isArray(parsed.keys) ? parsed.keys : []);
  } catch {
    return new Set();
  }
}

export function saveFiredEventKeys(keys: Set<string>): void {
  try {
    localStorage.setItem(
      SMART_BELL_FIRED_KEY,
      JSON.stringify({ date: getDateKey(), keys: Array.from(keys) })
    );
  } catch {
    // Ignore
  }
}

/* -------------------------------------------------------------------------- */
/* INDEXEDDB STORAGE FOR PRE-RECORDED BELL ANNOUNCEMENT AUDIO CLIPS           */
/* -------------------------------------------------------------------------- */

const BELL_AUDIO_DB_NAME = 'sahayata_smart_bell_audio_v1';
const BELL_AUDIO_STORE = 'audio_clips';

function openBellAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BELL_AUDIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BELL_AUDIO_STORE)) {
        db.createObjectStore(BELL_AUDIO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomBellAudio(id: string, blob: Blob): Promise<void> {
  const db = await openBellAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BELL_AUDIO_STORE, 'readwrite');
    tx.objectStore(BELL_AUDIO_STORE).put(blob, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadCustomBellAudio(id: string): Promise<Blob | null> {
  try {
    const db = await openBellAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(BELL_AUDIO_STORE, 'readonly');
      const req = tx.objectStore(BELL_AUDIO_STORE).get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as Blob) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteCustomBellAudio(id: string): Promise<void> {
  try {
    const db = await openBellAudioDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BELL_AUDIO_STORE, 'readwrite');
      tx.objectStore(BELL_AUDIO_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore
  }
}

/* -------------------------------------------------------------------------- */
/* WEB AUDIO CHIME SYNTHESIZER, OUTPUT ROUTING (BLUETOOTH / AUX) & KEEP-ALIVE */
/* -------------------------------------------------------------------------- */

let sharedAudioCtx: AudioContext | null = null;
let keepAliveOsc: OscillatorNode | null = null;
let keepAliveGain: GainNode | null = null;
let activeBellPlaybackId = 0;
let activeCustomAudioEl: HTMLAudioElement | null = null;
let activeCustomAudioUrl: string | null = null;
const activeBufferSources = new Set<AudioBufferSourceNode>();
const decodedBellBuffers = new Map<BellChimeStyle, AudioBuffer>();
const neuralClipUrlCache = new Map<string, string>();

const BELL_STYLE_AUDIO_URLS: Record<
  BellChimeStyle,
  { url: string; strikeIntervalSec: number; finalTailSec: number }
> = {
  gong: {
    url: '/sounds/school-gong-strike.wav',
    strikeIntervalSec: 0.92,
    finalTailSec: 2.35,
  },
  brass: {
    url: '/sounds/school-brass-bell.wav',
    strikeIntervalSec: 0.78,
    finalTailSec: 1.8,
  },
  tubular: {
    url: '/sounds/school-tubular-chime.wav',
    strikeIntervalSec: 0.76,
    finalTailSec: 1.65,
  },
  electronic: {
    url: '/sounds/school-pa-chime.wav',
    strikeIntervalSec: 0.88,
    finalTailSec: 1.4,
  },
};

const BUNDLED_ANNOUNCEMENT_KEYS = new Set([
  'prayer',
  'short_recess',
  'lunch_break',
  'dismissal',
  'period-1',
  'period-2',
  'period-3',
  'period-4',
  'period-5',
  'period-6',
  'period-7',
  'period-8',
]);

function resolveBundledAnnouncementClipUrl(
  trigger: SmartBellTrigger,
  lang: 'en' | 'or',
  spokenText: string
): string | null {
  const defaultScripts = getDefaultScriptsForEvent(trigger.kind, trigger.periodNumber);
  const expectedDefault = lang === 'en' ? defaultScripts.en : defaultScripts.or;
  // If teacher customized the announcement script, synthesize the custom text instead of playing stale clip
  if (spokenText.trim() !== expectedDefault.trim()) {
    return null;
  }

  let clipKey: string | null = null;
  if (trigger.kind === 'period' && trigger.periodNumber && trigger.periodNumber >= 1 && trigger.periodNumber <= 8) {
    clipKey = `period-${trigger.periodNumber}`;
  } else if (
    trigger.kind === 'prayer' ||
    trigger.kind === 'short_recess' ||
    trigger.kind === 'lunch_break' ||
    trigger.kind === 'dismissal'
  ) {
    clipKey = trigger.kind;
  }

  if (!clipKey || !BUNDLED_ANNOUNCEMENT_KEYS.has(clipKey)) return null;
  return `/sounds/announcements/${lang}/${clipKey}.mp3`;
}

async function loadBellAudioBuffer(
  ctx: AudioContext,
  style: BellChimeStyle
): Promise<AudioBuffer | null> {
  const cached = decodedBellBuffers.get(style);
  if (cached) return cached;

  const meta = BELL_STYLE_AUDIO_URLS[style] ?? BELL_STYLE_AUDIO_URLS.gong;
  try {
    const res = await fetch(meta.url);
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    decodedBellBuffers.set(style, decoded);
    return decoded;
  } catch {
    return null;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export async function applyAudioSinkId(sinkId: string): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  const sinkable = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
  if (typeof sinkable.setSinkId === 'function') {
    try {
      await sinkable.setSinkId(sinkId || '');
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
}

export async function listAudioOutputDevices(): Promise<AudioOutputDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audiooutput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label:
          d.label ||
          (d.deviceId === 'default'
            ? 'System Default (Bluetooth / Aux / Speakers)'
            : `Audio Output ${idx + 1}`),
      }));
  } catch {
    return [];
  }
}

/**
 * Maintains an ultra-quiet continuous Web Audio keep-alive tone while Smart Bell is armed.
 * Prevents Chrome/Edge from suspending the tab in background AND prevents Bluetooth PA speakers
 * from entering idle standby sleep between periods.
 */
export async function startAudioKeepAlive(sinkId?: string): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (sinkId !== undefined) {
      await applyAudioSinkId(sinkId);
    }
    if (keepAliveOsc) return true;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 38; // Sub-audible gentle keep-alive pulse
    gain.gain.value = 0.00015;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    keepAliveOsc = osc;
    keepAliveGain = gain;
    return true;
  } catch {
    return false;
  }
}

export function stopAudioKeepAlive(): void {
  if (keepAliveOsc) {
    try {
      keepAliveOsc.stop();
      keepAliveOsc.disconnect();
    } catch {
      // Ignore
    }
    keepAliveOsc = null;
  }
  if (keepAliveGain) {
    try {
      keepAliveGain.disconnect();
    } catch {
      // Ignore
    }
    keepAliveGain = null;
  }
}

export function stopActiveBellPlayback(): void {
  activeBellPlaybackId += 1;
  stopSpeaking();
  for (const src of Array.from(activeBufferSources)) {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // Ignore already stopped sources
    }
    activeBufferSources.delete(src);
  }
  if (activeCustomAudioEl) {
    try {
      activeCustomAudioEl.pause();
      activeCustomAudioEl.src = '';
    } catch {
      // Ignore
    }
    activeCustomAudioEl = null;
  }
  if (activeCustomAudioUrl) {
    if (!activeCustomAudioUrl.startsWith('/sounds/')) {
      URL.revokeObjectURL(activeCustomAudioUrl);
    }
    activeCustomAudioUrl = null;
  }
}

function waitCancelable(ms: number, playbackId: number): Promise<boolean> {
  return new Promise((resolve) => {
    window.setTimeout(() => {
      resolve(playbackId === activeBellPlaybackId);
    }, ms);
  });
}

/**
 * Plays realistic acoustic school gong / brass bell strikes matching `count`
 * (e.g. 1 strike for Period 1, 2 strikes for Period 2, N strikes for Period N),
 * with natural overlapping brass resonance and subtle human mallet strike variation.
 */
export async function playSequentialChimes(
  count: number,
  options: {
    style: BellChimeStyle;
    volume: number;
    sinkId?: string;
    playbackId?: number;
  }
): Promise<boolean> {
  const safeCount = Math.max(0, Math.min(10, Math.round(count)));
  if (safeCount === 0) return true;

  const playbackId = options.playbackId ?? activeBellPlaybackId;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (options.sinkId !== undefined) {
      await applyAudioSinkId(options.sinkId);
    }
  } catch {
    // Proceed on default output
  }

  const styleMeta = BELL_STYLE_AUDIO_URLS[options.style] ?? BELL_STYLE_AUDIO_URLS.gong;
  const buffer = await loadBellAudioBuffer(ctx, options.style);
  if (playbackId !== activeBellPlaybackId) return false;

  if (buffer) {
    const safeVol = Math.max(0.05, Math.min(1, options.volume));
    let cursor = ctx.currentTime + 0.05;
    let totalSec = 0.05;

    for (let i = 0; i < safeCount; i++) {
      const isFinal = i === safeCount - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      // Subtle human mallet variation so repeated gong strikes feel physical and alive
      const rateJitter = isFinal ? 0.992 : 0.994 + (i % 3) * 0.007;
      src.playbackRate.setValueAtTime(rateJitter, cursor);

      const strikeGain = ctx.createGain();
      const velocity = isFinal ? 1.0 : 0.88 + (i % 2) * 0.08;
      strikeGain.gain.setValueAtTime(safeVol * velocity, cursor);

      src.connect(strikeGain);
      strikeGain.connect(ctx.destination);

      activeBufferSources.add(src);
      src.onended = () => {
        activeBufferSources.delete(src);
        try {
          src.disconnect();
          strikeGain.disconnect();
        } catch {
          // Ignore
        }
      };
      src.start(cursor);

      // Slight organic human cadence between strikes; full resonant tail on final strike
      const intervalJitter = (i % 2 === 0 ? 1 : -1) * 0.025;
      const stepSec = isFinal
        ? styleMeta.finalTailSec
        : Math.max(0.65, styleMeta.strikeIntervalSec + intervalJitter);
      cursor += stepSec;
      totalSec += stepSec;
    }

    return waitCancelable(Math.ceil(totalSec * 1000) + 120, playbackId);
  }

  // Fallback via HTMLAudioElement playing the real WAV file sequentially if decodeAudioData fails
  for (let i = 0; i < safeCount; i++) {
    if (playbackId !== activeBellPlaybackId) return false;
    const isFinal = i === safeCount - 1;
    const el = new Audio(styleMeta.url);
    el.volume = Math.max(0.05, Math.min(1, options.volume));
    activeCustomAudioEl = el;
    activeCustomAudioUrl = styleMeta.url;
    el.play().catch(() => {});
    const waitMs = Math.ceil((isFinal ? styleMeta.finalTailSec : styleMeta.strikeIntervalSec) * 1000);
    const ok = await waitCancelable(waitMs, playbackId);
    if (!ok) return false;
  }
  return true;
}

async function playCustomAudioBlob(
  blob: Blob,
  volume: number,
  sinkId: string,
  playbackId: number
): Promise<boolean> {
  if (playbackId !== activeBellPlaybackId) return false;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.volume = Math.max(0.05, Math.min(1, volume));
    activeCustomAudioEl = audio;
    activeCustomAudioUrl = url;

    const cleanup = (ok: boolean) => {
      if (activeCustomAudioEl === audio) activeCustomAudioEl = null;
      if (activeCustomAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeCustomAudioUrl = null;
      }
      resolve(ok && playbackId === activeBellPlaybackId);
    };

    audio.onended = () => cleanup(true);
    audio.onerror = () => cleanup(false);

    const sinkable = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    const startPlay = () => {
      audio.play().catch(() => cleanup(false));
    };

    if (sinkId && typeof sinkable.setSinkId === 'function') {
      sinkable.setSinkId(sinkId).then(startPlay).catch(startPlay);
    } else {
      startPlay();
    }
  });
}

export function buildSpokenPreviewText(
  trigger: Pick<SmartBellTrigger, 'announcementEn' | 'announcementOr' | 'announcementHi'>,
  mode: BellAnnouncementMode
): string {
  if (mode === 'en_only') return trigger.announcementEn;
  if (mode === 'or_only') return trigger.announcementOr;
  if (mode === 'en_hi') return `${trigger.announcementEn} ${trigger.announcementHi}`.trim();
  return `${trigger.announcementEn} ${trigger.announcementOr}`.trim();
}

function playAudioUrlPromise(
  url: string,
  options: {
    volume: number;
    playbackRate: number;
    sinkId: string;
    playbackId: number;
    revokeOnEnd?: boolean;
  }
): Promise<boolean> {
  if (options.playbackId !== activeBellPlaybackId) return Promise.resolve(false);
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.volume = Math.max(0.05, Math.min(1, options.volume));
    audio.playbackRate = Math.max(0.75, Math.min(1.25, options.playbackRate));
    activeCustomAudioEl = audio;
    activeCustomAudioUrl = url;

    let settled = false;
    const cleanup = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      if (activeCustomAudioEl === audio) activeCustomAudioEl = null;
      if (activeCustomAudioUrl === url) {
        activeCustomAudioUrl = null;
      }
      if (options.revokeOnEnd) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
      }
      resolve(ok && options.playbackId === activeBellPlaybackId);
    };

    const safetyTimer = window.setTimeout(() => cleanup(false), 18000);
    audio.onended = () => cleanup(true);
    audio.onerror = () => cleanup(false);

    const sinkable = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    const startPlay = () => {
      audio.play().catch(() => cleanup(false));
    };

    if (options.sinkId && typeof sinkable.setSinkId === 'function') {
      sinkable.setSinkId(options.sinkId).then(startPlay).catch(startPlay);
    } else {
      startPlay();
    }
  });
}

async function fetchNeuralAnnouncementUrl(
  text: string,
  lang: 'en' | 'or' | 'hi'
): Promise<string | null> {
  if (!isBrowserOnline()) return null;
  const profile = getMitraVoiceProfile();
  const resolvedLang = resolveMitraAnnouncementLang(text, lang, profile);
  const cacheKey = `${profile.voicePersona}:${resolvedLang}:${profile.prosodyMode}:${text.trim().slice(0, 500)}`;
  const cached = neuralClipUrlCache.get(cacheKey);
  if (cached) return cached;

  try {
    const result = await synthesizeMitraNeuralWavBase64({
      text: text.trim(),
      lang,
      languageOverride: resolvedLang,
      voiceNameOverride: profile.voicePersona,
      timeoutMs: 9000,
    });
    if (!result?.audioBase64) return null;

    const binary = window.atob(result.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const url = URL.createObjectURL(
      new Blob([bytes], { type: result.mimeType || 'audio/wav' })
    );
    neuralClipUrlCache.set(cacheKey, url);
    if (neuralClipUrlCache.size > 24) {
      const oldestKey = neuralClipUrlCache.keys().next().value;
      if (oldestKey) {
        const oldUrl = neuralClipUrlCache.get(oldestKey);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        neuralClipUrlCache.delete(oldestKey);
      }
    }
    return url;
  } catch {
    return null;
  }
}

async function speakAnnouncementSegment(params: {
  trigger: SmartBellTrigger;
  text: string;
  lang: 'en' | 'or' | 'hi';
  settings: Pick<SmartBellSettings, 'volume' | 'speechRate' | 'audioSinkId'>;
  playbackId: number;
}): Promise<boolean> {
  const { trigger, text, lang, settings, playbackId } = params;
  if (playbackId !== activeBellPlaybackId || !text.trim()) {
    return playbackId === activeBellPlaybackId;
  }

  // Tier 1: Bundled natural human voice clip for standard transitions (0ms, offline-ready)
  if (lang === 'en' || lang === 'or') {
    const bundledUrl = resolveBundledAnnouncementClipUrl(trigger, lang, text);
    if (bundledUrl) {
      const playedBundled = await playAudioUrlPromise(bundledUrl, {
        volume: settings.volume,
        playbackRate: settings.speechRate,
        sinkId: settings.audioSinkId,
        playbackId,
      });
      if (playedBundled || playbackId !== activeBellPlaybackId) {
        return playbackId === activeBellPlaybackId;
      }
    }
  }

  // Tier 2: Sahayak AI natural human-like neural voice (uses active Sahayak AI voice profile when online)
  if (isBrowserOnline()) {
    const neuralUrl = await fetchNeuralAnnouncementUrl(text, lang);
    if (neuralUrl && playbackId === activeBellPlaybackId) {
      const playedNeural = await playAudioUrlPromise(neuralUrl, {
        volume: settings.volume,
        playbackRate: settings.speechRate,
        sinkId: settings.audioSinkId,
        playbackId,
      });
      if (playedNeural || playbackId !== activeBellPlaybackId) {
        return playbackId === activeBellPlaybackId;
      }
    }
  }

  // Tier 3: Standard device/OS TTS engine fallback (offline-ready & reliable for bell announcements)
  if (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  ) {
    const spoken = await new Promise<boolean>((resolve) => {
      if (playbackId !== activeBellPlaybackId) {
        resolve(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.lang = lang === 'or' ? 'or-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.volume = Math.max(0, Math.min(1, settings.volume));
      utterance.rate = Math.max(0.75, Math.min(1.45, settings.speechRate));

      try {
        const voices = window.speechSynthesis.getVoices() || [];
        const prefix = lang === 'or' ? 'or' : lang === 'hi' ? 'hi' : 'en-in';
        const match =
          voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix)) ||
          (lang === 'en' ? voices.find((v) => v.lang.toLowerCase().startsWith('en')) : undefined);
        if (match) utterance.voice = match;
      } catch {
        // Continue with browser default voice
      }

      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        done(false);
      }
    });
    if (spoken || playbackId !== activeBellPlaybackId) {
      return playbackId === activeBellPlaybackId;
    }
  }

  // Tier 3 (fallback when browser speechSynthesis is unavailable): Sahayak AI neural clip
  if (isBrowserOnline()) {
    const neuralUrl = await fetchNeuralAnnouncementUrl(text, lang);
    if (playbackId !== activeBellPlaybackId) return false;
    if (neuralUrl) {
      await playAudioUrlPromise(neuralUrl, {
        volume: settings.volume,
        playbackRate: settings.speechRate,
        sinkId: settings.audioSinkId,
        playbackId,
      });
    }
  }

  return playbackId === activeBellPlaybackId;
}

/**
 * Full Smart Bell acoustic pipeline:
 * 1. Emits realistic physical school gong / brass bell strikes matching `chimeCount` (N strikes for Period N).
 * 2. Natural acoustic settle pause while the final gong shimmer fades.
 * 3. Plays teacher-uploaded audio clip (if any), bundled natural human voice clip (standard transitions),
 *    or expressive Gemini 3.8 neural human voice (custom scripts & PA broadcasts).
 */
export async function executeSmartBellAnnouncement(
  trigger: SmartBellTrigger,
  settings: Pick<
    SmartBellSettings,
    'chimeStyle' | 'announcementMode' | 'volume' | 'speechRate' | 'audioSinkId'
  >
): Promise<void> {
  stopActiveBellPlayback();
  const playbackId = activeBellPlaybackId;

  // Step 1: Realistic acoustic school gong / bell strikes (N strikes per period)
  if (trigger.chimeCount > 0) {
    const ok = await playSequentialChimes(trigger.chimeCount, {
      style: settings.chimeStyle,
      volume: settings.volume,
      sinkId: settings.audioSinkId,
      playbackId,
    });
    if (!ok) return;
  }

  // Step 2: Acoustic settle pause before voice starts
  const settled = await waitCancelable(240, playbackId);
  if (!settled) return;

  // Step 3: Teacher-uploaded custom audio clip if assigned to this event
  if (trigger.customAudioId) {
    const blob = await loadCustomBellAudio(trigger.customAudioId);
    if (blob && playbackId === activeBellPlaybackId) {
      await playCustomAudioBlob(blob, settings.volume, settings.audioSinkId, playbackId);
      return;
    }
  }

  // Step 4: Natural human voice announcements
  const mode = settings.announcementMode;
  if (mode === 'en_only') {
    await speakAnnouncementSegment({
      trigger,
      text: trigger.announcementEn,
      lang: 'en',
      settings,
      playbackId,
    });
    return;
  }
  if (mode === 'or_only') {
    await speakAnnouncementSegment({
      trigger,
      text: trigger.announcementOr,
      lang: 'or',
      settings,
      playbackId,
    });
    return;
  }
  if (mode === 'en_hi') {
    const firstOk = await speakAnnouncementSegment({
      trigger,
      text: trigger.announcementEn,
      lang: 'en',
      settings,
      playbackId,
    });
    if (!firstOk) return;
    const paused = await waitCancelable(260, playbackId);
    if (!paused) return;
    await speakAnnouncementSegment({
      trigger,
      text: trigger.announcementHi,
      lang: 'hi',
      settings,
      playbackId,
    });
    return;
  }

  // Default: English + Odia natural human voice clips back-to-back
  const firstOk = await speakAnnouncementSegment({
    trigger,
    text: trigger.announcementEn,
    lang: 'en',
    settings,
    playbackId,
  });
  if (!firstOk) return;
  const paused = await waitCancelable(260, playbackId);
  if (!paused) return;
  await speakAnnouncementSegment({
    trigger,
    text: trigger.announcementOr,
    lang: 'or',
    settings,
    playbackId,
  });
}

/**
 * Formats seconds until next scheduled bell into crisp HH:MM:SS or MM:SS countdown.
 */
export function formatCountdownSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
      2,
      '0'
    )}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes the next upcoming enabled bell trigger for today (and seconds remaining).
 */
export function findNextScheduledBell(
  triggers: SmartBellTrigger[],
  now = new Date()
): { trigger: SmartBellTrigger; secondsUntil: number; time12h: string } | null {
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const enabled = triggers
    .filter((t) => t.enabled)
    .sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));

  for (const item of enabled) {
    const targetSec = parseTimeToMinutes(item.time) * 60;
    if (targetSec > nowSeconds) {
      return {
        trigger: item,
        secondsUntil: targetSec - nowSeconds,
        time12h: formatTime12h(item.time),
      };
    }
  }
  return null;
}

/**
 * Creates a lightweight dedicated Web Worker that emits a drift-resistant 1-second tick
 * even when the browser window is minimized or in an inactive tab.
 */
export function createBellHeartbeatWorker(onTick: () => void): (() => void) | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  try {
    const workerCode = `
      let timerId = null;
      self.onmessage = function(e) {
        if (e.data === 'start') {
          if (timerId) clearInterval(timerId);
          timerId = setInterval(function() { self.postMessage('tick'); }, 1000);
        } else if (e.data === 'stop') {
          if (timerId) clearInterval(timerId);
          timerId = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.postMessage('start');

    return () => {
      try {
        worker.postMessage('stop');
        worker.terminate();
      } catch {
        // Ignore
      }
      URL.revokeObjectURL(url);
    };
  } catch {
    return null;
  }
}
