import { useRef, useState } from 'react';
import { Printer, Wheat, PackageCheck, Users, Calendar, Loader2 } from 'lucide-react';
import { buildMdmBillFilename, exportMdmBillToPdf } from '../../utils/mdmPdfExport';
import type { Language } from '../../types';
import {
  DAY_NAMES_SHORT_EN,
  DAY_NAMES_SHORT_OR,
  MDM_SECTIONS,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  getEnabledSections,
  numberToIndianWords,
  type MdmFullComputation,
  type MdmSectionId,
  type MdmStoreState,
} from '../../utils/mdmEngine';

interface MdmLaddooAndStockProps {
  lang: Language;
  state: MdmStoreState;
  computed: MdmFullComputation;
  onUpdateState: (updater: (prev: MdmStoreState) => MdmStoreState) => void;
}

export function MdmLaddooAndStock({
  lang,
  state,
  computed,
  onUpdateState,
}: MdmLaddooAndStockProps) {
  const isOr = lang === 'or';
  const [innerTab, setInnerTab] = useState<'laddoo' | 'rice'>('laddoo');
  const [ricePoolView, setRicePoolView] = useState<'primaryPool' | 'secondary'>('primaryPool');
  const [exportingPdf, setExportingPdf] = useState(false);
  const captureRef = useRef<HTMLDivElement | null>(null);

  const enabledSections = getEnabledSections(state);
  const enabledPriUpSections = (['balVatika', 'primary', 'upperPrimary'] as const).filter((id) =>
    Boolean(state.enabledSections[id])
  );
  const hasPriUp = enabledPriUpSections.length > 0;
  const hasSecondary = Boolean(state.enabledSections.secondary);
  const effectiveRicePoolView: 'primaryPool' | 'secondary' =
    ricePoolView === 'primaryPool' && !hasPriUp && hasSecondary
      ? 'secondary'
      : ricePoolView === 'secondary' && !hasSecondary && hasPriUp
      ? 'primaryPool'
      : ricePoolView;

  const monthName = isOr
    ? MONTH_NAMES_OR[state.profile.month - 1]
    : MONTH_NAMES_EN[state.profile.month - 1];

  const { laddoo, riceStock } = computed;
  const laddooCombinedRate = state.rates.laddooIngredientPerPiece + state.rates.laddooCchPerPiece;

  const updateCchName = (id: string, name: string) => {
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.map((c) => (c.id === id ? { ...c, name } : c)),
    }));
  };

  const updateCchAccount = (id: string, bankAccountOrPhone: string) => {
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.map((c) => (c.id === id ? { ...c, bankAccountOrPhone } : c)),
    }));
  };

  const updateOpeningRice = (sectionId: MdmSectionId, val: number) => {
    onUpdateState((prev) => ({
      ...prev,
      riceStock: {
        ...prev.riceStock,
        openingKg: {
          ...prev.riceStock.openingKg,
          [sectionId]: Math.max(0, val),
        },
      },
    }));
  };

  return (
    <div className="space-y-6">
      {/* Sub-view Switcher & Print CTA (hidden in print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
          <button
            type="button"
            onClick={() => setInnerTab('laddoo')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px] ${
              innerTab === 'laddoo'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wheat className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ମାଣ୍ଡିଆ ଲଡ଼ୁ ଓ ଆନେକ୍ସର୍-୩/୪'
                : 'Millet Laddoo & Annexure 3 / 4'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('rice')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px] ${
              innerTab === 'rice'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PackageCheck className="w-4 h-4 shrink-0" />
            <span>
              {isOr ? 'ଦୈନିକ ଚାଉଳ ଷ୍ଟକ୍ ରେଜିଷ୍ଟର୍' : 'Daily Rice Stock Register'}
            </span>
          </button>
        </div>

        <button
          type="button"
          disabled={exportingPdf}
          onClick={async () => {
            if (!captureRef.current || exportingPdf) return;
            setExportingPdf(true);
            try {
              const filename = buildMdmBillFilename(
                state.profile.schoolName,
                MONTH_NAMES_EN[state.profile.month - 1],
                state.profile.year,
                innerTab === 'laddoo' ? 'MDM_Laddoo_Annexures' : 'MDM_Rice_Stock_Register'
              );
              await exportMdmBillToPdf({
                element: captureRef.current,
                filename,
                openPrintDialog: true,
              });
            } catch {
              // Fallback print already triggered inside helper
            } finally {
              setExportingPdf(false);
            }
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[44px]"
        >
          {exportingPdf ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <Printer className="w-4 h-4 shrink-0" />
          )}
          <span>
            {exportingPdf
              ? isOr
                ? 'A4 PDF ପ୍ରସ୍ତୁତ ହେଉଛି...'
                : 'Generating A4 PDF...'
              : innerTab === 'laddoo'
              ? isOr
                ? 'ଆନେକ୍ସର୍-୩ ଓ ୪ PDF / ପ୍ରିଣ୍ଟ'
                : 'Download PDF & Print Annexures'
              : isOr
              ? 'ଚାଉଳ ଷ୍ଟକ୍ PDF / ପ୍ରିଣ୍ଟ'
              : 'Download PDF & Print Rice Stock'}
          </span>
        </button>
      </div>

      <div ref={captureRef} className="space-y-6">

      {/* ================================================================== */}
      {/* TAB A: NUTRITION-RICH MILLET LADDOO + ANNEXURE-3 & ANNEXURE-4       */}
      {/* ================================================================== */}
      {innerTab === 'laddoo' && (
        <div className="space-y-6">
          {/* Interactive Inputs Panel (No-Print) */}
          <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ମାଣ୍ଡିଆ ଲଡ଼ୁ କ୍ରୟ ଓ ପାଚିକା (CCH) ବିବରଣୀ'
                    : 'Millet Laddoo Procurement & CCH Honorarium Inputs'}
                </h3>
                <p className="text-sm text-slate-600">
                  {isOr
                    ? 'ମଙ୍ଗଳବାର, ଗୁରୁବାର ଓ ଶନିବାର ଉପସ୍ଥାନ ଅନୁଯାୟୀ ଲଡ଼ୁ ପରିମାଣ ଓ ପାଚିକା ପାରିଶ୍ରମିକ (₹0.26/ଲଡ଼ୁ) ସ୍ୱୟଂଚାଳିତ ଭାବେ ହିସାବ ହୁଏ।'
                    : `Synced automatically with Tuesday, Thursday, and Saturday attendance across ${enabledSections.length} active ${enabledSections.length === 1 ? 'section' : 'sections'} (34.04g / ₹3.24 ingredients + ₹0.26 CCH per laddoo).`}
                </p>
              </div>
              <div className="text-sm font-mono-tabular font-bold text-emerald-900">
                {laddoo.totalLaddoos.toLocaleString('en-IN')}{' '}
                {isOr ? 'ଲଡ଼ୁ' : 'Laddoos'} · ₹
                {laddoo.grandTotalLaddooCostRs.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>

            {/* Procurement Dates, Vouchers & Enrolled Students */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ସାମଗ୍ରୀ କ୍ରୟ ତାରିଖ (Batch 1)' : 'Material Procurement Date 1'}
                </label>
                <input
                  type="date"
                  value={state.laddoo.procurementDate1}
                  onChange={(e) =>
                    onUpdateState((p) => ({
                      ...p,
                      laddoo: { ...p.laddoo, procurementDate1: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ବିଲ୍ / ଭାଉଚର୍ ନଂ (Batch 1)' : 'Bill / Voucher No. 1'}
                </label>
                <input
                  type="text"
                  value={state.laddoo.voucherNo1}
                  onChange={(e) =>
                    onUpdateState((p) => ({
                      ...p,
                      laddoo: { ...p.laddoo, voucherNo1: e.target.value },
                    }))
                  }
                  placeholder="MDM/LD/01"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ସାମଗ୍ରୀ କ୍ରୟ ତାରିଖ (Batch 2)' : 'Material Procurement Date 2'}
                </label>
                <input
                  type="date"
                  value={state.laddoo.procurementDate2}
                  onChange={(e) =>
                    onUpdateState((p) => ({
                      ...p,
                      laddoo: { ...p.laddoo, procurementDate2: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ବିଲ୍ / ଭାଉଚର୍ ନଂ (Batch 2)' : 'Bill / Voucher No. 2'}
                </label>
                <input
                  type="text"
                  value={state.laddoo.voucherNo2}
                  onChange={(e) =>
                    onUpdateState((p) => ({
                      ...p,
                      laddoo: { ...p.laddoo, voucherNo2: e.target.value },
                    }))
                  }
                  placeholder="MDM/LD/02"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଯୋଗାଣକାରୀ / SHG ନାମ' : 'Vendor / SHG Supplier Name'}
                </label>
                <input
                  type="text"
                  value={state.laddoo.supplierName}
                  onChange={(e) =>
                    onUpdateState((p) => ({
                      ...p,
                      laddoo: { ...p.laddoo, supplierName: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ମୋଟ ନାମଲେଖା ଛାତ୍ରଛାତ୍ରୀ' : 'Total Enrolled Students'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={laddoo.totalEnrolledStudents}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdateState((p) => ({
                        ...p,
                        laddoo: {
                          ...p.laddoo,
                          customEnrolledOverride: raw === '' ? null : Math.max(0, Number(raw) || 0),
                        },
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                  />
                  {state.laddoo.customEnrolledOverride !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((p) => ({
                          ...p,
                          laddoo: { ...p.laddoo, customEnrolledOverride: null },
                        }))
                      }
                      className="text-xs font-semibold text-emerald-800 underline whitespace-nowrap cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 6-Member CCH Editor for Equal Laddoo Honorarium Split */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>
                    {isOr
                      ? `୬ ଜଣିଆ ପାଚିକା (CCH) ତାଲିକା — ସମାନ ଭାଗ (ମୋଟ ₹${laddoo.totalCchHonorariumRs.toFixed(2)})`
                      : `6-Member Cook-Cum-Helper (CCH) List — Equal Share of ₹${laddoo.totalCchHonorariumRs.toFixed(2)}`}
                  </span>
                </h4>
                <span className="text-xs text-slate-500">
                  {isOr
                    ? 'MDCF ପୃଷ୍ଠା-୨ ପାଚିକା ତାଲିକା ସହିତ ସଂଯୁକ୍ତ'
                    : 'Synced with MDCF Page 2 CCH Table'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {laddoo.cchShares.map((cch, idx) => (
                  <div
                    key={cch.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>CCH #{idx + 1}</span>
                      <span className="font-mono-tabular text-emerald-900">
                        ₹{cch.shareRs.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={cch.name}
                      onChange={(e) => updateCchName(cch.id, e.target.value)}
                      placeholder={`Cook-Cum-Helper ${idx + 1}`}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900"
                    />
                    <input
                      type="text"
                      value={cch.bankAccountOrPhone}
                      onChange={(e) => updateCchAccount(cch.id, e.target.value)}
                      placeholder="Bank A/c or Mobile"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-tabular text-slate-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* PRINTABLE ANNEXURE-3 & ANNEXURE-4 OFFICIAL REPORT */}
          <article className="print-paper-sheet rounded-2xl border-2 border-slate-300 bg-white p-6 sm:p-8 space-y-6">
            {/* ANNEXURE-3 */}
            <div className="space-y-4">
              <div className="border-b-2 border-slate-900 pb-3 text-center space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  PM POSHAN (MID-DAY MEAL) — MUKHYAMANTRI POSHAN SHAKTI NIRMAN (ODISHA)
                </p>
                <h3 className="text-lg font-extrabold text-slate-950">
                  ANNEXURE – 3 : MONTHLY MILLET LADDOO INGREDIENT &amp; EXPENDITURE STATEMENT
                </h3>
                <p className="text-xs font-semibold text-slate-700">
                  Served on Every Tuesday, Thursday &amp; Saturday (1 Laddoo = 34.04g · ₹
                  {state.rates.laddooIngredientPerPiece.toFixed(2)} Ingredients + ₹
                  {state.rates.laddooCchPerPiece.toFixed(2)} CCH = ₹{laddooCombinedRate.toFixed(2)}
                  /Laddoo)
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-slate-300 rounded-lg p-3 bg-slate-50/70">
                <div>
                  <span className="text-slate-500 block">School Name</span>
                  <strong className="text-slate-950">{state.profile.schoolName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">UDISE Code / G.P.</span>
                  <strong className="font-mono-tabular text-slate-950">
                    {state.profile.udiseCode} ({state.profile.gramPanchayat})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Month &amp; Year</span>
                  <strong className="text-slate-950">
                    {monthName} {state.profile.year}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Enrolled Students</span>
                  <strong className="font-mono-tabular text-slate-950">
                    {laddoo.totalEnrolledStudents}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Procurement Date(s)</span>
                  <strong className="font-mono-tabular text-slate-950">
                    {[state.laddoo.procurementDate1, state.laddoo.procurementDate2]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Bill / Voucher No(s).</span>
                  <strong className="font-mono-tabular text-slate-950">
                    {[state.laddoo.voucherNo1, state.laddoo.voucherNo2]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Laddoo Serving Days (Tue/Thu/Sat)</span>
                  <strong className="font-mono-tabular text-slate-950">
                    {laddoo.laddooDaysCount} Days
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Laddoos Distributed</span>
                  <strong className="font-mono-tabular text-emerald-900">
                    {laddoo.totalLaddoos.toLocaleString('en-IN')} pcs (
                    {laddoo.totalWeightKg.toFixed(3)} kg)
                  </strong>
                </div>
              </div>

              {/* Section-Wise Laddoo Count Strip */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-400 font-mono-tabular">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="border border-slate-400 p-2 text-left font-sans">Section</th>
                      {enabledSections.map((s) => (
                        <th key={s.id} className="border border-slate-400 p-2 text-right font-sans">
                          {s.shortEn}
                        </th>
                      ))}
                      <th className="border border-slate-400 p-2 text-right font-sans">
                        Grand Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 p-2 font-sans font-semibold">
                        Laddoos Served (Tue + Thu + Sat)
                      </td>
                      {enabledSections.map((s) => (
                        <td key={s.id} className="border border-slate-400 p-2 text-right">
                          {laddoo.sectionLaddoos[s.id].toLocaleString('en-IN')}
                        </td>
                      ))}
                      <td className="border border-slate-400 p-2 text-right font-bold">
                        {laddoo.totalLaddoos.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 7-Ingredient Detailed Breakdown Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-bold">
                      <th className="border border-slate-400 p-2 text-center w-10">Sl.</th>
                      <th className="border border-slate-400 p-2 text-left">
                        {isOr ? 'ସାମଗ୍ରୀ (Ingredient)' : 'Millet Laddoo Ingredient'}
                      </th>
                      <th className="border border-slate-400 p-2 text-right">Qty / Laddoo (g)</th>
                      <th className="border border-slate-400 p-2 text-right">Rate / Laddoo (₹)</th>
                      <th className="border border-slate-400 p-2 text-right">Total Qty (kg)</th>
                      <th className="border border-slate-400 p-2 text-right">Total Cost (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-tabular">
                    {laddoo.ingredients.map((ing, idx) => (
                      <tr key={ing.id}>
                        <td className="border border-slate-400 p-2 text-center">{idx + 1}</td>
                        <td className="border border-slate-400 p-2 font-sans font-medium text-slate-900">
                          {isOr ? ing.nameOr : ing.nameEn}
                        </td>
                        <td className="border border-slate-400 p-2 text-right">
                          {ing.gramsPerPiece.toFixed(2)} g
                        </td>
                        <td className="border border-slate-400 p-2 text-right">
                          ₹{ing.costPerPieceRs.toFixed(2)}
                        </td>
                        <td className="border border-slate-400 p-2 text-right font-semibold">
                          {ing.totalKg.toFixed(3)} kg
                        </td>
                        <td className="border border-slate-400 p-2 text-right font-semibold">
                          ₹{ing.totalCostRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold text-slate-950">
                      <td className="border border-slate-400 p-2 text-center" colSpan={2}>
                        Total Ingredient Cost (A)
                      </td>
                      <td className="border border-slate-400 p-2 text-right">34.04 g</td>
                      <td className="border border-slate-400 p-2 text-right">
                        ₹{state.rates.laddooIngredientPerPiece.toFixed(2)}
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        {laddoo.totalWeightKg.toFixed(3)} kg
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        ₹{laddoo.totalIngredientCostRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                    <tr className="font-semibold text-slate-900">
                      <td className="border border-slate-400 p-2 text-left font-sans" colSpan={3}>
                        Cook-Cum-Helper (CCH) Preparation Honorarium (B)
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        ₹{state.rates.laddooCchPerPiece.toFixed(2)}
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        {laddoo.totalLaddoos} pcs
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        ₹{laddoo.totalCchHonorariumRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50 font-extrabold text-slate-950">
                      <td className="border border-slate-400 p-2.5 text-left font-sans" colSpan={3}>
                        GRAND TOTAL MILLET LADDOO EXPENDITURE (A + B)
                      </td>
                      <td className="border border-slate-400 p-2.5 text-right">
                        ₹{laddooCombinedRate.toFixed(2)}
                      </td>
                      <td className="border border-slate-400 p-2.5 text-right">—</td>
                      <td className="border border-slate-400 p-2.5 text-right">
                        ₹{laddoo.grandTotalLaddooCostRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs font-semibold text-slate-800">
                Amount in Words: {numberToIndianWords(laddoo.grandTotalLaddooCostRs)} · Supplier:{' '}
                {state.laddoo.supplierName || '—'}
              </p>
            </div>

            {/* ANNEXURE-4 (CCH EQUAL HONORARIUM ACQUITTANCE ROLL) */}
            <div className="print-avoid-break border-t-2 border-slate-900 pt-5 space-y-4">
              <div className="text-center space-y-0.5">
                <h4 className="text-base font-extrabold text-slate-950">
                  ANNEXURE – 4 : COOK-CUM-HELPER (CCH) MILLET LADDOO HONORARIUM ACQUITTANCE ROLL
                </h4>
                <p className="text-xs text-slate-700">
                  Equal Distribution of Monthly Laddoo Preparation Incentive ({laddoo.totalLaddoos}{' '}
                  Laddoos × ₹0.26 = ₹{laddoo.totalCchHonorariumRs.toFixed(2)}) among{' '}
                  {laddoo.cchShares.length} CCH Members
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-bold">
                      <th className="border border-slate-400 p-2 text-center w-10">Sl.</th>
                      <th className="border border-slate-400 p-2 text-left">
                        Name of Cook-Cum-Helper (CCH)
                      </th>
                      <th className="border border-slate-400 p-2 text-left">
                        Bank A/c / Contact
                      </th>
                      <th className="border border-slate-400 p-2 text-right">
                        Equal Share Payable (₹)
                      </th>
                      <th className="border border-slate-400 p-2 text-center w-36">
                        Signature / LTI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-tabular">
                    {laddoo.cchShares.map((cch, idx) => (
                      <tr key={cch.id}>
                        <td className="border border-slate-400 p-2 text-center">{idx + 1}</td>
                        <td className="border border-slate-400 p-2 font-sans font-semibold text-slate-900">
                          {cch.name}
                        </td>
                        <td className="border border-slate-400 p-2 text-xs text-slate-700">
                          {cch.bankAccountOrPhone || '—'}
                        </td>
                        <td className="border border-slate-400 p-2 text-right font-bold text-slate-950">
                          ₹{cch.shareRs.toFixed(2)}
                        </td>
                        <td className="border border-slate-400 p-2 h-9"></td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold text-slate-950">
                      <td className="border border-slate-400 p-2 text-right font-sans" colSpan={3}>
                        Total CCH Laddoo Honorarium Disbursed
                      </td>
                      <td className="border border-slate-400 p-2 text-right">
                        ₹{laddoo.totalCchHonorariumRs.toFixed(2)}
                      </td>
                      <td className="border border-slate-400 p-2"></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-xs font-bold text-slate-900">
                <div>
                  <div className="border-t border-slate-700 pt-1.5 w-52">
                    Signature of SMC Chairperson
                  </div>
                  <p className="font-normal text-slate-600 mt-0.5">
                    {state.profile.smcChairpersonName}
                  </p>
                </div>
                <div className="text-right flex flex-col items-end">
                  <div className="border-t border-slate-700 pt-1.5 w-56 text-center">
                    Signature of Head Master with Seal
                  </div>
                  <p className="font-normal text-slate-600 mt-0.5">
                    {state.profile.hmName} · {state.profile.schoolName}
                  </p>
                </div>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB B: DAILY RICE STOCK REGISTER (5% / 25% / 70% + SECONDARY)       */}
      {/* ================================================================== */}
      {innerTab === 'rice' && (
        <div className="space-y-6">
          {/* Stock Inputs & 5% / 25% / 70% Auto Allocation Card (No-Print) */}
          <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h3 className="text-lg font-bold text-slate-950">
                {isOr
                  ? 'ଚାଉଳ ଷ୍ଟକ୍ ଓ ୫% / ୨୫% / ୭୦% ସ୍ୱୟଂଚାଳିତ ବଣ୍ଟନ'
                  : 'Rice Stock Inputs & Automatic 5% / 25% / 70% Allocation'}
              </h3>
              <p className="text-sm text-slate-600">
                {isOr
                  ? 'ପ୍ରାଥମିକ / ଉଚ୍ଚ ପ୍ରାଥମିକ ଚାଉଳ ପ୍ରାପ୍ତି ସ୍ୱୟଂଚାଳିତ ଭାବେ ବାଲ୍ ବାଟିକା (୫%), ପ୍ରାଥମିକ (୨୫%), ଏବଂ ଉଚ୍ଚ ପ୍ରାଥମିକ (୭୦%) ମଧ୍ୟରେ ବଣ୍ଟନ ହୁଏ। ମାଧ୍ୟମିକ (IX–X) ଷ୍ଟକ୍ ପୃଥକ୍ ଭାବେ ହିସାବ ହୁଏ।'
                  : 'Primary/UP rice receipts are automatically split 5% Bal Vatika, 25% Primary (I–V), and 70% Upper Primary (VI–VIII). Secondary (IX–X) rice stock is tracked separately at 200g/student.'}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Primary / UP Pool Controls */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
                <h4 className="text-sm font-bold text-slate-900">
                  {isOr
                    ? 'ପ୍ରାଥମିକ / ଉଚ୍ଚ ପ୍ରାଥମିକ ଚାଉଳ ପୁଲ୍ (BV + I–V + VI–VIII)'
                    : 'Primary & Upper Primary Pool (100g / 100g / 150g)'}
                </h4>

                {hasPriUp && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {enabledPriUpSections.map((secId) => {
                      const meta = MDM_SECTIONS.find((s) => s.id === secId)!;
                      return (
                        <div key={secId}>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            {isOr ? meta.shortOr : meta.shortEn}{' '}
                            {isOr ? 'ପ୍ରାରମ୍ଭିକ (kg)' : 'Opening (kg)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={state.riceStock.openingKg[secId]}
                            onChange={(e) => updateOpeningRice(secId, Number(e.target.value) || 0)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପ୍ରାପ୍ତ ଚାଉଳ (Primary/UP kg)' : 'Primary/UP Rice Received (kg)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={state.riceStock.primaryPoolReceivedKg}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          riceStock: {
                            ...p.riceStock,
                            primaryPoolReceivedKg: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ପ୍ରାପ୍ତି ତାରିଖ' : 'Receipt Date'}</span>
                    </label>
                    <input
                      type="date"
                      value={state.riceStock.primaryPoolReceiptDate}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          riceStock: { ...p.riceStock, primaryPoolReceiptDate: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular border-t border-slate-200 pt-3">
                  <div>
                    <span className="font-sans text-slate-500 block">Bal Vatika (5%)</span>
                    <strong className="text-slate-900">
                      {riceStock.primaryPool.allocationBalVatikaKg.toFixed(2)} kg
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 block">Primary I–V (25%)</span>
                    <strong className="text-slate-900">
                      {riceStock.primaryPool.allocationPrimaryKg.toFixed(2)} kg
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 block">Upper Pry (70%)</span>
                    <strong className="text-slate-900">
                      {riceStock.primaryPool.allocationUpperPrimaryKg.toFixed(2)} kg
                    </strong>
                  </div>
                </div>
              </div>

              {/* Secondary Pool Controls */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
                <h4 className="text-sm font-bold text-slate-900">
                  {isOr
                    ? 'ମାଧ୍ୟମିକ (IX–X) ପୃଥକ୍ ଚାଉଳ ଷ୍ଟକ୍ (200g/ଛାତ୍ର)'
                    : 'Secondary (Classes IX–X) Separate Rice Stock (200g/student)'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପ୍ରାରମ୍ଭିକ ଷ୍ଟକ୍ (kg)' : 'Opening Balance (kg)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={state.riceStock.openingKg.secondary}
                      onChange={(e) => updateOpeningRice('secondary', Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପ୍ରାପ୍ତ ଚାଉଳ (kg)' : 'Rice Received (kg)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={state.riceStock.secondaryReceivedKg}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          riceStock: {
                            ...p.riceStock,
                            secondaryReceivedKg: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପ୍ରାପ୍ତି ତାରିଖ' : 'Receipt Date'}
                    </label>
                    <input
                      type="date"
                      value={state.riceStock.secondaryReceiptDate}
                      onChange={(e) =>
                        onUpdateState((p) => ({
                          ...p,
                          riceStock: { ...p.riceStock, secondaryReceiptDate: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular border-t border-slate-200 pt-3">
                  <div>
                    <span className="font-sans text-slate-500 block">Total Available</span>
                    <strong className="text-slate-900">
                      {riceStock.bySection.secondary.totalAvailableKg.toFixed(2)} kg
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 block">Monthly Used</span>
                    <strong className="text-slate-900">
                      {riceStock.secondaryPool.consumedKg.toFixed(2)} kg
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 block">Closing Stock</span>
                    <strong
                      className={
                        riceStock.secondaryPool.closingKg < 0 ? 'text-red-700' : 'text-emerald-900'
                      }
                    >
                      {riceStock.secondaryPool.closingKg.toFixed(2)} kg
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* PRINTABLE RICE STOCK SUMMARY & DAILY RUNNING REGISTER */}
          <article className="print-paper-sheet rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  {isOr
                    ? `ଦୈନିକ ଚାଉଳ ଷ୍ଟକ୍ ରେଜିଷ୍ଟର୍ — ${monthName} ${state.profile.year}`
                    : `Daily Rice Stock Register — ${monthName} ${state.profile.year}`}
                </h3>
                <p className="text-xs text-slate-600">
                  {state.profile.schoolName} · UDISE: {state.profile.udiseCode}
                </p>
              </div>

              <div className="no-print flex gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
                {hasPriUp && (
                  <button
                    type="button"
                    onClick={() => setRicePoolView('primaryPool')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap ${
                      effectiveRicePoolView === 'primaryPool'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Primary &amp; UP Pool
                  </button>
                )}
                {hasSecondary && (
                  <button
                    type="button"
                    onClick={() => setRicePoolView('secondary')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap ${
                      effectiveRicePoolView === 'secondary'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Secondary (IX–X)
                  </button>
                )}
              </div>
            </div>

            {/* Section-Wise Stock Allocation Summary Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse border border-slate-300 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold font-sans">
                    <th className="border border-slate-300 p-2 text-left">Section &amp; Allocation</th>
                    <th className="border border-slate-300 p-2 text-right">Norm</th>
                    <th className="border border-slate-300 p-2 text-right">Opening (kg)</th>
                    <th className="border border-slate-300 p-2 text-right">Received (kg)</th>
                    <th className="border border-slate-300 p-2 text-right">Total (kg)</th>
                    <th className="border border-slate-300 p-2 text-right">Consumed (kg)</th>
                    <th className="border border-slate-300 p-2 text-right">Closing (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      { id: 'balVatika', label: 'Bal Vatika (5% of Pri/UP Receipt)' },
                      { id: 'primary', label: 'Primary I–V (25% of Pri/UP Receipt)' },
                      { id: 'upperPrimary', label: 'Upper Primary VI–VIII (70% of Pri/UP Receipt)' },
                      { id: 'secondary', label: 'Secondary / High School IX–X (Separate)' },
                    ] as const
                  )
                    .filter((row) => Boolean(state.enabledSections[row.id]))
                    .map((row) => {
                      const r = riceStock.bySection[row.id];
                      const riceG = state.sectionNorms[row.id].riceG;
                      return (
                        <tr key={row.id}>
                          <td className="border border-slate-300 p-2 font-sans font-semibold text-slate-900">
                            {row.label}
                          </td>
                          <td className="border border-slate-300 p-2 text-right text-slate-600">
                            {riceG}g
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {r.openingKg.toFixed(3)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {r.receivedKg.toFixed(3)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {r.totalAvailableKg.toFixed(3)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right font-semibold">
                            {r.consumedKg.toFixed(3)}
                          </td>
                          <td
                            className={`border border-slate-300 p-2 text-right font-bold ${
                              r.closingKg < 0 ? 'text-red-700' : 'text-emerald-900'
                            }`}
                          >
                            {r.closingKg.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-300 p-2 font-sans" colSpan={2}>
                      GRAND TOTAL RICE STOCK ({enabledSections.length}{' '}
                      {enabledSections.length === 1 ? 'SECTION' : 'SECTIONS'})
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {riceStock.grandTotal.openingKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {riceStock.grandTotal.receivedKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {riceStock.grandTotal.totalAvailableKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {riceStock.grandTotal.consumedKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {riceStock.grandTotal.closingKg.toFixed(3)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Daily Running Register Table */}
            {effectiveRicePoolView === 'primaryPool' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 font-mono-tabular">
                  <thead>
                    <tr className="bg-slate-900 text-white font-sans">
                      <th className="border border-slate-700 p-2 text-left">Date</th>
                      <th className="border border-slate-700 p-2 text-center">Day</th>
                      <th className="border border-slate-700 p-2 text-right">Opening (kg)</th>
                      <th className="border border-slate-700 p-2 text-right">Received (kg)</th>
                      {state.enabledSections.balVatika && (
                        <th className="border border-slate-700 p-2 text-right">
                          BV ({state.sectionNorms.balVatika.riceG}g)
                        </th>
                      )}
                      {state.enabledSections.primary && (
                        <th className="border border-slate-700 p-2 text-right">
                          Pri ({state.sectionNorms.primary.riceG}g)
                        </th>
                      )}
                      {state.enabledSections.upperPrimary && (
                        <th className="border border-slate-700 p-2 text-right">
                          UP ({state.sectionNorms.upperPrimary.riceG}g)
                        </th>
                      )}
                      <th className="border border-slate-700 p-2 text-right">Total Used (kg)</th>
                      <th className="border border-slate-700 p-2 text-right">Closing (kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {riceStock.primaryPool.dailyRows.map((d) => (
                      <tr
                        key={d.date}
                        className={d.isHoliday ? 'bg-slate-100/80 text-slate-500' : 'bg-white'}
                      >
                        <td className="border border-slate-300 p-1.5 whitespace-nowrap font-semibold">
                          {d.date}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center font-sans">
                          {isOr ? DAY_NAMES_SHORT_OR[d.dayOfWeek] : DAY_NAMES_SHORT_EN[d.dayOfWeek]}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right">
                          {d.openingKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right font-semibold text-emerald-800">
                          {d.receivedKg > 0 ? `+${d.receivedKg.toFixed(2)}` : '—'}
                        </td>
                        {state.enabledSections.balVatika && (
                          <td className="border border-slate-300 p-1.5 text-right">
                            {d.balVatikaUsedKg > 0 ? d.balVatikaUsedKg.toFixed(3) : '—'}
                          </td>
                        )}
                        {state.enabledSections.primary && (
                          <td className="border border-slate-300 p-1.5 text-right">
                            {d.primaryUsedKg > 0 ? d.primaryUsedKg.toFixed(3) : '—'}
                          </td>
                        )}
                        {state.enabledSections.upperPrimary && (
                          <td className="border border-slate-300 p-1.5 text-right">
                            {d.upperPrimaryUsedKg > 0 ? d.upperPrimaryUsedKg.toFixed(3) : '—'}
                          </td>
                        )}
                        <td className="border border-slate-300 p-1.5 text-right font-semibold">
                          {d.totalUsedKg > 0 ? d.totalUsedKg.toFixed(3) : '—'}
                        </td>
                        <td
                          className={`border border-slate-300 p-1.5 text-right font-bold ${
                            d.closingKg < 0 ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {d.closingKg.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 font-mono-tabular">
                  <thead>
                    <tr className="bg-slate-900 text-white font-sans">
                      <th className="border border-slate-700 p-2 text-left">Date</th>
                      <th className="border border-slate-700 p-2 text-center">Day</th>
                      <th className="border border-slate-700 p-2 text-right">Opening (kg)</th>
                      <th className="border border-slate-700 p-2 text-right">Received (kg)</th>
                      <th className="border border-slate-700 p-2 text-right">
                        Secondary Used @ {state.sectionNorms.secondary.riceG}g (kg)
                      </th>
                      <th className="border border-slate-700 p-2 text-right">Closing (kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {riceStock.secondaryPool.dailyRows.map((d) => (
                      <tr
                        key={d.date}
                        className={d.isHoliday ? 'bg-slate-100/80 text-slate-500' : 'bg-white'}
                      >
                        <td className="border border-slate-300 p-1.5 whitespace-nowrap font-semibold">
                          {d.date}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center font-sans">
                          {isOr ? DAY_NAMES_SHORT_OR[d.dayOfWeek] : DAY_NAMES_SHORT_EN[d.dayOfWeek]}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right">
                          {d.openingKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right font-semibold text-emerald-800">
                          {d.receivedKg > 0 ? `+${d.receivedKg.toFixed(2)}` : '—'}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right font-semibold">
                          {d.usedKg > 0 ? d.usedKg.toFixed(3) : '—'}
                        </td>
                        <td
                          className={`border border-slate-300 p-1.5 text-right font-bold ${
                            d.closingKg < 0 ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {d.closingKg.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </div>
      )}
      </div>
    </div>
  );
}
