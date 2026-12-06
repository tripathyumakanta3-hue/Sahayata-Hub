import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Landmark,
  Flag,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import type { Language } from '../types';
import {
  evaluateSchemeEligibility,
  GOVERNMENT_SCHEMES,
  SCHEME_CATEGORY_META,
  type CitizenEligibilityProfile,
  type GovernmentLevel,
  type GovernmentScheme,
  type SchemeCategory,
  type SchemeMatchResult,
} from '../data/governmentSchemes';
import {
  deleteSchemeInquiryFromFirestore,
  generateInquiryReferenceCode,
  loadLocalCitizenProfile,
  loadLocalReadyDocuments,
  loadLocalSchemeInquiries,
  saveLocalCitizenProfile,
  saveLocalReadyDocuments,
  saveLocalSchemeInquiries,
  subscribeSchemeInquiries,
  upsertSchemeInquiryToFirestore,
  type InquiryContactChannel,
  type SchemeHelpdeskInquiry,
  type SchemeInquiryStatus,
} from '../utils/schemeHelpdeskService';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { speakText, stopSpeaking } from '../utils/speech';
import { subscribeVoiceAction } from '../utils/voiceCommands';
import { SchemeDetailPanel } from '../components/schemes/SchemeDetailPanel';
import { AssistedInquiryPanel } from '../components/schemes/AssistedInquiryPanel';

interface GovernmentSchemeHelpdeskProps {
  lang: Language;
}

type HelpdeskViewTab = 'directory' | 'inquiry';

