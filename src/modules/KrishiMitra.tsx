import { useEffect, useState } from 'react';
import {
  Sprout,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  FileUp,
  Calculator,
  ShieldCheck,
  ClipboardList,
  Activity,
  BookmarkPlus,
  Tractor,
  Store,
} from 'lucide-react';
import type {
  DiseaseDiagnosis,
  Language,
  SoilAdvisory,
  SoilCardExtraction,
} from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import {
  CROP_OPTIONS,
  calculateFertilizerPlan,
  type AreaUnit,
  type CropType,
  type FertilizerCalculation,
} from '../utils/fertilizer';
import { CameraUploadBox } from '../components/CameraUploadBox';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { compressFileForUpload } from '../utils/imageCompression';
import {
  getTodayDateKey,
  inferSeverityFromText,
  loadCropHealthStore,
  saveCropHealthStore,
  type CropHealthStore,
} from '../utils/cropHealthStorage';
import { CropHealthMonitor } from './CropHealthMonitor';
import { RojgarBazar } from './RojgarBazar';
import { MandiPriceBoard } from '../components/krishi/MandiPriceBoard';
import { AiCropRecommendationPanel } from '../components/krishi/AiCropRecommendationPanel';
import { AiDiseasePredictorPanel } from '../components/krishi/AiDiseasePredictorPanel';
import { OfflineDemoModeBar } from '../components/OfflineDemoModeBar';
import { SubTabGrid } from '../components/SubTabGrid';

interface KrishiMitraProps {
  lang: Language;
  initialTab?: 'disease' | 'soil' | 'monitor' | 'mandi' | 'bazaar';
}

const DEMO_RICE_BLAST_IMAGE_URL = '/src/assets/images/demo_rice_blast_1795058840624.jpg';

