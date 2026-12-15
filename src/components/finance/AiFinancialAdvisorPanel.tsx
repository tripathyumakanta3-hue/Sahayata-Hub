import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Loader2,
  PieChart,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  computeOfflineFinancialAdvice,
  type FinancialAdvisorResult,
} from '../../data/offlineAiDemoCache';
import { useOfflineDemoMode } from '../../utils/offlineDemoMode';
import { ReadAloudButton } from '../ReadAloudButton';
import { OfflineDemoModeBar } from '../OfflineDemoModeBar';

interface AiFinancialAdvisorPanelProps {
  lang: Language;
  depositType: 'fd' | 'rd';
  depositAmount: number;
  depositRate: number;
  depositYears: number;
  depositMonths: number;
  totalInvested: number;
  totalInterest: number;
  maturityValue: number;
  seniorCitizenBonus: boolean;
  annualIncome: number;
  taxRegimeRecommended: 'new' | 'old' | 'equal';
  taxSavings: number;
}

const GOAL_OPTIONS = [
  { id: 'Child Education', labelEn: 'Child Education', labelOr: 'ପିଲାଙ୍କ ଉଚ୍ଚଶିକ୍ଷା' },
  { id: 'Farm Equipment / Land', labelEn: 'Farm Equipment / Land', labelOr: 'କୃଷି ଯନ୍ତ୍ରପାତି / ଜମି' },
  { id: 'Retirement & Pension', labelEn: 'Retirement & Pension', labelOr: 'ଅବସର ଓ ପେନସନ୍' },
  { id: 'Home & Emergency Reserve', labelEn: 'Home & Emergency Reserve', labelOr: 'ଘର ଓ ଜରୁରୀ ପାଣ୍ଠି' },
  { id: 'Long-Term Wealth Growth', labelEn: 'Long-Term Wealth Growth', labelOr: 'ଦୀର୍ଘକାଳୀନ ସମ୍ପତ୍ତି ବୃଦ୍ଧି' },
];

const RISK_OPTIONS: Array<{
  id: 'conservative' | 'balanced' | 'growth';
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'conservative', labelEn: 'Conservative (Safe)', labelOr: 'ସୁରକ୍ଷିତ (Safe)' },
  { id: 'balanced', labelEn: 'Balanced', labelOr: 'ସନ୍ତୁଳିତ (Balanced)' },
  { id: 'growth', labelEn: 'Growth (5+ Yrs)', labelOr: 'ଅଭିବୃଦ୍ଧି (Growth)' },
];

const BAR_COLORS = ['bg-emerald-700', 'bg-blue-700', 'bg-indigo-700', 'bg-amber-600'];

