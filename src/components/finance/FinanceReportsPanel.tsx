import { useMemo, useState } from 'react';
import { CalendarClock, Download, FileSpreadsheet, FileText, TrendingUp } from 'lucide-react';
import type { Language } from '../../types';
import {
  computeFinanceReport,
  computeMonthlyBudgetStatus,
  exportFinanceCsv,
  exportFinancePdf,
  formatRupees,
  type FinanceAccount,
  type FinanceBudgetConfig,
  type FinanceTransaction,
} from '../../utils/financeEngine';

interface FinanceReportsPanelProps {
  lang: Language;
  accounts: FinanceAccount[];
  transactions: FinanceTransaction[];
  budgetConfig: FinanceBudgetConfig;
  balanceByAccountId: Record<string, number>;
  totalNetBalance: number;
  onOpenBudgetPlanner?: () => void;
}

export function FinanceReportsPanel({
  lang,
  accounts,
  transactions,
  budgetConfig,
  balanceByAccountId,
  totalNetBalance,
  onOpenBudgetPlanner,
}: FinanceReportsPanelProps) {
  const isOr = lang === 'or';
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentYearMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [reportMode, setReportMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>(currentYearMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear, currentYear - 1]);
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isFinite(y) && y > 2000) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [transactions, currentYear]);

  const report = useMemo(
    () => computeFinanceReport(transactions, reportMode, selectedYearMonth, selectedYear),
    [transactions, reportMode, selectedYearMonth, selectedYear]
  );

  const monthlyBudget = useMemo(
    () =>
      computeMonthlyBudgetStatus(
        transactions,
        budgetConfig,
        reportMode === 'monthly' ? selectedYearMonth : currentYearMonth
      ),
    [transactions, budgetConfig, reportMode, selectedYearMonth, currentYearMonth]
  );

  const periodLabel = useMemo(() => {
    if (reportMode === 'yearly') return `${selectedYear}`;
    const [y, m] = selectedYearMonth.split('-').map(Number);
    const d = new Date(y || currentYear, (m || 1) - 1, 1);
    return d.toLocaleDateString(isOr ? 'or-IN' : 'en-IN', { month: 'long', year: 'numeric' });
  }, [reportMode, selectedYearMonth, selectedYear, currentYear, isOr]);

  // Bar Chart Scale
  const maxBarValue = useMemo(() => {
    let m = 1000;
    for (const pt of report.barPoints) {
      m = Math.max(m, pt.income, pt.expense, pt.savings);
    }
    return Math.ceil(m / 1000) * 1000;
  }, [report.barPoints]);

  // Donut Chart Geometry
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let offset = 0;
    return report.expenseByCategory.map((cat) => {
      const fraction = report.totalExpense > 0 ? cat.amount / report.totalExpense : 0;
      const dashLength = fraction * donutCircumference;
      const seg = {
        ...cat,
        dashArray: `${dashLength} ${Math.max(0, donutCircumference - dashLength)}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return seg;
    });
  }, [report.expenseByCategory, report.totalExpense, donutCircumference]);

  const savingsHealthLabel =
    report.savingsRatePct >= 30
      ? {
          en: 'Strong Savings Rate',
          or: 'ଉତ୍ତମ ସଞ୍ଚୟ ହାର',
          className: 'text-emerald-800',
        }
      : report.savingsRatePct >= 15
      ? {
          en: 'Steady Savings Pace',
          or: 'ସନ୍ତୁଳିତ ସଞ୍ଚୟ',
          className: 'text-amber-700',
        }
      : {
          en: 'Watch Monthly Spending',
          or: 'ଖର୍ଚ୍ଚ ନିୟନ୍ତ୍ରଣ ଆବଶ୍ୟକ',
          className: 'text-red-700',
        };

  return (
    <div className="space-y-6">
      {/* CONTROLS & EXPORT HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              {isOr ? 'ମାସିକ ଓ ବାର୍ଷିକ ଆର୍ଥିକ ରିପୋର୍ଟ' : 'Financial Reports & Charts'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              <span>{periodLabel}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono-tabular">
                {report.filteredTransactions.length} {isOr ? 'କାରବାର' : 'entries'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Monthly / Yearly Toggle */}
            <div
              role="tablist"
              aria-label={isOr ? 'ରିପୋର୍ଟ ଅବଧି' : 'Report period'}
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={reportMode === 'monthly'}
                onClick={() => setReportMode('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                  reportMode === 'monthly'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? 'ମାସିକ' : 'Monthly'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={reportMode === 'yearly'}
                onClick={() => setReportMode('yearly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                  reportMode === 'yearly'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isOr ? 'ବାର୍ଷିକ' : 'Yearly'}
              </button>
            </div>

            {/* Period Picker */}
            {reportMode === 'monthly' ? (
              <input
                type="month"
                value={selectedYearMonth}
                onChange={(e) => e.target.value && setSelectedYearMonth(e.target.value)}
                aria-label={isOr ? 'ମାସ ବାଛନ୍ତୁ' : 'Select month'}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular font-semibold text-slate-900 min-h-[42px]"
              />
            ) : (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                aria-label={isOr ? 'ବର୍ଷ ବାଛନ୍ତୁ' : 'Select year'}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular font-semibold text-slate-900 min-h-[42px]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}

            {/* Export PDF / CSV Buttons */}
            <button
              type="button"
              onClick={() =>
                exportFinancePdf(
                  report,
                  accounts,
                  balanceByAccountId,
                  totalNetBalance,
                  periodLabel,
                  lang
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'PDF ଡାଉନଲୋଡ୍' : 'Export PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportFinanceCsv(report.filteredTransactions, accounts, periodLabel)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'CSV ଡାଉନଲୋଡ୍' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* 4-COLUMN KPI SUMMARY STRIP + SAVINGS RATE % INDICATOR */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="pt-2 sm:pt-0 sm:pr-4 space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ଆୟ (Income)' : 'Total Income'}
            </p>
            <p className="text-2xl font-bold text-emerald-800 font-mono-tabular">
              {formatRupees(report.totalIncome)}
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:px-4 space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ଖର୍ଚ୍ଚ (Expense)' : 'Total Expense'}
            </p>
            <p className="text-2xl font-bold text-red-700 font-mono-tabular">
              {formatRupees(report.totalExpense)}
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:px-4 space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ସଞ୍ଚୟ ପାଣ୍ଠିକୁ ସ୍ଥାନାନ୍ତର' : 'Transferred to Savings'}
            </p>
            <p className="text-2xl font-bold text-sky-800 font-mono-tabular">
              {formatRupees(report.totalTransferredToSavings)}
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:pl-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500">
                {isOr ? 'ମାସିକ ସଞ୍ଚୟ ହାର %' : 'Savings Rate %'}
              </p>
              <span className={`text-xs font-bold ${savingsHealthLabel.className}`}>
                {isOr ? savingsHealthLabel.or : savingsHealthLabel.en}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {report.savingsRatePct}%
              </p>
              <span className="text-xs text-slate-500 font-mono-tabular">
                ({formatRupees(report.netSavings)} {isOr ? 'ବଳକା' : 'retained'})
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  report.savingsRatePct >= 30
                    ? 'bg-emerald-700'
                    : report.savingsRatePct >= 15
                    ? 'bg-amber-600'
                    : 'bg-red-600'
                }`}
                style={{ width: `${report.savingsRatePct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* UNWANTED EXPENSE CONTROL: NEED VS. WANT BREAKDOWN & SAFE-TO-SPEND TODAY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              {isOr
                ? 'ଅତ୍ୟାବଶ୍ୟକ (Need) ବନାମ ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want) ଖର୍ଚ୍ଚ ନିୟନ୍ତ୍ରଣ'
                : 'Unwanted Expense Control — Need vs. Want Breakdown'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOr
                ? `${periodLabel} ର ଖର୍ଚ୍ଚ ବିଭାଜନ ଓ ଆଜିର ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ସୀମା`
                : `Essential vs. Discretionary split for ${periodLabel} and daily budget allowance`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-mono-tabular text-slate-700">
              <CalendarClock className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                {isOr ? 'ଆଜି ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ:' : 'Safe-to-Spend Today:'}{' '}
                <strong className="text-emerald-800 text-sm">
                  {formatRupees(monthlyBudget.safeToSpendToday)}/
                  {isOr ? 'ଦିନ' : 'day'}
                </strong>
              </span>
            </div>
            {onOpenBudgetPlanner && (
              <button
                type="button"
                onClick={onOpenBudgetPlanner}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
              >
                {isOr ? 'ବଜେଟ୍ ପ୍ଲାନର୍ ଖୋଲନ୍ତୁ' : 'Open Budget Planner'}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold font-mono-tabular">
            <span className="text-emerald-800">
              {isOr ? 'ଅତ୍ୟାବଶ୍ୟକ (Need):' : 'Essential (Need):'} {formatRupees(report.needExpense)} (
              {report.needPct}%)
            </span>
            <span className="text-amber-700">
              {isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want):' : 'Discretionary (Want):'}{' '}
              {formatRupees(report.wantExpense)} ({report.wantPct}%)
            </span>
          </div>

          <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
            {report.totalExpense > 0 && (
              <>
                <div
                  className="h-full bg-emerald-700 transition-[width] duration-300"
                  style={{ width: `${report.needPct}%` }}
                  title={`Essential (Need): ${formatRupees(report.needExpense)} (${report.needPct}%)`}
                />
                <div
                  className="h-full bg-amber-500 transition-[width] duration-300"
                  style={{ width: `${report.wantPct}%` }}
                  title={`Discretionary (Want): ${formatRupees(report.wantExpense)} (${report.wantPct}%)`}
                />
              </>
            )}
          </div>
        </div>
      </section>

      {/* TWO-COLUMN CHARTS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* CHART 1: INCOME vs EXPENSE vs SAVINGS BAR CHART (7 cols) */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-800" />
                <span>
                  {isOr
                    ? 'ଆୟ ବନାମ ଖର୍ଚ୍ଚ ବନାମ ସଞ୍ଚୟ (Bar Chart)'
                    : 'Income vs. Expense vs. Savings'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {reportMode === 'monthly'
                  ? isOr
                    ? 'ମାସର ୪ ସପ୍ତାହ ଅନୁଯାୟୀ ତୁଳନା'
                    : 'Weekly breakdown across the selected month'
                  : isOr
                  ? 'ବର୍ଷର ୧୨ ମାସର ଆର୍ଥିକ ପ୍ରବାହ'
                  : '12-month cash flow comparison'}
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700" />
                <span>{isOr ? 'ଆୟ' : 'Income'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                <span>{isOr ? 'ଖର୍ଚ୍ଚ' : 'Expense'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-700" />
                <span>{isOr ? 'ସଞ୍ଚୟ' : 'Savings'}</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[420px]">
              <svg
                viewBox="0 0 600 250"
                className="w-full h-auto"
                role="img"
                aria-label="Income, Expense, and Savings Bar Chart"
              >
                {/* Horizontal Grid Lines + Y-Axis Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 210 - ratio * 180;
                  const val = Math.round(maxBarValue * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1="56"
                        y1={y}
                        x2="588"
                        y2={y}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                        strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      />
                      <text
                        x="50"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-500 text-[10px] font-mono-tabular"
                      >
                        {val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : val}
                      </text>
                    </g>
                  );
                })}

                {/* Grouped Bars */}
                {report.barPoints.map((pt, idx) => {
                  const count = report.barPoints.length;
                  const plotWidth = 524;
                  const groupWidth = plotWidth / count;
                  const groupX = 62 + idx * groupWidth;
                  const barW = Math.max(6, Math.min(18, (groupWidth - 14) / 3));
                  const totalBarsW = barW * 3 + 4;
                  const startX = groupX + (groupWidth - totalBarsW) / 2;

                  const incH = (pt.income / maxBarValue) * 180;
                  const expH = (pt.expense / maxBarValue) * 180;
                  const savH = (pt.savings / maxBarValue) * 180;

                  return (
                    <g key={pt.label}>
                      <rect
                        x={startX}
                        y={210 - incH}
                        width={barW}
                        height={Math.max(0, incH)}
                        rx="3"
                        fill="#047857"
                      >
                        <title>{`${pt.label} Income: ${formatRupees(pt.income)}`}</title>
                      </rect>
                      <rect
                        x={startX + barW + 2}
                        y={210 - expH}
                        width={barW}
                        height={Math.max(0, expH)}
                        rx="3"
                        fill="#e11d48"
                      >
                        <title>{`${pt.label} Expense: ${formatRupees(pt.expense)}`}</title>
                      </rect>
                      <rect
                        x={startX + (barW + 2) * 2}
                        y={210 - savH}
                        width={barW}
                        height={Math.max(0, savH)}
                        rx="3"
                        fill="#0369a1"
                      >
                        <title>{`${pt.label} Savings: ${formatRupees(pt.savings)}`}</title>
                      </rect>
                      <text
                        x={groupX + groupWidth / 2}
                        y="232"
                        textAnchor="middle"
                        className="fill-slate-600 text-[11px] font-medium"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span>
              {isOr
                ? 'ଯେକୌଣସି ବାର୍ ଉପରେ ମାଉସ୍ ରଖିଲେ ସଠିକ୍ ଟଙ୍କା ପରିମାଣ ଦେଖାଯିବ।'
                : 'Hover any bar for exact figures. All values stored offline on your device.'}
            </span>
            <button
              type="button"
              onClick={() =>
                exportFinanceCsv(report.filteredTransactions, accounts, periodLabel)
              }
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </p>
        </section>

        {/* CHART 2: CATEGORY-WISE EXPENSE DONUT CHART (5 cols) */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              {isOr ? 'ବର୍ଗ ଅନୁଯାୟୀ ଖର୍ଚ୍ଚ ବିଶ୍ଳେଷଣ' : 'Category-Wise Expense Breakdown'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOr ? `${periodLabel} ର ମୋଟ ଖର୍ଚ୍ଚ ବିଭାଜନ` : `Where spending went in ${periodLabel}`}
            </p>
          </div>

          {report.expenseByCategory.length > 0 ? (
            <div className="space-y-5">
              {/* Donut SVG */}
              <div className="flex justify-center">
                <div className="relative w-44 h-44">
                  <svg className="w-44 h-44 -rotate-90" viewBox="0 0 160 160">
                    <circle
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth="20"
                    />
                    {donutSegments.map((seg) => {
                      const active = hoveredCategoryId === seg.categoryId;
                      return (
                        <circle
                          key={seg.categoryId}
                          cx="80"
                          cy="80"
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={active ? '24' : '20'}
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                          onMouseEnter={() => setHoveredCategoryId(seg.categoryId)}
                          onMouseLeave={() => setHoveredCategoryId(null)}
                          className="transition-[stroke-width] duration-200 cursor-pointer"
                        >
                          <title>{`${seg.labelEn}: ${formatRupees(seg.amount)} (${seg.percent}%)`}</title>
                        </circle>
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                    <span className="text-[11px] font-medium text-slate-500">
                      {isOr ? 'ମୋଟ ଖର୍ଚ୍ଚ' : 'Total Spent'}
                    </span>
                    <span className="text-lg font-bold text-slate-950 font-mono-tabular leading-tight mt-0.5">
                      {formatRupees(report.totalExpense)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Clean Tabular Breakdown List */}
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {report.expenseByCategory.map((cat) => (
                  <div
                    key={cat.categoryId}
                    onMouseEnter={() => setHoveredCategoryId(cat.categoryId)}
                    onMouseLeave={() => setHoveredCategoryId(null)}
                    className={`py-2 flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors ${
                      hoveredCategoryId === cat.categoryId ? 'bg-slate-50 px-2 -mx-2 rounded-lg' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-medium text-slate-800 truncate">
                        {isOr ? cat.labelOr : cat.labelEn}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono-tabular shrink-0">
                      <span className="font-bold text-slate-950">{formatRupees(cat.amount)}</span>
                      <span className="text-xs text-slate-500 w-9 text-right">{cat.percent}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              {isOr
                ? 'ଏହି ଅବଧିରେ କୌଣସି ଖର୍ଚ୍ଚ ଲେଖାଯାଇ ନାହିଁ।'
                : 'No expenses logged in this period yet.'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
