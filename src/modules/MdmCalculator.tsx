import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  Wheat,
  FileText,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Printer,
  Settings2,
  ClipboardCheck,
} from 'lucide-react';
import type { Language } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { MdmSchoolSetup } from '../components/mdm/MdmSchoolSetup';
import { MdmTodayAttendance } from '../components/mdm/MdmTodayAttendance';
import { MdmLaddooAndStock } from '../components/mdm/MdmLaddooAndStock';
import { MdmMdcfBill } from '../components/mdm/MdmMdcfBill';
import {
  DAY_NAMES_SHORT_EN,
  DAY_NAMES_SHORT_OR,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  buildMonthDays,
  computeMdmFull,
  downloadSampleMdmTemplate,
  exportMdmMonthlyWorkbook,
  getDefaultMdmState,
  getEnabledSections,
  getTotalEnrolment,
  loadMdmState,
  parseMdmExcelFile,
  saveMdmState,
  type MdmSectionId,
  type MdmStoreState,
} from '../utils/mdmEngine';
import { MDM_UPDATED_EVENT } from '../utils/smartGateEngine';

export type MdmMainView = 'setup' | 'today' | 'daily' | 'laddooStock' | 'mdcfBill';

interface MdmCalculatorProps {
  lang: Language;
  initialView?: MdmMainView;
  onOpenSmartGate?: () => void;
}
type SectionTab = MdmSectionId | 'combined';

