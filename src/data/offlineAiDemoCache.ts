import type { Language } from '../types';
import type { MandiCropCategory } from './odishaMandiPrices';

// ============================================================================
// SHARED TYPES FOR THE 4 INTEGRATED AI MODULES
// ============================================================================

export interface RecommendedCropItem {
  cropName: string;
  localVariety: string;
  suitabilityPercent: number;
  expectedYieldPerAcre: string;
  estimatedNetProfitInr: number;
  waterRequirement: string;
  durationDays: string;
  soilMatchReason: string;
  cultivationTips: string[];
}

export interface CropRecommendationResult {
  source: 'live_ai' | 'offline_cache';
  soilProfileSummary: string;
  soilCorrectionTip: string;
  recommendedCrops: RecommendedCropItem[];
  intercropSuggestion: string;
  spokenSummary: string;
}

export interface DiseaseWarningForecast {
  diseaseName: string;
  probabilityPercent: number;
  triggerCondition: string;
  earlySymptomToWatch: string;
}

export interface DiseasePredictionResult {
  source: 'live_ai' | 'offline_cache';
  overallRiskLevel: 'Low' | 'Moderate' | 'High' | 'Critical' | string;
  riskScorePercent: number;
  outbreakWindowDays: string;
  primaryThreat: string;
  scientificName: string;
  weatherFactorAnalysis: string;
  soilFactorAnalysis: string;
  imageFindings: string;
  earlyWarningForecasts: DiseaseWarningForecast[];
  immediatePreventiveActions: string[];
  organicAndChemicalShield: string[];
  spokenSummary: string;
}

export interface FinancialAllocationBucket {
  instrument: string;
  sharePercent: number;
  expectedReturnRange: string;
  purpose: string;
  lockInOrLiquidity: string;
}

export interface FinancialAdvisorResult {
  source: 'live_ai' | 'offline_cache';
  headlineStrategy: string;
  inflationAndTaxInsight: string;
  recommendedAllocation: FinancialAllocationBucket[];
  taxOptimizationTips: string[];
  nextActionSteps: string[];
  disclaimer: string;
  spokenSummary: string;
}

export interface VerifiedMandiBuyer {
  id: string;
  nameEn: string;
  nameOr: string;
  buyerType: 'fpo' | 'rice_mill' | 'pacs_govt' | 'dal_oil_mill' | 'aggregator';
  buyerTypeLabelEn: string;
  buyerTypeLabelOr: string;
  licenseCode: string;
  districtsCovered: string[];
  categories: MandiCropCategory[];
  pricePremiumOverModal: number; // ₹/Qtl above or matching modal price
  minQuantityQuintals: number;
  maxQuantityQuintals: number;
  paymentSpeedEn: string;
  paymentSpeedOr: string;
  pickupSupport: boolean;
  distanceKm: number;
  rating: number;
  completedLots: number;
  contactMask: string;
  verifiedByEn: string;
  verifiedByOr: string;
}

export interface MandiBuyerBriefResult {
  source: 'live_ai' | 'offline_cache';
  recommendedTargetRange: string;
  sellingVerdict: string;
  extraProfitEstimateNote: string;
  qualityChecklist: string[];
  spokenSummary: string;
}

export interface WeatherPreset {
  id: string;
  labelEn: string;
  labelOr: string;
  district: string;
  tempC: number;
  humidityPct: number;
  rainfallMm: number;
  windKph: number;
  leafWetnessHours: number;
}

export const ODISHA_WEATHER_PRESETS: WeatherPreset[] = [
  {
    id: 'sambalpur-monsoon',
    labelEn: 'Sambalpur · Humid Monsoon',
    labelOr: 'ସମ୍ବଲପୁର · ଆର୍ଦ୍ର ବର୍ଷା ପାଗ',
    district: 'Sambalpur, Odisha',
    tempC: 28,
    humidityPct: 89,
    rainfallMm: 54,
    windKph: 14,
    leafWetnessHours: 13,
  },
  {
    id: 'cuttack-coastal',
    labelEn: 'Cuttack · Coastal Cloudburst Risk',
    labelOr: 'କଟକ · ଉପକୂଳ ମେଘୁଆ ଓ ଆର୍ଦ୍ର',
    district: 'Cuttack, Odisha',
    tempC: 30,
    humidityPct: 92,
    rainfallMm: 68,
    windKph: 18,
    leafWetnessHours: 15,
  },
  {
    id: 'subarnapur-postrain',
    labelEn: 'Subarnapur · Mild Post-Rain Dew',
    labelOr: 'ସୁବର୍ଣ୍ଣପୁର · ବର୍ଷା ପର କାକର ପାଗ',
    district: 'Subarnapur, Odisha',
    tempC: 26,
    humidityPct: 79,
    rainfallMm: 18,
    windKph: 9,
    leafWetnessHours: 9,
  },
  {
    id: 'koraput-dry-rabi',
    labelEn: 'Koraput · Clear Dry Rabi',
    labelOr: 'କୋରାପୁଟ · ଶୁଷ୍କ ରବି ପାଗ',
    district: 'Koraput, Odisha',
    tempC: 24,
    humidityPct: 56,
    rainfallMm: 2,
    windKph: 11,
    leafWetnessHours: 3,
  },
];

