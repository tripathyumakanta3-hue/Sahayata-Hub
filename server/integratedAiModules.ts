import type { Express } from 'express';
import {
  formatGeminiError,
  generateContentWithFallback,
  getLanguageDirective,
  parseJsonSafe,
  stripDataUrlPrefix,
  Type,
  type AppLanguage,
} from './gemini.ts';

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanText(val: unknown, fallback: string, maxLen = 120): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || fallback;
}

export function registerIntegratedAiModuleRoutes(app: Express): void {
  // =========================================================================
  // 1. AI CROP RECOMMENDATION ENGINE (Embedded after Soil Test Report)
  // =========================================================================
  app.post('/api/ai-modules/crop-recommendation', async (req, res) => {
    try {
      const body = req.body as {
        nitrogen?: number;
        phosphorus?: number;
        potassium?: number;
        ph?: number;
        organicCarbon?: number;
        landArea?: number;
        areaUnit?: string;
        season?: string;
        irrigationType?: string;
        district?: string;
        lang?: AppLanguage;
      };

      const nitrogen = clampNumber(body?.nitrogen, 220, 0, 1200);
      const phosphorus = clampNumber(body?.phosphorus, 12, 0, 200);
      const potassium = clampNumber(body?.potassium, 145, 0, 1000);
      const ph = clampNumber(body?.ph, 5.8, 3.0, 10.0);
      const organicCarbon = clampNumber(body?.organicCarbon, 0.48, 0, 5.0);
      const landArea = clampNumber(body?.landArea, 2, 0.1, 500);
      const areaUnit = cleanText(body?.areaUnit, 'acres', 20);
      const season = cleanText(body?.season, 'Kharif (Monsoon)', 40);
      const irrigationType = cleanText(body?.irrigationType, 'Canal / Borewell', 40);
      const district = cleanText(body?.district, 'Sambalpur, Odisha', 50);
      const lang: AppLanguage = body?.lang === 'or' ? 'or' : 'en';

      const langInstruction = getLanguageDirective(lang);

      const response = await generateContentWithFallback({
        contents:
          `Farmer Soil Test Report & Field Context:\n` +
          `- Location: ${district}\n` +
          `- Season: ${season}\n` +
          `- Irrigation: ${irrigationType}\n` +
          `- Land Area: ${landArea} ${areaUnit}\n` +
          `- Available Nitrogen (N): ${nitrogen} kg/ha\n` +
          `- Available Phosphorus (P): ${phosphorus} kg/ha\n` +
          `- Available Potassium (K): ${potassium} kg/ha\n` +
          `- Soil pH: ${ph}\n` +
          `- Organic Carbon (OC): ${organicCarbon}%\n\n` +
          `Recommend the TOP 3 most profitable and agronomically suitable crops for this exact soil profile in Odisha/India (following OUAT / ICAR guidelines). ` +
          `Include specific high-yielding local varieties, suitability percentage (60-99), expected yield per acre, estimated net profit in INR for their land area, water need, crop duration in days, clear soil match reasoning, and 2 practical cultivation tips per crop.`,
        config: {
          systemInstruction:
            `You are a senior OUAT/ICAR Agricultural Agronomist specializing in Odisha and Eastern Indian soils. Provide realistic, high-trust, soil-backed crop recommendations. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              soilProfileSummary: { type: Type.STRING },
              soilCorrectionTip: { type: Type.STRING },
              recommendedCrops: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    cropName: { type: Type.STRING },
                    localVariety: { type: Type.STRING },
                    suitabilityPercent: { type: Type.NUMBER },
                    expectedYieldPerAcre: { type: Type.STRING },
                    estimatedNetProfitInr: { type: Type.NUMBER },
                    waterRequirement: { type: Type.STRING },
                    durationDays: { type: Type.STRING },
                    soilMatchReason: { type: Type.STRING },
                    cultivationTips: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'cropName',
                    'localVariety',
                    'suitabilityPercent',
                    'expectedYieldPerAcre',
                    'estimatedNetProfitInr',
                    'waterRequirement',
                    'durationDays',
                    'soilMatchReason',
                    'cultivationTips',
                  ],
                },
              },
              intercropSuggestion: { type: Type.STRING },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'soilProfileSummary',
              'soilCorrectionTip',
              'recommendedCrops',
              'intercropSuggestion',
              'spokenSummary',
            ],
          },
        },
      });

      const parsed = parseJsonSafe(
        response.text,
        'Could not generate crop recommendations.'
      ) as Record<string, unknown>;
      res.json({ ok: true, source: 'live_ai', ...parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // 2. AI CROP DISEASE PREDICTOR (Weather + Soil + Crop Image Fusion)
  // =========================================================================
  app.post('/api/ai-modules/disease-predictor', async (req, res) => {
    try {
      const body = req.body as {
        crop?: string;
        district?: string;
        weather?: {
          tempC?: number;
          humidityPct?: number;
          rainfallMm?: number;
          windKph?: number;
          leafWetnessHours?: number;
        };
        soil?: {
          nitrogen?: number;
          phosphorus?: number;
          potassium?: number;
          ph?: number;
          organicCarbon?: number;
        };
        image?: string | null;
        lang?: AppLanguage;
      };

      const crop = cleanText(body?.crop, 'Paddy / Rice', 60);
      const district = cleanText(body?.district, 'Sambalpur, Odisha', 60);
      const tempC = clampNumber(body?.weather?.tempC, 29, 5, 50);
      const humidityPct = clampNumber(body?.weather?.humidityPct, 86, 10, 100);
      const rainfallMm = clampNumber(body?.weather?.rainfallMm, 42, 0, 500);
      const windKph = clampNumber(body?.weather?.windKph, 12, 0, 120);
      const leafWetnessHours = clampNumber(body?.weather?.leafWetnessHours, 11, 0, 24);

      const nitrogen = clampNumber(body?.soil?.nitrogen, 220, 0, 1200);
      const phosphorus = clampNumber(body?.soil?.phosphorus, 12, 0, 200);
      const potassium = clampNumber(body?.soil?.potassium, 145, 0, 1000);
      const ph = clampNumber(body?.soil?.ph, 5.8, 3.0, 10.0);
      const organicCarbon = clampNumber(body?.soil?.organicCarbon, 0.48, 0, 5.0);
      const lang: AppLanguage = body?.lang === 'or' ? 'or' : 'en';
      const langInstruction = getLanguageDirective(lang);

      const textPrompt =
        `Perform a multi-factor Early Crop Disease Outbreak Prediction & Diagnosis combining:\n` +
        `1) Crop & Region: ${crop} in ${district}\n` +
        `2) Live Weather Signals: Temperature=${tempC}°C, Relative Humidity=${humidityPct}%, 72-hr Rainfall=${rainfallMm} mm, Wind=${windKph} km/h, Leaf Wetness=${leafWetnessHours} hrs/day\n` +
        `3) Soil Health Parameters: N=${nitrogen} kg/ha, P=${phosphorus} kg/ha, K=${potassium} kg/ha, pH=${ph}, Organic Carbon=${organicCarbon}%\n` +
        `4) Crop Image Provided: ${body?.image ? 'YES (analyze visual symptoms in the attached crop image together with weather & soil risk)' : 'NO (forecast purely from weather + soil epidemiology)'}\n\n` +
        `Provide an overall outbreak risk level ("Low", "Moderate", "High", or "Critical"), numeric riskScorePercent (0-100), outbreakWindowDays (e.g. "Next 3–5 days"), primaryThreat name & scientificName, separate concise analyses of weather factors, soil factors, and visual image findings, a ranked list of 3 earlyWarningForecasts (diseaseName, probabilityPercent, triggerCondition, earlySymptomToWatch), immediatePreventiveActions, and organicAndChemicalShield dosages.`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (body?.image && typeof body.image === 'string' && body.image.startsWith('data:image/')) {
        const { mimeType, data } = stripDataUrlPrefix(body.image);
        parts.push({ inlineData: { mimeType, data } });
      }
      parts.push({ text: textPrompt });

      const response = await generateContentWithFallback({
        contents: { parts },
        config: {
          systemInstruction:
            `You are a Plant Epidemiology & Early Warning Forecaster for Odisha Agriculture (ICAR-NRRI Cuttack / OUAT standards). Correlate humidity, leaf wetness, rainfall, soil NPK/pH imbalances (such as high N or acidic low-K soils), and leaf image lesions to forecast disease outbreaks before they spread. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallRiskLevel: { type: Type.STRING },
              riskScorePercent: { type: Type.NUMBER },
              outbreakWindowDays: { type: Type.STRING },
              primaryThreat: { type: Type.STRING },
              scientificName: { type: Type.STRING },
              weatherFactorAnalysis: { type: Type.STRING },
              soilFactorAnalysis: { type: Type.STRING },
              imageFindings: { type: Type.STRING },
              earlyWarningForecasts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    diseaseName: { type: Type.STRING },
                    probabilityPercent: { type: Type.NUMBER },
                    triggerCondition: { type: Type.STRING },
                    earlySymptomToWatch: { type: Type.STRING },
                  },
                  required: [
                    'diseaseName',
                    'probabilityPercent',
                    'triggerCondition',
                    'earlySymptomToWatch',
                  ],
                },
              },
              immediatePreventiveActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              organicAndChemicalShield: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'overallRiskLevel',
              'riskScorePercent',
              'outbreakWindowDays',
              'primaryThreat',
              'scientificName',
              'weatherFactorAnalysis',
              'soilFactorAnalysis',
              'imageFindings',
              'earlyWarningForecasts',
              'immediatePreventiveActions',
              'organicAndChemicalShield',
              'spokenSummary',
            ],
          },
        },
      });

      const parsed = parseJsonSafe(
        response.text,
        'Could not generate crop disease outbreak forecast.'
      ) as Record<string, unknown>;
      res.json({ ok: true, source: 'live_ai', ...parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // 3. AI FINANCIAL & INVESTMENT ADVISOR (Inside Investment Calculator)
  // =========================================================================
  app.post('/api/ai-modules/financial-advisor', async (req, res) => {
    try {
      const body = req.body as {
        depositType?: 'fd' | 'rd';
        depositAmount?: number;
        depositRate?: number;
        depositYears?: number;
        depositMonths?: number;
        totalInvested?: number;
        totalInterest?: number;
        maturityValue?: number;
        seniorCitizenBonus?: boolean;
        annualIncome?: number;
        taxRegimeRecommended?: string;
        taxSavings?: number;
        goalType?: string;
        riskAppetite?: 'conservative' | 'balanced' | 'growth';
        lang?: AppLanguage;
      };

      const depositType = body?.depositType === 'rd' ? 'RD' : 'FD';
      const depositAmount = clampNumber(body?.depositAmount, 100000, 500, 100000000);
      const depositRate = clampNumber(body?.depositRate, 7.1, 1, 25);
      const depositYears = clampNumber(body?.depositYears, 5, 0, 40);
      const depositMonths = clampNumber(body?.depositMonths, 0, 0, 11);
      const totalInvested = clampNumber(body?.totalInvested, depositAmount, 0, 500000000);
      const totalInterest = clampNumber(body?.totalInterest, 0, 0, 500000000);
      const maturityValue = clampNumber(body?.maturityValue, totalInvested + totalInterest, 0, 1000000000);
      const annualIncome = clampNumber(body?.annualIncome, 1350000, 0, 100000000);
      const taxRegimeRecommended = cleanText(body?.taxRegimeRecommended, 'new', 20);
      const taxSavings = clampNumber(body?.taxSavings, 0, 0, 10000000);
      const goalType = cleanText(body?.goalType, 'Wealth Growth & Security', 60);
      const riskAppetite =
        body?.riskAppetite === 'conservative' || body?.riskAppetite === 'growth'
          ? body.riskAppetite
          : 'balanced';
      const lang: AppLanguage = body?.lang === 'or' ? 'or' : 'en';
      const langInstruction = getLanguageDirective(lang);

      const response = await generateContentWithFallback({
        contents:
          `Indian Household Investment Calculator Snapshot:\n` +
          `- Current Calculator Mode: ${depositType} (${body?.seniorCitizenBonus ? 'Senior Citizen +0.5% active' : 'General Citizen'})\n` +
          `- Deposit Input: ₹${depositAmount.toLocaleString('en-IN')} at ${depositRate}% p.a. for ${depositYears}y ${depositMonths}m\n` +
          `- Calculated Total Invested: ₹${Math.round(totalInvested).toLocaleString('en-IN')}\n` +
          `- Calculated Total Interest: ₹${Math.round(totalInterest).toLocaleString('en-IN')}\n` +
          `- Calculated Maturity Value: ₹${Math.round(maturityValue).toLocaleString('en-IN')}\n` +
          `- Gross Annual Income: ₹${Math.round(annualIncome).toLocaleString('en-IN')} (Recommended Tax Regime: ${taxRegimeRecommended}, potential annual tax saving: ₹${Math.round(taxSavings).toLocaleString('en-IN')})\n` +
          `- Primary Financial Goal: ${goalType}\n` +
          `- Risk Appetite: ${riskAppetite}\n\n` +
          `Act as a practical, conservative-first Indian Certified Financial Educator. Analyze whether their current FD/RD beats ~5.5% Indian inflation after tax, recommend a clean 4-bucket diversified Indian allocation (e.g., Bank FD/RD or SCSS, PPF / Sukanya Samriddhi / Post Office MIS, Nifty 50 Index SIP or Balanced Advantage Fund, Emergency Liquid Reserve / Gold ETF) summing to 100%, give 3 actionable tax-efficiency tips (TDS Form 15G/15H, Section 80TTB/80C, New vs Old regime), and 3 concrete next steps. Include a concise educational disclaimer.`,
        config: {
          systemInstruction:
            `You are an ethical, plain-spoken Indian Personal Finance & Rural-to-Urban Investment Educator. Give practical, realistic Indian rupee guidance aligned with RBI/Post Office/SEBI-regulated instruments. Never promise guaranteed equity returns. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headlineStrategy: { type: Type.STRING },
              inflationAndTaxInsight: { type: Type.STRING },
              recommendedAllocation: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    instrument: { type: Type.STRING },
                    sharePercent: { type: Type.NUMBER },
                    expectedReturnRange: { type: Type.STRING },
                    purpose: { type: Type.STRING },
                    lockInOrLiquidity: { type: Type.STRING },
                  },
                  required: [
                    'instrument',
                    'sharePercent',
                    'expectedReturnRange',
                    'purpose',
                    'lockInOrLiquidity',
                  ],
                },
              },
              taxOptimizationTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              nextActionSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              disclaimer: { type: Type.STRING },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'headlineStrategy',
              'inflationAndTaxInsight',
              'recommendedAllocation',
              'taxOptimizationTips',
              'nextActionSteps',
              'disclaimer',
              'spokenSummary',
            ],
          },
        },
      });

      const parsed = parseJsonSafe(
        response.text,
        'Could not generate financial advisor plan.'
      ) as Record<string, unknown>;
      res.json({ ok: true, source: 'live_ai', ...parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // 4. AI MANDI BUYER CONNECTOR BRIEF (Smart Farmer Negotiation & Lot Match)
  // =========================================================================
  app.post('/api/ai-modules/mandi-buyer-match', async (req, res) => {
    try {
      const body = req.body as {
        cropName?: string;
        variety?: string;
        district?: string;
        mandiName?: string;
        modalPrice?: number;
        mspPrice?: number | null;
        quantityQuintals?: number;
        topBuyerName?: string;
        topBuyerOffer?: number;
        lang?: AppLanguage;
      };

      const cropName = cleanText(body?.cropName, 'Paddy (Common)', 60);
      const variety = cleanText(body?.variety, 'Swarna / MTU-1001', 60);
      const district = cleanText(body?.district, 'Subarnapur', 50);
      const mandiName = cleanText(body?.mandiName, 'Sonepur RMC Mandi', 60);
      const modalPrice = clampNumber(body?.modalPrice, 2360, 100, 100000);
      const mspPrice =
        body?.mspPrice !== null && body?.mspPrice !== undefined
          ? clampNumber(body.mspPrice, 2300, 100, 100000)
          : null;
      const quantityQuintals = clampNumber(body?.quantityQuintals, 10, 0.5, 10000);
      const topBuyerName = cleanText(body?.topBuyerName, 'Verified District FPO', 80);
      const topBuyerOffer = clampNumber(body?.topBuyerOffer, modalPrice + 45, 100, 100000);
      const lang: AppLanguage = body?.lang === 'or' ? 'or' : 'en';
      const langInstruction = getLanguageDirective(lang);

      const response = await generateContentWithFallback({
        contents:
          `Odisha Mandi Farmer-to-Buyer Selling Snapshot:\n` +
          `- Crop: ${cropName} (${variety})\n` +
          `- Market: ${mandiName}, ${district}\n` +
          `- Today's Mandi Modal Rate: ₹${modalPrice}/Qtl${mspPrice ? ` | Govt MSP: ₹${mspPrice}/Qtl` : ''}\n` +
          `- Farmer Harvest Lot: ${quantityQuintals} Quintals\n` +
          `- Highest Verified Direct Buyer Offer: ${topBuyerName} at ₹${topBuyerOffer}/Qtl\n\n` +
          `Give the farmer a crisp AI Selling & Negotiation Brief: target selling price range per quintal, selling timing advice ("Sell Direct Now" vs "Compare PACS/e-NAM"), 3 quality/moisture/grading checks to earn the highest offer without deductions, and a short spoken summary.`,
        config: {
          systemInstruction:
            `You are an Odisha Agricultural Marketing & e-NAM Mandi Advisor helping smallholder farmers get transparent, fair value from verified buyers. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedTargetRange: { type: Type.STRING },
              sellingVerdict: { type: Type.STRING },
              extraProfitEstimateNote: { type: Type.STRING },
              qualityChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'recommendedTargetRange',
              'sellingVerdict',
              'extraProfitEstimateNote',
              'qualityChecklist',
              'spokenSummary',
            ],
          },
        },
      });

      const parsed = parseJsonSafe(
        response.text,
        'Could not generate buyer negotiation brief.'
      ) as Record<string, unknown>;
      res.json({ ok: true, source: 'live_ai', ...parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
}
