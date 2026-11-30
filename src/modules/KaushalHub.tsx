import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  Droplets,
  Hammer,
  History,
  Home,
  Loader2,
  MapPin,
  Phone,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  UserPlus,
  Wrench,
  Zap,
} from 'lucide-react';
import type { Language } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { calculateDistanceKm, getTodayIso } from '../utils/rojgarStorage';
import {
  createKaushalId,
  estimateArrivalMinutes,
  getKaushalRoleLabel,
  getProviderTrustStats,
  getTradeMeta,
  hasReviewedKaushalRequest,
  loadKaushalStore,
  saveKaushalStore,
  TRADE_CATEGORIES,
  type KaushalProfile,
  type KaushalRequestMode,
  type KaushalReview,
  type KaushalRole,
  type KaushalServiceRequest,
  type KaushalStore,
  type KaushalUrgency,
  type TradeCategory,
} from '../utils/kaushalStorage';
import {
  createKaushalRequestCloud,
  createKaushalReviewCloud,
  saveKaushalProfileCloud,
  seedKaushalStoreToCloud,
  subscribeToKaushalCollections,
  updateKaushalRequestCloud,
} from '../utils/kaushalFirestoreService';
import { playStudyChime } from '../utils/plannerStorage';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { KaushalOnboardingModal } from '../components/kaushal/KaushalOnboardingModal';
import { ServiceDispatchModal } from '../components/kaushal/ServiceDispatchModal';
import { KaushalRatingModal } from '../components/kaushal/KaushalRatingModal';

interface KaushalHubProps {
  lang: Language;
}

type KaushalSection = 'directory' | 'dispatch' | 'history';

const TRADE_ICONS: Record<TradeCategory, typeof Wrench> = {
  electrical: Zap,
  plumbing: Droplets,
  mechanical: Car,
  home_improvement: Hammer,
  household: Home,
};

