// 100% Offline Calculation Engine for Smart Calculator Hub

/* -------------------------------------------------------------------------- */
/* 1. CONSTRUCTION ESTIMATOR                                                  */
/* -------------------------------------------------------------------------- */

export interface ConstructionInput {
  wallLengthFt: number;
  wallHeightFt: number;
  wallThicknessInch: 4.5 | 9;
  deductionAreaSqFt: number;
  mortarRatio: '1:4' | '1:5' | '1:6';
  includePlaster: boolean;
  floorAreaSqFt: number;
  tileWidthFt: number;
  tileLengthFt: number;
  tileWastagePct: number;
  brickRate: number;
  cementBagRate: number;
  sandCftRate: number;
  tileSqFtRate: number;
  laborSqFtRate: number;
}

export interface ConstructionEstimate {
  netWallAreaSqFt: number;
  brickVolumeCft: number;
  bricksCount: number;
  bricksWithWastage: number;
  cementBagsBrickwork: number;
  cementBagsPlaster: number;
  cementBagsFlooring: number;
  totalCementBags: number;
  sandCftBrickwork: number;
  sandCftPlaster: number;
  sandCftFlooring: number;
  totalSandCft: number;
  tilesCount: number;
  tilesWithWastage: number;
  tileBoxes: number;
  costs: {
    bricks: number;
    cement: number;
    sand: number;
    tiles: number;
    labor: number;
    total: number;
  };
}

