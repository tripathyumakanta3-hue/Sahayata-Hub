import { useEffect, useMemo, useRef, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Search,
  MapPin,
  ShieldCheck,
  Scale,
  ArrowUpDown,
  Handshake,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  MANDI_CATEGORY_TABS,
  MANDI_STATES,
  getMandiCropRates,
  type MandiCropCategory,
  type MandiCropRate,
} from '../../data/odishaMandiPrices';
import { ReadAloudButton } from '../ReadAloudButton';
import { MandiBuyerConnectorPanel } from './MandiBuyerConnectorPanel';

interface MandiPriceBoardProps {
  lang: Language;
}

type SortMode = 'default' | 'modal_desc' | 'gain_desc' | 'msp_first';

const STORAGE_PREF_KEY = 'sahayata_mandi_pref_v1';

interface SavedMandiPref {
  stateId: string;
  districtId: string;
  mandiId: string;
}

function loadSavedPref(): SavedMandiPref {
  try {
    const raw = localStorage.getItem(STORAGE_PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedMandiPref>;
      if (parsed.stateId && parsed.districtId && parsed.mandiId) {
        return {
          stateId: parsed.stateId,
          districtId: parsed.districtId,
          mandiId: parsed.mandiId,
        };
      }
    }
  } catch {
    // Fallback to default Odisha -> Subarnapur -> Sonepur RMC
  }
  return {
    stateId: 'odisha',
    districtId: 'subarnapur',
    mandiId: 'sonepur-rmc',
  };
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function MandiPriceBoard({ lang }: MandiPriceBoardProps) {
  const isOr = lang === 'or';
  const initialPref = useMemo(() => loadSavedPref(), []);

  const [stateId, setStateId] = useState<string>(initialPref.stateId);
  const [districtId, setDistrictId] = useState<string>(initialPref.districtId);
  const [mandiId, setMandiId] = useState<string>(initialPref.mandiId);
  const [categoryFilter, setCategoryFilter] = useState<'all' | MandiCropCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [lotQuintals, setLotQuintals] = useState<string>('10');
  const [selectedCalcCropId, setSelectedCalcCropId] = useState<string>('paddy-common');
  const buyerSectionRef = useRef<HTMLElement | null>(null);

  const handleJumpToBuyers = (cropId: string) => {
    setSelectedCalcCropId(cropId);
    window.setTimeout(() => {
      buyerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const selectedState = useMemo(
    () => MANDI_STATES.find((s) => s.id === stateId) ?? MANDI_STATES[0],
    [stateId]
  );

  const selectedDistrict = useMemo(
    () =>
      selectedState.districts.find((d) => d.id === districtId) ??
      selectedState.districts[0],
    [selectedState, districtId]
  );

  // Save filter preference offline for instant repeat access
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_PREF_KEY,
        JSON.stringify({ stateId, districtId, mandiId })
      );
    } catch {
      // Ignore storage restrictions
    }
  }, [stateId, districtId, mandiId]);

  const handleStateChange = (nextStateId: string) => {
    const nextState = MANDI_STATES.find((s) => s.id === nextStateId) ?? MANDI_STATES[0];
    const firstDistrict = nextState.districts[0];
    setStateId(nextState.id);
    setDistrictId(firstDistrict.id);
    setMandiId(firstDistrict.markets[0]?.id ?? 'all');
  };

  const handleDistrictChange = (nextDistrictId: string) => {
    const nextDist =
      selectedState.districts.find((d) => d.id === nextDistrictId) ??
      selectedState.districts[0];
    setDistrictId(nextDist.id);
    setMandiId(nextDist.markets[0]?.id ?? 'all');
  };

  const allRates = useMemo(
    () => getMandiCropRates({ stateId, districtId, mandiId }),
    [stateId, districtId, mandiId]
  );

  const filteredRates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = allRates.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameOr.toLowerCase().includes(q) ||
        item.varietyEn.toLowerCase().includes(q) ||
        item.varietyOr.toLowerCase().includes(q) ||
        item.mandiNameEn.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'modal_desc') {
      list = [...list].sort((a, b) => b.modalPrice - a.modalPrice);
    } else if (sortMode === 'gain_desc') {
      list = [...list].sort((a, b) => b.dailyChangePercent - a.dailyChangePercent);
    } else if (sortMode === 'msp_first') {
      list = [...list].sort((a, b) => {
        const diffA = a.mspPrice !== null ? a.modalPrice - a.mspPrice : -99999;
        const diffB = b.mspPrice !== null ? b.modalPrice - b.mspPrice : -99999;
        return diffB - diffA;
      });
    }
    return list;
  }, [allRates, categoryFilter, searchQuery, sortMode]);

  const summary = useMemo(() => {
    const paddy = allRates.find((r) => r.cropId === 'paddy-common');
    const mspTracked = allRates.filter((r) => r.mspPrice !== null);
    const aboveMsp = mspTracked.filter((r) => r.modalPrice >= (r.mspPrice ?? 0)).length;
    const risingCount = allRates.filter((r) => r.trend === 'up').length;
    return {
      totalCount: allRates.length,
      paddyModal: paddy?.modalPrice ?? 2360,
      paddyMsp: paddy?.mspPrice ?? 2300,
      aboveMsp,
      mspTrackedCount: mspTracked.length,
      risingCount,
    };
  }, [allRates]);

  const activeMarketLabel = useMemo(() => {
    if (mandiId === 'all') {
      return isOr
        ? `${selectedDistrict.nameOr} (ସବୁ ମଣ୍ଡି)`
        : `${selectedDistrict.nameEn} (All RMCs)`;
    }
    const found = selectedDistrict.markets.find((m) => m.id === mandiId);
    if (!found) return isOr ? selectedDistrict.nameOr : selectedDistrict.nameEn;
    return isOr ? found.nameOr : found.nameEn;
  }, [mandiId, selectedDistrict, isOr]);

  const calcCrop = useMemo(
    () =>
      allRates.find((r) => r.cropId === selectedCalcCropId) ??
      allRates[0] ??
      null,
    [allRates, selectedCalcCropId]
  );

  const parsedQuintals = Math.max(0, Number(lotQuintals) || 0);

  const marketSpeechSummary = useMemo(() => {
    const topCrops = allRates.slice(0, 4);
    if (isOr) {
      const lines = topCrops
        .map(
          (c) =>
            `${c.nameOr} ର ହାରାହାରି ଦର କ୍ୱିଣ୍ଟାଲ୍ ପ୍ରତି ${c.modalPrice} ଟଙ୍କା${
              c.mspPrice ? `, ସରକାରୀ MSP ${c.mspPrice} ଟଙ୍କା` : ''
            }`
        )
        .join('। ');
      return `${selectedDistrict.nameOr} ଜିଲ୍ଲାର ${activeMarketLabel} ଆଜିର ମଣ୍ଡି ଦର। ${lines}।`;
    }
    const lines = topCrops
      .map(
        (c) =>
          `${c.nameEn} modal rate is ${c.modalPrice} rupees per quintal${
            c.mspPrice ? ` against government MSP of ${c.mspPrice} rupees` : ''
          }`
      )
      .join('. ');
    return `Today's Mandi rates for ${activeMarketLabel}, ${selectedDistrict.nameEn}, ${selectedState.nameEn}. ${lines}.`;
  }, [allRates, isOr, selectedDistrict, activeMarketLabel, selectedState]);

  const renderTrendIndicator = (item: MandiCropRate) => {
    if (item.trend === 'up') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 font-mono tabular-nums whitespace-nowrap">
          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
          <span>
            +{formatInr(item.dailyChangeInr)} (+{item.dailyChangePercent}%)
          </span>
        </span>
      );
    }
    if (item.trend === 'down') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 font-mono tabular-nums whitespace-nowrap">
          <TrendingDown className="w-3.5 h-3.5 shrink-0" />
          <span>
            -{formatInr(Math.abs(item.dailyChangeInr))} ({item.dailyChangePercent}%)
          </span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 whitespace-nowrap">
        <Minus className="w-3.5 h-3.5 shrink-0" />
        <span>{isOr ? 'ସ୍ଥିର' : 'Steady'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* TOP HEADER + DISTRICT & MANDI FILTER PANEL */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-800">
              {isOr
                ? 'ଓଡ଼ିଶା ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି ଦର ଓ ସରକାରୀ MSP ତୁଳନା'
                : 'Odisha RMC Mandi Rates & Government MSP Comparison'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
              {isOr ? 'ଆଜିର ମଣ୍ଡି ଫସଲ ଦର (₹ / କ୍ୱିଣ୍ଟାଲ୍)' : 'Live Local Mandi Crop Prices (₹ / Quintal)'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'ଆପଣଙ୍କ ଜିଲ୍ଲା ଓ ସ୍ଥାନୀୟ ମଣ୍ଡି/RMC ବାଛନ୍ତୁ ଏବଂ ଧାନ, ଡାଲି, ପନିପରିବା ଓ ତୈଳବୀଜର ସର୍ବନିମ୍ନ, ସର୍ବାଧିକ ଓ ହାରାହାରି ଦର ସରକାରୀ MSP ସହିତ ତୁଳନା କରନ୍ତୁ।'
                : 'Select your State, District, and local RMC Mandi yard to check daily Minimum, Maximum, and Modal prices alongside Government MSP benchmarks—works smoothly offline.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <ReadAloudButton
              lang={lang}
              text={marketSpeechSummary}
              labelOverride={isOr ? 'ମଣ୍ଡି ଦର ଶୁଣନ୍ତୁ' : 'Listen to Rates'}
            />
          </div>
        </div>

        {/* 3-DROPDOWN LOCATION FILTER (STATE / DISTRICT / MANDI) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
          <div className="space-y-1.5">
            <label
              htmlFor="mandi-state-select"
              className="block text-xs font-semibold text-slate-700"
            >
              {isOr ? 'ରାଜ୍ୟ (State)' : 'State'}
            </label>
            <select
              id="mandi-state-select"
              value={stateId}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-emerald-700"
            >
              {MANDI_STATES.map((s) => (
                <option key={s.id} value={s.id}>
                  {isOr ? `${s.nameOr} (${s.nameEn})` : s.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mandi-district-select"
              className="block text-xs font-semibold text-slate-700"
            >
              {isOr ? 'ଜିଲ୍ଲା (District)' : 'District'}
            </label>
            <select
              id="mandi-district-select"
              value={selectedDistrict.id}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-emerald-700"
            >
              {selectedState.districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {isOr ? `${d.nameOr} (${d.nameEn})` : d.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mandi-market-select"
              className="block text-xs font-semibold text-slate-700"
            >
              {isOr ? 'ସ୍ଥାନୀୟ ମଣ୍ଡି / RMC ବଜାର' : 'Local Mandi / RMC Market'}
            </label>
            <select
              id="mandi-market-select"
              value={mandiId}
              onChange={(e) => setMandiId(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-emerald-700"
            >
              {selectedDistrict.markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {isOr ? m.nameOr : m.nameEn}
                </option>
              ))}
              {selectedDistrict.markets.length > 1 && (
                <option value="all">
                  {isOr
                    ? `${selectedDistrict.nameOr} ଜିଲ୍ଲାର ସମସ୍ତ ମଣ୍ଡି`
                    : `All Mandis in ${selectedDistrict.nameEn}`}
                </option>
              )}
            </select>
          </div>
        </div>

        {/* COMPACT 4-COLUMN MARKET OVERVIEW STRIP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'ସକ୍ରିୟ ମଣ୍ଡି' : 'Selected Market'}
            </p>
            <p className="text-sm font-bold text-slate-950 mt-0.5 truncate">
              {activeMarketLabel}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOr ? 'ଅଫଲାଇନ୍ / ଡେମୋ ବଜାର ତଥ୍ୟ' : 'Offline / Demo Odisha RMC Feed'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'ଧାନ (ସାଧାରଣ) ହାରାହାରି ଦର' : 'Paddy (Common) Modal'}
            </p>
            <p className="text-lg font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {formatInr(summary.paddyModal)}
              <span className="text-xs font-normal text-slate-500"> / Qtl</span>
            </p>
            <p className="text-[11px] font-mono tabular-nums text-emerald-800 font-semibold">
              {isOr ? 'ସରକାରୀ MSP:' : 'Govt MSP:'} {formatInr(summary.paddyMsp)}/Qtl
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'MSP ଉପରେ ଥିବା ଫସଲ' : 'Trading Above MSP'}
            </p>
            <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {summary.aboveMsp} / {summary.mspTrackedCount}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOr ? 'MSP ତାଲିକାଭୁକ୍ତ ଫସଲ' : 'MSP-covered commodities'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'ଦର ବୃଦ୍ଧି ଧାରା' : 'Rising Today'}
            </p>
            <p className="text-lg font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {summary.risingCount} / {summary.totalCount}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOr ? 'ତାଲିକାଭୁକ୍ତ ଫସଲ ଦର' : 'Commodities listed'}
            </p>
          </div>
        </div>
      </section>

      {/* CATEGORY TABS + SEARCH + SORT TOOLBAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={isOr ? 'ଫସଲ ବର୍ଗ ଫିଲ୍ଟର୍' : 'Filter by crop category'}
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar"
        >
          {MANDI_CATEGORY_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? tab.labelOr : tab.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isOr ? 'ଫସଲ ଖୋଜନ୍ତୁ (ଧାନ, ମୁଗ, ଆଳୁ)...' : 'Search crop (Paddy, Moong, Onion)...'
              }
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 absolute left-3 pointer-events-none" />
            <select
              aria-label={isOr ? 'ସଜାନ୍ତୁ' : 'Sort crop rates'}
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="h-10 pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-700"
            >
              <option value="default">{isOr ? 'ସାଧାରଣ କ୍ରମ' : 'Default Order'}</option>
              <option value="modal_desc">{isOr ? 'ସର୍ବାଧିକ ଦର ପ୍ରଥମେ' : 'Highest Rate First'}</option>
              <option value="gain_desc">{isOr ? 'ଅଧିକ ବୃଦ୍ଧି ପ୍ରଥମେ' : 'Top Daily Gainers'}</option>
              <option value="msp_first">{isOr ? 'MSP ଉପରେ ପ୍ରଥମେ' : 'Best MSP Margin First'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* CROP RATE CARDS GRID */}
      {filteredRates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">
            {isOr ? 'କୌଣସି ଫସଲ ଦର ମିଳିଲା ନାହିଁ' : 'No matching crop rates found'}
          </p>
          <p className="text-xs text-slate-500">
            {isOr
              ? 'ଅନ୍ୟ ଫସଲ ନାମ ଖୋଜନ୍ତୁ କିମ୍ବା "ସମସ୍ତ ଫସଲ" ବର୍ଗ ବାଛନ୍ତୁ।'
              : 'Try another crop keyword or switch back to All Crops.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredRates.map((item) => {
            const spreadRange = Math.max(1, item.maxPrice - item.minPrice);
            const modalPositionPct = Math.max(
              8,
              Math.min(92, Math.round(((item.modalPrice - item.minPrice) / spreadRange) * 100))
            );
            const mspDiff = item.mspPrice !== null ? item.modalPrice - item.mspPrice : null;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                {/* Top: Crop Name + Bilingual Sub-label + Trend */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-950 leading-snug">
                        {isOr ? item.nameOr : item.nameEn}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {isOr ? item.nameEn : item.nameOr} ·{' '}
                        {isOr ? item.varietyOr : item.varietyEn}
                      </p>
                    </div>
                    <div className="shrink-0 pt-0.5">{renderTrendIndicator(item)}</div>
                  </div>

                  {/* Primary Modal Price */}
                  <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-100">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'ହାରାହାରି ଦର (Modal)' : 'Modal (Average) Rate'}
                      </p>
                      <p className="text-2xl font-extrabold text-slate-950 font-mono tabular-nums tracking-tight mt-0.5">
                        {formatInr(item.modalPrice)}
                        <span className="text-xs font-medium text-slate-500 font-sans">
                          {' '}
                          {isOr ? '/ କ୍ୱିଣ୍ଟାଲ୍' : '/ Quintal'}
                        </span>
                      </p>
                    </div>

                    <div className="text-right text-[11px] text-slate-500 font-mono tabular-nums">
                      <p>{isOr ? 'ଆମଦାନୀ' : 'Arrivals'}</p>
                      <p className="font-semibold text-slate-700">
                        {item.arrivalsQuintals} {isOr ? 'କ୍ୱି.' : 'Qtl'}
                      </p>
                    </div>
                  </div>

                  {/* Min / Modal / Max Tabular Breakdown + Visual Range Bar */}
                  <div className="space-y-2">
                    <div className="relative h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-emerald-700/25 rounded-full"
                        style={{ width: `${modalPositionPct}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-emerald-800 border border-white"
                        style={{ left: `${modalPositionPct}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      <div>
                        <p className="text-[11px] font-sans text-slate-500">
                          {isOr ? 'ସର୍ବନିମ୍ନ' : 'Min'}
                        </p>
                        <p className="font-semibold text-slate-800">{formatInr(item.minPrice)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[11px] font-sans text-slate-500">
                          {isOr ? 'ହାରାହାରି' : 'Modal'}
                        </p>
                        <p className="font-bold text-slate-950">{formatInr(item.modalPrice)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-sans text-slate-500">
                          {isOr ? 'ସର୍ବାଧିକ' : 'Max'}
                        </p>
                        <p className="font-semibold text-slate-800">{formatInr(item.maxPrice)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom: MSP Reference Comparison + Mandi Footer */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  {item.mspPrice !== null && mspDiff !== null ? (
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5 flex items-start justify-between gap-2 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 font-mono tabular-nums">
                            {isOr ? 'ସରକାରୀ MSP:' : 'Govt MSP:'} {formatInr(item.mspPrice)}/Qtl
                          </p>
                          {(item.mspNoteEn || item.mspNoteOr) && (
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                              {isOr ? item.mspNoteOr : item.mspNoteEn}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                          mspDiff >= 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {mspDiff >= 0
                          ? `+${formatInr(mspDiff)}`
                          : `-${formatInr(Math.abs(mspDiff))}`}
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 flex items-center justify-between gap-2">
                      <span>
                        {isOr ? 'ଦୈନିକ ନିଲାମ ବଜାର ଦର' : 'Daily Mandi Auction Rate'}
                      </span>
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">
                        {isOr ? 'MSP ପ୍ରଯୁଜ୍ୟ ନୁହେଁ' : 'No Central MSP'}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {isOr ? item.mandiNameOr : item.mandiNameEn}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {isOr ? item.updatedLabelOr : item.updatedLabelEn}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleJumpToBuyers(item.cropId)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Handshake className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOr ? 'ଯାଞ୍ଚିତ କ୍ରେତା ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ' : 'Connect Verified Buyers'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* QUICK FARMER HARVEST VALUE ESTIMATOR */}
      {calcCrop && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-emerald-800 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {isOr ? 'ଆନୁମାନିକ ଅମଳ ବିକ୍ରୟ ମୂଲ୍ୟ ହିସାବ' : 'Quick Harvest Sale Value Estimator'}
              </h3>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ବର୍ତ୍ତମାନ ମଣ୍ଡି ଦର ଓ ସରକାରୀ MSP ଅନୁସାରେ ଆପଣଙ୍କ କ୍ୱିଣ୍ଟାଲ୍ ଫସଲର ଆନୁମାନିକ ମୂଲ୍ୟ ଜାଣନ୍ତୁ।'
                  : 'Estimate your lot payout at the current local Mandi modal rate compared to Government MSP.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="mandi-calc-crop"
                className="block text-xs font-semibold text-slate-700"
              >
                {isOr ? 'ଫସଲ ବାଛନ୍ତୁ' : 'Select Crop'}
              </label>
              <select
                id="mandi-calc-crop"
                value={calcCrop.cropId}
                onChange={(e) => setSelectedCalcCropId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                {Array.from(
                  new Map(allRates.map((r) => [r.cropId, r])).values()
                ).map((c) => (
                  <option key={c.cropId} value={c.cropId}>
                    {isOr ? `${c.nameOr} (${formatInr(c.modalPrice)}/Qtl)` : `${c.nameEn} (${formatInr(c.modalPrice)}/Qtl)`}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label
                htmlFor="mandi-calc-qtl"
                className="block text-xs font-semibold text-slate-700"
              >
                {isOr ? 'ପରିମାଣ (କ୍ୱିଣ୍ଟାଲ୍)' : 'Quantity (Quintals)'}
              </label>
              <input
                id="mandi-calc-qtl"
                type="number"
                min="0"
                max="10000"
                step="0.5"
                value={lotQuintals}
                onChange={(e) => setLotQuintals(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-4 pt-2 md:pt-0 md:pl-4 md:border-l md:border-slate-100">
              <div>
                <p className="text-xs text-slate-500">
                  {isOr ? 'ମଣ୍ଡି ଆନୁମାନିକ ମୂଲ୍ୟ' : 'Local Mandi Value'}
                </p>
                <p className="text-xl font-extrabold text-slate-950 font-mono tabular-nums mt-0.5">
                  {formatInr(parsedQuintals * calcCrop.modalPrice)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {isOr ? 'ସରକାରୀ MSP ମୂଲ୍ୟ' : 'At Govt MSP'}
                </p>
                <p className="text-xl font-extrabold text-emerald-800 font-mono tabular-nums mt-0.5">
                  {calcCrop.mspPrice !== null
                    ? formatInr(parsedQuintals * calcCrop.mspPrice)
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* INTEGRATED VERIFIED BUYER CONNECTOR */}
      {calcCrop && (
        <MandiBuyerConnectorPanel
          lang={lang}
          districtId={selectedDistrict.id}
          districtName={isOr ? selectedDistrict.nameOr : selectedDistrict.nameEn}
          mandiName={activeMarketLabel}
          selectedCrop={calcCrop}
          quantityQuintals={parsedQuintals}
          sectionRef={buyerSectionRef}
        />
      )}
    </div>
  );
}
