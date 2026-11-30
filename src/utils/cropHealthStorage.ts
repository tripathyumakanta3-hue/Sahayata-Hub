import type { CropType } from './fertilizer';

export type HealthSeverity = 'healthy' | 'low' | 'moderate' | 'high';
export type LogStatus = 'active' | 'treated' | 'recovered';

export interface FarmPlot {
  id: string;
  name: string;
  areaAcres: number;
  crop: CropType;
  createdAt: number;
}

export interface DiseaseLogEntry {
  id: string;
  plotId: string;
  date: string; // YYYY-MM-DD
  crop: CropType;
  diseaseName: string;
  severity: HealthSeverity;
  status: LogStatus;
  treatmentUsed: string;
  notes: string;
  confidencePercent?: number;
  source: 'ai_scan' | 'manual';
  createdAt: number;
}

export interface RecurringPattern {
  key: string;
  plotId: string;
  plotName: string;
  diseaseName: string;
  occurrences: number;
  dates: string[]; // chronological oldest -> newest
  avgIntervalDays: number | null;
  latestSeverity: HealthSeverity;
  adviceEn: string;
  adviceOr: string;
}

export interface CropHealthStore {
  plots: FarmPlot[];
  logs: DiseaseLogEntry[];
}

const STORAGE_KEY = 'sahayata_hub_crop_health_monitor_v1';

function daysAgoKey(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return daysAgoKey(0);
}

export function daysBetweenIso(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const tA = Date.UTC(ay, (am || 1) - 1, ad || 1);
  const tB = Date.UTC(by, (bm || 1) - 1, bd || 1);
  return Math.abs(Math.round((tB - tA) / (1000 * 60 * 60 * 24)));
}

export function getDefaultCropHealthStore(): CropHealthStore {
  const now = Date.now();
  const plots: FarmPlot[] = [
    {
      id: 'plot-north',
      name: 'North Lowland Plot (Plot A)',
      areaAcres: 2.5,
      crop: 'paddy',
      createdAt: now - 1000 * 60 * 60 * 24 * 120,
    },
    {
      id: 'plot-canal',
      name: 'Canal-Side Plot (Plot B)',
      areaAcres: 1.8,
      crop: 'paddy',
      createdAt: now - 1000 * 60 * 60 * 24 * 110,
    },
    {
      id: 'plot-veg',
      name: 'Homestead Vegetable Patch (Plot C)',
      areaAcres: 0.5,
      crop: 'vegetables',
      createdAt: now - 1000 * 60 * 60 * 24 * 90,
    },
  ];

  const logs: DiseaseLogEntry[] = [
    {
      id: 'log-1',
      plotId: 'plot-north',
      date: daysAgoKey(68),
      crop: 'paddy',
      diseaseName: 'Rice Blast (Leaf Blast)',
      severity: 'moderate',
      status: 'recovered',
      treatmentUsed: 'Tricyclazole 75% WP (0.6 g/L) evening spray',
      notes: 'Appeared after 3 continuous cloudy humid days during tillering stage.',
      confidencePercent: 92,
      source: 'ai_scan',
      createdAt: now - 68000,
    },
    {
      id: 'log-2',
      plotId: 'plot-canal',
      date: daysAgoKey(49),
      crop: 'paddy',
      diseaseName: 'Brown Spot',
      severity: 'low',
      status: 'recovered',
      treatmentUsed: 'Mancozeb 75% WP (2 g/L) + Potash top-dressing',
      notes: 'Small oval brown spots near field bunds; cleared after potash balance.',
      confidencePercent: 88,
      source: 'ai_scan',
      createdAt: now - 49000,
    },
    {
      id: 'log-3',
      plotId: 'plot-north',
      date: daysAgoKey(34),
      crop: 'paddy',
      diseaseName: 'Healthy Crop Check',
      severity: 'healthy',
      status: 'recovered',
      treatmentUsed: 'Neem oil preventive spray (3 ml/L)',
      notes: 'New leaves green and lesion-free following recovery.',
      confidencePercent: 95,
      source: 'manual',
      createdAt: now - 34000,
    },
    {
      id: 'log-4',
      plotId: 'plot-veg',
      date: daysAgoKey(22),
      crop: 'vegetables',
      diseaseName: 'Early Blight',
      severity: 'moderate',
      status: 'treated',
      treatmentUsed: 'Copper Oxychloride (2.5 g/L) + removed lower leaves',
      notes: 'Concentric dark rings noticed on lower brinjal/tomato leaves.',
      confidencePercent: 89,
      source: 'ai_scan',
      createdAt: now - 22000,
    },
    {
      id: 'log-5',
      plotId: 'plot-north',
      date: daysAgoKey(9),
      crop: 'paddy',
      diseaseName: 'Rice Blast (Leaf Blast)',
      severity: 'high',
      status: 'active',
      treatmentUsed: 'Paused Urea top-dressing; scheduled Tricyclazole 75% WP spray',
      notes: 'Spindle-shaped gray spots returned after heavy morning dew and nitrogen dose.',
      confidencePercent: 94,
      source: 'ai_scan',
      createdAt: now - 9000,
    },
    {
      id: 'log-6',
      plotId: 'plot-canal',
      date: daysAgoKey(4),
      crop: 'paddy',
      diseaseName: 'Healthy Crop Check',
      severity: 'healthy',
      status: 'recovered',
      treatmentUsed: 'Balanced NPK & clean bunds',
      notes: 'Panicle emergence healthy with zero leaf blight.',
      source: 'manual',
      createdAt: now - 4000,
    },
  ];

  return { plots, logs };
}

