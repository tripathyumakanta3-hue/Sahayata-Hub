import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Cloud,
  Compass,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { useFirebaseAuth } from '../../contexts/FirebaseAuthContext';
import {
  compressPortfolioImage,
  getKaushalRoleLabel,
  getTradeMeta,
  KAUSHAL_DEFAULT_COORDS,
  KAUSHAL_LOCALITY_PRESETS,
  KAUSHAL_RADIUS_OPTIONS,
  resolveLocalityCoords,
  TRADE_CATEGORIES,
  type KaushalProfile,
  type KaushalRole,
  type TradeCategory,
} from '../../utils/kaushalStorage';

interface KaushalOnboardingModalProps {
  lang: Language;
  isOpen: boolean;
  mode: 'register' | 'edit';
  activeUser: KaushalProfile;
  profiles: KaushalProfile[];
  onClose: () => void;
  onSaveProfile: (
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
  ) => void;
  onSwitchProfile: (profileId: string) => void;
}

export function KaushalOnboardingModal({
  lang,
  isOpen,
  mode,
  activeUser,
  profiles,
  onClose,
  onSaveProfile,
  onSwitchProfile,
}: KaushalOnboardingModalProps) {
  const isOr = lang === 'or';
  const { user, signIn, signingIn } = useFirebaseAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [role, setRole] = useState<KaushalRole>(activeUser.role);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [locality, setLocality] = useState(activeUser.locality);
  const [latitude, setLatitude] = useState(activeUser.latitude);
  const [longitude, setLongitude] = useState(activeUser.longitude);
  const [serviceRadiusKm, setServiceRadiusKm] = useState(activeUser.serviceRadiusKm || 15);
  const [tradeCategory, setTradeCategory] = useState<TradeCategory>(activeUser.tradeCategory);
  const [tradeSpecialty, setTradeSpecialty] = useState(activeUser.tradeSpecialty);
  const [dailyRate, setDailyRate] = useState(activeUser.dailyRate || 750);
  const [visitFee, setVisitFee] = useState(activeUser.visitFee || 150);
  const [experienceYears, setExperienceYears] = useState(activeUser.experienceYears || 5);
  const [portfolioPhotos, setPortfolioPhotos] = useState<string[]>(activeUser.portfolioPhotos ?? []);
  const [availableNow, setAvailableNow] = useState(activeUser.availableNow);
  const [bio, setBio] = useState('');
  const [gpsState, setGpsState] = useState<'idle' | 'locating' | 'locked' | 'error'>('idle');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRole(activeUser.role);
    setName(mode === 'edit' ? activeUser.name : user?.displayName ?? '');
    setPhone(mode === 'edit' ? activeUser.phone : '');
    setLocality(activeUser.locality);
    setLatitude(activeUser.latitude ?? KAUSHAL_DEFAULT_COORDS.latitude);
    setLongitude(activeUser.longitude ?? KAUSHAL_DEFAULT_COORDS.longitude);
    setServiceRadiusKm(activeUser.serviceRadiusKm || 15);
    setTradeCategory(activeUser.tradeCategory);
    setTradeSpecialty(
      mode === 'edit'
        ? activeUser.tradeSpecialty
        : getTradeMeta(activeUser.tradeCategory).specialties[0]
    );
    setDailyRate(activeUser.dailyRate || 750);
    setVisitFee(activeUser.visitFee || 150);
    setExperienceYears(activeUser.experienceYears || 5);
    setPortfolioPhotos(
      mode === 'edit' ? activeUser.portfolioPhotos ?? [] : []
    );
    setAvailableNow(activeUser.availableNow);
    setBio(mode === 'edit' ? activeUser.bio : '');
    setErrorMsg(null);
    setGpsState('idle');
  }, [isOpen, mode, activeUser, user?.displayName]);

  if (!isOpen) return null;

  const activeTradeMeta = getTradeMeta(tradeCategory);

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsState('error');
      return;
    }
    setGpsState('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Math.round(pos.coords.latitude * 10000) / 10000);
        setLongitude(Math.round(pos.coords.longitude * 10000) / 10000);
        setGpsState('locked');
      },
      () => setGpsState('error'),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    try {
      const nextPhotos = [...portfolioPhotos];
      for (const file of Array.from(files)) {
        if (nextPhotos.length >= 4) break;
        const compressed = await compressPortfolioImage(file);
        nextPhotos.push(compressed);
      }
      setPortfolioPhotos(nextPhotos.slice(0, 4));
    } catch {
      setErrorMsg(
        isOr
          ? 'ଫଟୋ ଅପଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Could not process the selected photo. Please try a JPG or PNG image.'
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanLocality = locality.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setErrorMsg(isOr ? 'ଦୟାକରି ଆପଣଙ୍କ ପୂର୍ଣ୍ଣ ନାମ ଲେଖନ୍ତୁ।' : 'Please enter your full name.');
      return;
    }
    if (cleanLocality.length < 2) {
      setErrorMsg(
        isOr
          ? 'ଦୟାକରି ଆପଣଙ୍କ ଗ୍ରାମ / ସହର ଲେଖନ୍ତୁ।'
          : 'Please enter your exact town, village, or locality.'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg(
        isOr
          ? 'ଦୟାକରି ୧୦ ଅଙ୍କ ବିଶିଷ୍ଟ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।'
          : 'Please enter a valid 10-digit phone number.'
      );
      return;
    }

    const fallbackCoords = resolveLocalityCoords(cleanLocality);
    const finalPhotos =
      role === 'provider'
        ? portfolioPhotos.length > 0
          ? portfolioPhotos
          : [activeTradeMeta.defaultPhoto]
        : [];

    onSaveProfile(
      {
        role,
        name: cleanName,
        phone: cleanPhone,
        locality: cleanLocality,
        latitude: Number.isFinite(latitude) ? latitude : fallbackCoords.latitude,
        longitude: Number.isFinite(longitude) ? longitude : fallbackCoords.longitude,
        serviceRadiusKm,
        tradeCategory,
        tradeSpecialty:
          role === 'provider'
            ? tradeSpecialty.trim() || activeTradeMeta.specialties[0]
            : 'Service Seeker',
        dailyRate: role === 'provider' ? Math.max(200, dailyRate) : 0,
        visitFee: role === 'provider' ? Math.max(0, visitFee) : 0,
        experienceYears: role === 'provider' ? Math.max(0, experienceYears) : 0,
        portfolioPhotos: finalPhotos,
        availableNow,
        bio:
          bio.trim() ||
          (role === 'provider'
            ? isOr
              ? `${cleanLocality} ରେ ${activeTradeMeta.labelOr} ବିଶେଷଜ୍ଞ (${serviceRadiusKm} କି.ମି. ସେବା)`
              : `Skilled ${activeTradeMeta.labelEn.toLowerCase()} professional serving ${cleanLocality} within ${serviceRadiusKm} km.`
            : isOr
            ? `${cleanLocality} ନିବାସୀ · ବିଶ୍ୱସ୍ତ କୌଶଳ ସେବା ଗ୍ରାହକ`
            : `Local resident in ${cleanLocality} seeking trusted skilled professionals.`),
      },
      mode === 'register'
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'କୌଶଳ ହବ୍ ପ୍ରୋଫାଇଲ୍ ପଞ୍ଜୀକରଣ' : 'Kaushal Hub Profile & Role Setup'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-5 app-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-amber-800">
              {isOr ? 'କୌଶଳ ହବ୍ · ଦ୍ୱୈତ ଭୂମିକା ପଞ୍ଜୀକରଣ' : 'Kaushal Hub · Dual-Role Onboarding'}
            </p>
            <h2 className="text-xl font-extrabold text-slate-950 tracking-tight">
              {mode === 'register'
                ? isOr
                  ? 'ଗ୍ରାହକ କିମ୍ବା କୁଶଳୀ କାରିଗର ଭାବେ ଯୋଗ ଦିଅନ୍ତୁ'
                  : 'Choose Your Role in Kaushal Hub'
                : isOr
                ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ଓ ସେବା ପରିସର'
                : 'Manage Profile, Rates & Portfolio'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cloud Sync Bar */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 truncate">
                {user
                  ? isOr
                    ? `କ୍ଲାଉଡ୍ ସିଙ୍କ୍ ସକ୍ରିୟ (${user.email ?? user.displayName ?? 'Signed In'})`
                    : `Cloud Sync Active (${user.email ?? user.displayName ?? 'Signed In'})`
                  : isOr
                  ? 'ଅଫଲାଇନ୍ ମୋଡ୍ · ଗୁଗଲ୍ ସାଇନ୍-ଇନ୍ କରି ସିଙ୍କ୍ କରନ୍ତୁ'
                  : 'Offline Mode · Sign in with Google to sync records'}
              </p>
              <p className="text-[11px] font-medium text-slate-600">
                {isOr
                  ? 'ପ୍ରୋଫାଇଲ୍, ବୁକିଂ ଓ ରେଟିଂ ସୁରକ୍ଷିତ ରହିବ'
                  : 'Persists profiles, dispatches, quotes & verified reviews'}
              </p>
            </div>
          </div>

          {!user && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signIn()}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[40px]"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>{isOr ? 'ଗୁଗଲ୍ ସାଇନ୍-ଇନ୍' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Dual Role Selector */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">
              {isOr ? '୧. ଆପଣଙ୍କ ଭୂମିକା ବାଛନ୍ତୁ *' : '1. Select Your Role *'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRole('seeker')}
                className={`app-tactile rounded-2xl border p-4 text-left cursor-pointer min-h-[92px] flex flex-col justify-between ${
                  role === 'seeker'
                    ? 'bg-slate-950 text-white border-slate-950 shadow-md'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-amber-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <UserRound className="w-5 h-5" />
                  {role === 'seeker' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                </div>
                <div className="mt-2">
                  <p className="text-sm font-extrabold">
                    {isOr ? 'ଗ୍ରାହକ (Service Seeker)' : 'Service Seeker (Customer)'}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      role === 'seeker' ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {isOr
                      ? 'ନିକଟସ୍ଥ କାରିଗର ଖୋଜନ୍ତୁ, ଜରୁରୀ ସେବା ବୁକ୍ ଓ କୋଟ୍ ନିଅନ୍ତୁ'
                      : 'Find verified tradespeople, dispatch emergency help & book'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('provider')}
                className={`app-tactile rounded-2xl border p-4 text-left cursor-pointer min-h-[92px] flex flex-col justify-between ${
                  role === 'provider'
                    ? 'bg-amber-800 text-white border-amber-900 shadow-md'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-amber-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Wrench className="w-5 h-5" />
                  {role === 'provider' && <CheckCircle2 className="w-4 h-4 text-amber-200" />}
                </div>
                <div className="mt-2">
                  <p className="text-sm font-extrabold">
                    {isOr ? 'ସେବା ପ୍ରଦାନକାରୀ (Provider)' : 'Service Provider (Professional)'}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      role === 'provider' ? 'text-amber-100' : 'text-slate-600'
                    }`}
                  >
                    {isOr
                      ? 'ନିଜର କୌଶଳ, ଦର, ପରିସର ଓ କାର୍ଯ୍ୟ ଫଟୋ ତାଲିକାଭୁକ୍ତ କରନ୍ତୁ'
                      : 'List trade, service radius, daily rate & work portfolio'}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Identity & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="kh-name" className="text-xs font-extrabold text-slate-800 block">
                {isOr ? 'ପୂର୍ଣ୍ଣ ନାମ *' : 'Full Name *'}
              </label>
              <input
                id="kh-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isOr ? 'ଯଥା: ପ୍ରକାଶ ସ୍ୱାଇଁ' : 'e.g. Prakash Swain'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="kh-phone" className="text-xs font-extrabold text-slate-800 block">
                {isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର *' : 'Contact Phone *'}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="kh-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98614 22019"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 font-mono-tabular min-h-[46px]"
                />
              </div>
            </div>
          </div>

          {/* 3. Locality & GPS */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="kh-locality" className="text-xs font-extrabold text-slate-800">
                {isOr ? 'ସଠିକ୍ ସ୍ଥାନ / ଅଞ୍ଚଳ ଓ GPS *' : 'Exact Locality / Town & GPS *'}
              </label>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer min-h-[36px]"
              >
                {gpsState === 'locating' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                <span>{isOr ? 'ଲାଇଭ୍ GPS' : 'Use Live GPS'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <MapPin className="w-4 h-4 text-amber-800 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="kh-locality"
                  type="text"
                  required
                  value={locality}
                  onChange={(e) => {
                    setLocality(e.target.value);
                    const coords = resolveLocalityCoords(e.target.value);
                    setLatitude(coords.latitude);
                    setLongitude(coords.longitude);
                  }}
                  placeholder={isOr ? 'ଯଥା: ଇଚ୍ଛାପୁର, ସମ୍ବଲପୁର' : 'e.g. Ichhapur, Sambalpur'}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
                />
              </div>

              <select
                aria-label={isOr ? 'ଅଞ୍ଚଳ ବାଛନ୍ତୁ' : 'Pick locality preset'}
                defaultValue=""
                onChange={(e) => {
                  const found = KAUSHAL_LOCALITY_PRESETS.find((l) => l.id === e.target.value);
                  if (!found) return;
                  setLocality(isOr ? found.nameOr : found.nameEn);
                  setLatitude(found.latitude);
                  setLongitude(found.longitude);
                  setGpsState('locked');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 min-h-[46px]"
              >
                <option value="" disabled>
                  {isOr ? 'କିମ୍ବା ନିକଟସ୍ଥ ଅଞ୍ଚଳ ବାଛନ୍ତୁ...' : 'Or pick local area...'}
                </option>
                {KAUSHAL_LOCALITY_PRESETS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {isOr ? loc.nameOr : loc.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular">
              {gpsState === 'error'
                ? isOr
                  ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ · ଅଞ୍ଚଳ କୋଅର୍ଡିନେଟ୍ ବ୍ୟବହାର ହେଉଛି'
                  : 'GPS declined · Using locality coordinates'
                : `${latitude.toFixed(4)}°N, ${longitude.toFixed(4)}°E`}
            </p>
          </div>

          {/* 4. Provider-Specific Trade, Service Radius, Rates & Portfolio Photos */}
          {role === 'provider' && (
            <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-slate-800">
                  {isOr ? 'ଆପଣଙ୍କ ବୃତ୍ତି ବର୍ଗ (Trade Category) *' : 'Primary Trade Category *'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {TRADE_CATEGORIES.map((tc) => {
                    const selected = tradeCategory === tc.id;
                    return (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => {
                          setTradeCategory(tc.id);
                          setTradeSpecialty(tc.specialties[0]);
                        }}
                        className={`app-tactile rounded-xl border px-3 py-2.5 text-xs font-extrabold text-center cursor-pointer min-h-[44px] ${
                          selected
                            ? 'bg-amber-800 text-white border-amber-900'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-amber-600'
                        }`}
                      >
                        {isOr ? tc.labelOr : tc.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="kh-spec" className="text-xs font-extrabold text-slate-800 block">
                  {isOr ? 'ବିଶେଷ ଦକ୍ଷତା (Specialty)' : 'Trade Specialty'}
                </label>
                <input
                  id="kh-spec"
                  type="text"
                  value={tradeSpecialty}
                  onChange={(e) => setTradeSpecialty(e.target.value)}
                  placeholder={activeTradeMeta.specialties[0]}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[44px]"
                />
              </div>

              {/* Service Radius */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                  <span>{isOr ? 'ସେବା ପରିସର (Service Radius)' : 'Service Radius (km)'}</span>
                  <span className="font-mono-tabular text-amber-900">{serviceRadiusKm} km</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {KAUSHAL_RADIUS_OPTIONS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setServiceRadiusKm(km)}
                      className={`app-tactile px-3 py-1.5 rounded-xl border text-xs font-extrabold font-mono-tabular cursor-pointer min-h-[36px] ${
                        serviceRadiusKm === km
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
              </div>

              {/* Rates & Experience */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-700 block">
                    {isOr ? 'ଦୈନିକ ଦର (₹)' : 'Daily Rate (₹)'}
                  </label>
                  <input
                    type="number"
                    min={200}
                    max={20000}
                    step={50}
                    value={dailyRate}
                    onChange={(e) => setDailyRate(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-extrabold font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-700 block">
                    {isOr ? 'ଭିଜିଟ୍ ଫି (₹)' : 'Visit Fee (₹)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step={50}
                    value={visitFee}
                    onChange={(e) => setVisitFee(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-extrabold font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-700 block">
                    {isOr ? 'ଅଭିଜ୍ଞତା (ବର୍ଷ)' : 'Exp (Years)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-extrabold font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                </div>
              </div>

              {/* Portfolio Photos Uploader */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800">
                    {isOr ? 'କାର୍ଯ୍ୟ ପୋର୍ଟଫୋଲିଓ ଫଟୋ (ସର୍ବାଧିକ ୪)' : 'Portfolio Photos (Up to 4)'}
                  </span>
                  <button
                    type="button"
                    disabled={uploadingPhoto || portfolioPhotos.length >= 4}
                    onClick={() => fileInputRef.current?.click()}
                    className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-amber-700 px-3 py-1.5 text-xs font-extrabold text-slate-900 disabled:opacity-50 cursor-pointer min-h-[38px]"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-amber-800" />
                    )}
                    <span>{isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Photo'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="hidden"
                  />
                </div>

                {portfolioPhotos.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {portfolioPhotos.map((src, idx) => (
                      <div
                        key={`${idx}_${src.slice(0, 24)}`}
                        className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={src}
                          alt={`Portfolio sample ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() =>
                            setPortfolioPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 w-7 h-7 rounded-lg bg-slate-950/75 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] font-medium text-slate-600">
                    {isOr
                      ? 'ଆପଣଙ୍କ ପୂର୍ବ କାମର ଫଟୋ ଯୋଡ଼ନ୍ତୁ (ନଥିଲେ ବୃତ୍ତି ଅନୁଯାୟୀ ନମୁନା ଫଟୋ ଦେଖାଯିବ)।'
                      : 'Upload photos of your finished work (a trade photo will be attached if left blank).'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Short Bio */}
          <div className="space-y-1.5">
            <label htmlFor="kh-bio" className="text-xs font-extrabold text-slate-800 block">
              {isOr ? 'ସଂକ୍ଷିପ୍ତ ବିବରଣୀ (ଇଚ୍ଛାଧୀନ)' : 'Short Bio / Tools & Services (Optional)'}
            </label>
            <input
              id="kh-bio"
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isOr
                  ? 'ଯଥା: ୨୪x୭ ଜରୁରୀ ପାଇପ୍ ମରାମତି, ନୂଆ ଘର ୱାୟାରିଂ...'
                  : 'e.g. 24x7 emergency pipe repair, MCB board installation, full tool kit...'
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 min-h-[46px]"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/20 cursor-pointer min-h-[54px]"
          >
            <UserCheck className="w-5 h-5 shrink-0" />
            <span>
              {mode === 'register'
                ? isOr
                  ? 'ପଞ୍ଜୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ'
                  : 'Complete Kaushal Registration'
                : isOr
                ? 'ପ୍ରୋଫାଇଲ୍ ସେଭ୍ କରନ୍ତୁ'
                : 'Save Profile Changes'}
            </span>
          </button>
        </form>

        {/* Quick Account Switcher */}
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <p className="text-xs font-extrabold text-slate-600">
            {isOr
              ? 'କିମ୍ବା ତୁରନ୍ତ ଗ୍ରାହକ / କାରିଗର ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ'
              : 'Or Switch Registered Account (Customer / Professional)'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {profiles.map((p) => {
              const isCurrent = p.id === activeUser.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSwitchProfile(p.id);
                    onClose();
                  }}
                  className={`app-tactile rounded-xl border px-3 py-2.5 text-left cursor-pointer min-h-[54px] flex items-center justify-between gap-2 ${
                    isCurrent
                      ? 'bg-emerald-50 border-emerald-700 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-amber-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{p.name}</p>
                    <p className="text-[11px] font-semibold text-slate-600 truncate">
                      {getKaushalRoleLabel(p.role, lang)} · {p.locality}
                    </p>
                  </div>
                  {isCurrent && <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
