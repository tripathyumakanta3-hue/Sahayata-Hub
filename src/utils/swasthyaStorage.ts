import type { Language } from '../types';
import { speakText } from './speech';

export interface MedicationItem {
  id: string;
  name: string;
  dosage: string;
  instructions: string;
  times: string[]; // HH:MM (24-hour)
  pillsRemaining: number;
  refillThreshold: number;
  doseUnitsPerIntake: number;
  active: boolean;
  notes?: string;
}

export interface MedDoseStatus {
  takenAt: string;
  status: 'taken' | 'skipped';
}

// Keyed by YYYY-MM-DD -> `${medId}_${HH:MM}` -> MedDoseStatus
export type MedIntakeLogMap = Record<string, Record<string, MedDoseStatus>>;

export interface WaterEntry {
  id: string;
  amountMl: number;
  time: string;
}

export interface DailyActivityDay {
  waterMl: number;
  waterGoalMl: number;
  waterEntries: WaterEntry[];
  steps: number;
  stepGoal: number;
}

// Keyed by YYYY-MM-DD
export type DailyActivityMap = Record<string, DailyActivityDay>;

export interface MedicalIdProfile {
  fullName: string;
  age: string;
  bloodGroup: string;
  villageOrAddress: string;
  allergies: string;
  chronicConditions: string;
  currentMedicationsNote: string;
  abhaOrHealthCardId: string;
  primaryDoctorName: string;
  primaryDoctorPhone: string;
  emergencyIceName: string;
  emergencyIceRelation: string;
  emergencyIcePhone: string;
}

export type EmergencyContactCategory = 'ambulance' | 'hospital' | 'doctor' | 'family' | 'helpline';

export interface EmergencyContact {
  id: string;
  name: string;
  category: EmergencyContactCategory;
  phone: string;
  locationNote: string;
  isDefault?: boolean;
}

const STORAGE_MEDS = 'sahayata_hub_swasthya_meds_v1';
const STORAGE_MED_LOGS = 'sahayata_hub_swasthya_med_logs_v1';
const STORAGE_ACTIVITY = 'sahayata_hub_swasthya_activity_v1';
const STORAGE_MEDICAL_ID = 'sahayata_hub_swasthya_medical_id_v1';
const STORAGE_CONTACTS = 'sahayata_hub_swasthya_contacts_v1';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRecentDateKeys(days = 7): string[] {
  const keys: string[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    keys.push(getLocalDateKey(dt));
  }
  return keys;
}

export function formatTime12Hour(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const DEFAULT_MEDICATIONS: MedicationItem[] = [
  {
    id: 'med-default-1',
    name: 'Amlodipine 5mg (BP)',
    dosage: '1 Tablet (5 mg)',
    instructions: 'After Breakfast',
    times: ['08:30'],
    pillsRemaining: 14,
    refillThreshold: 5,
    doseUnitsPerIntake: 1,
    active: true,
    notes: 'Check blood pressure weekly at PHC.',
  },
  {
    id: 'med-default-2',
    name: 'Metformin 500mg',
    dosage: '1 Tablet (500 mg)',
    instructions: 'After Meal',
    times: ['09:00', '20:30'],
    pillsRemaining: 4,
    refillThreshold: 6,
    doseUnitsPerIntake: 1,
    active: true,
    notes: 'Low stock example — refill before strip runs out.',
  },
  {
    id: 'med-default-3',
    name: 'Vitamin D3 + Calcium',
    dosage: '1 Tablet',
    instructions: 'After Lunch with Water',
    times: ['14:00'],
    pillsRemaining: 22,
    refillThreshold: 5,
    doseUnitsPerIntake: 1,
    active: true,
  },
];

export const DEFAULT_MEDICAL_ID: MedicalIdProfile = {
  fullName: '',
  age: '',
  bloodGroup: 'O+',
  villageOrAddress: '',
  allergies: 'None known',
  chronicConditions: 'None reported',
  currentMedicationsNote: 'See Medication Scheduler list',
  abhaOrHealthCardId: '',
  primaryDoctorName: '',
  primaryDoctorPhone: '',
  emergencyIceName: '',
  emergencyIceRelation: 'Family Member',
  emergencyIcePhone: '',
};

export const DEFAULT_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'em-108',
    name: '108 Free Emergency Ambulance (Odisha / National)',
    category: 'ambulance',
    phone: '108',
    locationNote: '24×7 Free Medical, Trauma & Fire Ambulance Dispatch',
    isDefault: true,
  },
  {
    id: 'em-102',
    name: '102 Janani Express (Maternal & Child Ambulance)',
    category: 'ambulance',
    phone: '102',
    locationNote: 'Free ambulance for pregnant women & infants to Govt. Hospitals',
    isDefault: true,
  },
  {
    id: 'em-104',
    name: '104 Odisha Health Helpline & Tele-Medicine',
    category: 'helpline',
    phone: '104',
    locationNote: '24×7 Medical Advice, Doctor Consultation & Blood Bank Info',
    isDefault: true,
  },
  {
    id: 'em-112',
    name: '112 National Emergency Response (ERSS)',
    category: 'helpline',
    phone: '112',
    locationNote: 'Unified Police, Ambulance & Disaster Emergency Response',
    isDefault: true,
  },
  {
    id: 'em-1098',
    name: '1098 Childline & 181 Women Helpline',
    category: 'helpline',
    phone: '1098',
    locationNote: 'Emergency child protection and distress support',
    isDefault: true,
  },
];

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadMedications(): MedicationItem[] {
  const data = safeReadJson<MedicationItem[] | null>(STORAGE_MEDS, null);
  return Array.isArray(data) ? data : DEFAULT_MEDICATIONS;
}

