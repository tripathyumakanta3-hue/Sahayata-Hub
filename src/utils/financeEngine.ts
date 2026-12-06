import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Language } from '../types';

export type AccountKind = 'cash' | 'bank' | 'upi' | 'savings';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type ExpensePriority = 'need' | 'want';

export type FinanceCategoryId =
  | 'salary'
  | 'farming'
  | 'tuition'
  | 'groceries'
  | 'education'
  | 'bills'
  | 'medical'
  | 'transport'
  | 'shopping'
  | 'misc'
  | 'savings';

export interface FinanceAccount {
  id: string;
  name: string;
  nameOr?: string;
  kind: AccountKind;
  openingBalance: number;
  isDefault?: boolean;
}

export interface FinanceTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  accountId: string;
  toAccountId?: string; // Used when type === 'transfer'
  category: FinanceCategoryId;
  priority?: ExpensePriority; // Used when type === 'expense'
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

export interface FinanceCategoryMeta {
  id: FinanceCategoryId;
  labelEn: string;
  labelOr: string;
  color: string;
  defaultTypes: TransactionType[];
  isBudgetableExpense?: boolean;
  defaultPriority?: ExpensePriority;
}

export const FINANCE_CATEGORIES: FinanceCategoryMeta[] = [
  {
    id: 'salary',
    labelEn: 'Salary / Wages',
    labelOr: 'ଦରମା / ମଜୁରୀ',
    color: '#047857',
    defaultTypes: ['income'],
  },
  {
    id: 'farming',
    labelEn: 'Farming / Crop Sale',
    labelOr: 'ଚାଷ / ଫସଲ ବିକ୍ରି',
    color: '#15803d',
    defaultTypes: ['income'],
  },
  {
    id: 'tuition',
    labelEn: 'Tuition',
    labelOr: 'ଟ୍ୟୁସନ୍',
    color: '#0f766e',
    defaultTypes: ['income', 'expense'],
    defaultPriority: 'need',
  },
  {
    id: 'groceries',
    labelEn: 'Groceries',
    labelOr: 'ରାସନ୍ ଓ ପରିବା',
    color: '#d97706',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'need',
  },
  {
    id: 'bills',
    labelEn: 'Electricity / Bills',
    labelOr: 'ବିଦ୍ୟୁତ୍ ଓ ବିଲ୍',
    color: '#dc2626',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'need',
  },
  {
    id: 'transport',
    labelEn: 'Transport',
    labelOr: 'ଯାତାୟାତ / ପେଟ୍ରୋଲ୍',
    color: '#7c3aed',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'need',
  },
  {
    id: 'education',
    labelEn: 'School / Education',
    labelOr: 'ବିଦ୍ୟାଳୟ / ଶିକ୍ଷା',
    color: '#2563eb',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'need',
  },
  {
    id: 'medical',
    labelEn: 'Medical',
    labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ / ଔଷଧ',
    color: '#e11d48',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'need',
  },
  {
    id: 'shopping',
    labelEn: 'Shopping / Entertainment',
    labelOr: 'ସପିଂ / ମନୋରଞ୍ଜନ',
    color: '#c026d3',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'want',
  },
  {
    id: 'misc',
    labelEn: 'Miscellaneous',
    labelOr: 'ଅନ୍ୟାନ୍ୟ ଖର୍ଚ୍ଚ',
    color: '#64748b',
    defaultTypes: ['expense'],
    isBudgetableExpense: true,
    defaultPriority: 'want',
  },
  {
    id: 'savings',
    labelEn: 'Household Savings',
    labelOr: 'ଘରୋଇ ସଞ୍ଚୟ',
    color: '#0369a1',
    defaultTypes: ['transfer', 'income'],
  },
];

export const BUDGET_EXPENSE_CATEGORY_IDS: FinanceCategoryId[] = [
  'groceries',
  'bills',
  'transport',
  'education',
  'medical',
  'shopping',
  'misc',
];

export function getCategoryMeta(id: FinanceCategoryId): FinanceCategoryMeta {
  return FINANCE_CATEGORIES.find((c) => c.id === id) || FINANCE_CATEGORIES[3];
}

export function getDefaultPriorityForCategory(category: FinanceCategoryId): ExpensePriority {
  return getCategoryMeta(category).defaultPriority ?? 'need';
}

export function getTransactionPriority(tx: FinanceTransaction): ExpensePriority {
  if (tx.priority === 'need' || tx.priority === 'want') return tx.priority;
  return getDefaultPriorityForCategory(tx.category);
}

export const ACCOUNT_KIND_LABELS: Record<AccountKind, { en: string; or: string }> = {
  cash: { en: 'Cash', or: 'ନଗଦ' },
  bank: { en: 'Bank Savings', or: 'ବ୍ୟାଙ୍କ ଖାତା' },
  upi: { en: 'UPI / Wallet', or: 'UPI / ୱାଲେଟ୍' },
  savings: { en: 'Savings / RD / Fund', or: 'ସଞ୍ଚୟ / RD ପାଣ୍ଠି' },
};

export interface FinanceBudgetConfig {
  overallMonthlyLimit: number;
  monthlySavingsGoal: number;
  categoryLimits: Record<string, number>;
}

