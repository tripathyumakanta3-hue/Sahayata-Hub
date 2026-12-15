import { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Users,
  CalendarDays,
  Wheat,
  FileText,
  AlertCircle,
  ScanFace,
  CheckCircle2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  MDM_UPDATED_EVENT,
  SMART_GATE_UPDATED_EVENT,
  getAttendanceSyncSourceLabel,
  loadSmartGateMdmSyncMeta,
  resetTodaySmartGateDemo,
  type SmartGateMdmSyncMeta,
} from '../../utils/smartGateEngine';
import {
  DAY_NAMES_FULL_EN,
  DAY_NAMES_FULL_OR,
  DEFAULT_UNIT_RATES,
  LADDOO_INGREDIENT_SPECS,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  getEnabledSections,
  getMenuForDayOfWeek,
  getTotalEnrolment,
  type MdmFullComputation,
  type MdmSectionId,
  type MdmStoreState,
} from '../../utils/mdmEngine';

interface MdmTodayAttendanceProps {
  lang: Language;
  state: MdmStoreState;
  computed: MdmFullComputation;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onAttendanceChange: (date: string, sec: MdmSectionId, val: number) => void;
  onToggleHoliday: (date: string) => void;
  onNavigateView: (view: 'daily' | 'laddooStock' | 'mdcfBill') => void;
  onOpenSmartGate?: () => void;
}

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function MdmTodayAttendance({
  lang,
  state,
  computed,
  selectedDate,
  onSelectDate,
  onAttendanceChange,
  onToggleHoliday,
  onNavigateView,
  onOpenSmartGate,
}: MdmTodayAttendanceProps) {
  const isOr = lang === 'or';
  const enabledSections = getEnabledSections(state);
  const todayIso = getTodayLocalIso();
  const [gateSyncMeta, setGateSyncMeta] = useState<SmartGateMdmSyncMeta | null>(() =>
    loadSmartGateMdmSyncMeta()
  );

  useEffect(() => {
    const refresh = () => setGateSyncMeta(loadSmartGateMdmSyncMeta());
    window.addEventListener(MDM_UPDATED_EVENT, refresh);
    window.addEventListener(SMART_GATE_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener(MDM_UPDATED_EVENT, refresh);
      window.removeEventListener(SMART_GATE_UPDATED_EVENT, refresh);
    };
  }, []);

  const isGateSyncedForSelectedDate = Boolean(
    gateSyncMeta && gateSyncMeta.active && gateSyncMeta.dateIso === (state.days[0] ? selectedDate : todayIso)
  );

  // Locate the selected day row inside active month days; fall back gracefully to day 1
  const dayIndex = Math.max(
    0,
    state.days.findIndex((d) => d.date === selectedDate)
  );
  const dayRow = state.days[dayIndex] || state.days[0];
  const activeIso = dayRow?.date || selectedDate;
  const dow = dayRow?.dayOfWeek ?? new Date().getDay();
  const isSunday = dow === 0;
  const isHoliday = Boolean(dayRow?.isHoliday || isSunday);
  const menu = getMenuForDayOfWeek(dow, isHoliday);

  const [yNum, mNum, dNum] = activeIso.split('-').map(Number);
  const fullDayName = isOr ? DAY_NAMES_FULL_OR[dow] : DAY_NAMES_FULL_EN[dow];
  const fullMonthName = isOr
    ? MONTH_NAMES_OR[(mNum || 1) - 1]
    : MONTH_NAMES_EN[(mNum || 1) - 1];
  const formattedHeadingDate = isOr
    ? `${fullDayName}, ${dNum} ${fullMonthName} ${yNum}`
    : `${fullDayName}, ${fullMonthName} ${dNum}, ${yNum}`;

  const isViewingActualToday = activeIso === todayIso;

  // Per-enabled-section computed breakdown for the selected day
  const sectionBreakdowns = enabledSections.map((sec) => {
    const computedDay = computed.bySection[sec.id].dailyRows[dayIndex];
    const enrolled = getTotalEnrolment(state.enrolment[sec.id]);
    const norm = state.sectionNorms[sec.id];
    return {
      meta: sec,
      enrolled,
      norm,
      day: computedDay,
    };
  });

  // Live grand totals for today across enabled sections
  const totals = sectionBreakdowns.reduce(
    (acc, item) => {
      const d = item.day;
      if (!d) return acc;
      acc.present += d.present;
      acc.enrolled += item.enrolled;
      acc.riceKg += d.riceKg;
      acc.dalKg += d.dalKg;
      acc.dalCost += d.dalCost;
      acc.soyaKg += d.soyaKg;
      acc.soyaCost += d.soyaCost;
      acc.eggsCount += d.eggsCount;
      acc.eggCost += d.eggCost;
      acc.laddooCount += d.laddooCount;
      acc.laddooIngredientCost += d.laddooIngredientCost;
      acc.laddooCchCost += d.laddooCchCost;
      acc.oilLitre += d.oilLitre;
      acc.oilCost += d.oilCost;
      acc.vegKg += d.vegKg;
      acc.vegCost += d.vegCost;
      acc.fuelCost += d.fuelCost;
      acc.spicesCost += d.spicesCost;
      acc.totalCookingCost += d.totalCookingCost;
      return acc;
    },
    {
      present: 0,
      enrolled: 0,
      riceKg: 0,
      dalKg: 0,
      dalCost: 0,
      soyaKg: 0,
      soyaCost: 0,
      eggsCount: 0,
      eggCost: 0,
      laddooCount: 0,
      laddooIngredientCost: 0,
      laddooCchCost: 0,
      oilLitre: 0,
      oilCost: 0,
      vegKg: 0,
      vegCost: 0,
      fuelCost: 0,
      spicesCost: 0,
      totalCookingCost: 0,
    }
  );

  const isLaddooDay = menu.kind === 'soya_laddoo' || menu.kind === 'dal_laddoo';
  const laddooPriceFactor =
    DEFAULT_UNIT_RATES.laddooIngredientPerPiece > 0
      ? state.rates.laddooIngredientPerPiece / DEFAULT_UNIT_RATES.laddooIngredientPerPiece
      : 1;

  return (
    <div className="space-y-6">
      {/* SMART GATE PHOTO ATTENDANCE LIVE SYNC BAR */}
      {isViewingActualToday && (isGateSyncedForSelectedDate || onOpenSmartGate) && (
        <section
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isGateSyncedForSelectedDate
              ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950'
              : 'border-slate-200 bg-slate-50 text-slate-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isGateSyncedForSelectedDate
                  ? 'bg-emerald-700 text-white'
                  : 'bg-teal-700 text-white'
              }`}
            >
              <ScanFace className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold">
                  {isGateSyncedForSelectedDate && gateSyncMeta
                    ? isOr
                      ? `ସ୍ମାର୍ଟ ଉପସ୍ଥାନ (${getAttendanceSyncSourceLabel(gateSyncMeta.source, true)}) ରୁ ସିଙ୍କ୍ ହୋଇଛି`
                      : `Live Synced via ${getAttendanceSyncSourceLabel(gateSyncMeta.source, false)}`
                    : isOr
                    ? 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ ଓ MDM ସିଙ୍କ୍ (ଅଫଲାଇନ୍)'
                    : 'Smart Attendance & MDM Sync (Offline Auto-Sync)'}
                </h4>
                {isGateSyncedForSelectedDate && gateSyncMeta && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 text-white px-2.5 py-0.5 text-[11px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    {gateSyncMeta.totalPresent} {isOr ? 'ଉପସ୍ଥିତ' : 'Verified'} ·{' '}
                    {gateSyncMeta.lastSyncedAt}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700">
                {isGateSyncedForSelectedDate && gateSyncMeta
                  ? isOr
                    ? `ପ୍ରାଥମିକ (BV + I–V): ${
                        gateSyncMeta.bySection.balVatika + gateSyncMeta.bySection.primary
                      } | ଉଚ୍ଚ ପ୍ରାଥମିକ (VI–X): ${
                        gateSyncMeta.bySection.upperPrimary + gateSyncMeta.bySection.secondary
                      } — ଚାଉଳ, ଡାଲି ଓ ରୋଷେଇ ଖର୍ଚ୍ଚ ସ୍ୱୟଂ-ଅପଡେଟ୍ ହୋଇଛି।`
                    : `Primary (BV + I–V): ${
                        gateSyncMeta.bySection.balVatika + gateSyncMeta.bySection.primary
                      } · Upper Primary (VI–X): ${
                        gateSyncMeta.bySection.upperPrimary + gateSyncMeta.bySection.secondary
                      } — daily rice, pulses, and cooking cost updated automatically.`
                  : isOr
                  ? 'ସ୍ମାର୍ଟ ଗେଟ୍ ଫଟୋ ସ୍କାନ୍, ମାନୁଆଲ୍ ଉପସ୍ଥାନ କିମ୍ବା ଖାତା OCR ସ୍କାନ୍ ବ୍ୟବହାର କରି ଆଜିର ଉପସ୍ଥାନ ସ୍ୱୟଂଚାଳିତ ଭରନ୍ତୁ।'
                  : 'Use Smart Gate Photo Scan, Manual Roll Call, or Register OCR Scan to auto-populate today’s Primary & Upper Primary attendance.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isGateSyncedForSelectedDate && (
              <button
                type="button"
                onClick={() => {
                  resetTodaySmartGateDemo(todayIso);
                  setGateSyncMeta(loadSmartGateMdmSyncMeta());
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଡେମୋ ରିସେଟ୍' : 'Reset Demo'}</span>
              </button>
            )}
            {onOpenSmartGate && (
              <button
                type="button"
                onClick={onOpenSmartGate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
              >
                <ScanFace className="w-4 h-4" />
                <span>
                  {isOr ? 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ ଖୋଲନ୍ତୁ' : 'Open Smart Attendance'}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Date Banner, Day Name, Date Picker & Holiday Toggle */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <span>
                {isOr
                  ? 'ସୋପାନ ୨ · ଆଜିର ଉପସ୍ଥାନ ଓ ସ୍ୱୟଂ-ହିସାବ'
                  : "Step 2 of 2 · Today's Attendance & Auto-Calculation"}
              </span>
              {isViewingActualToday && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-600">{isOr ? 'ଆଜିର ତାରିଖ' : 'Today'}</span>
                </>
              )}
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950">
              {formattedHeadingDate}
            </h3>
            <p className="text-sm font-semibold text-slate-700">
              {isOr ? 'ଆଜିର ମେନୁ:' : "Today's Auto Menu:"}{' '}
              <span className={isHoliday ? 'text-slate-500' : 'text-emerald-900'}>
                {isOr ? menu.labelOr : menu.labelEn}
              </span>
            </p>
          </div>

          {/* Date Picker & Prev / Today / Next Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectDate(shiftIsoDate(activeIso, -1))}
              aria-label="Previous day"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <label className="relative inline-flex items-center">
              <Calendar className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
              <input
                type="date"
                aria-label="Select date to view or edit"
                value={activeIso}
                onChange={(e) => {
                  if (e.target.value) onSelectDate(e.target.value);
                }}
                className="rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm font-mono-tabular font-semibold text-slate-950 min-h-[44px]"
              />
            </label>

            <button
              type="button"
              onClick={() => onSelectDate(shiftIsoDate(activeIso, 1))}
              aria-label="Next day"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[44px]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!isViewingActualToday && (
              <button
                type="button"
                onClick={() => onSelectDate(todayIso)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'ଆଜିକୁ ଫେରନ୍ତୁ' : 'Jump to Today'}</span>
              </button>
            )}

            {!isSunday && (
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer min-h-[44px] whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={isHoliday}
                  onChange={() => onToggleHoliday(activeIso)}
                  className="w-4 h-4 accent-slate-800 cursor-pointer"
                />
                <span>{isOr ? 'ଛୁଟି ଦିନ' : 'Holiday'}</span>
              </label>
            )}
          </div>
        </div>

        {/* Attendance Input Cards (Enabled Sections Only) + Live Total Attendance Counter */}
        {isHoliday ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 flex items-start gap-3 text-sm text-slate-700">
            <AlertCircle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-900">
                {isSunday
                  ? isOr
                    ? 'ରବିବାର — ମଧ୍ୟାହ୍ନ ଭୋଜନ ବନ୍ଦ'
                    : 'Sunday — No Mid-Day Meal Served'
                  : isOr
                  ? 'ଏହି ତାରିଖ ଛୁଟି ଦିନ ଭାବେ ଚିହ୍ନିତ ହୋଇଛି'
                  : 'This date is marked as a Holiday'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {isSunday
                  ? isOr
                    ? 'ଅନ୍ୟ କୌଣସି କାର୍ଯ୍ୟଦିବସ ଦେଖିବା କିମ୍ବା ଭରିବା ପାଇଁ ଉପର ତାରିଖ ପିକର୍ ବ୍ୟବହାର କରନ୍ତୁ।'
                    : 'Pick any Monday–Saturday date using the date picker above to record attendance and compute daily rations.'
                  : isOr
                  ? 'ଉପସ୍ଥାନ ଭରିବା ପାଇଁ "ଛୁଟି ଦିନ" ଚେକ୍‌ବକ୍ସ ଅନ୍‌ଚେକ୍ କରନ୍ତୁ।'
                  : 'Uncheck the Holiday toggle above if MDM was served on this date.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {sectionBreakdowns.map(({ meta, enrolled, norm, day }) => {
              const presentVal = day?.present ?? 0;
              return (
                <div
                  key={meta.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-950">
                        {isOr ? meta.labelOr : meta.shortEn}
                      </p>
                      <p className="text-xs font-mono-tabular text-slate-500">
                        {isOr ? 'ନାମଲେଖା' : 'Enrolled'}: {enrolled} · ₹
                        {norm.cookingCostPerStudentRs.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <input
                    type="number"
                    min={0}
                    aria-label={`${meta.labelEn} attendance for ${activeIso}`}
                    value={presentVal}
                    onChange={(e) =>
                      onAttendanceChange(activeIso, meta.id, Number(e.target.value) || 0)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xl font-bold font-mono-tabular text-slate-950 text-right min-h-[48px]"
                  />

                  <div className="flex items-center justify-between gap-1.5 text-xs">
                    {[
                      { label: '85%', val: Math.round(enrolled * 0.85) },
                      { label: '100%', val: enrolled },
                      { label: '0', val: 0 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => onAttendanceChange(activeIso, meta.id, btn.val)}
                        className="flex-1 rounded-lg border border-slate-200 bg-white py-1.5 font-mono-tabular font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Live Total Attendance Counter Card */}
            <div className="rounded-xl border border-emerald-800 bg-emerald-900 text-white p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  {isOr ? 'ଆଜିର ମୋଟ ଉପସ୍ଥାନ' : 'Total Attendance'}
                </span>
                <Users className="w-4 h-4 text-emerald-200 shrink-0" />
              </div>

              <div>
                <p className="text-3xl font-extrabold font-mono-tabular">
                  {totals.present.toLocaleString('en-IN')}
                </p>
                <p className="text-xs font-mono-tabular text-emerald-100 mt-0.5">
                  / {totals.enrolled.toLocaleString('en-IN')} {isOr ? 'ନାମଲେଖା' : 'enrolled'} (
                  {totals.enrolled > 0 ? Math.round((totals.present / totals.enrolled) * 100) : 0}%)
                </p>
              </div>

              <div className="border-t border-emerald-700/80 pt-2.5 text-xs font-mono-tabular">
                <span className="text-emerald-200 block font-sans">
                  {isOr ? 'ଆଜିର ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ' : "Today's Cooking Cost"}
                </span>
                <span className="text-base font-bold">
                  ₹
                  {totals.totalCookingCost.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* TODAY'S AUTO-CALCULATED QUANTITIES & COSTS BREAKDOWN TABLE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-base sm:text-lg font-bold text-slate-950">
              {isOr
                ? `${fullDayName} (${activeIso}) — ଆବଶ୍ୟକ ସାମଗ୍ରୀ ଓ ଖର୍ଚ୍ଚ ବିବରଣୀ`
                : `Today's Required Quantities & Cost Breakdown (${fullDayName}, ${activeIso})`}
            </h4>
            <p className="text-xs text-slate-600">
              {isOr
                ? 'ଅଣ୍ଡା (ସୋମ/ବୁଧ/ଶୁକ୍ର) ଏବଂ ମାଣ୍ଡିଆ ଲଡ଼ୁ (ମଙ୍ଗଳ/ଗୁରୁ/ଶନି) ପୃଥକ୍ ସ୍ତମ୍ଭରେ ହିସାବ ହୋଇଛି; ମସଲା ଖର୍ଚ୍ଚ ସ୍ୱୟଂ-ସନ୍ତୁଳିତ।'
                : 'Egg (Mon/Wed/Fri) and Millet Laddoo (Tue/Thu/Sat) are kept in separate columns; Spices auto-balance to match exact sanctioned cooking cost.'}
            </p>
          </div>
          <div className="text-xs font-mono-tabular font-bold text-emerald-900">
            Rice: {totals.riceKg.toFixed(3)} kg · Total: ₹{totals.totalCookingCost.toFixed(2)}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs border-collapse font-mono-tabular min-w-[1140px]">
            <thead>
              <tr className="bg-slate-900 text-white font-sans font-semibold">
                <th className="p-2.5 text-left">Section</th>
                <th className="p-2 text-right">Present</th>
                <th className="p-2 text-right">Rice (kg)</th>
                <th className="p-2 text-right">Dal (Thu)</th>
                <th className="p-2 text-right">Soyabadi (Tue/Sat)</th>
                <th className="p-2 text-right">Egg (Mon/Wed/Fri)</th>
                <th className="p-2 text-right">Millet Laddoo (Tue/Thu/Sat)</th>
                <th className="p-2 text-right">Oil (L)</th>
                <th className="p-2 text-right">Vegetables (kg)</th>
                <th className="p-2 text-right">Fuel (₹)</th>
                <th className="p-2 text-right">Spices (Auto ₹)</th>
                <th className="p-2 text-right">CCH Cost (₹)</th>
                <th className="p-2.5 text-right">Total Cost (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sectionBreakdowns.map(({ meta, day }) => {
                const d = day;
                if (!d) return null;
                return (
                  <tr key={meta.id} className="bg-white hover:bg-slate-50/70">
                    <td className="p-2.5 font-sans font-semibold text-slate-950 whitespace-nowrap">
                      {isOr ? meta.labelOr : meta.shortEn}
                    </td>
                    <td className="p-2 text-right font-bold text-slate-900">{d.present}</td>
                    <td className="p-2 text-right font-semibold text-slate-900">
                      {d.riceKg > 0 ? d.riceKg.toFixed(3) : '—'}
                    </td>
                    <td className="p-2 text-right">
                      {d.dalKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.dalKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.dalCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.soyaKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.soyaKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.soyaCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.eggsCount > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.eggsCount} pcs</div>
                          <div className="text-[11px] text-slate-500">₹{d.eggCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.laddooCount > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.laddooCount} pcs</div>
                          <div className="text-[11px] text-slate-500">
                            ₹{d.laddooIngredientCost.toFixed(2)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.oilLitre > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.oilLitre.toFixed(3)} L</div>
                          <div className="text-[11px] text-slate-500">₹{d.oilCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.vegKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.vegKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.vegCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d.fuelCost > 0 ? `₹${d.fuelCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2 text-right font-semibold text-emerald-900">
                      {d.present > 0 ? `₹${d.spicesCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2 text-right">
                      {d.laddooCchCost > 0 ? `₹${d.laddooCchCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2.5 text-right font-bold text-slate-950">
                      ₹{d.totalCookingCost.toFixed(2)}
                    </td>
                  </tr>
                );
              })}

              {/* TODAY'S TOTAL ROW */}
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td className="p-2.5 font-sans">TODAY&apos;S TOTAL</td>
                <td className="p-2 text-right">{totals.present.toLocaleString('en-IN')}</td>
                <td className="p-2 text-right">{totals.riceKg.toFixed(3)} kg</td>
                <td className="p-2 text-right">
                  {totals.dalKg > 0 ? (
                    <div>
                      <div>{totals.dalKg.toFixed(3)} kg</div>
                      <div className="text-[11px] text-slate-600">₹{totals.dalCost.toFixed(2)}</div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">
                  {totals.soyaKg > 0 ? (
                    <div>
                      <div>{totals.soyaKg.toFixed(3)} kg</div>
                      <div className="text-[11px] text-slate-600">₹{totals.soyaCost.toFixed(2)}</div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">
                  {totals.eggsCount > 0 ? (
                    <div>
                      <div>{totals.eggsCount} pcs</div>
                      <div className="text-[11px] text-slate-600">₹{totals.eggCost.toFixed(2)}</div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">
                  {totals.laddooCount > 0 ? (
                    <div>
                      <div>{totals.laddooCount} pcs</div>
                      <div className="text-[11px] text-slate-600">
                        ₹{totals.laddooIngredientCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">
                  {totals.oilLitre > 0 ? (
                    <div>
                      <div>{totals.oilLitre.toFixed(3)} L</div>
                      <div className="text-[11px] text-slate-600">₹{totals.oilCost.toFixed(2)}</div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">
                  {totals.vegKg > 0 ? (
                    <div>
                      <div>{totals.vegKg.toFixed(3)} kg</div>
                      <div className="text-[11px] text-slate-600">₹{totals.vegCost.toFixed(2)}</div>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-2 text-right">₹{totals.fuelCost.toFixed(2)}</td>
                <td className="p-2 text-right text-emerald-900">
                  ₹{totals.spicesCost.toFixed(2)}
                </td>
                <td className="p-2 text-right">₹{totals.laddooCchCost.toFixed(2)}</td>
                <td className="p-2.5 text-right text-emerald-950">
                  ₹
                  {totals.totalCookingCost.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Today's Millet Laddoo Ingredient Issue Sheet (Shown on Tue / Thu / Sat) */}
        {isLaddooDay && totals.laddooCount > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-sm font-bold text-slate-950">
                {isOr
                  ? `ଆଜିର ମାଣ୍ଡିଆ ଲଡ଼ୁ ସାମଗ୍ରୀ (${totals.laddooCount} ଟି ଲଡ଼ୁ)`
                  : `Today's Millet Laddoo Ingredient Issue Sheet (${totals.laddooCount} Laddoos)`}
              </h5>
              <span className="text-xs font-mono-tabular font-semibold text-emerald-900">
                Ingredients ₹{totals.laddooIngredientCost.toFixed(2)} + CCH ₹
                {totals.laddooCchCost.toFixed(2)} = ₹
                {(totals.laddooIngredientCost + totals.laddooCchCost).toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {LADDOO_INGREDIENT_SPECS.map((spec) => {
                const grams = totals.laddooCount * spec.gramsPerPiece;
                const qtyLabel =
                  grams >= 1000 ? `${(grams / 1000).toFixed(3)} kg` : `${grams.toFixed(1)} g`;
                const cost = totals.laddooCount * spec.costPerPieceRs * laddooPriceFactor;
                return (
                  <div
                    key={spec.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-0.5"
                  >
                    <p className="font-semibold text-slate-800 truncate">
                      {isOr ? spec.nameOr : spec.nameEn}
                    </p>
                    <p className="font-mono-tabular font-bold text-slate-950">{qtyLabel}</p>
                    <p className="font-mono-tabular text-[11px] text-slate-500">
                      ₹{cost.toFixed(2)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sync Status & Direct Jump Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs">
          <p className="text-slate-600 font-medium">
            {isOr
              ? 'ଆଜିର ଉପସ୍ଥାନ ସ୍ୱୟଂଚାଳିତ ଭାବେ ମାସିକ ରେଜିଷ୍ଟର୍, ଚାଉଳ ଷ୍ଟକ୍ ଓ MDCF ବିଲ୍ ସହିତ ସିଙ୍କ୍ ହୋଇଛି।'
              : 'Synced automatically with the Monthly Register, Daily Rice Stock Register, Laddoo Annexures, and Official MDCF Bill.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateView('daily')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ମାସିକ ରେଜିଷ୍ଟର୍' : 'Monthly Register'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('laddooStock')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <Wheat className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ଲଡ଼ୁ ଓ ଚାଉଳ ଷ୍ଟକ୍' : 'Laddoo & Rice Stock'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('mdcfBill')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 text-white px-3.5 py-2 font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'MDM ବିଲ୍ ତିଆରି କରନ୍ତୁ' : 'Generate MDM Bill'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
