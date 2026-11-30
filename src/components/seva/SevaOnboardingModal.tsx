import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Compass,
  HardHat,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  Tractor,
  UserCheck,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  DEFAULT_COORDS,
  ODISHA_VILLAGE_PRESETS,
  OPERATING_RADIUS_OPTIONS,
  getRoleLabel,
  resolveVillageCoords,
  type UserProfile,
  type UserRole,
} from '../../utils/rojgarStorage';
import { useFirebaseAuth } from '../../contexts/FirebaseAuthContext';

interface SevaOnboardingModalProps {
  lang: Language;
  isOpen: boolean;
  mode: 'register' | 'edit';
  activeUser: UserProfile;
  profiles: UserProfile[];
  onClose: () => void;
  onSaveProfile: (
    data: {
      role: UserRole;
      name: string;
      village: string;
      phone: string;
      latitude: number;
      longitude: number;
      operatingRadiusKm: number;
      bio: string;
      skills: string[];
    },
    isNewProfile: boolean
  ) => void;
  onSwitchDemoProfile: (profileId: string) => void;
}

const ROLE_CARDS: Array<{
  id: UserRole;
  icon: typeof Sprout;
  titleEn: string;
  titleOr: string;
  descEn: string;
  descOr: string;
  accent: string;
}> = [
  {
    id: 'farmer',
    icon: Sprout,
    titleEn: 'Farmer',
    titleOr: 'ଚାଷୀ',
    descEn: 'Hire nearby laborers, post farm jobs & book tractors',
    descOr: 'ନିକଟସ୍ଥ ଶ୍ରମିକ ନିଯୁକ୍ତ, କାମ ପୋଷ୍ଟ ଓ ଟ୍ରାକ୍ଟର ବୁକ୍ କରନ୍ତୁ',
    accent: 'bg-emerald-900 text-white border-emerald-950',
  },
  {
    id: 'laborer',
    icon: HardHat,
    titleEn: 'Laborer',
    titleOr: 'ଶ୍ରମିକ',
    descEn: 'Accept nearby farm jobs in 1 tap & share work availability',
    descOr: '୧ ଟ୍ୟାପ୍‌ରେ ନିକଟସ୍ଥ କାମ ଗ୍ରହଣ ଓ ଉପଲବ୍ଧତା ଜଣାନ୍ତୁ',
    accent: 'bg-amber-800 text-white border-amber-900',
  },
  {
    id: 'equipment_owner',
    icon: Tractor,
    titleEn: 'Equipment Owner',
    titleOr: 'ଯନ୍ତ୍ର ମାଲିକ',
    descEn: 'Rent tractors, harvesters & threshers within your radius',
    descOr: 'ନିଜ ପରିସରରେ ଟ୍ରାକ୍ଟର, ହାର୍ଭେଷ୍ଟର ଓ ଥ୍ରେସର ଭଡ଼ା ଦିଅନ୍ତୁ',
    accent: 'bg-slate-900 text-white border-slate-950',
  },
];

const DEFAULT_SKILL_CHIPS: Record<UserRole, string[]> = {
  farmer: ['Paddy Farming', 'Vegetable Farming', 'Pulses & Oilseeds', 'Irrigated Land'],
  laborer: ['Paddy Transplanting', 'Harvesting', 'Weeding', 'Spraying', 'Grain Bagging'],
  equipment_owner: ['Tractor + Rotavator', 'Combine Harvester', 'Paddy Thresher', 'Power Tiller'],
};

