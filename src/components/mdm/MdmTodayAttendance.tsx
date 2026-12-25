import { useEffect, useMemo, useRef, useState } from 'react';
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
  X,
  ClipboardCheck,
  Save,
  Settings2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  DAY_NAMES_FULL_EN,
  DAY_NAMES_FULL_OR,
  DEFAULT_UNIT_RATES,
  LADDOO_INGREDIENT_SPECS,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  getConfiguredMdmSections,
  getMenuForDayOfWeek,
  getTotalEnrolment,
  type MdmFullComputation,
  type MdmSectionId,
  type MdmStoreState,
} from '../../utils/mdmEngine';

function getSectionHeading(secId: MdmSectionId, isOr: boolean): string {
  switch (secId) {
    case 'balVatika':
      return isOr ? 'ବାଲ୍‌ବାଟିକା (Balvatika)' : 'Balvatika';
    case 'primary':
      return isOr ? 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)' : 'Primary (Classes 1–5)';
    case 'upperPrimary':
      return isOr ? 'ଉଚ୍ଚ ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୬–୮)' : 'Upper Primary (Classes 6–8)';
    case 'secondary':
      return isOr ? 'ମାଧ୍ୟମିକ (ଶ୍ରେଣୀ ୯–୧୦)' : 'Secondary (Classes 9–10)';
  }
}

interface MdmTodayAttendanceProps {
  lang: Language;
  state: MdmStoreState;
  computed: MdmFullComputation;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onAttendanceChange: (date: string, sec: MdmSectionId, val: number) => void;
  onBatchAttendanceChange?: (date: string, drafts: Partial<Record<MdmSectionId, number>>) => void;
  onResetDateAttendance?: (date: string) => void;
  onToggleHoliday: (date: string) => void;
  onOpenSetup?: () => void;
  onOpenPrimarySchoolSetup?: () => void;
  openModalTrigger?: number;
  onNavigateView: (view: 'daily' | 'laddooStock' | 'mdcfBill') => void;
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

function getGridColsClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-md';
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
  if (count === 3) return 'grid-cols-1 md:grid-cols-3';
  return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';
}