export function calculateConstructionEstimate(input: ConstructionInput): ConstructionEstimate {
  const grossWallArea = Math.max(0, input.wallLengthFt * input.wallHeightFt);
  const netWallAreaSqFt = Math.max(0, grossWallArea - Math.max(0, input.deductionAreaSqFt));
  const thicknessFt = input.wallThicknessInch / 12;
  const brickVolumeCft = netWallAreaSqFt * thicknessFt;

  // Standard Indian modular brick with mortar: ~13.5 bricks per cft of masonry
  const bricksCount = Math.ceil(brickVolumeCft * 13.5);
  const bricksWithWastage = Math.ceil(bricksCount * 1.05);

  // Wet mortar is ~25% of brickwork volume; dry volume multiplier = 1.33
  const mortarDryCft = brickVolumeCft * 0.25 * 1.33;
  const ratioParts = input.mortarRatio === '1:4' ? 4 : input.mortarRatio === '1:5' ? 5 : 6;
  const totalParts = 1 + ratioParts;

  // 1 bag of 50 kg cement = 1.226 cft
  const cementCftBrickwork = mortarDryCft * (1 / totalParts);
  const cementBagsBrickwork = Math.ceil((cementCftBrickwork / 1.226) * 10) / 10;
  const sandCftBrickwork = Math.ceil(mortarDryCft * (ratioParts / totalParts) * 10) / 10;

  // Plaster on both sides (12mm = ~0.04 ft per side => 0.08 ft both sides, 1:5 mix, dry factor 1.33)
  let cementBagsPlaster = 0;
  let sandCftPlaster = 0;
  if (input.includePlaster && netWallAreaSqFt > 0) {
    const plasterDryCft = netWallAreaSqFt * 0.08 * 1.33;
    cementBagsPlaster = Math.ceil(((plasterDryCft * (1 / 6)) / 1.226) * 10) / 10;
    sandCftPlaster = Math.ceil(plasterDryCft * (5 / 6) * 10) / 10;
  }

  // Flooring tiles + 1 inch bedding mortar (1:6)
  const floorArea = Math.max(0, input.floorAreaSqFt);
  const singleTileArea = Math.max(0.25, input.tileWidthFt * input.tileLengthFt);
  const tilesCount = Math.ceil(floorArea / singleTileArea);
  const tilesWithWastage = Math.ceil(tilesCount * (1 + Math.max(0, input.tileWastagePct) / 100));
  const tilesPerBox = singleTileArea >= 7 ? 2 : singleTileArea >= 3.5 ? 4 : 8;
  const tileBoxes = Math.ceil(tilesWithWastage / tilesPerBox);

  const floorBeddingDryCft = floorArea * (1 / 12) * 1.33;
  const cementBagsFlooring =
    floorArea > 0 ? Math.ceil(((floorBeddingDryCft * (1 / 7)) / 1.226) * 10) / 10 : 0;
  const sandCftFlooring =
    floorArea > 0 ? Math.ceil(floorBeddingDryCft * (6 / 7) * 10) / 10 : 0;

  const totalCementBags = Math.ceil(cementBagsBrickwork + cementBagsPlaster + cementBagsFlooring);
  const totalSandCft = Math.ceil(sandCftBrickwork + sandCftPlaster + sandCftFlooring);

  const bricksCost = Math.round(bricksWithWastage * Math.max(0, input.brickRate));
  const cementCost = Math.round(totalCementBags * Math.max(0, input.cementBagRate));
  const sandCost = Math.round(totalSandCft * Math.max(0, input.sandCftRate));
  const tilesAreaWithWastage = floorArea * (1 + Math.max(0, input.tileWastagePct) / 100);
  const tilesCost = Math.round(tilesAreaWithWastage * Math.max(0, input.tileSqFtRate));
  const laborCost = Math.round((netWallAreaSqFt + floorArea) * Math.max(0, input.laborSqFtRate));
  const total = bricksCost + cementCost + sandCost + tilesCost + laborCost;

  return {
    netWallAreaSqFt: Math.round(netWallAreaSqFt * 10) / 10,
    brickVolumeCft: Math.round(brickVolumeCft * 10) / 10,
    bricksCount,
    bricksWithWastage,
    cementBagsBrickwork,
    cementBagsPlaster,
    cementBagsFlooring,
    totalCementBags,
    sandCftBrickwork,
    sandCftPlaster,
    sandCftFlooring,
    totalSandCft,
    tilesCount,
    tilesWithWastage,
    tileBoxes,
    costs: {
      bricks: bricksCost,
      cement: cementCost,
      sand: sandCost,
      tiles: tilesCost,
      labor: laborCost,
      total,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 2. FINANCE & TAX CALCULATORS                                               */
/* -------------------------------------------------------------------------- */

export type DepositType = 'fd' | 'rd';
export type CompoundingFreq = 1 | 2 | 4 | 12;

export interface DepositInput {
  type: DepositType;
  amount: number; // Principal for FD, Monthly installment for RD
  annualRatePct: number;
  years: number;
  months: number;
  compoundingPerYear: CompoundingFreq;
  seniorCitizenBonus: boolean;
}

export interface DepositYearlyRow {
  year: number;
  deposited: number;
  interest: number;
  balance: number;
}

export interface DepositResult {
  effectiveRatePct: number;
  totalMonths: number;
  totalInvested: number;
  totalInterest: number;
  maturityValue: number;
  effectiveAnnualYieldPct: number;
  schedule: DepositYearlyRow[];
}

export function calculateDepositROI(input: DepositInput): DepositResult {
  const effectiveRatePct = Math.max(0, input.annualRatePct + (input.seniorCitizenBonus ? 0.5 : 0));
  const r = effectiveRatePct / 100;
  const n = input.compoundingPerYear;
  const totalMonths = Math.max(1, Math.round(input.years * 12 + input.months));
  const totalYears = totalMonths / 12;
  const amount = Math.max(0, input.amount);

  const schedule: DepositYearlyRow[] = [];

  if (input.type === 'fd') {
    const maturityValue = amount * Math.pow(1 + r / n, n * totalYears);
    const totalInvested = amount;
    const totalInterest = Math.max(0, maturityValue - totalInvested);

    const wholeYears = Math.ceil(totalYears);
    for (let y = 1; y <= wholeYears; y++) {
      const t = Math.min(y, totalYears);
      const bal = amount * Math.pow(1 + r / n, n * t);
      schedule.push({
        year: y,
        deposited: Math.round(totalInvested),
        interest: Math.round(Math.max(0, bal - totalInvested)),
        balance: Math.round(bal),
      });
    }

    const effectiveAnnualYieldPct = (Math.pow(1 + r / n, n) - 1) * 100;

    return {
      effectiveRatePct,
      totalMonths,
      totalInvested: Math.round(totalInvested),
      totalInterest: Math.round(totalInterest),
      maturityValue: Math.round(maturityValue),
      effectiveAnnualYieldPct: Math.round(effectiveAnnualYieldPct * 100) / 100,
      schedule,
    };
  }

  // Recurring Deposit (RD) — standard Indian bank monthly deposit compounded at frequency n
  const calcRdBalance = (monthsCount: number): number => {
    let total = 0;
    for (let m = 0; m < monthsCount; m++) {
      const remainingYears = (monthsCount - m) / 12;
      total += amount * Math.pow(1 + r / n, n * remainingYears);
    }
    return total;
  };

  const totalInvested = amount * totalMonths;
  const maturityValue = calcRdBalance(totalMonths);
  const totalInterest = Math.max(0, maturityValue - totalInvested);

  const wholeYears = Math.ceil(totalMonths / 12);
  for (let y = 1; y <= wholeYears; y++) {
    const mCount = Math.min(y * 12, totalMonths);
    const dep = amount * mCount;
    const bal = calcRdBalance(mCount);
    schedule.push({
      year: y,
      deposited: Math.round(dep),
      interest: Math.round(Math.max(0, bal - dep)),
      balance: Math.round(bal),
    });
  }

  const effectiveAnnualYieldPct = (Math.pow(1 + r / n, n) - 1) * 100;

  return {
    effectiveRatePct,
    totalMonths,
    totalInvested: Math.round(totalInvested),
    totalInterest: Math.round(totalInterest),
    maturityValue: Math.round(maturityValue),
    effectiveAnnualYieldPct: Math.round(effectiveAnnualYieldPct * 100) / 100,
    schedule,
  };
}

export interface TaxInput {
  annualIncome: number;
  isSalaried: boolean;
  deduction80C: number; // max 1.5L in Old Regime
  deduction80D: number; // health insurance in Old Regime
  otherDeductions: number; // HRA / Home loan interest in Old Regime
  ageBracket: 'below60' | '60to80' | 'above80';
}

export interface TaxSlabBreakdown {
  slab: string;
  ratePct: number;
  taxableAmount: number;
  tax: number;
}

export interface TaxRegimeSummary {
  grossIncome: number;
  standardDeduction: number;
  otherDeductions: number;
  taxableIncome: number;
  baseTax: number;
  rebate87A: number;
  cess4Pct: number;
  totalTax: number;
  netAnnualIncome: number;
  monthlyTax: number;
  effectiveTaxRatePct: number;
  slabs: TaxSlabBreakdown[];
}

export interface IncomeTaxComparison {
  newRegime: TaxRegimeSummary;
  oldRegime: TaxRegimeSummary;
  recommended: 'new' | 'old' | 'equal';
  savingsAmount: number;
}

function computeProgressiveSlabs(
  taxableIncome: number,
  slabs: Array<{ label: string; min: number; max: number; rate: number }>
): { baseTax: number; breakdown: TaxSlabBreakdown[] } {
  let baseTax = 0;
  const breakdown: TaxSlabBreakdown[] = [];

  for (const s of slabs) {
    if (taxableIncome <= s.min) {
      breakdown.push({ slab: s.label, ratePct: s.rate * 100, taxableAmount: 0, tax: 0 });
      continue;
    }
    const upper = Math.min(taxableIncome, s.max);
    const amountInSlab = Math.max(0, upper - s.min);
    const slabTax = amountInSlab * s.rate;
    baseTax += slabTax;
    breakdown.push({
      slab: s.label,
      ratePct: s.rate * 100,
      taxableAmount: Math.round(amountInSlab),
      tax: Math.round(slabTax),
    });
  }

  return { baseTax, breakdown };
}

/**
 * India Income Tax Calculator — FY 2025-26 / AY 2026-27 (Prevailing Slabs)
 * New Regime: 0-4L 0%, 4-8L 5%, 8-12L 10%, 12-16L 15%, 16-20L 20%, 20-24L 25%, >24L 30%
 * Standard Deduction: ₹75,000 (Salaried), Sec 87A Rebate up to ₹12,00,000 taxable income (with marginal relief).
 * Old Regime: Age-based basic exemption (2.5L / 3L / 5L), ₹50,000 Std Ded + 80C/80D/HRA, Sec 87A up to ₹5L.
 */
export function calculateIncomeTax(input: TaxInput): IncomeTaxComparison {
  const gross = Math.max(0, input.annualIncome);

  // --- NEW TAX REGIME (FY 2025-26) ---
  const newStdDed = input.isSalaried ? Math.min(gross, 75000) : 0;
  const newTaxable = Math.max(0, gross - newStdDed);
  const newSlabsDef = [
    { label: '₹0 – ₹4,00,000', min: 0, max: 400000, rate: 0 },
    { label: '₹4,00,001 – ₹8,00,000', min: 400000, max: 800000, rate: 0.05 },
    { label: '₹8,00,001 – ₹12,00,000', min: 800000, max: 1200000, rate: 0.1 },
    { label: '₹12,00,001 – ₹16,00,000', min: 1200000, max: 1600000, rate: 0.15 },
    { label: '₹16,00,001 – ₹20,00,000', min: 1600000, max: 2000000, rate: 0.2 },
    { label: '₹20,00,001 – ₹24,00,000', min: 2000000, max: 2400000, rate: 0.25 },
    { label: 'Above ₹24,00,000', min: 2400000, max: Infinity, rate: 0.3 },
  ];

  const newCalc = computeProgressiveSlabs(newTaxable, newSlabsDef);
  let newRebate = 0;
  let newTaxAfterRebate = newCalc.baseTax;

  if (newTaxable <= 1200000) {
    newRebate = Math.min(newCalc.baseTax, 60000);
    newTaxAfterRebate = Math.max(0, newCalc.baseTax - newRebate);
  } else {
    // Marginal relief just above ₹12,00,000 taxable income
    const excessOver12L = newTaxable - 1200000;
    if (newTaxAfterRebate > excessOver12L) {
      newRebate = newTaxAfterRebate - excessOver12L;
      newTaxAfterRebate = excessOver12L;
    }
  }

  const newCess = newTaxAfterRebate * 0.04;
  const newTotalTax = Math.round(newTaxAfterRebate + newCess);

  const newRegime: TaxRegimeSummary = {
    grossIncome: Math.round(gross),
    standardDeduction: Math.round(newStdDed),
    otherDeductions: 0,
    taxableIncome: Math.round(newTaxable),
    baseTax: Math.round(newCalc.baseTax),
    rebate87A: Math.round(newRebate),
    cess4Pct: Math.round(newCess),
    totalTax: newTotalTax,
    netAnnualIncome: Math.max(0, Math.round(gross - newTotalTax)),
    monthlyTax: Math.round(newTotalTax / 12),
    effectiveTaxRatePct: gross > 0 ? Math.round((newTotalTax / gross) * 10000) / 100 : 0,
    slabs: newCalc.breakdown,
  };

  // --- OLD TAX REGIME ---
  const oldStdDed = input.isSalaried ? Math.min(gross, 50000) : 0;
  const capped80C = Math.min(Math.max(0, input.deduction80C), 150000);
  const capped80D = Math.min(Math.max(0, input.deduction80D), 100000);
  const otherDed = Math.max(0, input.otherDeductions);
  const totalOldOtherDed = capped80C + capped80D + otherDed;
  const oldTaxable = Math.max(0, gross - oldStdDed - totalOldOtherDed);

  const oldBasicExemption =
    input.ageBracket === 'above80' ? 500000 : input.ageBracket === '60to80' ? 300000 : 250000;

  const oldSlabsDef =
    oldBasicExemption === 500000
      ? [
          { label: '₹0 – ₹5,00,000', min: 0, max: 500000, rate: 0 },
          { label: '₹5,00,001 – ₹10,00,000', min: 500000, max: 1000000, rate: 0.2 },
          { label: 'Above ₹10,00,000', min: 1000000, max: Infinity, rate: 0.3 },
        ]
      : [
          {
            label: `₹0 – ₹${oldBasicExemption.toLocaleString('en-IN')}`,
            min: 0,
            max: oldBasicExemption,
            rate: 0,
          },
          {
            label: `₹${(oldBasicExemption + 1).toLocaleString('en-IN')} – ₹5,00,000`,
            min: oldBasicExemption,
            max: 500000,
            rate: 0.05,
          },
          { label: '₹5,00,001 – ₹10,00,000', min: 500000, max: 1000000, rate: 0.2 },
          { label: 'Above ₹10,00,000', min: 1000000, max: Infinity, rate: 0.3 },
        ];

  const oldCalc = computeProgressiveSlabs(oldTaxable, oldSlabsDef);
  const oldRebate = oldTaxable <= 500000 ? Math.min(oldCalc.baseTax, 12500) : 0;
  const oldTaxAfterRebate = Math.max(0, oldCalc.baseTax - oldRebate);
  const oldCess = oldTaxAfterRebate * 0.04;
  const oldTotalTax = Math.round(oldTaxAfterRebate + oldCess);

  const oldRegime: TaxRegimeSummary = {
    grossIncome: Math.round(gross),
    standardDeduction: Math.round(oldStdDed),
    otherDeductions: Math.round(totalOldOtherDed),
    taxableIncome: Math.round(oldTaxable),
    baseTax: Math.round(oldCalc.baseTax),
    rebate87A: Math.round(oldRebate),
    cess4Pct: Math.round(oldCess),
    totalTax: oldTotalTax,
    netAnnualIncome: Math.max(0, Math.round(gross - oldTotalTax)),
    monthlyTax: Math.round(oldTotalTax / 12),
    effectiveTaxRatePct: gross > 0 ? Math.round((oldTotalTax / gross) * 10000) / 100 : 0,
    slabs: oldCalc.breakdown,
  };

  const diff = oldTotalTax - newTotalTax;
  const recommended = diff > 0 ? 'new' : diff < 0 ? 'old' : 'equal';

  return {
    newRegime,
    oldRegime,
    recommended,
    savingsAmount: Math.abs(diff),
  };
}

/* -------------------------------------------------------------------------- */
/* 3. HEALTH & DAILY TOOLS (AGE, BMI, UNIT CONVERTERS)                        */
/* -------------------------------------------------------------------------- */

export interface AgeResult {
  valid: boolean;
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalMonths: number;
  nextBirthdayDays: number;
  bornWeekday: string;
}

export function calculateAge(dobIso: string, targetIso: string): AgeResult {
  const dob = new Date(dobIso + 'T00:00:00');
  const target = new Date(targetIso + 'T00:00:00');
  if (Number.isNaN(dob.getTime()) || Number.isNaN(target.getTime()) || dob > target) {
    return {
      valid: false,
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      totalWeeks: 0,
      totalMonths: 0,
      nextBirthdayDays: 0,
      bornWeekday: '',
    };
  }

  let years = target.getFullYear() - dob.getFullYear();
  let months = target.getMonth() - dob.getMonth();
  let days = target.getDate() - dob.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(target.getFullYear(), target.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const msPerDay = 86400000;
  const totalDays = Math.floor((target.getTime() - dob.getTime()) / msPerDay);
  const totalWeeks = Math.floor(totalDays / 7);
  const totalMonths = years * 12 + months;

  let nextBday = new Date(target.getFullYear(), dob.getMonth(), dob.getDate());
  if (nextBday < target) {
    nextBday = new Date(target.getFullYear() + 1, dob.getMonth(), dob.getDate());
  }
  const nextBirthdayDays = Math.round((nextBday.getTime() - target.getTime()) / msPerDay);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return {
    valid: true,
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    totalMonths,
    nextBirthdayDays,
    bornWeekday: weekdays[dob.getDay()],
  };
}

export interface BmiResult {
  bmi: number;
  category: 'underweight' | 'normal' | 'overweight' | 'obese';
  labelEn: string;
  labelOr: string;
  healthyMinKg: number;
  healthyMaxKg: number;
  adviceEn: string;
  adviceOr: string;
}

export function calculateBmi(weightKg: number, heightCm: number): BmiResult {
  const hM = Math.max(0.5, heightCm / 100);
  const bmi = Math.round((Math.max(1, weightKg) / (hM * hM)) * 10) / 10;
  const healthyMinKg = Math.round(18.5 * hM * hM * 10) / 10;
  const healthyMaxKg = Math.round(24.9 * hM * hM * 10) / 10;

  if (bmi < 18.5) {
    return {
      bmi,
      category: 'underweight',
      labelEn: 'Underweight',
      labelOr: 'କମ୍ ଓଜନ (Underweight)',
      healthyMinKg,
      healthyMaxKg,
      adviceEn: 'Include nutrient-dense foods like dal, milk, eggs, ragi, groundnuts, and seasonal fruits.',
      adviceOr: 'ଡାଲି, କ୍ଷୀର, ଅଣ୍ଡା, ମାଣ୍ଡିଆ, ଚିନାବାଦାମ ଓ ଋତୁକାଳୀନ ଫଳ ଭଳି ପୁଷ୍ଟିକର ଖାଦ୍ୟ ଅଧିକ ଖାଆନ୍ତୁ।',
    };
  }
  if (bmi < 25) {
    return {
      bmi,
      category: 'normal',
      labelEn: 'Healthy Weight',
      labelOr: 'ସୁସ୍ଥ ଓଜନ (Normal)',
      healthyMinKg,
      healthyMaxKg,
      adviceEn: 'Great balance! Maintain a balanced diet with daily 30-minute brisk walking or physical activity.',
      adviceOr: 'ଉତ୍ତମ ସନ୍ତୁଳନ! ସୁଷମ ଖାଦ୍ୟ ସହ ପ୍ରତିଦିନ ୩୦ ମିନିଟ୍ ଚାଲିବା ବା ବ୍ୟାୟାମ ଜାରି ରଖନ୍ତୁ।',
    };
  }
  if (bmi < 30) {
    return {
      bmi,
      category: 'overweight',
      labelEn: 'Overweight',
      labelOr: 'ଅଧିକ ଓଜନ (Overweight)',
      healthyMinKg,
      healthyMaxKg,
      adviceEn: 'Reduce fried foods and excess sugar, increase green vegetables & fiber, and walk 45 minutes daily.',
      adviceOr: 'ଛଣା ଖାଦ୍ୟ ଓ ଅତିରିକ୍ତ ଚିନି କମାନ୍ତୁ, ସବୁଜ ପନିପରିବା ବଢ଼ାନ୍ତୁ ଓ ପ୍ରତିଦିନ ୪୫ ମିନିଟ୍ ଚାଲନ୍ତୁ।',
    };
  }
  return {
    bmi,
    category: 'obese',
    labelEn: 'Obese',
    labelOr: 'ସ୍ଥୂଳତା (Obese)',
    healthyMinKg,
    healthyMaxKg,
    adviceEn: 'Consult a healthcare doctor for a guided nutrition and exercise plan and monitor blood pressure & sugar.',
    adviceOr: 'ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ଅନୁସାରେ ଖାଦ୍ୟ ଓ ବ୍ୟାୟାମ ଯୋଜନା କରନ୍ତୁ ଏବଂ ରକ୍ତଚାପ ଓ ସୁଗାର ନିୟମିତ ଯାଞ୍ଚ କରନ୍ତୁ।',
  };
}

export type UnitCategory = 'land' | 'mass' | 'currency';

export interface UnitDefinition {
  id: string;
  labelEn: string;
  labelOr: string;
  toBase: number; // Multiplier to base unit (sq.ft for land, kg for mass, INR for currency)
}

export const LAND_UNITS: UnitDefinition[] = [
  { id: 'decimal', labelEn: 'Decimal (Odisha)', labelOr: 'ଡିସିମିଲ୍ (Decimal)', toBase: 435.6 },
  { id: 'acre', labelEn: 'Acre', labelOr: 'ଏକର (Acre)', toBase: 43560 },
  { id: 'hectare', labelEn: 'Hectare', labelOr: 'ହେକ୍ଟର (Hectare)', toBase: 107639.104 },
  { id: 'sqft', labelEn: 'Square Feet (sq.ft)', labelOr: 'ବର୍ଗ ଫୁଟ (sq.ft)', toBase: 1 },
  { id: 'sqm', labelEn: 'Square Meter (sq.m)', labelOr: 'ବର୍ଗ ମିଟର (sq.m)', toBase: 10.76391 },
  { id: 'guntha', labelEn: 'Guntha', labelOr: 'ଗୁଣ୍ଠ (Guntha)', toBase: 1089 },
  { id: 'bigha', labelEn: 'Bigha (Standard)', labelOr: 'ବିଘା (Bigha)', toBase: 27225 },
];

export const MASS_UNITS: UnitDefinition[] = [
  { id: 'kg', labelEn: 'Kilogram (kg)', labelOr: 'କିଲୋଗ୍ରାମ (kg)', toBase: 1 },
  { id: 'g', labelEn: 'Gram (g)', labelOr: 'ଗ୍ରାମ (g)', toBase: 0.001 },
  { id: 'quintal', labelEn: 'Quintal (100 kg)', labelOr: 'କ୍ୱିଣ୍ଟାଲ୍ (100 kg)', toBase: 100 },
  { id: 'tonne', labelEn: 'Metric Tonne (1000 kg)', labelOr: 'ମେଟ୍ରିକ୍ ଟନ୍ (1000 kg)', toBase: 1000 },
  { id: 'lb', labelEn: 'Pound (lb)', labelOr: 'ପାଉଣ୍ଡ (lb)', toBase: 0.45359237 },
  { id: 'oz', labelEn: 'Ounce (oz)', labelOr: 'ଆଉନ୍ସ (oz)', toBase: 0.0283495 },
];

export const DEFAULT_CURRENCY_UNITS: UnitDefinition[] = [
  { id: 'INR', labelEn: 'Indian Rupee (INR ₹)', labelOr: 'ଭାରତୀୟ ଟଙ୍କା (INR ₹)', toBase: 1 },
  { id: 'USD', labelEn: 'US Dollar (USD $)', labelOr: 'ଆମେରିକୀୟ ଡଲାର (USD $)', toBase: 86.5 },
  { id: 'EUR', labelEn: 'Euro (EUR €)', labelOr: 'ୟୁରୋ (EUR €)', toBase: 93.2 },
  { id: 'GBP', labelEn: 'British Pound (GBP £)', labelOr: 'ବ୍ରିଟିଶ୍ ପାଉଣ୍ଡ (GBP £)', toBase: 109.4 },
  { id: 'AED', labelEn: 'UAE Dirham (AED)', labelOr: 'ୟୁଏଇ ଦିରହାମ (AED)', toBase: 23.55 },
  { id: 'AUD', labelEn: 'Australian Dollar (AUD)', labelOr: 'ଅଷ୍ଟ୍ରେଲିଆ ଡଲାର (AUD)', toBase: 54.8 },
  { id: 'JPY', labelEn: 'Japanese Yen (JPY ¥)', labelOr: 'ଜାପାନୀ ୟେନ୍ (JPY ¥)', toBase: 0.58 },
];

export function convertUnitValue(
  value: number,
  fromId: string,
  toId: string,
  units: UnitDefinition[]
): number {
  const from = units.find((u) => u.id === fromId);
  const to = units.find((u) => u.id === toId);
  if (!from || !to || !Number.isFinite(value)) return 0;
  const baseValue = value * from.toBase;
  return baseValue / to.toBase;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
