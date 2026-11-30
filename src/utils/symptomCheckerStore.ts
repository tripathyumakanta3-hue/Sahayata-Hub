export type SymptomSeverity = 'mild' | 'moderate' | 'severe';

export type SymptomDurationId =
  | 'under_24h'
  | '1_3_days'
  | '4_7_days'
  | '1_2_weeks'
  | 'over_2_weeks';

export type SymptomAgeGroup = 'child' | 'adult' | 'senior';

export type CareLevel =
  | 'SELF_CARE_EDUCATION'
  | 'CLINIC_VISIT_ADVISED'
  | 'URGENT_CARE_NOW';

export type SymptomCategory =
  | 'general'
  | 'respiratory'
  | 'digestive'
  | 'head_body'
  | 'skin';

export interface SymptomOption {
  id: string;
  category: SymptomCategory;
  en: string;
  or: string;
}

export interface RedFlagOption {
  id: string;
  en: string;
  or: string;
}

export interface SymptomEducationTopic {
  topic: string;
  explanation: string;
}

export interface SymptomGuidanceResult {
  careLevel: CareLevel;
  careHeadline: string;
  careSummary: string;
  recommendedFacilityType: string;
  educationalContext: SymptomEducationTopic[];
  homeComfortTips: string[];
  whenToVisitClinic: string[];
  questionsForDoctor: string[];
  spokenSummary: string;
}

export interface SymptomLogEntry {
  id: string;
  loggedAt: string;
  symptoms: string[];
  durationId: SymptomDurationId;
  durationLabel: string;
  severity: SymptomSeverity;
  severityScore: number;
  ageGroup: SymptomAgeGroup;
  redFlags: string[];
  additionalNotes: string;
  includedChronicContext: boolean;
  result: SymptomGuidanceResult;
}

const SYMPTOM_LOGS_KEY = 'sahayata_swasthya_symptom_logs_v1';

export const SYMPTOM_CATALOG: SymptomOption[] = [
  // General & Fever
  { id: 'fever', category: 'general', en: 'Fever or chills', or: 'ଜ୍ୱର କିମ୍ବା ଶୀତ ଲାଗିବା' },
  { id: 'fatigue', category: 'general', en: 'Fatigue / weakness', or: 'ଦୁର୍ବଳତା / କ୍ଳାନ୍ତି' },
  { id: 'body_ache', category: 'general', en: 'Body ache', or: 'ଦେହ ହାତ ଦରଜ' },
  { id: 'loss_appetite', category: 'general', en: 'Loss of appetite', or: 'ଭୋକ ନ ଲାଗିବା' },
  { id: 'sweating', category: 'general', en: 'Excessive sweating', or: 'ଅତ୍ୟଧିକ ଝାଳ ବୋହିବା' },

  // Respiratory & Throat
  { id: 'cough', category: 'respiratory', en: 'Dry or wet cough', or: 'ଶୁଖିଲା କିମ୍ବା କଫ କାଶ' },
  { id: 'sore_throat', category: 'respiratory', en: 'Sore throat', or: 'ଗଳା ଦରଜ / ଖସଖସ' },
  { id: 'runny_nose', category: 'respiratory', en: 'Runny or blocked nose', or: 'ଥଣ୍ଡା / ନାକ ବନ୍ଦ' },
  { id: 'mild_wheeze', category: 'respiratory', en: 'Mild chest congestion', or: 'ଛାତିରେ ହାଲୁକା କଫ ଜମିବା' },

  // Digestive & Stomach
  { id: 'stomach_pain', category: 'digestive', en: 'Abdominal discomfort', or: 'ପେଟ ଯନ୍ତ୍ରଣା' },
  { id: 'acidity', category: 'digestive', en: 'Acidity / heartburn', or: 'ଏସିଡିଟି / ଛାତି ଜଳାପୋଡ଼ା' },
  { id: 'nausea', category: 'digestive', en: 'Nausea or vomiting', or: 'ବାନ୍ତି ଲାଗିବା / ବାନ୍ତି' },
  { id: 'loose_stools', category: 'digestive', en: 'Loose stools / diarrhea', or: 'ପତଳା ଝାଡ଼ା' },

  // Head & Body
  { id: 'headache', category: 'head_body', en: 'Headache', or: 'ମୁଣ୍ଡବିନ୍ଧା' },
  { id: 'dizziness', category: 'head_body', en: 'Mild dizziness', or: 'ମୁଣ୍ଡ ବୁଲାଇବା' },
  { id: 'joint_pain', category: 'head_body', en: 'Joint or knee pain', or: 'ଗଣ୍ଠି କିମ୍ବା ଆଣ୍ଠୁ ଦରଜ' },
  { id: 'back_pain', category: 'head_body', en: 'Lower back pain', or: 'ଅଣ୍ଟା ଯନ୍ତ୍ରଣା' },
  { id: 'eye_irritation', category: 'head_body', en: 'Red or watery eyes', or: 'ଆଖି ଲାଲ କିମ୍ବା ପାଣି ବୋହିବା' },

  // Skin
  { id: 'skin_rash', category: 'skin', en: 'Skin rash or redness', or: 'ଚର୍ମରେ ଲାଲ ଦାଗ / କୁଣ୍ଡିଆ' },
  { id: 'itching', category: 'skin', en: 'Persistent itching', or: 'ଅତ୍ୟଧିକ କୁଣ୍ଡାଇ ହେବା' },
  { id: 'minor_swelling', category: 'skin', en: 'Localized mild swelling', or: 'ହାଲୁକା ଫୁଲା' },
];