export function GovernmentSchemeHelpdesk({ lang }: GovernmentSchemeHelpdeskProps) {
  const isOr = lang === 'or';
  const { user, authReady, profileReady, signingIn, signIn } = useFirebaseAuth();

  const [activeTab, setActiveTab] = useState<HelpdeskViewTab>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SchemeCategory | 'all'>('all');
  const [selectedGovLevel, setSelectedGovLevel] = useState<GovernmentLevel | 'all'>('all');
  const [eligibleOnly, setEligibleOnly] = useState(false);

  const [selectedSchemeId, setSelectedSchemeId] = useState<string>(GOVERNMENT_SCHEMES[0].id);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [profile, setProfile] = useState<CitizenEligibilityProfile>(() =>
    loadLocalCitizenProfile()
  );
  const [profileTouched, setProfileTouched] = useState<boolean>(() => {
    const loaded = loadLocalCitizenProfile();
    return Boolean(loaded.fullName.trim());
  });
  const [readyDocuments, setReadyDocuments] = useState<Record<string, boolean>>(() =>
    loadLocalReadyDocuments()
  );
  const [inquiries, setInquiries] = useState<SchemeHelpdeskInquiry[]>(() =>
    loadLocalSchemeInquiries()
  );
  const [cloudInquiryIds, setCloudInquiryIds] = useState<Set<string>>(() => new Set());
  const [selectedFlagSchemeIds, setSelectedFlagSchemeIds] = useState<string[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Sync flagged inquiries with Firestore when user is verified & signed in
  useEffect(() => {
    if (!authReady || !profileReady || !user?.uid) return;
    const unsubscribe = subscribeSchemeInquiries(user.uid, (cloudList) => {
      setCloudInquiryIds(new Set(cloudList.map((i) => i.id)));
      setInquiries((localPrev) => {
        const merged = new Map<string, SchemeHelpdeskInquiry>();
        for (const item of localPrev) merged.set(item.id, item);
        for (const item of cloudList) merged.set(item.id, item);
        const combined = Array.from(merged.values()).sort((a, b) =>
          b.flaggedAt.localeCompare(a.flaggedAt)
        );
        saveLocalSchemeInquiries(combined);
        return combined;
      });
    });
    return () => unsubscribe();
  }, [authReady, profileReady, user?.uid]);

  const handleProfileChange = useCallback((next: CitizenEligibilityProfile) => {
    setProfile(next);
    setProfileTouched(true);
    saveLocalCitizenProfile(next);
  }, []);

  const matchMap = useMemo<Record<string, SchemeMatchResult>>(() => {
    const map: Record<string, SchemeMatchResult> = {};
    for (const scheme of GOVERNMENT_SCHEMES) {
      map[scheme.id] = evaluateSchemeEligibility(scheme, profile);
    }
    return map;
  }, [profile]);

  const likelyEligibleCount = useMemo(
    () =>
      GOVERNMENT_SCHEMES.filter((s) => matchMap[s.id]?.verdict === 'LIKELY_ELIGIBLE').length,
    [matchMap]
  );

  const flaggedSchemeIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const inq of inquiries) {
      for (const id of inq.flaggedSchemeIds) set.add(id);
    }
    return set;
  }, [inquiries]);

  const filteredSchemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GOVERNMENT_SCHEMES.filter((scheme) => {
      if (selectedCategory !== 'all' && scheme.category !== selectedCategory) return false;
      if (selectedGovLevel !== 'all' && scheme.governmentLevel !== selectedGovLevel) return false;
      if (eligibleOnly && matchMap[scheme.id]?.verdict === 'NOT_MATCHED') return false;
      if (!q) return true;
      const haystack = [
        scheme.nameEn,
        scheme.nameOr,
        scheme.code,
        scheme.shortBenefitEn,
        scheme.shortBenefitOr,
        scheme.ministryEn,
        scheme.ministryOr,
        SCHEME_CATEGORY_META[scheme.category].labelEn,
        SCHEME_CATEGORY_META[scheme.category].labelOr,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, selectedCategory, selectedGovLevel, eligibleOnly, matchMap]);

  const activeScheme = useMemo<GovernmentScheme>(() => {
    return (
      filteredSchemes.find((s) => s.id === selectedSchemeId) ??
      GOVERNMENT_SCHEMES.find((s) => s.id === selectedSchemeId) ??
      GOVERNMENT_SCHEMES[0]
    );
  }, [filteredSchemes, selectedSchemeId]);

  const handleToggleDocument = useCallback((schemeId: string, docId: string) => {
    const key = `${schemeId}:${docId}`;
    setReadyDocuments((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveLocalReadyDocuments(next);
      return next;
    });
  }, []);

  const handleMarkAllDocuments = useCallback(
    (schemeId: string, docIds: string[], ready: boolean) => {
      setReadyDocuments((prev) => {
        const next = { ...prev };
        for (const docId of docIds) {
          next[`${schemeId}:${docId}`] = ready;
        }
        saveLocalReadyDocuments(next);
        return next;
      });
    },
    []
  );

  const handleFlagForScheme = useCallback((schemeId: string) => {
    setSelectedFlagSchemeIds((prev) =>
      prev.includes(schemeId) ? prev : [...prev, schemeId]
    );
    setActiveTab('inquiry');
    setMobileDetailOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleFlagSchemeId = useCallback((schemeId: string) => {
    setSelectedFlagSchemeIds((prev) =>
      prev.includes(schemeId) ? prev.filter((id) => id !== schemeId) : [...prev, schemeId]
    );
  }, []);

  const handleSubmitFlaggedInquiry = useCallback(
    async ({
      preferredChannel,
      notes,
      flaggedSchemeIds,
    }: {
      preferredChannel: InquiryContactChannel;
      notes: string;
      flaggedSchemeIds: string[];
    }) => {
      const nowIso = new Date().toISOString();
      const matchedSchemeIds = GOVERNMENT_SCHEMES.filter(
        (s) => matchMap[s.id]?.verdict === 'LIKELY_ELIGIBLE'
      ).map((s) => s.id);
      const readyDocKeys = Object.entries(readyDocuments)
        .filter(([, checked]) => Boolean(checked))
        .map(([k]) => k)
        .slice(0, 30);

      const newInquiry: SchemeHelpdeskInquiry = {
        id: `inq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        referenceCode: generateInquiryReferenceCode(),
        applicantName: profile.fullName.trim(),
        phone: profile.phone.trim(),
        district: profile.district,
        blockOrTown: profile.blockOrTown.trim(),
        age: profile.age,
        gender: profile.gender,
        occupation: profile.occupation,
        residence: profile.residence,
        incomeBracket: profile.incomeBracket,
        socialCategory: profile.socialCategory,
        hasRationCardOrBpl: profile.hasRationCardOrBpl,
        ownsAgriculturalLand: profile.ownsAgriculturalLand,
        isIncomeTaxPayer: profile.isIncomeTaxPayer,
        flaggedSchemeIds: flaggedSchemeIds.slice(0, 20),
        matchedSchemeIds: matchedSchemeIds.slice(0, 20),
        readyDocumentIds: readyDocKeys,
        preferredChannel,
        status: 'FLAGGED_FOR_REVIEW',
        notes,
        flaggedAt: nowIso,
        updatedAt: nowIso,
      };

      setInquiries((prev) => {
        const next = [newInquiry, ...prev];
        saveLocalSchemeInquiries(next);
        return next;
      });
      setSelectedFlagSchemeIds([]);

      if (user?.uid && profileReady) {
        await upsertSchemeInquiryToFirestore(user.uid, newInquiry, false);
        setCloudInquiryIds((prev) => new Set(prev).add(newInquiry.id));
      }
    },
    [matchMap, profile, profileReady, readyDocuments, user?.uid]
  );

  const handleUpdateInquiryStatus = useCallback(
    async (inquiryId: string, status: SchemeInquiryStatus) => {
      let target: SchemeHelpdeskInquiry | null = null;
      setInquiries((prev) => {
        const next = prev.map((inq) => {
          if (inq.id !== inquiryId) return inq;
          target = { ...inq, status, updatedAt: new Date().toISOString() };
          return target;
        });
        saveLocalSchemeInquiries(next);
        return next;
      });

      if (target && user?.uid && profileReady) {
        const isExisting = cloudInquiryIds.has(inquiryId);
        await upsertSchemeInquiryToFirestore(user.uid, target, isExisting);
        if (!isExisting) {
          setCloudInquiryIds((prev) => new Set(prev).add(inquiryId));
        }
      }
    },
    [cloudInquiryIds, profileReady, user?.uid]
  );

  const handleDeleteInquiry = useCallback(
    async (inquiryId: string) => {
      setInquiries((prev) => {
        const next = prev.filter((inq) => inq.id !== inquiryId);
        saveLocalSchemeInquiries(next);
        return next;
      });

      if (user?.uid && profileReady && cloudInquiryIds.has(inquiryId)) {
        await deleteSchemeInquiryFromFirestore(user.uid, inquiryId);
        setCloudInquiryIds((prev) => {
          const next = new Set(prev);
          next.delete(inquiryId);
          return next;
        });
      }
    },
    [cloudInquiryIds, profileReady, user?.uid]
  );

  const handleToggleReadAloud = useCallback(
    (scheme: GovernmentScheme) => {
      if (isSpeaking) {
        stopSpeaking();
        setIsSpeaking(false);
        return;
      }
      const speechCopy = isOr
        ? `${scheme.nameOr}। ${scheme.shortBenefitOr}। ${scheme.summaryOr}। ଆବଶ୍ୟକୀୟ କାଗଜପତ୍ର: ${scheme.requiredDocuments.map((d) => d.nameOr).join(', ')}।`
        : `${scheme.nameEn}. ${scheme.shortBenefitEn}. ${scheme.summaryEn} Required documents: ${scheme.requiredDocuments.map((d) => d.nameEn).join(', ')}.`;
      setIsSpeaking(true);
      speakText(speechCopy, lang, {
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    },
    [isOr, isSpeaking, lang]
  );

  useEffect(() => {
    const unsub = subscribeVoiceAction((detail) => {
      if (detail.action === 'read_aloud') {
        detail.handled = true;
        handleToggleReadAloud(activeScheme);
      } else if (detail.action === 'stop_reading') {
        detail.handled = true;
        stopSpeaking();
        setIsSpeaking(false);
      }
    });
    return () => {
      unsub();
      stopSpeaking();
    };
  }, [activeScheme, handleToggleReadAloud]);

  return (
    <div className="space-y-5">
      {/* Workspace Header & Primary View Switcher */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <Landmark className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? 'କେନ୍ଦ୍ର ଓ ଓଡ଼ିଶା ସରକାରୀ ଜନକଲ୍ୟାଣ ସହାୟତା କେନ୍ଦ୍ର'
                  : 'Central & Odisha Welfare Program Directory'}
              </span>
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 text-balance">
              {isOr ? 'ସରକାରୀ ଯୋଜନା ହେଲ୍ପଡେସ୍କ' : 'Government Scheme Helpdesk'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
              {GOVERNMENT_SCHEMES.length} {isOr ? 'ଯୋଜନା' : 'programs'} ·{' '}
              {likelyEligibleCount} {isOr ? 'ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ' : 'likely eligible'} ·{' '}
              {inquiries.length} {isOr ? 'ଫ୍ଲାଗ୍ ଅନୁରୋଧ' : 'flagged inquiries'}
            </p>
          </div>

          {/* Segmented Workspace Tabs */}
          <div
            role="tablist"
            aria-label={isOr ? 'ହେଲ୍ପଡେସ୍କ ବିଭାଗ' : 'Helpdesk sections'}
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 self-start md:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'directory'}
              onClick={() => setActiveTab('directory')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold min-h-[42px] whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'directory'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {isOr ? 'ଯୋଜନା ତାଲିକା ଓ ବିବରଣୀ' : 'Scheme Directory'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inquiry'}
              onClick={() => setActiveTab('inquiry')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold min-h-[42px] whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'inquiry'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Flag className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOr ? 'ଯୋଗ୍ୟତା ମେଳ ଓ ଫ୍ଲାଗ୍' : 'Assisted Eligibility & Flag'}
              </span>
              {inquiries.length > 0 && (
                <span className="font-mono-tabular text-xs font-extrabold text-emerald-800">
                  ({inquiries.length})
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {activeTab === 'directory' ? (
        <div className="space-y-4">
          {/* Search & Interactive Filter Bar */}
          <section
            aria-label={isOr ? 'ଯୋଜନା ଖୋଜନ୍ତୁ ଓ ଫିଲ୍ଟର କରନ୍ତୁ' : 'Search and filter schemes'}
            className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5"
          >
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              {/* Search Box */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯୋଜନା, ସୁବିଧା କିମ୍ବା ବିଭାଗ ଖୋଜନ୍ତୁ (ଯଥା: Subhadra, PM-KISAN, Scholarship)...'
                      : 'Search schemes by name, benefit, or ministry (e.g., Subhadra, PM-KISAN, Pension)...'
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-10 pr-4 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              {/* Government Level Segmented Filter */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {(
                    [
                      { id: 'all', en: 'All Govt', or: 'ସମସ୍ତ' },
                      { id: 'central', en: 'Central', or: 'କେନ୍ଦ୍ର' },
                      { id: 'state', en: 'Odisha State', or: 'ଓଡ଼ିଶା' },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setSelectedGovLevel(lvl.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold min-h-[36px] whitespace-nowrap cursor-pointer transition-colors ${
                        selectedGovLevel === lvl.id
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {isOr ? lvl.or : lvl.en}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  aria-pressed={eligibleOnly}
                  onClick={() => {
                    setEligibleOnly((prev) => !prev);
                    setProfileTouched(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border min-h-[44px] whitespace-nowrap cursor-pointer transition-colors ${
                    eligibleOnly
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isOr ? 'ମୋ ପ୍ରୋଫାଇଲ୍ ଯୋଗ୍ୟ' : 'Match My Profile'}
                  </span>
                </button>
              </div>
            </div>

            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300'
                }`}
              >
                {isOr ? 'ସମସ୍ତ ବର୍ଗ' : 'All Categories'} ({GOVERNMENT_SCHEMES.length})
              </button>
              {(Object.keys(SCHEME_CATEGORY_META) as SchemeCategory[]).map((cat) => {
                const count = GOVERNMENT_SCHEMES.filter((s) => s.category === cat).length;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    {isOr ? SCHEME_CATEGORY_META[cat].labelOr : SCHEME_CATEGORY_META[cat].labelEn} (
                    {count})
                  </button>
                );
              })}
            </div>
          </section>

          {/* Interactive Directory (Left 5 cols) + Detailed Program View (Right 7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Scheme Directory List */}
            <aside
              aria-label={isOr ? 'ଯୋଜନା ତାଲିକା' : 'Welfare programs list'}
              className={`lg:col-span-5 space-y-2.5 ${
                mobileDetailOpen ? 'hidden lg:block' : 'block'
              }`}
            >
              {filteredSchemes.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-900">
                    {isOr
                      ? 'ଆପଣଙ୍କ ଫିଲ୍ଟର ଅନୁସାରେ କୌଣସି ଯୋଜନା ମିଳିଲା ନାହିଁ'
                      : 'No welfare programs match your current filters'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setSelectedGovLevel('all');
                      setEligibleOnly(false);
                    }}
                    className="inline-flex items-center justify-center rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-bold min-h-[40px] cursor-pointer"
                  >
                    {isOr ? 'ସବୁ ଫିଲ୍ଟର ହଟାନ୍ତୁ' : 'Reset All Filters'}
                  </button>
                </div>
              ) : (
                filteredSchemes.map((scheme) => {
                  const isSelected = activeScheme.id === scheme.id;
                  const match = matchMap[scheme.id];
                  const isFlagged = flaggedSchemeIdSet.has(scheme.id);
                  const catMeta = SCHEME_CATEGORY_META[scheme.category];
                  const readyCount = scheme.requiredDocuments.filter((d) =>
                    Boolean(readyDocuments[`${scheme.id}:${d.id}`])
                  ).length;

                  return (
                    <button
                      key={scheme.id}
                      type="button"
                      onClick={() => {
                        setSelectedSchemeId(scheme.id);
                        setMobileDetailOpen(true);
                      }}
                      className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-emerald-50/50 border-emerald-700 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold text-slate-500 truncate">
                            {scheme.governmentLevel === 'central'
                              ? isOr
                                ? 'କେନ୍ଦ୍ର'
                                : 'Central'
                              : scheme.governmentLevel === 'state'
                                ? isOr
                                  ? 'ଓଡ଼ିଶା'
                                  : 'Odisha'
                                : isOr
                                  ? 'ଯୁଗ୍ମ'
                                  : 'Joint'}{' '}
                            · {isOr ? catMeta.labelOr : catMeta.labelEn}
                          </p>
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                            {isOr ? scheme.nameOr : scheme.nameEn}
                          </h3>
                        </div>
                        <ChevronRight
                          className={`w-5 h-5 shrink-0 mt-1 ${
                            isSelected ? 'text-emerald-800' : 'text-slate-400'
                          }`}
                        />
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {isOr ? scheme.shortBenefitOr : scheme.shortBenefitEn}
                      </p>

                      <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-extrabold text-emerald-800">
                          {scheme.benefitAmountLabel}
                        </span>

                        <div className="flex items-center gap-2.5 text-slate-500">
                          {profileTouched && match && (
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                match.verdict === 'LIKELY_ELIGIBLE'
                                  ? 'text-emerald-800'
                                  : match.verdict === 'NEEDS_VERIFICATION'
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {match.verdict === 'LIKELY_ELIGIBLE' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>
                                {match.verdict === 'LIKELY_ELIGIBLE'
                                  ? isOr
                                    ? 'ଯୋଗ୍ୟ'
                                    : 'Eligible'
                                  : match.verdict === 'NEEDS_VERIFICATION'
                                    ? isOr
                                      ? 'ଯାଞ୍ଚ'
                                      : 'Verify'
                                    : isOr
                                      ? 'ମେଳ ନୁହେଁ'
                                      : 'Unmatched'}
                              </span>
                            </span>
                          )}
                          <span className="font-mono-tabular">
                            {readyCount}/{scheme.requiredDocuments.length}{' '}
                            {isOr ? 'କାଗଜ' : 'docs'}
                          </span>
                          {isFlagged && (
                            <span className="font-bold text-slate-900">
                              {isOr ? '· ଫ୍ଲାଗ୍' : '· Flagged'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </aside>

            {/* Detail View (Right 7 Columns) */}
            <div
              className={`lg:col-span-7 ${
                mobileDetailOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              <SchemeDetailPanel
                lang={lang}
                scheme={activeScheme}
                matchResult={matchMap[activeScheme.id] ?? null}
                profileActive={profileTouched}
                readyDocuments={readyDocuments}
                isFlaggedInAnyInquiry={flaggedSchemeIdSet.has(activeScheme.id)}
                isSpeaking={isSpeaking}
                onToggleDocument={handleToggleDocument}
                onMarkAllDocuments={handleMarkAllDocuments}
                onFlagForScheme={handleFlagForScheme}
                onToggleReadAloud={handleToggleReadAloud}
                onBackMobile={() => setMobileDetailOpen(false)}
              />
            </div>
          </div>
        </div>
      ) : (
        <AssistedInquiryPanel
          lang={lang}
          profile={profile}
          onChangeProfile={handleProfileChange}
          matchMap={matchMap}
          selectedFlagSchemeIds={selectedFlagSchemeIds}
          onToggleFlagSchemeId={handleToggleFlagSchemeId}
          inquiries={inquiries}
          readyDocuments={readyDocuments}
          isSignedIn={Boolean(user)}
          signingIn={signingIn}
          onSignIn={() => void signIn()}
          onSubmitFlaggedInquiry={handleSubmitFlaggedInquiry}
          onUpdateInquiryStatus={handleUpdateInquiryStatus}
          onDeleteInquiry={handleDeleteInquiry}
          onInspectScheme={(schemeId) => {
            setSelectedSchemeId(schemeId);
            setActiveTab('directory');
            setMobileDetailOpen(true);
          }}
        />
      )}
    </div>
  );
}
