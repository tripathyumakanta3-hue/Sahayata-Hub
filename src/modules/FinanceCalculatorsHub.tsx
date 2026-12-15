import { useEffect, useState } from 'react';
import { Calculator, PiggyBank, Wallet } from 'lucide-react';
import type { Language } from '../types';
import {
  buildDemoTransactions,
  computeMonthlyBudgetStatus,
  DEFAULT_BUDGET_CONFIG,
  DEFAULT_FINANCE_ACCOUNTS,
  loadBudgetConfig,
  loadFinanceAccounts,
  loadFinanceTransactions,
  saveBudgetConfig,
  saveFinanceAccounts,
  saveFinanceTransactions,
  type FinanceAccount,
  type FinanceBudgetConfig,
  type FinanceTransaction,
} from '../utils/financeEngine';
import { FinanceTracker } from '../components/finance/FinanceTracker';
import { BudgetPlannerPanel } from '../components/finance/BudgetPlannerPanel';
import { SmartCalculatorHub } from './SmartCalculatorHub';
import { SubTabGrid } from '../components/SubTabGrid';

interface FinanceCalculatorsHubProps {
  lang: Language;
}

type FinanceSubTab = 'finance' | 'budget' | 'calculators';

export function FinanceCalculatorsHub({ lang }: FinanceCalculatorsHubProps) {
  const isOr = lang === 'or';
  const [activeSubTab, setActiveSubTab] = useState<FinanceSubTab>('finance');

  // Shared 100% client-side offline state persisted in localStorage
  const [accounts, setAccounts] = useState<FinanceAccount[]>(() => loadFinanceAccounts());
  const [transactions, setTransactions] = useState<FinanceTransaction[]>(() =>
    loadFinanceTransactions()
  );
  const [budgetConfig, setBudgetConfig] = useState<FinanceBudgetConfig>(() => loadBudgetConfig());

  useEffect(() => {
    saveFinanceAccounts(accounts);
  }, [accounts]);

  useEffect(() => {
    saveFinanceTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    saveBudgetConfig(budgetConfig);
  }, [budgetConfig]);

  const currentBudgetStatus = computeMonthlyBudgetStatus(transactions, budgetConfig);
  const activeAlertsCount =
    currentBudgetStatus.overBudgetCount + currentBudgetStatus.warningCount;

  const handleRestoreDemoData = () => {
    setAccounts(DEFAULT_FINANCE_ACCOUNTS);
    setTransactions(buildDemoTransactions());
    setBudgetConfig(DEFAULT_BUDGET_CONFIG);
  };

  return (
    <div className="space-y-6">
      {/* UNIFIED MODULE HEADER & STRUCTURED 3-CARD SUB-TAB GRID (Hidden in Print) */}
      <div className="no-print print:hidden space-y-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-semibold text-emerald-800">
            {isOr
              ? '୧୦୦% ଅଫଲାଇନ୍ ଅର୍ଥ ଟ୍ରାକର୍, ବଜେଟ୍ ପ୍ଲାନର୍ ଓ ସ୍ମାର୍ଟ କାଲକୁଲେଟର୍'
              : '100% Client-Side Offline Money Manager, Budget Control & Calculators'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            {isOr ? 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍' : 'Finance & Calculators'}
          </h1>
        </div>

        <SubTabGrid
          activeId={activeSubTab}
          onSelect={setActiveSubTab}
          ariaLabel={isOr ? 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍ ବିଭାଗ' : 'Finance and Calculators sections'}
          items={[
            {
              id: 'finance',
              label: isOr ? 'ଅର୍ଥ ଟ୍ରାକର୍' : 'Finance Tracker',
              subtitle: isOr ? 'ଆୟ, ବ୍ୟୟ ଓ ଖାତା' : 'Income, expenses & accounts',
              icon: Wallet,
              iconBg: 'bg-emerald-600 text-white',
              activeCardClass:
                'bg-emerald-900 text-white border-emerald-950 shadow-md shadow-emerald-950/15',
            },
            {
              id: 'budget',
              label: isOr ? 'ବଜେଟ୍ ପ୍ଲାନର୍' : 'Budget Planner',
              subtitle: isOr ? 'ମାସିକ ସୀମା ଓ ସତର୍କତା' : 'Monthly limits & alerts',
              icon: PiggyBank,
              iconBg: 'bg-amber-600 text-white',
              activeCardClass:
                'bg-amber-800 text-white border-amber-900 shadow-md shadow-amber-950/15',
              badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
            },
            {
              id: 'calculators',
              label: isOr ? 'ନିବେଶ ଓ କାଲକୁଲେଟର୍' : 'Investment & Calculators',
              subtitle:
                isOr
                  ? 'FD/RD, AI ପରାମର୍ଶ ଓ ଆୟକର'
                  : 'FD/RD, AI Advisor & Tax',
              icon: Calculator,
              iconBg: 'bg-blue-600 text-white',
              activeCardClass:
                'bg-blue-900 text-white border-blue-950 shadow-md shadow-blue-950/15',
            },
          ]}
        />
      </div>

      {/* ACTIVE SUB-TAB CONTENT */}
      <div key={activeSubTab} className="app-view-enter">
        {activeSubTab === 'finance' && (
          <FinanceTracker
            lang={lang}
            accounts={accounts}
            setAccounts={setAccounts}
            transactions={transactions}
            setTransactions={setTransactions}
            budgetConfig={budgetConfig}
            onOpenBudgetPlanner={() => setActiveSubTab('budget')}
            onRestoreDemoData={handleRestoreDemoData}
          />
        )}
        {activeSubTab === 'budget' && (
          <BudgetPlannerPanel
            lang={lang}
            transactions={transactions}
            budgetConfig={budgetConfig}
            onUpdateBudgetConfig={setBudgetConfig}
            onLogExpense={() => setActiveSubTab('finance')}
          />
        )}
        {activeSubTab === 'calculators' && <SmartCalculatorHub lang={lang} />}
      </div>
    </div>
  );
}