export function loadCropHealthStore(): CropHealthStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const defaults = getDefaultCropHealthStore();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as CropHealthStore;
    if (parsed && Array.isArray(parsed.plots) && Array.isArray(parsed.logs)) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return getDefaultCropHealthStore();
}

export function saveCropHealthStore(store: CropHealthStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function inferSeverityFromText(severityText: string, isHealthy: boolean): HealthSeverity {
  if (isHealthy) return 'healthy';
  const lower = severityText.toLowerCase();
  if (lower.includes('high') || lower.includes('severe') || lower.includes('ଅଧିକ') || lower.includes('ଗୁରୁତର')) {
    return 'high';
  }
  if (lower.includes('low') || lower.includes('mild') || lower.includes('କମ୍') || lower.includes('ସାମାନ୍ୟ')) {
    return 'low';
  }
  return 'moderate';
}

function normalizeDiseaseKey(name: string): string {
  const lower = name.trim().toLowerCase();
  if (lower.includes('blast') || lower.includes('ବ୍ଲାଷ୍ଟ')) return 'rice blast';
  if (lower.includes('brown spot') || lower.includes('ବାଦାମୀ ଦାଗ')) return 'brown spot';
  if (lower.includes('bacterial leaf blight') || lower.includes('ପତ୍ର ପୋଡ଼ା')) return 'bacterial leaf blight';
  if (lower.includes('sheath blight') || lower.includes('କାଣ୍ଡ ପଚା')) return 'sheath blight';
  if (lower.includes('early blight')) return 'early blight';
  return lower.replace(/\s+/g, ' ');
}

function getPatternAdvice(normKey: string): { en: string; or: string } {
  if (normKey.includes('blast')) {
    return {
      en: 'Recurring Rice Blast on this plot suggests high humidity or excess nitrogen. Switch to blast-tolerant seeds (Swarna Sub-1 / Lalat), treat seeds with Carbendazim before sowing, and split Urea into 3 smaller doses.',
      or: 'ଏହି ଜମିରେ ବାରମ୍ବାର ଧାନ ବ୍ଲାଷ୍ଟ ରୋଗ ଦେଖାଯିବା ଅଧିକ ଆର୍ଦ୍ରତା କିମ୍ବା ଅଧିକ ୟୁରିଆର ସଙ୍କେତ। ଆଗାମୀ ଋତୁରେ ରୋଗ-ପ୍ରତିରୋଧୀ ବିହନ (ସ୍ୱର୍ଣ୍ଣ ସବ୍-୧ / ଲଲାଟ), ବିହନ ବିଶୋଧନ ଏବଂ ୩ ଭାଗରେ ୟୁରିଆ ବ୍ୟବହାର କରନ୍ତୁ।',
    };
  }
  if (normKey.includes('brown spot')) {
    return {
      en: 'Repeated Brown Spot is often linked to potassium or zinc deficiency in the soil. Test soil NPK & Zinc in the Soil Calculator and improve field drainage.',
      or: 'ବାରମ୍ବାର ବାଦାମୀ ଦାଗ ରୋଗ ମାଟିରେ ପଟାସ୍ ଓ ଜିଙ୍କ୍ ଅଭାବରୁ ହୋଇଥାଏ। ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡ ପରୀକ୍ଷା କରି ସନ୍ତୁଳିତ ସାର ଓ ଜିଙ୍କ୍ ପ୍ରୟୋଗ କରନ୍ତୁ।',
    };
  }
  if (normKey.includes('blight')) {
    return {
      en: 'Recurring Blight indicates lingering infected crop residue or waterlogging. Clear infected straw after harvest, avoid flood irrigation across plots, and rotate crops next season.',
      or: 'ବାରମ୍ବାର ପତ୍ର ପୋଡ଼ା / ବ୍ଲାଇଟ୍ ରୋଗ ଜମିରେ ଜଳବନ୍ଦୀ କିମ୍ବା ପୁରୁଣା ରୋଗାକ୍ରାନ୍ତ ନଡ଼ାରୁ ବ୍ୟାପେ। ଜଳ ନିଷ୍କାସନ ସୁଧାରନ୍ତୁ ଓ ଫସଲ ପର୍ଯ୍ୟାୟ (Crop Rotation) କରନ୍ତୁ।',
    };
  }
  return {
    en: 'This disease has appeared repeatedly on the same plot. Clean plant debris after harvest, apply preventive bio-fungicide (Pseudomonas / Trichoderma), and rotate crops next season.',
    or: 'ଏହି ରୋଗ ସମାନ ଜମିରେ ବାରମ୍ବାର ଦେଖାଯାଉଛି। ଅମଳ ପରେ ରୋଗାକ୍ରାନ୍ତ ଅବଶେଷ ସଫା କରନ୍ତୁ, ଜୈବିକ ପ୍ରତିଷେଧକ (Trichoderma / Pseudomonas) ବ୍ୟବହାର କରନ୍ତୁ ଓ ଫସଲ ବଦଳାନ୍ତୁ।',
  };
}

/**
 * Analyzes chronological plot logs to identify recurring diseases (2+ outbreaks on the same plot)
 * and compute average recurrence intervals.
 */
export function analyzeRecurringPatterns(
  logs: DiseaseLogEntry[],
  plots: FarmPlot[]
): RecurringPattern[] {
  const plotMap = new Map(plots.map((p) => [p.id, p]));
  const grouped = new Map<string, DiseaseLogEntry[]>();

  for (const log of logs) {
    if (log.severity === 'healthy') continue;
    const norm = normalizeDiseaseKey(log.diseaseName);
    if (!norm || norm.includes('healthy') || norm.includes('ସୁସ୍ଥ')) continue;
    const key = `${log.plotId}::${norm}`;
    const list = grouped.get(key) ?? [];
    list.push(log);
    grouped.set(key, list);
  }

  const patterns: RecurringPattern[] = [];

  for (const [key, entries] of grouped.entries()) {
    if (entries.length < 2) continue;
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const dates = sorted.map((e) => e.date);
    let intervalSum = 0;
    for (let i = 1; i < dates.length; i++) {
      intervalSum += daysBetweenIso(dates[i - 1], dates[i]);
    }
    const avgIntervalDays =
      dates.length > 1 ? Math.round(intervalSum / (dates.length - 1)) : null;

    const latest = sorted[sorted.length - 1];
    const plotName = plotMap.get(latest.plotId)?.name ?? latest.plotId;
    const norm = key.split('::')[1] ?? '';
    const advice = getPatternAdvice(norm);

    patterns.push({
      key,
      plotId: latest.plotId,
      plotName,
      diseaseName: latest.diseaseName,
      occurrences: sorted.length,
      dates,
      avgIntervalDays,
      latestSeverity: latest.severity,
      adviceEn: advice.en,
      adviceOr: advice.or,
    });
  }

  return patterns.sort((a, b) => b.occurrences - a.occurrences);
}