export function KaushalHub({ lang }: KaushalHubProps) {
  const isOr = lang === 'or';
  const { user, profileReady } = useFirebaseAuth();

  const [store, setStore] = useState<KaushalStore>(() => loadKaushalStore());
  const [activeSection, setActiveSection] = useState<KaushalSection>('directory');
  const [selectedTrade, setSelectedTrade] = useState<'all' | TradeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inRadiusOnly, setInRadiusOnly] = useState(false);
  const [gpsRefreshing, setGpsRefreshing] = useState(false);
  const [quoteDrafts, setQuoteDrafts] = useState<Record<string, { amount: string; eta: string }>>(
    {}
  );

  // Modals
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<'register' | 'edit'>('register');
  const [dispatchState, setDispatchState] = useState<{
    open: boolean;
    mode: KaushalRequestMode;
    provider: KaushalProfile | null;
  }>({ open: false, mode: 'emergency_broadcast', provider: null });
  const [ratingRequest, setRatingRequest] = useState<KaushalServiceRequest | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const cloudSeededRef = useRef<string | null>(null);
  const autoPromptedRef = useRef<boolean>(false);

  const activeUser: KaushalProfile = useMemo(() => {
    return store.profiles.find((p) => p.id === store.activeUserId) ?? store.profiles[0];
  }, [store.profiles, store.activeUserId]);

  // Save locally
  useEffect(() => {
    saveKaushalStore(store);
  }, [store]);

  // Prompt role selection once on first visit
  useEffect(() => {
    if (!store.hasCompletedOnboarding && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      setOnboardingMode('register');
      setOnboardingOpen(true);
    }
  }, [store.hasCompletedOnboarding]);

  // Real-time Firestore sync when authenticated
  useEffect(() => {
    if (!user || !profileReady) return;
    const teacherId = user.uid;

    const unsubscribe = subscribeToKaushalCollections(teacherId, {
      onProfiles: (cloudProfiles) => {
        if (cloudProfiles.length === 0) {
          if (cloudSeededRef.current !== teacherId) {
            cloudSeededRef.current = teacherId;
            void seedKaushalStoreToCloud(teacherId, store);
          }
          return;
        }
        setStore((prev) => ({
          ...prev,
          profiles: cloudProfiles,
          activeUserId: cloudProfiles.some((p) => p.id === prev.activeUserId)
            ? prev.activeUserId
            : cloudProfiles[0].id,
        }));
      },
      onRequests: (cloudRequests) => {
        if (cloudRequests.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, requests: cloudRequests }));
      },
      onReviews: (cloudReviews) => {
        if (cloudReviews.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, reviews: cloudReviews }));
      },
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profileReady]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  // Searchable, Geo-Ranked Skilled Professionals Directory
  const directoryProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.profiles
      .filter((p) => p.role === 'provider')
      .filter((p) => (selectedTrade === 'all' ? true : p.tradeCategory === selectedTrade))
      .map((provider) => {
        const distKm = calculateDistanceKm(
          activeUser.latitude,
          activeUser.longitude,
          provider.latitude,
          provider.longitude
        );
        const withinServiceRadius = distKm <= provider.serviceRadiusKm + 0.05;
        const etaMins = estimateArrivalMinutes(distKm, 'same_day');
        const trust = getProviderTrustStats(provider.id, store.reviews, store.requests);
        return { provider, distKm, withinServiceRadius, etaMins, trust };
      })
      .filter(({ provider, withinServiceRadius }) => {
        if (inRadiusOnly && !withinServiceRadius) return false;
        if (!q) return true;
        const tradeMeta = getTradeMeta(provider.tradeCategory);
        const haystack = `${provider.name} ${provider.tradeSpecialty} ${provider.locality} ${provider.bio} ${tradeMeta.labelEn} ${tradeMeta.subTradesEn}`.toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (a.withinServiceRadius !== b.withinServiceRadius) {
          return a.withinServiceRadius ? -1 : 1;
        }
        if (a.provider.availableNow !== b.provider.availableNow) {
          return a.provider.availableNow ? -1 : 1;
        }
        return a.distKm - b.distKm;
      });
  }, [store.profiles, store.reviews, store.requests, activeUser, selectedTrade, searchQuery, inRadiusOnly]);

  // Active Requests / Dispatches relevant to active user
  const relevantRequests = useMemo(() => {
    return store.requests.filter((req) => {
      if (activeUser.role === 'provider') {
        return (
          req.assignedProviderId === activeUser.id ||
          req.notifiedProviderIds.includes(activeUser.id) ||
          (req.tradeCategory === activeUser.tradeCategory && req.status === 'open')
        );
      }
      return req.seekerId === activeUser.id;
    });
  }, [store.requests, activeUser]);

  const activeDispatches = useMemo(
    () => relevantRequests.filter((r) => r.status !== 'completed' && r.status !== 'cancelled'),
    [relevantRequests]
  );

  const completedHistory = useMemo(
    () => store.requests.filter((r) => r.status === 'completed'),
    [store.requests]
  );

  const unratedCompletedForSeeker = useMemo(() => {
    if (activeUser.role !== 'seeker') return [];
    return completedHistory.filter(
      (req) =>
        req.seekerId === activeUser.id &&
        req.assignedProviderId &&
        !hasReviewedKaushalRequest(store.reviews, req.id, activeUser.id)
    );
  }, [completedHistory, store.reviews, activeUser]);

  // Handlers
  const handleSaveProfile = (
    data: {
      role: KaushalRole;
      name: string;
      phone: string;
      locality: string;
      latitude: number;
      longitude: number;
      serviceRadiusKm: number;
      tradeCategory: TradeCategory;
      tradeSpecialty: string;
      dailyRate: number;
      visitFee: number;
      experienceYears: number;
      portfolioPhotos: string[];
      availableNow: boolean;
      bio: string;
    },
    isNew: boolean
  ) => {
    if (isNew) {
      const created: KaushalProfile = {
        id: createKaushalId(`kh_${data.role}`),
        ...data,
        verified: true,
        joinedAt: getTodayIso(),
      };
      setStore((prev) => ({
        ...prev,
        activeUserId: created.id,
        hasCompletedOnboarding: true,
        profiles: [created, ...prev.profiles],
      }));
      if (user && profileReady) void saveKaushalProfileCloud(user.uid, created, false);
      showToast(
        isOr
          ? `${created.name} (${getKaushalRoleLabel(created.role, lang)}) ପଞ୍ଜୀକୃତ ହେଲା!`
          : `Registered as ${created.name} (${getKaushalRoleLabel(created.role, lang)})!`
      );
      if (created.role === 'provider') setActiveSection('dispatch');
    } else {
      const updated: KaushalProfile = { ...activeUser, ...data };
      setStore((prev) => ({
        ...prev,
        hasCompletedOnboarding: true,
        profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updated : p)),
      }));
      if (user && profileReady) void saveKaushalProfileCloud(user.uid, updated, true);
      showToast(
        isOr ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ଓ ପୋର୍ଟଫୋଲିଓ ଅପଡେଟ୍ ହେଲା!' : 'Profile, rates & portfolio updated!'
      );
    }
  };

  const handleToggleProviderAvailability = () => {
    const updated: KaushalProfile = { ...activeUser, availableNow: !activeUser.availableNow };
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updated : p)),
    }));
    if (user && profileReady) void saveKaushalProfileCloud(user.uid, updated, true);
  };

  const handleRefreshGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast(isOr ? 'GPS ଉପଲବ୍ଧ ନାହିଁ' : 'Geolocation is unavailable on this browser.');
      return;
    }
    setGpsRefreshing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        const updated: KaushalProfile = { ...activeUser, latitude: lat, longitude: lon };
        setStore((prev) => ({
          ...prev,
          profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updated : p)),
        }));
        if (user && profileReady) void saveKaushalProfileCloud(user.uid, updated, true);
        setGpsRefreshing(false);
        showToast(
          isOr
            ? `GPS ଅବସ୍ଥାନ ଲକ୍ ହେଲା (${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E)`
            : `Live GPS updated (${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E)`
        );
      },
      () => {
        setGpsRefreshing(false);
        showToast(
          isOr
            ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ · ଅଞ୍ଚଳ କୋଅର୍ଡିନେଟ୍ ବ୍ୟବହାର ହେଉଛି'
            : 'GPS permission declined · Using saved locality coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitDispatch = (payload: {
    requestMode: KaushalRequestMode;
    urgency: KaushalUrgency;
    tradeCategory: TradeCategory;
    title: string;
    description: string;
    locality: string;
    latitude: number;
    longitude: number;
    preferredDate: string;
    targetProvider: KaushalProfile | null;
    notifiedProviderIds: string[];
    estimatedArrivalMins: number;
    quotedAmount: number;
  }) => {
    const created: KaushalServiceRequest = {
      id: createKaushalId('kh_req'),
      requestCode: `KH-${Math.floor(1000 + Math.random() * 9000)}`,
      requestMode: payload.requestMode,
      urgency: payload.urgency,
      seekerId: activeUser.id,
      seekerName: activeUser.name,
      seekerPhone: activeUser.phone,
      locality: payload.locality,
      latitude: payload.latitude,
      longitude: payload.longitude,
      tradeCategory: payload.tradeCategory,
      title: payload.title,
      description: payload.description,
      preferredDate: payload.preferredDate,
      assignedProviderId: payload.targetProvider?.id,
      assignedProviderName: payload.targetProvider?.name,
      assignedProviderPhone: payload.targetProvider?.phone,
      notifiedProviderIds: payload.notifiedProviderIds,
      estimatedArrivalMins: payload.estimatedArrivalMins,
      quotedAmount: payload.quotedAmount,
      status: payload.requestMode === 'direct_booking' ? 'booked' : 'open',
      createdAt: getTodayIso(),
    };

    setStore((prev) => ({ ...prev, requests: [created, ...prev.requests] }));
    if (user && profileReady) void createKaushalRequestCloud(user.uid, created);
    playStudyChime();
    setActiveSection('dispatch');

    if (payload.requestMode === 'emergency_broadcast') {
      showToast(
        isOr
          ? `${created.notifiedProviderIds.length} ଜଣ ନିକଟସ୍ଥ କାରିଗରଙ୍କୁ ଜିଓ-ଫେନ୍ସ ଆଲର୍ଟ ପଠାଗଲା!`
          : `Geo-fenced alert dispatched to ${created.notifiedProviderIds.length} nearby professional(s)!`
      );
    } else if (payload.requestMode === 'quote_request') {
      showToast(
        isOr
          ? `${payload.targetProvider?.name} ଙ୍କୁ କୋଟ୍ ଅନୁରୋଧ ପଠାଗଲା!`
          : `Quote request sent to ${payload.targetProvider?.name}!`
      );
    } else {
      showToast(
        isOr
          ? `${payload.targetProvider?.name} ବୁକ୍ ହେଲେ (ETA ~${created.estimatedArrivalMins} ମିନିଟ୍)!`
          : `Booked ${payload.targetProvider?.name} · Estimated arrival ~${created.estimatedArrivalMins} mins!`
      );
    }
  };

  const handleProviderSendQuote = (req: KaushalServiceRequest) => {
    const draft = quoteDrafts[req.id];
    const quotedAmount = Math.max(150, Number(draft?.amount || activeUser.dailyRate || 650));
    const dist = calculateDistanceKm(
      activeUser.latitude,
      activeUser.longitude,
      req.latitude,
      req.longitude
    );
    const eta = Math.max(
      10,
      Number(draft?.eta || estimateArrivalMinutes(dist, req.urgency))
    );

    setStore((prev) => ({
      ...prev,
      requests: prev.requests.map((item) =>
        item.id === req.id
          ? {
              ...item,
              assignedProviderId: activeUser.id,
              assignedProviderName: activeUser.name,
              assignedProviderPhone: activeUser.phone,
              quotedAmount,
              estimatedArrivalMins: eta,
              status: 'quoted',
            }
          : item
      ),
    }));

    if (user && profileReady) {
      void updateKaushalRequestCloud(user.uid, req.id, {
        assignedProviderId: activeUser.id,
        assignedProviderName: activeUser.name,
        assignedProviderPhone: activeUser.phone,
        quotedAmount,
        estimatedArrivalMins: eta,
        status: 'quoted',
      });
    }
    playStudyChime();
    showToast(
      isOr
        ? `₹${quotedAmount} କୋଟ୍ (ETA ${eta} ମିନିଟ୍) ଗ୍ରାହକଙ୍କୁ ପଠାଗଲା!`
        : `Quote of ₹${quotedAmount} (ETA ${eta} mins) sent to ${req.seekerName}!`
    );
  };

  const handleProviderAcceptDispatch = (req: KaushalServiceRequest) => {
    const dist = calculateDistanceKm(
      activeUser.latitude,
      activeUser.longitude,
      req.latitude,
      req.longitude
    );
    const eta = estimateArrivalMinutes(dist, req.urgency);
    const amount = req.quotedAmount > 0 ? req.quotedAmount : activeUser.dailyRate || 700;

    setStore((prev) => ({
      ...prev,
      requests: prev.requests.map((item) =>
        item.id === req.id
          ? {
              ...item,
              assignedProviderId: activeUser.id,
              assignedProviderName: activeUser.name,
              assignedProviderPhone: activeUser.phone,
              quotedAmount: amount,
              estimatedArrivalMins: eta,
              status: 'booked',
            }
          : item
      ),
    }));

    if (user && profileReady) {
      void updateKaushalRequestCloud(user.uid, req.id, {
        assignedProviderId: activeUser.id,
        assignedProviderName: activeUser.name,
        assignedProviderPhone: activeUser.phone,
        quotedAmount: amount,
        estimatedArrivalMins: eta,
        status: 'booked',
      });
    }
    playStudyChime();
    showToast(
      isOr
        ? `ସେବା ଗ୍ରହଣ ହେଲା! ${req.locality} କୁ ଯାତ୍ରା ETA ~${eta} ମିନିଟ୍।`
        : `Dispatch accepted! Estimated arrival at ${req.locality}: ~${eta} mins.`
    );
  };

  const handleSeekerAcceptQuote = (req: KaushalServiceRequest) => {
    setStore((prev) => ({
      ...prev,
      requests: prev.requests.map((item) =>
        item.id === req.id ? { ...item, status: 'booked' } : item
      ),
    }));
    if (user && profileReady) {
      void updateKaushalRequestCloud(user.uid, req.id, { status: 'booked' });
    }
    playStudyChime();
    showToast(
      isOr
        ? `${req.assignedProviderName} ଙ୍କ କୋଟ୍ ଗ୍ରହଣ ହେଲା! ବୁକିଂ ନିଶ୍ଚିତ।`
        : `Quote accepted! ${req.assignedProviderName} is booked (ETA ~${req.estimatedArrivalMins} mins).`
    );
  };

  const handleMarkCompleted = (req: KaushalServiceRequest) => {
    setStore((prev) => ({
      ...prev,
      requests: prev.requests.map((item) =>
        item.id === req.id ? { ...item, status: 'completed' } : item
      ),
    }));
    if (user && profileReady) {
      void updateKaushalRequestCloud(user.uid, req.id, { status: 'completed' });
    }
    showToast(
      isOr
        ? 'ସେବା ସମ୍ପୂର୍ଣ୍ଣ ହେଲା! ଦୟାକରି ଯାଞ୍ଚ ରେଟିଂ ଦିଅନ୍ତୁ।'
        : 'Service marked completed! Rate the tradesperson to update their public trust score.'
    );
    if (activeUser.role === 'seeker' && req.assignedProviderId) {
      setRatingRequest({ ...req, status: 'completed' });
    }
  };

  const handlePublishReview = (payload: {
    rating: number;
    tags: string[];
    comment: string;
  }) => {
    if (!ratingRequest || !ratingRequest.assignedProviderId) return;
    const review: KaushalReview = {
      id: createKaushalId('kh_rev'),
      requestId: ratingRequest.id,
      requestTitle: ratingRequest.title,
      tradeCategory: ratingRequest.tradeCategory,
      fromUserId: activeUser.id,
      fromUserName: activeUser.name,
      toUserId: ratingRequest.assignedProviderId,
      toUserName: ratingRequest.assignedProviderName ?? 'Professional',
      rating: payload.rating,
      tags: payload.tags,
      comment: payload.comment,
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({ ...prev, reviews: [review, ...prev.reviews] }));
    if (user && profileReady) void createKaushalReviewCloud(user.uid, review);
    playStudyChime();
    showToast(
      isOr
        ? `${review.toUserName} ଙ୍କ ପାଇଁ ★ ${review.rating} ରେଟିଂ ପ୍ରକାଶିତ ହେଲା!`
        : `Published ★ ${review.rating} verified review for ${review.toUserName}!`
    );
    setRatingRequest(null);
  };

  return (
    <div className="space-y-5">
      {/* Live Feedback Toast */}
      {toastMsg && (
        <div
          role="status"
          className="rounded-2xl bg-slate-950 text-white px-4 py-3 text-sm font-bold shadow-lg flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* HERO ROLE & GEO-DISPATCH HEADER */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-extrabold text-amber-800">
              {isOr
                ? 'କୌଶଳ ହବ୍ · ସାଧାରଣ ସେବା ଓ ଦକ୍ଷ କାରିଗର ବଜାର'
                : 'Kaushal Hub · General Services & Skilled Trades Marketplace'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight text-balance">
              {isOr
                ? 'ବିଦ୍ୟୁତ୍, ପ୍ଲମ୍ବିଂ, ମେକାନିକ୍, ଗୃହ ନିର୍ମାଣ ଓ ଘରୋଇ ସେବା'
                : 'Verified Electricians, Plumbers, Mechanics, Home & Appliance Pros'}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600 font-mono-tabular">
              {activeUser.name} · {getKaushalRoleLabel(activeUser.role, lang)} ·{' '}
              {activeUser.locality}
              {activeUser.role === 'provider'
                ? ` · ${activeUser.serviceRadiusKm} km ${isOr ? 'ପରିସର' : 'radius'}`
                : ''}
              {user ? ` · ${isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Cloud Synced'}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ReadAloudButton
              lang={lang}
              text={
                isOr
                  ? `କୌଶଳ ହବ୍ ସାଧାରଣ ସେବା। ଇଚ୍ଛାପୁର ଓ ନିକଟସ୍ଥ ଅଞ୍ଚଳର ବିଶ୍ୱସ୍ତ ଇଲେକ୍ଟ୍ରିସିଆନ୍, ପ୍ଲମ୍ବର, ମେକାନିକ୍, ବଢ଼େଇ ଓ ଘରୋଇ ସେବା କାରିଗରଙ୍କୁ ତୁରନ୍ତ ବୁକ୍ କରନ୍ତୁ।`
                  : `Kaushal Hub General Services. Find verified electricians, plumbers, mechanics, carpenters, painters, and appliance technicians near ${activeUser.locality}.`
              }
            />

            {activeUser.role === 'provider' ? (
              <button
                type="button"
                onClick={handleToggleProviderAvailability}
                className={`app-tactile inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px] ${
                  activeUser.availableNow
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {activeUser.availableNow
                    ? isOr
                      ? 'ଏବେ ଉପଲବ୍ଧ (On Duty)'
                      : 'On Duty (Available)'
                    : isOr
                    ? 'ବ୍ୟସ୍ତ (Off Duty)'
                    : 'Paused (Off Duty)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setDispatchState({
                    open: true,
                    mode: 'emergency_broadcast',
                    provider: null,
                  })
                }
                className="app-tactile inline-flex items-center gap-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer min-h-[44px]"
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>
                  {isOr ? 'ଜରୁରୀ ସେବା ଅନୁରୋଧ ପୋଷ୍ଟ' : 'Post Service / Emergency Request'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOnboardingMode('edit');
                setOnboardingOpen(true);
              }}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isOr ? 'ପ୍ରୋଫାଇଲ୍ / ଭୂମିକା' : 'Profile & Role'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnboardingMode('register');
                setOnboardingOpen(true);
              }}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{isOr ? 'ପଞ୍ଜୀକରଣ' : 'Register'}</span>
            </button>
          </div>
        </div>

        {/* Geo & Search Strip */}
        <div className="pt-3.5 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isOr
                  ? 'ଖୋଜନ୍ତୁ: ପ୍ଲମ୍ବର, ଇଚ୍ଛାପୁର, ଟ୍ରାକ୍ଟର ମେକାନିକ୍, ବଢ଼େଇ, AC...'
                  : 'Search: plumber, Ichhapur, tractor mechanic, electrician, AC repair...'
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-950 min-h-[44px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInRadiusOnly((v) => !v)}
              className={`app-tactile rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                inRadiusOnly
                  ? 'bg-emerald-900 text-white border-emerald-950'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-slate-500'
              }`}
            >
              {inRadiusOnly
                ? isOr
                  ? 'କେବଳ ମୋ ଅଞ୍ଚଳ କଭର୍ କରୁଥିବା କାରିଗର'
                  : 'Covers My Area Only'
                : isOr
                ? 'ସବୁ କାରିଗର (ଦୂରତା ଅନୁସାରେ)'
                : 'All Nearby (Sorted by Distance)'}
            </button>

            <button
              type="button"
              disabled={gpsRefreshing}
              onClick={handleRefreshGps}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              {gpsRefreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Compass className="w-3.5 h-3.5" />
              )}
              <span>{isOr ? 'GPS ଅପଡେଟ୍' : 'Live GPS'}</span>
            </button>

            {user && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 px-1">
                <Cloud className="w-3.5 h-3.5" />
                <span>{isOr ? 'ସିଙ୍କ୍' : 'Synced'}</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* PRIMARY SUB-TABS: DIRECTORY | DISPATCH & BOOKINGS | TRUST & HISTORY */}
      <nav
        aria-label={isOr ? 'କୌଶଳ ହବ୍ ବିଭାଗ' : 'Kaushal Hub sections'}
        className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1.5 border border-slate-200/80"
      >
        <button
          type="button"
          onClick={() => setActiveSection('directory')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] ${
            activeSection === 'directory'
              ? 'bg-slate-950 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Wrench className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isOr ? 'କାରିଗର ତାଲିକା' : 'Directory'} ({directoryProviders.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('dispatch')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] ${
            activeSection === 'dispatch'
              ? 'bg-slate-950 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <BellRing className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isOr ? 'ବୁକିଂ ଓ ଡିସପ୍ୟାଚ୍' : 'Dispatch'} ({activeDispatches.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('history')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] ${
            activeSection === 'history'
              ? 'bg-slate-950 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isOr ? 'ରେଟିଂ ଓ ଇତିହାସ' : 'Trust & History'}
            {unratedCompletedForSeeker.length > 0
              ? ` (${unratedCompletedForSeeker.length})`
              : ''}
          </span>
        </button>
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: MULTI-CATEGORY PROFESSIONAL DIRECTORY                          */}
      {/* ===================================================================== */}
      {activeSection === 'directory' && (
        <div className="space-y-4">
          {/* 5 Trade Category Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedTrade('all')}
              className={`app-tactile rounded-xl border px-3.5 py-2.5 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                selectedTrade === 'all'
                  ? 'bg-amber-800 text-white border-amber-900 shadow-xs'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-amber-600'
              }`}
            >
              {isOr ? 'ସମସ୍ତ ବୃତ୍ତି' : 'All Trades'}
            </button>

            {TRADE_CATEGORIES.map((tc) => {
              const Icon = TRADE_ICONS[tc.id];
              const active = selectedTrade === tc.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setSelectedTrade(tc.id)}
                  className={`app-tactile inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                    active
                      ? 'bg-amber-800 text-white border-amber-900 shadow-xs'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-amber-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? tc.labelOr : tc.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Skilled Professionals Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {directoryProviders.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
                <p className="text-base font-extrabold text-slate-900">
                  {isOr
                    ? 'ଆପଣଙ୍କ ଖୋଜା ଅନୁସାରେ କୌଣସି କାରିଗର ମିଳିଲେ ନାହିଁ'
                    : 'No skilled professionals matched your current filter'}
                </p>
                <p className="text-xs font-medium text-slate-600">
                  {isOr
                    ? 'ସର୍ଚ୍ଚ ବଦଳାନ୍ତୁ କିମ୍ବା "ସମସ୍ତ ବୃତ୍ତି" ବାଛନ୍ତୁ।'
                    : 'Try clearing the search query or switching to "All Trades".'}
                </p>
              </div>
            ) : (
              directoryProviders.map(
                ({ provider, distKm, withinServiceRadius, etaMins, trust }) => {
                  const tradeMeta = getTradeMeta(provider.tradeCategory);
                  const coverPhoto =
                    provider.portfolioPhotos[0] || tradeMeta.defaultPhoto;

                  return (
                    <article
                      key={provider.id}
                      className="rounded-3xl bg-white border border-slate-200/90 shadow-xs overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {/* Portfolio Photo Showcase */}
                        <div className="relative h-44 bg-slate-100 overflow-hidden">
                          <img
                            src={coverPhoto}
                            alt={`${provider.name} — ${provider.tradeSpecialty}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-3.5 text-white">
                            <p className="text-[11px] font-bold text-amber-300 font-mono-tabular">
                              {isOr ? tradeMeta.labelOr : tradeMeta.labelEn} · {distKm} km · ETA ~
                              {etaMins}m
                            </p>
                            <h3 className="text-base font-extrabold leading-tight truncate">
                              {provider.name}
                            </h3>
                          </div>
                        </div>

                        <div className="p-4 space-y-3">
                          <div className="space-y-1">
                            <p className="text-sm font-extrabold text-slate-950">
                              {provider.tradeSpecialty}
                            </p>
                            <p className="text-xs font-bold text-slate-600 font-mono-tabular">
                              {provider.locality} · {isOr ? 'ସେବା' : 'Radius'}{' '}
                              {provider.serviceRadiusKm} km ·{' '}
                              <span
                                className={
                                  withinServiceRadius
                                    ? 'text-emerald-800 font-extrabold'
                                    : 'text-slate-500'
                                }
                              >
                                {withinServiceRadius
                                  ? isOr
                                    ? 'ଆପଣଙ୍କ ଅଞ୍ଚଳ କଭର୍'
                                    : 'Covers Your Area'
                                  : isOr
                                  ? 'ଅତିରିକ୍ତ ଦୂରତା'
                                  : 'Extended Zone'}
                              </span>
                            </p>
                          </div>

                          <p className="text-xs font-medium text-slate-600 leading-relaxed line-clamp-2">
                            {provider.bio}
                          </p>

                          {/* Portfolio Mini-Strip (when multiple photos uploaded) */}
                          {provider.portfolioPhotos.length > 1 && (
                            <div className="flex items-center gap-1.5">
                              {provider.portfolioPhotos.slice(0, 4).map((photo, idx) => (
                                <img
                                  key={`${provider.id}_p_${idx}`}
                                  src={photo}
                                  alt={`${provider.name} work sample ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-11 h-11 rounded-lg object-cover border border-slate-200"
                                />
                              ))}
                            </div>
                          )}

                          {/* Trust Score & Rates Line */}
                          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-mono-tabular">
                            <div className="font-bold text-slate-700">
                              {trust.reviewCount > 0 ? (
                                <span className="text-amber-800 font-extrabold">
                                  ★ {trust.averageRating} ({trust.reviewCount})
                                </span>
                              ) : (
                                <span>{isOr ? 'ନୂଆ ପ୍ରୋଫାଇଲ୍' : 'New Pro'}</span>
                              )}
                              <span> · {provider.experienceYears}y exp</span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-extrabold text-emerald-900">
                                ₹{provider.dailyRate}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                /day · ₹{provider.visitFee} {isOr ? 'ଭିଜିଟ୍' : 'visit'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Direct Book Now, Request Quote & Call Actions */}
                      <div className="px-4 pb-4 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDispatchState({
                                open: true,
                                mode: 'direct_booking',
                                provider,
                              })
                            }
                            className="app-tactile rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
                          >
                            {isOr ? 'ତୁରନ୍ତ ବୁକ୍' : 'Book Now'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDispatchState({
                                open: true,
                                mode: 'quote_request',
                                provider,
                              })
                            }
                            className="app-tactile rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
                          >
                            {isOr ? 'କୋଟ୍ ମାଗନ୍ତୁ' : 'Request Quote'}
                          </button>
                        </div>

                        <a
                          href={`tel:${provider.phone.replace(/[^0-9+]/g, '')}`}
                          className="app-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-3 py-2.5 text-xs font-extrabold min-h-[42px]"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            {isOr ? 'ସିଧା କଲ୍' : 'Call'} · {provider.phone}
                          </span>
                        </a>
                      </div>
                    </article>
                  );
                }
              )
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: LOCATION-BASED DISPATCH, QUOTES & ACTIVE BOOKINGS              */}
      {/* ===================================================================== */}
      {activeSection === 'dispatch' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-950">
                {activeUser.role === 'provider'
                  ? isOr
                    ? 'ଆପଣଙ୍କ ପରିସରର ଜବ୍ ଡିସପ୍ୟାଚ୍ ଓ କୋଟ୍ ଅନୁରୋଧ'
                    : 'Geo-Fenced Incoming Dispatches & Quote Requests'
                  : isOr
                  ? 'ମୋର ସକ୍ରିୟ ବୁକିଂ ଓ ଜିଓ-ଫେନ୍ସ ଅନୁରୋଧ'
                  : 'My Active Dispatches, Quotes & Bookings'}
              </h3>
              <p className="text-xs font-medium text-slate-600">
                {activeUser.role === 'provider'
                  ? isOr
                    ? 'ଆପଣଙ୍କ ସେବା ପରିସର ଭିତରେ ଥିବା ଗ୍ରାହକଙ୍କ ଅନୁରୋଧ ଏଠାରେ ଦେଖାଯାଏ।'
                    : 'Customer requests matching your trade within your stated service radius appear here.'
                  : isOr
                  ? 'ଆପଣ ପଠାଇଥିବା ଜରୁରୀ ସେବା, କୋଟ୍ ଓ ବୁକିଂର ଲାଇଭ୍ ସ୍ଥିତି ଦେଖନ୍ତୁ।'
                  : 'Track geo-fenced emergency dispatches, incoming quotes, and confirmed arrival ETAs.'}
              </p>
            </div>

            {activeUser.role === 'seeker' && (
              <button
                type="button"
                onClick={() =>
                  setDispatchState({
                    open: true,
                    mode: 'emergency_broadcast',
                    provider: null,
                  })
                }
                className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-4 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
              >
                <Zap className="w-4 h-4" />
                <span>{isOr ? 'ନୂଆ ସେବା ଅନୁରୋଧ' : 'New Geo-Fenced Request'}</span>
              </button>
            )}
          </div>

          {activeDispatches.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
              <p className="text-base font-extrabold text-slate-900">
                {isOr ? 'ବର୍ତ୍ତମାନ କୌଣସି ସକ୍ରିୟ ଅନୁରୋଧ ନାହିଁ' : 'No active dispatches or bookings'}
              </p>
              <p className="text-xs font-medium text-slate-600">
                {activeUser.role === 'seeker'
                  ? isOr
                    ? 'କାରିଗର ତାଲିକାରୁ ବୁକ୍ କରନ୍ତୁ କିମ୍ବା ଜରୁରୀ ସେବା ଅନୁରୋଧ ପୋଷ୍ଟ କରନ୍ତୁ।'
                    : 'Book a professional from the Directory or broadcast a location-based request.'
                  : isOr
                  ? 'ଆପଣଙ୍କ ପରିସରରେ ନୂଆ ଗ୍ରାହକ ଅନୁରୋଧ ଆସିଲେ ଏଠାରେ ତୁରନ୍ତ ଦେଖାଯିବ।'
                  : 'New customer requests inside your service radius will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeDispatches.map((req) => {
                const tradeMeta = getTradeMeta(req.tradeCategory);
                const distKm = calculateDistanceKm(
                  activeUser.latitude,
                  activeUser.longitude,
                  req.latitude,
                  req.longitude
                );
                const draft = quoteDrafts[req.id] ?? {
                  amount: String(activeUser.dailyRate || 700),
                  eta: String(estimateArrivalMinutes(distKm, req.urgency)),
                };

                return (
                  <article
                    key={req.id}
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-amber-800 font-mono-tabular">
                          {req.requestCode} · {isOr ? tradeMeta.labelOr : tradeMeta.labelEn} ·{' '}
                          {req.urgency.replace('_', ' ')}
                        </p>
                        <h4 className="text-base font-extrabold text-slate-950 leading-snug mt-0.5">
                          {req.title}
                        </h4>
                        <p className="text-xs font-bold text-slate-600 font-mono-tabular mt-0.5">
                          <MapPin className="w-3.5 h-3.5 inline mr-1 text-emerald-800" />
                          {req.locality} · {req.preferredDate}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-extrabold uppercase shrink-0 ${
                          req.status === 'booked'
                            ? 'text-emerald-800'
                            : req.status === 'quoted'
                            ? 'text-amber-800'
                            : 'text-rose-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-600 leading-relaxed">
                      {req.description}
                    </p>

                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 text-xs font-bold text-slate-700 font-mono-tabular space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span>
                          ETA ~{req.estimatedArrivalMins} mins
                          {req.quotedAmount > 0
                            ? ` · ₹${req.quotedAmount.toLocaleString('en-IN')}`
                            : ` · ${isOr ? 'କୋଟ୍ ଅପେକ୍ଷାରେ' : 'Awaiting quote'}`}
                        </span>
                      </p>
                      <p>
                        {req.assignedProviderName
                          ? `${isOr ? 'ନିଯୁକ୍ତ କାରିଗର' : 'Assigned Pro'}: ${req.assignedProviderName}`
                          : `${isOr ? 'ସୂଚିତ କାରିଗର' : 'Notified in Radius'}: ${
                              req.notifiedProviderIds.length
                            } pro(s)`}
                      </p>
                    </div>

                    {/* Provider Response Controls */}
                    {activeUser.role === 'provider' && req.status === 'open' && (
                      <div className="space-y-2.5 pt-1">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min={100}
                            step={50}
                            value={draft.amount}
                            onChange={(e) =>
                              setQuoteDrafts((prev) => ({
                                ...prev,
                                [req.id]: { ...draft, amount: e.target.value },
                              }))
                            }
                            aria-label="Quote amount in rupees"
                            placeholder="Quote ₹"
                            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-extrabold font-mono-tabular min-h-[42px]"
                          />
                          <input
                            type="number"
                            min={10}
                            max={240}
                            value={draft.eta}
                            onChange={(e) =>
                              setQuoteDrafts((prev) => ({
                                ...prev,
                                [req.id]: { ...draft, eta: e.target.value },
                              }))
                            }
                            aria-label="Estimated arrival minutes"
                            placeholder="ETA mins"
                            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-extrabold font-mono-tabular min-h-[42px]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleProviderSendQuote(req)}
                            className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{isOr ? 'କୋଟ୍ ପଠାନ୍ତୁ' : 'Send Quote'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProviderAcceptDispatch(req)}
                            className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ଗ୍ରହଣ ଓ ଯାତ୍ରା' : 'Accept Dispatch'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Seeker Accept Quote Control */}
                    {activeUser.role === 'seeker' && req.status === 'quoted' && (
                      <button
                        type="button"
                        onClick={() => handleSeekerAcceptQuote(req)}
                        className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-3 text-xs font-extrabold cursor-pointer min-h-[46px]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isOr
                            ? `₹${req.quotedAmount} କୋଟ୍ ଗ୍ରହଣ କରନ୍ତୁ`
                            : `Accept ₹${req.quotedAmount} Quote & Book`}
                        </span>
                      </button>
                    )}

                    {/* Active Booked Controls: Direct Call + Mark Completed */}
                    {req.status === 'booked' && (
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={`tel:${(activeUser.role === 'provider'
                            ? req.seekerPhone
                            : req.assignedProviderPhone || req.seekerPhone
                          ).replace(/[^0-9+]/g, '')}`}
                          className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-white px-3 py-2.5 text-xs font-extrabold min-h-[44px]"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            {activeUser.role === 'provider'
                              ? isOr
                                ? 'ଗ୍ରାହକଙ୍କୁ କଲ୍'
                                : 'Call Customer'
                              : isOr
                              ? 'କାରିଗରଙ୍କୁ କଲ୍'
                              : 'Call Pro'}
                          </span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleMarkCompleted(req)}
                          className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-2.5 text-xs font-extrabold cursor-pointer min-h-[44px]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ଓ ରେଟିଂ' : 'Complete & Rate'}</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: VERIFIED RATINGS & COMPLETED JOB HISTORY                       */}
      {/* ===================================================================== */}
      {activeSection === 'history' && (
        <div className="space-y-5">
          {/* Pending Ratings Prompt */}
          {unratedCompletedForSeeker.length > 0 && (
            <section className="rounded-3xl bg-amber-50 border border-amber-200 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-800" />
                <span>
                  {isOr
                    ? 'ସମ୍ପୂର୍ଣ୍ଣ ସେବା ପାଇଁ ରେଟିଂ ଦିଅନ୍ତୁ'
                    : 'Pending Reviews for Completed Services'}
                </span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {unratedCompletedForSeeker.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl bg-white border border-amber-200 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-950 truncate">
                        {req.assignedProviderName}
                      </p>
                      <p className="text-xs font-semibold text-slate-600 truncate">
                        {req.title} · {req.preferredDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRatingRequest(req)}
                      className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px] shrink-0"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                      <span>{isOr ? 'ରେଟିଂ ଦିଅନ୍ତୁ' : 'Rate Pro'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Completed Job History */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-800" />
              <span>
                {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ କାର୍ଯ୍ୟ ଇତିହାସ' : 'Completed Job History'} (
                {completedHistory.length})
              </span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {completedHistory.map((req) => {
                const reviewed = hasReviewedKaushalRequest(
                  store.reviews,
                  req.id,
                  activeUser.id
                );
                return (
                  <article
                    key={req.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-emerald-800 font-mono-tabular">
                          {req.requestCode} · {req.preferredDate} · ₹
                          {req.quotedAmount.toLocaleString('en-IN')}
                        </p>
                        <h4 className="text-sm font-extrabold text-slate-950 truncate">
                          {req.title}
                        </h4>
                        <p className="text-xs font-semibold text-slate-600">
                          {req.assignedProviderName ?? 'Provider'} · {req.locality}
                        </p>
                      </div>
                      {activeUser.role === 'seeker' &&
                        req.seekerId === activeUser.id &&
                        req.assignedProviderId &&
                        !reviewed && (
                          <button
                            type="button"
                            onClick={() => setRatingRequest(req)}
                            className="app-tactile rounded-xl bg-amber-800 text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer min-h-[36px] shrink-0"
                          >
                            {isOr ? 'ରେଟିଂ' : 'Rate'}
                          </button>
                        )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Public Verified Reviews & Trust Scores */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              <span>
                {isOr ? 'ଯାଞ୍ଚ ଗ୍ରାହକ ସମୀକ୍ଷା ଓ ବିଶ୍ୱାସ ସ୍କୋର' : 'Verified Public Trust Reviews'} (
                {store.reviews.length})
              </span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {store.reviews.map((rev) => {
                const tradeMeta = getTradeMeta(rev.tradeCategory);
                return (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-950 truncate">
                          {rev.toUserName}
                        </p>
                        <p className="text-[11px] font-bold text-slate-600">
                          {isOr ? tradeMeta.labelOr : tradeMeta.labelEn} · {rev.requestTitle}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold text-amber-800 font-mono-tabular shrink-0">
                        ★ {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 leading-relaxed">
                      "{rev.comment}"
                    </p>
                    <p className="text-[11px] font-bold text-slate-500 font-mono-tabular">
                      {rev.fromUserName} · {rev.tags.join(' · ')} · {rev.createdAt}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* MODALS */}
      <KaushalOnboardingModal
        lang={lang}
        isOpen={onboardingOpen}
        mode={onboardingMode}
        activeUser={activeUser}
        profiles={store.profiles}
        onClose={() => setOnboardingOpen(false)}
        onSaveProfile={handleSaveProfile}
        onSwitchProfile={(profileId) => {
          setStore((prev) => ({
            ...prev,
            activeUserId: profileId,
            hasCompletedOnboarding: true,
          }));
        }}
      />

      <ServiceDispatchModal
        lang={lang}
        isOpen={dispatchState.open}
        mode={dispatchState.mode}
        targetProvider={dispatchState.provider}
        activeUser={activeUser}
        allProfiles={store.profiles}
        onClose={() => setDispatchState((prev) => ({ ...prev, open: false }))}
        onSubmitDispatch={handleSubmitDispatch}
      />

      <KaushalRatingModal
        lang={lang}
        request={ratingRequest}
        onClose={() => setRatingRequest(null)}
        onSubmit={handlePublishReview}
      />
    </div>
  );
}