const DEMO_RICE_BLAST_DIAGNOSIS: Record<Language, DiseaseDiagnosis> = {
  en: {
    diseaseName: 'Rice Blast (Leaf Blast)',
    scientificName: 'Magnaporthe oryzae (syn. Pyricularia oryzae)',
    isHealthy: false,
    confidenceLevel: 'High',
    confidencePercent: 94,
    severity: 'Moderate to High — Immediate Spray Recommended',
    symptomsObserved:
      'Distinct spindle-shaped (diamond-shaped) lesions with pale ash-gray centers and dark reddish-brown margins along the paddy leaf blade, characteristic of active Leaf Blast fungal infection under humid conditions.',
    organicRemedies: [
      'Spray Pseudomonas fluorescens (bio-fungicide) at 10 g per liter of water during early morning or late evening.',
      'Apply Neem Oil (Azadirachtin 1500 ppm) at 3 ml per liter of water mixed with a pinch of mild soap sticker to slow spore spread.',
      'Drain excess standing water briefly if possible and avoid applying extra Urea top-dressing until leaf lesions dry up.',
    ],
    chemicalRemedies: [
      {
        name: 'Tricyclazole 75% WP (Beam / Baan)',
        dosagePerLiter: '0.6 g per liter of water (120 g in 200 L/acre)',
        applicationMethod:
          'Spray uniformly over foliage in the evening; repeat once after 10–12 days if humid weather persists.',
      },
      {
        name: 'Isoprothiolane 40% EC (Fujione)',
        dosagePerLiter: '1.5 ml per liter of water (300 ml in 200 L/acre)',
        applicationMethod:
          'Effective systemic alternative at tillering or panicle initiation stage; use clean water and hollow-cone nozzle.',
      },
      {
        name: 'Carbendazim 50% WP (Bavistin)',
        dosagePerLiter: '1.0 g per liter of water (200 g in 200 L/acre)',
        applicationMethod:
          'Broad-spectrum protective spray when Tricyclazole is unavailable; maintain 15-day pre-harvest interval.',
      },
    ],
    preventiveMeasures: [
      'Treat paddy seeds before nursery sowing with Carbendazim 50% WP (2 g/kg seed) or Tricyclazole 75% WP (1 g/kg seed).',
      'Apply Nitrogen (Urea) in 3 split doses rather than heavy single doses, as excess nitrogen triggers blast outbreaks.',
      'Use blast-tolerant Odisha paddy varieties (such as Swarna Sub-1, Lalat, or CR Dhan series) and remove infected straw after harvest.',
    ],
    spokenSummary:
      'Rice Blast disease detected with 94 percent confidence. Distinct diamond-shaped gray spots with brown borders are visible. Spray Tricyclazole 75 percent WP at 0.6 grams per liter of water immediately, and pause extra Urea application until the crop recovers.',
  },
  or: {
    diseaseName: 'ଧାନ ବ୍ଲାଷ୍ଟ ରୋଗ (Rice Blast)',
    scientificName: 'ମ୍ୟାଗ୍ନାପୋର୍ଥେ ଓରିଜେ (Magnaporthe oryzae)',
    isHealthy: false,
    confidenceLevel: 'ଅଧିକ (High)',
    confidencePercent: 94,
    severity: 'ମଧ୍ୟମରୁ ଅଧିକ — ତୁରନ୍ତ ସିଞ୍ଚନ ଆବଶ୍ୟକ',
    symptomsObserved:
      'ଧାନ ପତ୍ରରେ ଆଖି ବା ତର୍କୁ ଆକୃତିର (spindle-shaped) ଦାଗ ଦେଖାଯାଉଛି, ଯାହାର ମଝି ଅଂଶ ପାଉଁଶିଆ-ଧଳା ଏବଂ ଧାର ଗାଢ଼ ଲାଲ୍-ବାଦାମୀ ରଙ୍ଗର। ଆର୍ଦ୍ର ପାଣିପାଗରେ ଏହା ସକ୍ରିୟ ଧାନ ବ୍ଲାଷ୍ଟ (Leaf Blast) ଫିମ୍ପି ରୋଗର ସ୍ପଷ୍ଟ ଲକ୍ଷଣ।',
    organicRemedies: [
      'ସକାଳୁ କିମ୍ବା ସନ୍ଧ୍ୟା ସମୟରେ ସିଉଡୋମୋନାସ୍ ଫ୍ଲୋରେସେନ୍ସ (Pseudomonas fluorescens) ପ୍ରତି ଲିଟର ପାଣିରେ ୧୦ ଗ୍ରାମ୍ ମିଶାଇ ସିଞ୍ଚନ କରନ୍ତୁ।',
      'ରୋଗ ବ୍ୟାପିବା ରୋକିବା ପାଇଁ ନିମ୍ବ ତେଲ (Neem Oil / Azadirachtin 1500 ppm) ପ୍ରତି ଲିଟର ପାଣିରେ ୩ ମି.ଲି. ମିଶାଇ ସିଞ୍ଚନ କରନ୍ତୁ।',
      'ରୋଗ ନିୟନ୍ତ୍ରଣ ନହେବା ପର୍ଯ୍ୟନ୍ତ ଜମିରେ ଅଧିକ ୟୁରିଆ (Urea) ସାର ପ୍ରୟୋଗ ବନ୍ଦ ରଖନ୍ତୁ।',
    ],
    chemicalRemedies: [
      {
        name: 'ଟ୍ରାଇସାଇକ୍ଲାଜୋଲ୍ ୭୫% ଡବ୍ଲ୍ୟୁ.ପି. (Tricyclazole 75% WP)',
        dosagePerLiter: '୦.୬ ଗ୍ରାମ୍ ପ୍ରତି ଲିଟର ପାଣି (ଏକର ପ୍ରତି ୧୨୦ ଗ୍ରାମ୍)',
        applicationMethod:
          'ସନ୍ଧ୍ୟା ସମୟରେ ପତ୍ର ଉପରେ ଭଲ ଭାବେ ସିଞ୍ଚନ କରନ୍ତୁ; ମେଘୁଆ ପାଗ ରହିଲେ ୧୦-୧୨ ଦିନ ପରେ ଆଉଥରେ ସିଞ୍ଚନ କରନ୍ତୁ।',
      },
      {
        name: 'ଆଇସୋପ୍ରୋଥିଓଲେନ୍ ୪୦% ଇ.ସି. (Isoprothiolane 40% EC)',
        dosagePerLiter: '୧.୫ ମି.ଲି. ପ୍ରତି ଲିଟର ପାଣି (ଏକର ପ୍ରତି ୩୦୦ ମି.ଲି.)',
        applicationMethod:
          'ପିଲ ହେବା କିମ୍ବା ଥୋଡ଼ ଅବସ୍ଥାରେ ଅତ୍ୟନ୍ତ ପ୍ରଭାବଶାଳୀ; ସଫା ପାଣିରେ ମିଶାଇ ସିଞ୍ଚନ କରନ୍ତୁ।',
      },
      {
        name: 'କାର୍ବେଣ୍ଡାଜିମ୍ ୫୦% ଡବ୍ଲ୍ୟୁ.ପି. (Carbendazim 50% WP)',
        dosagePerLiter: '୧.୦ ଗ୍ରାମ୍ ପ୍ରତି ଲିଟର ପାଣି (ଏକର ପ୍ରତି ୨୦୦ ଗ୍ରାମ୍)',
        applicationMethod:
          'ଟ୍ରାଇସାଇକ୍ଲାଜୋଲ୍ ନମିଳିଲେ ବିକଳ୍ପ ଭାବେ ସିଞ୍ଚନ କରନ୍ତୁ; ଅମଳର ଅତି କମ୍‌ରେ ୧୫ ଦିନ ପୂର୍ବରୁ ସିଞ୍ଚନ ବନ୍ଦ କରନ୍ତୁ।',
      },
    ],
    preventiveMeasures: [
      'ତଳି ପକାଇବା ପୂର୍ବରୁ ପ୍ରତି କିଲୋ ବିହନରେ ୨ ଗ୍ରାମ୍ କାର୍ବେଣ୍ଡାଜିମ୍ (Carbendazim 50% WP) ମିଶାଇ ବିହନ ବିଶୋଧନ କରନ୍ତୁ।',
      'ଏକାଥରକେ ଅଧିକ ୟୁରିଆ ନଦେଇ ୩ଟି ଭାଗରେ ବିଭକ୍ତ କରି ପ୍ରୟୋଗ କରନ୍ତୁ।',
      'ରୋଗ ପ୍ରତିରୋଧୀ ଧାନ କିସମ (ଯଥା: ସ୍ୱର୍ଣ୍ଣ ସବ୍-୧, ଲଲାଟ) ଚାଷ କରନ୍ତୁ ଏବଂ ଅମଳ ପରେ ରୋଗାକ୍ରାନ୍ତ ନଡ଼ା ନଷ୍ଟ କରନ୍ତୁ।',
    ],
    spokenSummary:
      'ଆପଣଙ୍କ ଧାନ ପତ୍ରରେ ଧାନ ବ୍ଲାଷ୍ଟ ରୋଗ (Rice Blast) ୯୪ ପ୍ରତିଶତ ନିଶ୍ଚିତତା ସହ ଚିହ୍ନଟ ହୋଇଛି। ତୁରନ୍ତ ପ୍ରତି ଲିଟର ପାଣିରେ ୦.୬ ଗ୍ରାମ୍ ଟ୍ରାଇସାଇକ୍ଲାଜୋଲ୍ (Tricyclazole 75% WP) ମିଶାଇ ସନ୍ଧ୍ୟାରେ ସିଞ୍ଚନ କରନ୍ତୁ ଏବଂ ୟୁରିଆ ସାର ସାମୟିକ ଭାବେ ବନ୍ଦ ରଖନ୍ତୁ।',
  },
};

