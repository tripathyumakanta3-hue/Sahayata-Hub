import { useEffect, useMemo, useState } from 'react';
import {
  Stethoscope,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Building2,
  PhoneCall,
  Plus,
  X,
  RotateCcw,
  Trash2,
  Clock,
  BookOpen,
  ClipboardList,
  HeartHandshake,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
} from 'lucide-react';
import type { Language } from '../../types';
import type { MedicalIdProfile } from '../../utils/swasthyaStorage';
import {
  DURATION_OPTIONS,
  RED_FLAG_SIGNS,
  SYMPTOM_CATALOG,
  loadSymptomLogs,
  saveSymptomLogs,
  type CareLevel,
  type SymptomAgeGroup,
  type SymptomCategory,
  type SymptomDurationId,
  type SymptomGuidanceResult,
  type SymptomLogEntry,
  type SymptomSeverity,
} from '../../utils/symptomCheckerStore';
import { ReadAloudButton } from '../ReadAloudButton';

interface SymptomCheckerTabProps {
  lang: Language;
  medicalId: MedicalIdProfile;
  onOpenEmergency: () => void;
}

const CATEGORY_TABS: Array<{
  id: 'all' | SymptomCategory;
  en: string;
  or: string;
}> = [
  { id: 'all', en: 'All', or: 'ସବୁ' },
  { id: 'general', en: 'General & Fever', or: 'ସାଧାରଣ ଓ ଜ୍ୱର' },
  { id: 'respiratory', en: 'Cough & Throat', or: 'କାଶ ଓ ଗଳା' },
  { id: 'digestive', en: 'Stomach', or: 'ପେଟ' },
  { id: 'head_body', en: 'Head & Joints', or: 'ମୁଣ୍ଡ ଓ ଗଣ୍ଠି' },
  { id: 'skin', en: 'Skin', or: 'ଚର୍ମ' },
];

const SEVERITY_OPTIONS: Array<{
  id: SymptomSeverity;
  en: string;
  or: string;
  descEn: string;
  descOr: string;
  defaultScore: number;
}> = [
  {
    id: 'mild',
    en: 'Mild',
    or: 'ସାମାନ୍ୟ',
    descEn: 'Noticeable, daily tasks manageable',
    descOr: 'ଅଳ୍ପ ଅସୁବିଧା, ଦୈନନ୍ଦିନ କାମ ସମ୍ଭବ',
    defaultScore: 3,
  },
  {
    id: 'moderate',
    en: 'Moderate',
    or: 'ମଧ୍ୟମ',
    descEn: 'Uncomfortable, disrupts routine',
    descOr: 'ଅସ୍ୱସ୍ତି, କାମ ଓ ବିଶ୍ରାମରେ ବାଧା',
    defaultScore: 6,
  },
  {
    id: 'severe',
    en: 'Severe',
    or: 'ଗୁରୁତର',
    descEn: 'Intense, worsening, hard to tolerate',
    descOr: 'ତୀବ୍ର ଯନ୍ତ୍ରଣା କିମ୍ବା ବଢ଼ୁଥିବା ଅସୁବିଧା',
    defaultScore: 9,
  },
];

function getCareLevelStyle(level: CareLevel, isOr: boolean) {
  if (level === 'URGENT_CARE_NOW') {
    return {
      surface: 'bg-red-50 border-red-300 text-red-950',
      iconWrap: 'bg-red-600 text-white',
      kicker: isOr ? 'ଜରୁରୀ ଚିକିତ୍ସା ପରାମର୍ଶ' : 'Urgent Care Suggested',
      kickerColor: 'text-red-700',
      Icon: ShieldAlert,
    };
  }
  if (level === 'CLINIC_VISIT_ADVISED') {
    return {
      surface: 'bg-amber-50 border-amber-300 text-amber-950',
      iconWrap: 'bg-amber-600 text-white',
      kicker: isOr ? 'ଡାକ୍ତରଖାନା / କ୍ଲିନିକ୍ ପରାମର୍ଶ' : 'Clinic Visit Advised',
      kickerColor: 'text-amber-800',
      Icon: Building2,
    };
  }
  return {
    surface: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    iconWrap: 'bg-emerald-700 text-white',
    kicker: isOr ? 'ସାଧାରଣ ସ୍ୱାସ୍ଥ୍ୟ ଶିକ୍ଷା ଓ ଯତ୍ନ' : 'General Health Education',
    kickerColor: 'text-emerald-800',
    Icon: CheckCircle2,
  };
}