export function SevaOnboardingModal({
  lang,
  isOpen,
  mode,
  activeUser,
  profiles,
  onClose,
  onSaveProfile,
  onSwitchDemoProfile,
}: SevaOnboardingModalProps) {
  const isOr = lang === 'or';
  const { user, signIn, signingIn } = useFirebaseAuth();

  const [role, setRole] = useState<UserRole>(activeUser.role);
  const [name, setName] = useState(mode === 'edit' ? activeUser.name : user?.displayName ?? '');
  const [village, setVillage] = useState(activeUser.village);
  const [phone, setPhone] = useState(mode === 'edit' ? activeUser.phone : '');
  const [latitude, setLatitude] = useState(activeUser.latitude);
  const [longitude, setLongitude] = useState(activeUser.longitude);
  const [operatingRadiusKm, setOperatingRadiusKm] = useState(activeUser.operatingRadiusKm || 25);
  const [bio, setBio] = useState(mode === 'edit' ? activeUser.bio : '');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(activeUser.skills ?? []);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'locked' | 'error'>('idle');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRole(activeUser.role);
    setName(mode === 'edit' ? activeUser.name : user?.displayName ?? '');
    setVillage(activeUser.village);
    setPhone(mode === 'edit' ? activeUser.phone : '');
    setLatitude(activeUser.latitude ?? DEFAULT_COORDS.latitude);
    setLongitude(activeUser.longitude ?? DEFAULT_COORDS.longitude);
    setOperatingRadiusKm(activeUser.operatingRadiusKm || 25);
    setBio(mode === 'edit' ? activeUser.bio : '');
    setSelectedSkills(mode === 'edit' ? activeUser.skills ?? [] : []);
    setFormError(null);
    setGpsStatus('idle');
  }, [isOpen, mode, activeUser, user?.displayName]);

  if (!isOpen) return null;

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Math.round(pos.coords.latitude * 10000) / 10000);
        setLongitude(Math.round(pos.coords.longitude * 10000) / 10000);
        setGpsStatus('locked');
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleSelectVillagePreset = (presetId: string) => {
    const found = ODISHA_VILLAGE_PRESETS.find((v) => v.id === presetId);
    if (!found) return;
    setVillage(isOr ? found.nameOr : found.nameEn);
    setLatitude(found.latitude);
    setLongitude(found.longitude);
    setGpsStatus('locked');
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill].slice(0, 6)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanVillage = village.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setFormError(isOr ? 'ଦୟାକରି ଆପଣଙ୍କ ପୂର୍ଣ୍ଣ ନାମ ଲେଖନ୍ତୁ।' : 'Please enter your full name.');
      return;
    }
    if (cleanVillage.length < 2) {
      setFormError(
        isOr ? 'ଦୟାକରି ଆପଣଙ୍କ ଗ୍ରାମ / ସ୍ଥାନ ଲେଖନ୍ତୁ।' : 'Please enter your exact village or location.'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setFormError(
        isOr
          ? 'ଦୟାକରି ୧୦ ଅଙ୍କ ବିଶିଷ୍ଟ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।'
          : 'Please enter a valid 10-digit mobile contact number.'
      );
      return;
    }

    const fallbackCoords = resolveVillageCoords(cleanVillage);
    const finalLat = Number.isFinite(latitude) ? latitude : fallbackCoords.latitude;
    const finalLon = Number.isFinite(longitude) ? longitude : fallbackCoords.longitude;

    onSaveProfile(
      {
        role,
        name: cleanName,
        village: cleanVillage,
        phone: cleanPhone,
        latitude: finalLat,
        longitude: finalLon,
        operatingRadiusKm,
        bio:
          bio.trim() ||
          (role === 'farmer'
            ? isOr
              ? `${cleanVillage} ଚାଷୀ · ନିୟମିତ କୃଷି କାର୍ଯ୍ୟ`
              : `Registered farmer in ${cleanVillage}`
            : role === 'laborer'
            ? isOr
              ? `${cleanVillage} କୃଷି ଶ୍ରମିକ · ${operatingRadiusKm} କି.ମି. ପରିସର`
              : `Registered farm laborer in ${cleanVillage} (${operatingRadiusKm} km radius)`
            : isOr
            ? `${cleanVillage} କୃଷି ଯନ୍ତ୍ରପାତି ମାଲିକ · ${operatingRadiusKm} କି.ମି. ସେବା`
            : `Registered equipment owner serving within ${operatingRadiusKm} km of ${cleanVillage}`),
        skills: selectedSkills.length > 0 ? selectedSkills : DEFAULT_SKILL_CHIPS[role].slice(0, 2),
      },
      mode === 'register'
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ସେବା ଓ ବଜାର ପ୍ରୋଫାଇଲ୍ ପଞ୍ଜୀକରଣ' : 'Seva and Bazaar Profile Registration'}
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
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              {mode === 'register'
                ? isOr
                  ? 'ନୂତନ ପଞ୍ଜୀକରଣ · ଜିଓ-ଫେନ୍ସ ସେବା'
                  : 'Role-Based Onboarding · Geo-Fenced Network'
                : isOr
                ? 'ପ୍ରୋଫାଇଲ୍ ଓ ପରିସର ପରିଚାଳନା'
                : 'Profile & Operational Radius'}
            </p>
            <h2 className="text-xl font-extrabold text-slate-950 tracking-tight">
              {mode === 'register'
                ? isOr
                  ? 'ଆପଣଙ୍କ ଭୂମିକା ବାଛନ୍ତୁ ଓ ପଞ୍ଜୀକରଣ କରନ୍ତୁ'
                  : 'Register Your Role in Seva & Bazaar'
                : isOr
                ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ଅପଡେଟ୍ କରନ୍ତୁ'
                : 'Manage Your Role & Location'}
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
            <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center shrink-0">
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
                  : 'Offline Storage · Sign in to sync across devices'}
              </p>
              <p className="text-[11px] font-medium text-slate-600">
                {isOr
                  ? 'ପ୍ରୋଫାଇଲ୍, ଜବ୍, ବୁକିଂ ଓ ରେଟିଂ ସୁରକ୍ଷିତ ରହିବ'
                  : 'Syncs profiles, geo-fenced jobs, bookings & trust reviews'}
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
          {/* 1. Role Selection */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
              {isOr ? '୧. ଆପଣଙ୍କ ଭୂମିକା ବାଛନ୍ତୁ *' : '1. Select Your Role *'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                const active = role === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setRole(card.id)}
                    className={`app-tactile rounded-2xl border p-3.5 text-left transition-colors cursor-pointer min-h-[104px] flex flex-col justify-between ${
                      active
                        ? `${card.accent} shadow-md`
                        : 'bg-white border-slate-200 text-slate-900 hover:border-emerald-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                      {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </div>
                    <div className="mt-2">
                      <p className="text-sm font-extrabold leading-tight">
                        {isOr ? card.titleOr : card.titleEn}
                      </p>
                      <p
                        className={`text-[11px] mt-1 leading-snug ${
                          active ? 'text-white/85' : 'text-slate-600'
                        }`}
                      >
                        {isOr ? card.descOr : card.descEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Mandatory Identity & Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="seva-full-name"
                className="text-xs font-extrabold text-slate-800 block"
              >
                {isOr ? 'ପୂର୍ଣ୍ଣ ନାମ *' : 'Full Name *'}
              </label>
              <input
                id="seva-full-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isOr ? 'ଯଥା: ରମେଶ ପ୍ରଧାନ' : 'e.g. Ramesh Pradhan'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="seva-phone" className="text-xs font-extrabold text-slate-800 block">
                {isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର *' : 'Contact Phone *'}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="seva-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98610 12345"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 font-mono-tabular min-h-[46px]"
                />
              </div>
            </div>
          </div>

          {/* 3. Exact Village / Location + Live GPS */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="seva-village" className="text-xs font-extrabold text-slate-800">
                {isOr ? 'ସଠିକ୍ ଗ୍ରାମ / ସ୍ଥାନ ଓ GPS *' : 'Exact Village / Location & GPS *'}
              </label>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer min-h-[36px]"
              >
                {gpsStatus === 'locating' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                <span>
                  {gpsStatus === 'locating'
                    ? isOr
                      ? 'GPS ଖୋଜୁଛି...'
                      : 'Locating GPS...'
                    : isOr
                    ? 'ଲାଇଭ୍ GPS ନିଅନ୍ତୁ'
                    : 'Use Live GPS'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <MapPin className="w-4 h-4 text-emerald-800 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="seva-village"
                  type="text"
                  required
                  value={village}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setVillage(nextVal);
                    const coords = resolveVillageCoords(nextVal);
                    setLatitude(coords.latitude);
                    setLongitude(coords.longitude);
                  }}
                  placeholder={isOr ? 'ଗ୍ରାମ, ବ୍ଲକ୍, ଜିଲ୍ଲା' : 'Village, Block, District'}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 min-h-[46px]"
                />
              </div>

              <select
                aria-label={isOr ? 'ଓଡ଼ିଶା ଗ୍ରାମ ବାଛନ୍ତୁ' : 'Select Odisha village preset'}
                defaultValue=""
                onChange={(e) => handleSelectVillagePreset(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 min-h-[46px]"
              >
                <option value="" disabled>
                  {isOr ? 'କିମ୍ବା ନିକଟସ୍ଥ ଗ୍ରାମ ବାଛନ୍ତୁ...' : 'Or pick village hub...'}
                </option>
                {ODISHA_VILLAGE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {isOr ? preset.nameOr : preset.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] font-semibold text-slate-600 font-mono-tabular">
              {gpsStatus === 'error'
                ? isOr
                  ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ · ଗ୍ରାମର ସଠିକ୍ କୋଅର୍ଡିନେଟ୍ ବ୍ୟବହାର ହେଉଛି'
                  : 'GPS permission unavailable · Using village coordinates'
                : `${isOr ? 'ଜିଓ-ପଏଣ୍ଟ' : 'Geo-coordinates'}: ${latitude.toFixed(4)}°N, ${longitude.toFixed(4)}°E`}
            </p>
          </div>

          {/* 4. Operational Radius (km) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="seva-radius" className="text-xs font-extrabold text-slate-800">
                {isOr ? 'କାର୍ଯ୍ୟ ପରିସର (Operational Radius) *' : 'Operational Radius (km) *'}
              </label>
              <span className="text-sm font-extrabold text-emerald-900 font-mono-tabular">
                {operatingRadiusKm} km
              </span>
            </div>

            <input
              id="seva-radius"
              type="range"
              min={5}
              max={60}
              step={5}
              value={operatingRadiusKm}
              onChange={(e) => setOperatingRadiusKm(Number(e.target.value))}
              className="w-full accent-emerald-800 cursor-pointer"
            />

            <div className="flex flex-wrap gap-1.5">
              {OPERATING_RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setOperatingRadiusKm(km)}
                  className={`app-tactile px-3 py-1.5 rounded-xl border text-xs font-extrabold font-mono-tabular cursor-pointer min-h-[36px] ${
                    operatingRadiusKm === km
                      ? 'bg-emerald-900 text-white border-emerald-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          {/* 5. Role-Specific Skills / Focus */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-800">
              {role === 'farmer'
                ? isOr
                  ? 'ମୁଖ୍ୟ ଫସଲ / କୃଷି ବିବରଣୀ'
                  : 'Primary Crops & Farm Focus'
                : role === 'laborer'
                ? isOr
                  ? 'ଆପଣଙ୍କ କୃଷି ଦକ୍ଷତା'
                  : 'Your Farm Work Skills'
                : isOr
                ? 'ଆପଣଙ୍କ ଯନ୍ତ୍ରପାତି ବର୍ଗ'
                : 'Machinery Fleet Focus'}
            </p>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_SKILL_CHIPS[role].map((skill) => {
                const picked = selectedSkills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    className={`app-tactile px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer min-h-[38px] ${
                      picked
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {picked ? '✓ ' : '+ '}
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bio */}
          <div className="space-y-1.5">
            <label htmlFor="seva-bio" className="text-xs font-extrabold text-slate-800 block">
              {isOr ? 'ସଂକ୍ଷିପ୍ତ ପରିଚୟ (ଇଚ୍ଛାଧୀନ)' : 'Short Bio / Experience (Optional)'}
            </label>
            <input
              id="seva-bio"
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isOr
                  ? 'ଯଥା: ୫ ଏକର ଧାନ ଚାଷ / ୪ ଜଣିଆ ଦଳ / ଟ୍ରାକ୍ଟର ଓ ଡ୍ରାଇଭର...'
                  : 'e.g. 5 acres paddy farm / 4-person crew / 50 HP tractor with driver...'
              }
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 min-h-[46px]"
            />
          </div>

          {formError && (
            <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {formError}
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
                  : 'Complete Registration'
                : isOr
                ? 'ପ୍ରୋଫାଇଲ୍ ସେଭ୍ କରନ୍ତୁ'
                : 'Save Profile & Radius'}
            </span>
          </button>
        </form>

        {/* Quick Demo Profile Switcher */}
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
            {isOr
              ? 'କିମ୍ବା ତୁରନ୍ତ ଭୂମିକା ବଦଳାଇ ପରୀକ୍ଷା କରନ୍ତୁ (Switch Account)'
              : 'Or Switch Registered Account to Test Any Role'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {profiles.map((p) => {
              const isCurrent = p.id === activeUser.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSwitchDemoProfile(p.id);
                    onClose();
                  }}
                  className={`app-tactile rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer min-h-[54px] flex items-center justify-between gap-2 ${
                    isCurrent
                      ? 'bg-emerald-50 border-emerald-700 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-emerald-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{p.name}</p>
                    <p className="text-[11px] font-semibold text-slate-600 truncate">
                      {getRoleLabel(p.role, lang)} · {p.village} ·{' '}
                      <span className="font-mono-tabular">{p.operatingRadiusKm} km</span>
                    </p>
                  </div>
                  {isCurrent && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
