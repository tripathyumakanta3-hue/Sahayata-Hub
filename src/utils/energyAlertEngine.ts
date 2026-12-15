import {
  getProfileForDay,
  loadSavedTimetableConfig,
  parseTimeToMinutes,
  type TimetableConfig,
} from './timetableEngine';
import { getActiveWorkingDayId } from './classroomHubEngine';
import { loadExternalScript } from './cdnScriptLoader';

/* -------------------------------------------------------------------------- */
/* TYPES & CONSTANTS                                                          */
/* -------------------------------------------------------------------------- */

export type EnergyMode = 'classroom' | 'home';
export type ApplianceId = 'lights' | 'fans' | 'computers' | 'ac';
export type ClassroomBellScheduleState =
  | 'live_auto'
  | 'class_active'
  | 'recess'
  | 'pt_period'
  | 'after_school';

export type EmptyDelayPreset = 'demo_5s' | 'real_5m';

export interface ApplianceState {
  lights: boolean;
  fans: boolean;
  computers: boolean;
  ac: boolean;
}

export interface EnergyRoomOption {
  id: string;
  labelEn: string;
  labelOr: string;
}

export const HOME_ROOMS: EnergyRoomOption[] = [
  { id: 'Living Room', labelEn: 'Living Room', labelOr: 'ବୈଠକଖାନା (Living Room)' },
  { id: 'Bedroom', labelEn: 'Bedroom', labelOr: 'ଶୟନକକ୍ଷ (Bedroom)' },
  { id: 'Study Room', labelEn: 'Study Room', labelOr: 'ପଢ଼ାଘର (Study Room)' },
  { id: 'Kitchen', labelEn: 'Kitchen', labelOr: 'ରୋଷେଇଘର (Kitchen)' },
];

export const APPLIANCE_SPECS: Array<{
  id: ApplianceId;
  labelEn: string;
  labelOr: string;
  classroomWatts: number;
  homeWatts: number;
}> = [
  {
    id: 'lights',
    labelEn: 'Lights / LED Tubes',
    labelOr: 'ଲାଇଟ୍ / ଟ୍ୟୁବ୍ ଲାଇଟ୍',
    classroomWatts: 160,
    homeWatts: 40,
  },
  {
    id: 'fans',
    labelEn: 'Ceiling Fans',
    labelOr: 'ସିଲିଂ ଫ୍ୟାନ୍',
    classroomWatts: 300,
    homeWatts: 150,
  },
  {
    id: 'computers',
    labelEn: 'Desktop Computers / Smart Panel',
    labelOr: 'କମ୍ପ୍ୟୁଟର / ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍',
    classroomWatts: 350,
    homeWatts: 180,
  },
  {
    id: 'ac',
    labelEn: 'Air Conditioner (AC)',
    labelOr: 'ଏସି (AC)',
    classroomWatts: 1500,
    homeWatts: 1500,
  },
];

// Typical Odisha domestic / institutional electricity rate (₹ per kWh unit)
export const ELECTRICITY_TARIFF_RS_PER_KWH = 6.0;

export interface EnergySavingsEvent {
  id: string;
  timestampIso: string;
  timeLabel: string;
  mode: EnergyMode;
  roomName: string;
  appliancesOff: ApplianceId[];
  wattsSaved: number;
  kwhSaved: number;
  rupeesSaved: number;
  reason: string;
}

export interface EnergySavingsSummary {
  totalAlertsAcknowledged: number;
  totalWattsSaved: number;
  totalKwhSaved: number;
  totalRupeesSaved: number;
  events: EnergySavingsEvent[];
}

export interface EnergyContactConfig {
  recipientRole: string;
  recipientName: string;
  phone: string;
}

const SAVINGS_STORAGE_KEY = 'sahayata_energy_savings_log_v1';
const CONTACT_STORAGE_KEY = 'sahayata_energy_contact_v1';

/* -------------------------------------------------------------------------- */
/* LOCAL PERSISTENCE (SAVINGS DASHBOARD & ALERT RECIPIENT)                    */
/* -------------------------------------------------------------------------- */