export function saveMedications(meds: MedicationItem[]): void {
  safeWriteJson(STORAGE_MEDS, meds);
}

export function loadMedLogs(): MedIntakeLogMap {
  return safeReadJson<MedIntakeLogMap>(STORAGE_MED_LOGS, {});
}

export function saveMedLogs(logs: MedIntakeLogMap): void {
  safeWriteJson(STORAGE_MED_LOGS, logs);
}

export function loadActivityMap(): DailyActivityMap {
  return safeReadJson<DailyActivityMap>(STORAGE_ACTIVITY, {});
}

export function saveActivityMap(map: DailyActivityMap): void {
  safeWriteJson(STORAGE_ACTIVITY, map);
}

export function createEmptyActivityDay(waterGoalMl = 2500, stepGoal = 6000): DailyActivityDay {
  return {
    waterMl: 0,
    waterGoalMl,
    waterEntries: [],
    steps: 0,
    stepGoal,
  };
}

export function loadMedicalId(): MedicalIdProfile {
  return {
    ...DEFAULT_MEDICAL_ID,
    ...safeReadJson<Partial<MedicalIdProfile>>(STORAGE_MEDICAL_ID, {}),
  };
}

export function saveMedicalId(profile: MedicalIdProfile): void {
  safeWriteJson(STORAGE_MEDICAL_ID, profile);
}

export function loadEmergencyContacts(): EmergencyContact[] {
  const data = safeReadJson<EmergencyContact[] | null>(STORAGE_CONTACTS, null);
  return Array.isArray(data) && data.length > 0 ? data : DEFAULT_EMERGENCY_CONTACTS;
}

export function saveEmergencyContacts(contacts: EmergencyContact[]): void {
  safeWriteJson(STORAGE_CONTACTS, contacts);
}

// ============================================================================
// OFFLINE WEB AUDIO API MEDICATION ALARM SYNTHESIZER
// ============================================================================

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a distinct, warm multi-chime medication alarm using Web Audio API (100% offline).
 */
export function playMedicationAlarmChime(cycles = 2): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  // Pleasant ascending medical chime notes: C5, E5, G5, C6
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const now = ctx.currentTime;

  for (let c = 0; c < cycles; c++) {
    const cycleOffset = c * 1.15;
    notes.forEach((freq, idx) => {
      const start = now + cycleOffset + idx * 0.16;
      const duration = idx === notes.length - 1 ? 0.48 : 0.24;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.24, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    });
  }
}

export function announceMedicationVoice(
  medName: string,
  dosage: string,
  instructions: string,
  lang: Language
): void {
  const msg =
    lang === 'or'
      ? `ଔଷଧ ଖାଇବାର ସମୟ ହୋଇଛି। ${medName}, ମାତ୍ରା ${dosage}। ${instructions}।`
      : `Medication reminder. Time to take ${medName}, dosage ${dosage}. ${instructions}.`;
  speakText(msg, lang);
}

export function triggerOfflineBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        tag: `swasthya-med-${title}`,
      });
    } catch {
      // Ignore notification errors inside sandboxed iframes
    }
  }
}
