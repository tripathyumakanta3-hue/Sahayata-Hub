import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Pencil,
  RotateCcw,
  Save,
  ShieldAlert,
  Target,
  TrendingDown,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  computeMonthlyBudgetStatus,
  DEFAULT_BUDGET_CONFIG,
  formatRupees,
  getCategoryMeta,
  getCurrentYearMonth,
  type BudgetZone,
  type FinanceBudgetConfig,
  type FinanceCategoryId,
  type FinanceTransaction,
} from '../../utils/financeEngine';

interface BudgetPlannerPanelProps {
  lang: Language;
  transactions: FinanceTransaction[];
  budgetConfig: FinanceBudgetConfig;
  onUpdateBudgetConfig: (next: FinanceBudgetConfig) => void;
  onLogExpense?: () => void;
}

function getZoneStyles(zone: BudgetZone): {
  barClass: string;
  textClass: string;
  labelEn: string;
  labelOr: string;
} {
  if (zone === 'over') {
    return {
      barClass: 'bg-red-600',
      textClass: 'text-red-700',
      labelEn: 'Over Budget',
      labelOr: 'ବଜେଟ୍ ଅତିକ୍ରମ',
    };
  }
  if (zone === 'warning') {
    return {
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      labelEn: 'Warning — Nearing Limit',
      labelOr: 'ସତର୍କତା — ସୀମା ନିକଟରେ',
    };
  }
  return {
    barClass: 'bg-emerald-700',
    textClass: 'text-emerald-800',
    labelEn: 'Safe Spending Zone',
    labelOr: 'ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ସୀମା',
  };
}