export const DEFAULT_BUDGET_CONFIG: FinanceBudgetConfig = {
  overallMonthlyLimit: 20000,
  monthlySavingsGoal: 15000,
  categoryLimits: {
    groceries: 5000, // Demo spent ₹4,250 -> 85% (Amber Warning)
    bills: 2500, // Demo spent ₹1,740 -> 70% (Green Safe)
    transport: 2500, // Demo spent ₹1,620 -> 65% (Green Safe)
    education: 4500, // Demo spent ₹2,800 -> 62% (Green Safe)
    medical: 2500, // Demo spent ₹1,350 -> 54% (Green Safe)
    shopping: 2000, // Demo spent ₹1,750 -> 88% (Amber Warning — 1 small entry triggers 100% Red)
    misc: 1500, // Demo spent ₹650 -> 43% (Green Safe)
  },
};

const STORAGE_ACCOUNTS_KEY = 'sahayata_hub_finance_accounts_v1';
const STORAGE_TRANSACTIONS_KEY = 'sahayata_hub_finance_txns_v1';
const STORAGE_BUDGET_KEY = 'sahayata_hub_finance_budget_v1';

export function getTodayDateIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isoDateOffset(monthOffset: number, dayOfMonth: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(dayOfMonth, monthOffset === 0 ? Math.min(now.getDate(), maxDay) : maxDay);
  const finalDate = new Date(target.getFullYear(), target.getMonth(), Math.max(1, clampedDay));
  return `${finalDate.getFullYear()}-${String(finalDate.getMonth() + 1).padStart(2, '0')}-${String(
    finalDate.getDate()
  ).padStart(2, '0')}`;
}

export const DEFAULT_FINANCE_ACCOUNTS: FinanceAccount[] = [
  {
    id: 'acc-cash',
    name: 'Cash in Hand',
    nameOr: 'ହାତରେ ନଗଦ ଟଙ୍କା',
    kind: 'cash',
    openingBalance: 4500,
    isDefault: true,
  },
  {
    id: 'acc-bank',
    name: 'Bank Account (Savings)',
    nameOr: 'ବ୍ୟାଙ୍କ ସଞ୍ଚୟ ଖାତା',
    kind: 'bank',
    openingBalance: 32000,
    isDefault: true,
  },
  {
    id: 'acc-upi',
    name: 'UPI / Digital Wallet',
    nameOr: 'UPI / ଡିଜିଟାଲ୍ ୱାଲେଟ୍',
    kind: 'upi',
    openingBalance: 3200,
    isDefault: true,
  },
  {
    id: 'acc-savings',
    name: 'Savings / RD / Investment Fund',
    nameOr: 'ସଞ୍ଚୟ / RD / ନିବେଶ ପାଣ୍ଠି',
    kind: 'savings',
    openingBalance: 45000,
    isDefault: true,
  },
];