export function KrishiMitra({ lang, initialTab = 'disease' }: KrishiMitraProps) {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<'disease' | 'soil' | 'monitor' | 'mandi' | 'bazaar'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Shared Crop Health Monitor store (persisted offline in localStorage)
  const [healthStore, setHealthStore] = useState<CropHealthStore>(() => loadCropHealthStore());
  const [savePlotId, setSavePlotId] = useState<string>(
    () => loadCropHealthStore().plots[0]?.id ?? ''
  );
  const [savedToMonitor, setSavedToMonitor] = useState(false);

  const handleUpdateHealthStore = (next: CropHealthStore) => {
    setHealthStore(next);
    saveCropHealthStore(next);
    if (!next.plots.some((p) => p.id === savePlotId) && next.plots.length > 0) {
      setSavePlotId(next.plots[0].id);
    }
  };

  // Sub-tab A: Disease Doctor state
  const [cropHint, setCropHint] = useState<CropType>('paddy');
  const [leafImage, setLeafImage] = useState<string | null>(null);
  const [leafFileName, setLeafFileName] = useState<string | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diseaseResult, setDiseaseResult] = useState<DiseaseDiagnosis | null>(null);
  const [diseaseError, setDiseaseError] = useState<string | null>(null);

  // Sub-tab B: Soil Health & Fertilizer Calculator state
  const [soilCardData, setSoilCardData] = useState<string | null>(null);
  const [soilCardFileName, setSoilCardFileName] = useState<string | null>(null);
  const [extractingSoil, setExtractingSoil] = useState(false);
  const [soilExtractNote, setSoilExtractNote] = useState<string | null>(null);
  const [soilError, setSoilError] = useState<string | null>(null);

  const [soilCrop, setSoilCrop] = useState<CropType>('paddy');
  const [landArea, setLandArea] = useState<string>('2');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('acres');
  const [nitrogen, setNitrogen] = useState<string>('220');
  const [phosphorus, setPhosphorus] = useState<string>('12');
  const [potassium, setPotassium] = useState<string>('145');
  const [ph, setPh] = useState<string>('5.8');
  const [organicCarbon, setOrganicCarbon] = useState<string>('0.48');

  const [calcResult, setCalcResult] = useState<FertilizerCalculation | null>(() =>
    calculateFertilizerPlan({
      crop: 'paddy',
      area: 2,
      unit: 'acres',
      nitrogen: 220,
      phosphorus: 12,
      potassium: 145,
      ph: 5.8,
      organicCarbon: 0.48,
    })
  );
  const [soilAdvisory, setSoilAdvisory] = useState<SoilAdvisory | null>(null);
  const [loadingAdvisory, setLoadingAdvisory] = useState(false);
  const [isDemoDisease, setIsDemoDisease] = useState(false);
  const [isDemoSoil, setIsDemoSoil] = useState(false);

  useEffect(() => {
    if (isDemoDisease) {
      setDiseaseResult(DEMO_RICE_BLAST_DIAGNOSIS[lang]);
    }
    if (isDemoSoil) {
      setSoilExtractNote(t.krishi.demoSoilNote);
    }
  }, [lang, isDemoDisease, isDemoSoil, t.krishi.demoSoilNote]);

  const handleLoadDemoDisease = async () => {
    setDiseaseError(null);
    setSavedToMonitor(false);
    setCropHint('paddy');
    setLeafFileName('demo-rice-blast-leaf.jpg');
    setIsDemoDisease(true);
    setDiseaseResult(DEMO_RICE_BLAST_DIAGNOSIS[lang]);
    try {
      const resp = await fetch(DEMO_RICE_BLAST_IMAGE_URL);
      const blob = await resp.blob();
      const compressed = await compressFileForUpload(blob);
      setLeafImage(compressed);
    } catch {
      setLeafImage(DEMO_RICE_BLAST_IMAGE_URL);
    }
  };

  const handleLoadDemoSoil = () => {
    setSoilError(null);
    setIsDemoSoil(true);
    setSoilCrop('paddy');
    setLandArea('3');
    setAreaUnit('acres');
    setNitrogen('195');
    setPhosphorus('9.5');
    setPotassium('142');
    setPh('5.6');
    setOrganicCarbon('0.42');
    setSoilExtractNote(t.krishi.demoSoilNote);
    setSoilAdvisory(null);
    setCalcResult(
      calculateFertilizerPlan({
        crop: 'paddy',
        area: 3,
        unit: 'acres',
        nitrogen: 195,
        phosphorus: 9.5,
        potassium: 142,
        ph: 5.6,
        organicCarbon: 0.42,
      })
    );
  };

  const handleDiagnose = async () => {
    if (!leafImage) return;
    setIsDemoDisease(false);
    setSavedToMonitor(false);
    setDiagnosing(true);
    setDiseaseError(null);
    setDiseaseResult(null);

    try {
      const cropLabel =
        CROP_OPTIONS.find((c) => c.id === cropHint)?.labelEn || 'Paddy / Rice';
      const resp = await fetch('/api/krishi/disease', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: leafImage, cropHint: cropLabel, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Diagnosis failed');
      }
      setDiseaseResult(data as DiseaseDiagnosis);
    } catch (err) {
      setDiseaseError(err instanceof Error ? err.message : 'Unable to diagnose leaf.');
    } finally {
      setDiagnosing(false);
    }
  };

  const handleSaveDiagnosisToPlot = () => {
    if (!diseaseResult) return;
    const targetPlotId = savePlotId || healthStore.plots[0]?.id;
    if (!targetPlotId) return;
    const firstChem = diseaseResult.chemicalRemedies[0];
    const treatmentSummary = firstChem
      ? `${firstChem.name} (${firstChem.dosagePerLiter})`
      : diseaseResult.organicRemedies[0] ?? '';

    handleUpdateHealthStore({
      ...healthStore,
      logs: [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          plotId: targetPlotId,
          date: getTodayDateKey(),
          crop: cropHint,
          diseaseName: diseaseResult.isHealthy
            ? lang === 'or'
              ? 'ସୁସ୍ଥ ଫସଲ ଯାଞ୍ଚ'
              : 'Healthy Crop Check'
            : diseaseResult.diseaseName,
          severity: inferSeverityFromText(diseaseResult.severity, diseaseResult.isHealthy),
          status: diseaseResult.isHealthy ? 'recovered' : 'active',
          treatmentUsed: treatmentSummary,
          notes: diseaseResult.symptomsObserved,
          confidencePercent: diseaseResult.confidencePercent,
          source: 'ai_scan',
          createdAt: Date.now(),
        },
        ...healthStore.logs,
      ],
    });
    setSavedToMonitor(true);
  };

  const handleExtractSoilCard = async () => {
    if (!soilCardData) return;
    setIsDemoSoil(false);
    setExtractingSoil(true);
    setSoilError(null);
    setSoilExtractNote(null);

    try {
      const resp = await fetch('/api/krishi/soil-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileData: soilCardData, lang }),
      });
      const data = (await resp.json()) as SoilCardExtraction & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to read Soil Health Card');
      }
      if (data.nitrogen !== null && data.nitrogen !== undefined) setNitrogen(String(data.nitrogen));
      if (data.phosphorus !== null && data.phosphorus !== undefined)
        setPhosphorus(String(data.phosphorus));
      if (data.potassium !== null && data.potassium !== undefined)
        setPotassium(String(data.potassium));
      if (data.ph !== null && data.ph !== undefined) setPh(String(data.ph));
      if (data.organicCarbon !== null && data.organicCarbon !== undefined)
        setOrganicCarbon(String(data.organicCarbon));

      setSoilExtractNote(data.notes);
      // Immediately recalculate using extracted numbers
      const nextCalc = calculateFertilizerPlan({
        crop: soilCrop,
        area: Number(landArea) || 1,
        unit: areaUnit,
        nitrogen: data.nitrogen ?? Number(nitrogen),
        phosphorus: data.phosphorus ?? Number(phosphorus),
        potassium: data.potassium ?? Number(potassium),
        ph: data.ph ?? Number(ph),
        organicCarbon: data.organicCarbon ?? Number(organicCarbon),
      });
      setCalcResult(nextCalc);
    } catch (err) {
      setSoilError(err instanceof Error ? err.message : 'Failed to extract soil card data.');
    } finally {
      setExtractingSoil(false);
    }
  };

  const handleCalculateFertilizer = (e: React.FormEvent) => {
    e.preventDefault();
    setSoilError(null);
    const plan = calculateFertilizerPlan({
      crop: soilCrop,
      area: Number(landArea) || 1,
      unit: areaUnit,
      nitrogen: Number(nitrogen) || 0,
      phosphorus: Number(phosphorus) || 0,
      potassium: Number(potassium) || 0,
      ph: Number(ph) || 6.5,
      organicCarbon: Number(organicCarbon) || 0.5,
    });
    setCalcResult(plan);
    setSoilAdvisory(null);
  };

  const handleFetchSoilAdvisory = async () => {
    if (!calcResult) return;
    setLoadingAdvisory(true);
    setSoilError(null);

    try {
      const cropLabel =
        CROP_OPTIONS.find((c) => c.id === soilCrop)?.labelEn || 'Paddy / Rice';
      const resp = await fetch('/api/krishi/soil-advisory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop: cropLabel,
          area: Number(landArea) || 1,
          unit: areaUnit,
          nitrogen: Number(nitrogen) || 0,
          phosphorus: Number(phosphorus) || 0,
          potassium: Number(potassium) || 0,
          ph: Number(ph) || 6.5,
          organicCarbon: Number(organicCarbon) || 0.5,
          fertilizers: {
            ureaKg: calcResult.ureaKg,
            dapKg: calcResult.dapKg,
            mopKg: calcResult.mopKg,
            zincKg: calcResult.zincKg,
          },
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate advice');
      setSoilAdvisory(data as SoilAdvisory);
    } catch (err) {
      setSoilError(err instanceof Error ? err.message : 'Failed to generate AI schedule.');
    } finally {
      setLoadingAdvisory(false);
    }
  };

  const statusLabel = (s: 'low' | 'medium' | 'high') =>
    s === 'low' ? t.krishi.statusLow : s === 'high' ? t.krishi.statusHigh : t.krishi.statusMedium;

  const phStatusLabel = (s: 'acidic' | 'neutral' | 'alkaline') =>
    s === 'acidic' ? t.krishi.phAcidic : s === 'alkaline' ? t.krishi.phAlkaline : t.krishi.phNeutral;

  const buildDiseaseSpeechText = (d: DiseaseDiagnosis) => {
    const chemText = d.chemicalRemedies
      .map((c) => `${c.name}: ${c.dosagePerLiter}. ${c.applicationMethod}`)
      .join('. ');
    return `${d.diseaseName}. ${d.spokenSummary}. ${t.krishi.organicRemedies}: ${d.organicRemedies.join(
      '. '
    )}. ${t.krishi.chemicalRemedies}: ${chemText}`;
  };

  const buildFertilizerSpeechText = (c: FertilizerCalculation, adv: SoilAdvisory | null) => {
    const base =
      `${t.krishi.fertilizerPlanTitle}: ${t.krishi.urea} ${c.ureaKg} ${t.krishi.kgUnit} (${c.ureaBags} ${t.krishi.bags50kg}), ` +
      `${t.krishi.dap} ${c.dapKg} ${t.krishi.kgUnit} (${c.dapBags} ${t.krishi.bags50kg}), ` +
      `${t.krishi.mop} ${c.mopKg} ${t.krishi.kgUnit} (${c.mopBags} ${t.krishi.bags50kg}), ` +
      `${t.krishi.zinc} ${c.zincKg} ${t.krishi.kgUnit}.`;
    return adv ? `${base} ${adv.spokenSummary}` : base;
  };

  return (
    <div className="space-y-6">
      {/* Structured 5-Tool Sub-Tab Grid */}
      <div className="app-elevated-card p-3.5 sm:p-4 space-y-3">
        <p className="text-xs sm:text-sm font-bold text-emerald-800 px-1">
          {t.modules.krishi.subtitle}
        </p>

        <SubTabGrid
          activeId={activeTab}
          onSelect={setActiveTab}
          ariaLabel={t.modules.krishi.title}
          items={[
            {
              id: 'disease',
              label: t.krishi.tabDisease,
              subtitle:
                lang === 'or'
                  ? 'ଫଟୋ ରୋଗ ଓ AI ପୂର୍ବାନୁମାନ'
                  : 'Leaf AI & Outbreak Predictor',
              icon: Sprout,
              iconBg: 'bg-emerald-600 text-white',
              activeCardClass:
                'bg-emerald-900 text-white border-emerald-950 shadow-md shadow-emerald-950/15',
            },
            {
              id: 'soil',
              label: t.krishi.tabSoil,
              subtitle:
                lang === 'or'
                  ? 'ମାଟି ରିପୋର୍ଟ ଓ AI ଫସଲ ପରାମର୍ଶ'
                  : 'Soil Report & Crop AI',
              icon: FlaskConical,
              iconBg: 'bg-amber-600 text-white',
              activeCardClass:
                'bg-amber-800 text-white border-amber-900 shadow-md shadow-amber-950/15',
            },
            {
              id: 'monitor',
              label: t.krishi.tabMonitor,
              subtitle: lang === 'or' ? 'ଫସଲ ସ୍ୱାସ୍ଥ୍ୟ ଟ୍ରାକର୍' : 'Plot health tracking',
              icon: Activity,
              iconBg: 'bg-teal-600 text-white',
              activeCardClass:
                'bg-teal-900 text-white border-teal-950 shadow-md shadow-teal-950/15',
            },
            {
              id: 'mandi',
              label: t.krishi.tabMandi,
              subtitle:
                lang === 'or'
                  ? 'ମଣ୍ଡି ଦର, MSP ଓ କ୍ରେତା ସଂଯୋଗ'
                  : 'Rates, MSP & Buyer Connect',
              icon: Store,
              iconBg: 'bg-indigo-600 text-white',
              activeCardClass:
                'bg-indigo-900 text-white border-indigo-950 shadow-md shadow-indigo-950/15',
            },
            {
              id: 'bazaar',
              label: lang === 'or' ? 'ସେବା ଓ ବଜାର' : 'Seva & Bazaar',
              subtitle: lang === 'or' ? 'ଯନ୍ତ୍ରପାତି ଓ ସ୍ଥାନୀୟ ସେବା' : 'Equipment & local services',
              icon: Tractor,
              iconBg: 'bg-orange-600 text-white',
              activeCardClass:
                'bg-orange-800 text-white border-orange-900 shadow-md shadow-orange-950/15',
            },
          ]}
        />

        <OfflineDemoModeBar lang={lang} compact />
      </div>

      <div key={activeTab} className="app-view-enter">

      {/* SUB-TAB A: RICE & CROP DISEASE DOCTOR + CONTINUOUS AI DISEASE PREDICTOR */}
      {activeTab === 'disease' && (
        <div className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <label
                htmlFor="krishi-crop-select"
                className="block text-sm font-semibold text-slate-800 mb-2"
              >
                {t.krishi.cropSelectLabel}
              </label>
              <select
                id="krishi-crop-select"
                value={cropHint}
                onChange={(e) => setCropHint(e.target.value as CropType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 min-h-[48px]"
              >
                {CROP_OPTIONS.map((crop) => (
                  <option key={crop.id} value={crop.id}>
                    {lang === 'or' ? crop.labelOr : crop.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <CameraUploadBox
              lang={lang}
              value={leafImage}
              fileName={leafFileName}
              onChange={(data, name) => {
                setIsDemoDisease(false);
                setLeafImage(data);
                setLeafFileName(name || null);
                setDiseaseResult(null);
                setDiseaseError(null);
              }}
              accept="image/*"
              helperText={t.krishi.diseasePrompt}
            />

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={!leafImage || diagnosing}
                onClick={handleDiagnose}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-4 text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer min-h-[54px]"
              >
                {diagnosing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{t.krishi.diagnosing}</span>
                  </>
                ) : (
                  <>
                    <Sprout className="w-5 h-5" />
                    <span>{t.krishi.diagnoseBtn}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleLoadDemoDisease}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 text-emerald-950 px-5 py-3 text-sm font-semibold hover:bg-emerald-100 transition-colors cursor-pointer min-h-[46px]"
              >
                <ClipboardList className="w-4 h-4 shrink-0 text-emerald-800" />
                <span>{t.krishi.loadDemoDiseaseBtn}</span>
              </button>
            </div>

            {diseaseError && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900"
              >
                {t.errorPrefix} {diseaseError}
              </div>
            )}
          </section>

          <section className="lg:col-span-7">
            {diseaseResult ? (
              <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      {diseaseResult.isHealthy ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-amber-700" />
                      )}
                      <span
                        className={
                          diseaseResult.isHealthy ? 'text-emerald-800' : 'text-amber-800'
                        }
                      >
                        {diseaseResult.isHealthy ? t.krishi.healthyCrop : diseaseResult.severity}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-700 font-mono-tabular">
                        {t.krishi.confidence}: {diseaseResult.confidenceLevel} (
                        {diseaseResult.confidencePercent}%)
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900">
                      {diseaseResult.diseaseName}
                    </h2>
                    <p className="text-sm italic text-slate-600">{diseaseResult.scientificName}</p>
                  </div>

                  <ReadAloudButton text={buildDiseaseSpeechText(diseaseResult)} lang={lang} />
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900 mb-2">{t.krishi.symptoms}</h3>
                  <p className="text-base text-slate-700 leading-relaxed">
                    {diseaseResult.symptomsObserved}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-5">
                  <h3 className="text-base font-bold text-emerald-900 mb-3">
                    {t.krishi.organicRemedies}
                  </h3>
                  <ul className="space-y-2.5 text-slate-800">
                    {diseaseResult.organicRemedies.map((item, idx) => (
                      <li key={idx} className="flex gap-3 text-base">
                        <span className="font-mono-tabular font-semibold text-emerald-800 shrink-0">
                          {idx + 1}.
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-slate-100 pt-5">
                  <h3 className="text-base font-bold text-slate-900 mb-3">
                    {t.krishi.chemicalRemedies}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
                          <th className="py-3 px-4">{t.krishi.chemicalRemedies}</th>
                          <th className="py-3 px-4">{t.krishi.dosagePerLiter}</th>
                          <th className="py-3 px-4">{t.krishi.application}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm sm:text-base">
                        {diseaseResult.chemicalRemedies.map((chem, idx) => (
                          <tr key={idx} className="bg-white">
                            <td className="py-3.5 px-4 font-semibold text-slate-900">
                              {chem.name}
                            </td>
                            <td className="py-3.5 px-4 font-mono-tabular font-semibold text-emerald-900">
                              {chem.dosagePerLiter}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {chem.applicationMethod}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-5">
                  <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-800" />
                    <span>{t.krishi.preventiveMeasures}</span>
                  </h3>
                  <ul className="space-y-2 text-slate-700 text-base">
                    {diseaseResult.preventiveMeasures.map((measure, idx) => (
                      <li key={idx} className="flex gap-3">
                        <span className="text-slate-400 font-semibold">—</span>
                        <span>{measure}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* One-click save to Crop Health Monitor timeline */}
                <div className="border-t border-slate-200 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <select
                      aria-label={lang === 'or' ? 'ଜମି ବାଛନ୍ତୁ' : 'Select farm plot'}
                      value={savePlotId || healthStore.plots[0]?.id || ''}
                      onChange={(e) => {
                        setSavePlotId(e.target.value);
                        setSavedToMonitor(false);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                    >
                      {healthStore.plots.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleSaveDiagnosisToPlot}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
                    >
                      <BookmarkPlus className="w-4 h-4 shrink-0" />
                      <span>
                        {savedToMonitor
                          ? lang === 'or'
                            ? 'ସମୟରେଖାରେ ସେଭ୍ ହେଲା ✓'
                            : 'Saved to Timeline ✓'
                          : lang === 'or'
                          ? 'ଜମି ସମୟରେଖାରେ ସେଭ୍ କରନ୍ତୁ'
                          : 'Save to Plot Timeline'}
                      </span>
                    </button>
                  </div>

                  {savedToMonitor && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('monitor')}
                      className="text-sm font-semibold text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {lang === 'or' ? 'ସ୍ୱାସ୍ଥ୍ୟ ନିରୀକ୍ଷଣ ଦେଖନ୍ତୁ →' : 'View Crop Health Monitor →'}
                    </button>
                  )}
                </div>
              </article>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="relative h-56 w-full bg-emerald-950">
                  <img
                    src="/src/assets/images/module_krishi_paddy_1795049037722.jpg"
                    alt="Healthy green paddy leaves"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent flex items-end p-6">
                    <div className="text-white">
                      <p className="text-lg font-bold">{t.krishi.tabDisease}</p>
                      <p className="text-sm text-slate-200 mt-1">{t.krishi.diseasePrompt}</p>
                    </div>
                  </div>
                </div>
                <div className="p-6 text-sm text-slate-600 space-y-2">
                  <p>
                    {lang === 'or'
                      ? 'ଧାନ ବ୍ଲାଷ୍ଟ (Rice Blast), ବାଦାମୀ ଦାଗ (Brown Spot), ପତ୍ର ପୋଡ଼ା (Bacterial Leaf Blight), ଏବଂ କାଣ୍ଡ ପଚା (Sheath Blight) ଭଳି ରୋଗକୁ ତୁରନ୍ତ ଚିହ୍ନଟ କରନ୍ତୁ।'
                      : 'Supports identification of Rice Blast, Brown Spot, Bacterial Leaf Blight, Sheath Blight, False Smut, and major vegetable or grain leaf diseases.'}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Embedded AI Crop Disease Predictor continuously fusing Weather + Soil + Uploaded Crop Image */}
        <AiDiseasePredictorPanel
          lang={lang}
          cropLabel={
            CROP_OPTIONS.find((c) => c.id === cropHint)?.[lang === 'or' ? 'labelOr' : 'labelEn'] ||
            'Paddy / Rice'
          }
          soil={{
            nitrogen: Number(nitrogen) || 210,
            phosphorus: Number(phosphorus) || 16,
            potassium: Number(potassium) || 145,
            ph: Number(ph) || 5.8,
            organicCarbon: Number(organicCarbon) || 0.42,
          }}
          leafImage={leafImage}
          onLoadDemoLeaf={handleLoadDemoDisease}
        />
        </div>
      )}

      {/* SUB-TAB B: SOIL HEALTH & FERTILIZER CALCULATOR */}
      {activeTab === 'soil' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-5 space-y-6">
            {/* Soil Card AI Extractor */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-start gap-3">
                <FileUp className="w-5 h-5 text-emerald-800 mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {t.krishi.soilCardUploadTitle}
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">{t.krishi.soilCardUploadDesc}</p>
                </div>
              </div>

              <CameraUploadBox
                lang={lang}
                value={soilCardData}
                fileName={soilCardFileName}
                onChange={(data, name) => {
                  setSoilCardData(data);
                  setSoilCardFileName(name || null);
                  setSoilExtractNote(null);
                  setSoilError(null);
                }}
                accept="image/*,application/pdf"
              />

              {soilCardData && (
                <button
                  type="button"
                  disabled={extractingSoil}
                  onClick={handleExtractSoilCard}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-3.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer min-h-[48px]"
                >
                  {extractingSoil ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.krishi.extractingSoil}</span>
                    </>
                  ) : (
                    <span>{t.krishi.extractBtn}</span>
                  )}
                </button>
              )}

              {soilExtractNote && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium">
                  {soilExtractNote}
                </p>
              )}
            </div>

            {/* Manual Soil Inputs Form */}
            <form
              onSubmit={handleCalculateFertilizer}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">{t.krishi.manualEntryTitle}</h2>
                <button
                  type="button"
                  onClick={handleLoadDemoSoil}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-emerald-100 transition-colors cursor-pointer min-h-[40px]"
                >
                  <ClipboardList className="w-4 h-4 shrink-0 text-emerald-800" />
                  <span>{t.krishi.loadDemoSoilBtn}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.cropSelectLabel}
                  </label>
                  <select
                    value={soilCrop}
                    onChange={(e) => setSoilCrop(e.target.value as CropType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 min-h-[46px]"
                  >
                    {CROP_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'or' ? c.labelOr : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.landAreaLabel}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={landArea}
                    onChange={(e) => setLandArea(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {lang === 'or' ? 'ଏକକ' : 'Area Unit'}
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setAreaUnit('acres')}
                      className={`py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                        areaUnit === 'acres'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.krishi.unitAcres}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAreaUnit('hectares')}
                      className={`py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                        areaUnit === 'hectares'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.krishi.unitHectares}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.nitrogenLabel}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={nitrogen}
                    onChange={(e) => setNitrogen(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.phosphorusLabel}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={phosphorus}
                    onChange={(e) => setPhosphorus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.potassiumLabel}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={potassium}
                    onChange={(e) => setPotassium(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.phLabel}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="3"
                    max="10"
                    value={ph}
                    onChange={(e) => setPh(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.krishi.ocLabel}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="5"
                    value={organicCarbon}
                    onChange={(e) => setOrganicCarbon(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-base font-semibold hover:bg-emerald-900 transition-colors cursor-pointer min-h-[52px]"
              >
                <Calculator className="w-5 h-5" />
                <span>{t.krishi.calculateBtn}</span>
              </button>
            </form>

            {soilError && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900"
              >
                {t.errorPrefix} {soilError}
              </div>
            )}
          </section>

          {/* Right side: Exact Fertilizer Quantities + AI Split Schedule */}
          <section className="lg:col-span-7 space-y-6">
            {calcResult && (
              <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">
                      {t.krishi.fertilizerPlanTitle}
                    </h2>
                    <p className="text-sm text-slate-600 mt-1 font-mono-tabular">
                      {calcResult.areaInAcres} {t.krishi.unitAcres} ({calcResult.areaInHectares}{' '}
                      {t.krishi.unitHectares}) · N: {statusLabel(calcResult.nStatus)} · P:{' '}
                      {statusLabel(calcResult.pStatus)} · K: {statusLabel(calcResult.kStatus)} ·
                      pH: {phStatusLabel(calcResult.phStatus)}
                    </p>
                  </div>
                  <ReadAloudButton
                    text={buildFertilizerSpeechText(calcResult, soilAdvisory)}
                    lang={lang}
                  />
                </div>

                {/* 4-column Fertilizer Table / Metrics Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <p className="text-sm font-semibold text-slate-600">{t.krishi.urea}</p>
                    <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
                      {calcResult.ureaKg} <span className="text-base font-medium">{t.krishi.kgUnit}</span>
                    </p>
                    <p className="text-sm text-emerald-800 font-semibold font-mono-tabular mt-1">
                      ≈ {calcResult.ureaBags} {t.krishi.bags50kg}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <p className="text-sm font-semibold text-slate-600">{t.krishi.dap}</p>
                    <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
                      {calcResult.dapKg} <span className="text-base font-medium">{t.krishi.kgUnit}</span>
                    </p>
                    <p className="text-sm text-emerald-800 font-semibold font-mono-tabular mt-1">
                      ≈ {calcResult.dapBags} {t.krishi.bags50kg}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <p className="text-sm font-semibold text-slate-600">{t.krishi.mop}</p>
                    <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
                      {calcResult.mopKg} <span className="text-base font-medium">{t.krishi.kgUnit}</span>
                    </p>
                    <p className="text-sm text-emerald-800 font-semibold font-mono-tabular mt-1">
                      ≈ {calcResult.mopBags} {t.krishi.bags50kg}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <p className="text-sm font-semibold text-slate-600">{t.krishi.zinc}</p>
                    <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
                      {calcResult.zincKg} <span className="text-base font-medium">{t.krishi.kgUnit}</span>
                    </p>
                    <p className="text-sm text-emerald-800 font-semibold font-mono-tabular mt-1">
                      ≈ {calcResult.zincPacks} {t.krishi.packs5kg}
                    </p>
                  </div>
                </div>

                {calcResult.limeNeededKg > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm sm:text-base text-amber-950 font-medium">
                    {lang === 'or'
                      ? `ମାଟି ଅମ୍ଳୀୟ ଅଛି (pH ${ph})। ଚଷା ସମୟରେ ପ୍ରାୟ ${calcResult.limeNeededKg} କି.ଗ୍ରା. କୃଷି ଚୂନ (Agricultural Lime) ମିଶାଇବା ଉଚିତ।`
                      : `Acidic soil detected (pH ${ph}). Apply approximately ${calcResult.limeNeededKg} kg of agricultural lime during final land preparation for your field area.`}
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={loadingAdvisory}
                    onClick={handleFetchSoilAdvisory}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-800 bg-emerald-50 text-emerald-950 px-5 py-3.5 text-sm font-semibold hover:bg-emerald-100 transition-colors cursor-pointer min-h-[48px]"
                  >
                    {loadingAdvisory ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t.krishi.calculatingAdvice}</span>
                      </>
                    ) : (
                      <span>{t.krishi.getAiScheduleBtn}</span>
                    )}
                  </button>
                </div>

                {soilAdvisory && (
                  <div className="border-t border-slate-200 pt-6 space-y-5">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 mb-3">
                        {t.krishi.splitScheduleTitle}
                      </h3>
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                        {soilAdvisory.splitSchedule.map((step, i) => (
                          <div key={i} className="p-4 bg-white">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h4 className="font-bold text-slate-900">{step.stage}</h4>
                              <span className="text-xs font-semibold text-emerald-800">
                                {step.timing}
                              </span>
                            </div>
                            <p className="text-sm sm:text-base text-slate-700 mt-1.5">
                              {step.instruction}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-slate-900 mb-2">
                        {t.krishi.soilHealthAdviceTitle}
                      </h3>
                      <p className="text-base text-slate-700 leading-relaxed">
                        {soilAdvisory.soilHealthAdvice}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            )}

            {/* Embedded AI Crop Recommendation Engine seamlessly after Soil Test Report */}
            <AiCropRecommendationPanel
              lang={lang}
              nitrogen={Number(nitrogen) || 210}
              phosphorus={Number(phosphorus) || 16}
              potassium={Number(potassium) || 145}
              ph={Number(ph) || 5.8}
              organicCarbon={Number(organicCarbon) || 0.42}
              landArea={Number(landArea) || 2}
              areaUnit={areaUnit}
            />
          </section>
        </div>
      )}

      {/* SUB-TAB C: CROP HEALTH MONITOR */}
      {activeTab === 'monitor' && (
        <CropHealthMonitor
          lang={lang}
          store={healthStore}
          onUpdateStore={handleUpdateHealthStore}
        />
      )}

      {/* SUB-TAB D: MANDI PRICE (ODISHA RMC RATES & MSP COMPARISON) */}
      {activeTab === 'mandi' && <MandiPriceBoard lang={lang} />}

      {/* SUB-TAB E: BAZAAR & SEVA MARKETPLACE (LABOR & MACHINERY RENTAL) */}
      {activeTab === 'bazaar' && <RojgarBazar lang={lang} />}
      </div>
    </div>
  );
}