export function MdmTodayAttendance({
  lang,
  state,
  computed,
  selectedDate,
  onSelectDate,
  onAttendanceChange,
  onBatchAttendanceChange,
  onResetDateAttendance,
  onToggleHoliday,
  onOpenSetup,
  onOpenPrimarySchoolSetup,
  openModalTrigger,
  onNavigateView,
}: MdmTodayAttendanceProps) {
  const isOr = lang === 'or';
  const todayIso = getTodayLocalIso();

  // Strictly display and compute ONLY MDM-eligible sections configured in primary School Setup
  const activeSections = useMemo(() => getConfiguredMdmSections(state), [state]);

  const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
  const [modalDraftStrings, setModalDraftStrings] = useState<Partial<Record<MdmSectionId, string>>>({});
  const prevSelectedDateRef = useRef<string>(selectedDate);
  const lastOpenTriggerRef = useRef<number>(openModalTrigger ?? 0);

  // Locate selected day row inside active month days
  const foundDayIdx = state.days.findIndex((d) => d.date === selectedDate);
  const dayIndex = foundDayIdx >= 0 ? foundDayIdx : 0;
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
    : `${fullDayName}, ${MONTH_NAMES_EN[(mNum || 1) - 1]} ${dNum}, ${yNum}`;

  const isViewingActualToday = activeIso === todayIso;

  // Per-section live computed breakdown derived directly from state & computed (zero stale shadowing flags)
  const sectionBreakdowns = useMemo(
    () =>
      activeSections.map((sec) => {
        const computedDay = computed.bySection[sec.id].dailyRows[dayIndex];
        const enrolled = getTotalEnrolment(state.enrolment[sec.id]);
        const rawPresent = isHoliday ? 0 : Math.max(0, Math.floor(dayRow?.attendance?.[sec.id] ?? 0));
        return {
          meta: sec,
          enrolled,
          present: rawPresent,
          day: computedDay,
        };
      }),
    [activeSections, computed, dayIndex, state.enrolment, dayRow, isHoliday]
  );

  // When the selected date changes, automatically reset attendance to 0 for the newly selected date
  useEffect(() => {
    if (prevSelectedDateRef.current === activeIso) return;
    prevSelectedDateRef.current = activeIso;
    const zeroDrafts: Partial<Record<MdmSectionId, string>> = {};
    for (const sec of activeSections) {
      zeroDrafts[sec.id] = '0';
    }
    setModalDraftStrings(zeroDrafts);
    onResetDateAttendance?.(activeIso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIso]);

  // Keep modal draft inputs initialized directly from authoritative state whenever modal opens
  useEffect(() => {
    if (!attendanceModalOpen) return;
    const nextDrafts: Partial<Record<MdmSectionId, string>> = {};
    for (const sec of activeSections) {
      const currentVal = isHoliday ? 0 : Math.max(0, Math.floor(dayRow?.attendance?.[sec.id] ?? 0));
      nextDrafts[sec.id] = String(currentVal);
    }
    setModalDraftStrings(nextDrafts);
  }, [attendanceModalOpen, activeIso, isHoliday, activeSections, dayRow]);

  const handleToggleHolidaySwitch = () => {
    if (isSunday) return;
    const turningOn = !isHoliday;
    if (turningOn) {
      const zeroDrafts: Partial<Record<MdmSectionId, string>> = {};
      for (const sec of activeSections) {
        zeroDrafts[sec.id] = '0';
      }
      setModalDraftStrings(zeroDrafts);
    }
    onToggleHoliday(activeIso);
  };

  const openAttendanceModal = () => {
    const nextDrafts: Partial<Record<MdmSectionId, string>> = {};
    for (const sec of activeSections) {
      const currentVal = isHoliday ? 0 : Math.max(0, Math.floor(dayRow?.attendance?.[sec.id] ?? 0));
      nextDrafts[sec.id] = String(currentVal);
    }
    setModalDraftStrings(nextDrafts);
    setAttendanceModalOpen(true);
  };

  // Directly open the sub-total entry pop-up when the user clicks the "Today's Attendance" sub-tab
  useEffect(() => {
    if (!openModalTrigger || openModalTrigger === lastOpenTriggerRef.current) return;
    lastOpenTriggerRef.current = openModalTrigger;
    openAttendanceModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalTrigger]);

  const handleSaveModalAttendance = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isHoliday || activeSections.length === 0) return;

    const numericDrafts: Partial<Record<MdmSectionId, number>> = {};
    for (const sec of activeSections) {
      const raw = modalDraftStrings[sec.id] ?? '';
      const parsed = parseInt(raw, 10);
      numericDrafts[sec.id] = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    }

    if (onBatchAttendanceChange) {
      onBatchAttendanceChange(activeIso, numericDrafts);
    } else {
      for (const sec of activeSections) {
        onAttendanceChange(activeIso, sec.id, numericDrafts[sec.id] ?? 0);
      }
    }
    setAttendanceModalOpen(false);
  };

  // Live grand totals strictly summed across active MDM sections (no percentage indicators)
  const grandTotalPresent = sectionBreakdowns.reduce((sum, item) => sum + item.present, 0);
  const grandTotalEnrolled = sectionBreakdowns.reduce((sum, item) => sum + item.enrolled, 0);

  const modalLiveTotal = isHoliday
    ? 0
    : activeSections.reduce((sum, sec) => {
        const parsed = parseInt(modalDraftStrings[sec.id] ?? '', 10);
        return sum + (Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0);
      }, 0);

  const totals = sectionBreakdowns.reduce(
    (acc, item) => {
      const d = item.day;
      if (!d || isHoliday) return acc;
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

  // Empty state if school only has Higher Secondary (Classes 11-12) configured in School Setup
  if (activeSections.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
            {isOr
              ? 'MDM ପାଇଁ କୌଣସି ସକ୍ରିୟ ବିଭାଗ ନାହିଁ'
              : 'No MDM-Eligible Sections Active'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            {isOr
              ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ (PM POSHAN) କେବଳ ବାଲ୍‌ବାଟିକା ରୁ ଶ୍ରେଣୀ ୧୦ ପର୍ଯ୍ୟନ୍ତ ପ୍ରଯୁଜ୍ୟ। ମୁଖ୍ୟ "ସ୍କୁଲ୍ ସେଟଅପ୍" ରେ ବିଭାଗ ଯୋଡ଼ନ୍ତୁ।'
              : 'PM POSHAN / MDM applies to Balvatika through Class 10 only. Configure applicable sections in primary School Setup to begin attendance and meal calculations.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onOpenPrimarySchoolSetup && (
            <button
              type="button"
              onClick={onOpenPrimarySchoolSetup}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-sm font-bold cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              <span>{isOr ? 'ସ୍କୁଲ୍ ସେଟଅପ୍ ଖୋଲନ୍ତୁ' : 'Open School Setup'}</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Date Banner, Holiday Toggle & Streamlined Attendance Pop-Up Trigger */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <span>{isOr ? 'ଆଜିର ଉପସ୍ଥାନ ଓ ସ୍ୱୟଂ-ହିସାବ' : "Today's Attendance & Auto-Calculation"}</span>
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

          {/* Date Controls, Holiday Switch & Entry Pop-Up Button */}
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

            {/* Holiday Toggle Switch */}
            <div
              className={`inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 min-h-[44px] whitespace-nowrap transition-colors ${
                isHoliday
                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                  : 'border-slate-300 bg-slate-50 text-slate-800'
              }`}
            >
              <span className="text-xs sm:text-sm font-bold">
                {isSunday ? (isOr ? 'ରବିବାର (ଛୁଟି)' : 'Sunday (Holiday)') : isOr ? 'ଛୁଟି ଦିନ' : 'Holiday'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isHoliday}
                aria-label={isOr ? 'ଛୁଟି ଦିନ ଟୋଗଲ୍' : 'Toggle Holiday mode'}
                disabled={isSunday}
                onClick={handleToggleHolidaySwitch}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 ${
                  isSunday ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                } ${isHoliday ? 'bg-amber-600' : 'bg-slate-300'}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    isHoliday ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={openAttendanceModal}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] shadow-xs"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଉପସ୍ଥାନ ଭରନ୍ତୁ' : "Enter Today's Attendance"}</span>
            </button>
          </div>
        </div>

        {/* Holiday Notice Banner */}
        {isHoliday && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-3 text-sm text-amber-950"
          >
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {isSunday
                  ? isOr
                    ? 'ରବିବାର — ମଧ୍ୟାହ୍ନ ଭୋଜନ ବନ୍ଦ'
                    : 'Sunday — No Mid-Day Meal Served'
                  : isOr
                  ? 'ଛୁଟି ଦିନ ସକ୍ରିୟ — ସମସ୍ତ ଉପସ୍ଥାନ ଫିଲ୍ଡ ବନ୍ଦ ଓ 0 ଅଛି'
                  : 'Holiday Active — All attendance inputs are cleared to 0 and disabled'}
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {isSunday
                  ? isOr
                    ? 'ଅନ୍ୟ କୌଣସି କାର୍ଯ୍ୟଦିବସ ବାଛନ୍ତୁ।'
                    : 'Select any Monday–Saturday date using the date picker above to record attendance.'
                  : isOr
                  ? 'ଏହି ତାରିଖରେ ଉପସ୍ଥାନ ଭରିବାକୁ "ଛୁଟି ଦିନ" ସୁଇଚ୍ ବନ୍ଦ କରନ୍ତୁ।'
                  : 'Turn off the Holiday switch above to re-enable attendance entry for this date.'}
              </p>
            </div>
          </div>
        )}

        {/* Active Section Summary Tiles (Streamlined: Section Name, Enrollment, Present Sub-Total ONLY — click to edit in pop-up) */}
        <div className="space-y-4">
          <div className={`grid ${getGridColsClass(sectionBreakdowns.length)} gap-3.5`}>
            {sectionBreakdowns.map(({ meta, enrolled, present }) => {
              const title = getSectionHeading(meta.id, isOr);
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={openAttendanceModal}
                  className={`text-left rounded-xl border p-4 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer ${
                    isHoliday
                      ? 'border-slate-200 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-slate-50/70 hover:border-emerald-600 hover:bg-emerald-50/40'
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-extrabold text-slate-950 leading-tight">{title}</p>
                    <p className="text-xs font-mono-tabular text-slate-600">
                      {isOr ? 'ନାମଲେଖା' : 'Enrolled'}: {enrolled}
                    </p>
                  </div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-slate-200/80">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {isOr ? 'ଉପସ୍ଥିତ' : 'Present Sub-Total'}
                    </span>
                    <span className="text-2xl font-extrabold font-mono-tabular text-slate-950">
                      {present}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Grand Total Summary Bar (Zero percentage indicators, zero stale data) */}
          <div className="rounded-xl border border-emerald-800 bg-emerald-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/15 inline-flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-emerald-200" />
              </span>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  {isOr
                    ? `ଆଜିର ସର୍ବମୋଟ ଉପସ୍ଥାନ (${activeSections.length} ବିଭାଗ)`
                    : `Today's Total Present (${activeSections.length} Active ${
                        activeSections.length === 1 ? 'Section' : 'Sections'
                      })`}
                </span>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular">
                    {grandTotalPresent.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-mono-tabular text-emerald-100">
                    / {grandTotalEnrolled.toLocaleString('en-IN')} {isOr ? 'ନାମଲେଖା' : 'enrolled'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
              <div className="text-right">
                <span className="text-emerald-200 block font-sans font-semibold">
                  {isOr ? 'ଆଜିର ଚାଉଳ' : 'Rice Today'}
                </span>
                <span className="text-xl sm:text-2xl font-black text-amber-200">
                  {totals.riceKg.toFixed(3)} kg
                </span>
              </div>
              {totals.dalKg > 0 && (
                <>
                  <div className="h-9 w-px bg-emerald-700 hidden sm:block" />
                  <div className="text-right">
                    <span className="text-emerald-200 block font-sans font-semibold">
                      {isOr ? 'ଆଜିର ଡାଲି' : 'Dal Today'}
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-white">
                      {totals.dalKg.toFixed(3)} kg
                    </span>
                  </div>
                </>
              )}
              <div className="h-9 w-px bg-emerald-700 hidden sm:block" />
              <div className="text-right">
                <span className="text-emerald-200 block font-sans font-semibold">
                  {isOr ? 'ଆଜିର ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ' : "Today's Cooking Cost"}
                </span>
                <span className="text-xl sm:text-2xl font-black text-amber-300">
                  ₹
                  {totals.totalCookingCost.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>
        </div>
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
                ? 'ଅଣ୍ଡା (ସୋମ/ବୁଧ/ଶୁକ୍ର) ଏବଂ ମାଣ୍ଡିଆ ଲଡ଼ୁ (ମଙ୍ଗଳ/ଗୁରୁ/ଶନି) ପୃଥକ୍ ସ୍ତମ୍ଭରେ ହିସାବ ହୋଇଛି; କେବଳ ସକ୍ରିୟ ବିଭାଗଗୁଡ଼ିକ ଦେଖାଯାଇଛି।'
                : 'Egg (Mon/Wed/Fri) and Millet Laddoo (Tue/Thu/Sat) calculated strictly for active sections from School Setup.'}
            </p>
          </div>
          <div className="text-xs sm:text-sm font-mono-tabular font-black text-emerald-950 bg-emerald-100 border border-emerald-300 px-3.5 py-1.5 rounded-xl whitespace-nowrap">
            Rice: {totals.riceKg.toFixed(3)} kg · Total: ₹
            {totals.totalCookingCost.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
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
              {sectionBreakdowns.map(({ meta, present, day }) => {
                const d = isHoliday ? null : day;
                return (
                  <tr key={meta.id} className="bg-white hover:bg-slate-50/70">
                    <td className="p-2.5 font-sans font-semibold text-slate-950 whitespace-nowrap">
                      {isOr ? meta.labelOr : meta.shortEn}
                    </td>
                    <td className="p-2 text-right font-bold text-slate-900">{present}</td>
                    <td className="p-2 text-right font-semibold text-slate-900">
                      {d && d.riceKg > 0 ? d.riceKg.toFixed(3) : '—'}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.dalKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.dalKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.dalCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.soyaKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.soyaKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.soyaCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.eggsCount > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.eggsCount} pcs</div>
                          <div className="text-[11px] text-slate-500">₹{d.eggCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.laddooCount > 0 ? (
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
                      {d && d.oilLitre > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.oilLitre.toFixed(3)} L</div>
                          <div className="text-[11px] text-slate-500">₹{d.oilCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.vegKg > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-900">{d.vegKg.toFixed(3)} kg</div>
                          <div className="text-[11px] text-slate-500">₹{d.vegCost.toFixed(2)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.fuelCost > 0 ? `₹${d.fuelCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2 text-right font-semibold text-emerald-900">
                      {d && d.present > 0 ? `₹${d.spicesCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2 text-right">
                      {d && d.laddooCchCost > 0 ? `₹${d.laddooCchCost.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2.5 text-right font-bold text-slate-950">
                      ₹{d ? d.totalCookingCost.toFixed(2) : '0.00'}
                    </td>
                  </tr>
                );
              })}

              {/* TODAY'S TOTAL ROW */}
              <tr className="bg-emerald-950 text-white font-black text-sm border-t-2 border-emerald-600">
                <td className="p-3 font-sans tracking-wide whitespace-nowrap">
                  TODAY&apos;S TOTAL ({activeSections.length}{' '}
                  {activeSections.length === 1 ? 'Section' : 'Sections'})
                </td>
                <td className="p-2.5 text-right">{grandTotalPresent.toLocaleString('en-IN')}</td>
                <td className="p-2.5 text-right text-amber-200 whitespace-nowrap">
                  {totals.riceKg.toFixed(3)} kg
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.dalKg > 0 ? (
                    <div>
                      <div className="text-white">{totals.dalKg.toFixed(3)} kg</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.dalCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.soyaKg > 0 ? (
                    <div>
                      <div className="text-white">{totals.soyaKg.toFixed(3)} kg</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.soyaCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.eggsCount > 0 ? (
                    <div>
                      <div className="text-white">{totals.eggsCount} pcs</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.eggCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.laddooCount > 0 ? (
                    <div>
                      <div className="text-white">{totals.laddooCount} pcs</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.laddooIngredientCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.oilLitre > 0 ? (
                    <div>
                      <div className="text-white">{totals.oilLitre.toFixed(3)} L</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.oilCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  {totals.vegKg > 0 ? (
                    <div>
                      <div className="text-white">{totals.vegKg.toFixed(3)} kg</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        ₹{totals.vegCost.toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-emerald-400/60">—</span>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  ₹{totals.fuelCost.toFixed(2)}
                </td>
                <td className="p-2.5 text-right text-emerald-200 whitespace-nowrap">
                  ₹{totals.spicesCost.toFixed(2)}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  ₹{totals.laddooCchCost.toFixed(2)}
                </td>
                <td className="p-3 text-right text-base text-amber-300 whitespace-nowrap">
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

        {/* Millet Laddoo Ingredient Issue Sheet (Tue / Thu / Sat) */}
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

        {/* Navigation Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenSetup && (
              <button
                type="button"
                onClick={onOpenSetup}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <Settings2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'MDM ସେଟ୍ଅପ୍' : 'MDM Setup'}</span>
              </button>
            )}
          </div>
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

      {/* STREAMLINED POP-UP: SECTION NAME, ENROLLMENT & PRESENT SUB-TOTAL ONLY */}
      {attendanceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mdm-today-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex p-0"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAttendanceModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveModalAttendance}
            className="w-screen h-screen max-w-none max-h-none rounded-none border-0 bg-white flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="bg-emerald-900 text-white px-5 sm:px-8 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="space-y-0.5 min-w-0">
                <h3
                  id="mdm-today-modal-title"
                  className="text-base sm:text-xl font-extrabold flex items-center gap-2"
                >
                  <ClipboardCheck className="w-5 h-5 text-emerald-300 shrink-0" />
                  <span>{isOr ? 'ଆଜିର ଉପସ୍ଥାନ ଭରନ୍ତୁ' : "Today's Attendance"}</span>
                </h3>
                <p className="text-xs sm:text-sm text-emerald-100 truncate">{formattedHeadingDate}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAttendanceModalOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-8 overflow-y-auto flex-1 bg-slate-50/70">
              <div className="max-w-3xl mx-auto w-full space-y-4">
              {/* Holiday Toggle Switch */}
              <div
                className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 ${
                  isHoliday
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold">
                    {isSunday
                      ? isOr
                        ? 'ରବିବାର — ଛୁଟି ଦିନ'
                        : 'Sunday — Holiday'
                      : isOr
                      ? 'ଛୁଟି ଦିନ (Holiday)'
                      : 'Holiday'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {isHoliday
                      ? isOr
                        ? 'ସମସ୍ତ ଉପସ୍ଥାନ 0 ହୋଇ ବନ୍ଦ ଅଛି।'
                        : 'Inputs are cleared to 0 and disabled.'
                      : isOr
                      ? 'ଛୁଟି ଦିନ ଚାଲୁ କଲେ ଉପସ୍ଥାନ ବନ୍ଦ ହେବ।'
                      : 'Turn on to clear and disable attendance entry.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isHoliday}
                  aria-label={isOr ? 'ଛୁଟି ଦିନ ଟୋଗଲ୍' : 'Toggle Holiday mode'}
                  disabled={isSunday}
                  onClick={handleToggleHolidaySwitch}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 ${
                    isSunday ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                  } ${isHoliday ? 'bg-amber-600' : 'bg-slate-300'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      isHoliday ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Clean Section Inputs: ONLY Section Name, Enrollment Count, and Present Sub-Total Input */}
              <div className={`space-y-3 ${isHoliday ? 'opacity-60' : ''}`}>
                {activeSections.map((sec) => {
                  const title = getSectionHeading(sec.id, isOr);
                  const enrolled = getTotalEnrolment(state.enrolment[sec.id]);
                  const draftVal = isHoliday ? '0' : modalDraftStrings[sec.id] ?? '0';

                  return (
                    <label
                      key={sec.id}
                      className={`rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4 ${
                        isHoliday ? 'cursor-not-allowed bg-slate-50' : 'cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-sm sm:text-base font-extrabold text-slate-950 block leading-tight">
                          {title}
                        </span>
                        <span className="text-xs font-mono-tabular text-slate-500 mt-0.5 block">
                          {isOr ? 'ନାମଲେଖା' : 'Enrolled'}: {enrolled}
                        </span>
                      </div>

                      <div className="shrink-0 w-32 sm:w-36 space-y-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">
                          {isOr ? 'ଉପ-ମୋଟ ଉପସ୍ଥାନ' : 'Present Sub-Total'}
                        </span>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          disabled={isHoliday}
                          aria-label={`${title} Present Sub-Total`}
                          value={draftVal}
                          onChange={(e) => {
                            if (isHoliday) return;
                            const raw = e.target.value;
                            if (raw === '' || /^\d+$/.test(raw)) {
                              setModalDraftStrings((prev) => ({
                                ...prev,
                                [sec.id]: raw,
                              }));
                            }
                          }}
                          className="w-full rounded-xl border-2 border-slate-300 bg-white focus:border-emerald-700 focus:outline-none px-3 py-2 text-right font-mono-tabular text-xl font-extrabold text-slate-950 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed"
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
              </div>
            </div>

            {/* Modal Footer: Total Sum Only (No Percentage Indicators) */}
            <div className="border-t border-slate-200 bg-white px-5 sm:px-8 py-4 shrink-0">
              <div className="max-w-3xl mx-auto w-full flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-extrabold text-slate-900">
                {isOr ? 'ସର୍ବମୋଟ ଉପସ୍ଥାନ:' : 'Total Present:'}{' '}
                <span className="font-mono-tabular text-emerald-800 text-xl font-black">
                  {modalLiveTotal.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttendanceModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isHoliday}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer shadow-xs disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Save & Calculate'}</span>
                </button>
              </div>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
