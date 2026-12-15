import { useMemo, useState } from 'react';
import {
  BrickWall,
  Landmark,
  HeartPulse,
  UtensilsCrossed,
  ArrowLeftRight,
  CheckCircle2,
  Calculator,
} from 'lucide-react';
import type { Language } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { MdmCalculator } from './MdmCalculator';
import { AiFinancialAdvisorPanel } from '../components/finance/AiFinancialAdvisorPanel';
import {
  calculateAge,
  calculateBmi,
  calculateConstructionEstimate,
  calculateDepositROI,
  calculateIncomeTax,
  convertUnitValue,
  DEFAULT_CURRENCY_UNITS,
  formatINR,
  LAND_UNITS,
  MASS_UNITS,
  type CompoundingFreq,
  type DepositType,
  type UnitCategory,
} from '../utils/calculatorEngine';

interface SmartCalculatorHubProps {
  lang: Language;
}

type CalcTab = 'construction' | 'finance' | 'health' | 'mdm';

export function SmartCalculatorHub({ lang }: SmartCalculatorHubProps) {
  const isOr = lang === 'or';
  const [activeTab, setActiveTab] = useState<CalcTab>('finance');

  /* ------------------------------------------------------------------------ */
  /* TAB 1: CONSTRUCTION ESTIMATOR STATE                                      */
  /* ------------------------------------------------------------------------ */
  const [wallLengthFt, setWallLengthFt] = useState(40);
  const [wallHeightFt, setWallHeightFt] = useState(10);
  const [wallThicknessInch, setWallThicknessInch] = useState<4.5 | 9>(9);
  const [deductionAreaSqFt, setDeductionAreaSqFt] = useState(35);
  const [mortarRatio, setMortarRatio] = useState<'1:4' | '1:5' | '1:6'>('1:5');
  const [includePlaster, setIncludePlaster] = useState(true);
  const [floorAreaSqFt, setFloorAreaSqFt] = useState(300);
  const [tileSizePreset, setTileSizePreset] = useState<'2x2' | '2x4' | '1x1' | '1.33x1.33'>('2x2');
  const [tileWastagePct, setTileWastagePct] = useState(10);
  const [brickRate, setBrickRate] = useState(9);
  const [cementBagRate, setCementBagRate] = useState(410);
  const [sandCftRate, setSandCftRate] = useState(65);
  const [tileSqFtRate, setTileSqFtRate] = useState(55);
  const [laborSqFtRate, setLaborSqFtRate] = useState(35);

  const construction = useMemo(() => {
    const [tw, tl] =
      tileSizePreset === '2x4'
        ? [2, 4]
        : tileSizePreset === '1x1'
        ? [1, 1]
        : tileSizePreset === '1.33x1.33'
        ? [1.33, 1.33]
        : [2, 2];

    return calculateConstructionEstimate({
      wallLengthFt,
      wallHeightFt,
      wallThicknessInch,
      deductionAreaSqFt,
      mortarRatio,
      includePlaster,
      floorAreaSqFt,
      tileWidthFt: tw,
      tileLengthFt: tl,
      tileWastagePct,
      brickRate,
      cementBagRate,
      sandCftRate,
      tileSqFtRate,
      laborSqFtRate,
    });
  }, [
    wallLengthFt,
    wallHeightFt,
    wallThicknessInch,
    deductionAreaSqFt,
    mortarRatio,
    includePlaster,
    floorAreaSqFt,
    tileSizePreset,
    tileWastagePct,
    brickRate,
    cementBagRate,
    sandCftRate,
    tileSqFtRate,
    laborSqFtRate,
  ]);

  /* ------------------------------------------------------------------------ */
  /* TAB 2: FINANCE & TAX STATE                                               */
  /* ------------------------------------------------------------------------ */
  const [depositType, setDepositType] = useState<DepositType>('fd');
  const [depositAmount, setDepositAmount] = useState(100000);
  const [depositRate, setDepositRate] = useState(7.1);
  const [depositYears, setDepositYears] = useState(5);
  const [depositMonths, setDepositMonths] = useState(0);
  const [compoundingPerYear, setCompoundingPerYear] = useState<CompoundingFreq>(4);
  const [seniorCitizenBonus, setSeniorCitizenBonus] = useState(false);

  const depositResult = useMemo(
    () =>
      calculateDepositROI({
        type: depositType,
        amount: depositAmount,
        annualRatePct: depositRate,
        years: depositYears,
        months: depositMonths,
        compoundingPerYear,
        seniorCitizenBonus,
      }),
    [depositType, depositAmount, depositRate, depositYears, depositMonths, compoundingPerYear, seniorCitizenBonus]
  );

  const [annualIncome, setAnnualIncome] = useState(1350000);
  const [isSalaried, setIsSalaried] = useState(true);
  const [deduction80C, setDeduction80C] = useState(150000);
  const [deduction80D, setDeduction80D] = useState(25000);
  const [otherDeductions, setOtherDeductions] = useState(50000);
  const [ageBracket, setAgeBracket] = useState<'below60' | '60to80' | 'above80'>('below60');

  const taxComparison = useMemo(
    () =>
      calculateIncomeTax({
        annualIncome,
        isSalaried,
        deduction80C,
        deduction80D,
        otherDeductions,
        ageBracket,
      }),
    [annualIncome, isSalaried, deduction80C, deduction80D, otherDeductions, ageBracket]
  );

  /* ------------------------------------------------------------------------ */
  /* TAB 3: HEALTH & DAILY TOOLS STATE                                        */
  /* ------------------------------------------------------------------------ */
  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const [dobIso, setDobIso] = useState('1996-08-15');
  const [targetAgeIso, setTargetAgeIso] = useState(todayIso);
  const ageResult = useMemo(() => calculateAge(dobIso, targetAgeIso), [dobIso, targetAgeIso]);

  const [bmiWeightKg, setBmiWeightKg] = useState(64);
  const [bmiHeightCm, setBmiHeightCm] = useState(168);
  const bmiResult = useMemo(() => calculateBmi(bmiWeightKg, bmiHeightCm), [bmiWeightKg, bmiHeightCm]);

  const [unitCategory, setUnitCategory] = useState<UnitCategory>('land');
  const [unitInputVal, setUnitInputVal] = useState(1);
  const [fromUnit, setFromUnit] = useState('acre');
  const [toUnit, setToUnit] = useState('decimal');
  const [customUsdRate, setCustomUsdRate] = useState(86.5);

  const activeUnits = useMemo(() => {
    if (unitCategory === 'land') return LAND_UNITS;
    if (unitCategory === 'mass') return MASS_UNITS;
    return DEFAULT_CURRENCY_UNITS.map((u) => (u.id === 'USD' ? { ...u, toBase: customUsdRate } : u));
  }, [unitCategory, customUsdRate]);

  const handleSelectUnitCategory = (cat: UnitCategory) => {
    setUnitCategory(cat);
    if (cat === 'land') {
      setFromUnit('acre');
      setToUnit('decimal');
    } else if (cat === 'mass') {
      setFromUnit('quintal');
      setToUnit('kg');
    } else {
      setFromUnit('USD');
      setToUnit('INR');
    }
  };

  const convertedValue = useMemo(
    () => convertUnitValue(unitInputVal, fromUnit, toUnit, activeUnits),
    [unitInputVal, fromUnit, toUnit, activeUnits]
  );

  const tabs: Array<{ id: CalcTab; labelEn: string; labelOr: string; icon: typeof BrickWall }> = [
    { id: 'finance', labelEn: 'Investment, AI & Tax', labelOr: 'ନିବେଶ, AI ଓ ଆୟକର', icon: Landmark },
    { id: 'construction', labelEn: 'Construction Estimator', labelOr: 'ନିର୍ମାଣ ହିସାବ', icon: BrickWall },
    { id: 'health', labelEn: 'Health & Converters', labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ଓ ଏକକ', icon: HeartPulse },
    { id: 'mdm', labelEn: 'MDM & Ration Bill', labelOr: 'MDM ଓ ରାସନ୍ ବିଲ୍', icon: UtensilsCrossed },
  ];

  const constructionSpeech = isOr
    ? `ନିର୍ମାଣ ହିସାବ: ମୋଟ ${construction.bricksWithWastage} ଟି ଇଟା, ${construction.totalCementBags} ବସ୍ତା ସିମେଣ୍ଟ, ${construction.totalSandCft} ସି.ଏଫ୍.ଟି. ବାଲି, ${construction.tilesWithWastage} ଟି ଟାଇଲ୍, ଏବଂ ଆନୁମାନିକ ମୋଟ ଖର୍ଚ୍ଚ ${construction.costs.total} ଟଙ୍କା।`
    : `Construction estimate: ${construction.bricksWithWastage} bricks, ${construction.totalCementBags} cement bags, ${construction.totalSandCft} cubic feet sand, ${construction.tilesWithWastage} floor tiles, for a total estimated cost of ${construction.costs.total} rupees.`;

  return (
    <div className="space-y-6">
      {/* Native App Tool Switcher (Hidden in Print) */}
      <div className="no-print print:hidden app-elevated-card p-3 sm:p-4 space-y-3">
        <p className="text-xs sm:text-sm font-bold text-blue-800 flex items-center gap-2 px-1">
          <Calculator className="w-4 h-4 shrink-0" strokeWidth={2.4} />
          <span>
            {isOr
              ? '୧୦୦% ଅଫଲାଇନ୍ ସ୍ମାର୍ଟ କାଲକୁଲେଟର୍'
              : '100% Offline Smart Calculator Hub'}
          </span>
        </p>

        <div
          role="tablist"
          aria-label="Calculator categories"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`app-tactile flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-xs sm:text-sm font-extrabold border whitespace-nowrap cursor-pointer min-h-[52px] ${
                  active
                    ? 'bg-blue-800 text-white border-blue-900 shadow-md shadow-blue-950/15'
                    : 'bg-slate-100/90 text-slate-800 border-slate-200/80 hover:bg-slate-200/70'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                    active ? 'bg-blue-600 text-white' : 'bg-white text-blue-800 shadow-2xs'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    strokeWidth={2.3}
                    fill="currentColor"
                    fillOpacity={0.2}
                  />
                </span>
                <span className="truncate">{isOr ? tab.labelOr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div key={activeTab} className="app-view-enter">

      {/* ==================================================================== */}
      {/* TAB 1: CONSTRUCTION ESTIMATOR                                        */}
      {/* ==================================================================== */}
      {activeTab === 'construction' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Inputs Panel */}
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-950">
                {isOr ? 'କାନ୍ଥ, ଚଟାଣ ଓ ଦର ବିବରଣୀ' : 'Wall, Flooring & Material Rates'}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'କାନ୍ଥ ଲମ୍ବ (ଫୁଟ)' : 'Total Wall Length (ft)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wallLengthFt}
                  onChange={(e) => setWallLengthFt(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'କାନ୍ଥ ଉଚ୍ଚତା (ଫୁଟ)' : 'Wall Height (ft)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wallHeightFt}
                  onChange={(e) => setWallHeightFt(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'କାନ୍ଥ ମୋଟେଇ' : 'Wall Thickness'}
                </label>
                <select
                  value={wallThicknessInch}
                  onChange={(e) => setWallThicknessInch(Number(e.target.value) as 4.5 | 9)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-medium bg-white"
                >
                  <option value={9}>{isOr ? '୯ ଇଞ୍ଚ (Double Brick / Main Wall)' : '9 inch (Full Brick Wall)'}</option>
                  <option value={4.5}>{isOr ? '୪.୫ ଇଞ୍ଚ (Half Brick / Partition)' : '4.5 inch (Partition Wall)'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'କବାଟ/ଝରକା ବାଦ୍ (sq.ft)' : 'Door/Window Deduction (sq.ft)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={deductionAreaSqFt}
                  onChange={(e) => setDeductionAreaSqFt(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ସିମେଣ୍ଟ-ବାଲି ଅନୁପାତ' : 'Mortar Mix Ratio'}
                </label>
                <select
                  value={mortarRatio}
                  onChange={(e) => setMortarRatio(e.target.value as '1:4' | '1:5' | '1:6')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular bg-white"
                >
                  <option value="1:4">1:4 (Rich / Structural)</option>
                  <option value="1:5">1:5 (Standard)</option>
                  <option value="1:6">1:6 (Economical)</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePlaster}
                    onChange={(e) => setIncludePlaster(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>{isOr ? 'ଉଭୟ ପାର୍ଶ୍ୱ ପ୍ଲାଷ୍ଟର ଯୋଡ଼ନ୍ତୁ' : 'Include Both-Side Plaster (12mm)'}</span>
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଚଟାଣ କ୍ଷେତ୍ରଫଳ (sq.ft)' : 'Floor Area for Tiles (sq.ft)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={floorAreaSqFt}
                  onChange={(e) => setFloorAreaSqFt(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଟାଇଲ୍ ଆକାର' : 'Tile Size'}
                </label>
                <select
                  value={tileSizePreset}
                  onChange={(e) => setTileSizePreset(e.target.value as '2x2' | '2x4' | '1x1' | '1.33x1.33')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular bg-white"
                >
                  <option value="2x2">2 × 2 ft (600×600 mm)</option>
                  <option value="2x4">2 × 4 ft (600×1200 mm)</option>
                  <option value="1.33x1.33">16 × 16 in (400×400 mm)</option>
                  <option value="1x1">1 × 1 ft (300×300 mm)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଟାଇଲ୍ କ୍ଷୟ (%)' : 'Tile Wastage (%)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={tileWastagePct}
                  onChange={(e) => setTileWastagePct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
            </div>

            {/* Editable Local Market Rates */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {isOr ? 'ସ୍ଥାନୀୟ ବଜାର ଦର (₹) — ପରିବର୍ତ୍ତନଯୋଗ୍ୟ' : 'Local Market Rates (₹) — Editable'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {isOr ? 'ଇଟା (₹/ଟି)' : 'Brick (₹/pc)'}
                  </label>
                  <input
                    type="number"
                    value={brickRate}
                    onChange={(e) => setBrickRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {isOr ? 'ସିମେଣ୍ଟ (₹/ବସ୍ତା)' : 'Cement (₹/50kg bag)'}
                  </label>
                  <input
                    type="number"
                    value={cementBagRate}
                    onChange={(e) => setCementBagRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {isOr ? 'ବାଲି (₹/cft)' : 'Sand (₹/cft)'}
                  </label>
                  <input
                    type="number"
                    value={sandCftRate}
                    onChange={(e) => setSandCftRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {isOr ? 'ଟାଇଲ୍ (₹/sq.ft)' : 'Tiles (₹/sq.ft)'}
                  </label>
                  <input
                    type="number"
                    value={tileSqFtRate}
                    onChange={(e) => setTileSqFtRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {isOr ? 'ମିସ୍ତ୍ରୀ ମଜୁରୀ (₹/sq.ft)' : 'Labor (₹/sq.ft)'}
                  </label>
                  <input
                    type="number"
                    value={laborSqFtRate}
                    onChange={(e) => setLaborSqFtRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono-tabular"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Estimate Output & Cost Breakdown */}
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                  {isOr ? 'ସଠିକ୍ ସାମଗ୍ରୀ ଓ ଖର୍ଚ୍ଚ ତାଲିକା' : 'Exact Material & Cost Breakdown'}
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-slate-950 mt-1">
                  {formatINR(construction.costs.total)}
                </p>
              </div>
              <ReadAloudButton text={constructionSpeech} lang={lang} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-600">{isOr ? 'ମୋଟ ଇଟା (+5% କ୍ଷୟ)' : 'Bricks (+5% wastage)'}</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
                  {construction.bricksWithWastage.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                  Net Wall: {construction.netWallAreaSqFt} sq.ft · {formatINR(construction.costs.bricks)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-600">{isOr ? 'ସିମେଣ୍ଟ (50 kg ବସ୍ତା)' : 'Cement (50 kg Bags)'}</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
                  {construction.totalCementBags} {isOr ? 'ବସ୍ତା' : 'bags'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                  Wall {construction.cementBagsBrickwork} · Plaster {construction.cementBagsPlaster} · Floor {construction.cementBagsFlooring}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-600">{isOr ? 'ମୋଟ ବାଲି (cft)' : 'River Sand (cft)'}</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
                  {construction.totalSandCft} cft
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                  ≈ {(construction.totalSandCft / 100).toFixed(2)} {isOr ? 'ଟ୍ରାକ୍ଟର/ବ୍ରାସ୍' : 'Brass (100 cft)'} · {formatINR(construction.costs.sand)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-600">{isOr ? 'ଚଟାଣ ଟାଇଲ୍' : 'Flooring Tiles'}</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
                  {construction.tilesWithWastage} {isOr ? 'ଟି' : 'pcs'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                  ≈ {construction.tileBoxes} {isOr ? 'ବାକ୍ସ' : 'boxes'} · {formatINR(construction.costs.tiles)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs font-bold text-slate-700">
                    <th className="p-2.5 border border-slate-200">{isOr ? 'ସାମଗ୍ରୀ / ଶୀର୍ଷକ' : 'Cost Head'}</th>
                    <th className="p-2.5 border border-slate-200 text-right">{isOr ? 'ପରିମାଣ' : 'Quantity'}</th>
                    <th className="p-2.5 border border-slate-200 text-right">{isOr ? 'ଖର୍ଚ୍ଚ (₹)' : 'Estimated Cost'}</th>
                  </tr>
                </thead>
                <tbody className="font-mono-tabular">
                  <tr>
                    <td className="p-2.5 border border-slate-200 font-sans font-medium">{isOr ? 'ଇଟା (Bricks)' : 'Bricks'}</td>
                    <td className="p-2.5 border border-slate-200 text-right">{construction.bricksWithWastage.toLocaleString('en-IN')} pcs</td>
                    <td className="p-2.5 border border-slate-200 text-right">{formatINR(construction.costs.bricks)}</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-slate-200 font-sans font-medium">{isOr ? 'ସିମେଣ୍ଟ (Cement)' : 'Cement (50 kg)'}</td>
                    <td className="p-2.5 border border-slate-200 text-right">{construction.totalCementBags} bags</td>
                    <td className="p-2.5 border border-slate-200 text-right">{formatINR(construction.costs.cement)}</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-slate-200 font-sans font-medium">{isOr ? 'ବାଲି (Sand)' : 'Sand'}</td>
                    <td className="p-2.5 border border-slate-200 text-right">{construction.totalSandCft} cft</td>
                    <td className="p-2.5 border border-slate-200 text-right">{formatINR(construction.costs.sand)}</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-slate-200 font-sans font-medium">{isOr ? 'ଟାଇଲ୍ (Tiles)' : 'Floor Tiles'}</td>
                    <td className="p-2.5 border border-slate-200 text-right">{construction.tilesWithWastage} pcs ({construction.tileBoxes} boxes)</td>
                    <td className="p-2.5 border border-slate-200 text-right">{formatINR(construction.costs.tiles)}</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-slate-200 font-sans font-medium">{isOr ? 'ମିସ୍ତ୍ରୀ ଓ ଶ୍ରମିକ ମଜୁରୀ' : 'Mason & Tile Labor'}</td>
                    <td className="p-2.5 border border-slate-200 text-right">{Math.round(construction.netWallAreaSqFt + floorAreaSqFt)} sq.ft</td>
                    <td className="p-2.5 border border-slate-200 text-right">{formatINR(construction.costs.labor)}</td>
                  </tr>
                  <tr className="bg-emerald-900 text-white font-bold">
                    <td className="p-3 border border-emerald-900 font-sans" colSpan={2}>
                      {isOr ? 'ମୋଟ ଆନୁମାନିକ ନିର୍ମାଣ ଖର୍ଚ୍ଚ' : 'Total Estimated Project Cost'}
                    </td>
                    <td className="p-3 border border-emerald-900 text-right text-base">
                      {formatINR(construction.costs.total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: FINANCE & TAX (FD/RD ROI + INDIA INCOME TAX SLABS)            */}
      {/* ==================================================================== */}
      {activeTab === 'finance' && (
        <div className="space-y-8">
          {/* 2A. Bank Deposit ROI Planner (FD / RD) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {isOr ? 'ବ୍ୟାଙ୍କ ଜମା ROI ଯୋଜନା (FD / RD)' : 'Bank Deposit ROI Planner (FD & RD)'}
                </h2>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ଫିକ୍ସଡ୍ ଡିପୋଜିଟ୍ (FD) କିମ୍ବା ରେକରିଂ ଡିପୋଜିଟ୍ (RD) ର ସୁଧ ଓ ପରିପକ୍ୱତା ରାଶି ହିସାବ କରନ୍ତୁ।'
                    : 'Calculate exact Fixed Deposit (FD) and Recurring Deposit (RD) maturity returns with quarterly Indian bank compounding.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setDepositType('fd');
                    setDepositAmount(100000);
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
                    depositType === 'fd' ? 'bg-emerald-800 text-white' : 'text-slate-700'
                  }`}
                >
                  {isOr ? 'FD (ଏକକାଳୀନ)' : 'Fixed Deposit (FD)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDepositType('rd');
                    setDepositAmount(5000);
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
                    depositType === 'rd' ? 'bg-emerald-800 text-white' : 'text-slate-700'
                  }`}
                >
                  {isOr ? 'RD (ମାସିକ ଜମା)' : 'Recurring (RD)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {depositType === 'fd'
                      ? isOr
                        ? 'ଜମା ରାଶି (₹)'
                        : 'Principal Deposit Amount (₹)'
                      : isOr
                      ? 'ମାସିକ ଜମା ରାଶି (₹)'
                      : 'Monthly RD Deposit (₹)'}
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ବାର୍ଷିକ ସୁଧ ହାର (%)' : 'Interest Rate (% p.a.)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.1}
                    value={depositRate}
                    onChange={(e) => setDepositRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଚକ୍ରବୃଦ୍ଧି ସୁଧ (Compounding)' : 'Compounding'}
                  </label>
                  <select
                    value={compoundingPerYear}
                    onChange={(e) => setCompoundingPerYear(Number(e.target.value) as CompoundingFreq)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                  >
                    <option value={4}>Quarterly (Bank Std)</option>
                    <option value={12}>Monthly</option>
                    <option value={2}>Half-Yearly</option>
                    <option value={1}>Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଅବଧି (ବର୍ଷ)' : 'Tenure (Years)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={depositYears}
                    onChange={(e) => setDepositYears(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଅତିରିକ୍ତ ମାସ' : 'Extra Months'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={depositMonths}
                    onChange={(e) => setDepositMonths(Math.max(0, Math.min(11, Number(e.target.value) || 0)))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div className="col-span-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={seniorCitizenBonus}
                      onChange={(e) => setSeniorCitizenBonus(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    <span>{isOr ? 'ବରିଷ୍ଠ ନାଗରିକ (+0.50% ଅତିରିକ୍ତ ସୁଧ)' : 'Senior Citizen Bonus (+0.50% p.a.)'}</span>
                  </label>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold text-slate-600">{isOr ? 'ମୋଟ ନିବେଶ' : 'Total Invested'}</p>
                    <p className="text-xl font-bold font-mono-tabular text-slate-950 mt-1">
                      {formatINR(depositResult.totalInvested)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold text-slate-600">{isOr ? 'ମୋଟ ସୁଧ ଆୟ' : 'Total Interest Earned'}</p>
                    <p className="text-xl font-bold font-mono-tabular text-emerald-800 mt-1">
                      +{formatINR(depositResult.totalInterest)}
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-emerald-800 bg-emerald-50 p-4">
                    <p className="text-xs font-bold text-emerald-900">{isOr ? 'ପରିପକ୍ୱତା ରାଶି' : 'Maturity Value'}</p>
                    <p className="text-xl font-bold font-mono-tabular text-emerald-950 mt-1">
                      {formatINR(depositResult.maturityValue)}
                    </p>
                    <p className="text-[11px] text-emerald-800 font-mono-tabular mt-0.5">
                      Eff. Yield: {depositResult.effectiveAnnualYieldPct}% · Rate: {depositResult.effectiveRatePct}%
                    </p>
                  </div>
                </div>

                {/* Year-by-year growth schedule */}
                <div className="overflow-x-auto max-h-52 border border-slate-200 rounded-xl">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead className="sticky top-0 bg-slate-100 text-slate-800 font-bold">
                      <tr>
                        <th className="p-2.5 text-left">{isOr ? 'ବର୍ଷ' : 'Year'}</th>
                        <th className="p-2.5 text-right">{isOr ? 'ଜମା' : 'Deposited'}</th>
                        <th className="p-2.5 text-right">{isOr ? 'ଅର୍ଜିତ ସୁଧ' : 'Interest'}</th>
                        <th className="p-2.5 text-right">{isOr ? 'ମୋଟ ବାଲାନ୍ସ' : 'Balance'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono-tabular">
                      {depositResult.schedule.map((row) => (
                        <tr key={row.year}>
                          <td className="p-2.5 font-semibold">Year {row.year}</td>
                          <td className="p-2.5 text-right">{formatINR(row.deposited)}</td>
                          <td className="p-2.5 text-right text-emerald-800">+{formatINR(row.interest)}</td>
                          <td className="p-2.5 text-right font-bold">{formatINR(row.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* 2A-II. Embedded AI Financial & Investment Advisor synced with FD/RD + Tax Calculator */}
          <AiFinancialAdvisorPanel
            lang={lang}
            depositType={depositType}
            depositAmount={depositAmount}
            depositRate={depositRate}
            depositYears={depositYears}
            depositMonths={depositMonths}
            totalInvested={depositResult.totalInvested}
            totalInterest={depositResult.totalInterest}
            maturityValue={depositResult.maturityValue}
            seniorCitizenBonus={seniorCitizenBonus}
            annualIncome={annualIncome}
            taxRegimeRecommended={taxComparison.recommended}
            taxSavings={taxComparison.savingsAmount}
          />

          {/* 2B. India Income Tax Calculator (FY 2025-26 New vs Old Regime) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-xl font-bold text-slate-950">
                {isOr
                  ? 'ଆୟକର କାଲକୁଲେଟର୍ (FY 2025-26 / AY 2026-27)'
                  : 'Income Tax Calculator (India FY 2025–26 Slabs)'}
              </h2>
              <p className="text-sm text-slate-600">
                {isOr
                  ? 'ନୂତନ କର ବ୍ୟବସ୍ଥା (₹୧୨ ଲକ୍ଷ ପର୍ଯ୍ୟନ୍ତ 87A ଛାଡ଼) ଏବଂ ପୁରୁଣା କର ବ୍ୟବସ୍ଥାର ତୁଳନା କରନ୍ତୁ।'
                  : 'Side-by-side comparison of New Tax Regime (₹75,000 standard deduction & Sec 87A rebate up to ₹12L taxable income) vs. Old Tax Regime.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ବାର୍ଷିକ ମୋଟ ଆୟ (₹)' : 'Gross Annual Income (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={25000}
                  value={annualIncome}
                  onChange={(e) => setAnnualIncome(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ବୟସ ବର୍ଗ' : 'Age Group'}
                </label>
                <select
                  value={ageBracket}
                  onChange={(e) => setAgeBracket(e.target.value as 'below60' | '60to80' | 'above80')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="below60">Below 60 yrs</option>
                  <option value="60to80">Senior (60–80)</option>
                  <option value="above80">Super Senior (80+)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">80C (Old, max 1.5L)</label>
                <input
                  type="number"
                  min={0}
                  max={150000}
                  step={10000}
                  value={deduction80C}
                  onChange={(e) => setDeduction80C(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">80D Health (Old)</label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={5000}
                  value={deduction80D}
                  onChange={(e) => setDeduction80D(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">HRA / Home Loan (Old)</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={otherDeductions}
                  onChange={(e) => setOtherDeductions(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isSalaried}
                onChange={(e) => setIsSalaried(e.target.checked)}
                className="w-4 h-4 accent-emerald-700"
              />
              <span>
                {isOr
                  ? 'ବେତନଭୋଗୀ / ପେନସନଭୋଗୀ (Standard Deduction: ₹75,000 New / ₹50,000 Old)'
                  : 'Salaried / Pensioner (Standard Deduction: ₹75,000 New Regime / ₹50,000 Old Regime)'}
              </span>
            </label>

            {/* Recommendation Banner */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-emerald-950 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>
                  {taxComparison.recommended === 'equal'
                    ? isOr
                      ? 'ଉଭୟ ବ୍ୟବସ୍ଥାରେ ସମାନ ଆୟକର (₹0 ପାର୍ଥକ୍ୟ)।'
                      : 'Both tax regimes result in the exact same tax payable.'
                    : taxComparison.recommended === 'new'
                    ? isOr
                      ? `ନୂତନ କର ବ୍ୟବସ୍ଥା (New Regime) ଆପଣଙ୍କ ପାଇଁ ଲାଭଦାୟକ — ${formatINR(taxComparison.savingsAmount)} ସଞ୍ଚୟ ହେବ।`
                      : `New Tax Regime is recommended — saves you ${formatINR(taxComparison.savingsAmount)} per year.`
                    : isOr
                    ? `ପୁରୁଣା କର ବ୍ୟବସ୍ଥା (Old Regime) ଆପଣଙ୍କ ପାଇଁ ଲାଭଦାୟକ — ${formatINR(taxComparison.savingsAmount)} ସଞ୍ଚୟ ହେବ।`
                    : `Old Tax Regime is recommended — saves you ${formatINR(taxComparison.savingsAmount)} per year.`}
                </span>
              </div>
            </div>

            {/* Side-by-side Comparison Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[
                {
                  key: 'new',
                  title: isOr ? 'ନୂତନ କର ବ୍ୟବସ୍ଥା (New Regime FY25-26)' : 'New Tax Regime (FY 2025–26)',
                  data: taxComparison.newRegime,
                  best: taxComparison.recommended === 'new',
                },
                {
                  key: 'old',
                  title: isOr ? 'ପୁରୁଣା କର ବ୍ୟବସ୍ଥା (Old Regime)' : 'Old Tax Regime (With 80C/80D/HRA)',
                  data: taxComparison.oldRegime,
                  best: taxComparison.recommended === 'old',
                },
              ].map((col) => (
                <div
                  key={col.key}
                  className={`rounded-xl border p-5 space-y-4 ${
                    col.best ? 'border-emerald-700 bg-emerald-50/30' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h3 className="font-bold text-slate-950">{col.title}</h3>
                    {col.best && (
                      <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">
                        {isOr ? 'ସର୍ବୋତ୍ତମ' : 'Lower Tax'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm font-mono-tabular">
                    <div>
                      <p className="text-xs font-sans text-slate-500">{isOr ? 'କରଯୋଗ୍ୟ ଆୟ' : 'Taxable Income'}</p>
                      <p className="font-bold text-slate-900">{formatINR(col.data.taxableIncome)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-sans text-slate-500">{isOr ? '87A ଛାଡ଼' : 'Sec 87A Rebate'}</p>
                      <p className="font-bold text-emerald-800">−{formatINR(col.data.rebate87A)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-sans text-slate-500">{isOr ? 'ମୋଟ ଆୟକର (4% Cess ସହ)' : 'Total Tax (incl. 4% Cess)'}</p>
                      <p className="text-xl font-bold text-slate-950">{formatINR(col.data.totalTax)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-sans text-slate-500">{isOr ? 'ମାସିକ କର / ହାର' : 'Monthly Tax · Eff. Rate'}</p>
                      <p className="font-bold text-slate-800">
                        {formatINR(col.data.monthlyTax)}/mo · {col.data.effectiveTaxRatePct}%
                      </p>
                    </div>
                  </div>

                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 font-bold">
                        <th className="p-2 border border-slate-200 text-left">Slab</th>
                        <th className="p-2 border border-slate-200 text-right">Rate</th>
                        <th className="p-2 border border-slate-200 text-right">Tax</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono-tabular">
                      {col.data.slabs.map((s) => (
                        <tr key={s.slab}>
                          <td className="p-2 border border-slate-200 font-sans">{s.slab}</td>
                          <td className="p-2 border border-slate-200 text-right">{s.ratePct}%</td>
                          <td className="p-2 border border-slate-200 text-right">{formatINR(s.tax)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: HEALTH & DAILY TOOLS (AGE, BMI, UNIT CONVERTERS)              */}
      {/* ==================================================================== */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 3A. Age Calculator */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ବୟସ କାଲକୁଲେଟର୍ (Age Calculator)' : 'Exact Age Calculator'}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଜନ୍ମ ତାରିଖ (DOB)' : 'Date of Birth'}
                  </label>
                  <input
                    type="date"
                    value={dobIso}
                    onChange={(e) => setDobIso(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଏହି ତାରିଖ ସୁଦ୍ଧା' : 'Age as of Date'}
                  </label>
                  <input
                    type="date"
                    value={targetAgeIso}
                    onChange={(e) => setTargetAgeIso(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              {ageResult.valid ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-xs font-bold text-emerald-900">
                      {isOr ? 'ଆପଣଙ୍କ ସଠିକ୍ ବୟସ' : 'Your Exact Age'}
                    </p>
                    <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-emerald-950 mt-1">
                      {ageResult.years} {isOr ? 'ବର୍ଷ' : 'yrs'}, {ageResult.months} {isOr ? 'ମାସ' : 'mos'},{' '}
                      {ageResult.days} {isOr ? 'ଦିନ' : 'days'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center font-mono-tabular">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-lg font-bold text-slate-950">{ageResult.totalDays.toLocaleString('en-IN')}</p>
                      <p className="text-[11px] font-sans text-slate-600">{isOr ? 'ମୋଟ ଦିନ' : 'Total Days'}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-lg font-bold text-slate-950">{ageResult.totalWeeks.toLocaleString('en-IN')}</p>
                      <p className="text-[11px] font-sans text-slate-600">{isOr ? 'ମୋଟ ସପ୍ତାହ' : 'Total Weeks'}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-lg font-bold text-emerald-800">{ageResult.nextBirthdayDays}d</p>
                      <p className="text-[11px] font-sans text-slate-600">{isOr ? 'ଆଗାମୀ ଜନ୍ମଦିନ' : 'Next Birthday'}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">
                    {isOr ? 'ଜନ୍ମ ବାର:' : 'Born on:'} <strong className="text-slate-900">{ageResult.bornWeekday}</strong>
                  </p>
                </div>
              ) : (
                <p className="text-sm font-medium text-red-700">
                  {isOr ? 'ଜନ୍ମ ତାରିଖ ଲକ୍ଷ୍ୟ ତାରିଖ ପୂର୍ବରୁ ହେବା ଉଚିତ୍।' : 'Date of Birth must be on or before the target date.'}
                </p>
              )}
            </section>

            {/* 3B. BMI Monitor */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'BMI ସ୍ୱାସ୍ଥ୍ୟ ନିରୀକ୍ଷଣ (BMI Monitor)' : 'Body Mass Index (BMI) Monitor'}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଓଜନ (କିଲୋଗ୍ରାମ / kg)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={250}
                    step={0.5}
                    value={bmiWeightKg}
                    onChange={(e) => setBmiWeightKg(Math.max(10, Number(e.target.value) || 10))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଉଚ୍ଚତା (ସେ.ମି. / cm)' : 'Height (cm)'}
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={240}
                    value={bmiHeightCm}
                    onChange={(e) => setBmiHeightCm(Math.max(50, Number(e.target.value) || 50))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  bmiResult.category === 'normal'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : bmiResult.category === 'underweight'
                    ? 'border-sky-300 bg-sky-50 text-sky-950'
                    : bmiResult.category === 'overweight'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-3xl font-bold font-mono-tabular">BMI {bmiResult.bmi}</p>
                  <p className="text-sm font-bold">{isOr ? bmiResult.labelOr : bmiResult.labelEn}</p>
                </div>
                <p className="text-xs font-mono-tabular opacity-90">
                  {isOr ? 'ସୁସ୍ଥ ଓଜନ ସୀମା:' : 'Healthy Weight Range:'} {bmiResult.healthyMinKg} kg – {bmiResult.healthyMaxKg} kg
                </p>
                <p className="text-sm leading-relaxed">{isOr ? bmiResult.adviceOr : bmiResult.adviceEn}</p>
              </div>

              {/* Clean Segmented BMI Scale Bar */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-4 h-2.5 rounded-full overflow-hidden gap-0.5">
                  <div className={`bg-sky-500 ${bmiResult.category === 'underweight' ? 'opacity-100' : 'opacity-30'}`} />
                  <div className={`bg-emerald-600 ${bmiResult.category === 'normal' ? 'opacity-100' : 'opacity-30'}`} />
                  <div className={`bg-amber-500 ${bmiResult.category === 'overweight' ? 'opacity-100' : 'opacity-30'}`} />
                  <div className={`bg-red-600 ${bmiResult.category === 'obese' ? 'opacity-100' : 'opacity-30'}`} />
                </div>
                <div className="grid grid-cols-4 text-[10px] font-mono-tabular text-slate-500 text-center">
                  <span>&lt;18.5</span>
                  <span>18.5–24.9</span>
                  <span>25–29.9</span>
                  <span>30+</span>
                </div>
              </div>
            </section>
          </div>

          {/* 3C. Standard Unit Converters (Land Area, Mass, Currency) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ଏକକ ରୂପାନ୍ତରକ (ଜମି, ଓଜନ ଓ ମୁଦ୍ରା)' : 'Standard Unit Converters (Land Area, Mass & Currency)'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  {isOr
                    ? 'ଓଡ଼ିଶାର ଡିସିମିଲ୍, ଏକର, ଗୁଣ୍ଠ, କ୍ୱିଣ୍ଟାଲ୍ ଓ ଅଫଲାଇନ୍ ମୁଦ୍ରା ବିନିମୟ ଦର।'
                    : 'Includes Odisha Decimal, Acre, Guntha, Hectare, Quintal, Metric Tonne, and offline-editable Currency rates.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
                {(
                  [
                    { id: 'land', en: 'Land Area', or: 'ଜମି ମାପ' },
                    { id: 'mass', en: 'Mass / Weight', or: 'ଓଜନ' },
                    { id: 'currency', en: 'Currency', or: 'ମୁଦ୍ରା' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectUnitCategory(c.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                      unitCategory === c.id ? 'bg-emerald-800 text-white' : 'text-slate-700'
                    }`}
                  >
                    {isOr ? c.or : c.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ପରିମାଣ (Value)' : 'Enter Value'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={unitInputVal}
                  onChange={(e) => setUnitInputVal(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base font-mono-tabular font-bold"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">{isOr ? 'ରୁ (From)' : 'From'}</label>
                <select
                  value={fromUnit}
                  onChange={(e) => setFromUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  {activeUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isOr ? u.labelOr : u.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const prevFrom = fromUnit;
                    setFromUnit(toUnit);
                    setToUnit(prevFrom);
                  }}
                  aria-label="Swap units"
                  className="w-11 h-11 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4 text-slate-700" />
                </button>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-700 mb-1">{isOr ? 'କୁ (To)' : 'To'}</label>
                <select
                  value={toUnit}
                  onChange={(e) => setToUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  {activeUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isOr ? u.labelOr : u.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-emerald-900">
                  {isOr ? 'ରୂପାନ୍ତରିତ ଫଳାଫଳ' : 'Converted Result'}
                </p>
                <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-emerald-950 mt-0.5">
                  {convertedValue.toLocaleString('en-IN', { maximumFractionDigits: 4 })}{' '}
                  <span className="text-base font-sans font-semibold text-emerald-900">
                    {activeUnits.find((u) => u.id === toUnit)?.[isOr ? 'labelOr' : 'labelEn']}
                  </span>
                </p>
              </div>

              {unitCategory === 'currency' && (
                <div className="flex items-center gap-2 text-xs text-emerald-950">
                  <label className="font-semibold">1 USD = ₹</label>
                  <input
                    type="number"
                    step="0.1"
                    value={customUsdRate}
                    onChange={(e) => setCustomUsdRate(Math.max(1, Number(e.target.value) || 86.5))}
                    className="w-20 rounded border border-emerald-400 bg-white px-2 py-1 font-mono-tabular font-bold"
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: MDM (MID-DAY MEAL) & RATION CALCULATOR                        */}
      {/* ==================================================================== */}
      {activeTab === 'mdm' && <MdmCalculator lang={lang} />}
      </div>
    </div>
  );
}