export function buildDemoTransactions(): FinanceTransaction[] {
  const nowIso = new Date().toISOString();
  return [
    // Current Month (11 realistic entries including Essential & Discretionary items)
    {
      id: 'demo-tx-1',
      type: 'income',
      amount: 36500,
      accountId: 'acc-bank',
      category: 'salary',
      date: isoDateOffset(0, 1),
      note: 'Monthly salary credit',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-2',
      type: 'income',
      amount: 14200,
      accountId: 'acc-cash',
      category: 'farming',
      date: isoDateOffset(0, 4),
      note: 'Kharif paddy & green gram mandi sale',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-3',
      type: 'income',
      amount: 6500,
      accountId: 'acc-upi',
      category: 'tuition',
      date: isoDateOffset(0, 6),
      note: 'Evening Class 9–10 math tuition batch',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-4',
      type: 'transfer',
      amount: 10000,
      accountId: 'acc-bank',
      toAccountId: 'acc-savings',
      category: 'savings',
      date: isoDateOffset(0, 7),
      note: 'Monthly Post Office RD & emergency reserve',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-5',
      type: 'expense',
      amount: 4250,
      accountId: 'acc-upi',
      category: 'groceries',
      priority: 'need',
      date: isoDateOffset(0, 9),
      note: 'Monthly ration, pulses, mustard oil & vegetables',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-6',
      type: 'expense',
      amount: 2800,
      accountId: 'acc-bank',
      category: 'education',
      priority: 'need',
      date: isoDateOffset(0, 12),
      note: 'Children school fees & science notebooks',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-7',
      type: 'expense',
      amount: 1740,
      accountId: 'acc-upi',
      category: 'bills',
      priority: 'need',
      date: isoDateOffset(0, 15),
      note: 'TPCODL electricity bill & mobile recharge',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-8',
      type: 'expense',
      amount: 1350,
      accountId: 'acc-cash',
      category: 'medical',
      priority: 'need',
      date: isoDateOffset(0, 18),
      note: 'Parents BP medicine & clinic checkup',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-9',
      type: 'expense',
      amount: 1620,
      accountId: 'acc-cash',
      category: 'transport',
      priority: 'need',
      date: isoDateOffset(0, 21),
      note: 'Two-wheeler petrol & town bus fare',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-14',
      type: 'expense',
      amount: 1750,
      accountId: 'acc-upi',
      category: 'shopping',
      priority: 'want',
      date: isoDateOffset(0, 22),
      note: 'Online festive shopping & weekend family snacks',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-15',
      type: 'expense',
      amount: 650,
      accountId: 'acc-cash',
      category: 'misc',
      priority: 'want',
      date: isoDateOffset(0, 24),
      note: 'Evening snacks, tea & impulse purchases',
      createdAt: nowIso,
    },
    // Previous Month (4 realistic entries for Month-over-Month & Yearly charts)
    {
      id: 'demo-tx-10',
      type: 'income',
      amount: 36500,
      accountId: 'acc-bank',
      category: 'salary',
      date: isoDateOffset(-1, 2),
      note: 'Previous month salary credit',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-11',
      type: 'income',
      amount: 9800,
      accountId: 'acc-cash',
      category: 'farming',
      date: isoDateOffset(-1, 10),
      note: 'Seasonal vegetable & pulse harvest sale',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-12',
      type: 'expense',
      amount: 5400,
      accountId: 'acc-upi',
      category: 'groceries',
      priority: 'need',
      date: isoDateOffset(-1, 14),
      note: 'Household groceries & festival essentials',
      createdAt: nowIso,
    },
    {
      id: 'demo-tx-13',
      type: 'transfer',
      amount: 8500,
      accountId: 'acc-bank',
      toAccountId: 'acc-savings',
      category: 'savings',
      date: isoDateOffset(-1, 18),
      note: 'Monthly RD deposit & family savings',
      createdAt: nowIso,
    },
  ];
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFinanceAccounts(): FinanceAccount[] {
  const saved = safeReadJson<FinanceAccount[] | null>(STORAGE_ACCOUNTS_KEY, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return DEFAULT_FINANCE_ACCOUNTS;
}

export function saveFinanceAccounts(accounts: FinanceAccount[]): void {
  safeWriteJson(STORAGE_ACCOUNTS_KEY, accounts);
}

export function loadFinanceTransactions(): FinanceTransaction[] {
  const saved = safeReadJson<FinanceTransaction[] | null>(STORAGE_TRANSACTIONS_KEY, null);
  if (Array.isArray(saved)) {
    // Seamlessly enrich an earlier demo-only seed with the 2 discretionary demo items
    const hasInitialDemo = saved.some((t) => t.id === 'demo-tx-1');
    const hasBudgetDemoItems = saved.some((t) => t.id === 'demo-tx-14');
    if (hasInitialDemo && !hasBudgetDemoItems) {
      const freshDemo = buildDemoTransactions();
      const extraItems = freshDemo.filter((t) => t.id === 'demo-tx-14' || t.id === 'demo-tx-15');
      const merged = [...extraItems, ...saved];
      safeWriteJson(STORAGE_TRANSACTIONS_KEY, merged);
      return merged;
    }
    return saved;
  }
  const seeded = buildDemoTransactions();
  safeWriteJson(STORAGE_TRANSACTIONS_KEY, seeded);
  return seeded;
}

export function saveFinanceTransactions(txns: FinanceTransaction[]): void {
  safeWriteJson(STORAGE_TRANSACTIONS_KEY, txns);
}

export function loadBudgetConfig(): FinanceBudgetConfig {
  const saved = safeReadJson<Partial<FinanceBudgetConfig> | null>(STORAGE_BUDGET_KEY, null);
  if (!saved) {
    safeWriteJson(STORAGE_BUDGET_KEY, DEFAULT_BUDGET_CONFIG);
    return DEFAULT_BUDGET_CONFIG;
  }
  return {
    overallMonthlyLimit:
      typeof saved.overallMonthlyLimit === 'number' && saved.overallMonthlyLimit > 0
        ? saved.overallMonthlyLimit
        : DEFAULT_BUDGET_CONFIG.overallMonthlyLimit,
    monthlySavingsGoal:
      typeof saved.monthlySavingsGoal === 'number' && saved.monthlySavingsGoal >= 0
        ? saved.monthlySavingsGoal
        : DEFAULT_BUDGET_CONFIG.monthlySavingsGoal,
    categoryLimits: {
      ...DEFAULT_BUDGET_CONFIG.categoryLimits,
      ...(saved.categoryLimits || {}),
    },
  };
}

export function saveBudgetConfig(config: FinanceBudgetConfig): void {
  safeWriteJson(STORAGE_BUDGET_KEY, config);
}

export function formatRupees(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(abs);
  return `${amount < 0 ? '-' : ''}₹${formatted}`;
}

/**
 * Deterministic real-time balance calculator for every account and total net balance.
 */
export function computeAccountBalances(
  accounts: FinanceAccount[],
  transactions: FinanceTransaction[]
): {
  balanceByAccountId: Record<string, number>;
  totalNetBalance: number;
} {
  const balanceByAccountId: Record<string, number> = {};
  for (const acc of accounts) {
    balanceByAccountId[acc.id] = Number(acc.openingBalance) || 0;
  }

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;

    if (tx.type === 'income') {
      if (tx.accountId in balanceByAccountId) {
        balanceByAccountId[tx.accountId] += amt;
      }
    } else if (tx.type === 'expense') {
      if (tx.accountId in balanceByAccountId) {
        balanceByAccountId[tx.accountId] -= amt;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId in balanceByAccountId) {
        balanceByAccountId[tx.accountId] -= amt;
      }
      if (tx.toAccountId && tx.toAccountId in balanceByAccountId) {
        balanceByAccountId[tx.toAccountId] += amt;
      }
    }
  }

  const totalNetBalance = Object.values(balanceByAccountId).reduce((acc, v) => acc + v, 0);
  return { balanceByAccountId, totalNetBalance };
}

export type BudgetZone = 'safe' | 'warning' | 'over';

export interface CategoryBudgetProgress {
  categoryId: FinanceCategoryId;
  labelEn: string;
  labelOr: string;
  color: string;
  spent: number;
  limit: number;
  pct: number; // uncapped integer %
  barPct: number; // clamped 0..100 for bar width
  remaining: number;
  exceededBy: number;
  zone: BudgetZone;
}

export interface MonthlyBudgetStatus {
  yearMonth: string;
  overallLimit: number;
  overallSpent: number;
  overallPct: number;
  overallBarPct: number;
  overallRemaining: number;
  overallExceededBy: number;
  overallZone: BudgetZone;
  daysInMonth: number;
  daysLeftInMonth: number;
  safeToSpendToday: number;
  needSpent: number;
  wantSpent: number;
  needPct: number;
  wantPct: number;
  wantTransactions: FinanceTransaction[];
  monthlyIncome: number;
  actualMonthlySavings: number;
  monthlySavingsGoal: number;
  savingsGoalPct: number;
  categoryProgress: CategoryBudgetProgress[];
  warningCount: number;
  overBudgetCount: number;
}

export function getBudgetZone(pct: number): BudgetZone {
  if (pct >= 100) return 'over';
  if (pct >= 75) return 'warning';
  return 'safe';
}

export function computeMonthlyBudgetStatus(
  transactions: FinanceTransaction[],
  budgetConfig: FinanceBudgetConfig,
  yearMonth: string = getCurrentYearMonth()
): MonthlyBudgetStatus {
  const [yNum, mNum] = yearMonth.split('-').map(Number);
  const now = new Date();
  const targetYear = yNum || now.getFullYear();
  const targetMonthIndex = (mNum || now.getMonth() + 1) - 1;
  const daysInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();

  const isCurrentMonth =
    targetYear === now.getFullYear() && targetMonthIndex === now.getMonth();
  const daysLeftInMonth = isCurrentMonth
    ? Math.max(1, daysInMonth - now.getDate() + 1)
    : daysInMonth;

  let monthlyIncome = 0;
  let overallSpent = 0;
  let needSpent = 0;
  let wantSpent = 0;
  const catSpent: Record<string, number> = {};
  const wantTransactions: FinanceTransaction[] = [];

  for (const tx of transactions) {
    if (!tx.date || !tx.date.startsWith(yearMonth)) continue;
    if (tx.type === 'income') {
      monthlyIncome += tx.amount;
    } else if (tx.type === 'expense') {
      overallSpent += tx.amount;
      catSpent[tx.category] = (catSpent[tx.category] || 0) + tx.amount;
      const prio = getTransactionPriority(tx);
      if (prio === 'want') {
        wantSpent += tx.amount;
        wantTransactions.push(tx);
      } else {
        needSpent += tx.amount;
      }
    }
  }

  wantTransactions.sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date));

  const overallLimit = Math.max(1, Number(budgetConfig.overallMonthlyLimit) || 20000);
  const overallPct = Math.round((overallSpent / overallLimit) * 100);
  const overallRemaining = Math.max(0, overallLimit - overallSpent);
  const overallExceededBy = Math.max(0, overallSpent - overallLimit);
  const overallZone = getBudgetZone(overallPct);
  const safeToSpendToday = Math.max(0, Math.floor(overallRemaining / daysLeftInMonth));

  const needPct = overallSpent > 0 ? Math.round((needSpent / overallSpent) * 100) : 0;
  const wantPct = overallSpent > 0 ? Math.max(0, 100 - needPct) : 0;

  const actualMonthlySavings = Math.max(0, monthlyIncome - overallSpent);
  const monthlySavingsGoal = Math.max(0, Number(budgetConfig.monthlySavingsGoal) || 0);
  const savingsGoalPct =
    monthlySavingsGoal > 0
      ? Math.min(100, Math.round((actualMonthlySavings / monthlySavingsGoal) * 100))
      : 100;

  const categoryProgress: CategoryBudgetProgress[] = BUDGET_EXPENSE_CATEGORY_IDS.map((catId) => {
    const meta = getCategoryMeta(catId);
    const spent = catSpent[catId] || 0;
    const limit = Math.max(
      0,
      Number(budgetConfig.categoryLimits[catId] ?? DEFAULT_BUDGET_CONFIG.categoryLimits[catId] ?? 0)
    );
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
    const zone: BudgetZone = limit > 0 ? getBudgetZone(pct) : spent > 0 ? 'warning' : 'safe';
    return {
      categoryId: catId,
      labelEn: meta.labelEn,
      labelOr: meta.labelOr,
      color: meta.color,
      spent,
      limit,
      pct,
      barPct: Math.min(100, Math.max(0, pct)),
      remaining: Math.max(0, limit - spent),
      exceededBy: limit > 0 ? Math.max(0, spent - limit) : 0,
      zone,
    };
  });

  const warningCount = categoryProgress.filter((c) => c.zone === 'warning').length;
  const overBudgetCount = categoryProgress.filter((c) => c.zone === 'over').length;

  return {
    yearMonth,
    overallLimit,
    overallSpent,
    overallPct,
    overallBarPct: Math.min(100, Math.max(0, overallPct)),
    overallRemaining,
    overallExceededBy,
    overallZone,
    daysInMonth,
    daysLeftInMonth,
    safeToSpendToday,
    needSpent,
    wantSpent,
    needPct,
    wantPct,
    wantTransactions,
    monthlyIncome,
    actualMonthlySavings,
    monthlySavingsGoal,
    savingsGoalPct,
    categoryProgress,
    warningCount,
    overBudgetCount,
  };
}