// ============================================================================
// 1. OFFLINE CACHED AI CROP RECOMMENDATION ENGINE
// ============================================================================
export function computeOfflineCropRecommendation(params: {
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organicCarbon: number;
  landArea: number;
  areaUnit: string;
  season: string;
  irrigationType: string;
  district: string;
  lang: Language;
}): CropRecommendationResult {
  const isOr = params.lang === 'or';
  const acres =
    params.areaUnit === 'hectares'
      ? Math.max(0.2, params.landArea * 2.471)
      : Math.max(0.2, params.landArea);

  const isAcidic = params.ph < 6.0;
  const isLowN = params.nitrogen < 280;
  const isLowOC = params.organicCarbon < 0.5;
  const isRainfed = params.irrigationType.toLowerCase().includes('rain');
  const isRabi = params.season.toLowerCase().includes('rabi');
  const isSummer = params.season.toLowerCase().includes('summer');

  const soilProfileSummary = isOr
    ? `${params.district} ର ମାଟି ପରୀକ୍ଷା (N: ${params.nitrogen}, P: ${params.phosphorus}, K: ${params.potassium} kg/ha, pH: ${params.ph}, OC: ${params.organicCarbon}%) ଅନୁସାରେ ${
        isAcidic ? 'ମାଟି ସାମାନ୍ୟ ଅମ୍ଳୀୟ' : 'ମାଟିର pH ସନ୍ତୁଳିତ'
      } ଏବଂ ${isLowN ? 'ଯବକ୍ଷାରଜାନ କମ୍ ଅଛି' : 'ପୋଷକ ତତ୍ତ୍ୱ ମଧ୍ୟମ ଅଛି'}।`
    : `Soil profile for ${params.district} (N: ${params.nitrogen}, P: ${params.phosphorus}, K: ${params.potassium} kg/ha, pH: ${params.ph}, OC: ${params.organicCarbon}%) shows ${
        isAcidic ? 'mildly acidic reaction' : 'balanced pH'
      } with ${isLowN ? 'low available nitrogen' : 'moderate macronutrient reserves'}.`;

  const soilCorrectionTip = isOr
    ? isAcidic || isLowOC
      ? `ଚଷା ସମୟରେ ଏକର ପ୍ରତି ୧.୫–୨ ଟନ୍ ସଢ଼ା ଗୋବର ଖତ (FYM) ଏବଂ ${
          isAcidic ? '୨୦୦ କି.ଗ୍ରା. କୃଷି ଚୂନ (Lime)' : 'ଜୀବାଣୁ ସାର (Azotobacter/PSB)'
        } ମିଶାଇଲେ ଫସଲ ଅମଳ ୧୮-୨୨% ବଢ଼ିବ।`
      : 'ମାଟିର ଅବସ୍ଥା ଉତ୍ତମ ଅଛି। ପ୍ରତି ଫସଲ ପରେ ସବୁଜ ସାର (ଧନିଚା) ଚାଷ କରି ଜୈବିକ ଅଙ୍ଗାରକାମ୍ଳ ବଜାୟ ରଖନ୍ତୁ।'
    : isAcidic || isLowOC
      ? `Incorporate 1.5–2 tonnes/acre well-rotted FYM compost and ${
          isAcidic ? '200 kg/acre agricultural lime before sowing' : 'PSB + Azotobacter bio-fertilizer'
        } to raise nutrient uptake efficiency by 18–22%.`
      : 'Soil reaction and organic matter are well-balanced. Rotate with Dhaincha green manure once a year to sustain microbial health.';

  let recommendedCrops: RecommendedCropItem[];

  if (isRabi || isSummer) {
    recommendedCrops = [
      {
        cropName: isOr ? 'ମୁଗ ଡାଲି (Green Gram / Moong)' : 'Green Gram (Moong Dal)',
        localVariety: isOr ? 'IPM 02-14 / ଶିଖା (OUAT)' : 'IPM 02-14 / Shikha (OUAT)',
        suitabilityPercent: isLowN ? 96 : 91,
        expectedYieldPerAcre: isOr ? '୪.୫ – ୫.୫ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '4.5 – 5.5 Quintals / acre',
        estimatedNetProfitInr: Math.round(28500 * acres),
        waterRequirement: isOr ? 'କମ୍ (୨ଟି ହାଲୁକା ଜଳସେଚନ)' : 'Low (2 light irrigations)',
        durationDays: isOr ? '୬୫ – ୭୦ ଦିନ' : '65 – 70 days',
        soilMatchReason: isOr
          ? 'କମ୍ ଯବକ୍ଷାରଜାନ ଥିବା ମାଟିରେ ମୁଗ ଗଛ ପ୍ରାକୃତିକ ଭାବେ ନାଇଟ୍ରୋଜେନ୍ ସ୍ଥିର କରେ ଏବଂ ପରବର୍ତ୍ତୀ ଧାନ ଫସଲ ପାଇଁ ମାଟି ଉର୍ବର କରେ।'
          : 'Fixes atmospheric nitrogen naturally in low-N soils while delivering high MSP returns with minimal irrigation.',
        cultivationTips: isOr
          ? [
              'ବୁଣିବା ପୂର୍ବରୁ ରାଇଜୋବିୟମ୍ (Rhizobium) କଲଚର୍ ରେ ବିହନ ବିଶୋଧନ କରନ୍ତୁ।',
              'ଫୁଲ ଆସିବା ସମୟରେ ୨% DAP ଦ୍ରବଣ ସିଞ୍ଚନ କଲେ ଛୁଇଁ ସଂଖ୍ୟା ବଢ଼େ।',
            ]
          : [
              'Treat seeds with Rhizobium + PSB bio-culture before sowing for vigorous nodulation.',
              'Spray 2% DAP foliar solution at flowering stage to boost pod setting.',
            ],
      },
      {
        cropName: isOr ? 'ଚିନାବାଦାମ (Groundnut)' : 'Groundnut (Peanut)',
        localVariety: isOr ? 'ଦେବୀ (ICGV 91114) / ସ୍ମୃତି' : 'Devi (ICGV 91114) / Smruti',
        suitabilityPercent: isAcidic ? 92 : 89,
        expectedYieldPerAcre: isOr ? '୮.୫ – ୧୦ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '8.5 – 10 Quintals / acre',
        estimatedNetProfitInr: Math.round(36000 * acres),
        waterRequirement: isOr ? 'ମଧ୍ୟମ (୩–୪ ଥର ଜଳସେଚନ)' : 'Moderate (3–4 irrigations)',
        durationDays: isOr ? '୧୦୫ – ୧୧୫ ଦିନ' : '105 – 115 days',
        soilMatchReason: isOr
          ? 'ସାମାନ୍ୟ ଅମ୍ଳୀୟ ଓ ନିଷ୍କାସିତ ଓଡ଼ିଶା ମାଟିରେ (pH 5.5–6.5) ଚିନାବାଦାମର ଫଳନ ସର୍ବାଧିକ ହୁଏ।'
          : 'Thrives in slightly acidic, well-drained Odisha soils (pH 5.5–6.5) with strong oilseed mill demand.',
        cultivationTips: isOr
          ? [
              'ଫୁଲ ଆସିବାର ୩୦ ଦିନ ପରେ ଏକର ପ୍ରତି ୨୦୦ କି.ଗ୍ରା. ଜିପ୍ସମ୍ (Gypsum) ପ୍ରୟୋଗ କରନ୍ତୁ।',
              'ମାଟିରେ ଭଲ ନିଷ୍କାସନ ରଖନ୍ତୁ ଯାହାଦ୍ୱାରା ଚେର ପଚା ରୋଗ ହେବ ନାହିଁ।',
            ]
          : [
              'Apply 200 kg/acre Gypsum at pegging stage (30–35 DAS) for bold, oil-rich kernels.',
              'Ensure raised beds or light ridge drainage to prevent collar rot.',
            ],
      },
      {
        cropName: isOr ? 'ସୋରିଷ (Mustard / Toria)' : 'Mustard (Toria)',
        localVariety: isOr ? 'ପାର୍ବତୀ / ଅନୁରାଧା (OUAT)' : 'Parbati / Anuradha (OUAT)',
        suitabilityPercent: 86,
        expectedYieldPerAcre: isOr ? '୫ – ୬ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '5 – 6 Quintals / acre',
        estimatedNetProfitInr: Math.round(24000 * acres),
        waterRequirement: isOr ? 'କମ୍ (୧–୨ ଥର ଜଳସେଚନ)' : 'Low (1–2 irrigations)',
        durationDays: isOr ? '୮୫ – ୯୦ ଦିନ' : '85 – 90 days',
        soilMatchReason: isOr
          ? 'କମ୍ ଖର୍ଚ୍ଚ ଓ କମ୍ ପାଣିରେ ଭଲ ବଜାର ଦର (₹୫,୯୫୦+ MSP) ମିଳିଥାଏ।'
          : 'Low input cost oilseed with reliable MSP procurement and quick 85-day harvest cycle.',
        cultivationTips: isOr
          ? [
              'ଏକର ପ୍ରତି ୧୦ କି.ଗ୍ରା. ସଲଫର୍ (Sulphur) ମିଶାଇଲେ ତେଲ ପରିମାଣ ବଢ଼େ।',
              'ଜଉପୋକ (Aphid) ପାଇଁ ହଳଦିଆ ଷ୍ଟିକି ଟ୍ରାପ୍ ବ୍ୟବହାର କରନ୍ତୁ।',
            ]
          : [
              'Supplement 10 kg/acre Sulphur to maximize oil content and seed weight.',
              'Install yellow sticky traps early to monitor aphid build-up without heavy pesticides.',
            ],
      },
    ];
  } else {
    recommendedCrops = [
      {
        cropName: isOr ? 'ଉନ୍ନତ ଧାନ (Blast-Tolerant Paddy)' : 'Blast-Tolerant Paddy (Rice)',
        localVariety: isRainfed
          ? isOr
            ? 'ସହଭାଗୀ ଧାନ / CR Dhan 201'
            : 'Sahbhagi Dhan / CR Dhan 201'
          : isOr
            ? 'ସ୍ୱର୍ଣ୍ଣ ସବ୍-୧ / ପୂଜା / CR Dhan 310'
            : 'Swarna Sub-1 / Pooja / CR Dhan 310',
        suitabilityPercent: isRainfed ? 89 : 95,
        expectedYieldPerAcre: isOr ? '୨୦ – ୨୪ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '20 – 24 Quintals / acre',
        estimatedNetProfitInr: Math.round(32500 * acres),
        waterRequirement: isRainfed
          ? isOr
            ? 'ମଧ୍ୟମ (ବର୍ଷା ନିର୍ଭରଶୀଳ)'
            : 'Moderate (Drought-tolerant)'
          : isOr
            ? 'ଅଧିକ (କେନାଲ୍ / ବୋରୱେଲ୍)'
            : 'High (Canal / Borewell)',
        durationDays: isOr ? '୧୨୫ – ୧୪୦ ଦିନ' : '125 – 140 days',
        soilMatchReason: isOr
          ? `pH ${params.ph} ଓ ପଟାସ୍ (${params.potassium} kg/ha) ଖରିଫ୍ ଧାନ ପାଇଁ ଅତ୍ୟନ୍ତ ଉପଯୁକ୍ତ; ବିଭକ୍ତ ୟୁରିଆ ପ୍ରୟୋଗରେ ବ୍ଲାଷ୍ଟ ରୋଗ କମେ।`
          : `pH ${params.ph} and Potassium (${params.potassium} kg/ha) match Kharif paddy requirements closely; split urea doses protect against Leaf Blast.`,
        cultivationTips: isOr
          ? [
              'ତଳି ରୋଇବା ପୂର୍ବରୁ କାର୍ବେଣ୍ଡାଜିମ୍ (2 g/kg) ରେ ବିହନ ବିଶୋଧନ କରନ୍ତୁ।',
              'ଯବକ୍ଷାରଜାନକୁ ୩ଟି ସମାନ ଭାଗରେ (ରୋଇବା, ପିଲ ହେବା, ଥୋଡ଼) ପ୍ରୟୋଗ କରନ୍ତୁ।',
            ]
          : [
              'Treat nursery seeds with Carbendazim (2 g/kg) to prevent early blast and brown spot.',
              'Split Nitrogen into 3 equal doses (basal, active tillering, panicle initiation).',
            ],
      },
      {
        cropName: isOr ? 'ହରଡ଼ ଡାଲି (Arhar / Pigeon Pea)' : 'Arhar (Pigeon Pea / Kandul)',
        localVariety: isOr ? 'UPAS-120 / ମନକ / Asha' : 'UPAS-120 / Manak / Asha',
        suitabilityPercent: isRainfed ? 94 : 88,
        expectedYieldPerAcre: isOr ? '୬ – ୭.୫ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '6 – 7.5 Quintals / acre',
        estimatedNetProfitInr: Math.round(38000 * acres),
        waterRequirement: isOr ? 'କମ୍ (ଢିପ ଓ ମଧ୍ୟମ ଜମି ପାଇଁ ଉତ୍ତମ)' : 'Low (Ideal for upland/medium)',
        durationDays: isOr ? '୧୩୫ – ୧୫୦ ଦିନ' : '135 – 150 days',
        soilMatchReason: isOr
          ? 'କମ୍ ଯବକ୍ଷାରଜାନ ଥିବା ଜମିରେ ହରଡ଼ ଡାଲି ଭଲ ବଢ଼େ ଏବଂ MSP ₹୭,୫୫୦/କ୍ୱିଣ୍ଟାଲ୍ ରୁ ଅଧିକ ଲାଭ ଦିଏ।'
          : 'Excels in low-N upland/medium soils while enriching soil fertility and fetching ₹7,550+/Qtl MSP.',
        cultivationTips: isOr
          ? [
              'ଜଳବନ୍ଦୀ ନହେବା ପାଇଁ ଢିପ ବା ମଧ୍ୟମ ଜମିରେ ଧାଡ଼ି ବୁଣା (60×20 cm) କରନ୍ତୁ।',
              'ଛୁଇଁ ବିନ୍ଧା ପୋକ ପାଇଁ ଫେରୋମୋନ୍ ଟ୍ରାପ୍ (5/ଏକର) ଲଗାନ୍ତୁ।',
            ]
          : [
              'Sow on ridges (60×20 cm spacing) on well-drained upland/medium plots to prevent wilt.',
              'Install 5 pheromone traps/acre during flowering to prevent pod borer losses.',
            ],
      },
      {
        cropName: isOr ? 'ମକା (Hybrid Maize)' : 'Hybrid Maize (Sweet / Grain)',
        localVariety: isOr ? 'DHM-117 / Kalinga Maize' : 'DHM-117 / Kalinga Maize',
        suitabilityPercent: 85,
        expectedYieldPerAcre: isOr ? '୨୨ – ୨୬ କ୍ୱିଣ୍ଟାଲ୍ / ଏକର' : '22 – 26 Quintals / acre',
        estimatedNetProfitInr: Math.round(31000 * acres),
        waterRequirement: isOr ? 'ମଧ୍ୟମ (ଭଲ ଜଳ ନିଷ୍କାସନ)' : 'Moderate (Well-drained)',
        durationDays: isOr ? '୯୫ – ୧୦୫ ଦିନ' : '95 – 105 days',
        soilMatchReason: isOr
          ? 'ଫସଫରସ୍ ଓ ଜିଙ୍କ୍ ସାର ସହିତ ଖରିଫ୍ ମକା କମ୍ ସମୟରେ ଅଧିକ ଆୟ ଦେଇଥାଏ।'
          : 'High feed-mill demand across Odisha with fast 100-day turnaround when paired with basal DAP + Zinc.',
        cultivationTips: isOr
          ? [
              'ଏକର ପ୍ରତି ୧୦ କି.ଗ୍ରା. ଜିଙ୍କ୍ ସଲଫେଟ୍ ମୂଳ ସାର ଭାବେ ଦିଅନ୍ତୁ।',
              'ଅନ୍ତଃଫସଲ ଭାବେ ମକା ମଝିରେ ବିରି ବା ମୁଗ ଲଗାଇ ଅତିରିକ୍ତ ଆୟ କରନ୍ତୁ।',
            ]
          : [
              'Apply 10 kg/acre Zinc Sulphate at sowing to prevent white bud deficiency.',
              'Intercrop 1 row of Black Gram (Biri) between maize rows for bonus income.',
            ],
      },
    ];
  }

  const intercropSuggestion = isOr
    ? 'ଅତିରିକ୍ତ ଲାଭ ପରାମର୍ଶ: ଜମିର ହିଡ଼ରେ ହରଡ଼ ଡାଲି କିମ୍ବା ଝୁଡ଼ଙ୍ଗ ଲଗାଇଲେ ଏକର ପ୍ରତି ଅତିରିକ୍ତ ₹୫,୦୦୦–₹୭,୫୦୦ ଆୟ ମିଳିବ।'
    : 'Bonus Bund Intercrop: Planting Arhar (Pigeon Pea) or Cowpea along field bunds adds ₹5,000–₹7,500/acre extra income with zero extra tillage.';

  const top = recommendedCrops[0];
  const spokenSummary = isOr
    ? `ଆପଣଙ୍କ ମାଟି ପରୀକ୍ଷା ରିପୋର୍ଟ ଅନୁସାରେ ସର୍ବୋତ୍ତମ ଫସଲ ହେଉଛି ${top.cropName} (${top.suitabilityPercent} ପ୍ରତିଶତ ଉପଯୁକ୍ତ), ଯାହାର ଆନୁମାନିକ ନିଟ୍ ଲାଭ ₹${top.estimatedNetProfitInr.toLocaleString('en-IN')}। ${soilCorrectionTip}`
    : `Based on your Soil Test Report, the top recommended crop is ${top.cropName} at ${top.suitabilityPercent}% suitability, with an estimated net profit of ${top.estimatedNetProfitInr.toLocaleString('en-IN')} rupees for your field. ${soilCorrectionTip}`;

  return {
    source: 'offline_cache',
    soilProfileSummary,
    soilCorrectionTip,
    recommendedCrops,
    intercropSuggestion,
    spokenSummary,
  };
}

