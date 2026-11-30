export type CropType =
  | 'paddy'
  | 'wheat'
  | 'maize'
  | 'groundnut'
  | 'pulses'
  | 'vegetables'
  | 'sugarcane';

export type AreaUnit = 'acres' | 'hectares';

export interface SoilInputs {
  crop: CropType;
  area: number;
  unit: AreaUnit;
  nitrogen: number; // kg/ha
  phosphorus: number; // kg/ha
  potassium: number; // kg/ha
  ph: number;
  organicCarbon: number; // %
}

export interface FertilizerCalculation {
  areaInHectares: number;
  areaInAcres: number;
  nStatus: 'low' | 'medium' | 'high';
  pStatus: 'low' | 'medium' | 'high';
  kStatus: 'low' | 'medium' | 'high';
  phStatus: 'acidic' | 'neutral' | 'alkaline';
  recommendedNPerHa: number;
  recommendedPPerHa: number;
  recommendedKPerHa: number;
  ureaKg: number;
  ureaBags: number;
  dapKg: number;
  dapBags: number;
  mopKg: number;
  mopBags: number;
  zincKg: number;
  zincPacks: number;
  limeNeededKg: number;
}

export const CROP_OPTIONS: Array<{
  id: CropType;
  labelEn: string;
  labelOr: string;
  baseNPK: [number, number, number]; // Standard ICAR/OUAT recommended kg/ha (N, P2O5, K2O)
  baseZincPerHa: number; // kg/ha of ZnSO4 (21%)
}> = [
  { id: 'paddy', labelEn: 'Paddy / Rice', labelOr: 'ଧାନ (Paddy)', baseNPK: [80, 40, 40], baseZincPerHa: 25 },
  { id: 'wheat', labelEn: 'Wheat', labelOr: 'ଗହମ (Wheat)', baseNPK: [120, 60, 40], baseZincPerHa: 20 },
  { id: 'maize', labelEn: 'Maize / Corn', labelOr: 'ମକା (Maize)', baseNPK: [120, 60, 40], baseZincPerHa: 25 },
  { id: 'groundnut', labelEn: 'Groundnut', labelOr: 'ଚିନାବାଦାମ (Groundnut)', baseNPK: [20, 40, 40], baseZincPerHa: 15 },
  { id: 'pulses', labelEn: 'Green Gram / Pulses', labelOr: 'ମୁଗ / ଡାଲି (Pulses)', baseNPK: [20, 40, 20], baseZincPerHa: 15 },
  { id: 'vegetables', labelEn: 'Vegetables (Brinjal/Tomato)', labelOr: 'ପନିପରିବା (Vegetables)', baseNPK: [125, 60, 60], baseZincPerHa: 20 },
  { id: 'sugarcane', labelEn: 'Sugarcane', labelOr: 'ଆଖୁ (Sugarcane)', baseNPK: [250, 100, 60], baseZincPerHa: 25 },
];

// Standard Indian Soil Health Card thresholds (kg/ha)
function classifyNutrient(value: number, lowMax: number, highMin: number): 'low' | 'medium' | 'high' {
  if (value < lowMax) return 'low';
  if (value > highMin) return 'high';
  return 'medium';
}

function getAdjustmentFactor(status: 'low' | 'medium' | 'high'): number {
  if (status === 'low') return 1.25; // +25% recommended when soil is deficient
  if (status === 'high') return 0.75; // -25% recommended when soil is rich
  return 1.0;
}

export function calculateFertilizerPlan(input: SoilInputs): FertilizerCalculation {
  const cropSpec = CROP_OPTIONS.find((c) => c.id === input.crop) ?? CROP_OPTIONS[0];
  const safeArea = Math.max(0.05, Number(input.area) || 1);
  const areaInHectares = input.unit === 'hectares' ? safeArea : safeArea / 2.47105;
  const areaInAcres = input.unit === 'acres' ? safeArea : safeArea * 2.47105;

  // ICAR Soil Health Card standards:
  // Available N: Low < 280, Medium 280–560, High > 560 kg/ha
  // Available P: Low < 10, Medium 10–25, High > 25 kg/ha
  // Available K: Low < 108, Medium 108–280, High > 280 kg/ha
  const nStatus = classifyNutrient(input.nitrogen, 280, 560);
  const pStatus = classifyNutrient(input.phosphorus, 10, 25);
  const kStatus = classifyNutrient(input.potassium, 108, 280);
  const phStatus: 'acidic' | 'neutral' | 'alkaline' =
    input.ph < 6.0 ? 'acidic' : input.ph > 7.8 ? 'alkaline' : 'neutral';

  const [baseN, baseP, baseK] = cropSpec.baseNPK;
  const recommendedNPerHa = Math.round(baseN * getAdjustmentFactor(nStatus));
  const recommendedPPerHa = Math.round(baseP * getAdjustmentFactor(pStatus));
  const recommendedKPerHa = Math.round(baseK * getAdjustmentFactor(kStatus));

  const targetN = recommendedNPerHa * areaInHectares;
  const targetP = recommendedPPerHa * areaInHectares;
  const targetK = recommendedKPerHa * areaInHectares;

  // Step 1: Meet P2O5 requirement using DAP (46% P2O5, 18% N)
  const dapKg = targetP / 0.46;
  const nSuppliedByDap = dapKg * 0.18;

  // Step 2: Meet remaining N using Urea (46% N)
  const remainingN = Math.max(0, targetN - nSuppliedByDap);
  const ureaKg = remainingN / 0.46;

  // Step 3: Meet K2O requirement using MOP (60% K2O)
  const mopKg = targetK / 0.6;

  // Step 4: Zinc Sulphate (21% Zn) - standard OUAT Odisha paddy/crop dose
  const zincFactor = input.organicCarbon < 0.5 ? 1.15 : 1.0;
  const zincKg = cropSpec.baseZincPerHa * zincFactor * areaInHectares;

  // Optional lime suggestion for strongly acidic Odisha soils (pH < 5.8)
  const limeNeededKg = input.ph < 5.8 ? Math.round(500 * areaInHectares) : 0;

  const round1 = (val: number) => Math.round(val * 10) / 10;

  return {
    areaInHectares: Math.round(areaInHectares * 100) / 100,
    areaInAcres: Math.round(areaInAcres * 100) / 100,
    nStatus,
    pStatus,
    kStatus,
    phStatus,
    recommendedNPerHa,
    recommendedPPerHa,
    recommendedKPerHa,
    ureaKg: round1(ureaKg),
    ureaBags: round1(ureaKg / 50),
    dapKg: round1(dapKg),
    dapBags: round1(dapKg / 50),
    mopKg: round1(mopKg),
    mopBags: round1(mopKg / 50),
    zincKg: round1(zincKg),
    zincPacks: round1(zincKg / 5),
    limeNeededKg,
  };
}
