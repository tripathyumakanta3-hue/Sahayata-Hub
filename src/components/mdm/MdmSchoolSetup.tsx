import { useEffect, useState } from 'react';
import {
  Building2,
  CheckSquare,
  Square,
  Users,
  SlidersHorizontal,
  RotateCcw,
  Plus,
  Trash2,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Lock,
  Save,
  Unlock,
  AlertTriangle,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  DEFAULT_UNIT_RATES,
  MDM_SECTIONS,
  MONTH_NAMES_EN,
  MONTH_NAMES_OR,
  cloneDefaultSectionNorms,
  getEnabledSections,
  getTotalEnrolment,
  type CchMember,
  type EnrolmentBreakdown,
  type MdmSectionId,
  type MdmSetupLockMeta,
  type MdmStoreState,
  type SectionNormConfig,
} from '../../utils/mdmEngine';

interface MdmSchoolSetupProps {
  lang: Language;
  state: MdmStoreState;
  currentRole: string;
  currentUserName: string;
  currentSchoolId: string;
  onUpdateState: (updater: (prev: MdmStoreState) => MdmStoreState) => void;
  onSaveLockedSetup: (draftState: MdmStoreState, lockMeta: MdmSetupLockMeta) => void;
  onChangeMonthYear: (year: number, month: number) => void;
  onProceedToToday: () => void;
  onOpenPrimarySchoolSetup?: () => void;
}