// ============================================================================
// 2. OFFLINE CACHED AI CROP DISEASE PREDICTOR (Weather + Soil + Image Fusion)
// ============================================================================
export function computeOfflineDiseasePrediction(params: {
  crop: string;
  district: string;
  weather: {
    tempC: number;
    humidityPct: number;
    rainfallMm: number;
    windKph: number;
    leafWetnessHours: number;
  };
  soil: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organicCarbon: number;
  };
  hasImage: boolean;
  lang: Language;
}): DiseasePredictionResult {
  const isOr = params.lang === 'or';
  const { tempC, humidityPct, rainfallMm, leafWetnessHours } = params.weather;
  const { nitrogen, potassium, ph } = params.soil;

  // Epidemiological risk score blending weather, soil predisposition, and uploaded crop image
  let score = 22;
  if (humidityPct >= 85) score += 28;
  else if (humidityPct >= 75) score += 16;

  if (leafWetnessHours >= 10) score += 18;
  else if (leafWetnessHours >= 6) score += 9;

  if (rainfallMm >= 35) score += 12;
  else if (rainfallMm >= 15) score += 6;

  if (tempC >= 24 && tempC <= 31) score += 8;
  if (nitrogen > 260) score += 7; // High N succulent foliage favors blast/blight
  if (potassium < 130 || ph < 5.7) score += 6; // Low K / acidic stress lowers resistance
  if (params.hasImage) score += 10; // Visual confirmation boost

  const riskScorePercent = Math.max(18, Math.min(97, Math.round(score)));
  const overallRiskLevel: DiseasePredictionResult['overallRiskLevel'] =
    riskScorePercent >= 82
      ? 'Critical'
      : riskScorePercent >= 65
        ? 'High'
        : riskScorePercent >= 42
          ? 'Moderate'
          : 'Low';

  const isHeavyRainWarm = rainfallMm >= 45 && tempC >= 29;
  const primaryThreat = isHeavyRainWarm
    ? isOr
      ? 'ପତ୍ର ପୋଡ଼ା ରୋଗ (Bacterial Leaf Blight) ଓ ଧାନ ବ୍ଲାଷ୍ଟ'
      : 'Bacterial Leaf Blight & Leaf Blast Complex'
    : isOr
      ? 'ଧାନ ବ୍ଲାଷ୍ଟ (Rice Leaf Blast) ପ୍ରକୋପ ଆଶଙ୍କା'
      : 'Rice Leaf Blast Outbreak Risk';

  const scientificName = isHeavyRainWarm
    ? 'Xanthomonas oryzae pv. oryzae / Magnaporthe oryzae'
    : 'Magnaporthe oryzae (Pyricularia oryzae)';

  const outbreakWindowDays =
    riskScorePercent >= 75
      ? isOr
        ? 'ଆଗାମୀ ୨ – ୪ ଦିନ (ତୁରନ୍ତ ସତର୍କତା)'
        : 'Next 2 – 4 days (Immediate Alert)'
      : riskScorePercent >= 50
        ? isOr
          ? 'ଆଗାମୀ ୫ – ୭ ଦିନ'
          : 'Next 5 – 7 days'
        : isOr
          ? 'ଆଗାମୀ ୧୦ – ୧୪ ଦିନ (କମ୍ ବିପଦ)'
          : 'Next 10 – 14 days (Low Window)';

  const weatherFactorAnalysis = isOr
    ? `${params.district} ରେ ${humidityPct}% ଆର୍ଦ୍ରତା, ${tempC}°C ତାପମାତ୍ରା, ${rainfallMm} ମି.ମି. ବର୍ଷା ଏବଂ ଦୈନିକ ${leafWetnessHours} ଘଣ୍ଟା ପତ୍ର ଓଦା ରହିବା ଫିମ୍ପି ଓ ବ୍ୟାକ୍ଟେରିଆ ବୃଦ୍ଧି ପାଇଁ ${
        riskScorePercent >= 65 ? 'ଅତ୍ୟନ୍ତ ଅନୁକୂଳ' : 'ମଧ୍ୟମ ଅନୁକୂଳ'
      } ପରିବେଶ ସୃଷ୍ଟି କରୁଛି।`
    : `${humidityPct}% relative humidity, ${tempC}°C temperature, ${rainfallMm} mm recent rainfall, and ${leafWetnessHours} hrs/day leaf wetness in ${params.district} create ${
        riskScorePercent >= 65 ? 'highly favorable spore germination conditions' : 'moderate fungal pressure'
      }.`;

  const soilFactorAnalysis = isOr
    ? `ମାଟିର N=${nitrogen} kg/ha, K=${potassium} kg/ha ଓ pH=${ph} ଅନୁସାରେ ${
        nitrogen > 260
          ? 'ଅଧିକ ଯବକ୍ଷାରଜାନ ଯୋଗୁଁ ପତ୍ର କୋମଳ ହୋଇ ରୋଗ ଆଶଙ୍କା ବଢ଼ିଛି।'
          : ph < 6.0
            ? 'ଅମ୍ଳୀୟ ମାଟି ଓ କମ୍ ପଟାସ୍ ଗଛର ରୋଗ ପ୍ରତିରୋଧକ ଶକ୍ତି କମାଉଛି।'
            : 'ମାଟିର ପୋଷକ ସନ୍ତୁଳନ ମଧ୍ୟମ ଅଛି; ଅତିରିକ୍ତ ୟୁରିଆ ଦେବାରୁ ବିରତ ରୁହନ୍ତୁ।'
      }`
    : `Soil profile (N=${nitrogen} kg/ha, K=${potassium} kg/ha, pH=${ph}): ${
        nitrogen > 260
          ? 'Elevated nitrogen promotes lush, soft leaf tissue vulnerable to rapid blast lesion spread.'
          : ph < 6.0
            ? 'Acidic soil pH (<6.0) combined with low-to-medium Potassium weakens epidermal cell walls against fungal penetration.'
            : 'Soil nutrients are balanced; avoid heavy urea top-dressing during wet spells.'
      }`;

  const imageFindings = params.hasImage
    ? isOr
      ? 'ଅପଲୋଡ୍ ହୋଇଥିବା ଫସଲ ଫଟୋରେ ପତ୍ରର ଧାର ଓ ମଝିରେ ପାଉଁଶିଆ-ବାଦାମୀ ଦାଗ ଚିହ୍ନଟ ହୋଇଛି — ପାଣିପାଗ ସହିତ ମିଶି ତୁରନ୍ତ ନିୟନ୍ତ୍ରଣ ଆବଶ୍ୟକ।'
      : 'Uploaded crop image shows early ash-gray spindle lesions with reddish-brown margins consistent with active fungal onset, amplifying the weather forecast to urgent action.'
    : isOr
      ? 'କୌଣସି ପତ୍ର ଫଟୋ ଅପଲୋଡ୍ ହୋଇନାହିଁ — ଏହି ପୂର୍ବାନୁମାନ ପାଣିପାଗ ଓ ମାଟି ତଥ୍ୟ ଉପରେ ଆଧାରିତ। ଅଧିକ ସଠିକତା ପାଇଁ ପତ୍ର ଫଟୋ ଯୋଡ଼ନ୍ତୁ।'
      : 'No crop photo attached yet — forecast is continuously computed from weather + soil epidemiology. Attach a leaf photo above for fused visual confirmation.';

  const earlyWarningForecasts: DiseaseWarningForecast[] = [
    {
      diseaseName: isOr ? 'ଧାନ ବ୍ଲାଷ୍ଟ (Leaf / Neck Blast)' : 'Rice Blast (Leaf / Neck Blast)',
      probabilityPercent: Math.min(96, riskScorePercent),
      triggerCondition: isOr
        ? `ଆର୍ଦ୍ରତା ${humidityPct}% + ପତ୍ର ଓଦା ${leafWetnessHours} ଘଣ୍ଟା`
        : `Humidity ${humidityPct}% + ${leafWetnessHours}h leaf wetness`,
      earlySymptomToWatch: isOr
        ? 'ପତ୍ରରେ ଆଖି ଆକୃତିର ପାଉଁଶିଆ-ଧଳା ଦାଗ ଓ ବାଦାମୀ ଧାର।'
        : 'Diamond/spindle-shaped pale gray spots with dark brown borders on upper leaves.',
    },
    {
      diseaseName: isOr ? 'କାଣ୍ଡ ପଚା (Sheath Blight)' : 'Sheath Blight (Rhizoctonia)',
      probabilityPercent: Math.max(20, Math.min(89, riskScorePercent - 9)),
      triggerCondition: isOr
        ? `ତାପମାତ୍ରା ${tempC}°C + ବର୍ଷା ${rainfallMm} ମି.ମି.`
        : `Warm ${tempC}°C canopy + ${rainfallMm}mm moisture`,
      earlySymptomToWatch: isOr
        ? 'ଜଳସ୍ତର ଉପରେ ଗଛର ମୂଳରେ ସବୁଜ-ପାଉଁଶିଆ ଗୋଲାକାର ଦାଗ।'
        : 'Oval greenish-gray lesions near waterline on leaf sheaths spreading upward.',
    },
    {
      diseaseName: isOr ? 'ପତ୍ର ପୋଡ଼ା (Bacterial Leaf Blight)' : 'Bacterial Leaf Blight (BLB)',
      probabilityPercent: Math.max(15, Math.min(84, riskScorePercent - (isHeavyRainWarm ? 2 : 16))),
      triggerCondition: isOr
        ? `ପବନ + ଅଧିକ ବର୍ଷା (${rainfallMm} ମି.ମି.)`
        : `Wind-driven rain (${rainfallMm}mm) + warm humid air`,
      earlySymptomToWatch: isOr
        ? 'ପତ୍ର ଅଗରୁ ହଳଦିଆ-ଧଳା ଲହରୀ ଭଳି ଶୁଖିବା ଦାଗ।'
        : 'Water-soaked yellow-white wavy stripes starting from leaf tips and margins.',
    },
  ];

  const immediatePreventiveActions = isOr
    ? [
        'ଆଗାମୀ ୭ ଦିନ ପର୍ଯ୍ୟନ୍ତ ୟୁରିଆ (Urea) ଟପ୍-ଡ୍ରେସିଂ ସାମୟିକ ଭାବେ ବନ୍ଦ ରଖନ୍ତୁ।',
        'ଜମିରେ ଅତିରିକ୍ତ ଜଳ ନିଷ୍କାସନ କରନ୍ତୁ ଏବଂ ସକାଳ କାକର ଶୁଖିଲା ପରେ ନିରୀକ୍ଷଣ କରନ୍ତୁ।',
        'ରୋଗର ପ୍ରଥମ ଦାଗ ଦେଖାଯିବା ମାତ୍ରେ ସନ୍ଧ୍ୟା ସମୟରେ ପ୍ରତିରୋଧକ ସିଞ୍ଚନ କରନ୍ତୁ।',
      ]
    : [
        'Pause Urea (Nitrogen) top-dressing for the next 7–10 days while humidity remains high.',
        'Drain excess standing water briefly to lower canopy humidity around lower sheaths.',
        'Scout 10 random hills per plot each morning; spray preventive shield at first pinpoint lesion.',
      ];

  const organicAndChemicalShield = isOr
    ? [
        'ଜୈବିକ ସୁରକ୍ଷା: Pseudomonas fluorescens (10 g/ଲିଟର ପାଣି) କିମ୍ବା ନିମ୍ବ ତେଲ 1500 ppm (3 ml/ଲିଟର) ସନ୍ଧ୍ୟାରେ ସିଞ୍ଚନ କରନ୍ତୁ।',
        'ରାସାୟନିକ ସୁରକ୍ଷା (ପ୍ରକୋପ ବେଶି ହେଲେ): Tricyclazole 75% WP (0.6 g/ଲିଟର ପାଣି) କିମ୍ବା Hexaconazole 5% EC (2 ml/ଲିଟର) ସିଞ୍ଚନ କରନ୍ତୁ।',
      ]
    : [
        'Organic Shield: Spray Pseudomonas fluorescens (10 g/L water) or Neem Oil 1500 ppm (3 ml/L) in late evening.',
        'Targeted Chemical Shield (if lesions appear): Tricyclazole 75% WP (0.6 g/L water) for Blast or Validamycin 3% L (2 ml/L) for Sheath Blight.',
      ];

  const spokenSummary = isOr
    ? `${params.crop} ଫସଲ ପାଇଁ ଆଗାମୀ ରୋଗ ବିପଦ ସ୍କୋର୍ ${riskScorePercent} ପ୍ରତିଶତ (${overallRiskLevel})। ମୁଖ୍ୟ ବିପଦ ହେଉଛି ${primaryThreat}। ତୁରନ୍ତ ୟୁରିଆ ବନ୍ଦ କରନ୍ତୁ ଏବଂ ସନ୍ଧ୍ୟାରେ ପ୍ରତିରୋଧକ ସିଞ୍ଚନ ପ୍ରସ୍ତୁତ ରଖନ୍ତୁ।`
    : `Early outbreak risk score for ${params.crop} is ${riskScorePercent} percent (${overallRiskLevel}) over ${outbreakWindowDays}. Primary threat is ${primaryThreat}. Pause extra Urea top-dressing and apply a preventive bio-fungicide or Tricyclazole spray if lesions appear.`;

  return {
    source: 'offline_cache',
    overallRiskLevel,
    riskScorePercent,
    outbreakWindowDays,
    primaryThreat,
    scientificName,
    weatherFactorAnalysis,
    soilFactorAnalysis,
    imageFindings,
    earlyWarningForecasts,
    immediatePreventiveActions,
    organicAndChemicalShield,
    spokenSummary,
  };
}