function getTodayIsoString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function MdmCalculator({ lang, initialView, onOpenSmartGate }: MdmCalculatorProps) {
  const isOr = lang === 'or';
  const [state, setState] = useState<MdmStoreState>(() => loadMdmState());
  const [mainView, setMainView] = useState<MdmMainView>(initialView ?? 'setup');
  const [sectionTab, setSectionTab] = useState<SectionTab>('primary');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoString());
  const [showRatesDrawer, setShowRatesDrawer] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [billGenerateTrigger, setBillGenerateTrigger] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextSaveRef = useRef(false);

  useEffect(() => {
    if (initialView) {
      setMainView(initialView);
      if (initialView === 'today') {
        setSelectedDate(getTodayIsoString());
      }
    }
  }, [initialView]);

  // Listen for live Smart Gate Photo Attendance updates pushed to MDM storage
  useEffect(() => {
    const handleExternalMdmUpdate = (ev: Event) => {
      skipNextSaveRef.current = true;
      setState(loadMdmState());
      const customEv = ev as CustomEvent<{ dateIso?: string }>;
      if (customEv.detail?.dateIso) {
        setSelectedDate(customEv.detail.dateIso);
      }
    };
    window.addEventListener(MDM_UPDATED_EVENT, handleExternalMdmUpdate);
    return () => window.removeEventListener(MDM_UPDATED_EVENT, handleExternalMdmUpdate);
  }, []);

  const handleGenerateMdmBillAction = () => {
    setMainView('mdcfBill');
    setBillGenerateTrigger((n) => n + 1);
  };

  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveMdmState(state);
  }, [state]);

  const computed = useMemo(() => computeMdmFull(state), [state]);
  const enabledSections = useMemo(() => getEnabledSections(state), [state]);

  // Keep active section tab valid if user disables that section in Tab 1 Setup
  useEffect(() => {
    if (sectionTab !== 'combined' && !state.enabledSections[sectionTab]) {
      setSectionTab(enabledSections[0].id);
    }
  }, [sectionTab, state.enabledSections, enabledSections]);

  const monthName = isOr
    ? MONTH_NAMES_OR[state.profile.month - 1]
    : MONTH_NAMES_EN[state.profile.month - 1];

  const handleChangeMonthYear = (nextYear: number, nextMonth: number, targetDateIso?: string) => {
    const ym = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    const nextDays = buildMonthDays(nextYear, nextMonth, state.enrolment, true);
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        year: nextYear,
        month: nextMonth,
      },
      riceStock: {
        ...prev.riceStock,
        primaryPoolReceiptDate: `${ym}-04`,
        secondaryReceiptDate: `${ym}-05`,
      },
      laddoo: {
        ...prev.laddoo,
        procurementDate1: `${ym}-02`,
        procurementDate2: `${ym}-16`,
      },
      days: nextDays,
    }));

    if (targetDateIso) {
      setSelectedDate(targetDateIso);
    } else {
      const todayIso = getTodayIsoString();
      const hasToday = nextDays.some((d) => d.date === todayIso);
      setSelectedDate(hasToday ? todayIso : nextDays[0]?.date || `${ym}-01`);
    }
  };

  const handleSelectDate = (isoDate: string) => {
    const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return;
    const y = Number(match[1]);
    const m = Number(match[2]);
    if (y !== state.profile.year || m !== state.profile.month) {
      handleChangeMonthYear(y, m, isoDate);
    } else {
      setSelectedDate(isoDate);
    }
  };

  const handleAttendanceChange = (date: string, sec: MdmSectionId, val: number) => {
    const clean = Math.max(0, Math.round(val));
    setState((prev) => ({
      ...prev,
      days: prev.days.map((d) =>
        d.date === date
          ? {
              ...d,
              attendance: {
                ...d.attendance,
                [sec]: clean,
              },
            }
          : d
      ),
    }));
  };

  const handleToggleHoliday = (date: string) => {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((d) => {
        if (d.date !== date || d.dayOfWeek === 0) return d;
        const nextHoliday = !d.isHoliday;
        return {
          ...d,
          isHoliday: nextHoliday,
          holidayLabel: nextHoliday ? 'Holiday' : undefined,
        };
      }),
    }));
  };

  const handleQuickFillSection = (sec: MdmSectionId, pct: number) => {
    const enrolled = getTotalEnrolment(state.enrolment[sec]);
    const target = Math.max(0, Math.round(enrolled * pct));
    setState((prev) => ({
      ...prev,
      days: prev.days.map((d) =>
        d.isHoliday || d.dayOfWeek === 0
          ? d
          : {
              ...d,
              attendance: {
                ...d.attendance,
                [sec]: target,
              },
            }
      ),
    }));
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const result = await parseMdmExcelFile(file, state);
      setState(result.updatedState);
      if (result.updatedState.days.length > 0) {
        const todayIso = getTodayIsoString();
        const matchToday = result.updatedState.days.some((d) => d.date === todayIso);
        setSelectedDate(matchToday ? todayIso : result.updatedState.days[0].date);
      }
      setImportNotice({
        type: 'success',
        text: isOr
          ? `ଏକ୍ସେଲ୍ ସଫଳତାର ସହ ଲୋଡ୍ ହେଲା: ${result.importedDaysCount} ଦିନର ଉପସ୍ଥାନ ଅପଡେଟ୍ ହେଲା।`
          : `Excel imported successfully: ${result.importedDaysCount} daily attendance rows updated.`,
      });
    } catch {
      setImportNotice({
        type: 'error',
        text: isOr
          ? 'ଏକ୍ସେଲ୍ ଫାଇଲ୍ ପଢ଼ିହେଲା ନାହିଁ। ଦୟାକରି ନମୁନା (.xlsx) ଟେମ୍ପଲେଟ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Could not read Excel file. Please upload a valid .xlsx, .xls, or .csv sheet (try downloading the sample template first).',
      });
    }
  };

  const handleResetDemo = () => {
    const fresh = getDefaultMdmState();
    setState(fresh);
    const todayIso = getTodayIsoString();
    const matchToday = fresh.days.some((d) => d.date === todayIso);
    setSelectedDate(matchToday ? todayIso : fresh.days[0]?.date || todayIso);
    setImportNotice({
      type: 'success',
      text: isOr
        ? 'PM POSHAN / MDM ନମୁନା ତଥ୍ୟ ପୁନଃଲୋଡ୍ ହେଲା।'
        : 'Sample PM POSHAN / MDM data restored.',
    });
  };

  const spokenSummary = isOr
    ? `${state.profile.schoolName} ର ${monthName} ${state.profile.year} ମାସିକ MDM ହିସାବ: ମୋଟ ${computed.combined.totalMealsServed} ଭୋଜନ, ଚାଉଳ ${computed.combined.riceKg} କିଲୋଗ୍ରାମ, ମାଣ୍ଡିଆ ଲଡ଼ୁ ${computed.laddoo.totalLaddoos} ଟି, ଅଣ୍ଡା ${computed.combined.eggsCount} ଟି, ଏବଂ ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ ${Math.round(computed.combined.totalCookingCost)} ଟଙ୍କା।`
    : `${state.profile.schoolName} monthly MDM summary for ${monthName} ${state.profile.year}: ${computed.combined.totalMealsServed} total meals served across all four sections, ${computed.combined.riceKg} kg rice, ${computed.laddoo.totalLaddoos} millet laddoos, ${computed.combined.eggsCount} eggs, and total cooking cost of ${Math.round(computed.combined.totalCookingCost)} rupees.`;

  const activeSectionSummary = sectionTab === 'combined' ? null : computed.bySection[sectionTab];
  const activeSectionMeta =
    sectionTab === 'combined'
      ? null
      : enabledSections.find((s) => s.id === sectionTab) || enabledSections[0];
  const activeSectionNorm =
    sectionTab === 'combined' ? null : state.sectionNorms[sectionTab];

  const yearOptions = [
    state.profile.year - 1,
    state.profile.year,
    state.profile.year + 1,
  ];

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Primary Sub-Module Navigation (Hidden in Print) */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
              <span>{state.profile.schoolName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">UDISE {state.profile.udiseCode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-800">
                {monthName} {state.profile.year}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
              {isOr
                ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ (PM POSHAN / MDM) ଓ MDCF ବିଲ୍ କାଲକୁଲେଟର୍'
                : 'Mid-Day Meal (PM POSHAN) & Official MDCF Bill Calculator'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଏକ୍ସେଲ୍ ଅପଲୋଡ୍' : 'Import Excel'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadSampleMdmTemplate(state)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{isOr ? 'ନମୁନା ଟେମ୍ପଲେଟ୍' : 'Sample (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportMdmMonthlyWorkbook(state, computed)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଏକ୍ସେଲ୍ ସେଭ୍' : 'Export Excel'}</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateMdmBillAction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 text-white px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-slate-800 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'MDM ବିଲ୍ ତିଆରି କରନ୍ତୁ' : 'Generate MDM Bill'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 px-3 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
              title={isOr ? 'ନମୁନା ତଥ୍ୟ ପୁନଃଲୋଡ୍' : 'Reset Demo Data'}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{isOr ? 'ରିସେଟ୍' : 'Reset'}</span>
            </button>
          </div>
        </div>

        {importNotice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
              importNotice.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-red-300 bg-red-50 text-red-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {importNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
              )}
              <span>{importNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Primary Two-Step & Reports Navigation + Month/Year Selector */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div
            role="tablist"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-slate-100 border border-slate-200/80 w-fit"
          >
            {(
              [
                {
                  id: 'setup',
                  label: isOr ? '୧. ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : '1. School Setup',
                  icon: Settings2,
                },
                {
                  id: 'today',
                  label: isOr ? '୨. ଆଜିର ଉପସ୍ଥାନ' : "2. Today's Attendance",
                  icon: ClipboardCheck,
                },
                {
                  id: 'daily',
                  label: isOr ? 'ମାସିକ ରେଜିଷ୍ଟର୍' : 'Monthly Register',
                  icon: CalendarDays,
                },
                {
                  id: 'laddooStock',
                  label: isOr ? 'ଲଡ଼ୁ ଓ ଚାଉଳ ଷ୍ଟକ୍' : 'Laddoo & Rice Stock',
                  icon: Wheat,
                },
                {
                  id: 'mdcfBill',
                  label: isOr ? 'MDCF ବିଲ୍ (ପୃଷ୍ଠା ୧-୨)' : 'Official MDCF Bill',
                  icon: FileText,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mainView === tab.id}
                  onClick={() => setMainView(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                    mainView === tab.id
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select Month"
              value={state.profile.month}
              onChange={(e) => handleChangeMonthYear(state.profile.year, Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              {MONTH_NAMES_EN.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {isOr ? `${MONTH_NAMES_OR[idx]} (${m})` : m}
                </option>
              ))}
            </select>
            <select
              aria-label="Select Year"
              value={state.profile.year}
              onChange={(e) => handleChangeMonthYear(Number(e.target.value), state.profile.month)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[44px]"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <ReadAloudButton text={spokenSummary} lang={lang} />
          </div>
        </div>

        {/* High-Level KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr
                ? `ମୋଟ ଭୋଜନ (${enabledSections.length} ବିଭାଗ)`
                : `Total Meals Served (${enabledSections.length} ${
                    enabledSections.length === 1 ? 'Section' : 'Sections'
                  })`}
            </p>
            <p className="text-xl font-bold font-mono-tabular text-slate-950">
              {computed.combined.totalMealsServed.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-600 font-mono-tabular">
              {computed.combined.actualMdmDays} / {computed.combined.schoolDays}{' '}
              {isOr ? 'ଦିନ' : 'MDM days'}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ (Sanctioned)' : 'Total Sanctioned Cooking Cost'}
            </p>
            <p className="text-xl font-bold font-mono-tabular text-emerald-900">
              ₹
              {computed.combined.totalCookingCost.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="text-xs text-slate-600 font-mono-tabular">
              Spices Balanced: ₹{computed.combined.spicesCost.toFixed(2)}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମାଣ୍ଡିଆ ଲଡ଼ୁ ଓ ଅଣ୍ଡା' : 'Millet Laddoos & Eggs'}
            </p>
            <p className="text-xl font-bold font-mono-tabular text-slate-950">
              {computed.laddoo.totalLaddoos.toLocaleString('en-IN')}{' '}
              <span className="text-xs font-sans font-semibold text-slate-500">Laddoos</span>
            </p>
            <p className="text-xs text-slate-600 font-mono-tabular">
              {computed.combined.eggsCount.toLocaleString('en-IN')} Eggs (Mon/Wed/Fri)
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ଚାଉଳ ବ୍ୟବହାର ଓ ବଳକା ଷ୍ଟକ୍' : 'Rice Consumed & Closing Stock'}
            </p>
            <p className="text-xl font-bold font-mono-tabular text-slate-950">
              {computed.combined.riceKg.toFixed(2)} kg
            </p>
            <p
              className={`text-xs font-mono-tabular font-semibold ${
                computed.riceStock.grandTotal.closingKg < 0 ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              Closing: {computed.riceStock.grandTotal.closingKg.toFixed(2)} kg
            </p>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* TAB 1: SCHOOL SETUP & EDITABLE MASTER SETTINGS (FIRST SCREEN)      */}
      {/* ================================================================== */}
      {mainView === 'setup' && (
        <MdmSchoolSetup
          lang={lang}
          state={state}
          onUpdateState={setState}
          onChangeMonthYear={(y, m) => handleChangeMonthYear(y, m)}
          onProceedToToday={() => setMainView('today')}
        />
      )}

      {/* ================================================================== */}
      {/* TAB 2: TODAY'S ATTENDANCE & AUTO-CALCULATION                       */}
      {/* ================================================================== */}
      {mainView === 'today' && (
        <MdmTodayAttendance
          lang={lang}
          state={state}
          computed={computed}
          selectedDate={selectedDate}
          onSelectDate={handleSelectDate}
          onAttendanceChange={handleAttendanceChange}
          onToggleHoliday={handleToggleHoliday}
          onOpenSmartGate={onOpenSmartGate}
          onNavigateView={(v) => {
            if (v === 'mdcfBill') {
              handleGenerateMdmBillAction();
            } else {
              setMainView(v);
            }
          }}
        />
      )}

      {/* ================================================================== */}
      {/* VIEW 3: MONTHLY REGISTER & EXACT MENU/RATE ENGINE                  */}
      {/* ================================================================== */}
      {mainView === 'daily' && (
        <div className="space-y-6">
          {/* Section Selector + Weekly Menu Legend */}
          <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
                {enabledSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSectionTab(sec.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                      sectionTab === sec.id
                        ? 'bg-emerald-800 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {isOr ? sec.labelOr : sec.shortEn}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSectionTab('combined')}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                    sectionTab === 'combined'
                      ? 'bg-slate-950 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {isOr
                    ? `ସମ୍ମିଳିତ ସାରାଂଶ (${enabledSections.length})`
                    : 'Combined Summary'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowRatesDrawer((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-900 hover:text-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>
                  {isOr ? 'ସରକାରୀ ନିୟମ ଓ ଦର ତାଲିକା ଦେଖନ୍ତୁ' : 'View / Edit Norms & Unit Rates'}
                </span>
                {showRatesDrawer ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Clean Unboxed Weekly Menu Schedule Reference */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs border-t border-slate-200 pt-4 text-slate-700">
              <div>
                <span className="font-bold text-slate-950">Mon · Wed · Fri:</span>{' '}
                {isOr
                  ? 'ଭାତ, ଅଣ୍ଡା (୧/ଛାତ୍ର), ତେଲ, ପନିପରିବା, ଜାଳେଣି ଓ ମସଲା'
                  : 'Rice + Egg (1/student) + Oil + Vegetables + Fuel + Spices'}
              </div>
              <div>
                <span className="font-bold text-slate-950">Tue · Sat:</span>{' '}
                {isOr
                  ? 'ଭାତ, ସୋୟାବଡ଼ି + ମାଣ୍ଡିଆ ଲଡ଼ୁ (୧/ଛାତ୍ର), ତେଲ, ପନିପରିବା, ଜାଳେଣି ଓ ମସଲା'
                  : 'Rice + Soyabadi + Millet Laddoo (1/student) + Oil + Veg + Fuel + Spices'}
              </div>
              <div>
                <span className="font-bold text-slate-950">Thu:</span>{' '}
                {isOr
                  ? 'ଭାତ, ଡାଲି + ମାଣ୍ଡିଆ ଲଡ଼ୁ (୧/ଛାତ୍ର), ତେଲ, ପନିପରିବା, ଜାଳେଣି ଓ ମସଲା'
                  : 'Rice + Dal + Millet Laddoo (1/student) + Oil + Veg + Fuel + Spices'}
              </div>
            </div>

            {/* Collapsible Exact Norms & Unit Rates Table */}
            {showRatesDrawer && (
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse border border-slate-200 font-mono-tabular">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-sans font-bold">
                        <th className="border border-slate-200 p-2 text-left">Section</th>
                        <th className="border border-slate-200 p-2 text-right">Rice</th>
                        <th className="border border-slate-200 p-2 text-right">Dal (Thu)</th>
                        <th className="border border-slate-200 p-2 text-right">Soyabadi (Tue/Sat)</th>
                        <th className="border border-slate-200 p-2 text-right">Egg (M/W/F)</th>
                        <th className="border border-slate-200 p-2 text-right">Oil</th>
                        <th className="border border-slate-200 p-2 text-right">Vegetables</th>
                        <th className="border border-slate-200 p-2 text-right">Fuel</th>
                        <th className="border border-slate-200 p-2 text-right">Laddoo (T/Th/S)</th>
                        <th className="border border-slate-200 p-2 text-right">Cooking Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enabledSections.map((sec) => {
                        const n = state.sectionNorms[sec.id];
                        const laddooTotalRate =
                          state.rates.laddooIngredientPerPiece + state.rates.laddooCchPerPiece;
                        return (
                          <tr key={sec.id}>
                            <td className="border border-slate-200 p-2 font-sans font-semibold text-slate-900">
                              {sec.shortEn}
                            </td>
                            <td className="border border-slate-200 p-2 text-right">{n.riceG}g</td>
                            <td className="border border-slate-200 p-2 text-right">{n.dalG}g</td>
                            <td className="border border-slate-200 p-2 text-right">{n.soyaG}g</td>
                            <td className="border border-slate-200 p-2 text-right">{n.eggPcs} pc</td>
                            <td className="border border-slate-200 p-2 text-right">{n.oilMl}ml</td>
                            <td className="border border-slate-200 p-2 text-right">{n.vegG}g</td>
                            <td className="border border-slate-200 p-2 text-right">₹{n.fuelRs.toFixed(2)}</td>
                            <td className="border border-slate-200 p-2 text-right">
                              {n.laddooPcs} pc (₹{laddooTotalRate.toFixed(2)})
                            </td>
                            <td className="border border-slate-200 p-2 text-right font-bold text-emerald-900">
                              ₹{n.cookingCostPerStudentRs.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
                  {(
                    [
                      ['dalPerKg', 'Dal (₹/kg)'],
                      ['soyaPerKg', 'Soyabadi (₹/kg)'],
                      ['eggPerPiece', 'Egg (₹/pc)'],
                      ['oilPerLitre', 'Oil (₹/L)'],
                      ['vegPerKg', 'Vegetables (₹/kg)'],
                      ['laddooIngredientPerPiece', 'Laddoo Ing. (₹/pc)'],
                      ['laddooCchPerPiece', 'Laddoo CCH (₹/pc)'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block font-bold text-slate-700 mb-1">{label}</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={state.rates[key]}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            rates: { ...p.rates, [key]: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* SECTION VIEW: DATE-WISE ATTENDANCE TABLE & ITEMIZED AUTO-BALANCED BILL */}
          {sectionTab !== 'combined' && activeSectionSummary && activeSectionMeta && activeSectionNorm && (
            <div className="space-y-6">
              {/* Date-Wise Monthly Attendance Table */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">
                      {isOr ? activeSectionMeta.labelOr : activeSectionMeta.labelEn} —{' '}
                      {isOr ? 'ତାରିଖ-ଭିତ୍ତିକ ଦୈନିକ ରେଜିଷ୍ଟର୍' : 'Date-Wise Daily Register'}
                    </h3>
                    <p className="text-xs text-slate-600 font-mono-tabular">
                      Enrolled: {getTotalEnrolment(state.enrolment[sectionTab])} · Cooking Rate: ₹
                      {activeSectionNorm.cookingCostPerStudentRs.toFixed(2)}/student · Rice:{' '}
                      {activeSectionNorm.riceG}g
                    </p>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-500">Quick Fill Working Days:</span>
                    {[0.8, 0.9, 1.0].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleQuickFillSection(sectionTab, pct)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        {Math.round(pct * 100)}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs border-collapse font-mono-tabular min-w-[980px]">
                    <thead>
                      <tr className="bg-slate-900 text-white font-sans font-semibold">
                        <th className="p-2 text-left">Date</th>
                        <th className="p-2 text-center">Day</th>
                        <th className="p-2 text-left">Auto Menu</th>
                        <th className="p-2 text-right">Present</th>
                        <th className="p-2 text-right">Rice (kg)</th>
                        <th className="p-2 text-right">Dal / Soya (kg)</th>
                        <th className="p-2 text-right">Eggs / Laddoo</th>
                        <th className="p-2 text-right">Oil (L)</th>
                        <th className="p-2 text-right">Veg (kg)</th>
                        <th className="p-2 text-right">Fuel (₹)</th>
                        <th className="p-2 text-right">Spices (₹)</th>
                        <th className="p-2 text-right">Total (₹)</th>
                        <th className="no-print p-2 text-center">Holiday</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {activeSectionSummary.dailyRows.map((day) => {
                        const isSun = day.dayOfWeek === 0;
                        return (
                          <tr
                            key={day.date}
                            className={
                              day.isHoliday
                                ? 'bg-slate-100/90 text-slate-500'
                                : 'bg-white hover:bg-slate-50/70'
                            }
                          >
                            <td className="p-2 whitespace-nowrap font-semibold text-slate-900">
                              {day.date}
                            </td>
                            <td className="p-2 text-center font-sans font-semibold">
                              {isOr
                                ? DAY_NAMES_SHORT_OR[day.dayOfWeek]
                                : DAY_NAMES_SHORT_EN[day.dayOfWeek]}
                            </td>
                            <td className="p-2 font-sans text-slate-700 whitespace-nowrap">
                              {isOr ? day.menuLabelOr : day.menuLabelEn}
                            </td>
                            <td className="p-1.5 text-right">
                              {day.isHoliday ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <input
                                  type="number"
                                  min={0}
                                  value={day.present}
                                  onChange={(e) =>
                                    handleAttendanceChange(
                                      day.date,
                                      sectionTab,
                                      Number(e.target.value) || 0
                                    )
                                  }
                                  className="w-16 text-right rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-bold text-slate-950"
                                />
                              )}
                            </td>
                            <td className="p-2 text-right">
                              {day.riceKg > 0 ? day.riceKg.toFixed(2) : '—'}
                            </td>
                            <td className="p-2 text-right">
                              {day.dalKg > 0
                                ? `${day.dalKg.toFixed(2)} Dal`
                                : day.soyaKg > 0
                                ? `${day.soyaKg.toFixed(2)} Soya`
                                : '—'}
                            </td>
                            <td className="p-2 text-right">
                              {day.eggsCount > 0
                                ? `${day.eggsCount} Egg`
                                : day.laddooCount > 0
                                ? `${day.laddooCount} Lad`
                                : '—'}
                            </td>
                            <td className="p-2 text-right">
                              {day.oilLitre > 0 ? day.oilLitre.toFixed(3) : '—'}
                            </td>
                            <td className="p-2 text-right">
                              {day.vegKg > 0 ? day.vegKg.toFixed(2) : '—'}
                            </td>
                            <td className="p-2 text-right">
                              {day.fuelCost > 0 ? day.fuelCost.toFixed(2) : '—'}
                            </td>
                            <td className="p-2 text-right font-semibold text-emerald-900">
                              {day.present > 0 ? day.spicesCost.toFixed(2) : '—'}
                            </td>
                            <td className="p-2 text-right font-bold text-slate-950">
                              {day.totalCookingCost > 0 ? `₹${day.totalCookingCost.toFixed(2)}` : '—'}
                            </td>
                            <td className="no-print p-2 text-center font-sans">
                              {isSun ? (
                                <span className="text-[11px] text-slate-400">Sun</span>
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={day.isHoliday}
                                  onChange={() => handleToggleHoliday(day.date)}
                                  aria-label={`Mark ${day.date} as holiday`}
                                  className="w-4 h-4 accent-slate-700 cursor-pointer"
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {/* Totals Footer */}
                      <tr className="bg-slate-100 font-bold text-slate-950">
                        <td className="p-2.5 font-sans" colSpan={3}>
                          MONTHLY TOTAL ({activeSectionSummary.actualMdmDays} MDM Days)
                        </td>
                        <td className="p-2.5 text-right">
                          {activeSectionSummary.totalMealsServed.toLocaleString('en-IN')}
                        </td>
                        <td className="p-2.5 text-right">{activeSectionSummary.riceKg.toFixed(2)}</td>
                        <td className="p-2.5 text-right">
                          {activeSectionSummary.dalKg.toFixed(2)}D /{' '}
                          {activeSectionSummary.soyaKg.toFixed(2)}S
                        </td>
                        <td className="p-2.5 text-right">
                          {activeSectionSummary.eggsCount}E / {activeSectionSummary.laddooCount}L
                        </td>
                        <td className="p-2.5 text-right">
                          {activeSectionSummary.oilLitre.toFixed(3)}
                        </td>
                        <td className="p-2.5 text-right">{activeSectionSummary.vegKg.toFixed(2)}</td>
                        <td className="p-2.5 text-right">
                          {activeSectionSummary.fuelCost.toFixed(2)}
                        </td>
                        <td className="p-2.5 text-right text-emerald-900">
                          {activeSectionSummary.spicesCost.toFixed(2)}
                        </td>
                        <td className="p-2.5 text-right">
                          ₹{activeSectionSummary.totalCookingCost.toFixed(2)}
                        </td>
                        <td className="no-print p-2.5"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Itemized Expenditure & Spices Auto-Balancing Statement */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-950">
                      {isOr
                        ? `${activeSectionMeta.labelOr} — ଖର୍ଚ୍ଚ ବିବରଣୀ ଓ ମସଲା ସ୍ୱୟଂ-ସନ୍ତୁଳନ`
                        : `${activeSectionMeta.labelEn} — Itemized Expenditure & Spices Auto-Balancing`}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Spices Cost = Total Cooking Cost ({activeSectionSummary.totalMealsServed}{' '}
                      meals × ₹{activeSectionNorm.cookingCostPerStudentRs.toFixed(2)}) − (Dal +
                      Soyabadi + Egg + Oil + Vegetables + Fuel + Laddoo Ingredients + Laddoo CCH)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateMdmBillAction}
                    className="no-print inline-flex items-center gap-1.5 rounded-xl bg-slate-950 text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap min-h-[40px]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isOr ? 'MDM ବିଲ୍ ତିଆରି କରନ୍ତୁ' : 'Generate MDM Bill'}</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-slate-200 font-mono-tabular">
                    <thead>
                      <tr className="bg-slate-50 text-slate-800 font-sans font-bold">
                        <th className="border border-slate-200 p-2.5 text-left">Item / Component</th>
                        <th className="border border-slate-200 p-2.5 text-right">Monthly Qty</th>
                        <th className="border border-slate-200 p-2.5 text-right">Unit Rate</th>
                        <th className="border border-slate-200 p-2.5 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Dal / Pulses (Thursday)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.dalKg.toFixed(3)} kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.dalPerKg}/kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.dalCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Soyabadi (Tuesday &amp; Saturday)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.soyaKg.toFixed(3)} kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.soyaPerKg}/kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.soyaCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Eggs (Monday, Wednesday &amp; Friday)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.eggsCount} pcs
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.eggPerPiece.toFixed(2)}/pc
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.eggCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Cooking Oil (All Working Days)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.oilLitre.toFixed(3)} L
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.oilPerLitre}/L
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.oilCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Green Vegetables (All Working Days)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.vegKg.toFixed(3)} kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.vegPerKg}/kg
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.vegCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Fuel / LPG (All Working Days)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.totalMealsServed} meals
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionNorm.fuelRs.toFixed(2)}/student
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.fuelCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Millet Laddoo Ingredients (Tue, Thu, Sat)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.laddooCount} pcs
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.laddooIngredientPerPiece.toFixed(2)}/pc
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.laddooIngredientCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 p-2 font-sans font-medium">
                          Millet Laddoo CCH Honorarium (Tue, Thu, Sat)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          {activeSectionSummary.laddooCount} pcs
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{state.rates.laddooCchPerPiece.toFixed(2)}/pc
                        </td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.laddooCchCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr className="bg-emerald-50/70 font-semibold text-emerald-950">
                        <td className="border border-slate-200 p-2 font-sans">
                          Spices &amp; Condiments (Auto-Balanced Remainder)
                        </td>
                        <td className="border border-slate-200 p-2 text-right">Auto-Balanced</td>
                        <td className="border border-slate-200 p-2 text-right">Exact Match</td>
                        <td className="border border-slate-200 p-2 text-right">
                          ₹{activeSectionSummary.spicesCost.toFixed(2)}
                        </td>
                      </tr>
                      <tr className="bg-slate-100 font-bold text-slate-950">
                        <td className="border border-slate-200 p-2.5 font-sans" colSpan={2}>
                          EXACT SANCTIONED COOKING COST ({activeSectionSummary.totalMealsServed}{' '}
                          meals × ₹{activeSectionNorm.cookingCostPerStudentRs.toFixed(2)})
                        </td>
                        <td className="border border-slate-200 p-2.5 text-right">
                          ₹{activeSectionNorm.cookingCostPerStudentRs.toFixed(2)}
                        </td>
                        <td className="border border-slate-200 p-2.5 text-right">
                          ₹
                          {activeSectionSummary.totalCookingCost.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* COMBINED SUMMARY VIEW (ALL 4 SECTIONS SIDE BY SIDE) */}
          {sectionTab === 'combined' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-950">
                    {isOr
                      ? 'ସମ୍ମିଳିତ ୪-ବିଭାଗ ମାସିକ ସାରାଂଶ (Bal Vatika · I–V · VI–VIII · IX–X)'
                      : 'Combined 4-Section Monthly Summary (All Classes)'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {isOr
                      ? 'ସମସ୍ତ ଚାରି ବିଭାଗର ଭୋଜନ, ଚାଉଳ, ଡାଲି, ସୋୟାବଡ଼ି, ଅଣ୍ଡା, ମାଣ୍ଡିଆ ଲଡ଼ୁ, ମସଲା ଏବଂ ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ।'
                      : 'Consolidated quantities and exact sanctioned expenditure across Bal Vatika, Primary, Upper Primary, and Secondary sections.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateMdmBillAction}
                  className="no-print inline-flex items-center gap-1.5 rounded-xl bg-slate-950 text-white px-4 py-2 text-xs sm:text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[42px]"
                >
                  <FileText className="w-4 h-4" />
                  <span>{isOr ? 'MDM ବିଲ୍ ତିଆରି କରନ୍ତୁ' : 'Generate MDM Bill'}</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 font-mono-tabular min-w-[920px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-sans font-semibold">
                      <th className="border border-slate-700 p-2 text-left">Section</th>
                      <th className="border border-slate-700 p-2 text-right">MDM Days</th>
                      <th className="border border-slate-700 p-2 text-right">Total Meals</th>
                      <th className="border border-slate-700 p-2 text-right">Rice (kg)</th>
                      <th className="border border-slate-700 p-2 text-right">Dal (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Soya (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Egg (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Oil+Veg (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Fuel (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Laddoo+CCH (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Spices (₹)</th>
                      <th className="border border-slate-700 p-2 text-right">Total Cost (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enabledSections.map((sec) => {
                      const s = computed.bySection[sec.id];
                      return (
                        <tr key={sec.id} className="bg-white hover:bg-slate-50">
                          <td className="border border-slate-300 p-2 font-sans font-semibold text-slate-900">
                            {sec.labelEn}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">{s.actualMdmDays}</td>
                          <td className="border border-slate-300 p-2 text-right font-semibold">
                            {s.totalMealsServed.toLocaleString('en-IN')}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {s.riceKg.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {s.dalCost.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {s.soyaCost.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {s.eggCost.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {(s.oilCost + s.vegCost).toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {s.fuelCost.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right">
                            {(s.laddooIngredientCost + s.laddooCchCost).toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right text-emerald-900 font-semibold">
                            {s.spicesCost.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right font-bold text-slate-950">
                            ₹
                            {s.totalCookingCost.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-100 font-bold text-slate-950">
                      <td className="border border-slate-300 p-2.5 font-sans">GRAND TOTAL</td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.actualMdmDays}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.totalMealsServed.toLocaleString('en-IN')}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.riceKg.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.dalCost.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.soyaCost.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.eggCost.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {(computed.combined.oilCost + computed.combined.vegCost).toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {computed.combined.fuelCost.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
                        {(
                          computed.combined.laddooIngredientCost + computed.combined.laddooCchCost
                        ).toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right text-emerald-900">
                        {computed.combined.spicesCost.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 p-2.5 text-right">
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
            </section>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: MILLET LADDOO & RICE STOCK REGISTER (PROMPT 2)              */}
      {/* ================================================================== */}
      {mainView === 'laddooStock' && (
        <MdmLaddooAndStock
          lang={lang}
          state={state}
          computed={computed}
          onUpdateState={setState}
        />
      )}

      {/* ================================================================== */}
      {/* VIEW 3: OFFICIAL PRINTABLE MDCF BILL — PAGE 1 & PAGE 2 (PROMPT 3)  */}
      {/* ================================================================== */}
      {mainView === 'mdcfBill' && (
        <MdmMdcfBill
          lang={lang}
          state={state}
          computed={computed}
          onUpdateState={setState}
          autoGenerateTrigger={billGenerateTrigger}
        />
      )}
    </div>
  );
}