export function BudgetPlannerPanel({
  lang,
  transactions,
  budgetConfig,
  onUpdateBudgetConfig,
  onLogExpense,
}: BudgetPlannerPanelProps) {
  const isOr = lang === 'or';
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>(() => getCurrentYearMonth());

  // Inline edit state for Overall Budget & Savings Goal
  const [editingOverall, setEditingOverall] = useState(false);
  const [overallLimitInput, setOverallLimitInput] = useState(String(budgetConfig.overallMonthlyLimit));
  const [savingsGoalInput, setSavingsGoalInput] = useState(String(budgetConfig.monthlySavingsGoal));

  // Inline edit state for Category Budgets
  const [editingCategories, setEditingCategories] = useState(false);
  const [draftCategoryLimits, setDraftCategoryLimits] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const budgetStatus = useMemo(
    () => computeMonthlyBudgetStatus(transactions, budgetConfig, selectedYearMonth),
    [transactions, budgetConfig, selectedYearMonth]
  );

  const periodLabel = useMemo(() => {
    const [y, m] = selectedYearMonth.split('-').map(Number);
    const d = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
    return d.toLocaleDateString(isOr ? 'or-IN' : 'en-IN', { month: 'long', year: 'numeric' });
  }, [selectedYearMonth, isOr]);

  const overallStyle = getZoneStyles(budgetStatus.overallZone);

  const openOverallEditor = () => {
    setOverallLimitInput(String(budgetConfig.overallMonthlyLimit));
    setSavingsGoalInput(String(budgetConfig.monthlySavingsGoal));
    setEditingOverall(true);
    setSavedNotice(null);
  };

  const handleSaveOverall = (e: React.FormEvent) => {
    e.preventDefault();
    const nextCap = Math.max(500, Math.round(Number(overallLimitInput) || budgetConfig.overallMonthlyLimit));
    const nextGoal = Math.max(0, Math.round(Number(savingsGoalInput) || 0));
    onUpdateBudgetConfig({
      ...budgetConfig,
      overallMonthlyLimit: nextCap,
      monthlySavingsGoal: nextGoal,
    });
    setEditingOverall(false);
    setSavedNotice(
      isOr
        ? 'ମାସିକ ବଜେଟ୍ ଓ ସଞ୍ଚୟ ଲକ୍ଷ୍ୟ ସେଭ୍ ହୋଇଛି।'
        : 'Monthly budget cap and savings goal saved offline.'
    );
  };

  const openCategoriesEditor = () => {
    const draft: Record<string, string> = {};
    for (const row of budgetStatus.categoryProgress) {
      draft[row.categoryId] = String(row.limit);
    }
    setDraftCategoryLimits(draft);
    setEditingCategories(true);
    setSavedNotice(null);
  };

  const handleSaveCategories = (e: React.FormEvent) => {
    e.preventDefault();
    const nextLimits: Record<string, number> = { ...budgetConfig.categoryLimits };
    for (const [catId, rawVal] of Object.entries(draftCategoryLimits)) {
      const parsed = Math.max(0, Math.round(Number(rawVal) || 0));
      nextLimits[catId] = parsed;
    }
    onUpdateBudgetConfig({
      ...budgetConfig,
      categoryLimits: nextLimits,
    });
    setEditingCategories(false);
    setSavedNotice(
      isOr
        ? 'ବର୍ଗ-ଭିତ୍ତିକ ମାସିକ ବଜେଟ୍ ସୀମା ଅପଡେଟ୍ ହୋଇଛି।'
        : 'Category-wise monthly budget limits updated.'
    );
  };

  const handleQuickCategoryLimitChange = (catId: FinanceCategoryId, nextLimit: number) => {
    onUpdateBudgetConfig({
      ...budgetConfig,
      categoryLimits: {
        ...budgetConfig.categoryLimits,
        [catId]: Math.max(0, Math.round(nextLimit)),
      },
    });
  };

  const handleResetDefaultBudgets = () => {
    onUpdateBudgetConfig(DEFAULT_BUDGET_CONFIG);
    setEditingOverall(false);
    setEditingCategories(false);
    setSavedNotice(
      isOr
        ? 'ଡିଫଲ୍ଟ ମାସିକ ବଜେଟ୍ ସୀମା ପୁନଃସ୍ଥାପିତ ହୋଇଛି।'
        : 'Default monthly budget limits restored.'
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. OVERALL MONTHLY BUDGET CAP & SAFE-TO-SPEND HEADER CARD */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              {isOr ? 'ସ୍ମାର୍ଟ ବଜେଟ୍ ଓ ଖର୍ଚ୍ଚ ନିୟନ୍ତ୍ରଣ' : 'Smart Budget Planner & Expense Control'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              <span>{periodLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {isOr ? '୧୦୦% ଅଫଲାଇନ୍ — କୌଣସି AI କୋଟା ବ୍ୟବହାର ହୁଏ ନାହିଁ' : '100% offline local calculation'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              type="month"
              value={selectedYearMonth}
              onChange={(e) => e.target.value && setSelectedYearMonth(e.target.value)}
              aria-label={isOr ? 'ବଜେଟ୍ ମାସ ବାଛନ୍ତୁ' : 'Select budget month'}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular font-semibold text-slate-900 min-h-[42px]"
            />

            <button
              type="button"
              onClick={openOverallEditor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Pencil className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ବଜେଟ୍ ଓ ଲକ୍ଷ୍ୟ ବଦଳାନ୍ତୁ' : 'Edit Cap & Goal'}</span>
            </button>

            {onLogExpense && (
              <button
                type="button"
                onClick={onLogExpense}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                <span>{isOr ? '+ ଖର୍ଚ୍ଚ ଯୋଡ଼ନ୍ତୁ' : '+ Log Expense'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Overall Budget Cap & Savings Goal Editor */}
        {editingOverall && (
          <form
            onSubmit={handleSaveOverall}
            className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950">
                {isOr
                  ? 'ମୋଟ ମାସିକ ବଜେଟ୍ ସୀମା ଓ ସଞ୍ଚୟ ଲକ୍ଷ୍ୟ ସେଟ୍ କରନ୍ତୁ'
                  : 'Set Overall Monthly Budget Cap & Savings Goal'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOverall(false)}
                aria-label="Close budget cap editor"
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ମୋଟ ମାସିକ ଖର୍ଚ୍ଚ ସୀମା (₹)' : 'Overall Monthly Budget Cap (₹)'}
                </label>
                <input
                  type="number"
                  min="500"
                  step="100"
                  required
                  value={overallLimitInput}
                  onChange={(e) => setOverallLimitInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular font-bold text-slate-950 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ମାସିକ ସଞ୍ଚୟ ଲକ୍ଷ୍ୟ (₹)' : 'Monthly Savings Goal (₹)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  required
                  value={savingsGoalInput}
                  onChange={(e) => setSavingsGoalInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular font-bold text-slate-950 min-h-[42px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOverall(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[38px]"
              >
                {isOr ? 'ବାତିଲ୍' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[38px]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Save Budget'}</span>
              </button>
            </div>
          </form>
        )}

        {savedNotice && (
          <p className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            {savedNotice}
          </p>
        )}

        {/* 4-COLUMN BUDGET KPI STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {/* KPI 1: Overall Monthly Spent vs Cap */}
          <div className="pt-2 sm:pt-0 sm:pr-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ମାସିକ ବଜେଟ୍ ସ୍ଥିତି' : 'Overall Monthly Budget'}
            </p>
            <div className="flex items-baseline gap-1.5 font-mono-tabular">
              <span className="text-2xl font-bold text-slate-950">
                {formatRupees(budgetStatus.overallSpent)}
              </span>
              <span className="text-xs text-slate-500">
                / {formatRupees(budgetStatus.overallLimit)}
              </span>
            </div>
            <p className={`text-xs font-bold flex items-center gap-1 ${overallStyle.textClass}`}>
              {budgetStatus.overallZone === 'over' ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              ) : budgetStatus.overallZone === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {budgetStatus.overallZone === 'over'
                  ? isOr
                    ? `${budgetStatus.overallPct}% · ଅଧିକ ${formatRupees(budgetStatus.overallExceededBy)}`
                    : `${budgetStatus.overallPct}% · Exceeded by ${formatRupees(budgetStatus.overallExceededBy)}`
                  : `${budgetStatus.overallPct}% · ${isOr ? overallStyle.labelOr : overallStyle.labelEn}`}
              </span>
            </p>
          </div>

          {/* KPI 2: Remaining Safe-to-Spend Today */}
          <div className="pt-3 sm:pt-0 sm:px-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <CalendarClock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ଆଜି ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ସୀମା' : 'Safe-to-Spend Today'}</span>
            </p>
            <p
              className={`text-2xl font-bold font-mono-tabular ${
                budgetStatus.safeToSpendToday === 0 ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {formatRupees(budgetStatus.safeToSpendToday)}
              <span className="text-xs font-semibold text-slate-500 ml-1">
                {isOr ? '/ ଦିନ' : '/ day'}
              </span>
            </p>
            <p className="text-xs text-slate-500 font-mono-tabular">
              {formatRupees(budgetStatus.overallRemaining)} ÷ {budgetStatus.daysLeftInMonth}{' '}
              {isOr ? 'ଦିନ ବାକି' : 'days left'}
            </p>
          </div>

          {/* KPI 3: Unwanted / Discretionary Spend */}
          <div className="pt-3 sm:pt-0 sm:px-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>{isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want) ଖର୍ଚ୍ଚ' : 'Discretionary (Want) Spend'}</span>
            </p>
            <div className="flex items-baseline gap-2 font-mono-tabular">
              <span className="text-2xl font-bold text-slate-950">
                {formatRupees(budgetStatus.wantSpent)}
              </span>
              <span
                className={`text-xs font-bold ${
                  budgetStatus.wantPct > 30
                    ? 'text-red-700'
                    : budgetStatus.wantPct > 20
                    ? 'text-amber-700'
                    : 'text-emerald-800'
                }`}
              >
                {budgetStatus.wantPct}% {isOr ? 'ଖର୍ଚ୍ଚର' : 'of spend'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {isOr
                ? `ଅତ୍ୟାବଶ୍ୟକ (Need): ${formatRupees(budgetStatus.needSpent)} (${budgetStatus.needPct}%)`
                : `Essential (Need): ${formatRupees(budgetStatus.needSpent)} (${budgetStatus.needPct}%)`}
            </p>
          </div>

          {/* KPI 4: Monthly Savings Goal */}
          <div className="pt-3 sm:pt-0 sm:pl-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <Target className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>{isOr ? 'ମାସିକ ସଞ୍ଚୟ ଲକ୍ଷ୍ୟ' : 'Monthly Savings Goal'}</span>
            </p>
            <div className="flex items-baseline gap-1.5 font-mono-tabular">
              <span className="text-2xl font-bold text-sky-800">
                {formatRupees(budgetStatus.actualMonthlySavings)}
              </span>
              <span className="text-xs text-slate-500">
                / {formatRupees(budgetStatus.monthlySavingsGoal)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-700 transition-[width] duration-300"
                  style={{ width: `${budgetStatus.savingsGoalPct}%` }}
                />
              </div>
              <span className="text-xs font-bold text-slate-700 font-mono-tabular">
                {budgetStatus.savingsGoalPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Overall Monthly Budget Progress Bar */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              {isOr ? 'ମୋଟ ମାସିକ ଖର୍ଚ୍ଚ ପ୍ରଗତି' : 'Overall Monthly Spend Progress'}
            </span>
            <span className="font-mono-tabular font-semibold text-slate-700">
              {isOr ? 'ଖର୍ଚ୍ଚ' : 'Spent'} {formatRupees(budgetStatus.overallSpent)} /{' '}
              {isOr ? 'ବଜେଟ୍' : 'Budget'} {formatRupees(budgetStatus.overallLimit)} (
              {budgetStatus.overallPct}%)
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${overallStyle.barClass}`}
              style={{ width: `${budgetStatus.overallBarPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* 2. TWO-COLUMN MAIN AREA: CATEGORY BUDGET BARS (7 cols) + UNWANTED EXPENSE CONTROL (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (7 cols): CATEGORY-WISE MONTHLY BUDGET LIMITS & PROGRESS BARS */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-950">
                {isOr ? 'ବର୍ଗ-ଭିତ୍ତିକ ମାସିକ ବଜେଟ୍ ସୀମା' : 'Category-Wise Monthly Budget Limits'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ସବୁଜ (<75% ସୁରକ୍ଷିତ) · ହଳଦିଆ (75–99% ସତର୍କତା) · ଲାଲ୍ (≥100% ଅତିକ୍ରମ)'
                  : 'Green (<75% Safe) · Amber (75–99% Warning) · Red (≥100% Over Budget)'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!editingCategories ? (
                <button
                  type="button"
                  onClick={openCategoriesEditor}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[36px]"
                >
                  <Pencil className="w-3.5 h-3.5 text-emerald-800" />
                  <span>{isOr ? 'ସବୁ ସୀମା ସମ୍ପାଦନା' : 'Edit All Limits'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingCategories(false)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer min-h-[36px]"
                >
                  {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                </button>
              )}

              <button
                type="button"
                onClick={handleResetDefaultBudgets}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-800 cursor-pointer px-2 py-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଡିଫଲ୍ଟ' : 'Defaults'}</span>
              </button>
            </div>
          </div>

          {editingCategories ? (
            <form onSubmit={handleSaveCategories} className="space-y-3.5">
              <div className="divide-y divide-slate-100">
                {budgetStatus.categoryProgress.map((cat) => (
                  <div
                    key={cat.categoryId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-950">
                          {isOr ? cat.labelOr : cat.labelEn}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          {isOr ? 'ବର୍ତ୍ତମାନ ଖର୍ଚ୍ଚ:' : 'Spent this month:'} {formatRupees(cat.spent)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:w-44">
                      <span className="text-xs font-semibold text-slate-500">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={draftCategoryLimits[cat.categoryId] ?? String(cat.limit)}
                        onChange={(e) =>
                          setDraftCategoryLimits((prev) => ({
                            ...prev,
                            [cat.categoryId]: e.target.value,
                          }))
                        }
                        aria-label={`Monthly budget cap for ${cat.labelEn}`}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-bold text-slate-950 min-h-[40px]"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingCategories(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                >
                  {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[40px]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ସବୁ ସୀମା ସେଭ୍ କରନ୍ତୁ' : 'Save All Category Limits'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="divide-y divide-slate-100">
              {budgetStatus.categoryProgress.map((cat) => {
                const style = getZoneStyles(cat.zone);
                return (
                  <div key={cat.categoryId} className="py-4 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <h4 className="text-sm font-bold text-slate-950 truncate">
                          {isOr ? cat.labelOr : cat.labelEn}
                        </h4>
                      </div>

                      <div className="flex items-center gap-2 font-mono-tabular text-xs sm:text-sm">
                        <span className="font-bold text-slate-950">
                          {isOr ? 'ଖର୍ଚ୍ଚ' : 'Spent'} {formatRupees(cat.spent)}
                        </span>
                        <span className="text-slate-400">/</span>
                        <span className="text-slate-600">
                          {isOr ? 'ବଜେଟ୍' : 'Budget'} {formatRupees(cat.limit)}
                        </span>
                        <span className={`font-bold ${style.textClass} w-11 text-right`}>
                          {cat.pct}%
                        </span>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div
                      className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={cat.pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${cat.labelEn} monthly budget usage`}
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${style.barClass}`}
                        style={{ width: `${cat.barPct}%` }}
                      />
                    </div>

                    {/* Explicit Status & Remaining / Overspent Text + Quick Stepper */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className={`flex items-center gap-1.5 font-semibold ${style.textClass}`}>
                        {cat.zone === 'over' ? (
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        ) : cat.zone === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {cat.zone === 'over' ? (
                          <span className="font-mono-tabular">
                            {isOr
                              ? `ବଜେଟ୍ ଅତିକ୍ରମ — ${formatRupees(cat.exceededBy)} ଅଧିକ ଖର୍ଚ୍ଚ`
                              : `Over-budget alert — Exceeded by ${formatRupees(cat.exceededBy)}`}
                          </span>
                        ) : cat.zone === 'warning' ? (
                          <span className="font-mono-tabular">
                            {isOr
                              ? `ସତର୍କତା — ସୀମା ନିକଟରେ (${formatRupees(cat.remaining)} ବାକି)`
                              : `Warning — nearing monthly limit (${formatRupees(cat.remaining)} left)`}
                          </span>
                        ) : (
                          <span className="font-mono-tabular">
                            {isOr
                              ? `ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ସୀମା (${formatRupees(cat.remaining)} ବାକି)`
                              : `Safe spending zone (${formatRupees(cat.remaining)} left)`}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickCategoryLimitChange(cat.categoryId, Math.max(0, cat.limit - 500))
                          }
                          aria-label={`Decrease ${cat.labelEn} budget by ₹500`}
                          className="px-2 py-0.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 font-mono-tabular font-semibold cursor-pointer"
                        >
                          -500
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickCategoryLimitChange(cat.categoryId, cat.limit + 500)}
                          aria-label={`Increase ${cat.labelEn} budget by ₹500`}
                          className="px-2 py-0.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 font-mono-tabular font-semibold cursor-pointer"
                        >
                          +500
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT (5 cols): UNWANTED EXPENSE CONTROL — NEED VS WANT BREAKDOWN & CUT LIST */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-200 pb-4 space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-slate-950">
              {isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ ଖର୍ଚ୍ଚ ନିୟନ୍ତ୍ରଣ' : 'Unwanted Expense Control'}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ଅତ୍ୟାବଶ୍ୟକ (Need) ବନାମ ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want) ମାସିକ ବିଶ୍ଳେଷଣ'
                : 'Essential (Need) vs. Discretionary (Want) monthly breakdown'}
            </p>
          </div>

          {/* Need vs. Want Dual-Segment Breakdown Bar */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-800 font-mono-tabular">
                {isOr ? 'ଅତ୍ୟାବଶ୍ୟକ (Need)' : 'Essential (Need)'}: {budgetStatus.needPct}%
              </span>
              <span className="text-amber-700 font-mono-tabular">
                {isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want)' : 'Discretionary (Want)'}: {budgetStatus.wantPct}%
              </span>
            </div>

            <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
              {budgetStatus.overallSpent > 0 ? (
                <>
                  <div
                    className="h-full bg-emerald-700 transition-[width] duration-300"
                    style={{ width: `${budgetStatus.needPct}%` }}
                    title={`Essential (Need): ${formatRupees(budgetStatus.needSpent)} (${budgetStatus.needPct}%)`}
                  />
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-300"
                    style={{ width: `${budgetStatus.wantPct}%` }}
                    title={`Discretionary (Want): ${formatRupees(budgetStatus.wantSpent)} (${budgetStatus.wantPct}%)`}
                  />
                </>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isOr ? 'ଅତ୍ୟାବଶ୍ୟକ ଖର୍ଚ୍ଚ' : 'Essential Spend'}
                </p>
                <p className="text-lg font-bold text-emerald-800 font-mono-tabular">
                  {formatRupees(budgetStatus.needSpent)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want)' : 'Discretionary Spend'}
                </p>
                <p className="text-lg font-bold text-amber-700 font-mono-tabular">
                  {formatRupees(budgetStatus.wantSpent)}
                </p>
              </div>
            </div>
          </div>

          {/* Remaining Safe-to-Spend Today Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {isOr ? 'ଦୈନିକ ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ ହିସାବ' : 'Daily Safe-to-Spend Formula'}
              </span>
              <span className="text-sm font-extrabold text-emerald-800 font-mono-tabular">
                {formatRupees(budgetStatus.safeToSpendToday)} / {isOr ? 'ଦିନ' : 'day'}
              </span>
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular">
              {isOr
                ? `ବାକି ମାସିକ ବଜେଟ୍ (${formatRupees(budgetStatus.overallRemaining)}) ÷ ${budgetStatus.daysLeftInMonth} ଦିନ ବାକି = ${formatRupees(budgetStatus.safeToSpendToday)}/ଦିନ`
                : `Remaining Budget (${formatRupees(budgetStatus.overallRemaining)}) ÷ ${budgetStatus.daysLeftInMonth} days left = ${formatRupees(budgetStatus.safeToSpendToday)}/day`}
            </p>
          </div>

          {/* Discretionary (Want) Entries To Review / Trim */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-800">
                {isOr
                  ? 'ଏହି ମାସର ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want) ତାଲିକା'
                  : 'This Month’s Discretionary (Want) Expenses'}
              </h4>
              <span className="text-xs font-mono-tabular text-slate-500">
                {budgetStatus.wantTransactions.length} {isOr ? 'ଟି' : 'items'}
              </span>
            </div>

            {budgetStatus.wantTransactions.length > 0 ? (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {budgetStatus.wantTransactions.slice(0, 5).map((tx) => {
                  const cat = getCategoryMeta(tx.category);
                  return (
                    <div
                      key={tx.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {tx.note || (isOr ? cat.labelOr : cat.labelEn)}
                        </p>
                        <p className="text-slate-500 font-mono-tabular">
                          {tx.date} · {isOr ? cat.labelOr : cat.labelEn}
                        </p>
                      </div>
                      <span className="font-bold text-amber-800 font-mono-tabular shrink-0">
                        {formatRupees(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
                {isOr
                  ? 'ଏହି ମାସରେ କୌଣସି ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want) ଖର୍ଚ୍ଚ ନାହିଁ — ବହୁତ ଭଲ!'
                  : 'Zero discretionary (Want) expenses logged this month — great discipline!'}
              </p>
            )}

            {budgetStatus.wantSpent > 0 && (
              <p className="text-xs text-slate-600 pt-1">
                {budgetStatus.wantPct > 25
                  ? isOr
                    ? `ପରାମର୍ଶ: ଅଣ-ଅତ୍ୟାବଶ୍ୟକ ଖର୍ଚ୍ଚ ${budgetStatus.wantPct}% ହୋଇଛି। ଏହାକୁ ଅଧା କମାଇଲେ ମାସିକ ${formatRupees(
                        Math.round(budgetStatus.wantSpent / 2)
                      )} ଅଧିକ ସଞ୍ଚୟ ହୋଇପାରିବ।`
                    : `Tip: Discretionary spend is ${budgetStatus.wantPct}% of your expenses. Cutting half could add ${formatRupees(
                        Math.round(budgetStatus.wantSpent / 2)
                      )} to your savings goal.`
                  : isOr
                  ? `ଭଲ ନିୟନ୍ତ୍ରଣ: ଅଣ-ଅତ୍ୟାବଶ୍ୟକ ଖର୍ଚ୍ଚ ${budgetStatus.wantPct}% ଭିତରେ ସୀମିତ ଅଛି (ଆଦର୍ଶ ସୀମା ≤ 25%)।`
                  : `Healthy balance: Discretionary spend is at ${budgetStatus.wantPct}% (recommended target ≤ 25%).`}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