export function loadEnergySavingsLog(): EnergySavingsEvent[] {
  try {
    const raw = localStorage.getItem(SAVINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EnergySavingsEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveEnergySavingsLog(events: EnergySavingsEvent[]): void {
  try {
    localStorage.setItem(SAVINGS_STORAGE_KEY, JSON.stringify(events.slice(0, 60)));
  } catch {
    // Quota safety
  }
}

export function summarizeEnergySavings(events: EnergySavingsEvent[]): EnergySavingsSummary {
  let totalWattsSaved = 0;
  let totalKwhSaved = 0;
  let totalRupeesSaved = 0;
  for (const ev of events) {
    totalWattsSaved += ev.wattsSaved;
    totalKwhSaved += ev.kwhSaved;
    totalRupeesSaved += ev.rupeesSaved;
  }
  return {
    totalAlertsAcknowledged: events.length,
    totalWattsSaved,
    totalKwhSaved,
    totalRupeesSaved,
    events,
  };
}

export function loadEnergyContact(mode: EnergyMode): EnergyContactConfig {
  try {
    const raw = localStorage.getItem(`${CONTACT_STORAGE_KEY}_${mode}`);
    if (raw) {
      const parsed = JSON.parse(raw) as EnergyContactConfig;
      if (parsed && typeof parsed.recipientRole === 'string') return parsed;
    }
  } catch {
    // Fallback below
  }
  return mode === 'classroom'
    ? { recipientRole: 'Class Monitor / School Peon', recipientName: 'School Peon', phone: '' }
    : { recipientRole: 'Family Member', recipientName: 'Home Family', phone: '' };
}

export function saveEnergyContact(mode: EnergyMode, contact: EnergyContactConfig): void {
  try {
    localStorage.setItem(`${CONTACT_STORAGE_KEY}_${mode}`, JSON.stringify(contact));
  } catch {
    // Ignore
  }
}

/* -------------------------------------------------------------------------- */
/* WATTAGE, KWH & COST CALCULATIONS                                           */
/* -------------------------------------------------------------------------- */

export function getActiveApplianceIds(appliances: ApplianceState): ApplianceId[] {
  return APPLIANCE_SPECS.filter((a) => appliances[a.id]).map((a) => a.id);
}

export function calculateActiveWatts(mode: EnergyMode, appliances: ApplianceState): number {
  return APPLIANCE_SPECS.reduce((sum, spec) => {
    if (!appliances[spec.id]) return sum;
    return sum + (mode === 'classroom' ? spec.classroomWatts : spec.homeWatts);
  }, 0);
}

/**
 * Estimates energy avoided when an unoccupied-room alert is acknowledged
 * (assumes 1 hour of otherwise wasted runtime — e.g., a recess/PT period or idle afternoon).
 */
export function calculateAcknowledgedSavings(
  mode: EnergyMode,
  appliances: ApplianceState,
  assumedHoursSaved = 1.0
): { wattsSaved: number; kwhSaved: number; rupeesSaved: number } {
  const wattsSaved = calculateActiveWatts(mode, appliances);
  const kwhSaved = Number(((wattsSaved * assumedHoursSaved) / 1000).toFixed(3));
  const rupeesSaved = Number((kwhSaved * ELECTRICITY_TARIFF_RS_PER_KWH).toFixed(2));
  return { wattsSaved, kwhSaved, rupeesSaved };
}

/* -------------------------------------------------------------------------- */
/* TIMETABLE & BELL SCHEDULE SYNC (CLASSROOM MODE)                            */
/* -------------------------------------------------------------------------- */

export interface LiveBellContext {
  status: Exclude<ClassroomBellScheduleState, 'live_auto'>;
  labelEn: string;
  labelOr: string;
  detailEn: string;
  detailOr: string;
  schoolName: string;
  classes: string[];
}

export function resolveClassroomBellContext(
  override: ClassroomBellScheduleState,
  now = new Date()
): LiveBellContext {
  const config: TimetableConfig = loadSavedTimetableConfig();
  const classes =
    config.classes.length > 0
      ? config.classes
      : ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'];

  if (override === 'recess') {
    return {
      status: 'recess',
      labelEn: 'Recess / Lunch Break',
      labelOr: 'ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ ସମୟ',
      detailEn: 'Classroom expected empty during recess — switch off lights, fans & computers.',
      detailOr: 'ବିରତି ସମୟରେ ଶ୍ରେଣୀଗୃହ ଖାଲି ଥାଏ — ଲାଇଟ୍, ଫ୍ୟାନ୍ ଓ କମ୍ପ୍ୟୁଟର ବନ୍ଦ କରନ୍ତୁ।',
      schoolName: config.schoolName,
      classes,
    };
  }

  if (override === 'pt_period') {
    return {
      status: 'pt_period',
      labelEn: 'PT / Outdoor Period',
      labelOr: 'ଖେଳ / ପିଟି (PT) ପିରିୟଡ୍',
      detailEn: 'Students are on the playground — indoor appliances should remain OFF.',
      detailOr: 'ଛାତ୍ରଛାତ୍ରୀ ଖେଳ ପଡ଼ିଆରେ ଅଛନ୍ତି — ଶ୍ରେଣୀଗୃହର ବିଜୁଳି ଉପକରଣ ବନ୍ଦ ରଖନ୍ତୁ।',
      schoolName: config.schoolName,
      classes,
    };
  }

  if (override === 'after_school') {
    return {
      status: 'after_school',
      labelEn: 'After Final Bell (School Closed)',
      labelOr: 'ଛୁଟି ଘଣ୍ଟି ପରେ (ବିଦ୍ୟାଳୟ ବନ୍ଦ)',
      detailEn: 'School hours ended — verify all classroom switches are turned OFF.',
      detailOr: 'ବିଦ୍ୟାଳୟ ସମୟ ସମାପ୍ତ — ସମସ୍ତ ଶ୍ରେଣୀଗୃହ ସୁଇଚ୍ ବନ୍ଦ ଅଛି କି ନାହିଁ ଯାଞ୍ଚ କରନ୍ତୁ।',
      schoolName: config.schoolName,
      classes,
    };
  }

  if (override === 'class_active') {
    return {
      status: 'class_active',
      labelEn: 'Regular Class Period Active',
      labelOr: 'ନିୟମିତ ଶ୍ରେଣୀ ପିରିୟଡ୍ ଚାଲୁଛି',
      detailEn: 'Monitoring live room occupancy to prevent idle electricity waste.',
      detailOr: 'ଅଯଥା ବିଦ୍ୟୁତ୍ ଅପଚୟ ରୋକିବାକୁ ଶ୍ରେଣୀଗୃହ ଉପସ୍ଥିତି ନିରୀକ୍ଷଣ ଚାଲିଛି।',
      schoolName: config.schoolName,
      classes,
    };
  }

  // 'live_auto' -> inspect active/uploaded timetable bell profile right now
  const day = getActiveWorkingDayId(config);
  const profile = getProfileForDay(config, day);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const activeEvent = profile.events.find((ev) => {
    const start = parseTimeToMinutes(ev.startTime);
    const end = parseTimeToMinutes(ev.endTime);
    return nowMins >= start && nowMins < end;
  });

  if (activeEvent) {
    if (activeEvent.type === 'break') {
      return {
        status: 'recess',
        labelEn: `Timetable Synced: ${activeEvent.label}`,
        labelOr: `ସମୟସାରଣୀ ସିଙ୍କ୍: ${activeEvent.label} (ବିରତି)`,
        detailEn: 'Scheduled school break active — turn off idle classroom appliances.',
        detailOr: 'ବିଦ୍ୟାଳୟ ବିରତି ସମୟ ଚାଲିଛି — ଅଦରକାରୀ ଫ୍ୟାନ୍ ଓ ଲାଇଟ୍ ବନ୍ଦ କରନ୍ତୁ।',
        schoolName: config.schoolName,
        classes,
      };
    }
    if (/pt|drill|yoga|games|sport|physical/i.test(activeEvent.label)) {
      return {
        status: 'pt_period',
        labelEn: `Timetable Synced: ${activeEvent.label}`,
        labelOr: `ସମୟସାରଣୀ ସିଙ୍କ୍: ${activeEvent.label}`,
        detailEn: 'Outdoor / PT slot active — classroom expected unoccupied.',
        detailOr: 'ବାହ୍ୟ / PT ପିରିୟଡ୍ ଚାଲିଛି — ଶ୍ରେଣୀଗୃହ ଖାଲି ରହିବା କଥା।',
        schoolName: config.schoolName,
        classes,
      };
    }
    return {
      status: 'class_active',
      labelEn: `Timetable Synced: ${activeEvent.label}`,
      labelOr: `ସମୟସାରଣୀ ସିଙ୍କ୍: ${activeEvent.label}`,
      detailEn: `${activeEvent.startTime} – ${activeEvent.endTime} (${profile.name})`,
      detailOr: `${activeEvent.startTime} – ${activeEvent.endTime} (${profile.name})`,
      schoolName: config.schoolName,
      classes,
    };
  }

  const lastEvent = profile.events[profile.events.length - 1];
  const lastEnd = lastEvent ? parseTimeToMinutes(lastEvent.endTime) : 16 * 60;
  if (nowMins >= lastEnd) {
    return {
      status: 'after_school',
      labelEn: 'Timetable Synced: After Final Bell',
      labelOr: 'ସମୟସାରଣୀ ସିଙ୍କ୍: ଛୁଟି ଘଣ୍ଟି ପରେ',
      detailEn: `Final bell completed at ${lastEvent?.endTime || '16:00'} — check for left-ON switches.`,
      detailOr: `ଶେଷ ଘଣ୍ଟି ${lastEvent?.endTime || '16:00'} ରେ ବାଜିସାରିଛି — ଚାଲୁଥିବା ସୁଇଚ୍ ବନ୍ଦ କରନ୍ତୁ।`,
      schoolName: config.schoolName,
      classes,
    };
  }

  return {
    status: 'class_active',
    labelEn: `Timetable Ready (${profile.name})`,
    labelOr: `ସମୟସାରଣୀ ସଂଯୁକ୍ତ (${profile.name})`,
    detailEn: 'Synced with active school timetable & bell schedule.',
    detailOr: 'ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ ଓ ବେଲ୍ ସୂଚୀ ସହ ସଂଯୁକ୍ତ।',
    schoolName: config.schoolName,
    classes,
  };
}

/* -------------------------------------------------------------------------- */
/* WHATSAPP & SMS PRE-FILLED ALERT GENERATORS                                 */
/* -------------------------------------------------------------------------- */

export function buildEnergyAlertMessage(params: {
  mode: EnergyMode;
  roomName: string;
  appliances: ApplianceState;
  recipientRole: string;
  bellLabel?: string;
  isOr: boolean;
}): string {
  const activeSpecs = APPLIANCE_SPECS.filter((s) => params.appliances[s.id]);
  const activeNamesEn = activeSpecs.map((s) => s.labelEn).join(', ') || 'Electrical Appliances';
  const activeNamesOr = activeSpecs.map((s) => s.labelOr).join(', ') || 'ବିଦ୍ୟୁତ୍ ଉପକରଣ';
  const watts = calculateActiveWatts(params.mode, params.appliances);
  const timeStr = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  if (params.isOr) {
    return (
      `⚡ ଶକ୍ତି ସଞ୍ଚୟ ସତର୍କତା (Sahayata Hub)\n` +
      `ସ୍ଥାନ: ${params.roomName} (${params.mode === 'classroom' ? 'ଶ୍ରେଣୀଗୃହ' : 'ଘର'})\n` +
      `ଅବସ୍ଥା: କୋଠରୀ ଖାଲି ଅଛି${params.bellLabel ? ` (${params.bellLabel})` : ''}\n` +
      `ଚାଲୁ ଥିବା ଉପକରଣ: ${activeNamesOr} (~${watts}W)\n` +
      `ଦୟାକରି ତୁରନ୍ତ ସୁଇଚ୍ ବନ୍ଦ କରି ବିଦ୍ୟୁତ୍ ସଞ୍ଚୟ କରନ୍ତୁ। (${timeStr})`
    );
  }

  return (
    `⚡ Energy Conservation Alert (Sahayata Hub)\n` +
    `To: ${params.recipientRole}\n` +
    `Room: ${params.roomName} (${params.mode === 'classroom' ? 'Classroom Mode' : 'Home Mode'})\n` +
    `Status: Room Unoccupied${params.bellLabel ? ` · ${params.bellLabel}` : ''}\n` +
    `Appliances Left ON: ${activeNamesEn} (~${watts}W)\n` +
    `Please switch them off immediately to save electricity. (${timeStr})`
  );
}

function sanitizePhoneForWa(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppAlertUrl(phone: string, message: string): string {
  const cleaned = sanitizePhoneForWa(phone);
  const encoded = encodeURIComponent(message);
  return cleaned ? `https://wa.me/${cleaned}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsAlertUrl(phone: string, message: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  const encoded = encodeURIComponent(message);
  return `sms:${digits}?body=${encoded}`;
}

/* -------------------------------------------------------------------------- */
/* IN-BROWSER TENSORFLOW.JS COCO-SSD PERSON DETECTOR                          */
/* -------------------------------------------------------------------------- */

export interface DetectedPersonBox {
  bbox: [number, number, number, number]; // [x, y, width, height]
  score: number;
}

interface CocoSsdModelLike {
  detect(
    img: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    maxNumBoxes?: number,
    minScore?: number
  ): Promise<Array<{ bbox: [number, number, number, number]; class: string; score: number }>>;
}

let cocoModelInstance: CocoSsdModelLike | null = null;
let cocoLoadPromise: Promise<CocoSsdModelLike> | null = null;

export function isPersonDetectorLoaded(): boolean {
  return cocoModelInstance !== null;
}

const TFJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
const COCO_SSD_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js';

interface WindowWithTfCoco extends Window {
  tf?: { ready: () => Promise<void> };
  cocoSsd?: { load: (config?: { base?: string }) => Promise<CocoSsdModelLike> };
}

export async function loadPersonDetectorModel(): Promise<CocoSsdModelLike> {
  if (cocoModelInstance) return cocoModelInstance;
  if (cocoLoadPromise) return cocoLoadPromise;

  cocoLoadPromise = (async () => {
    const win = window as unknown as WindowWithTfCoco;
    if (!win.tf) {
      await loadExternalScript(TFJS_CDN_URL);
    }
    if (win.tf?.ready) {
      await win.tf.ready();
    }
    if (!win.cocoSsd) {
      await loadExternalScript(COCO_SSD_CDN_URL);
    }
    if (!win.cocoSsd) {
      throw new Error('coco-ssd runtime did not initialize from CDN.');
    }
    const model = await win.cocoSsd.load({ base: 'lite_mobilenet_v2' });
    cocoModelInstance = model;
    return model;
  })().catch((err) => {
    cocoLoadPromise = null;
    throw err;
  });

  return cocoLoadPromise;
}

export async function detectPersonsInVideo(
  video: HTMLVideoElement
): Promise<DetectedPersonBox[]> {
  const model = await loadPersonDetectorModel();
  const predictions = await model.detect(video, 10, 0.42);
  return predictions
    .filter((p) => p.class === 'person' && p.score >= 0.42)
    .map((p) => ({ bbox: p.bbox, score: p.score }));
}

export function drawPersonDetectionOverlay(
  canvas: HTMLCanvasElement,
  persons: DetectedPersonBox[],
  options?: { mirror?: boolean; isOr?: boolean }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const mirror = Boolean(options?.mirror);
  const isOr = Boolean(options?.isOr);

  for (const person of persons) {
    const [rawX, y, bw, bh] = person.bbox;
    const x = mirror ? w - rawX - bw : rawX;
    const pct = Math.round(person.score * 100);

    ctx.save();
    ctx.lineWidth = Math.max(3, Math.round(w / 220));
    ctx.strokeStyle = '#10b981';
    ctx.strokeRect(x, y, bw, bh);

    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.fillRect(x, y, bw, bh);

    const label = isOr ? `ବ୍ୟକ୍ତି ଉପସ୍ଥିତ (${pct}%)` : `Person Detected (${pct}%)`;
    const fontSize = Math.max(13, Math.min(18, Math.round(w / 46)));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const textW = ctx.measureText(label).width;
    const padX = 10;
    const boxH = fontSize + 12;
    const lx = Math.max(4, Math.min(w - textW - padX * 2 - 4, x));
    const ly = y - boxH - 4 >= 4 ? y - boxH - 4 : Math.min(h - boxH - 4, y + 6);

    ctx.fillStyle = 'rgba(6, 95, 70, 0.92)';
    ctx.beginPath();
    ctx.roundRect(lx, ly, textW + padX * 2, boxH, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, lx + padX, ly + fontSize + 3);
    ctx.restore();
  }
}