function formatLogTimestamp(iso: string, isOr: boolean): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(isOr ? 'or-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SymptomCheckerTab({
  lang,
  medicalId,
  onOpenEmergency,
}: SymptomCheckerTabProps) {
  const isOr = lang === 'or';

  // Form state
  const [activeCategory, setActiveCategory] = useState<'all' | SymptomCategory>('all');
  const [selectedSymptomIds, setSelectedSymptomIds] = useState<string[]>([]);
  const [customSymptoms, setCustomSymptoms] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [durationId, setDurationId] = useState<SymptomDurationId>('1_3_days');
  const [severity, setSeverity] = useState<SymptomSeverity>('mild');
  const [severityScore, setSeverityScore] = useState<number>(3);
  const [ageGroup, setAgeGroup] = useState<SymptomAgeGroup>('adult');
  const [selectedRedFlagIds, setSelectedRedFlagIds] = useState<string[]>([]);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [includeChronicContext, setIncludeChronicContext] = useState(
    Boolean(medicalId.chronicConditions?.trim())
  );

  // Result & history state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeEntry, setActiveEntry] = useState<SymptomLogEntry | null>(null);
  const [historyLogs, setHistoryLogs] = useState<SymptomLogEntry[]>(() => loadSymptomLogs());
  const [historyFilter, setHistoryFilter] = useState<'all' | CareLevel>('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  useEffect(() => {
    saveSymptomLogs(historyLogs);
  }, [historyLogs]);

  const filteredCatalog = useMemo(() => {
    if (activeCategory === 'all') return SYMPTOM_CATALOG;
    return SYMPTOM_CATALOG.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  const selectedSymptomLabels = useMemo(() => {
    const presetLabels = selectedSymptomIds
      .map((id) => SYMPTOM_CATALOG.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((s) => (isOr ? s.or : s.en));
    return [...presetLabels, ...customSymptoms];
  }, [selectedSymptomIds, customSymptoms, isOr]);

  const selectedRedFlagLabels = useMemo(() => {
    return selectedRedFlagIds
      .map((id) => RED_FLAG_SIGNS.find((f) => f.id === id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .map((f) => (isOr ? f.or : f.en));
  }, [selectedRedFlagIds, isOr]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return historyLogs;
    return historyLogs.filter((entry) => entry.result.careLevel === historyFilter);
  }, [historyLogs, historyFilter]);

  const hasRedFlags = selectedRedFlagIds.length > 0;
  const canSubmit = selectedSymptomLabels.length > 0 || additionalNotes.trim().length > 0;

  const toggleSymptom = (id: string) => {
    setSelectedSymptomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleRedFlag = (id: string) => {
    setSelectedRedFlagIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddCustomSymptom = () => {
    const cleaned = customInput.trim();
    if (!cleaned) return;
    if (!customSymptoms.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setCustomSymptoms((prev) => [...prev, cleaned.slice(0, 100)]);
    }
    setCustomInput('');
  };

  const handleSelectSeverity = (level: SymptomSeverity) => {
    setSeverity(level);
    const opt = SEVERITY_OPTIONS.find((s) => s.id === level);
    if (opt) setSeverityScore(opt.defaultScore);
  };

  const handleReset = () => {
    setSelectedSymptomIds([]);
    setCustomSymptoms([]);
    setCustomInput('');
    setDurationId('1_3_days');
    setSeverity('mild');
    setSeverityScore(3);
    setSelectedRedFlagIds([]);
    setAdditionalNotes('');
    setErrorMsg(null);
  };

  const handleLoadSample = () => {
    setSelectedSymptomIds(['fever', 'sore_throat', 'body_ache']);
    setCustomSymptoms([]);
    setDurationId('1_3_days');
    setSeverity('moderate');
    setSeverityScore(6);
    setAgeGroup('adult');
    setSelectedRedFlagIds([]);
    setAdditionalNotes(
      isOr
        ? 'ଗତକାଲି ସନ୍ଧ୍ୟାରୁ ହାଲୁକା ଜ୍ୱର ଓ ଗଳା ଦରଜ ଅଛି।'
        : 'Mild fever and scratchy throat since yesterday evening.'
    );
    setErrorMsg(null);
  };

  const handleCheckSymptoms = async () => {
    if (!canSubmit || isAnalyzing) return;
    setIsAnalyzing(true);
    setErrorMsg(null);

    const durationObj =
      DURATION_OPTIONS.find((d) => d.id === durationId) ?? DURATION_OPTIONS[1];
    const englishSymptoms = [
      ...selectedSymptomIds
        .map((id) => SYMPTOM_CATALOG.find((s) => s.id === id)?.en)
        .filter((s): s is string => Boolean(s)),
      ...customSymptoms,
    ];
    const englishRedFlags = selectedRedFlagIds
      .map((id) => RED_FLAG_SIGNS.find((f) => f.id === id)?.en)
      .filter((f): f is string => Boolean(f));

    try {
      const response = await fetch('/api/swasthya/symptom-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms: englishSymptoms,
          duration: durationObj.en,
          severity,
          severityScore,
          ageGroup,
          redFlags: englishRedFlags,
          additionalNotes: additionalNotes.trim(),
          chronicContext:
            includeChronicContext && medicalId.chronicConditions?.trim()
              ? medicalId.chronicConditions.trim()
              : '',
          lang,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not evaluate symptoms right now.');
      }

      const result = data as SymptomGuidanceResult;
      const newEntry: SymptomLogEntry = {
        id: `sym_${Date.now()}`,
        loggedAt: new Date().toISOString(),
        symptoms: selectedSymptomLabels,
        durationId,
        durationLabel: isOr ? durationObj.or : durationObj.en,
        severity,
        severityScore,
        ageGroup,
        redFlags: selectedRedFlagLabels,
        additionalNotes: additionalNotes.trim(),
        includedChronicContext: Boolean(
          includeChronicContext && medicalId.chronicConditions?.trim()
        ),
        result,
      };

      setActiveEntry(newEntry);
      setHistoryLogs((prev) => [newEntry, ...prev].slice(0, 40));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ଏବେ ସ୍ୱାସ୍ଥ୍ୟ ସୂଚନା ଆଣିବାରେ ଅସୁବିଧା ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Unable to fetch health education guidance right now. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteLog = (id: string) => {
    setHistoryLogs((prev) => prev.filter((item) => item.id !== id));
    if (activeEntry?.id === id) {
      setActiveEntry(null);
    }
  };

  const activeCareStyle = activeEntry
    ? getCareLevelStyle(activeEntry.result.careLevel, isOr)
    : null;

  return (
    <div className="space-y-6">
      {/* Prominent Medical Disclaimer Banner */}
      <section
        aria-label={isOr ? 'ଚିକିତ୍ସା ସତର୍କତା' : 'Medical Disclaimer'}
        className="rounded-2xl border border-rose-200 bg-rose-50/90 p-4 sm:p-5 text-rose-950"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-700 text-white flex items-center justify-center shrink-0 mt-0.5">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-rose-950">
              {isOr
                ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ଚିକିତ୍ସା ସୂଚନା (Medical Disclaimer)'
                : 'Important Medical Disclaimer'}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-rose-900">
              {isOr
                ? 'ଏହି AI ଲକ୍ଷଣ ଯାଞ୍ଚ ଉପକରଣ କେବଳ ସାଧାରଣ ସ୍ୱାସ୍ଥ୍ୟ ଶିକ୍ଷା ଓ ସୂଚନା ପାଇଁ ଉଦ୍ଦିଷ୍ଟ। ଏହା କୌଣସି ରୋଗର ଚିହ୍ନଟ (Diagnosis), ଚିକିତ୍ସା ପରାମର୍ଶ କିମ୍ବା ଔଷଧ ପ୍ରେସ୍କ୍ରିପ୍ସନ୍ ନୁହେଁ। ସଠିକ୍ ପରୀକ୍ଷା ଓ ଚିକିତ୍ସା ପାଇଁ ସର୍ବଦା ଯୋଗ୍ୟ ଡାକ୍ତର କିମ୍ବା ନିକଟସ୍ଥ PHC/CHC ଡାକ୍ତରଖାନା ସହ ପରାମର୍ଶ କରନ୍ତୁ। ଜରୁରୀ ପରିସ୍ଥିତିରେ ତୁରନ୍ତ ୧୦୮ ଆମ୍ବୁଲାନ୍ସକୁ କଲ୍ କରନ୍ତୁ।'
                : 'This AI Symptom Checker provides general health education and care-seeking guidance for informational purposes only. It is NOT a medical diagnosis, clinical advice, or a substitute for a qualified doctor. Never delay seeking professional medical care based on this tool. In a medical emergency, call 108 (Ambulance) or visit the nearest hospital immediately.'}
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Logger (7 cols) + Guidance Panel (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: SYMPTOM LOGGER */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-950">
                  {isOr ? 'ବର୍ତ୍ତମାନର ଲକ୍ଷଣ ପଞ୍ଜୀକରଣ' : 'Log Current Symptoms'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ଲକ୍ଷଣ, ସମୟସୀମା ଏବଂ ତୀବ୍ରତା ବାଛନ୍ତୁ'
                    : 'Select symptoms, how long they have lasted, and severity level'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {isOr ? 'ନମୁନା ଭରନ୍ତୁ' : 'Try Sample'}
            </button>
          </div>

          {/* 1. Symptom Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-slate-900">
                {isOr ? '୧. ଆପଣ କ’ଣ ଅନୁଭବ କରୁଛନ୍ତି?' : '1. What symptoms are you experiencing?'}
              </label>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {selectedSymptomLabels.length} {isOr ? 'ଚୟନିତ' : 'selected'}
              </span>
            </div>

            {/* Category filter tabs */}
            <div
              role="tablist"
              aria-label="Symptom categories"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-slate-100 rounded-xl"
            >
              {CATEGORY_TABS.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[36px] ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isOr ? cat.or : cat.en}
                  </button>
                );
              })}
            </div>

            {/* Symptom selectable grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredCatalog.map((item) => {
                const selected = selectedSymptomIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSymptom(item.id)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                      selected
                        ? 'bg-rose-800 text-white border-rose-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{isOr ? item.or : item.en}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 shrink-0 text-rose-200" />}
                  </button>
                );
              })}
            </div>

            {/* Add custom symptom */}
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSymptom();
                  }
                }}
                placeholder={
                  isOr
                    ? 'ଅନ୍ୟ କୌଣସି ଲକ୍ଷଣ ଲେଖନ୍ତୁ (ଯଥା: କାନ ଦରଜ)...'
                    : 'Add another symptom (e.g., earache, dry eyes)...'
                }
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 min-h-[44px]"
              />
              <button
                type="button"
                onClick={handleAddCustomSymptom}
                disabled={!customInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                {isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}
              </button>
            </div>

            {/* Active selected symptoms list with remove action */}
            {selectedSymptomLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {selectedSymptomIds.map((id) => {
                  const found = SYMPTOM_CATALOG.find((s) => s.id === id);
                  if (!found) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleSymptom(id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
                    >
                      <span>{isOr ? found.or : found.en}</span>
                      <X className="w-3.5 h-3.5 text-rose-700" />
                    </button>
                  );
                })}
                {customSymptoms.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() =>
                      setCustomSymptoms((prev) => prev.filter((item) => item !== sym))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    <span>{sym}</span>
                    <X className="w-3.5 h-3.5 text-slate-600" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2. Duration & Age Group */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <label
                htmlFor="symptom-duration"
                className="block text-sm font-bold text-slate-900"
              >
                {isOr ? '୨. କେତେ ଦିନ ଧରି ଅଛି?' : '2. How long has it lasted?'}
              </label>
              <select
                id="symptom-duration"
                value={durationId}
                onChange={(e) => setDurationId(e.target.value as SymptomDurationId)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500 min-h-[44px]"
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {isOr ? opt.or : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-bold text-slate-900">
                {isOr ? 'ବୟସ ବର୍ଗ' : 'Age Group'}
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'child', en: 'Child', or: 'ଶିଶୁ' },
                    { id: 'adult', en: 'Adult', or: 'ବୟସ୍କ' },
                    { id: 'senior', en: 'Senior', or: 'ବରିଷ୍ଠ' },
                  ] as const
                ).map((grp) => {
                  const active = ageGroup === grp.id;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setAgeGroup(grp.id)}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors min-h-[38px] whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isOr ? grp.or : grp.en}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Severity Selector + 1-10 Scale */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-slate-900">
                {isOr ? '୩. ଲକ୍ଷଣର ତୀବ୍ରତା (Severity)' : '3. Symptom Severity'}
              </label>
              <span className="text-xs font-bold text-slate-700 font-mono-tabular">
                {isOr ? 'ସ୍ତର' : 'Intensity'}: {severityScore}/10
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SEVERITY_OPTIONS.map((opt) => {
                const active = severity === opt.id;
                const activeClasses =
                  opt.id === 'severe'
                    ? 'bg-red-700 text-white border-red-800'
                    : opt.id === 'moderate'
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-emerald-700 text-white border-emerald-800';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectSeverity(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? activeClasses
                        : 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-sm font-bold">{isOr ? opt.or : opt.en}</div>
                    <div
                      className={`text-xs mt-0.5 leading-snug ${
                        active ? 'text-white/90' : 'text-slate-500'
                      }`}
                    >
                      {isOr ? opt.descOr : opt.descEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-1">
              <input
                type="range"
                min={1}
                max={10}
                value={severityScore}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSeverityScore(val);
                  if (val <= 3) setSeverity('mild');
                  else if (val <= 7) setSeverity('moderate');
                  else setSeverity('severe');
                }}
                aria-label={isOr ? 'ତୀବ୍ରତା ସ୍କେଲ୍ ୧ ରୁ ୧୦' : 'Severity scale 1 to 10'}
                className="w-full accent-rose-700 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono-tabular mt-1">
                <span>1 ({isOr ? 'ସାମାନ୍ୟ' : 'Mild'})</span>
                <span>5 ({isOr ? 'ମଧ୍ୟମ' : 'Moderate'})</span>
                <span>10 ({isOr ? 'ଅତ୍ୟଧିକ' : 'Severe'})</span>
              </div>
            </div>
          </div>

          {/* 4. Emergency Warning Signs Checklist */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {isOr
                  ? '୪. ଜରୁରୀ ସତର୍କତା ଲକ୍ଷଣ ଯାଞ୍ଚ (ଯଦି ଥାଏ ବାଛନ୍ତୁ)'
                  : '4. Urgent Warning Signs Check (select if present)'}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ଏଥିରୁ କୌଣସିଟି ଥିଲେ ବିଳମ୍ବ ନ କରି ଡାକ୍ତରୀ ସହାୟତା ନିଅନ୍ତୁ।'
                  : 'If any of these apply, prompt in-person medical evaluation is strongly advised.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RED_FLAG_SIGNS.map((flag) => {
                const checked = selectedRedFlagIds.includes(flag.id);
                return (
                  <label
                    key={flag.id}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'bg-red-50 border-red-300 text-red-950 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRedFlag(flag.id)}
                      className="mt-0.5 w-4 h-4 accent-red-600 shrink-0 cursor-pointer"
                    />
                    <span className="leading-snug">{isOr ? flag.or : flag.en}</span>
                  </label>
                );
              })}
            </div>

            {/* Immediate Escalation Banner if any Red Flag is checked */}
            {hasRedFlags && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-red-950">
                    <p className="font-bold">
                      {isOr
                        ? 'ଜରୁରୀ ସତର୍କତା ଲକ୍ଷଣ ଚୟନ ହୋଇଛି — ତୁରନ୍ତ ଡାକ୍ତରୀ ସହାୟତା ନିଅନ୍ତୁ'
                        : 'Urgent warning sign selected — seek medical care promptly'}
                    </p>
                    <p className="text-red-900 mt-1">
                      {isOr
                        ? 'ଦୟାକରି ଘରେ ଅପେକ୍ଷା ନ କରି ନିକଟସ୍ଥ ଡାକ୍ତରଖାନା ଯାଆନ୍ତୁ କିମ୍ବା ୧୦୮ ଆମ୍ବୁଲାନ୍ସକୁ କଲ୍ କରନ୍ତୁ।'
                        : 'Please do not rely solely on home care. Contact a doctor, visit the nearest emergency facility, or call 108 Ambulance.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="tel:108"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-700 text-white text-xs sm:text-sm font-bold hover:bg-red-800 whitespace-nowrap min-h-[44px]"
                  >
                    <PhoneCall className="w-4 h-4" />
                    {isOr ? '୧୦୮ ଆମ୍ବୁଲାନ୍ସ କଲ୍ କରନ୍ତୁ' : 'Call 108 Ambulance'}
                  </a>
                  <button
                    type="button"
                    onClick={onOpenEmergency}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-red-300 text-red-900 text-xs sm:text-sm font-semibold hover:bg-red-100 cursor-pointer whitespace-nowrap min-h-[44px]"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    {isOr ? 'ଜରୁରୀକାଳୀନ ନମ୍ବର ଦେଖନ୍ତୁ' : 'Open Emergency Care'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 5. Additional Context & Chronic Condition Opt-In */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <label
              htmlFor="symptom-notes"
              className="block text-sm font-bold text-slate-900"
            >
              {isOr
                ? '୫. ଅତିରିକ୍ତ ବିବରଣୀ (ଐଚ୍ଛିକ)'
                : '5. Additional Details (Optional)'}
            </label>
            <textarea
              id="symptom-notes"
              rows={3}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              maxLength={600}
              placeholder={
                isOr
                  ? 'ଯଥା: କେବେ ଆରମ୍ଭ ହେଲା, ତାପମାତ୍ରା କେତେ ଅଛି, କ’ଣ କଲେ ବଢ଼ୁଛି କିମ୍ବା କମୁଛି...'
                  : 'e.g., When it started, temperature reading if measured, anything that makes it better or worse...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />

            {medicalId.chronicConditions?.trim() && (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeChronicContext}
                  onChange={(e) => setIncludeChronicContext(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-rose-700 shrink-0 cursor-pointer"
                />
                <span>
                  {isOr
                    ? `ମୋର ସୁରକ୍ଷିତ Medical ID ରୁ ଦୀର୍ଘକାଳୀନ ରୋଗ ସୂଚନା ସାମିଲ କରନ୍ତୁ: ${medicalId.chronicConditions}`
                    : `Include saved chronic conditions from Medical ID for context: ${medicalId.chronicConditions}`}
                </span>
              </label>
            )}
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleCheckSymptoms}
              disabled={!canSubmit || isAnalyzing}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-800 text-white text-sm font-bold hover:bg-rose-900 disabled:opacity-45 cursor-pointer transition-colors whitespace-nowrap min-h-[48px]"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isOr ? 'ବିଶ୍ଳେଷଣ ଚାଲିଛି...' : 'Preparing Guidance...'}
                </>
              ) : (
                <>
                  <Stethoscope className="w-4 h-4" />
                  {isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ ସୂଚନା ଓ ପରାମର୍ଶ ପାଆନ୍ତୁ' : 'Get Health Guidance'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={isAnalyzing}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap min-h-[48px]"
            >
              <RotateCcw className="w-4 h-4" />
              {isOr ? 'ରିସେଟ୍' : 'Reset'}
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: AI HEALTH EDUCATION & CARE GUIDANCE PANEL */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-950">
                {isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ ଶିକ୍ଷା ଓ ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ' : 'Health Education & Next Steps'}
              </h3>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ତୀବ୍ରତା ଓ ସମୟସୀମା ଆଧାରିତ ସାଧାରଣ ସୂଚନା'
                  : 'Educational overview based on severity and duration'}
              </p>
            </div>
            {activeEntry?.result.spokenSummary && (
              <ReadAloudButton
                text={activeEntry.result.spokenSummary}
                lang={lang}
                labelOverride={isOr ? 'ଶୁଣନ୍ତୁ' : 'Listen'}
              />
            )}
          </div>

          {/* Error State */}
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                <span>{isOr ? 'ଅସୁବିଧା ହେଲା' : 'Could not complete check'}</span>
              </div>
              <p className="text-xs leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {/* Loading Skeleton */}
          {isAnalyzing && (
            <div className="space-y-4 py-2" aria-live="polite">
              <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
              <div className="space-y-2">
                <div className="h-4 w-2/5 rounded bg-slate-100 animate-pulse" />
                <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-1/2 rounded bg-slate-100 animate-pulse" />
                <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            </div>
          )}

          {/* Empty State */}
          {!isAnalyzing && !activeEntry && !errorMsg && (
            <div className="py-6 space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  {isOr
                    ? 'ଲକ୍ଷଣ ପଞ୍ଜୀକରଣ କରି ସାଧାରଣ ସ୍ୱାସ୍ଥ୍ୟ ସୂଚନା ପାଆନ୍ତୁ'
                    : 'Log your symptoms to view educational guidance'}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {isOr
                    ? 'ଆପଣଙ୍କ ବର୍ତ୍ତମାନର ଲକ୍ଷଣ, କେତେ ଦିନ ଧରି ଅଛି ଓ ତୀବ୍ରତା ବାଛନ୍ତୁ। ଏହା ସାଧାରଣ ଘରୋଇ ଯତ୍ନ ସୂଚନା କିମ୍ବା ଡାକ୍ତରଖାନା ଯିବାର ଆବଶ୍ୟକତା ବିଷୟରେ ସ୍ପଷ୍ଟ ପଥପ୍ରଦର୍ଶନ ଦେବ।'
                    : 'Select what you are feeling, how long it has lasted, and how intense it is. You will receive general health education, safe comfort practices, and clear guidance on when to visit a clinic.'}
                </p>
              </div>
              <ol className="space-y-2.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <li className="flex gap-2.5">
                  <span className="font-mono-tabular font-bold text-rose-700">01.</span>
                  <span>
                    {isOr
                      ? 'ସାଧାରଣ ଲକ୍ଷଣ ବାଛନ୍ତୁ କିମ୍ବା ନିଜ ଭାଷାରେ ଯୋଡ଼ନ୍ତୁ'
                      : 'Choose current symptoms or add your own'}
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono-tabular font-bold text-rose-700">02.</span>
                  <span>
                    {isOr
                      ? 'ସମୟସୀମା, ତୀବ୍ରତା ଏବଂ ଜରୁରୀ ସତର୍କତା ଲକ୍ଷଣ ଯାଞ୍ଚ କରନ୍ତୁ'
                      : 'Set duration, severity (1–10), and review warning signs'}
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono-tabular font-bold text-rose-700">03.</span>
                  <span>
                    {isOr
                      ? 'ଡାକ୍ତରଙ୍କୁ ପଚାରିବା ପ୍ରଶ୍ନ ଓ ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ ସଞ୍ଚୟ କରନ୍ତୁ'
                      : 'Review care guidance, clinic signs, and doctor visit questions'}
                  </span>
                </li>
              </ol>
            </div>
          )}

          {/* Populated Guidance Result */}
          {!isAnalyzing && activeEntry && activeCareStyle && (
            <div className="space-y-5">
              {/* Care Level Callout */}
              <div className={`rounded-xl border p-4 space-y-2.5 ${activeCareStyle.surface}`}>
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCareStyle.iconWrap}`}
                  >
                    <activeCareStyle.Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs font-bold ${activeCareStyle.kickerColor}`}>
                      {activeCareStyle.kicker}
                    </div>
                    <h4 className="text-sm sm:text-base font-bold mt-0.5 leading-snug">
                      {activeEntry.result.careHeadline}
                    </h4>
                  </div>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed opacity-95">
                  {activeEntry.result.careSummary}
                </p>
                {activeEntry.result.recommendedFacilityType && (
                  <div className="pt-2 border-t border-black/10 text-xs font-semibold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{activeEntry.result.recommendedFacilityType}</span>
                  </div>
                )}

                {activeEntry.result.careLevel !== 'SELF_CARE_EDUCATION' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {activeEntry.result.careLevel === 'URGENT_CARE_NOW' && (
                      <a
                        href="tel:108"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-700 text-white text-xs font-bold hover:bg-red-800 whitespace-nowrap min-h-[40px]"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        {isOr ? '୧୦୮ ଆମ୍ବୁଲାନ୍ସ' : 'Call 108'}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={onOpenEmergency}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 border border-black/15 text-slate-900 text-xs font-semibold hover:bg-white cursor-pointer whitespace-nowrap min-h-[40px]"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {isOr ? 'ଜରୁରୀକାଳୀନ ସେବା ଓ ଡାକ୍ତରଖାନା' : 'Emergency & Clinic Contacts'}
                    </button>
                  </div>
                )}
              </div>

              {/* Logged Summary Metadata (unboxed text with separators) */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono-tabular">
                  {formatLogTimestamp(activeEntry.loggedAt, isOr)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeEntry.durationLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {isOr ? 'ତୀବ୍ରତା' : 'Severity'} {activeEntry.severityScore}/10
                </span>
              </div>

              {/* Educational Context */}
              {activeEntry.result.educationalContext.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <h5 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-rose-700" />
                    {isOr ? 'ସାଧାରଣ ସ୍ୱାସ୍ଥ୍ୟ ଶିକ୍ଷା' : 'General Health Education'}
                  </h5>
                  <div className="space-y-2.5">
                    {activeEntry.result.educationalContext.map((item, idx) => (
                      <div key={idx} className="text-xs sm:text-sm space-y-0.5">
                        <div className="font-semibold text-slate-900">{item.topic}</div>
                        <p className="text-slate-600 leading-relaxed">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Safe Home Comfort & Monitoring */}
              {activeEntry.result.homeComfortTips.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <h5 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-emerald-700" />
                    {isOr ? 'ସୁରକ୍ଷିତ ଘରୋଇ ଯତ୍ନ ଓ ପର୍ଯ୍ୟବେକ୍ଷଣ' : 'Safe Comfort & Monitoring Tips'}
                  </h5>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                    {activeEntry.result.homeComfortTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-700 font-bold mt-0.5">•</span>
                        <span className="leading-relaxed">{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* When to Visit a Clinic */}
              {activeEntry.result.whenToVisitClinic.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <h5 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-amber-700" />
                    {isOr ? 'କେବେ ଡାକ୍ତରଖାନା / କ୍ଲିନିକ୍ ଯିବେ' : 'When to Visit a Clinic'}
                  </h5>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                    {activeEntry.result.whenToVisitClinic.map((sign, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-amber-700 font-bold mt-0.5">•</span>
                        <span className="leading-relaxed">{sign}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Questions to Ask Doctor */}
              {activeEntry.result.questionsForDoctor.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <h5 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-slate-700" />
                    {isOr ? 'ଡାକ୍ତରଙ୍କୁ ପଚାରିବା ପାଇଁ ପ୍ରଶ୍ନ' : 'Helpful Questions for Your Doctor'}
                  </h5>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                    {activeEntry.result.questionsForDoctor.map((q, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono-tabular text-xs font-bold text-slate-400 mt-0.5">
                          {idx + 1}.
                        </span>
                        <span className="leading-relaxed">{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Footer Reminder */}
              <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                <span>
                  {isOr
                    ? 'କେବଳ ଶିକ୍ଷାଗତ ସୂଚନା। ବିନା ଡାକ୍ତରୀ ପରାମର୍ଶରେ କୌଣସି ଆଣ୍ଟିବାୟୋଟିକ୍ କିମ୍ବା ଔଷଧ ଆରମ୍ଭ କରନ୍ତୁ ନାହିଁ।'
                    : 'Educational guidance only — not a diagnosis. Do not start antibiotics or prescription drugs without consulting a qualified healthcare professional.'}
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* PERSONAL SYMPTOM LOG HISTORY */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-rose-700" />
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {isOr ? 'ସୁରକ୍ଷିତ ଲକ୍ଷଣ ଇତିହାସ' : 'Personal Symptom Check-In Log'}
              </h3>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଡାକ୍ତରଙ୍କୁ ଦେଖାଇବା ପାଇଁ ଆପଣଙ୍କ ପୂର୍ବ ଲକ୍ଷଣ ବିବରଣୀ ଏଠାରେ ସଞ୍ଚିତ ରହେ'
                  : 'Stored privately on this device to share timeline details during a clinic visit'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', en: 'All', or: 'ସବୁ' },
                { id: 'SELF_CARE_EDUCATION', en: 'Education', or: 'ସାଧାରଣ' },
                { id: 'CLINIC_VISIT_ADVISED', en: 'Clinic', or: 'କ୍ଲିନିକ୍' },
                { id: 'URGENT_CARE_NOW', en: 'Urgent', or: 'ଜରୁରୀ' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHistoryFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[34px] ${
                  historyFilter === f.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? f.or : f.en}
              </button>
            ))}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            {isOr
              ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଲକ୍ଷଣ ଯାଞ୍ଚ ପଞ୍ଜୀକୃତ ହୋଇନାହିଁ।'
              : 'No symptom check-ins logged yet. Your completed check-ins will appear here for future reference.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredHistory.map((entry) => {
              const style = getCareLevelStyle(entry.result.careLevel, isOr);
              const isExpanded = expandedHistoryId === entry.id;
              return (
                <div key={entry.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-bold ${style.kickerColor}`}>
                          {style.kicker}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500 font-mono-tabular">
                          {formatLogTimestamp(entry.loggedAt, isOr)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-600">{entry.durationLabel}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-600 font-mono-tabular">
                          {isOr ? 'ତୀବ୍ରତା' : 'Severity'} {entry.severityScore}/10
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900">
                        {entry.symptoms.length > 0
                          ? entry.symptoms.join(', ')
                          : entry.additionalNotes}
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2">
                        {entry.result.careHeadline} — {entry.result.careSummary}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveEntry(entry);
                          setExpandedHistoryId(isExpanded ? null : entry.id);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                      >
                        {isOr ? 'ଦେଖନ୍ତୁ' : 'View'}
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(entry.id)}
                        aria-label={isOr ? 'ବିଲୋପ କରନ୍ତୁ' : 'Delete log entry'}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-700 space-y-2">
                      {entry.additionalNotes && (
                        <p>
                          <span className="font-semibold text-slate-900">
                            {isOr ? 'ଅତିରିକ୍ତ ବିବରଣୀ: ' : 'Notes: '}
                          </span>
                          {entry.additionalNotes}
                        </p>
                      )}
                      {entry.result.whenToVisitClinic.length > 0 && (
                        <div>
                          <span className="font-semibold text-slate-900">
                            {isOr ? 'ଡାକ୍ତରଖାନା ଯିବାର ସଙ୍କେତ: ' : 'Clinic triggers: '}
                          </span>
                          {entry.result.whenToVisitClinic.join(' · ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