export function AiFinancialAdvisorPanel({
  lang,
  depositType,
  depositAmount,
  depositRate,
  depositYears,
  depositMonths,
  totalInvested,
  totalInterest,
  maturityValue,
  seniorCitizenBonus,
  annualIncome,
  taxRegimeRecommended,
  taxSavings,
}: AiFinancialAdvisorPanelProps) {
  const isOr = lang === 'or';
  const { isOfflineDemoActive } = useOfflineDemoMode();

  const [goalType, setGoalType] = useState<string>('Child Education');
  const [riskAppetite, setRiskAppetite] = useState<'conservative' | 'balanced' | 'growth'>(
    'balanced'
  );

  const [liveAdvice, setLiveAdvice] = useState<FinancialAdvisorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const cachedAdvice = useMemo(
    () =>
      computeOfflineFinancialAdvice({
        depositType,
        depositAmount,
        depositRate,
        depositYears,
        depositMonths,
        totalInvested,
        totalInterest,
        maturityValue,
        seniorCitizenBonus,
        annualIncome,
        taxRegimeRecommended,
        taxSavings,
        goalType,
        riskAppetite,
        lang,
      }),
    [
      depositType,
      depositAmount,
      depositRate,
      depositYears,
      depositMonths,
      totalInvested,
      totalInterest,
      maturityValue,
      seniorCitizenBonus,
      annualIncome,
      taxRegimeRecommended,
      taxSavings,
      goalType,
      riskAppetite,
      lang,
    ]
  );

  useEffect(() => {
    setLiveAdvice(null);
    setFallbackNotice(null);
  }, [
    depositType,
    depositAmount,
    depositRate,
    depositYears,
    depositMonths,
    seniorCitizenBonus,
    annualIncome,
    taxRegimeRecommended,
    goalType,
    riskAppetite,
    lang,
  ]);

  const activeAdvice: FinancialAdvisorResult =
    isOfflineDemoActive || !liveAdvice ? cachedAdvice : liveAdvice;

  const handleGenerateLiveAdvice = async () => {
    setFallbackNotice(null);
    if (isOfflineDemoActive) {
      setLiveAdvice(null);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai-modules/financial-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          depositType,
          depositAmount,
          depositRate,
          depositYears,
          depositMonths,
          totalInvested,
          totalInterest,
          maturityValue,
          seniorCitizenBonus,
          annualIncome,
          taxRegimeRecommended,
          taxSavings,
          goalType,
          riskAppetite,
          lang,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || 'Financial advisor request failed');
      }

      const data = (await response.json()) as FinancialAdvisorResult;
      setLiveAdvice({ ...data, source: 'live_ai' });
    } catch {
      setLiveAdvice(null);
      setFallbackNotice(
        isOr
          ? 'ଲାଇଭ୍ AI ଯୋଗାଯୋଗ ବିଚ୍ଛିନ୍ନ — ପୂର୍ବ-ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ ଆର୍ଥିକ ପରାମର୍ଶ ଦେଖାଯାଉଛି।'
          : 'Live AI unavailable — displaying pre-loaded Offline Demo financial strategy.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-2xl border border-blue-200 bg-white p-6 space-y-6">
      {/* Header synced live with the FD/RD Investment Calculator above */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
            <PieChart className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ନିବେଶ କାଲକୁଲେଟର୍ ସହ ସଂଯୁକ୍ତ · AI ଆର୍ଥିକ ଓ ନିବେଶ ପରାମର୍ଶଦାତା'
                : 'Synced with Investment Calculator · AI Financial & Investment Advisor'}
            </span>
          </p>
          <h2 className="text-xl font-bold text-slate-950">
            {isOr ? 'AI ବ୍ୟକ୍ତିଗତ ନିବେଶ ଓ କର ରଣନୀତି' : 'AI Portfolio & Tax Strategy'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
            {depositType.toUpperCase()} · {isOr ? 'ମୋଟ ନିବେଶ:' : 'Invested:'} ₹
            {Math.round(totalInvested).toLocaleString('en-IN')} ·{' '}
            {isOr ? 'ପରିପକ୍ୱତା:' : 'Maturity:'} ₹
            {Math.round(maturityValue).toLocaleString('en-IN')} · {depositRate}% p.a.
          </p>
        </div>

        <ReadAloudButton text={activeAdvice.spokenSummary} lang={lang} />
      </div>

      {/* Shared Offline Demo Mode Bar */}
      <OfflineDemoModeBar lang={lang} compact />

      {/* Goal + Risk Appetite Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-5">
          <label
            htmlFor="ai-fin-goal"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            <span className="inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-blue-700" />
              {isOr ? 'ଆର୍ଥିକ ଲକ୍ଷ୍ୟ (Financial Goal)' : 'Primary Financial Goal'}
            </span>
          </label>
          <select
            id="ai-fin-goal"
            value={goalType}
            onChange={(e) => setGoalType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
          >
            {GOAL_OPTIONS.map((g) => (
              <option key={g.id} value={g.id}>
                {isOr ? g.labelOr : g.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-7">
          <p className="text-xs font-bold text-slate-700 mb-1.5">
            {isOr ? 'ରିସ୍କ ସ୍ତର (Risk Appetite)' : 'Risk Profile'}
          </p>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
            {RISK_OPTIONS.map((opt) => {
              const active = riskAppetite === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRiskAppetite(opt.id)}
                  className={`rounded-lg px-2.5 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  {isOr ? opt.labelOr : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live AI Trigger + Data Source */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGenerateLiveAdvice}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 text-white px-5 py-3 text-sm font-bold hover:bg-blue-950 disabled:opacity-60 transition-colors cursor-pointer min-h-[46px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isOr ? 'AI ଆର୍ଥିକ ଯୋଜନା ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Generating Live AI Plan...'}</span>
            </>
          ) : isOfflineDemoActive ? (
            <>
              <CloudOff className="w-4 h-4" />
              <span>{isOr ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍ ସକ୍ରିୟ' : 'Instant Offline Cache Active'}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>{isOr ? 'ଲାଇଭ୍ Gemini AI ପରାମର୍ଶ ଅପଡେଟ୍ କରନ୍ତୁ' : 'Refresh with Live Gemini AI'}</span>
            </>
          )}
        </button>

        <p className="text-xs font-semibold text-slate-500">
          {activeAdvice.source === 'live_ai'
            ? isOr
              ? 'ଉତ୍ସ: ଲାଇଭ୍ Gemini AI ଆର୍ଥିକ ପରାମର୍ଶ'
              : 'Source: Live Gemini AI Advisor'
            : isOr
              ? 'ଉତ୍ସ: ପୂର୍ବ-ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ ଡେମୋ କ୍ୟାସ୍'
              : 'Source: Pre-Loaded Offline Demo Cache'}
        </p>
      </div>

      {fallbackNotice && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm text-amber-950 font-medium">
          {fallbackNotice}
        </p>
      )}

      {/* Headline Strategy & Inflation/Real Yield Insight */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5 space-y-2">
        <h3 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-blue-800 shrink-0" />
          <span>{activeAdvice.headlineStrategy}</span>
        </h3>
        <p className="text-sm text-slate-800 leading-relaxed">
          {activeAdvice.inflationAndTaxInsight}
        </p>
      </div>

      {/* Recommended Diversified Allocation */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {isOr ? 'ପ୍ରସ୍ତାବିତ ବିବିଧ ନିବେଶ ବଣ୍ଟନ' : 'Recommended Diversified Allocation'}
          </h3>
          <span className="text-xs font-mono-tabular text-slate-500">
            {isOr ? 'ମୋଟ ଆଧାର:' : 'Base Corpus:'} ₹{Math.round(totalInvested).toLocaleString('en-IN')}
          </span>
        </div>

        {/* Stacked Allocation Bar */}
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
          {activeAdvice.recommendedAllocation.map((bucket, idx) => (
            <div
              key={`${bucket.instrument}-bar-${idx}`}
              className={`${BAR_COLORS[idx % BAR_COLORS.length]} h-full transition-all duration-300`}
              style={{ width: `${Math.max(4, bucket.sharePercent)}%` }}
              title={`${bucket.instrument}: ${bucket.sharePercent}%`}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {activeAdvice.recommendedAllocation.map((bucket, idx) => {
            const rupeeSplit = Math.round((totalInvested * bucket.sharePercent) / 100);
            return (
              <div
                key={`${bucket.instrument}-${idx}`}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-2.5 h-2.5 rounded-sm mt-1.5 shrink-0 ${
                        BAR_COLORS[idx % BAR_COLORS.length]
                      }`}
                    />
                    <h4 className="text-sm font-bold text-slate-950 leading-snug">
                      {bucket.instrument}
                    </h4>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <p className="text-base font-extrabold text-slate-950">
                      {bucket.sharePercent}%
                    </p>
                    <p className="text-[11px] font-semibold text-blue-800">
                      ≈ ₹{rupeeSplit.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{bucket.purpose}</p>

                <p className="text-[11px] text-slate-500 font-mono-tabular pt-1.5 border-t border-slate-100">
                  {bucket.expectedReturnRange} · {bucket.lockInOrLiquidity}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tax Optimization + Next Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
            <span>{isOr ? 'କର ସଞ୍ଚୟ ପରାମର୍ଶ' : 'Tax Optimization Tips'}</span>
          </h4>
          <ul className="space-y-2">
            {activeAdvice.taxOptimizationTips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-slate-950">
            {isOr ? 'ପରବର୍ତ୍ତୀ କାର୍ଯ୍ୟ ପଦକ୍ଷେପ' : 'Practical Next Action Steps'}
          </h4>
          <ul className="space-y-2">
            {activeAdvice.nextActionSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Disclaimer */}
      <p className="text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
        {activeAdvice.disclaimer}
      </p>
    </section>
  );
}
