import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Printer,
  Download,
  FileDown,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import { buildMdmBillFilename, exportMdmBillToPdf } from '../../utils/mdmPdfExport';
import type { Language } from '../../types';
import {
  MDM_SECTIONS,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  getEnabledSections,
  type CchMember,
  type EnrolmentBreakdown,
  type MdmFullComputation,
  type MdmSectionId,
  type MdmStoreState,
} from '../../utils/mdmEngine';

interface MdmMdcfBillProps {
  lang: Language;
  state: MdmStoreState;
  computed: MdmFullComputation;
  onUpdateState: (updater: (prev: MdmStoreState) => MdmStoreState) => void;
  autoGenerateTrigger?: number;
}

export function MdmMdcfBill({
  lang,
  state,
  computed,
  onUpdateState,
  autoGenerateTrigger = 0,
}: MdmMdcfBillProps) {
  const isOr = lang === 'or';
  const [editorTab, setEditorTab] = useState<'profile' | 'enrolment' | 'funds' | 'page2'>(
    'profile'
  );
  const [showEditor, setShowEditor] = useState(true);
  const [pdfStatus, setPdfStatus] = useState<'idle' | 'generating' | 'done' | 'error'>('idle');
  const [lastFilename, setLastFilename] = useState<string>('');
  const billCaptureRef = useRef<HTMLElement | null>(null);
  const handledTriggerRef = useRef<number>(0);

  const enabledSections = getEnabledSections(state);
  const monthNameEn = MONTH_NAMES_EN[state.profile.month - 1];
  const monthNameDisplay = isOr ? MONTH_NAMES_OR[state.profile.month - 1] : monthNameEn;

  const handleGenerateMdmBill = useCallback(
    async (openPrintDialog: boolean) => {
      if (!billCaptureRef.current || pdfStatus === 'generating') return;
      const filename = buildMdmBillFilename(
        state.profile.schoolName,
        monthNameEn,
        state.profile.year,
        'MDM_Bill'
      );
      setLastFilename(filename);
      try {
        await exportMdmBillToPdf({
          element: billCaptureRef.current,
          filename,
          openPrintDialog,
          onStatusChange: (status) => setPdfStatus(status),
        });
      } catch {
        // Error state already updated inside exportMdmBillToPdf
      }
    },
    [monthNameEn, pdfStatus, state.profile.schoolName, state.profile.year]
  );

  // If triggered from another MDM sub-tab ("Generate MDM Bill"), wait for paint then export + print
  useEffect(() => {
    if (autoGenerateTrigger > 0 && autoGenerateTrigger !== handledTriggerRef.current) {
      handledTriggerRef.current = autoGenerateTrigger;
      const timer = window.setTimeout(() => {
        void handleGenerateMdmBill(true);
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [autoGenerateTrigger, handleGenerateMdmBill]);

  const updateEnrolmentCell = (
    sec: MdmSectionId,
    field: keyof EnrolmentBreakdown,
    value: number
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      enrolment: {
        ...prev.enrolment,
        [sec]: {
          ...prev.enrolment[sec],
          [field]: Math.max(0, Math.round(value)),
        },
      },
    }));
  };

  const updateFundCell = (
    sec: MdmSectionId,
    field: 'openingRs' | 'receivedRs',
    value: number
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      funds: {
        ...prev.funds,
        [sec]: {
          ...prev.funds[sec],
          [field]: Math.max(0, value),
        },
      },
    }));
  };

  const updateCch = (id: string, patch: Partial<CchMember>) => {
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const addCchRow = () => {
    const idx = state.cchList.length + 1;
    const newMember: CchMember = {
      id: `cch-${Date.now()}`,
      name: `Cook-Cum-Helper ${idx}`,
      gender: 'F',
      category: 'OBC',
      isBpl: true,
      paymentMode: 'Bank Transfer',
      monthlyHonorariumRs: 3000,
      isTrained: true,
      bankAccountOrPhone: '',
    };
    onUpdateState((prev) => ({
      ...prev,
      cchList: [...prev.cchList, newMember],
    }));
  };

  const removeCchRow = (id: string) => {
    if (state.cchList.length <= 1) return;
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.filter((c) => c.id !== id),
    }));
  };

  const totalCchMonthlyHonorarium = state.cchList.reduce(
    (sum, c) => sum + (Number(c.monthlyHonorariumRs) || 0),
    0
  );
  const totalTrainedCch = state.cchList.filter((c) => c.isTrained).length;

  const tickBox = (checked: boolean) => (
    <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-900 text-[10px] font-bold leading-none mr-1">
      {checked ? '✓' : ''}
    </span>
  );

  return (
    <div className="space-y-6">
      {/* Top Action Bar & Collapsible MDCF Data Editor (Hidden in Print) */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-950">
              {isOr
                ? 'ସରକାରୀ MDCF ମାସିକ ବିଲ୍ ଜେନେରେଟର୍ (ପୃଷ୍ଠା ୧ ଓ ପୃଷ୍ଠା ୨)'
                : 'Official Printable MDCF Monthly Bill (Page 1 & Page 2)'}
            </h3>
            <p className="text-sm text-slate-600">
              {isOr
                ? 'ବିଦ୍ୟାଳୟ ବିବରଣୀ, ନାମଲେଖା, ଫଣ୍ଡ୍ ଏବଂ ପୃଷ୍ଠା-୨ ସୂଚନା ସଂଶୋଧନ କରନ୍ତୁ — ନିମ୍ନରେ ଥିବା ଦୁଇ-ପୃଷ୍ଠାର MDCF ବିଲ୍ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଅପଡେଟ୍ ହେବ।'
                : 'Edit school profile, enrolment matrix, fund balances, and Page 2 compliance details — the official two-page MDCF bill updates live below.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEditor((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>{showEditor ? (isOr ? 'ଫର୍ମ ଲୁଚାନ୍ତୁ' : 'Hide Editor') : isOr ? 'ଫର୍ମ ଖୋଲନ୍ତୁ' : 'Edit MDCF Inputs'}</span>
              {showEditor ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              disabled={pdfStatus === 'generating'}
              onClick={() => void handleGenerateMdmBill(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 text-emerald-950 px-3.5 py-2.5 text-sm font-semibold hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'PDF ଡାଉନଲୋଡ୍' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3.5 py-2.5 text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
            </button>
            <button
              type="button"
              disabled={pdfStatus === 'generating'}
              onClick={() => void handleGenerateMdmBill(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-950 text-white px-4 py-2.5 text-sm font-bold hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              {pdfStatus === 'generating' ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4 shrink-0" />
              )}
              <span>
                {pdfStatus === 'generating'
                  ? isOr
                    ? 'A4 PDF ପ୍ରସ୍ତୁତ ହେଉଛି...'
                    : 'Generating A4 PDF...'
                  : isOr
                  ? 'MDM ବିଲ୍ ତିଆରି କରନ୍ତୁ (PDF ଓ ପ୍ରିଣ୍ଟ)'
                  : 'Generate MDM Bill'}
              </span>
            </button>
          </div>
        </div>

        {pdfStatus === 'done' && lastFilename && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-medium text-emerald-950 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `A4 Portrait PDF ଡାଉନଲୋଡ୍ ହେଲା: ${lastFilename}`
                  : `A4 Portrait MDM Bill PDF saved: ${lastFilename}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPdfStatus('idle')}
              className="text-xs font-bold underline cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
            </button>
          </div>
        )}

        {pdfStatus === 'error' && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-medium text-amber-950 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {isOr
                  ? 'ସିଧା PDF ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ — ପ୍ରିଣ୍ଟ ଡାଏଲଗ୍ ଖୋଲାଯାଇଛି (Save as PDF ଚୟନ କରନ୍ତୁ)।'
                  : 'Direct PDF save encountered a browser limit — Print Dialog opened (choose "Save as PDF").'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPdfStatus('idle')}
              className="text-xs font-bold underline cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
            </button>
          </div>
        )}

        {showEditor && (
          <div className="space-y-4">
            {/* Editor Sub-Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
              {(
                [
                  { id: 'profile', label: isOr ? 'ବିଦ୍ୟାଳୟ ପ୍ରୋଫାଇଲ୍' : 'School Profile & HM' },
                  { id: 'enrolment', label: isOr ? 'ନାମଲେଖା (Table 2)' : 'Enrolment Matrix (Table 2)' },
                  { id: 'funds', label: isOr ? 'ଫଣ୍ଡ୍ ଓ MME (Table 3)' : 'MDM Funds & MME (Table 3)' },
                  { id: 'page2', label: isOr ? 'ପୃଷ୍ଠା-୨ (CCH, ଜଳ, ସ୍ୱାସ୍ଥ୍ୟ)' : 'Page 2 (CCH, Water, Health)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditorTab(t.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                    editorTab === t.id
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* EDITOR TAB 1: SCHOOL PROFILE */}
            {editorTab === 'profile' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">School Name</label>
                  <input
                    type="text"
                    value={state.profile.schoolName}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, schoolName: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gram Panchayat (G.P.)</label>
                  <input
                    type="text"
                    value={state.profile.gramPanchayat}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, gramPanchayat: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Block / District</label>
                  <input
                    type="text"
                    value={state.profile.blockDistrict}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, blockDistrict: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">School UDISE Code</label>
                  <input
                    type="text"
                    value={state.profile.udiseCode}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, udiseCode: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">MDM Bank Account No.</label>
                  <input
                    type="text"
                    value={state.profile.mdmBankAccountNo}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, mdmBankAccountNo: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Head Master Name</label>
                  <input
                    type="text"
                    value={state.profile.hmName}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, hmName: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">HM Phone Number</label>
                  <input
                    type="tel"
                    value={state.profile.hmPhone}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, hmPhone: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">SMC Chairperson Name</label>
                  <input
                    type="text"
                    value={state.profile.smcChairpersonName}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: { ...p.profile, smcChairpersonName: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Management Type</label>
                  <select
                    value={state.profile.managementType}
                    onChange={(e) =>
                      onUpdateState((p) => ({
                        ...p,
                        profile: {
                          ...p.profile,
                          managementType: e.target.value as 'HM & SHG' | 'HM' | 'SHG',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold min-h-[42px]"
                  >
                    <option value="HM & SHG">HM &amp; SHG</option>
                    <option value="HM">HM</option>
                    <option value="SHG">SHG</option>
                  </select>
                </div>
              </div>
            )}

            {/* EDITOR TAB 2: ENROLMENT MATRIX */}
            {editorTab === 'enrolment' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ପ୍ରତ୍ୟେକ ବର୍ଗର ନାମଲେଖା ଭରନ୍ତୁ — ହିତାଧିକାରୀ (Beneficiaries) ସଂଖ୍ୟା ROUNDUP(Meals / Total Enrolment × Category Enrolment) ଅନୁଯାୟୀ ସ୍ୱୟଂଚାଳିତ ଭାବେ ହିସାବ ହେବ ଏବଂ Others-Girls ସ୍ତମ୍ଭ ବଳକା ସନ୍ତୁଳନ କରିବ।'
                    : 'Enter category-wise enrolment below. Beneficiaries are auto-calculated using ROUNDUP(Meals Served / Total Enrolment × Category Enrolment), with Others-Girls balancing any rounding remainder.'}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-slate-200 font-mono-tabular">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-sans font-bold">
                        <th className="border border-slate-200 p-2 text-left">Section</th>
                        <th className="border border-slate-200 p-2 text-center">SC-B</th>
                        <th className="border border-slate-200 p-2 text-center">SC-G</th>
                        <th className="border border-slate-200 p-2 text-center">ST-B</th>
                        <th className="border border-slate-200 p-2 text-center">ST-G</th>
                        <th className="border border-slate-200 p-2 text-center">Oth-B</th>
                        <th className="border border-slate-200 p-2 text-center">Oth-G</th>
                        <th className="border border-slate-200 p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enabledSections.map((sec) => {
                        const row = computed.beneficiaryMatrix.find((m) => m.sectionId === sec.id);
                        const enr = state.enrolment[sec.id];
                        return (
                          <tr key={sec.id}>
                            <td className="border border-slate-200 p-2 font-sans font-semibold text-slate-900">
                              {sec.mdcfLabelEn}
                            </td>
                            {(
                              [
                                'scBoys',
                                'scGirls',
                                'stBoys',
                                'stGirls',
                                'othersBoys',
                                'othersGirls',
                              ] as const
                            ).map((key) => (
                              <td key={key} className="border border-slate-200 p-1.5 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={enr[key]}
                                  onChange={(e) =>
                                    updateEnrolmentCell(sec.id, key, Number(e.target.value) || 0)
                                  }
                                  className="w-16 text-center rounded border border-slate-300 px-1.5 py-1 text-xs"
                                />
                              </td>
                            ))}
                            <td className="border border-slate-200 p-2 text-right font-bold text-slate-900">
                              {row?.enrolment.grandTotal ?? 0}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* EDITOR TAB 3: MDM FUND BALANCES & MME */}
            {editorTab === 'funds' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-slate-200 font-mono-tabular">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-sans font-bold">
                        <th className="border border-slate-200 p-2 text-left">Section</th>
                        <th className="border border-slate-200 p-2 text-right">Opening (₹)</th>
                        <th className="border border-slate-200 p-2 text-right">Received (₹)</th>
                        <th className="border border-slate-200 p-2 text-right">Expenditure (Auto ₹)</th>
                        <th className="border border-slate-200 p-2 text-right">Closing (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enabledSections.map((sec) => {
                        const f = computed.fundLedger[sec.id];
                        return (
                          <tr key={sec.id}>
                            <td className="border border-slate-200 p-2 font-sans font-semibold">
                              {sec.mdcfLabelEn}
                            </td>
                            <td className="border border-slate-200 p-1.5 text-right">
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={state.funds[sec.id].openingRs}
                                onChange={(e) =>
                                  updateFundCell(sec.id, 'openingRs', Number(e.target.value) || 0)
                                }
                                className="w-24 text-right rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="border border-slate-200 p-1.5 text-right">
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={state.funds[sec.id].receivedRs}
                                onChange={(e) =>
                                  updateFundCell(sec.id, 'receivedRs', Number(e.target.value) || 0)
                                }
                                className="w-24 text-right rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="border border-slate-200 p-2 text-right font-semibold text-slate-800">
                              ₹{f.expenditureRs.toFixed(2)}
                            </td>
                            <td
                              className={`border border-slate-200 p-2 text-right font-bold ${
                                f.closingRs < 0 ? 'text-red-700' : 'text-emerald-900'
                              }`}
                            >
                              ₹{f.closingRs.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">MME Expenses (Page 2)</h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">MME Opening (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={state.page2.mmeOpeningRs}
                        onChange={(e) =>
                          onUpdateState((p) => ({
                            ...p,
                            page2: { ...p.page2, mmeOpeningRs: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">MME Received (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={state.page2.mmeReceivedRs}
                        onChange={(e) =>
                          onUpdateState((p) => ({
                            ...p,
                            page2: { ...p.page2, mmeReceivedRs: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">MME Expenditure (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={state.page2.mmeExpenditureRs}
                        onChange={(e) =>
                          onUpdateState((p) => ({
                            ...p,
                            page2: {
                              ...p.page2,
                              mmeExpenditureRs: Math.max(0, Number(e.target.value) || 0),
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono-tabular"
                      />
                    </div>
                    <p className="font-mono-tabular font-bold text-emerald-900 pt-1">
                      Closing Balance: ₹{computed.mmeClosingRs.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* EDITOR TAB 4: PAGE 2 COMPLIANCE, WATER, CCH, HEALTH & UTILIZATION */}
            {editorTab === 'page2' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Inspection & Untoward Incidents */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-slate-900">
                        School Inspection &amp; Untoward Incidents
                      </h4>
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={state.page2.inspected}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: { ...p.page2, inspected: e.target.checked },
                            }))
                          }
                          className="w-4 h-4 accent-emerald-800"
                        />
                        <span>Inspected This Month (Yes)</span>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs">
                      {(
                        [
                          ['stateOfficial', 'State Officials'],
                          ['districtOfficial', 'District / DEO'],
                          ['beoAbeo', 'BEO / ABEO'],
                          ['crcc', 'CRCC'],
                          ['smcPri', 'SMC / PRI'],
                          ['others', 'Others'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label
                          key={k}
                          className="inline-flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={state.page2.inspectorCategories[k]}
                            onChange={(e) =>
                              onUpdateState((p) => ({
                                ...p,
                                page2: {
                                  ...p.page2,
                                  inspectorCategories: {
                                    ...p.page2.inspectorCategories,
                                    [k]: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="w-3.5 h-3.5 accent-emerald-800"
                          />
                          <span>{lbl}</span>
                        </label>
                      ))}
                    </div>

                    <div className="border-t border-slate-200 pt-2.5 flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={state.page2.untowardIncident}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: { ...p.page2, untowardIncident: e.target.checked },
                            }))
                          }
                          className="w-4 h-4 accent-red-700"
                        />
                        <span>Any Untoward Incident?</span>
                      </label>
                      {state.page2.untowardIncident && (
                        <input
                          type="text"
                          value={state.page2.untowardRemarks}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: { ...p.page2, untowardRemarks: e.target.value },
                            }))
                          }
                          placeholder="Brief incident remark"
                          className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                      )}
                    </div>
                  </div>

                  {/* Water Facility Checkboxes */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      Drinking Water Facility (Tick Available)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {(
                        [
                          ['multiTap', 'Multi-tap Water Supply'],
                          ['well', 'Open / Covered Well'],
                          ['tubeWell', 'Functional Tube Well'],
                          ['waterHarvesting', 'Rain Water Harvesting'],
                          ['dysfunctionalTubeWell', 'Dysfunctional / Inadequate Tube Well'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label
                          key={k}
                          className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={state.page2.waterFacilities[k]}
                            onChange={(e) =>
                              onUpdateState((p) => ({
                                ...p,
                                page2: {
                                  ...p.page2,
                                  waterFacilities: {
                                    ...p.page2.waterFacilities,
                                    [k]: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="w-4 h-4 accent-emerald-800"
                          />
                          <span>{lbl}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Health & Utilization Dates */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      Children Health Status (IFA &amp; RBSK)
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">4 IFA (Boys)</label>
                        <input
                          type="number"
                          min={0}
                          value={state.page2.healthStatus.ifaBoys}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                healthStatus: {
                                  ...p.page2.healthStatus,
                                  ifaBoys: Math.max(0, Number(e.target.value) || 0),
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">4 IFA (Girls)</label>
                        <input
                          type="number"
                          min={0}
                          value={state.page2.healthStatus.ifaGirls}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                healthStatus: {
                                  ...p.page2.healthStatus,
                                  ifaGirls: Math.max(0, Number(e.target.value) || 0),
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">RBSK Screened</label>
                        <input
                          type="number"
                          min={0}
                          value={state.page2.healthStatus.rbskScreened}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                healthStatus: {
                                  ...p.page2.healthStatus,
                                  rbskScreened: Math.max(0, Number(e.target.value) || 0),
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">RBSK Referred</label>
                        <input
                          type="number"
                          min={0}
                          value={state.page2.healthStatus.rbskReferred}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                healthStatus: {
                                  ...p.page2.healthStatus,
                                  rbskReferred: Math.max(0, Number(e.target.value) || 0),
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      Utilization Dates &amp; Utensils
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Ration Cost Date</label>
                        <input
                          type="date"
                          value={state.page2.utilizationDates.rationCostDate}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                utilizationDates: {
                                  ...p.page2.utilizationDates,
                                  rationCostDate: e.target.value,
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">CCH Remuneration Date</label>
                        <input
                          type="date"
                          value={state.page2.utilizationDates.cchRemunerationDate}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                utilizationDates: {
                                  ...p.page2.utilizationDates,
                                  cchRemunerationDate: e.target.value,
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">UC Submitted Date</label>
                        <input
                          type="date"
                          value={state.page2.utilizationDates.ucSubmittedDate}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                utilizationDates: {
                                  ...p.page2.utilizationDates,
                                  ucSubmittedDate: e.target.value,
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={state.page2.utilizationDates.utensilRequired}
                          onChange={(e) =>
                            onUpdateState((p) => ({
                              ...p,
                              page2: {
                                ...p.page2,
                                utilizationDates: {
                                  ...p.page2.utilizationDates,
                                  utensilRequired: e.target.checked,
                                },
                              },
                            }))
                          }
                          className="w-4 h-4 accent-emerald-800"
                        />
                        <span>Utensils Required (Yes)</span>
                      </label>
                      <input
                        type="text"
                        value={state.page2.utilizationDates.utensilRemark}
                        onChange={(e) =>
                          onUpdateState((p) => ({
                            ...p,
                            page2: {
                              ...p.page2,
                              utilizationDates: {
                                ...p.page2.utilizationDates,
                                utensilRemark: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder="Utensil requirement / status note"
                        className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Cook-Cum-Helper (CCH) Table Editor */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Cook-Cum-Helper (CCH) Roster ({state.cchList.length} Members · {totalTrainedCch} Trained)
                    </h4>
                    <button
                      type="button"
                      onClick={addCchRow}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-900 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add CCH</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse border border-slate-200">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800 font-bold">
                          <th className="border border-slate-200 p-1.5 text-left">Name</th>
                          <th className="border border-slate-200 p-1.5">Gender</th>
                          <th className="border border-slate-200 p-1.5">Category</th>
                          <th className="border border-slate-200 p-1.5">BPL</th>
                          <th className="border border-slate-200 p-1.5">Payment Mode</th>
                          <th className="border border-slate-200 p-1.5 text-right">Honorarium (₹)</th>
                          <th className="border border-slate-200 p-1.5">Trained</th>
                          <th className="border border-slate-200 p-1.5"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {state.cchList.map((c) => (
                          <tr key={c.id}>
                            <td className="border border-slate-200 p-1">
                              <input
                                type="text"
                                value={c.name}
                                onChange={(e) => updateCch(c.id, { name: e.target.value })}
                                className="w-full min-w-[140px] rounded border border-slate-300 px-2 py-1"
                              />
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <select
                                value={c.gender}
                                onChange={(e) =>
                                  updateCch(c.id, { gender: e.target.value as 'F' | 'M' })
                                }
                                className="rounded border border-slate-300 px-1.5 py-1 bg-white"
                              >
                                <option value="F">F</option>
                                <option value="M">M</option>
                              </select>
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <select
                                value={c.category}
                                onChange={(e) =>
                                  updateCch(c.id, {
                                    category: e.target.value as 'SC' | 'ST' | 'OBC' | 'GEN',
                                  })
                                }
                                className="rounded border border-slate-300 px-1.5 py-1 bg-white"
                              >
                                <option value="SC">SC</option>
                                <option value="ST">ST</option>
                                <option value="OBC">OBC</option>
                                <option value="GEN">GEN</option>
                              </select>
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <input
                                type="checkbox"
                                checked={c.isBpl}
                                onChange={(e) => updateCch(c.id, { isBpl: e.target.checked })}
                                className="w-4 h-4 accent-emerald-800"
                              />
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <select
                                value={c.paymentMode}
                                onChange={(e) =>
                                  updateCch(c.id, {
                                    paymentMode: e.target.value as 'Bank Transfer' | 'Cash',
                                  })
                                }
                                className="rounded border border-slate-300 px-1.5 py-1 bg-white"
                              >
                                <option value="Bank Transfer">Bank Transfer</option>
                                <option value="Cash">Cash</option>
                              </select>
                            </td>
                            <td className="border border-slate-200 p-1 text-right">
                              <input
                                type="number"
                                min={0}
                                value={c.monthlyHonorariumRs}
                                onChange={(e) =>
                                  updateCch(c.id, {
                                    monthlyHonorariumRs: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-20 text-right rounded border border-slate-300 px-1.5 py-1 font-mono-tabular"
                              />
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <input
                                type="checkbox"
                                checked={c.isTrained}
                                onChange={(e) => updateCch(c.id, { isTrained: e.target.checked })}
                                className="w-4 h-4 accent-emerald-800"
                              />
                            </td>
                            <td className="border border-slate-200 p-1 text-center">
                              <button
                                type="button"
                                onClick={() => removeCchRow(c.id)}
                                disabled={state.cchList.length <= 1}
                                aria-label="Remove CCH"
                                className="p-1 text-slate-400 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================== */}
      {/* PRINTABLE OFFICIAL MDCF BILL — COMPLETE A4 PORTRAIT CAPTURE VIEW   */}
      {/* ================================================================== */}
      <article
        ref={billCaptureRef}
        className="mdm-pdf-capture-root print-paper-sheet rounded-2xl border-2 border-slate-300 bg-white p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-5">
          {/* Official Header */}
          <div className="border-b-2 border-slate-900 pb-3 text-center space-y-0.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              GOVERNMENT OF ODISHA · PM POSHAN (MID-DAY MEAL) SCHEME
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">
              MONTHLY DATA CAPTURE FORMAT (MDCF) &amp; MONTHLY BILL — PAGE 1
            </h2>
            <p className="text-xs font-semibold text-slate-700">
              Month: {monthNameDisplay} ({monthNameEn}) · Year: {state.profile.year}
            </p>
          </div>

          {/* School Profile Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs border border-slate-400 p-3 bg-slate-50/50">
            <div>
              <span className="text-slate-600">School Name: </span>
              <strong className="text-slate-950">{state.profile.schoolName}</strong>
            </div>
            <div>
              <span className="text-slate-600">G.P. / Cluster: </span>
              <strong className="text-slate-950">
                {state.profile.gramPanchayat}
                {state.profile.cluster ? ` · ${state.profile.cluster}` : ''}
              </strong>
            </div>
            <div>
              <span className="text-slate-600">Block / District: </span>
              <strong className="text-slate-950">
                {state.profile.block || state.profile.district
                  ? [state.profile.block, state.profile.district].filter(Boolean).join(', ')
                  : state.profile.blockDistrict}
              </strong>
            </div>
            <div>
              <span className="text-slate-600">School UDISE Code: </span>
              <strong className="font-mono-tabular text-slate-950">
                {state.profile.udiseCode}
              </strong>
            </div>
            <div>
              <span className="text-slate-600">Month / Year: </span>
              <strong className="text-slate-950">
                {monthNameEn} {state.profile.year}
              </strong>
            </div>
            <div>
              <span className="text-slate-600">MDM Bank Account No.: </span>
              <strong className="font-mono-tabular text-slate-950">
                {state.profile.mdmBankAccountNo}
              </strong>
            </div>
          </div>

          {/* TABLE 1: MEALS AVAILABLE STATUS */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              1. Meals Available Status
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                    <th className="border border-slate-500 p-2 text-left">Section / Category</th>
                    <th className="border border-slate-500 p-2 text-right">School Days</th>
                    <th className="border border-slate-500 p-2 text-right">Actual MDM Days</th>
                    <th className="border border-slate-500 p-2 text-right">Total Meals Served</th>
                  </tr>
                </thead>
                <tbody>
                  {enabledSections.map((sec) => {
                    const s = computed.bySection[sec.id];
                    return (
                      <tr key={sec.id}>
                        <td className="border border-slate-500 p-1.5 font-sans font-semibold text-slate-900">
                          {sec.mdcfLabelEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.schoolDays}</td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {s.actualMdmDays}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold">
                          {s.totalMealsServed.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-1.5 font-sans">Grand Total</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.schoolDays}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.actualMdmDays}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.totalMealsServed.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* TABLE 2: ENROLMENT & BENEFICIARY MATRIX */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              2. Enrolment &amp; Beneficiary Matrix (Proportional ROUNDUP · Others-Girls Balanced)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                    <th className="border border-slate-500 p-1.5 text-left" rowSpan={2}>
                      Section
                    </th>
                    <th className="border border-slate-500 p-1 text-center" colSpan={2}>
                      SC
                    </th>
                    <th className="border border-slate-500 p-1 text-center" colSpan={2}>
                      ST
                    </th>
                    <th className="border border-slate-500 p-1 text-center" colSpan={2}>
                      Others
                    </th>
                    <th className="border border-slate-500 p-1 text-center" colSpan={3}>
                      Total
                    </th>
                  </tr>
                  <tr className="bg-slate-50 text-slate-900 font-sans font-bold">
                    <th className="border border-slate-500 p-1 text-right">B</th>
                    <th className="border border-slate-500 p-1 text-right">G</th>
                    <th className="border border-slate-500 p-1 text-right">B</th>
                    <th className="border border-slate-500 p-1 text-right">G</th>
                    <th className="border border-slate-500 p-1 text-right">B</th>
                    <th className="border border-slate-500 p-1 text-right">G</th>
                    <th className="border border-slate-500 p-1 text-right">Boys</th>
                    <th className="border border-slate-500 p-1 text-right">Girls</th>
                    <th className="border border-slate-500 p-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50/70 font-sans font-bold text-slate-700">
                    <td className="border border-slate-500 px-1.5 py-1" colSpan={10}>
                      (A) Enrolment Strength
                    </td>
                  </tr>
                  {computed.beneficiaryMatrix.map((row) => {
                    const meta = MDM_SECTIONS.find((s) => s.id === row.sectionId)!;
                    const e = row.enrolment;
                    return (
                      <tr key={`enr-${row.sectionId}`}>
                        <td className="border border-slate-500 p-1.5 font-sans font-medium">
                          {meta.mdcfLabelEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.scBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.scGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.stBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.stGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.othersBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{e.othersGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {e.totalBoys}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {e.totalGirls}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold">
                          {e.grandTotal}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold">
                    <td className="border border-slate-500 p-1.5 font-sans">Total Enrolment</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.scBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.scGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.stBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.stGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.othersBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.othersGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.totalBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.totalGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.enrolment.grandTotal}
                    </td>
                  </tr>

                  <tr className="bg-slate-50/70 font-sans font-bold text-slate-700">
                    <td className="border border-slate-500 px-1.5 py-1" colSpan={10}>
                      (B) Total Beneficiaries (Meals Served — Category-Wise Auto-Calculated)
                    </td>
                  </tr>
                  {computed.beneficiaryMatrix.map((row) => {
                    const meta = MDM_SECTIONS.find((s) => s.id === row.sectionId)!;
                    const b = row.beneficiaries;
                    return (
                      <tr key={`ben-${row.sectionId}`}>
                        <td className="border border-slate-500 p-1.5 font-sans font-medium">
                          {meta.mdcfLabelEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.scBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.scGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.stBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.stGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.othersBoys}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{b.othersGirls}</td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {b.totalBoys}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {b.totalGirls}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold">
                          {b.grandTotal.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold">
                    <td className="border border-slate-500 p-1.5 font-sans">Total Beneficiaries</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.scBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.scGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.stBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.stGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.othersBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.othersGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.totalBoys}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.totalGirls}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.beneficiaryTotals.beneficiaries.grandTotal.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* TABLE 3: MDM FUND DETAILS (in ₹) */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              3. MDM Fund Details (Cooking Cost in ₹)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                    <th className="border border-slate-500 p-1.5 text-left">Section</th>
                    <th className="border border-slate-500 p-1.5 text-right">Opening Balance (₹)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Received (₹)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Total Fund (₹)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Expenditure (₹)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Closing Balance (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {enabledSections.map((sec) => {
                    const f = computed.fundLedger[sec.id];
                    return (
                      <tr key={sec.id}>
                        <td className="border border-slate-500 p-1.5 font-sans font-semibold">
                          {sec.mdcfLabelEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {f.openingRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {f.receivedRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {f.totalAvailableRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {f.expenditureRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold">
                          {f.closingRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-1.5 font-sans">Grand Total (₹)</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.fundGrandTotal.openingRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.fundGrandTotal.receivedRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.fundGrandTotal.totalAvailableRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.fundGrandTotal.expenditureRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.fundGrandTotal.closingRs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* TABLE 4: FOOD GRAIN DETAILS (Rice in Kg) */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              4. Food Grain Details — Rice Stock (in Kg)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                    <th className="border border-slate-500 p-1.5 text-left">Section</th>
                    <th className="border border-slate-500 p-1.5 text-right">Opening Balance (Kg)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Received (Kg)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Total Grain (Kg)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Expenditure (Kg)</th>
                    <th className="border border-slate-500 p-1.5 text-right">Closing Balance (Kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {enabledSections.map((sec) => {
                    const r = computed.riceStock.bySection[sec.id];
                    return (
                      <tr key={sec.id}>
                        <td className="border border-slate-500 p-1.5 font-sans font-semibold">
                          {sec.mdcfLabelEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {r.openingKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {r.receivedKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {r.totalAvailableKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {r.consumedKg.toFixed(3)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold">
                          {r.closingKg.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-1.5 font-sans">Grand Total (Kg)</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.riceStock.grandTotal.openingKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.riceStock.grandTotal.receivedKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.riceStock.grandTotal.totalAvailableKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.riceStock.grandTotal.consumedKg.toFixed(3)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.riceStock.grandTotal.closingKg.toFixed(3)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* PRINTABLE OFFICIAL MDCF BILL — PAGE 2                            */}
        {/* ================================================================ */}
        <div className="print-page-break mdm-page-break-before border-t-2 border-dashed border-slate-300 pt-6 print:border-t-0 print:pt-0 space-y-5">
          <div className="border-b-2 border-slate-900 pb-2.5 flex items-center justify-between text-xs">
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                MONTHLY DATA CAPTURE FORMAT (MDCF) — PAGE 2
              </h2>
              <p className="text-slate-700 font-semibold">
                {state.profile.schoolName} · UDISE: {state.profile.udiseCode}
              </p>
            </div>
            <div className="text-right font-mono-tabular font-bold text-slate-800">
              {monthNameEn} {state.profile.year}
            </div>
          </div>

          {/* 5. MME Expenses */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              5. MME Expenses (Management, Monitoring &amp; Evaluation in ₹)
            </h3>
            <table className="w-full text-xs border-collapse border border-slate-500 font-mono-tabular">
              <thead>
                <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                  <th className="border border-slate-500 p-1.5 text-right">Opening Balance (₹)</th>
                  <th className="border border-slate-500 p-1.5 text-right">Received (₹)</th>
                  <th className="border border-slate-500 p-1.5 text-right">Expenditure (₹)</th>
                  <th className="border border-slate-500 p-1.5 text-right">Closing Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-500 p-1.5 text-right">
                    {state.page2.mmeOpeningRs.toFixed(2)}
                  </td>
                  <td className="border border-slate-500 p-1.5 text-right">
                    {state.page2.mmeReceivedRs.toFixed(2)}
                  </td>
                  <td className="border border-slate-500 p-1.5 text-right">
                    {state.page2.mmeExpenditureRs.toFixed(2)}
                  </td>
                  <td className="border border-slate-500 p-1.5 text-right font-bold">
                    {computed.mmeClosingRs.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 6. Inspection, Untoward Incidents & Water Facilities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-500 p-3 space-y-2">
              <p className="font-bold text-slate-950">6. School Inspection &amp; Safety</p>
              <p>
                <strong>School Inspected during the Month:</strong>{' '}
                {tickBox(state.page2.inspected)}Yes &nbsp;&nbsp;
                {tickBox(!state.page2.inspected)}No
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                <span>{tickBox(state.page2.inspectorCategories.stateOfficial)}State Official</span>
                <span>{tickBox(state.page2.inspectorCategories.districtOfficial)}District / DEO</span>
                <span>{tickBox(state.page2.inspectorCategories.beoAbeo)}BEO / ABEO</span>
                <span>{tickBox(state.page2.inspectorCategories.crcc)}CRCC</span>
                <span>{tickBox(state.page2.inspectorCategories.smcPri)}SMC / PRI</span>
                <span>{tickBox(state.page2.inspectorCategories.others)}Others</span>
              </div>
              <p className="border-t border-slate-300 pt-2">
                <strong>Any Untoward Incident:</strong>{' '}
                {tickBox(state.page2.untowardIncident)}Yes &nbsp;&nbsp;
                {tickBox(!state.page2.untowardIncident)}No
                {state.page2.untowardIncident && state.page2.untowardRemarks
                  ? ` — ${state.page2.untowardRemarks}`
                  : ''}
              </p>
            </div>

            <div className="border border-slate-500 p-3 space-y-2">
              <p className="font-bold text-slate-950">7. Drinking Water Facility Status</p>
              <div className="grid grid-cols-1 gap-1.5">
                <div>{tickBox(state.page2.waterFacilities.multiTap)}Multi-tap Water Facility</div>
                <div>{tickBox(state.page2.waterFacilities.well)}Well</div>
                <div>{tickBox(state.page2.waterFacilities.tubeWell)}Tube Well</div>
                <div>{tickBox(state.page2.waterFacilities.waterHarvesting)}Water Harvesting Structure</div>
                <div>
                  {tickBox(state.page2.waterFacilities.dysfunctionalTubeWell)}Dysfunctional /
                  Inadequate Tube Well
                </div>
              </div>
            </div>
          </div>

          {/* 8. Cook-Cum-Helper Table */}
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-950">
              8. Cook-Cum-Helper (CCH) Engagement &amp; Honorarium Details
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse border border-slate-500">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-bold">
                    <th className="border border-slate-500 p-1.5 text-center w-8">Sl.</th>
                    <th className="border border-slate-500 p-1.5 text-left">Name of CCH</th>
                    <th className="border border-slate-500 p-1.5 text-center">Gender</th>
                    <th className="border border-slate-500 p-1.5 text-center">Category</th>
                    <th className="border border-slate-500 p-1.5 text-center">BPL</th>
                    <th className="border border-slate-500 p-1.5 text-center">Payment Mode</th>
                    <th className="border border-slate-500 p-1.5 text-right">
                      Monthly Honorarium (₹)
                    </th>
                    <th className="border border-slate-500 p-1.5 text-center">Trained</th>
                  </tr>
                </thead>
                <tbody>
                  {state.cchList.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="border border-slate-500 p-1.5 text-center font-mono-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-500 p-1.5 font-semibold text-slate-900">
                        {c.name}
                      </td>
                      <td className="border border-slate-500 p-1.5 text-center">{c.gender}</td>
                      <td className="border border-slate-500 p-1.5 text-center">{c.category}</td>
                      <td className="border border-slate-500 p-1.5 text-center">
                        {c.isBpl ? 'Yes' : 'No'}
                      </td>
                      <td className="border border-slate-500 p-1.5 text-center">{c.paymentMode}</td>
                      <td className="border border-slate-500 p-1.5 text-right font-mono-tabular">
                        ₹{c.monthlyHonorariumRs.toLocaleString('en-IN')}
                      </td>
                      <td className="border border-slate-500 p-1.5 text-center">
                        {c.isTrained ? 'Yes' : 'No'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-1.5" colSpan={6}>
                      Total CCH Engaged: {state.cchList.length} · No. Trained: {totalTrainedCch}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right font-mono-tabular">
                      ₹{totalCchMonthlyHonorarium.toLocaleString('en-IN')}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-center font-mono-tabular">
                      {totalTrainedCch}/{state.cchList.length}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 9. Children Health Status & 10. Utilization Dates + Management */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-500 p-3 space-y-2">
              <p className="font-bold text-slate-950">9. Children Health Status</p>
              <table className="w-full text-xs border-collapse border border-slate-400 font-mono-tabular">
                <tbody>
                  <tr>
                    <td className="border border-slate-400 p-1.5 font-sans">4 IFA Tablets (Boys)</td>
                    <td className="border border-slate-400 p-1.5 text-right font-bold">
                      {state.page2.healthStatus.ifaBoys}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1.5 font-sans">4 IFA Tablets (Girls)</td>
                    <td className="border border-slate-400 p-1.5 text-right font-bold">
                      {state.page2.healthStatus.ifaGirls}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1.5 font-sans">Total IFA Administered</td>
                    <td className="border border-slate-400 p-1.5 text-right font-bold">
                      {state.page2.healthStatus.ifaBoys + state.page2.healthStatus.ifaGirls}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1.5 font-sans">RBSK Health Screened</td>
                    <td className="border border-slate-400 p-1.5 text-right font-bold">
                      {state.page2.healthStatus.rbskScreened}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1.5 font-sans">RBSK Referred</td>
                    <td className="border border-slate-400 p-1.5 text-right font-bold">
                      {state.page2.healthStatus.rbskReferred}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="border border-slate-500 p-3 space-y-1.5">
              <p className="font-bold text-slate-950">
                10. Utilization Dates, Utensils &amp; Management
              </p>
              <p>
                <strong>Ration / Cooking Cost Date:</strong>{' '}
                <span className="font-mono-tabular">
                  {state.page2.utilizationDates.rationCostDate || '—'}
                </span>
              </p>
              <p>
                <strong>CCH Remuneration Date:</strong>{' '}
                <span className="font-mono-tabular">
                  {state.page2.utilizationDates.cchRemunerationDate || '—'}
                </span>
              </p>
              <p>
                <strong>UC Submitted Date:</strong>{' '}
                <span className="font-mono-tabular">
                  {state.page2.utilizationDates.ucSubmittedDate || '—'}
                </span>
              </p>
              <p>
                <strong>Utensil Requirement:</strong>{' '}
                {state.page2.utilizationDates.utensilRequired ? 'Yes' : 'No'}
                {state.page2.utilizationDates.utensilRemark
                  ? ` (${state.page2.utilizationDates.utensilRemark})`
                  : ''}
              </p>
              <p className="border-t border-slate-300 pt-1.5">
                <strong>Management Type:</strong> {state.profile.managementType}
              </p>
              <p>
                <strong>Head Master:</strong> {state.profile.hmName} ·{' '}
                <span className="font-mono-tabular">Ph: {state.profile.hmPhone}</span>
              </p>
            </div>
          </div>

          {/* Signature Blocks */}
          <div className="print-avoid-break grid grid-cols-2 gap-8 pt-10 text-xs font-bold text-slate-950">
            <div>
              <div className="border-t border-slate-900 pt-1.5 w-56">
                Signature of SMC Chairperson
              </div>
              <p className="font-normal text-slate-700 mt-0.5">
                Name: {state.profile.smcChairpersonName}
              </p>
              <p className="font-normal text-slate-600">Date: ____________________</p>
            </div>
            <div className="flex flex-col items-end">
              <div className="border-t border-slate-900 pt-1.5 w-60 text-center">
                Signature of Head Master with Seal
              </div>
              <p className="font-normal text-slate-700 mt-0.5">
                Name: {state.profile.hmName}
              </p>
              <p className="font-normal text-slate-600 font-mono-tabular">
                Ph: {state.profile.hmPhone}
              </p>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* PRINTABLE COMPLETE MDM CALCULATION & EXPENDITURE SUMMARY — PG 3  */}
        {/* ================================================================ */}
        <div className="print-page-break mdm-page-break-before border-t-2 border-dashed border-slate-300 pt-6 print:border-t-0 print:pt-0 space-y-4">
          <div className="border-b-2 border-slate-900 pb-2.5 flex items-center justify-between text-xs">
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                COMPLETE MDM MONTHLY CALCULATION &amp; ITEMIZED EXPENDITURE BILL — PAGE 3
              </h2>
              <p className="text-slate-700 font-semibold">
                {state.profile.schoolName} · UDISE: {state.profile.udiseCode}
              </p>
            </div>
            <div className="text-right font-mono-tabular font-bold text-slate-800">
              {monthNameEn} {state.profile.year}
            </div>
          </div>

          {/* Section-Wise Consolidated Calculation Table */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-slate-950">
              11. Section-Wise Monthly MDM Consumption &amp; Sanctioned Cooking Cost Calculation
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-900 text-white font-sans font-bold">
                    <th className="border border-slate-600 p-1.5 text-left">Section</th>
                    <th className="border border-slate-600 p-1.5 text-right">Days</th>
                    <th className="border border-slate-600 p-1.5 text-right">Meals</th>
                    <th className="border border-slate-600 p-1.5 text-right">Rice (kg)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Dal (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Soya (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Egg (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Oil+Veg (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Fuel (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Laddoo (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Spices (₹)</th>
                    <th className="border border-slate-600 p-1.5 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {enabledSections.map((sec) => {
                    const s = computed.bySection[sec.id];
                    return (
                      <tr key={`calc-${sec.id}`}>
                        <td className="border border-slate-500 p-1.5 font-sans font-semibold text-slate-900">
                          {sec.shortEn}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.actualMdmDays}</td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold">
                          {s.totalMealsServed.toLocaleString('en-IN')}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.riceKg.toFixed(2)}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.dalCost.toFixed(2)}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.soyaCost.toFixed(2)}</td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.eggCost.toFixed(2)}</td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {(s.oilCost + s.vegCost).toFixed(2)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right">{s.fuelCost.toFixed(2)}</td>
                        <td className="border border-slate-500 p-1.5 text-right">
                          {(s.laddooIngredientCost + s.laddooCchCost).toFixed(2)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-semibold text-emerald-900">
                          {s.spicesCost.toFixed(2)}
                        </td>
                        <td className="border border-slate-500 p-1.5 text-right font-bold text-slate-950">
                          {s.totalCookingCost.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-1.5 font-sans">GRAND TOTAL</td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.actualMdmDays}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.totalMealsServed.toLocaleString('en-IN')}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.riceKg.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.dalCost.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.soyaCost.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.eggCost.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {(computed.combined.oilCost + computed.combined.vegCost).toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {computed.combined.fuelCost.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      {(
                        computed.combined.laddooIngredientCost + computed.combined.laddooCchCost
                      ).toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right text-emerald-900">
                      {computed.combined.spicesCost.toFixed(2)}
                    </td>
                    <td className="border border-slate-500 p-1.5 text-right">
                      ₹
                      {computed.combined.totalCookingCost.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Itemized Commodity & Spices Auto-Balance Breakdown */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-slate-950">
              12. Consolidated Itemized Commodity Quantities &amp; Spices Auto-Balance Verification
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse border border-slate-500 font-mono-tabular">
                <thead>
                  <tr className="bg-slate-100 text-slate-950 font-sans font-bold">
                    <th className="border border-slate-500 p-1.5 text-left">Commodity / Head</th>
                    <th className="border border-slate-500 p-1.5 text-right">Total Monthly Qty</th>
                    <th className="border border-slate-500 p-1.5 text-right">Applied Unit Rate</th>
                    <th className="border border-slate-500 p-1.5 text-right">Sanctioned Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Dal / Pulses (Thursday)</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.dalKg.toFixed(3)} kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.dalPerKg}/kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.dalCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Soyabadi (Tuesday &amp; Saturday)</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.soyaKg.toFixed(3)} kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.soyaPerKg}/kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.soyaCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Eggs (Monday, Wednesday, Friday)</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.eggsCount.toLocaleString('en-IN')} pcs</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.eggPerPiece}/pc</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.eggCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Cooking Oil</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.oilLitre.toFixed(3)} L</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.oilPerLitre}/L</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.oilCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Green Vegetables</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.vegKg.toFixed(3)} kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.vegPerKg}/kg</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.vegCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Fuel / LPG / Firewood</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.totalMealsServed.toLocaleString('en-IN')} meals</td>
                    <td className="border border-slate-500 p-1.5 text-right">Section Norm</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.fuelCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Millet Laddoo Ingredients (Tue/Thu/Sat)</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.laddoo.totalLaddoos.toLocaleString('en-IN')} pcs</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.laddooIngredientPerPiece.toFixed(2)}/pc</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.laddooIngredientCost.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-1.5 font-sans">Millet Laddoo CCH Incentive</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.laddoo.totalLaddoos.toLocaleString('en-IN')} pcs</td>
                    <td className="border border-slate-500 p-1.5 text-right">₹{state.rates.laddooCchPerPiece.toFixed(2)}/pc</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.laddooCchCost.toFixed(2)}</td>
                  </tr>
                  <tr className="bg-emerald-50/70 font-semibold text-emerald-950">
                    <td className="border border-slate-500 p-1.5 font-sans">Spices &amp; Condiments (Auto-Balanced Residual)</td>
                    <td className="border border-slate-500 p-1.5 text-right">Exact Balance</td>
                    <td className="border border-slate-500 p-1.5 text-right">Auto-Matched</td>
                    <td className="border border-slate-500 p-1.5 text-right">{computed.combined.spicesCost.toFixed(2)}</td>
                  </tr>
                  <tr className="bg-slate-100 font-bold text-slate-950">
                    <td className="border border-slate-500 p-2 font-sans" colSpan={3}>
                      TOTAL SANCTIONED COOKING COST EXPENDITURE ({monthNameEn} {state.profile.year})
                    </td>
                    <td className="border border-slate-500 p-2 text-right">
                      ₹
                      {computed.combined.totalCookingCost.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="print-avoid-break grid grid-cols-2 gap-8 pt-8 text-xs font-bold text-slate-950">
            <div>
              <div className="border-t border-slate-900 pt-1.5 w-56">
                Verified By (MDM In-Charge / CRCC)
              </div>
              <p className="font-normal text-slate-600 mt-0.5">Date: ____________________</p>
            </div>
            <div className="flex flex-col items-end">
              <div className="border-t border-slate-900 pt-1.5 w-60 text-center">
                Certified Correct · Head Master with Seal
              </div>
              <p className="font-normal text-slate-700 mt-0.5">
                {state.profile.hmName} · UDISE {state.profile.udiseCode}
              </p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