export const RED_FLAG_SIGNS: RedFlagOption[] = [
  {
    id: 'chest_pain',
    en: 'Chest pain, tightness, or pressure',
    or: 'ଛାତିରେ ଯନ୍ତ୍ରଣା କିମ୍ବା ଚାପ ଅନୁଭବ',
  },
  {
    id: 'breathing_trouble',
    en: 'Severe difficulty breathing or gasping',
    or: 'ନିଶ୍ୱାସ ନେବାରେ ଗୁରୁତର କଷ୍ଟ',
  },
  {
    id: 'neuro_sudden',
    en: 'Sudden weakness, confusion, or slurred speech',
    or: 'ହଠାତ୍ ଅଙ୍ଗ ଦୁର୍ବଳତା, କଥା ଜଡ଼ାଇବା କିମ୍ବା ବେହୋସ',
  },
  {
    id: 'high_fever_seizure',
    en: 'Very high fever (>103°F / 39.4°C) or seizures',
    or: 'ଅତ୍ୟଧିକ ଜ୍ୱର (>103°F) କିମ୍ବା ବାତ ମାରିବା',
  },
  {
    id: 'bleeding',
    en: 'Uncontrolled bleeding or blood in vomit/stool',
    or: 'ଅନିୟନ୍ତ୍ରିତ ରକ୍ତସ୍ରାବ କିମ୍ବା ବାନ୍ତି/ଝାଡ଼ାରେ ରକ୍ତ',
  },
  {
    id: 'dehydration_faint',
    en: 'Fainting, severe dehydration, or inability to keep fluids down',
    or: 'ବେହୋସ ହେବା କିମ୍ବା ପାଣି ପିଇ ନ ପାରିବା',
  },
];

export const DURATION_OPTIONS: Array<{
  id: SymptomDurationId;
  en: string;
  or: string;
}> = [
  { id: 'under_24h', en: 'Less than 24 hours', or: '୨୪ ଘଣ୍ଟାରୁ କମ୍' },
  { id: '1_3_days', en: '1 – 3 days', or: '୧ – ୩ ଦିନ' },
  { id: '4_7_days', en: '4 – 7 days', or: '୪ – ୭ ଦିନ' },
  { id: '1_2_weeks', en: '1 – 2 weeks', or: '୧ – ୨ ସପ୍ତାହ' },
  { id: 'over_2_weeks', en: 'More than 2 weeks', or: '୨ ସପ୍ତାହରୁ ଅଧିକ' },
];

export function loadSymptomLogs(): SymptomLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SYMPTOM_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SymptomLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveSymptomLogs(logs: SymptomLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYMPTOM_LOGS_KEY, JSON.stringify(logs.slice(0, 40)));
  } catch {
    // Ignore storage quota issues gracefully
  }
}