export interface OverspendingAlert {
  severity: 'warning' | 'danger';
  categoryId?: FinanceCategoryId;
  pct: number;
  spent: number;
  limit: number;
  exceededBy: number;
  titleEn: string;
  titleOr: string;
  messageEn: string;
  messageOr: string;
}

/**
 * Evaluates whether a newly logged or edited expense triggers an instant >= 80% or >= 100% alert.
 */
export function evaluateOverspendingAlert(
  entry: FinanceTransaction,
  updatedTransactions: FinanceTransaction[],
  budgetConfig: FinanceBudgetConfig
): OverspendingAlert | null {
  if (entry.type !== 'expense' || !entry.date) return null;
  const entryMonth = entry.date.slice(0, 7);
  const status = computeMonthlyBudgetStatus(updatedTransactions, budgetConfig, entryMonth);

  const catRow = status.categoryProgress.find((c) => c.categoryId === entry.category);
  const isWant = getTransactionPriority(entry) === 'want';

  if (catRow && catRow.limit > 0 && catRow.pct >= 80) {
    const labelSuffixEn = isWant ? ' (Discretionary)' : '';
    const labelSuffixOr = isWant ? ' (ଅଣ-ଅତ୍ୟାବଶ୍ୟକ)' : '';

    if (catRow.pct >= 100) {
      return {
        severity: 'danger',
        categoryId: catRow.categoryId,
        pct: catRow.pct,
        spent: catRow.spent,
        limit: catRow.limit,
        exceededBy: catRow.exceededBy,
        titleEn: `Over-Budget Alert (${catRow.pct}% used)`,
        titleOr: `ବଜେଟ୍ ସୀମା ଅତିକ୍ରମ (${catRow.pct}% ଖର୍ଚ୍ଚ)`,
        messageEn: `Alert: Your ${catRow.labelEn}${labelSuffixEn} spending has reached ${formatRupees(
          catRow.spent
        )} (${catRow.pct}% of this month's ${formatRupees(catRow.limit)} budget — exceeded by ${formatRupees(
          catRow.exceededBy
        )}).`,
        messageOr: `ସତର୍କତା: ଆପଣଙ୍କ ${catRow.labelOr}${labelSuffixOr} ଖର୍ଚ୍ଚ ${formatRupees(
          catRow.spent
        )} ହୋଇଛି — ମାସିକ ${formatRupees(catRow.limit)} ବଜେଟ୍‌ର ${catRow.pct}% (ଅଧିକ ଖର୍ଚ୍ଚ: ${formatRupees(
          catRow.exceededBy
        )})।`,
      };
    }

    return {
      severity: 'warning',
      categoryId: catRow.categoryId,
      pct: catRow.pct,
      spent: catRow.spent,
      limit: catRow.limit,
      exceededBy: 0,
      titleEn: `Budget Warning (${catRow.pct}% used)`,
      titleOr: `ବଜେଟ୍ ସତର୍କତା (${catRow.pct}% ଖର୍ଚ୍ଚ)`,
      messageEn: `Alert: Your ${catRow.labelEn}${labelSuffixEn} spending has crossed ${catRow.pct}% of this month's ${formatRupees(
        catRow.limit
      )} budget (${formatRupees(catRow.remaining)} remaining).`,
      messageOr: `ସତର୍କତା: ଆପଣଙ୍କ ${catRow.labelOr}${labelSuffixOr} ଖର୍ଚ୍ଚ ଏହି ମାସର ${formatRupees(
        catRow.limit
      )} ବଜେଟ୍‌ର ${catRow.pct}% ଅତିକ୍ରମ କରିଛି (ବାକି: ${formatRupees(catRow.remaining)})।`,
    };
  }

  // Fallback check: Overall monthly budget crossed >= 80% or >= 100%
  if (status.overallPct >= 80) {
    if (status.overallPct >= 100) {
      return {
        severity: 'danger',
        pct: status.overallPct,
        spent: status.overallSpent,
        limit: status.overallLimit,
        exceededBy: status.overallExceededBy,
        titleEn: `Overall Monthly Budget Exceeded (${status.overallPct}%)`,
        titleOr: `ମୋଟ ମାସିକ ବଜେଟ୍ ସୀମା ଅତିକ୍ରମ (${status.overallPct}%)`,
        messageEn: `Alert: Your total monthly expenses (${formatRupees(
          status.overallSpent
        )}) exceeded your ${formatRupees(status.overallLimit)} monthly cap by ${formatRupees(
          status.overallExceededBy
        )}.`,
        messageOr: `ସତର୍କତା: ଆପଣଙ୍କ ମୋଟ ମାସିକ ଖର୍ଚ୍ଚ (${formatRupees(
          status.overallSpent
        )}) ଆପଣଙ୍କ ${formatRupees(status.overallLimit)} ବଜେଟ୍‌ଠାରୁ ${formatRupees(
          status.overallExceededBy
        )} ଅଧିକ ହୋଇଛି।`,
      };
    }

    return {
      severity: 'warning',
      pct: status.overallPct,
      spent: status.overallSpent,
      limit: status.overallLimit,
      exceededBy: 0,
      titleEn: `Overall Monthly Budget Warning (${status.overallPct}%)`,
      titleOr: `ମୋଟ ମାସିକ ବଜେଟ୍ ସତର୍କତା (${status.overallPct}%)`,
      messageEn: `Alert: You have used ${status.overallPct}% of your overall ${formatRupees(
        status.overallLimit
      )} monthly budget (${formatRupees(status.overallRemaining)} left).`,
      messageOr: `ସତର୍କତା: ଆପଣ ମୋଟ ${formatRupees(status.overallLimit)} ମାସିକ ବଜେଟ୍‌ର ${
        status.overallPct
      }% ଖର୍ଚ୍ଚ କରିଛନ୍ତି (ବାକି: ${formatRupees(status.overallRemaining)})।`,
    };
  }

  return null;
}

