import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Banknote,
  Landmark,
  ListOrdered,
  Mic,
  MicOff,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { createSpeechRecognition, type SpeechRecognitionLike } from '../../utils/speech';
import {
  ACCOUNT_KIND_LABELS,
  computeAccountBalances,
  computeMonthlyBudgetStatus,
  evaluateOverspendingAlert,
  FINANCE_CATEGORIES,
  formatRupees,
  getCategoryMeta,
  getDefaultPriorityForCategory,
  getTodayDateIso,
  getTransactionPriority,
  parseVoiceFinanceEntry,
  type AccountKind,
  type ExpensePriority,
  type FinanceAccount,
  type FinanceBudgetConfig,
  type FinanceCategoryId,
  type FinanceTransaction,
  type OverspendingAlert,
  type TransactionType,
} from '../../utils/financeEngine';
import { FinanceReportsPanel } from './FinanceReportsPanel';

interface FinanceTrackerProps {
  lang: Language;
  accounts: FinanceAccount[];
  setAccounts: Dispatch<SetStateAction<FinanceAccount[]>>;
  transactions: FinanceTransaction[];
  setTransactions: Dispatch<SetStateAction<FinanceTransaction[]>>;
  budgetConfig: FinanceBudgetConfig;
  onOpenBudgetPlanner: () => void;
  onRestoreDemoData: () => void;
}

const ACCOUNT_KIND_ICONS: Record<AccountKind, typeof Banknote> = {
  cash: Banknote,
  bank: Landmark,
  upi: Smartphone,
  savings: PiggyBank,
};