export function MdmSchoolSetup({
  lang,
  state: savedState,
  currentRole,
  currentUserName,
  currentSchoolId,
  onSaveLockedSetup,
  onChangeMonthYear,
  onProceedToToday,
  onOpenPrimarySchoolSetup,
}: MdmSchoolSetupProps) {
  const isOr = lang === 'or';
  const [resetBanner, setResetBanner] = useState(false);
  const [draftState, setDraftState] = useState<MdmStoreState>(savedState);
  const [isDirty, setIsDirty] = useState(false);
  const [editUnlocked, setEditUnlocked] = useState(() => !savedState.setupLock?.locked);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [unsavedWarning, setUnsavedWarning] = useState(false);

  const lockMeta = savedState.setupLock;
  const isLocked = Boolean(lockMeta?.locked) && !editUnlocked;
  const canUnlock =
    !lockMeta?.locked ||
    currentRole === 'developer' ||
    currentRole === 'admin' ||
    currentRole === lockMeta.lockedByRole;

  const state = isLocked ? savedState : draftState;

  // Always keep sections, enrolment totals, school name & UDISE live-synced from primary School Setup
  // without overwriting local MDM operational edits (cook/CCH details, bank account, funds, norms, etc.)
  useEffect(() => {
    setDraftState((prev) => {
      const sameSections =
        JSON.stringify(prev.enabledSections) === JSON.stringify(savedState.enabledSections);
      const sameEnrolment =
        JSON.stringify(prev.enrolment) === JSON.stringify(savedState.enrolment);
      const sameSchool =
        prev.profile.schoolName === savedState.profile.schoolName &&
        prev.profile.udiseCode === savedState.profile.udiseCode;
      if (sameSections && sameEnrolment && sameSchool) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          schoolName: savedState.profile.schoolName,
          udiseCode: savedState.profile.udiseCode,
        },
        enabledSections: savedState.enabledSections,
        enrolment: savedState.enrolment,
      };
    });
  }, [savedState.enabledSections, savedState.enrolment, savedState.profile.schoolName, savedState.profile.udiseCode]);

  const onUpdateState = (updater: (prev: MdmStoreState) => MdmStoreState) => {
    if (isLocked) return;
    setDraftState((prev) => updater(prev));
    setIsDirty(true);
    setUnsavedWarning(false);
  };

  const handleMandatorySave = () => {
    const schoolId =
      draftState.profile.udiseCode?.trim() || currentSchoolId || 'default-school';
    if (!draftState.profile.schoolName.trim()) {
      setSaveNotice(
        isOr ? 'ଦୟାକରି ବିଦ୍ୟାଳୟର ନାମ ଦିଅନ୍ତୁ।' : 'Please enter the School Name before saving.'
      );
      return;
    }
    const nextLock: MdmSetupLockMeta = {
      locked: true,
      schoolId,
      lockedByRole: currentRole,
      lockedByName: currentUserName,
      lockedAt: new Date().toISOString(),
    };
    onSaveLockedSetup(draftState, nextLock);
    setIsDirty(false);
    setUnsavedWarning(false);
    setEditUnlocked(false);
    setSaveNotice(
      isOr
        ? `ସେଟଅପ୍ ସଫଳତାର ସହ ସେଭ୍ ଓ School ID (${schoolId}) ରେ ଲକ୍ ହେଲା।`
        : `School setup saved and locked to School ID (${schoolId}).`
    );
    window.setTimeout(() => setSaveNotice(null), 4000);
  };

  const handleProceedClick = () => {
    if (isDirty) {
      setUnsavedWarning(true);
      return;
    }
    onProceedToToday();
  };

  const enabledSections = getEnabledSections(state);
  const enabledCount = enabledSections.length;

  const yearOptions = [state.profile.year - 1, state.profile.year, state.profile.year + 1];

  const updateProfileField = <K extends keyof MdmStoreState['profile']>(
    field: K,
    value: MdmStoreState['profile'][K]
  ) => {
    onUpdateState((prev) => {
      const nextProfile = { ...prev.profile, [field]: value };
      if (field === 'block' || field === 'district') {
        const blk = field === 'block' ? String(value).trim() : nextProfile.block.trim();
        const dist = field === 'district' ? String(value).trim() : nextProfile.district.trim();
        nextProfile.blockDistrict = [blk ? `${blk} Block` : '', dist]
          .filter(Boolean)
          .join(', ');
      }
      return {
        ...prev,
        profile: nextProfile,
      };
    });
  };

  const toggleSection = (sectionId: MdmSectionId) => {
    onUpdateState((prev) => {
      const currentlyOn = Boolean(prev.enabledSections[sectionId]);
      const currentEnabledCount = MDM_SECTIONS.filter((s) => prev.enabledSections[s.id]).length;
      // Keep at least one section enabled at all times
      if (currentlyOn && currentEnabledCount <= 1) return prev;
      return {
        ...prev,
        enabledSections: {
          ...prev.enabledSections,
          [sectionId]: !currentlyOn,
        },
      };
    });
  };

  const updateEnrolmentCell = (
    sec: MdmSectionId,
    field: keyof EnrolmentBreakdown,
    value: number
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      enrolment: {
        ...prev.enrolment,
        [sec]: {
          ...prev.enrolment[sec],
          [field]: Math.max(0, Math.round(value)),
        },
      },
    }));
  };

  const updateOpeningRice = (sec: MdmSectionId, value: number) => {
    onUpdateState((prev) => ({
      ...prev,
      riceStock: {
        ...prev.riceStock,
        openingKg: {
          ...prev.riceStock.openingKg,
          [sec]: Math.max(0, value),
        },
      },
    }));
  };

  const updateOpeningFund = (sec: MdmSectionId, value: number) => {
    onUpdateState((prev) => ({
      ...prev,
      funds: {
        ...prev.funds,
        [sec]: {
          ...prev.funds[sec],
          openingRs: Math.max(0, value),
        },
      },
    }));
  };

  const updateSectionNorm = (
    sec: MdmSectionId,
    field: keyof SectionNormConfig,
    value: number
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      sectionNorms: {
        ...prev.sectionNorms,
        [sec]: {
          ...prev.sectionNorms[sec],
          [field]: Math.max(0, value),
        },
      },
    }));
  };

  const handleResetNormsAndRates = () => {
    onUpdateState((prev) => ({
      ...prev,
      sectionNorms: cloneDefaultSectionNorms(),
      rates: { ...DEFAULT_UNIT_RATES },
    }));
    setResetBanner(true);
    window.setTimeout(() => setResetBanner(false), 3000);
  };

  const updateCch = (id: string, patch: Partial<CchMember>) => {
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const addCchRow = () => {
    const idx = state.cchList.length + 1;
    const newMember: CchMember = {
      id: `cch-${Date.now()}`,
      name: `Cook-Cum-Helper ${idx}`,
      gender: 'F',
      category: 'OBC',
      isBpl: true,
      paymentMode: 'Bank Transfer',
      monthlyHonorariumRs: 3000,
      isTrained: true,
      bankAccountOrPhone: '',
    };
    onUpdateState((prev) => ({
      ...prev,
      cchList: [...prev.cchList, newMember],
    }));
  };

  const removeCchRow = (id: string) => {
    if (state.cchList.length <= 1) return;
    onUpdateState((prev) => ({
      ...prev,
      cchList: prev.cchList.filter((c) => c.id !== id),
    }));
  };

  // Totals for Enrolment & Opening Balances summary row
  const totalsSummary = enabledSections.reduce(
    (acc, sec) => {
      const e = state.enrolment[sec.id];
      acc.scBoys += e.scBoys;
      acc.scGirls += e.scGirls;
      acc.stBoys += e.stBoys;
      acc.stGirls += e.stGirls;
      acc.othersBoys += e.othersBoys;
      acc.othersGirls += e.othersGirls;
      acc.enrolled += getTotalEnrolment(e);
      acc.openingRiceKg += state.riceStock.openingKg[sec.id] || 0;
      acc.openingFundRs += state.funds[sec.id].openingRs || 0;
      return acc;
    },
    {
      scBoys: 0,
      scGirls: 0,
      stBoys: 0,
      stGirls: 0,
      othersBoys: 0,
      othersGirls: 0,
      enrolled: 0,
      openingRiceKg: 0,
      openingFundRs: 0,
    }
  );

  const totalCchHonorarium = state.cchList.reduce(
    (sum, c) => sum + (Number(c.monthlyHonorariumRs) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Step Header + Mandatory Save & Lock Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-2">
              <span>{isOr ? 'ସୋପାନ ୧ · ବିଦ୍ୟାଳୟ ମାଷ୍ଟର ସେଟଅପ୍' : 'Step 1 of 2 · School Master Setup'}</span>
              {lockMeta?.locked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-[11px] font-extrabold">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>{isOr ? 'ଲକ୍ ହୋଇଛି' : 'Locked'}: {lockMeta.schoolId}</span>
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-950">
              {isOr
                ? 'ବିଦ୍ୟାଳୟ ବିବରଣୀ, ସକ୍ରିୟ ବିଭାଗ, ନିୟମ ଓ ପାଚିକା ତାଲିକା'
                : 'School Setup & Editable Master Settings'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {isOr
                ? 'ସେଟଅପ୍ ସୁରକ୍ଷିତ ରଖିବା ପାଇଁ "Save" ବଟନ୍ କ୍ଲିକ୍ କରନ୍ତୁ। ଥରେ ସେଭ୍ ହେଲେ ଏହା ସେହି School ID ରେ ଲକ୍ ରହିବ।'
                : 'Click "Save" to permanently lock this setup to the School ID and prevent accidental overrides by other roles.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isLocked ? (
              canUnlock ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftState(savedState);
                    setEditUnlocked(true);
                    setIsDirty(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 px-4 py-2.5 text-sm font-bold cursor-pointer min-h-[44px]"
                >
                  <Unlock className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ଅନଲକ୍ ଓ ସମ୍ପାଦନ' : 'Unlock & Edit'}</span>
                </button>
              ) : null
            ) : (
              <button
                type="button"
                onClick={handleMandatorySave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-sm font-extrabold cursor-pointer min-h-[44px] shadow-sm"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'Save (ସେଭ୍ ଓ ଲକ୍)' : 'Save & Lock Setup'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleProceedClick}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-emerald-950 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <span>{isOr ? 'ଆଜିର ଉପସ୍ଥାନକୁ ଯାଆନ୍ତୁ' : "Go to Today's Attendance"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{saveNotice}</span>
          </div>
        )}

        {unsavedWarning && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-950 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {isOr
                ? 'ଅସଂରକ୍ଷିତ ପରିବର୍ତ୍ତନ ଅଛି। ଆଗକୁ ଯିବା ପୂର୍ବରୁ ଦୟାକରି "Save" ବଟନ୍ କ୍ଲିକ୍ କରନ୍ତୁ।'
                : 'You have unsaved changes. Please click "Save & Lock Setup" before proceeding.'}
            </span>
          </div>
        )}

        {isLocked && lockMeta && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 flex flex-wrap items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-800 shrink-0" />
            <span>
              {isOr
                ? `ଏହି ବିଦ୍ୟାଳୟ ସେଟଅପ୍ School ID (${lockMeta.schoolId}) ରେ ${lockMeta.lockedByName} (${lockMeta.lockedByRole}) ଙ୍କ ଦ୍ୱାରା ଲକ୍ ହୋଇଛି।`
                : `Locked to School ID ${lockMeta.schoolId} by ${lockMeta.lockedByName} (${lockMeta.lockedByRole}).`}
            </span>
            {!canUnlock && (
              <span className="text-red-700 font-bold">
                {isOr ? '· ଅନ୍ୟ ଭୂମିକା ପାଇଁ ସମ୍ପାଦନ ବନ୍ଦ।' : '· Read-only for your role.'}
              </span>
            )}
          </div>
        )}
      </section>

      <fieldset disabled={isLocked} className={`space-y-6 ${isLocked ? 'opacity-80' : ''}`}>

      {/* 1. SCHOOL & OFFICIAL DETAILS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Building2 className="w-4 h-4 text-emerald-800 shrink-0" />
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? '୧. ବିଦ୍ୟାଳୟ ଓ ସରକାରୀ ବିବରଣୀ' : '1. School & Official Details'}
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ' : 'School Name'}
            </label>
            <input
              type="text"
              value={state.profile.schoolName}
              onChange={(e) => updateProfileField('schoolName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ଗ୍ରାମ ପଞ୍ଚାୟତ (G.P.)' : 'Gram Panchayat (G.P.)'}
            </label>
            <input
              type="text"
              value={state.profile.gramPanchayat}
              onChange={(e) => updateProfileField('gramPanchayat', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'କ୍ଲଷ୍ଟର (Cluster)' : 'Cluster'}
            </label>
            <input
              type="text"
              value={state.profile.cluster}
              onChange={(e) => updateProfileField('cluster', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ବ୍ଲକ୍ (Block)' : 'Block'}
            </label>
            <input
              type="text"
              value={state.profile.block}
              onChange={(e) => updateProfileField('block', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ଜିଲ୍ଲା (District)' : 'District'}
            </label>
            <input
              type="text"
              value={state.profile.district}
              onChange={(e) => updateProfileField('district', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'UDISE ବିଦ୍ୟାଳୟ କୋଡ୍' : 'UDISE School Code'}
            </label>
            <input
              type="text"
              value={state.profile.udiseCode}
              onChange={(e) => updateProfileField('udiseCode', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'MDM ବ୍ୟାଙ୍କ ଆକାଉଣ୍ଟ ନମ୍ବର' : 'MDM Bank Account Number'}
            </label>
            <input
              type="text"
              value={state.profile.mdmBankAccountNo}
              onChange={(e) => updateProfileField('mdmBankAccountNo', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ପରିଚାଳନା ପ୍ରକାର' : 'Management Type'}
            </label>
            <select
              value={state.profile.managementType}
              onChange={(e) =>
                updateProfileField(
                  'managementType',
                  e.target.value as 'HM & SHG' | 'HM' | 'SHG'
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 min-h-[44px]"
            >
              <option value="HM & SHG">HM &amp; SHG</option>
              <option value="HM">HM</option>
              <option value="SHG">SHG</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ନାମ' : 'Head Master Name'}
            </label>
            <input
              type="text"
              value={state.profile.hmName}
              onChange={(e) => updateProfileField('hmName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ଫୋନ୍ ନଂ' : 'Head Master Phone Number'}
            </label>
            <input
              type="tel"
              value={state.profile.hmPhone}
              onChange={(e) => updateProfileField('hmPhone', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'SMC ସଭାପତିଙ୍କ ନାମ' : 'SMC Chairperson Name'}
            </label>
            <input
              type="text"
              value={state.profile.smcChairpersonName}
              onChange={(e) => updateProfileField('smcChairpersonName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ମାସ (Month)' : 'Billing Month'}
            </label>
            <select
              value={state.profile.month}
              onChange={(e) => onChangeMonthYear(state.profile.year, Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 min-h-[44px]"
            >
              {MONTH_NAMES_EN.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {isOr ? `${MONTH_NAMES_OR[idx]} (${m})` : m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr ? 'ବର୍ଷ (Year)' : 'Billing Year'}
            </label>
            <select
              value={state.profile.year}
              onChange={(e) => onChangeMonthYear(Number(e.target.value), state.profile.month)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-950 min-h-[44px]"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 2. ACTIVE SECTIONS (LIVE-SYNCED FROM PRIMARY SCHOOL SETUP) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-base font-bold text-slate-950">
              {isOr ? '୨. ବିଦ୍ୟାଳୟରେ ସକ୍ରିୟ ବିଭାଗ (ସ୍କୁଲ୍ ସେଟଅପ୍ ସହିତ ସିଙ୍କ୍)' : '2. Active MDM Sections (Synced from School Setup)'}
            </h4>
            <p className="text-xs text-slate-600">
              {isOr
                ? 'ବିଭାଗ ଓ ନାମଲେଖା ସଂଖ୍ୟା ମୁଖ୍ୟ "ସ୍କୁଲ୍ ସେଟଅପ୍" ରୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସିଙ୍କ୍ ହୁଏ। ରୋଷେୟା/CCH, ବ୍ୟାଙ୍କ ଓ ଅନ୍ୟାନ୍ୟ ତଥ୍ୟ ସୁରକ୍ଷିତ ରହେ।'
                : 'Active sections and enrollment counts are live-bound to primary School Setup. All MDM metadata (cook/CCH details, bank account, funds, rates) is preserved.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono-tabular font-bold text-emerald-900">
              {MDM_SECTIONS.filter((s) => state.enabledSections[s.id]).length} / 4 {isOr ? 'ସକ୍ରିୟ' : 'Active'}
            </span>
            {onOpenPrimarySchoolSetup && (
              <button
                type="button"
                onClick={onOpenPrimarySchoolSetup}
                className="rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {isOr ? 'ସ୍କୁଲ୍ ସେଟଅପ୍‌ରେ ବଦଳାନ୍ତୁ' : 'Edit in School Setup'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MDM_SECTIONS.map((sec) => {
            const checked = Boolean(state.enabledSections[sec.id]);
            const enrolled = getTotalEnrolment(state.enrolment[sec.id]);
            return (
              <div
                key={sec.id}
                className={`text-left rounded-xl border p-4 flex items-start gap-3 min-h-[76px] ${
                  checked
                    ? 'border-emerald-700 bg-emerald-50/70 text-slate-950'
                    : 'border-slate-200 bg-slate-50/70 text-slate-400'
                }`}
              >
                <span className="mt-0.5 shrink-0">
                  {checked ? (
                    <CheckSquare className="w-5 h-5 text-emerald-800" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-300" />
                  )}
                </span>
                <span className="space-y-0.5">
                  <span className="block text-sm font-bold">
                    {isOr ? sec.labelOr : sec.labelEn}
                  </span>
                  <span className="block text-xs font-mono-tabular text-slate-600">
                    {checked
                      ? `${isOr ? 'ନାମଲେଖା' : 'Enrolled'}: ${enrolled}`
                      : isOr
                      ? 'ସକ୍ରିୟ ନାହିଁ'
                      : 'Not in School Setup'}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. CATEGORY-WISE ENROLMENT & OPENING BALANCES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Users className="w-4 h-4 text-emerald-800 shrink-0" />
          <div>
            <h4 className="text-base font-bold text-slate-950">
              {isOr
                ? '୩. ବର୍ଗ-ଭିତ୍ତିକ ନାମଲେଖା ଓ ପ୍ରାରମ୍ଭିକ ଷ୍ଟକ୍ / ଫଣ୍ଡ୍'
                : '3. Category-Wise Enrolment & Opening Balances'}
            </h4>
            <p className="text-xs text-slate-600">
              {isOr
                ? 'SC, ST, ଅନ୍ୟାନ୍ୟ (ବାଳକ/ବାଳିକା) ନାମଲେଖା ସହିତ ପ୍ରାରମ୍ଭିକ ଚାଉଳ ଷ୍ଟକ୍ (kg) ଏବଂ ପ୍ରାରମ୍ଭିକ ରୋଷେଇ ଖର୍ଚ୍ଚ ବାଲାନ୍ସ (₹) ଭରନ୍ତୁ।'
                : 'Enter SC, ST, and Others (Boys & Girls) enrolment along with Opening Rice Stock (kg) and Opening Cooking Cost Balance (₹) per enabled section.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs sm:text-sm border-collapse font-mono-tabular min-w-[900px]">
            <thead>
              <tr className="bg-slate-900 text-white font-sans font-semibold">
                <th className="p-2.5 text-left">Section</th>
                <th className="p-2 text-center">SC-B</th>
                <th className="p-2 text-center">SC-G</th>
                <th className="p-2 text-center">ST-B</th>
                <th className="p-2 text-center">ST-G</th>
                <th className="p-2 text-center">Oth-B</th>
                <th className="p-2 text-center">Oth-G</th>
                <th className="p-2 text-right">Total Enr.</th>
                <th className="p-2 text-right">Opening Rice (kg)</th>
                <th className="p-2 text-right">Opening Fund (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enabledSections.map((sec) => {
                const e = state.enrolment[sec.id];
                const totalEnr = getTotalEnrolment(e);
                return (
                  <tr key={sec.id} className="bg-white hover:bg-slate-50/60">
                    <td className="p-2.5 font-sans font-semibold text-slate-950 whitespace-nowrap">
                      {isOr ? sec.labelOr : sec.shortEn}
                    </td>
                    {(
                      [
                        'scBoys',
                        'scGirls',
                        'stBoys',
                        'stGirls',
                        'othersBoys',
                        'othersGirls',
                      ] as const
                    ).map((field) => (
                      <td key={field} className="p-1.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={e[field]}
                          onChange={(ev) =>
                            updateEnrolmentCell(sec.id, field, Number(ev.target.value) || 0)
                          }
                          className="w-14 text-center rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs font-semibold text-slate-950"
                        />
                      </td>
                    ))}
                    <td className="p-2.5 text-right font-bold text-slate-950">{totalEnr}</td>
                    <td className="p-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={state.riceStock.openingKg[sec.id]}
                        onChange={(ev) =>
                          updateOpeningRice(sec.id, Number(ev.target.value) || 0)
                        }
                        className="w-24 text-right rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-950"
                      />
                    </td>
                    <td className="p-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={state.funds[sec.id].openingRs}
                        onChange={(ev) =>
                          updateOpeningFund(sec.id, Number(ev.target.value) || 0)
                        }
                        className="w-28 text-right rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-950"
                      />
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td className="p-2.5 font-sans">TOTAL ({enabledCount} Sections)</td>
                <td className="p-2 text-center">{totalsSummary.scBoys}</td>
                <td className="p-2 text-center">{totalsSummary.scGirls}</td>
                <td className="p-2 text-center">{totalsSummary.stBoys}</td>
                <td className="p-2 text-center">{totalsSummary.stGirls}</td>
                <td className="p-2 text-center">{totalsSummary.othersBoys}</td>
                <td className="p-2 text-center">{totalsSummary.othersGirls}</td>
                <td className="p-2.5 text-right">{totalsSummary.enrolled}</td>
                <td className="p-2.5 text-right">{totalsSummary.openingRiceKg.toFixed(1)} kg</td>
                <td className="p-2.5 text-right">
                  ₹{totalsSummary.openingFundRs.toLocaleString('en-IN')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. EDITABLE NORMS & RATES TABLE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-start gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-800 shrink-0 mt-1" />
            <div>
              <h4 className="text-base font-bold text-slate-950">
                {isOr ? '୪. ସଂଶୋଧନୀୟ MDM ନିୟମ ଓ ଦର ତାଲିକା' : '4. Editable Norms & Unit Rates'}
              </h4>
              <p className="text-xs text-slate-600">
                {isOr
                  ? 'ସରକାରୀ PM POSHAN ମାନଦଣ୍ଡ ପୂର୍ବରୁ ଭରାଯାଇଛି — ଆବଶ୍ୟକ ହେଲେ ଯେକୌଣସି ପରିମାଣ କିମ୍ବା ଦର ବଦଳାନ୍ତୁ କିମ୍ବା ଡିଫଲ୍ଟକୁ ଫେରାନ୍ତୁ।'
                  : 'Pre-filled with standard Odisha PM POSHAN norms. Edit any per-student quantity, unit price, or sanctioned cooking cost rate, or reset to official defaults.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetNormsAndRates}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[42px] shrink-0"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଡିଫଲ୍ଟକୁ ରିସେଟ୍' : 'Reset to Default'}</span>
          </button>
        </div>

        {resetBanner && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {isOr
                ? 'ସମସ୍ତ ନିୟମ ଓ ଦର ସରକାରୀ ଡିଫଲ୍ଟ ମାନଦଣ୍ଡକୁ ଫେରାଗଲା।'
                : 'All per-student norms and unit rates have been restored to official defaults.'}
            </span>
          </div>
        )}

        {/* Per-Section Editable Norms Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs border-collapse font-mono-tabular min-w-[920px]">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-sans font-bold">
                <th className="border-b border-slate-200 p-2.5 text-left">Section</th>
                <th className="border-b border-slate-200 p-2 text-right">Rice (g)</th>
                <th className="border-b border-slate-200 p-2 text-right">Dal (g)</th>
                <th className="border-b border-slate-200 p-2 text-right">Soyabadi (g)</th>
                <th className="border-b border-slate-200 p-2 text-right">Egg (pc)</th>
                <th className="border-b border-slate-200 p-2 text-right">Oil (ml)</th>
                <th className="border-b border-slate-200 p-2 text-right">Veg (g)</th>
                <th className="border-b border-slate-200 p-2 text-right">Fuel (₹)</th>
                <th className="border-b border-slate-200 p-2 text-right">Laddoo (pc)</th>
                <th className="border-b border-slate-200 p-2 text-right">Cooking Rate (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enabledSections.map((sec) => {
                const n = state.sectionNorms[sec.id];
                return (
                  <tr key={sec.id} className="bg-white">
                    <td className="p-2.5 font-sans font-semibold text-slate-950 whitespace-nowrap">
                      {isOr ? sec.labelOr : sec.shortEn}
                    </td>
                    {(
                      [
                        ['riceG', '1'],
                        ['dalG', '1'],
                        ['soyaG', '1'],
                        ['eggPcs', '1'],
                        ['oilMl', '0.5'],
                        ['vegG', '1'],
                        ['fuelRs', '0.05'],
                        ['laddooPcs', '1'],
                        ['cookingCostPerStudentRs', '0.01'],
                      ] as const
                    ).map(([field, step]) => (
                      <td key={field} className="p-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={step}
                          value={n[field]}
                          onChange={(e) =>
                            updateSectionNorm(sec.id, field, Number(e.target.value) || 0)
                          }
                          className={`w-16 sm:w-20 text-right rounded-md border px-1.5 py-1.5 text-xs font-semibold ${
                            field === 'cookingCostPerStudentRs'
                              ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950 font-bold'
                              : 'border-slate-300 bg-white text-slate-950'
                          }`}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Unit Prices Grid */}
        <div className="space-y-2.5">
          <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {isOr ? 'ସାମଗ୍ରୀର ଏକକ ଦର (Unit Prices)' : 'Commodity Unit Rates'}
          </h5>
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
                    onUpdateState((p) => ({
                      ...p,
                      rates: { ...p.rates, [key]: Math.max(0, Number(e.target.value) || 0) },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-tabular text-sm font-semibold text-slate-950 min-h-[42px]"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. COOK-CUM-HELPER (CCH) ROSTER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-start gap-2">
            <ChefHat className="w-4 h-4 text-emerald-800 shrink-0 mt-1" />
            <div>
              <h4 className="text-base font-bold text-slate-950">
                {isOr
                  ? `୫. ପାଚିକା-ସହାୟିକା (CCH) ତାଲିକା (${state.cchList.length} ଜଣ)`
                  : `5. Cook-Cum-Helper (CCH) Roster (${state.cchList.length} Members)`}
              </h4>
              <p className="text-xs text-slate-600">
                {isOr
                  ? 'ମାସିକ ପାରିଶ୍ରମିକ ଏବଂ ମାଣ୍ଡିଆ ଲଡ଼ୁ ପାରିଶ୍ରମିକ (Annexure-4) ଏହି ତାଲିକା ସହିତ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସଂଯୁକ୍ତ।'
                  : 'Synced automatically with Laddoo Annexure-4 equal CCH honorarium split and Official MDCF Page 2.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={addCchRow}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap cursor-pointer min-h-[42px] shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ନୂଆ ପାଚିକା ଯୋଗ କରନ୍ତୁ' : 'Add CCH Row'}</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold">
                <th className="border-b border-slate-200 p-2 text-center w-10">#</th>
                <th className="border-b border-slate-200 p-2 text-left">Name</th>
                <th className="border-b border-slate-200 p-2 text-center">Gender</th>
                <th className="border-b border-slate-200 p-2 text-center">Category</th>
                <th className="border-b border-slate-200 p-2 text-center">BPL</th>
                <th className="border-b border-slate-200 p-2 text-center">Payment Mode</th>
                <th className="border-b border-slate-200 p-2 text-right">Monthly Honorarium (₹)</th>
                <th className="border-b border-slate-200 p-2 text-left">Bank A/c / Phone</th>
                <th className="border-b border-slate-200 p-2 text-center">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.cchList.map((c, idx) => (
                <tr key={c.id} className="bg-white">
                  <td className="p-2 text-center font-mono-tabular font-semibold text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => updateCch(c.id, { name: e.target.value })}
                      className="w-full min-w-[160px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-950"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    <select
                      value={c.gender}
                      onChange={(e) => updateCch(c.id, { gender: e.target.value as 'F' | 'M' })}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                    >
                      <option value="F">Female</option>
                      <option value="M">Male</option>
                    </select>
                  </td>
                  <td className="p-1.5 text-center">
                    <select
                      value={c.category}
                      onChange={(e) =>
                        updateCch(c.id, {
                          category: e.target.value as 'SC' | 'ST' | 'OBC' | 'GEN',
                        })
                      }
                      className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                    >
                      <option value="SC">SC</option>
                      <option value="ST">ST</option>
                      <option value="OBC">OBC</option>
                      <option value="GEN">GEN</option>
                    </select>
                  </td>
                  <td className="p-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={c.isBpl}
                      onChange={(e) => updateCch(c.id, { isBpl: e.target.checked })}
                      aria-label={`BPL status for ${c.name}`}
                      className="w-4 h-4 accent-emerald-800 cursor-pointer"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    <select
                      value={c.paymentMode}
                      onChange={(e) =>
                        updateCch(c.id, {
                          paymentMode: e.target.value as 'Bank Transfer' | 'Cash',
                        })
                      }
                      className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </td>
                  <td className="p-1.5 text-right">
                    <input
                      type="number"
                      min={0}
                      step="100"
                      value={c.monthlyHonorariumRs}
                      onChange={(e) =>
                        updateCch(c.id, {
                          monthlyHonorariumRs: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-24 text-right rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular font-semibold text-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={c.bankAccountOrPhone}
                      onChange={(e) => updateCch(c.id, { bankAccountOrPhone: e.target.value })}
                      placeholder="SBI-xxxx / Mobile"
                      className="w-full min-w-[120px] rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-xs text-slate-700"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeCchRow(c.id)}
                      disabled={state.cchList.length <= 1}
                      aria-label={`Remove ${c.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold text-slate-950">
                <td className="p-2.5" colSpan={6}>
                  Total Monthly CCH Honorarium ({state.cchList.length} Members)
                </td>
                <td className="p-2.5 text-right font-mono-tabular">
                  ₹{totalCchHonorarium.toLocaleString('en-IN')}
                </td>
                <td className="p-2.5" colSpan={2}></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      </fieldset>

      {/* Bottom Mandatory Save + Step Transition CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
        <div className="text-xs sm:text-sm font-semibold text-emerald-950">
          {isLocked
            ? isOr
              ? `School ID (${lockMeta?.schoolId}) ରେ ସେଟଅପ୍ ସୁରକ୍ଷିତ ଓ ଲକ୍ ଅଛି।`
              : `Setup is saved and locked to School ID (${lockMeta?.schoolId}).`
            : isOr
            ? 'ଆଗକୁ ଯିବା ପୂର୍ବରୁ ବାଧ୍ୟତାମୂଳକ ଭାବେ "Save & Lock Setup" କ୍ଲିକ୍ କରନ୍ତୁ।'
            : 'Click "Save & Lock Setup" to lock your changes to this School ID before proceeding.'}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isLocked && (
            <button
              type="button"
              onClick={handleMandatorySave}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-3 text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'Save (ସେଭ୍ ଓ ଲକ୍)' : 'Save & Lock Setup'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleProceedClick}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-900 text-white px-5 py-3 text-sm font-semibold hover:bg-emerald-950 whitespace-nowrap cursor-pointer min-h-[44px]"
          >
            <span>{isOr ? 'ସୋପାନ ୨: ଆଜିର ଉପସ୍ଥାନ' : "Step 2: Today's Attendance"}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