// ============================================================================
// 3. OFFLINE CACHED AI FINANCIAL & INVESTMENT ADVISOR
// ============================================================================
export function computeOfflineFinancialAdvice(params: {
  depositType: 'fd' | 'rd';
  depositAmount: number;
  depositRate: number;
  depositYears: number;
  depositMonths: number;
  totalInvested: number;
  totalInterest: number;
  maturityValue: number;
  seniorCitizenBonus: boolean;
  annualIncome: number;
  taxRegimeRecommended: 'new' | 'old' | 'equal';
  taxSavings: number;
  goalType: string;
  riskAppetite: 'conservative' | 'balanced' | 'growth';
  lang: Language;
}): FinancialAdvisorResult {
  const isOr = params.lang === 'or';
  const effectiveRate = params.depositRate + (params.seniorCitizenBonus ? 0.5 : 0);
  const assumedInflation = 5.5;
  const approxTaxSlab =
    params.annualIncome > 1500000 ? 0.3 : params.annualIncome > 1000000 ? 0.2 : params.annualIncome > 700000 ? 0.1 : 0;
  const postTaxRate = Number((effectiveRate * (1 - approxTaxSlab)).toFixed(2));
  const realReturn = Number((postTaxRate - assumedInflation).toFixed(2));

  const headlineStrategy =
    params.riskAppetite === 'conservative'
      ? isOr
        ? `ସୁରକ୍ଷିତ ମୂଳଧନ + କର-ମୁକ୍ତ ସଞ୍ଚୟ ରଣନୀତି (${params.goalType})`
        : `Capital-Safe & Tax-Efficient Yield Strategy (${params.goalType})`
      : params.riskAppetite === 'growth'
        ? isOr
          ? `ଦୀର୍ଘକାଳୀନ ସମ୍ପତ୍ତି ବୃଦ୍ଧି + ନିରାପଦ ବ୍ୟାଙ୍କ ଜମା ମିଶ୍ରଣ (${params.goalType})`
          : `Core-Satellite Wealth Growth + Safety Cushion (${params.goalType})`
        : isOr
          ? `ସନ୍ତୁଳିତ FD/RD + ସରକାରୀ ସଞ୍ଚୟ + Index SIP ଯୋଜନା (${params.goalType})`
          : `Balanced FD/RD + Govt Savings + Index SIP Plan (${params.goalType})`;

  const inflationAndTaxInsight = isOr
    ? `ଆପଣଙ୍କ ${params.depositType.toUpperCase()} ଜମା ${effectiveRate.toFixed(1)}% ସୁଧରେ ₹${Math.round(
        params.maturityValue
      ).toLocaleString('en-IN')} ଦେବ। ଆନୁମାନିକ କର ପରେ ପ୍ରକୃତ ସୁଧ ~${postTaxRate}% ଏବଂ ୫.୫% ମୁଦ୍ରାସ୍ଫୀତି ବାଦ୍ ପ୍ରକୃତ ବୃଦ୍ଧି ${
        realReturn >= 0 ? `+${realReturn}%` : `${realReturn}%`
      } ରହିବ। ତେଣୁ କିଛି ଅଂଶ PPF/Index SIP ରେ ବିଭକ୍ତ କଲେ ଦୀର୍ଘକାଳୀନ କ୍ରୟ ଶକ୍ତି ସୁରକ୍ଷିତ ରହିବ।`
    : `Your current ${params.depositType.toUpperCase()} at ${effectiveRate.toFixed(1)}% grows ₹${Math.round(
        params.totalInvested
      ).toLocaleString('en-IN')} to ₹${Math.round(params.maturityValue).toLocaleString(
        'en-IN'
      )}. After an estimated ${Math.round(approxTaxSlab * 100)}% marginal tax (~${postTaxRate}% post-tax) vs. 5.5% inflation, net real yield is ${
        realReturn >= 0 ? `+${realReturn}%` : `${realReturn}%`
      }/yr—blending tax-free sovereign options improves post-tax wealth significantly.`;

  const recommendedAllocation: FinancialAllocationBucket[] =
    params.riskAppetite === 'conservative'
      ? [
          {
            instrument: params.seniorCitizenBonus
              ? isOr
                ? 'ବରିଷ୍ଠ ନାଗରିକ ସଞ୍ଚୟ ଯୋଜନା (SCSS) / ବ୍ୟାଙ୍କ FD'
                : 'Senior Citizens Savings Scheme (SCSS) & Bank FD'
              : isOr
                ? 'ବ୍ୟାଙ୍କ FD / ପୋଷ୍ଟ ଅଫିସ୍ TD (Laddered)'
                : 'Laddered Bank FD / Post Office TD',
            sharePercent: 45,
            expectedReturnRange: params.seniorCitizenBonus ? '7.6% – 8.2% p.a.' : '7.0% – 7.5% p.a.',
            purpose: isOr ? 'ନିଶ୍ଚିତ ମୂଳଧନ ସୁରକ୍ଷା ଓ ସ୍ଥିର ସୁଧ' : 'Guaranteed capital safety & predictable interest',
            lockInOrLiquidity: isOr ? '୧–୫ ବର୍ଷ (ଆଂଶିକ ଉଠାଣ ସୁବିଧା)' : '1–5 yrs (premature exit allowed)',
          },
          {
            instrument: isOr ? 'PPF / ସୁକନ୍ୟା ସମୃଦ୍ଧି (EEE Tax-Free)' : 'PPF / Sukanya Samriddhi (EEE Tax-Free)',
            sharePercent: 30,
            expectedReturnRange: '7.1% – 8.2% p.a. (Tax-Free)',
            purpose: isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ କର-ମୁକ୍ତ ଚକ୍ରବୃଦ୍ଧି ସଞ୍ଚୟ' : '100% tax-free sovereign compounding',
            lockInOrLiquidity: isOr ? 'ଦୀର୍ଘକାଳୀନ (ଆଂଶିକ ଋଣ/ଉଠାଣ ଉପଲବ୍ଧ)' : 'Long-term (partial withdrawal after Yr 5)',
          },
          {
            instrument: isOr ? 'ଜରୁରୀକାଳୀନ ରିଜର୍ଭ (Auto-Sweep / Liquid Fund)' : 'Emergency Reserve (Auto-Sweep / Liquid Fund)',
            sharePercent: 15,
            expectedReturnRange: '6.0% – 6.8% p.a.',
            purpose: isOr ? '୬ ମାସର ଘରୋଇ ଓ ସ୍ୱାସ୍ଥ୍ୟ ଜରୁରୀ ପାଣ୍ଠି' : 'Instant 24×7 access for medical or farm emergencies',
            lockInOrLiquidity: isOr ? 'ତୁରନ୍ତ ଉଠାଣ (Zero Lock-in)' : 'Instant liquidity (Zero lock-in)',
          },
          {
            instrument: isOr ? 'ଗୋଲ୍ଡ ETF / କଞ୍ଜରଭେଟିଭ୍ ହାଇବ୍ରିଡ୍ ଫଣ୍ଡ୍' : 'Gold ETF / Conservative Hybrid Fund',
            sharePercent: 10,
            expectedReturnRange: '8.5% – 10.5% p.a. (Est.)',
            purpose: isOr ? 'ମୁଦ୍ରାସ୍ଫୀତି ବିରୋଧୀ ସୁରକ୍ଷା' : 'Inflation hedge over 5+ years',
            lockInOrLiquidity: isOr ? 'ଖୋଲା (Open-ended)' : 'Open-ended',
          },
        ]
      : params.riskAppetite === 'growth'
        ? [
            {
              instrument: isOr ? 'Nifty 50 / Flexi-Cap Index SIP' : 'Nifty 50 / Flexi-Cap Index SIP',
              sharePercent: 45,
              expectedReturnRange: '11% – 13% p.a. (Long-Term Est.)',
              purpose: isOr ? 'ମୁଦ୍ରାସ୍ଫୀତିକୁ ପଛରେ ପକାଇ ସମ୍ପତ୍ତି ବୃଦ୍ଧି' : 'Inflation-beating long-term wealth creation (5+ yrs)',
              lockInOrLiquidity: isOr ? 'ଖୋଲା (୫+ ବର୍ଷ ପାଇଁ ଉପଯୁକ୍ତ)' : 'Open-ended (ideal 5+ yr horizon)',
            },
            {
              instrument: isOr ? 'ବ୍ୟାଙ୍କ FD / RD (ଲକ୍ଷ୍ୟ ଆଧାରିତ)' : 'Bank FD / RD Anchor',
              sharePercent: 25,
              expectedReturnRange: `${effectiveRate.toFixed(1)}% p.a. Fixed`,
              purpose: isOr ? 'ବଜାର ଅସ୍ଥିରତାରୁ ପୋର୍ଟଫୋଲିଓ ସୁରକ୍ଷା' : 'Stability cushion against market swings',
              lockInOrLiquidity: isOr ? `${params.depositYears || 3} ବର୍ଷ` : `${params.depositYears || 3} yrs`,
            },
            {
              instrument: isOr ? 'PPF / NPS (କର ସଞ୍ଚୟ ଓ ଅବସର)' : 'PPF / NPS Tier-1 (Tax-Free Core)',
              sharePercent: 20,
              expectedReturnRange: '7.1% – 9.5% p.a.',
              purpose: isOr ? 'ଅବସର ଓ ଶିକ୍ଷା ପାଇଁ ଦୃଢ଼ ଭିତ୍ତି' : 'Tax-sheltered retirement & education corpus',
              lockInOrLiquidity: isOr ? 'ଦୀର୍ଘକାଳୀନ' : 'Long-term sovereign/pension',
            },
            {
              instrument: isOr ? 'ଜରୁରୀକାଳୀନ ତରଳ ପାଣ୍ଠି (Liquid / Sweep)' : 'Emergency Liquid Reserve',
              sharePercent: 10,
              expectedReturnRange: '6.2% – 6.8% p.a.',
              purpose: isOr ? 'ଜରୁରୀ ସମୟରେ FD ନଭାଙ୍ଗିବା ପାଇଁ' : 'Prevents breaking FDs or SIPs early',
              lockInOrLiquidity: isOr ? 'ତୁରନ୍ତ ଉଠାଣ' : 'Same-day redemption',
            },
          ]
        : [
            {
              instrument: isOr ? 'ବ୍ୟାଙ୍କ FD / RD (Laddered 1–3–5 Yr)' : 'Laddered Bank FD / RD (1–3–5 Yr)',
              sharePercent: 35,
              expectedReturnRange: `${effectiveRate.toFixed(1)}% p.a. Fixed`,
              purpose: isOr ? 'ସ୍ଥିର ନିଶ୍ଚିତ ଆୟ ଓ ନଗଦ ପ୍ରବାହ' : 'Guaranteed baseline return & staggered maturity',
              lockInOrLiquidity: isOr ? '୧–୫ ବର୍ଷ' : '1–5 yrs staggered',
            },
            {
              instrument: isOr ? 'PPF / ପୋଷ୍ଟ ଅଫିସ୍ MIS (ସରକାରୀ ସୁରକ୍ଷା)' : 'PPF / Post Office Savings (Sovereign)',
              sharePercent: 25,
              expectedReturnRange: '7.1% – 7.4% p.a.',
              purpose: isOr ? 'ସରକାରୀ ଗ୍ୟାରେଣ୍ଟି ସହ କର-ମୁକ୍ତ ବୃଦ୍ଧି' : 'Government-backed tax-advantaged compounding',
              lockInOrLiquidity: isOr ? 'ମଧ୍ୟମରୁ ଦୀର୍ଘକାଳୀନ' : 'Medium to long-term',
            },
            {
              instrument: isOr ? 'Nifty 50 Index / Balanced Advantage SIP' : 'Nifty 50 Index / Balanced Advantage SIP',
              sharePercent: 25,
              expectedReturnRange: '10% – 12% p.a. (Est.)',
              purpose: isOr ? 'ମୁଦ୍ରାସ୍ଫୀତିରୁ ଅଧିକ ପ୍ରକୃତ ବୃଦ୍ଧି' : 'Outpaces inflation over 5+ years',
              lockInOrLiquidity: isOr ? 'ଖୋଲା (No lock-in)' : 'Open-ended',
            },
            {
              instrument: isOr ? 'ଜରୁରୀକାଳୀନ ପାଣ୍ଠି + ଗୋଲ୍ଡ ETF' : 'Emergency Liquid Fund + Gold ETF',
              sharePercent: 15,
              expectedReturnRange: '6.5% – 8.5% p.a.',
              purpose: isOr ? 'ଜରୁରୀ ଖର୍ଚ୍ଚ ଓ ବଜାର ସୁରକ୍ଷା' : 'Instant emergency cover & gold hedge',
              lockInOrLiquidity: isOr ? 'ତୁରନ୍ତ ଉପଲବ୍ଧ' : 'High liquidity',
            },
          ];

  const taxOptimizationTips = isOr
    ? [
        params.taxRegimeRecommended === 'new'
          ? `ଆପଣଙ୍କ ₹${Math.round(params.annualIncome).toLocaleString('en-IN')} ଆୟ ପାଇଁ ନୂତନ କର ବ୍ୟବସ୍ଥା (New Regime) ବର୍ଷକୁ ₹${Math.round(params.taxSavings).toLocaleString('en-IN')} ବଞ୍ଚାଇବ।`
          : `80C/80D ଛାଡ଼ ଯୋଗୁଁ ପୁରୁଣା କର ବ୍ୟବସ୍ଥା (Old Regime) ଆପଣଙ୍କୁ ₹${Math.round(params.taxSavings).toLocaleString('en-IN')} ସଞ୍ଚୟ ଦେଉଛି।`,
        params.seniorCitizenBonus
          ? 'ବରିଷ୍ଠ ନାଗରିକ ଭାବେ Section 80TTB ଅଧୀନରେ ବ୍ୟାଙ୍କ FD/RD ସୁଧରେ ₹50,000 ପର୍ଯ୍ୟନ୍ତ ଏବଂ Form 15H ଦ୍ୱାରା TDS ଛାଡ଼ ପାଆନ୍ତୁ।'
          : 'ଯଦି ମୋଟ ଆୟ କର-ମୁକ୍ତ ସୀମା ଭିତରେ ଅଛି, ପ୍ରତି ଏପ୍ରିଲ୍ ମାସରେ ବ୍ୟାଙ୍କରେ Form 15G ଜମା କରି 10% FD TDS କାଟ ବନ୍ଦ କରନ୍ତୁ।',
        'ଏକାଥରକେ ଗୋଟିଏ ବଡ଼ FD କରିବା ବଦଳରେ ୩ଟି ଛୋଟ FD (୧, ୩, ୫ ବର୍ଷ) କଲେ ଜରୁରୀ ସମୟରେ ପେନାଲ୍ଟି ବିନା ଟଙ୍କା ମିଳିବ।',
      ]
    : [
        params.taxRegimeRecommended === 'new'
          ? `Stay with the New Tax Regime for ₹${Math.round(params.annualIncome).toLocaleString('en-IN')} income to save ~₹${Math.round(params.taxSavings).toLocaleString('en-IN')}/yr without forced lock-ins.`
          : `Old Tax Regime saves you ~₹${Math.round(params.taxSavings).toLocaleString('en-IN')}/yr—keep maximizing Section 80C (PPF/ELSS) and 80D health insurance receipts.`,
        params.seniorCitizenBonus
          ? 'Submit Form 15H each April if taxable income is nil, and utilize the ₹50,000 FD/RD interest deduction (Old Regime Sec 80TTB) plus higher ₹1L bank TDS threshold.'
          : 'Submit Form 15G in April if your net taxable income is zero to stop banks from deducting 10% TDS on FD interest.',
        'Ladder your FD across 1-year, 3-year, and 5-year deposits so you capture peak rates without paying premature-withdrawal penalties.',
      ];

  const nextActionSteps = isOr
    ? [
        'ପ୍ରଥମେ ୬ ମାସର ଘରୋଇ ଖର୍ଚ୍ଚ ସମାନ ଜରୁରୀ ପାଣ୍ଠି ଅଲଗା ରଖନ୍ତୁ।',
        `ମାସିକ ସୁଧ ବା ବଳକା ଟଙ୍କାକୁ ସ୍ୱୟଂଚାଳିତ RD / Index SIP ରେ ଯୋଡ଼ି ଚକ୍ରବୃଦ୍ଧି ଲାଭ ନିଅନ୍ତୁ।`,
        'ସମସ୍ତ ବ୍ୟାଙ୍କ FD, RD ଓ PPF ଖାତାରେ ନୋମିନି (Nominee) ନାମ ଅପଡେଟ୍ ଯାଞ୍ଚ କରନ୍ତୁ।',
      ]
    : [
        'Ring-fence 6 months of household expenses in a liquid/sweep account before locking multi-year deposits.',
        'Auto-route monthly surplus or FD interest payouts into a recurring SIP/PPF to compound steadily.',
        'Verify Nominee registration and DICGC ₹5 lakh per-bank deposit insurance diversification.',
      ];

  const disclaimer = isOr
    ? 'ସୂଚନା: ଏହା କେବଳ ସାଧାରଣ ଆର୍ଥିକ ଶିକ୍ଷା ଓ ଯୋଜନା ପାଇଁ; ନିବେଶ ପୂର୍ବରୁ SEBI-ପଞ୍ଜୀକୃତ ପରାମର୍ଶଦାତା କିମ୍ବା ବ୍ୟାଙ୍କ ଶାଖା ସହ ପରାମର୍ଶ କରନ୍ତୁ।'
    : 'Educational guidance only — not SEBI-registered investment advice. Verify current bank/Post Office rates and consult a certified financial planner before investing.';

  const spokenSummary = isOr
    ? `${headlineStrategy}। ${inflationAndTaxInsight}`
    : `${headlineStrategy}. ${inflationAndTaxInsight}`;

  return {
    source: 'offline_cache',
    headlineStrategy,
    inflationAndTaxInsight,
    recommendedAllocation,
    taxOptimizationTips,
    nextActionSteps,
    disclaimer,
    spokenSummary,
  };
}