export function FinanceTracker({
  lang,
  accounts,
  setAccounts,
  transactions,
  setTransactions,
  budgetConfig,
  onOpenBudgetPlanner,
  onRestoreDemoData,
}: FinanceTrackerProps) {
  const isOr = lang === 'or';

  // Toggle between Daily Ledger/Logger and Reports & Charts
  const [viewMode, setViewMode] = useState<'ledger' | 'reports'>('ledger');

  // Account Add/Edit panel state
  const [showAccountEditor, setShowAccountEditor] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accNameInput, setAccNameInput] = useState('');
  const [accKindInput, setAccKindInput] = useState<AccountKind>('bank');
  const [accOpeningInput, setAccOpeningInput] = useState('0');

  // Transaction Quick-Log Form state
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txAccountId, setTxAccountId] = useState<string>(
    () => accounts[1]?.id || accounts[0]?.id || 'acc-bank'
  );
  const [txToAccountId, setTxToAccountId] = useState<string>(
    () => accounts.find((a) => a.kind === 'savings')?.id || accounts[0]?.id || 'acc-savings'
  );
  const [txCategory, setTxCategory] = useState<FinanceCategoryId>('groceries');
  const [txPriority, setTxPriority] = useState<ExpensePriority>('need');
  const [txDate, setTxDate] = useState<string>(() => getTodayDateIso());
  const [txNote, setTxNote] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [overspendAlert, setOverspendAlert] = useState<OverspendingAlert | null>(null);

  // Voice Quick-Log state
  const [listeningVoice, setListeningVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Ledger Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [filterAccountId, setFilterAccountId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  // Real-time balance recalculation
  const { balanceByAccountId, totalNetBalance } = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  // Current month summary & budget snapshot
  const currentBudgetStatus = useMemo(
    () => computeMonthlyBudgetStatus(transactions, budgetConfig),
    [transactions, budgetConfig]
  );

  const currentMonthSummary = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let income = 0;
    let expense = 0;
    let savingsTransfer = 0;
    for (const tx of transactions) {
      if (!tx.date.startsWith(ym)) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer') savingsTransfer += tx.amount;
    }
    const netSaved = Math.max(0, income - expense);
    const rate = income > 0 ? Math.max(0, Math.min(100, Math.round((netSaved / income) * 100))) : 0;
    return { income, expense, savingsTransfer, rate };
  }, [transactions]);

  // Live preview of the selected category's monthly budget while filling out an expense
  const selectedCategoryBudget = useMemo(() => {
    if (txType !== 'expense') return null;
    const targetMonth = (txDate || getTodayDateIso()).slice(0, 7);
    const status = computeMonthlyBudgetStatus(transactions, budgetConfig, targetMonth);
    const row = status.categoryProgress.find((c) => c.categoryId === txCategory);
    if (!row || row.limit <= 0) return null;
    const draftAdd = Math.max(0, Math.round(Number(txAmount) || 0));
    const projectedSpent = row.spent + (editingTxId ? 0 : draftAdd);
    const projectedPct = Math.round((projectedSpent / row.limit) * 100);
    return {
      ...row,
      projectedSpent,
      projectedPct,
    };
  }, [txType, txDate, txCategory, txAmount, editingTxId, transactions, budgetConfig]);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  // Switch transaction type with smart default category & Need/Want tag
  const handleSelectTxType = (nextType: TransactionType) => {
    setTxType(nextType);
    if (nextType === 'income' && !['salary', 'farming', 'tuition', 'savings'].includes(txCategory)) {
      setTxCategory('salary');
    } else if (nextType === 'expense' && ['salary', 'farming', 'savings'].includes(txCategory)) {
      setTxCategory('groceries');
      setTxPriority('need');
    } else if (nextType === 'transfer') {
      setTxCategory('savings');
      const savingsAcc = accounts.find((a) => a.kind === 'savings' && a.id !== txAccountId);
      if (savingsAcc) {
        setTxToAccountId(savingsAcc.id);
      } else {
        const other = accounts.find((a) => a.id !== txAccountId);
        if (other) setTxToAccountId(other.id);
      }
    }
  };

  const handleCategoryChange = (nextCategory: FinanceCategoryId) => {
    setTxCategory(nextCategory);
    if (txType === 'expense') {
      setTxPriority(getDefaultPriorityForCategory(nextCategory));
    }
  };

  // Voice Quick-Log handler
  const handleToggleVoiceLog = () => {
    if (listeningVoice) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListeningVoice(false);
      return;
    }

    const rec = createSpeechRecognition(lang);
    if (!rec) {
      setFormNotice(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ ଭଏସ୍ ଇନପୁଟ୍ ଉପଲବ୍ଧ ନାହିଁ — ଦୟାକରି ସିଧା ଟାଇପ୍ କରନ୍ତୁ।'
          : 'Voice input is not supported in this browser — please type your entry.'
      );
      return;
    }

    recognitionRef.current = rec;
    setVoiceTranscript(null);
    setFormNotice(null);
    setListeningVoice(true);

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript?.trim() || '';
      setListeningVoice(false);
      if (!spoken) return;

      const parsed = parseVoiceFinanceEntry(spoken, accounts);
      setVoiceTranscript(spoken);
      if (parsed.type) setTxType(parsed.type);
      if (parsed.amount) setTxAmount(String(parsed.amount));
      if (parsed.category) setTxCategory(parsed.category);
      if (parsed.priority) setTxPriority(parsed.priority);
      if (parsed.accountId) setTxAccountId(parsed.accountId);
      if (parsed.toAccountId) setTxToAccountId(parsed.toAccountId);
      setTxNote(parsed.note);
      setFormNotice(
        isOr
          ? 'ଭଏସ୍‌ରୁ ବିବରଣୀ ପୂରଣ ହୋଇଛି — ଯାଞ୍ଚ କରି ସେଭ୍ କରନ୍ତୁ।'
          : 'Auto-filled from voice — review and tap Save Entry.'
      );
    };

    rec.onerror = () => {
      setListeningVoice(false);
      setFormNotice(
        isOr
          ? 'ସ୍ୱର ସ୍ପଷ୍ଟ ଭାବେ ଶୁଣାଗଲା ନାହିଁ। ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Could not hear clearly. Please try speaking again.'
      );
    };

    rec.onend = () => {
      setListeningVoice(false);
    };

    try {
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  // Submit new or edited transaction + Instant Overspending Check
  const handleSubmitTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Math.round(Number(txAmount));
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setFormNotice(
        isOr ? 'ଦୟାକରି ସଠିକ୍ ଟଙ୍କା ପରିମାଣ ଦିଅନ୍ତୁ।' : 'Please enter a valid amount greater than ₹0.'
      );
      return;
    }
    if (txType === 'transfer' && txAccountId === txToAccountId) {
      setFormNotice(
        isOr
          ? 'ସ୍ଥାନାନ୍ତର ପାଇଁ ଦୁଇଟି ଭିନ୍ନ ଖାତା ବାଛନ୍ତୁ।'
          : 'Please choose two different accounts for a transfer.'
      );
      return;
    }

    const entry: FinanceTransaction = {
      id: editingTxId || `tx-${Date.now()}`,
      type: txType,
      amount: numericAmt,
      accountId: txAccountId,
      toAccountId: txType === 'transfer' ? txToAccountId : undefined,
      category: txCategory,
      priority: txType === 'expense' ? txPriority : undefined,
      date: txDate || getTodayDateIso(),
      note: txNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextTransactions = editingTxId
      ? transactions.map((t) => (t.id === editingTxId ? entry : t))
      : [entry, ...transactions];

    setTransactions(nextTransactions);

    // Evaluate instant overspending warning (>=80% or >=100% of monthly category or overall budget)
    const alert = evaluateOverspendingAlert(entry, nextTransactions, budgetConfig);
    setOverspendAlert(alert);

    if (editingTxId) {
      setEditingTxId(null);
      setFormNotice(isOr ? 'କାରବାର ଅପଡେଟ୍ ହୋଇଛି।' : 'Entry updated and balances recalculated.');
    } else {
      setFormNotice(
        isOr ? 'ନୂଆ କାରବାର ସଫଳତାର ସହ ଯୋଡ଼ାଗଲା।' : 'Entry saved and account balances updated.'
      );
    }

    setTxAmount('');
    setTxNote('');
    setVoiceTranscript(null);
  };

  const handleStartEditTransaction = (tx: FinanceTransaction) => {
    setViewMode('ledger');
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxAmount(String(tx.amount));
    setTxAccountId(tx.accountId);
    if (tx.toAccountId) setTxToAccountId(tx.toAccountId);
    setTxCategory(tx.category);
    if (tx.type === 'expense') {
      setTxPriority(getTransactionPriority(tx));
    }
    setTxDate(tx.date);
    setTxNote(tx.note || '');
    setFormNotice(null);
  };

  const handleCancelEditTransaction = () => {
    setEditingTxId(null);
    setTxAmount('');
    setTxNote('');
    setTxDate(getTodayDateIso());
    setFormNotice(null);
  };

  // Account editor handlers
  const openNewAccountEditor = () => {
    setEditingAccountId(null);
    setAccNameInput('');
    setAccKindInput('bank');
    setAccOpeningInput('0');
    setShowAccountEditor(true);
  };

  const openEditAccountEditor = (acc: FinanceAccount) => {
    setEditingAccountId(acc.id);
    setAccNameInput(acc.name);
    setAccKindInput(acc.kind);
    setAccOpeningInput(String(acc.openingBalance));
    setShowAccountEditor(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = accNameInput.trim();
    if (!cleanName) return;
    const opening = Math.round(Number(accOpeningInput) || 0);

    if (editingAccountId) {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === editingAccountId
            ? { ...a, name: cleanName, kind: accKindInput, openingBalance: opening }
            : a
        )
      );
    } else {
      const created: FinanceAccount = {
        id: `acc-${Date.now()}`,
        name: cleanName,
        kind: accKindInput,
        openingBalance: opening,
      };
      setAccounts((prev) => [...prev, created]);
    }
    setShowAccountEditor(false);
    setEditingAccountId(null);
  };

  const handleDeleteAccount = (accId: string) => {
    if (accounts.length <= 1) return;
    const hasTxns = transactions.some((t) => t.accountId === accId || t.toAccountId === accId);
    if (hasTxns) {
      setFormNotice(
        isOr
          ? 'ଏହି ଖାତାରେ କାରବାର ଅଛି — ପ୍ରଥମେ ସେଗୁଡ଼ିକୁ ଅନ୍ୟ ଖାତାକୁ ବଦଳାନ୍ତୁ କିମ୍ବା ବିଲୋପ କରନ୍ତୁ।'
          : 'This account has linked transactions. Delete or move those entries before removing the account.'
      );
      return;
    }
    setAccounts((prev) => prev.filter((a) => a.id !== accId));
    if (txAccountId === accId) {
      const fallback = accounts.find((a) => a.id !== accId);
      if (fallback) setTxAccountId(fallback.id);
    }
  };

  const handleResetDemo = () => {
    onRestoreDemoData();
    setEditingTxId(null);
    setOverspendAlert(null);
    setFormNotice(
      isOr
        ? 'ନମୁନା ଖାତା, କାରବାର ଓ ବଜେଟ୍ ଡାଟା ପୁନଃସ୍ଥାପିତ ହୋଇଛି।'
        : 'Demo accounts, sample transactions, and monthly budgets restored.'
    );
  };

  // Filtered ledger list
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (filterType !== 'all' && tx.type !== filterType) return false;
        if (
          filterAccountId !== 'all' &&
          tx.accountId !== filterAccountId &&
          tx.toAccountId !== filterAccountId
        ) {
          return false;
        }
        if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
        if (!q) return true;
        const cat = getCategoryMeta(tx.category);
        const accName = accountMap.get(tx.accountId)?.name.toLowerCase() || '';
        const toName = tx.toAccountId ? accountMap.get(tx.toAccountId)?.name.toLowerCase() || '' : '';
        const prioText = tx.type === 'expense' ? getTransactionPriority(tx) : '';
        return (
          (tx.note || '').toLowerCase().includes(q) ||
          cat.labelEn.toLowerCase().includes(q) ||
          cat.labelOr.toLowerCase().includes(q) ||
          accName.includes(q) ||
          toName.includes(q) ||
          prioText.includes(q) ||
          String(tx.amount).includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, filterType, filterAccountId, filterCategory, searchQuery, accountMap]);

  return (
    <div className="space-y-6">
      {/* INSTANT OVERSPENDING WARNING BANNER (Triggered immediately on >=80% or >=100% spend) */}
      {overspendAlert && (
        <div
          role="alert"
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            overspendAlert.severity === 'danger'
              ? 'border-red-300 bg-red-50 text-red-950'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            {overspendAlert.severity === 'danger' ? (
              <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-bold">
                {isOr ? overspendAlert.titleOr : overspendAlert.titleEn}
              </p>
              <p className="text-xs sm:text-sm leading-relaxed">
                {isOr ? overspendAlert.messageOr : overspendAlert.messageEn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={onOpenBudgetPlanner}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] ${
                overspendAlert.severity === 'danger'
                  ? 'bg-red-700 text-white hover:bg-red-800'
                  : 'bg-amber-700 text-white hover:bg-amber-800'
              }`}
            >
              {isOr ? 'ବଜେଟ୍ ଦେଖନ୍ତୁ' : 'View Budget Planner'}
            </button>
            <button
              type="button"
              onClick={() => setOverspendAlert(null)}
              aria-label={isOr ? 'ସତର୍କତା ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss alert'}
              className="p-2 rounded-lg text-slate-600 hover:bg-white/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 1. MULTI-ACCOUNT LIVE BALANCES + TOTAL NET BALANCE HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-800">
              {isOr ? 'ମୋଟ ନିଟ୍ ବାଲାନ୍ସ · ୧୦୦% ଅଫଲାଇନ୍' : 'Total Net Balance · 100% Offline'}
            </p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 font-mono-tabular">
                {formatRupees(totalNetBalance)}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
                <span className="text-emerald-800 font-semibold">
                  +{formatRupees(currentMonthSummary.income)}
                </span>
                <span aria-hidden="true"> / </span>
                <span className="text-red-700 font-semibold">
                  -{formatRupees(currentMonthSummary.expense)}
                </span>
                <span aria-hidden="true"> · </span>
                <span>
                  {isOr ? 'ଆଜି ସୁରକ୍ଷିତ ଖର୍ଚ୍ଚ:' : 'Safe today:'}{' '}
                  <strong className="text-slate-900">
                    {formatRupees(currentBudgetStatus.safeToSpendToday)}
                  </strong>
                </span>
              </p>
            </div>
          </div>

          {/* View Switcher: Ledger & Quick Log vs Reports & Charts + Add Account */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              role="tablist"
              aria-label={isOr ? 'ଅର୍ଥ ଦୃଶ୍ୟ' : 'Finance Tracker view'}
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'ledger'}
                onClick={() => setViewMode('ledger')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                  viewMode === 'ledger'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <ListOrdered className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ଖାତା ଓ ଏଣ୍ଟ୍ରି' : 'Ledger & Log'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'reports'}
                onClick={() => setViewMode('reports')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                  viewMode === 'reports'
                    ? 'bg-emerald-800 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ରିପୋର୍ଟ ଓ ଚାର୍ଟ' : 'Reports & Charts'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={openNewAccountEditor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Plus className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ନୂଆ ଖାତା' : 'Add Account'}</span>
            </button>
          </div>
        </div>

        {/* Live Account Balance Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {accounts.map((acc) => {
            const Icon = ACCOUNT_KIND_ICONS[acc.kind] || Landmark;
            const liveBal = balanceByAccountId[acc.id] ?? acc.openingBalance;
            return (
              <div
                key={acc.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-emerald-800 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {ACCOUNT_KIND_LABELS[acc.kind][isOr ? 'or' : 'en']}
                      </p>
                      <h3 className="text-sm font-bold text-slate-950 truncate">
                        {isOr && acc.nameOr ? acc.nameOr : acc.name}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditAccountEditor(acc)}
                    aria-label={`Edit ${acc.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-white cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-200/70">
                  <p
                    className={`text-xl font-bold font-mono-tabular ${
                      liveBal < 0 ? 'text-red-700' : 'text-slate-950'
                    }`}
                  >
                    {formatRupees(liveBal)}
                  </p>
                  <span className="text-[11px] text-slate-500 font-mono-tabular">
                    {isOr ? 'ଆରମ୍ଭ:' : 'Open:'} {formatRupees(acc.openingBalance)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline Add / Edit Custom Account Drawer */}
        {showAccountEditor && (
          <form
            onSubmit={handleSaveAccount}
            className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950">
                {editingAccountId
                  ? isOr
                    ? 'ଖାତା ଓ ଆରମ୍ଭ ବାଲାନ୍ସ ସମ୍ପାଦନା'
                    : 'Edit Account & Opening Balance'
                  : isOr
                  ? 'ନୂଆ ଖାତା ଯୋଡ଼ନ୍ତୁ'
                  : 'Add Custom Account'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountEditor(false)}
                aria-label="Close account form"
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଖାତା ନାମ *' : 'Account Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={accNameInput}
                  onChange={(e) => setAccNameInput(e.target.value)}
                  placeholder={
                    isOr ? 'ଯଥା: SBI ସଞ୍ଚୟ / ପୋଷ୍ଟ ଅଫିସ୍' : 'e.g., SBI Savings, Post Office RD'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଖାତା ପ୍ରକାର' : 'Account Type'}
                </label>
                <select
                  value={accKindInput}
                  onChange={(e) => setAccKindInput(e.target.value as AccountKind)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[42px]"
                >
                  <option value="cash">{isOr ? 'ନଗଦ (Cash)' : 'Cash in Hand'}</option>
                  <option value="bank">{isOr ? 'ବ୍ୟାଙ୍କ ଖାତା' : 'Bank Account'}</option>
                  <option value="upi">{isOr ? 'UPI / ଡିଜିଟାଲ୍ ୱାଲେଟ୍' : 'UPI / Digital Wallet'}</option>
                  <option value="savings">{isOr ? 'ସଞ୍ଚୟ / RD / ନିବେଶ' : 'Savings / RD / Investment'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଆରମ୍ଭ ବାଲାନ୍ସ (₹)' : 'Opening Balance (₹)'}
                </label>
                <input
                  type="number"
                  value={accOpeningInput}
                  onChange={(e) => setAccOpeningInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-bold text-slate-950 min-h-[42px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                {editingAccountId && accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteAccount(editingAccountId);
                      setShowAccountEditor(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଖାତା ହଟାନ୍ତୁ' : 'Delete Account'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAccountEditor(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[38px]"
                >
                  {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[38px]"
                >
                  {isOr ? 'ଖାତା ସେଭ୍ କରନ୍ତୁ' : 'Save Account'}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* 2. REPORTS & CHARTS VIEW */}
      {viewMode === 'reports' ? (
        <FinanceReportsPanel
          lang={lang}
          accounts={accounts}
          transactions={transactions}
          budgetConfig={budgetConfig}
          balanceByAccountId={balanceByAccountId}
          totalNetBalance={totalNetBalance}
          onOpenBudgetPlanner={onOpenBudgetPlanner}
        />
      ) : (
        /* 3. LEDGER & ONE-TAP DAILY TRANSACTION LOGGER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT (5 cols): + ADD ENTRY FORM + VOICE QUICK-LOG */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {editingTxId
                    ? isOr
                      ? 'କାରବାର ସମ୍ପାଦନା କରନ୍ତୁ'
                      : 'Edit Transaction'
                    : isOr
                    ? '+ ନୂଆ କାରବାର ଯୋଡ଼ନ୍ତୁ'
                    : '+ Add Entry'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isOr
                    ? 'ସଙ୍ଗେ ସଙ୍ଗେ ବାଲାନ୍ସ ଓ ବଜେଟ୍ ଅପଡେଟ୍ ହେବ'
                    : 'Updates balances & monthly budgets in real time'}
                </p>
              </div>

              {/* Voice Quick-Log Mic Button */}
              <button
                type="button"
                onClick={handleToggleVoiceLog}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                  listeningVoice
                    ? 'bg-red-600 text-white border-red-700'
                    : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {listeningVoice ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                    <span>{isOr ? 'ଶୁଣୁଛି...' : 'Listening...'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span>{isOr ? 'ଭଏସ୍ ଲଗ୍' : 'Voice Quick-Log'}</span>
                  </>
                )}
              </button>
            </div>

            {voiceTranscript && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <strong className="text-slate-900">{isOr ? 'ଶୁଣାଗଲା:' : 'Heard:'}</strong> “
                {voiceTranscript}”
              </p>
            )}

            {/* 3 Type Toggle Controls: Income (+), Expense (-), Savings / Transfer (⇄) */}
            <div
              role="group"
              aria-label={isOr ? 'କାରବାର ପ୍ରକାର' : 'Transaction type'}
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              {(
                [
                  {
                    id: 'income' as const,
                    labelEn: 'Income (+)',
                    labelOr: 'ଆୟ (+)',
                    activeClass: 'bg-emerald-800 text-white shadow-2xs',
                  },
                  {
                    id: 'expense' as const,
                    labelEn: 'Expense (-)',
                    labelOr: 'ଖର୍ଚ୍ଚ (-)',
                    activeClass: 'bg-rose-700 text-white shadow-2xs',
                  },
                  {
                    id: 'transfer' as const,
                    labelEn: 'Savings / Transfer (⇄)',
                    labelOr: 'ସଞ୍ଚୟ / ଟ୍ରାନ୍ସଫର୍ (⇄)',
                    activeClass: 'bg-sky-800 text-white shadow-2xs',
                  },
                ] as const
              ).map((opt) => {
                const active = txType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectTxType(opt.id)}
                    className={`px-2 py-2 rounded-lg text-xs font-bold transition-colors truncate cursor-pointer min-h-[40px] ${
                      active ? opt.activeClass : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {isOr ? opt.labelOr : opt.labelEn}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmitTransaction} className="space-y-3.5">
              {/* Amount & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ପରିମାଣ (₹) *' : 'Amount (₹) *'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="500"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular font-bold text-slate-950 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ତାରିଖ *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                </div>
              </div>

              {/* Account (and Destination Account for Transfers) */}
              <div className={txType === 'transfer' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {txType === 'transfer'
                      ? isOr
                        ? 'କେଉଁ ଖାତାରୁ (From)'
                        : 'From Account'
                      : isOr
                      ? 'ଖାତା (Account)'
                      : 'Account'}
                  </label>
                  <select
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {isOr && acc.nameOr ? acc.nameOr : acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                {txType === 'transfer' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'କେଉଁ ଖାତାକୁ (To)' : 'To Savings / Account'}
                    </label>
                    <select
                      value={txToAccountId}
                      onChange={(e) => setTxToAccountId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {isOr && acc.nameOr ? acc.nameOr : acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Category + Live Monthly Budget Preview */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {isOr ? 'ବର୍ଗ (Category)' : 'Category'}
                </label>
                <select
                  value={txCategory}
                  onChange={(e) => handleCategoryChange(e.target.value as FinanceCategoryId)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                >
                  {FINANCE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isOr ? cat.labelOr : cat.labelEn}
                    </option>
                  ))}
                </select>

                {selectedCategoryBudget && (
                  <p
                    className={`text-xs font-mono-tabular flex items-center justify-between gap-2 ${
                      selectedCategoryBudget.projectedPct >= 100
                        ? 'text-red-700 font-semibold'
                        : selectedCategoryBudget.projectedPct >= 75
                        ? 'text-amber-700 font-semibold'
                        : 'text-slate-500'
                    }`}
                  >
                    <span>
                      {isOr ? 'ମାସିକ ବଜେଟ୍:' : 'Monthly budget:'}{' '}
                      {formatRupees(selectedCategoryBudget.projectedSpent)} /{' '}
                      {formatRupees(selectedCategoryBudget.limit)}
                    </span>
                    <span>{selectedCategoryBudget.projectedPct}%</span>
                  </p>
                )}
              </div>

              {/* Need vs. Want Quick Toggle (Only for Expense entries) */}
              {txType === 'expense' && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    {isOr ? 'ଖର୍ଚ୍ଚର ଆବଶ୍ୟକତା (Need vs. Want)' : 'Spending Priority (Need vs. Want)'}
                  </span>
                  <div
                    role="group"
                    aria-label={isOr ? 'ଅତ୍ୟାବଶ୍ୟକ କିମ୍ବା ଅଣ-ଅତ୍ୟାବଶ୍ୟକ' : 'Essential or Discretionary'}
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
                  >
                    <button
                      type="button"
                      aria-pressed={txPriority === 'need'}
                      onClick={() => setTxPriority('need')}
                      className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors truncate cursor-pointer min-h-[38px] ${
                        txPriority === 'need'
                          ? 'bg-emerald-800 text-white shadow-2xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {isOr ? 'ଅତ୍ୟାବଶ୍ୟକ (Need)' : 'Essential (Need)'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={txPriority === 'want'}
                      onClick={() => setTxPriority('want')}
                      className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors truncate cursor-pointer min-h-[38px] ${
                        txPriority === 'want'
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {isOr ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want)' : 'Discretionary (Want)'}
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Note */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ଟିପ୍ପଣୀ (ଐଚ୍ଛିକ)' : 'Note (Optional)'}
                </label>
                <input
                  type="text"
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯଥା: ସକାଳ ପରିବା, ବିଦ୍ୟୁତ୍ ବିଲ୍, ଅନଲାଇନ୍ ସପିଂ...'
                      : 'e.g., Weekly vegetables, TPCODL bill, weekend shopping...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                />
              </div>

              {formNotice && (
                <p className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  {formNotice}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {editingTxId && (
                  <button
                    type="button"
                    onClick={handleCancelEditTransaction}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[46px]"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-semibold hover:bg-emerald-900 transition-colors cursor-pointer min-h-[46px]"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>
                    {editingTxId
                      ? isOr
                        ? 'ପରିବର୍ତ୍ତନ ସେଭ୍ କରନ୍ତୁ'
                        : 'Save Changes'
                      : isOr
                      ? 'ଏଣ୍ଟ୍ରି ସେଭ୍ କରନ୍ତୁ'
                      : 'Save Entry'}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* RIGHT (7 cols): SEARCHABLE, FILTERABLE RECENT TRANSACTIONS LEDGER */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {isOr ? 'ସାମ୍ପ୍ରତିକ କାରବାର ଖାତା (Ledger)' : 'Recent Transactions Ledger'}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                    {filteredTransactions.length} / {transactions.length}{' '}
                    {isOr ? 'ଏଣ୍ଟ୍ରି ଦେଖାଯାଉଛି' : 'entries shown'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଡେମୋ ଡାଟା' : 'Reset Demo'}</span>
                </button>
              </div>

              {/* Search & Filter Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isOr ? 'ଟିପ୍ପଣୀ, ବର୍ଗ, Need/Want ଖୋଜନ୍ତୁ...' : 'Search note, category, need/want...'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-950 min-h-[40px]"
                  />
                </div>

                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
                  aria-label={isOr ? 'ପ୍ରକାର ଫିଲ୍ଟର୍' : 'Filter by type'}
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 min-h-[40px]"
                >
                  <option value="all">{isOr ? 'ସମସ୍ତ' : 'All Types'}</option>
                  <option value="income">{isOr ? 'ଆୟ (+)' : 'Income'}</option>
                  <option value="expense">{isOr ? 'ଖର୍ଚ୍ଚ (-)' : 'Expense'}</option>
                  <option value="transfer">{isOr ? 'ସଞ୍ଚୟ (⇄)' : 'Transfer'}</option>
                </select>

                <select
                  value={filterAccountId}
                  onChange={(e) => setFilterAccountId(e.target.value)}
                  aria-label={isOr ? 'ଖାତା ଫିଲ୍ଟର୍' : 'Filter by account'}
                  className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 min-h-[40px]"
                >
                  <option value="all">{isOr ? 'ସବୁ ଖାତା' : 'All Accounts'}</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {isOr && acc.nameOr ? acc.nameOr : acc.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label={isOr ? 'ବର୍ଗ ଫିଲ୍ଟର୍' : 'Filter by category'}
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 min-h-[40px]"
                >
                  <option value="all">{isOr ? 'ସବୁ ବର୍ଗ' : 'All Cat.'}</option>
                  {FINANCE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isOr ? cat.labelOr : cat.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ledger Rows */}
            <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((tx) => {
                  const cat = getCategoryMeta(tx.category);
                  const fromAcc = accountMap.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : null;
                  const fromLabel = fromAcc
                    ? isOr && fromAcc.nameOr
                      ? fromAcc.nameOr
                      : fromAcc.name
                    : tx.accountId;
                  const toLabel = toAcc
                    ? isOr && toAcc.nameOr
                      ? toAcc.nameOr
                      : toAcc.name
                    : tx.toAccountId;
                  const isEditingThis = editingTxId === tx.id;
                  const priority = tx.type === 'expense' ? getTransactionPriority(tx) : null;

                  return (
                    <div
                      key={tx.id}
                      className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                        isEditingThis ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            tx.type === 'income'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : tx.type === 'expense'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {tx.type === 'income' ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : tx.type === 'expense' ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowLeftRight className="w-4 h-4" />
                          )}
                        </span>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-mono-tabular font-semibold text-slate-700">
                              {tx.date}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800">
                              {isOr ? cat.labelOr : cat.labelEn}
                            </span>
                            {priority && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold ${
                                    priority === 'want' ? 'text-amber-700' : 'text-emerald-800'
                                  }`}
                                >
                                  {priority === 'want'
                                    ? isOr
                                      ? 'ଅଣ-ଅତ୍ୟାବଶ୍ୟକ (Want)'
                                      : 'Want'
                                    : isOr
                                    ? 'ଅତ୍ୟାବଶ୍ୟକ (Need)'
                                    : 'Need'}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {tx.type === 'transfer' && toLabel
                                ? `${fromLabel} → ${toLabel}`
                                : fromLabel}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-950 truncate">
                            {tx.note || (isOr ? cat.labelOr : cat.labelEn)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0 shrink-0">
                        <p
                          className={`text-sm sm:text-base font-bold font-mono-tabular whitespace-nowrap ${
                            tx.type === 'income'
                              ? 'text-emerald-800'
                              : tx.type === 'expense'
                              ? 'text-rose-700'
                              : 'text-sky-800'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                          {formatRupees(tx.amount)}
                        </p>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEditTransaction(tx)}
                            aria-label={`Edit entry ${tx.note || cat.labelEn}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingTxId === tx.id) handleCancelEditTransaction();
                              setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
                            }}
                            aria-label={`Delete entry ${tx.note || cat.labelEn}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-sm text-slate-500">
                  {isOr
                    ? 'ଏହି ଫିଲ୍ଟର୍‌ରେ କୌଣସି କାରବାର ମିଳିଲା ନାହିଁ।'
                    : 'No transactions match your search or filters.'}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
