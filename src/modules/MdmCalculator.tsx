import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  X,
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
  exportMdmMonthlyWorkbook,
  getConfiguredMdmSections,
  getDefaultMdmState,
  getEnabledSections,
  getTotalEnrolment,
  loadMdmState,
  saveMdmSetupLocked,
  saveMdmState,
  type MdmSectionId,
  type MdmSetupLockMeta,
  type MdmStoreState,
} from '../utils/mdmEngine';
import { MDM_UPDATED_EVENT } from '../utils/smartGateEngine';
import {
  SCHOOL_PROFILE_UPDATED_EVENT,
  dispatchOpenMasterRosterTab,
  loadMasterSchoolProfile,
  subscribeEcosystemSync,
  syncPrimarySchoolSetupToMdmState,
} from '../utils/schoolMasterSync';
import { useAuthRbac } from '../context/AuthRbacContext';
import { useSharedClassRosters } from '../contexts/SharedClassRosterContext';

export type MdmMainView = 'setup' | 'today' | 'daily' | 'laddooStock' | 'mdcfBill';

interface MdmCalculatorProps {
  lang: Language;
  initialView?: MdmMainView;
}
type SectionTab = MdmSectionId | 'combined';

function getTodayIsoString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function MdmCalculator({ lang, initialView }: MdmCalculatorProps) {
  const isOr = lang === 'or';
  const { session } = useAuthRbac();
  const { rosters } = useSharedClassRosters();
  const [state, setState] = useState<MdmStoreState>(() =>
    syncPrimarySchoolSetupToMdmState(loadMdmState(), rosters, loadMasterSchoolProfile())
  );
  const [modalView, setModalView] = useState<Exclude<MdmMainView, 'today'> | null>(() =>
    initialView && initialView !== 'today' ? initialView : null
  );
  const [sectionTab, setSectionTab] = useState<SectionTab>('primary');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoString());
  const [showRatesDrawer, setShowRatesDrawer] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [billGenerateTrigger, setBillGenerateTrigger] = useState<number>(0);
  const [attendanceOpenTrigger, setAttendanceOpenTrigger] = useState<number>(0);
  const skipNextSaveRef = useRef(false);

  const openMdmSection = (view: MdmMainView) => {
    if (view === 'today') {
      setModalView(null);
      setSelectedDate(getTodayIsoString());
      setAttendanceOpenTrigger((n) => n + 1);
    } else {
      setModalView(view);
    }
  };

  const closeMdmModal = () => {
    setModalView(null);
  };

  useEffect(() => {
    if (initialView) {
      if (initialView === 'today') {
        setModalView(null);
        setSelectedDate(getTodayIsoString());
      } else {
        setModalView(initialView);
      }
    }
  }, [initialView]);

  // Real-time non-destructive sync from primary School Setup (profile + classes + rosters)
  useEffect(() => {
    setState((prev) => syncPrimarySchoolSetupToMdmState(prev, rosters, loadMasterSchoolProfile()));
  }, [rosters]);

  // Listen for external MDM updates & School Profile updates without self-reloading stale data
  useEffect(() => {
    const handleExternalMdmUpdate = (ev: Event) => {
      const customEv = ev as CustomEvent<{ dateIso?: string; source?: string }>;
      if (customEv.detail?.source === 'mdm-calculator') return;
      skipNextSaveRef.current = true;
      setState(
        syncPrimarySchoolSetupToMdmState(loadMdmState(), rosters, loadMasterSchoolProfile())
      );
      if (customEv.detail?.dateIso) {
        setSelectedDate(customEv.detail.dateIso);
      }
    };
    const handleProfileOrRosterSync = () => {
      setState((prev) =>
        syncPrimarySchoolSetupToMdmState(prev, rosters, loadMasterSchoolProfile())
      );
    };
    window.addEventListener(MDM_UPDATED_EVENT, handleExternalMdmUpdate);
    window.addEventListener(SCHOOL_PROFILE_UPDATED_EVENT, handleProfileOrRosterSync);
    const unsubEcosystem = subscribeEcosystemSync(['roster', 'all'], handleProfileOrRosterSync);
    return () => {
      window.removeEventListener(MDM_UPDATED_EVENT, handleExternalMdmUpdate);
      window.removeEventListener(SCHOOL_PROFILE_UPDATED_EVENT, handleProfileOrRosterSync);
      unsubEcosystem();
    };
  }, [rosters]);

  const handleGenerateMdmBillAction = () => {
    setModalView('mdcfBill');
    setBillGenerateTrigger((n) => n + 1);
  };

  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveMdmState(state);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(MDM_UPDATED_EVENT, { detail: { source: 'mdm-calculator' } })
      );
    }
  }, [state]);

  const computed = useMemo(() => computeMdmFull(state), [state]);
  const configuredSections = useMemo(() => getConfiguredMdmSections(state), [state]);
  const enabledSections = useMemo(() => getEnabledSections(state), [state]);

  // Keep active section tab valid if primary School Setup changes active sections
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
    const nextDays = buildMonthDays(
      nextYear,
      nextMonth,
      state.enrolment,
      true,
      state.enabledSections
    );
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
    setState((prev) => {
      if (!prev.enabledSections[sec]) return prev;
      return {
        ...prev,
        days: prev.days.map((d) => {
          if (d.date !== date || d.isHoliday || d.dayOfWeek === 0) return d;
          return {
            ...d,
            attendance: {
              ...d.attendance,
              [sec]: clean,
            },
          };
        }),
      };
    });
  };

  const handleBatchAttendanceChange = (
    date: string,
    drafts: Partial<Record<MdmSectionId, number>>
  ) => {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((d) => {
        if (d.date !== date || d.isHoliday || d.dayOfWeek === 0) return d;
        const nextAtt = { ...d.attendance };
        (['balVatika', 'primary', 'upperPrimary', 'secondary'] as MdmSectionId[]).forEach((sec) => {
          if (!prev.enabledSections[sec]) {
            nextAtt[sec] = 0;
          } else if (drafts[sec] !== undefined) {
            nextAtt[sec] = Math.max(0, Math.floor(Number(drafts[sec]) || 0));
          }
        });
        return { ...d, attendance: nextAtt };
      }),
    }));
  };

  const handleResetDateAttendance = (date: string) => {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((d) =>
        d.date === date
          ? {
              ...d,
              attendance: {
                balVatika: 0,
                primary: 0,
                upperPrimary: 0,
                secondary: 0,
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
          ...(nextHoliday
            ? {
                attendance: {
                  balVatika: 0,
                  primary: 0,
                  upperPrimary: 0,
                  secondary: 0,
                },
              }
            : {}),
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

  const handleResetDemo = () => {
    const fresh = syncPrimarySchoolSetupToMdmState(
      getDefaultMdmState(),
      rosters,
      loadMasterSchoolProfile()
    );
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

  const activeSectionNamesEn = enabledSections.map((s) => s.shortEn).join(', ');
  const activeSectionNamesOr = enabledSections.map((s) => s.labelOr).join(' · ');

  const spokenSummary = isOr
    ? `${state.profile.schoolName} ର ${monthName} ${state.profile.year} ମାସିକ MDM ହିସାବ (${enabledSections.length} ସକ୍ରିୟ ବିଭାଗ): ମୋଟ ${computed.combined.totalMealsServed} ଭୋଜନ, ଚାଉଳ ${computed.combined.riceKg} କିଲୋଗ୍ରାମ, ମାଣ୍ଡିଆ ଲଡ଼ୁ ${computed.laddoo.totalLaddoos} ଟି, ଅଣ୍ଡା ${computed.combined.eggsCount} ଟି, ଏବଂ ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ ${Math.round(computed.combined.totalCookingCost)} ଟଙ୍କା।`
    : `${state.profile.schoolName} monthly MDM summary for ${monthName} ${state.profile.year}: ${computed.combined.totalMealsServed} total meals served across ${enabledSections.length} active ${enabledSections.length === 1 ? 'section' : 'sections'}, ${computed.combined.riceKg} kg rice, ${computed.laddoo.totalLaddoos} millet laddoos, ${computed.combined.eggsCount} eggs, and total cooking cost of ${Math.round(computed.combined.totalCookingCost)} rupees.`;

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
    <div className="space-y-4">
      {/* Compact Top Toolbar & Primary Sub-Module Navigation (Hidden in Print) */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
              <span>{state.profile.schoolName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">UDISE {state.profile.udiseCode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-800">
                {monthName} {state.profile.year}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-950">
              {isOr
                ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ (PM POSHAN / MDM) ଓ MDCF ବିଲ୍ କାଲକୁଲେଟର୍'
                : 'Mid-Day Meal (PM POSHAN) & Official MDCF Bill Calculator'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                  id: 'today',
                  label: isOr ? 'ଆଜିର ଉପସ୍ଥାନ' : "Today's Attendance",
                  icon: ClipboardCheck,
                },
                {
                  id: 'setup',
                  label: isOr ? 'ସ୍କୁଲ୍ ସେଟ୍ଅପ୍' : 'School Setup',
                  icon: Settings2,
                },
                {
                  id: 'daily',
                  label: isOr ? 'ମନ୍ଥଲି ରେଜିଷ୍ଟର୍' : 'Monthly Register',
                  icon: CalendarDays,
                },
                {
                  id: 'laddooStock',
                  label: isOr ? 'ଲଡ଼ୁ ଓ ଚାଉଳ ଷ୍ଟକ୍' : 'Laddoo & Rice Stock',
                  icon: Wheat,
                },
                {
                  id: 'mdcfBill',
                  label: isOr ? 'ଅଫିସିଆଲ୍ ବିଲ୍ (MDCF)' : 'Official Bill',
                  icon: FileText,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.id === 'today' ? modalView === null : modalView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => openMdmSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[44px] ${
                    isSelected
                      ? tab.id === 'today'
                        ? 'bg-emerald-800 text-white shadow-sm'
                        : 'bg-white text-slate-950 shadow-sm'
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
      </section>

      {/* ================================================================== */}
      {/* IMMEDIATELY VISIBLE DEFAULT VIEW: TODAY'S ATTENDANCE               */}
      {/* ================================================================== */}
      <MdmTodayAttendance
        lang={lang}
        state={state}
        computed={computed}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onAttendanceChange={handleAttendanceChange}
        onBatchAttendanceChange={handleBatchAttendanceChange}
        onResetDateAttendance={handleResetDateAttendance}
        onToggleHoliday={handleToggleHoliday}
        onOpenSetup={() => openMdmSection('setup')}
        onOpenPrimarySchoolSetup={() => dispatchOpenMasterRosterTab()}
        openModalTrigger={attendanceOpenTrigger}
        onNavigateView={(v) => {
          if (v === 'mdcfBill') {
            handleGenerateMdmBillAction();
          } else {
            openMdmSection(v);
          }
        }}
      />

      {/* High-Level Monthly KPI Summary Strip (Below Today's Attendance) */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr
                ? `ମୋଟ ଭୋଜନ (${configuredSections.length} ବିଭାଗ)`
                : `Total Meals Served (${configuredSections.length} ${
                    configuredSections.length === 1 ? 'Section' : 'Sections'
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
      {/* POP-UP MODAL: SCHOOL SETUP / MONTHLY REGISTER / LADDOO / BILL      */}
      {/* ================================================================== */}
      {modalView !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex p-0 print:static print:bg-white print:p-0"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMdmModal();
          }}
        >
          <div className="w-screen h-screen max-w-none max-h-none bg-[#eef2f6] rounded-none border-0 shadow-none flex flex-col overflow-hidden print:h-auto print:overflow-visible print:bg-white">
            <header className="no-print print:hidden flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 shrink-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                {modalView === 'setup'
                  ? isOr
                    ? 'ସ୍କୁଲ୍ ସେଟ୍ଅପ୍'
                    : 'School Setup'
                  : modalView === 'daily'
                  ? isOr
                    ? 'ମନ୍ଥଲି ରେଜିଷ୍ଟର୍'
                    : 'Monthly Register'
                  : modalView === 'laddooStock'
                  ? isOr
                    ? 'ଲଡ଼ୁ ଓ ଚାଉଳ ଷ୍ଟକ୍'
                    : 'Laddoo & Rice Stock'
                  : isOr
                  ? 'ଅଫିସିଆଲ୍ ବିଲ୍ (MDCF)'
                  : 'Official MDCF Bill'}
              </h3>
              <button
                type="button"
                onClick={closeMdmModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-3.5 py-2 text-sm font-bold cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}</span>
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 print:overflow-visible print:p-0">
              {modalView === 'setup' && (
                <MdmSchoolSetup
                  lang={lang}
                  state={state}
                  currentRole={session?.role || 'teacher'}
                  currentUserName={session?.displayName || session?.email || 'Teacher'}
                  currentSchoolId={session?.schoolId || state.profile.udiseCode || 'default-school'}
                  onUpdateState={setState}
                  onSaveLockedSetup={(draftState: MdmStoreState, lockMeta: MdmSetupLockMeta) => {
                    const locked = saveMdmSetupLocked(draftState, lockMeta);
                    setState(locked);
                  }}
                  onChangeMonthYear={(y, m) => handleChangeMonthYear(y, m)}
                  onProceedToToday={closeMdmModal}
                  onOpenPrimarySchoolSetup={() => {
                    closeMdmModal();
                    dispatchOpenMasterRosterTab();
                  }}
                />
              )}

              {modalView === 'daily' && (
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
                      ? `ସମ୍ମିଳିତ ${enabledSections.length}-ବିଭାଗ ମାସିକ ସାରାଂଶ (${activeSectionNamesOr})`
                      : `Combined ${enabledSections.length}-Section Monthly Summary (${activeSectionNamesEn})`}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {isOr
                      ? 'କେବଳ ବିଦ୍ୟାଳୟ ସେଟ୍ଅପ୍‌ରେ ସକ୍ରିୟ ଥିବା ବିଭାଗଗୁଡ଼ିକର ଭୋଜନ, ଚାଉଳ, ଡାଲି, ସୋୟାବଡ଼ି, ଅଣ୍ଡା, ମାଣ୍ଡିଆ ଲଡ଼ୁ, ମସଲା ଏବଂ ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ।'
                      : `Consolidated quantities and exact sanctioned expenditure across active school sections (${activeSectionNamesEn}).`}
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
                    <tr className="bg-emerald-950 text-white font-black text-sm border-t-2 border-emerald-600">
                      <td className="border border-emerald-800 p-3 font-sans tracking-wide">
                        GRAND TOTAL
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.actualMdmDays}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.totalMealsServed.toLocaleString('en-IN')}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right text-amber-200">
                        {computed.combined.riceKg.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.dalCost.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.soyaCost.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.eggCost.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {(computed.combined.oilCost + computed.combined.vegCost).toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {computed.combined.fuelCost.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right">
                        {(
                          computed.combined.laddooIngredientCost + computed.combined.laddooCchCost
                        ).toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right text-emerald-200">
                        {computed.combined.spicesCost.toFixed(2)}
                      </td>
                      <td className="border border-emerald-800 p-3 text-right text-base text-amber-300">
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

              {modalView === 'laddooStock' && (
                <MdmLaddooAndStock
                  lang={lang}
                  state={state}
                  computed={computed}
                  onUpdateState={setState}
                />
              )}

              {modalView === 'mdcfBill' && (
                <MdmMdcfBill
                  lang={lang}
                  state={state}
                  computed={computed}
                  onUpdateState={setState}
                  autoGenerateTrigger={billGenerateTrigger}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