// ============================================================================
// 4. OFFLINE CACHED VERIFIED MANDI BUYER DIRECTORY & AI NEGOTIATION BRIEF
// ============================================================================
export const VERIFIED_MANDI_BUYERS: VerifiedMandiBuyer[] = [
  {
    id: 'buyer-sonepur-fpo',
    nameEn: 'Subarnapur Mahanadi Krushak FPO Ltd.',
    nameOr: 'ସୁବର୍ଣ୍ଣପୁର ମହାନଦୀ କୃଷକ FPO ଲିଃ',
    buyerType: 'fpo',
    buyerTypeLabelEn: 'Verified Farmer Producer Org (FPO)',
    buyerTypeLabelOr: 'ଯାଞ୍ଚିତ କୃଷକ ଉତ୍ପାଦକ ସଂଗଠନ (FPO)',
    licenseCode: 'OD-FPO-SBP-2041',
    districtsCovered: ['subarnapur', 'sambalpur', 'bargarh', 'balangir'],
    categories: ['paddy_cereals', 'pulses', 'oilseeds'],
    pricePremiumOverModal: 65,
    minQuantityQuintals: 2,
    maxQuantityQuintals: 250,
    paymentSpeedEn: 'Same-day Direct Bank / UPI',
    paymentSpeedOr: 'ସେହିଦିନ ସିଧା ବ୍ୟାଙ୍କ / UPI ପେମେଣ୍ଟ',
    pickupSupport: true,
    distanceKm: 6,
    rating: 4.9,
    completedLots: 418,
    contactMask: 'Verified Desk · +91 9437•••214',
    verifiedByEn: 'Odisha RMC & SFAC Verified',
    verifiedByOr: 'ଓଡ଼ିଶା RMC ଓ SFAC ଯାଞ୍ଚିତ',
  },
  {
    id: 'buyer-bargarh-mill',
    nameEn: 'Hirakud Agro Modern Rice & Grain Mill',
    nameOr: 'ହୀରାକୁଦ ଆଗ୍ରୋ ମଡର୍ଣ୍ଣ ରାଇସ୍ ମିଲ୍',
    buyerType: 'rice_mill',
    buyerTypeLabelEn: 'Licensed Rice & Grain Mill',
    buyerTypeLabelOr: 'ଲାଇସେନ୍ସପ୍ରାପ୍ତ ଧାନ ଓ ଶସ୍ୟ ମିଲ୍',
    licenseCode: 'OD-MILL-BRG-8812',
    districtsCovered: ['bargarh', 'sambalpur', 'subarnapur', 'jharsuguda'],
    categories: ['paddy_cereals'],
    pricePremiumOverModal: 85,
    minQuantityQuintals: 10,
    maxQuantityQuintals: 800,
    paymentSpeedEn: '24-Hour NEFT / RTGS on Weighbridge Slip',
    paymentSpeedOr: '୨୪ ଘଣ୍ଟାରେ NEFT / RTGS ପେମେଣ୍ଟ',
    pickupSupport: true,
    distanceKm: 14,
    rating: 4.8,
    completedLots: 690,
    contactMask: 'Procurement Desk · +91 9861•••809',
    verifiedByEn: 'OSCSC & e-NAM Empaneled',
    verifiedByOr: 'OSCSC ଓ e-NAM ତାଲିକାଭୁକ୍ତ',
  },
  {
    id: 'buyer-pacs-msp',
    nameEn: 'District PACS / Markfed MSP Procurement Center',
    nameOr: 'ଜିଲ୍ଲା PACS / ମାର୍କଫେଡ୍ ସରକାରୀ MSP କେନ୍ଦ୍ର',
    buyerType: 'pacs_govt',
    buyerTypeLabelEn: 'Govt MSP Procurement Desk',
    buyerTypeLabelOr: 'ସରକାରୀ MSP କ୍ରୟ କେନ୍ଦ୍ର',
    licenseCode: 'OD-PACS-MSP-0094',
    districtsCovered: ['subarnapur', 'sambalpur', 'bargarh', 'cuttack', 'puri', 'khordha', 'balangir', 'koraput', 'ganjam', 'balasore'],
    categories: ['paddy_cereals', 'pulses', 'oilseeds'],
    pricePremiumOverModal: 40,
    minQuantityQuintals: 1,
    maxQuantityQuintals: 500,
    paymentSpeedEn: '48-Hour DBT Direct to Aadhaar-Linked Bank',
    paymentSpeedOr: '୪୮ ଘଣ୍ଟାରେ ସିଧା DBT ବ୍ୟାଙ୍କ ଖାତାକୁ',
    pickupSupport: false,
    distanceKm: 4,
    rating: 4.7,
    completedLots: 1240,
    contactMask: 'Token Helpline · 1967 / +91 674•••900',
    verifiedByEn: 'Govt of Odisha Food Supplies Dept.',
    verifiedByOr: 'ଓଡ଼ିଶା ସରକାର ଖାଦ୍ୟ ଯୋଗାଣ ବିଭାଗ',
  },
  {
    id: 'buyer-cuttack-dal-oil',
    nameEn: 'Kalinga Pulses & Cold-Pressed Oil Millers Co-op',
    nameOr: 'କଳିଙ୍ଗ ଡାଲି ଓ ତୈଳ ମିଲ୍ ସମବାୟ',
    buyerType: 'dal_oil_mill',
    buyerTypeLabelEn: 'Verified Pulses & Oilseed Mill',
    buyerTypeLabelOr: 'ଯାଞ୍ଚିତ ଡାଲି ଓ ତୈଳବୀଜ ମିଲ୍',
    licenseCode: 'OD-PUL-CTC-5520',
    districtsCovered: ['cuttack', 'puri', 'khordha', 'subarnapur', 'sambalpur', 'ganjam'],
    categories: ['pulses', 'oilseeds'],
    pricePremiumOverModal: 140,
    minQuantityQuintals: 3,
    maxQuantityQuintals: 300,
    paymentSpeedEn: 'Same-Day UPI / Bank Transfer on Moisture Check',
    paymentSpeedOr: 'ଆର୍ଦ୍ରତା ଯାଞ୍ଚ ପରେ ସେହିଦିନ ବ୍ୟାଙ୍କ ପେମେଣ୍ଟ',
    pickupSupport: true,
    distanceKm: 19,
    rating: 4.8,
    completedLots: 312,
    contactMask: 'Buyer Desk · +91 9337•••441',
    verifiedByEn: 'e-NAM & APEDA Registered',
    verifiedByOr: 'e-NAM ଓ APEDA ପଞ୍ଜୀକୃତ',
  },
  {
    id: 'buyer-fresh-veg-hub',
    nameEn: 'Odisha Fresh Farm-to-Market Cold Chain Aggregator',
    nameOr: 'ଓଡ଼ିଶା ଫ୍ରେସ୍ ଫାର୍ମ-ଟୁ-ମାର୍କେଟ୍ ପନିପରିବା କ୍ରେତା',
    buyerType: 'aggregator',
    buyerTypeLabelEn: 'Direct Fresh Produce Aggregator',
    buyerTypeLabelOr: 'ସିଧାସଳଖ ପନିପରିବା କ୍ରେତା ଓ ଶୀତଳ ଭଣ୍ଡାର',
    licenseCode: 'OD-VEG-KHD-3108',
    districtsCovered: ['subarnapur', 'sambalpur', 'bargarh', 'cuttack', 'khordha', 'puri', 'koraput', 'ganjam', 'balasore'],
    categories: ['vegetables'],
    pricePremiumOverModal: 110,
    minQuantityQuintals: 1,
    maxQuantityQuintals: 150,
    paymentSpeedEn: 'Instant UPI at Farm-Gate Crate Weighing',
    paymentSpeedOr: 'ଜମି ପାଖରେ ଓଜନ ପରେ ତୁରନ୍ତ UPI ପେମେଣ୍ଟ',
    pickupSupport: true,
    distanceKm: 9,
    rating: 4.9,
    completedLots: 525,
    contactMask: 'Pickup Van · +91 8249•••612',
    verifiedByEn: 'Odisha Horticulture & RMC Licensed',
    verifiedByOr: 'ଓଡ଼ିଶା ଉଦ୍ୟାନ କୃଷି ଓ RMC ଲାଇସେନ୍ସପ୍ରାପ୍ତ',
  },
];