export interface PeriodBarPoint {
  label: string;
  income: number;
  expense: number;
  savings: number;
}

export interface CategoryBreakdownItem {
  categoryId: FinanceCategoryId;
  labelEn: string;
  labelOr: string;
  color: string;
  amount: number;
  percent: number;
}

export interface FinanceReportSummary {
  totalIncome: number;
  totalExpense: number;
  totalTransferredToSavings: number;
  netSavings: number;
  savingsRatePct: number;
  needExpense: number;
  wantExpense: number;
  needPct: number;
  wantPct: number;
  barPoints: PeriodBarPoint[];
  expenseByCategory: CategoryBreakdownItem[];
  filteredTransactions: FinanceTransaction[];
}

const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeFinanceReport(
  transactions: FinanceTransaction[],
  mode: 'monthly' | 'yearly',
  selectedYearMonth: string, // YYYY-MM
  selectedYear: number
): FinanceReportSummary {
  const filteredTransactions = transactions
    .filter((tx) => {
      if (!tx.date) return false;
      if (mode === 'monthly') {
        return tx.date.startsWith(selectedYearMonth);
      }
      return tx.date.startsWith(`${selectedYear}-`);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  let totalIncome = 0;
  let totalExpense = 0;
  let totalTransferredToSavings = 0;
  let needExpense = 0;
  let wantExpense = 0;
  const catTotals: Record<string, number> = {};

  for (const tx of filteredTransactions) {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else if (tx.type === 'expense') {
      totalExpense += tx.amount;
      catTotals[tx.category] = (catTotals[tx.category] || 0) + tx.amount;
      if (getTransactionPriority(tx) === 'want') {
        wantExpense += tx.amount;
      } else {
        needExpense += tx.amount;
      }
    } else if (tx.type === 'transfer') {
      totalTransferredToSavings += tx.amount;
    }
  }

  const netSavings = Math.max(0, totalIncome - totalExpense);
  const savingsRatePct =
    totalIncome > 0 ? Math.max(0, Math.min(100, Math.round((netSavings / totalIncome) * 100))) : 0;
  const needPct = totalExpense > 0 ? Math.round((needExpense / totalExpense) * 100) : 0;
  const wantPct = totalExpense > 0 ? Math.max(0, 100 - needPct) : 0;

  let barPoints: PeriodBarPoint[] = [];

  if (mode === 'monthly') {
    const buckets: PeriodBarPoint[] = [
      { label: 'Wk 1', income: 0, expense: 0, savings: 0 },
      { label: 'Wk 2', income: 0, expense: 0, savings: 0 },
      { label: 'Wk 3', income: 0, expense: 0, savings: 0 },
      { label: 'Wk 4', income: 0, expense: 0, savings: 0 },
    ];
    for (const tx of filteredTransactions) {
      const day = Number(tx.date.slice(8, 10)) || 1;
      const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
      if (tx.type === 'income') buckets[idx].income += tx.amount;
      else if (tx.type === 'expense') buckets[idx].expense += tx.amount;
      else if (tx.type === 'transfer') buckets[idx].savings += tx.amount;
    }
    barPoints = buckets;
  } else {
    const buckets: PeriodBarPoint[] = MONTH_SHORT_EN.map((m) => ({
      label: m,
      income: 0,
      expense: 0,
      savings: 0,
    }));
    for (const tx of filteredTransactions) {
      const mIdx = (Number(tx.date.slice(5, 7)) || 1) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        if (tx.type === 'income') buckets[mIdx].income += tx.amount;
        else if (tx.type === 'expense') buckets[mIdx].expense += tx.amount;
        else if (tx.type === 'transfer') buckets[mIdx].savings += tx.amount;
      }
    }
    barPoints = buckets;
  }

  const expenseByCategory: CategoryBreakdownItem[] = Object.entries(catTotals)
    .map(([catId, amount]) => {
      const meta = getCategoryMeta(catId as FinanceCategoryId);
      return {
        categoryId: meta.id,
        labelEn: meta.labelEn,
        labelOr: meta.labelOr,
        color: meta.color,
        amount,
        percent: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    totalIncome,
    totalExpense,
    totalTransferredToSavings,
    netSavings,
    savingsRatePct,
    needExpense,
    wantExpense,
    needPct,
    wantPct,
    barPoints,
    expenseByCategory,
    filteredTransactions,
  };
}

/**
 * Offline client-side voice transcript parser for English & Odia quick transaction logging.
 */
const ODIA_TO_ASCII_DIGITS: Record<string, string> = {
  '୦': '0',
  '୧': '1',
  '୨': '2',
  '୩': '3',
  '୪': '4',
  '୫': '5',
  '୬': '6',
  '୭': '7',
  '୮': '8',
  '୯': '9',
};

export interface ParsedVoiceEntry {
  type?: TransactionType;
  amount?: number;
  category?: FinanceCategoryId;
  priority?: ExpensePriority;
  accountId?: string;
  toAccountId?: string;
  note: string;
}

export function parseVoiceFinanceEntry(
  rawTranscript: string,
  accounts: FinanceAccount[]
): ParsedVoiceEntry {
  const normalizedDigits = rawTranscript.replace(/[୦-୯]/g, (d) => ODIA_TO_ASCII_DIGITS[d] ?? d);
  const lower = normalizedDigits.toLowerCase();

  const numMatch = normalizedDigits.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  const amount = numMatch ? Math.round(Number(numMatch[1].replace(/,/g, ''))) : undefined;

  let type: TransactionType = 'expense';
  if (
    /(transfer|saved|saving|save|deposit|rd\b|investment|ସଞ୍ଚୟ|ଜମା|ଟ୍ରାନ୍ସଫର୍)/i.test(lower)
  ) {
    type = 'transfer';
  } else if (
    /(received|earned|income|salary|wage|sold|sale|credited|got|ଆୟ|ଦରମା|ବିକ୍ରି|ମିଳିଲା)/i.test(lower)
  ) {
    type = 'income';
  }

  let category: FinanceCategoryId =
    type === 'transfer' ? 'savings' : type === 'income' ? 'salary' : 'groceries';

  if (/(salary|wage|pay|ଦରମା|ମଜୁରୀ)/i.test(lower)) category = 'salary';
  else if (/(farm|crop|paddy|rice|harvest|mandi|ଚାଷ|ଫସଲ|ଧାନ)/i.test(lower)) category = 'farming';
  else if (/(tuition|coaching|ଟ୍ୟୁସନ୍)/i.test(lower)) category = 'tuition';
  else if (/(grocer|vegetable|ration|milk|market|food|ରାସନ୍|ପରିବା|ବଜାର|ଖାଇବା)/i.test(lower))
    category = 'groceries';
  else if (/(school|fee|book|college|education|notebook|ବିଦ୍ୟାଳୟ|ଶିକ୍ଷା|ବହି|ଫି)/i.test(lower))
    category = 'education';
  else if (/(electric|bill|recharge|wifi|gas|water|ବିଦ୍ୟୁତ୍|ବିଲ୍|ରିଚାର୍ଜ)/i.test(lower))
    category = 'bills';
  else if (/(medic|doctor|clinic|hospital|pharmacy|tablet|ଔଷଧ|ଡାକ୍ତର|ସ୍ୱାସ୍ଥ୍ୟ)/i.test(lower))
    category = 'medical';
  else if (/(petrol|diesel|bus|auto|train|fuel|transport|travel|ପେଟ୍ରୋଲ୍|ଯାତାୟାତ|ବସ୍)/i.test(lower))
    category = 'transport';
  else if (/(shop|clothes|movie|entertain|cinema|gift|dress|online|amazon|flipkart|ସପିଂ|ମନୋରଞ୍ଜନ|ପୋଷାକ)/i.test(lower))
    category = 'shopping';
  else if (/(snack|tea|coffee|misc|other|party|ଅନ୍ୟାନ୍ୟ|ଜଳଖିଆ)/i.test(lower)) category = 'misc';
  else if (/(saving|rd\b|fund|deposit|ସଞ୍ଚୟ)/i.test(lower)) category = 'savings';

  let priority: ExpensePriority = getDefaultPriorityForCategory(category);
  if (/(want|unwanted|discretionary|extra|luxury|impulse|ଅଣ-ଅତ୍ୟାବଶ୍ୟକ)/i.test(lower)) {
    priority = 'want';
  } else if (/(need|essential|necessary|urgent|ଅତ୍ୟାବଶ୍ୟକ)/i.test(lower)) {
    priority = 'need';
  }

  const findAcc = (kind: AccountKind) => accounts.find((a) => a.kind === kind)?.id;
  let accountId: string | undefined;
  let toAccountId: string | undefined;

  if (/(upi|phonepe|gpay|paytm|wallet|digital|ୟୁପିଆଇ)/i.test(lower)) {
    accountId = findAcc('upi');
  } else if (/(cash|pocket|hand|ନଗଦ)/i.test(lower)) {
    accountId = findAcc('cash');
  } else if (/(bank|sbi|account|ବ୍ୟାଙ୍କ)/i.test(lower)) {
    accountId = findAcc('bank');
  }

  if (type === 'transfer') {
    accountId = accountId || findAcc('bank') || accounts[0]?.id;
    toAccountId = findAcc('savings') || accounts.find((a) => a.id !== accountId)?.id;
  }

  return {
    type,
    amount: amount && amount > 0 ? amount : undefined,
    category,
    priority,
    accountId,
    toAccountId,
    note: rawTranscript.trim().slice(0, 140),
  };
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR) in CSV cells.
 */
function sanitizeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportFinanceCsv(
  transactions: FinanceTransaction[],
  accounts: FinanceAccount[],
  periodLabel: string
): void {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const headers = [
    'Date',
    'Type',
    'Category',
    'Priority (Need/Want)',
    'Account',
    'To Account',
    'Amount (INR)',
    'Note',
  ];
  const rows = transactions.map((tx) => [
    tx.date,
    tx.type.toUpperCase(),
    getCategoryMeta(tx.category).labelEn,
    tx.type === 'expense'
      ? getTransactionPriority(tx) === 'want'
        ? 'Discretionary (Want)'
        : 'Essential (Need)'
      : '-',
    accMap.get(tx.accountId) || tx.accountId,
    tx.toAccountId ? accMap.get(tx.toAccountId) || tx.toAccountId : '',
    tx.amount,
    tx.note || '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sahayata-finance-${periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportFinancePdf(
  report: FinanceReportSummary,
  accounts: FinanceAccount[],
  balanceByAccountId: Record<string, number>,
  totalNetBalance: number,
  periodLabel: string,
  lang: Language
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(6, 78, 59);
  doc.text('Sahayata Hub — Personal Finance Report', 40, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period: ${periodLabel}  |  Generated: ${new Date().toLocaleDateString(
      lang === 'or' ? 'en-IN' : 'en-IN'
    )}  |  Net Balance: Rs. ${Math.round(totalNetBalance).toLocaleString('en-IN')}`,
    40,
    64
  );

  // Summary Table
  autoTable(doc, {
    startY: 80,
    head: [['Total Income', 'Total Expense', 'Need vs. Want', 'Net Savings', 'Savings Rate']],
    body: [
      [
        `Rs. ${Math.round(report.totalIncome).toLocaleString('en-IN')}`,
        `Rs. ${Math.round(report.totalExpense).toLocaleString('en-IN')}`,
        `${report.needPct}% Need / ${report.wantPct}% Want`,
        `Rs. ${Math.round(report.netSavings).toLocaleString('en-IN')}`,
        `${report.savingsRatePct}%`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9.5, fontStyle: 'bold' },
  });

  // Account Balances Table
  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 140;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Account Balances', 40, afterSummaryY + 24);

  autoTable(doc, {
    startY: afterSummaryY + 32,
    head: [['Account Name', 'Type', 'Opening Balance', 'Current Live Balance']],
    body: accounts.map((a) => [
      a.name,
      ACCOUNT_KIND_LABELS[a.kind].en,
      `Rs. ${Math.round(a.openingBalance).toLocaleString('en-IN')}`,
      `Rs. ${Math.round(balanceByAccountId[a.id] ?? 0).toLocaleString('en-IN')}`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
  });

  // Transactions Ledger
  const afterAccountsY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 280;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Transactions Ledger (${report.filteredTransactions.length} entries)`, 40, afterAccountsY + 24);

  autoTable(doc, {
    startY: afterAccountsY + 32,
    head: [['Date', 'Type', 'Category', 'Need/Want', 'Account', 'Amount', 'Note']],
    body: report.filteredTransactions.map((tx) => [
      tx.date,
      tx.type === 'income' ? 'Income (+)' : tx.type === 'expense' ? 'Expense (-)' : 'Transfer',
      getCategoryMeta(tx.category).labelEn,
      tx.type === 'expense' ? (getTransactionPriority(tx) === 'want' ? 'Want' : 'Need') : '-',
      tx.type === 'transfer' && tx.toAccountId
        ? `${accMap.get(tx.accountId) || ''} -> ${accMap.get(tx.toAccountId) || ''}`
        : accMap.get(tx.accountId) || '',
      `Rs. ${Math.round(tx.amount).toLocaleString('en-IN')}`,
      tx.note || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  doc.save(`sahayata-finance-report-${periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}