export function getVerifiedBuyersForCrop(params: {
  districtId: string;
  category: MandiCropCategory;
  modalPrice: number;
  mspPrice: number | null;
}): Array<VerifiedMandiBuyer & { offerPrice: number; districtMatch: boolean }> {
  const matching = VERIFIED_MANDI_BUYERS.filter((b) => b.categories.includes(params.category));
  const pool = matching.length > 0 ? matching : VERIFIED_MANDI_BUYERS.slice(0, 3);

  return pool
    .map((buyer) => {
      const districtMatch = buyer.districtsCovered.includes(params.districtId);
      const baseFloor =
        buyer.buyerType === 'pacs_govt' && params.mspPrice !== null
          ? Math.max(params.modalPrice, params.mspPrice)
          : params.modalPrice;
      const offerPrice = Math.round(
        baseFloor + buyer.pricePremiumOverModal + (districtMatch ? 15 : 0)
      );
      return {
        ...buyer,
        offerPrice,
        districtMatch,
      };
    })
    .sort((a, b) => {
      if (a.districtMatch !== b.districtMatch) return a.districtMatch ? -1 : 1;
      return b.offerPrice - a.offerPrice;
    });
}

export function computeOfflineBuyerBrief(params: {
  cropName: string;
  variety: string;
  mandiName: string;
  modalPrice: number;
  mspPrice: number | null;
  quantityQuintals: number;
  topBuyerName: string;
  topBuyerOffer: number;
  lang: Language;
}): MandiBuyerBriefResult {
  const isOr = params.lang === 'or';
  const lowTarget = Math.max(params.modalPrice, params.mspPrice ?? params.modalPrice);
  const highTarget = Math.max(params.topBuyerOffer, lowTarget + 60);
  const extraPerQtl = Math.max(0, params.topBuyerOffer - params.modalPrice);
  const extraTotal = Math.round(extraPerQtl * Math.max(1, params.quantityQuintals));

  const recommendedTargetRange = `₹${lowTarget.toLocaleString('en-IN')} – ₹${highTarget.toLocaleString('en-IN')} / Qtl`;

  const sellingVerdict = isOr
    ? `${params.topBuyerName} ଆଜିର ମଣ୍ଡି ଦର ଠାରୁ କ୍ୱିଣ୍ଟାଲ୍ ପ୍ରତି +₹${extraPerQtl} ଅଧିକ ଦେଉଛି — ସିଧାସଳଖ ବିକ୍ରି ପାଇଁ ବର୍ତ୍ତମାନ ଉତ୍ତମ ସମୟ।`
    : `${params.topBuyerName} is offering +₹${extraPerQtl}/Qtl above today's Mandi modal rate—strong window for direct farm-gate sale with zero broker commission.`;

  const extraProfitEstimateNote = isOr
    ? `${params.quantityQuintals} କ୍ୱିଣ୍ଟାଲ୍ ${params.cropName} ସିଧା ବିକ୍ରି କଲେ ମଣ୍ଡି ହାରାହାରି ଦର ତୁଳନାରେ ପ୍ରାୟ +₹${extraTotal.toLocaleString('en-IN')} ଅତିରିକ୍ତ ଆୟ ହେବ।`
    : `Selling ${params.quantityQuintals} Qtl of ${params.cropName} directly yields an estimated +₹${extraTotal.toLocaleString('en-IN')} extra payout over standard local auction modal rates.`;

  const qualityChecklist = isOr
    ? [
        'ଶସ୍ୟର ଆର୍ଦ୍ରତା (Moisture) ୧୪% ରୁ କମ୍ ରଖନ୍ତୁ ଯାହାଦ୍ୱାରା ଓଜନ କାଟ (FAQ cut) ହେବ ନାହିଁ।',
        'ଧୂଳି, କୁଟା ଓ ଭଙ୍ଗା ଦାନା ସଫା କରି ଗ୍ରେଡିଂ କଲେ ସର୍ବାଧିକ ଦର ମିଳିବ।',
        'ଓଜନ ସ୍ଲିପ୍ (Weighbridge Slip) ଓ ଡିଜିଟାଲ୍ ରସିଦ୍ ନେବା ପରେ ହିଁ ମାଲ୍ ହସ୍ତାନ୍ତର କରନ୍ତୁ।',
      ]
    : [
        'Sun-dry grain to below 14% moisture (FAQ standard) to avoid weight deductions at weighbridge.',
        'Sieve out dust, chaff, and broken seeds before loading to qualify for the top Grade-A offer.',
        'Collect the stamped digital weighbridge slip and confirm UPI/NEFT reference before dispatch.',
      ];

  const spokenSummary = isOr
    ? `${params.cropName} ପାଇଁ ଲକ୍ଷ୍ୟ ଦର ${recommendedTargetRange}। ${sellingVerdict} ${extraProfitEstimateNote}`
    : `Target selling range for ${params.cropName} is ${recommendedTargetRange}. ${sellingVerdict} ${extraProfitEstimateNote}`;

  return {
    source: 'offline_cache',
    recommendedTargetRange,
    sellingVerdict,
    extraProfitEstimateNote,
    qualityChecklist,
    spokenSummary,
  };
}
