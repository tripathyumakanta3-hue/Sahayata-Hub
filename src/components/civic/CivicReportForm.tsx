import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  MapPin,
  RefreshCw,
  Trash2,
  Send,
  CheckCircle2,
  SwitchCamera,
  X,
  Building2,
  Landmark,
  Zap,
  ShieldAlert,
  Droplets,
  Trash,
  Navigation,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  CIVIC_CATEGORIES,
  ODISHA_CIVIC_DISTRICTS,
  previewAuthorityDestination,
  stampGeoTagOntoPhoto,
  type CivicCategoryId,
  type CivicGeoLocation,
  type CivicLocalityType,
  type CivicReportRecord,
  type CivicSeverity,
} from '../../utils/civicTypes';
import type { SubmitCivicReportInput } from '../../context/CivicIssuesContext';
import { SearchableDistrictSelect } from './SearchableDistrictSelect';

interface CivicReportFormProps {
  lang: Language;
  submitting: boolean;
  onSubmit: (input: SubmitCivicReportInput) => Promise<CivicReportRecord>;
  onSubmittedNavigate: (report: CivicReportRecord) => void;
}

const CATEGORY_ICONS: Record<CivicCategoryId, typeof Trash> = {
  sanitation: Trash,
  roads: Navigation,
  streetlights: Zap,
  water_supply: Droplets,
  drainage: Droplets,
  public_safety: ShieldAlert,
};

export function CivicReportForm({
  lang,
  submitting,
  onSubmit,
  onSubmittedNavigate,
}: CivicReportFormProps) {
  const isOr = lang === 'or';

  const [category, setCategory] = useState<CivicCategoryId>('sanitation');
  const [localityType, setLocalityType] = useState<CivicLocalityType>('urban_municipal');
  const [district, setDistrict] = useState<string>('Subarnapur');
  const [wardOrPanchayat, setWardOrPanchayat] = useState<string>('Ward 06, Majhipada');
  const [landmark, setLandmark] = useState<string>('');
  const [severity, setSeverity] = useState<CivicSeverity>('high');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [reporterName, setReporterName] = useState<string>('');
  const [reporterPhone, setReporterPhone] = useState<string>('');

  // Geo-tag state
  const [geo, setGeo] = useState<CivicGeoLocation>(() => {
    const initialPreset =
      ODISHA_CIVIC_DISTRICTS.find((d) => d.name === 'Subarnapur') ?? ODISHA_CIVIC_DISTRICTS[0];
    return {
      latitude: initialPreset.latitude,
      longitude: initialPreset.longitude,
      accuracyMeters: null,
      source: 'manual_district',
      capturedAt: new Date().toISOString(),
    };
  });
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  // Camera & Photo state
  const [rawPhotoDataUrl, setRawPhotoDataUrl] = useState<string | null>(null);
  const [stampedPhotoDataUrl, setStampedPhotoDataUrl] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<CivicReportRecord | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const routingPreview = useMemo(
    () =>
      previewAuthorityDestination({
        category,
        localityType,
        district,
        wardOrPanchayat,
        severity,
      }),
    [category, localityType, district, wardOrPanchayat, severity]
  );

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Re-stamp geo-tag onto photo whenever GPS or district/ward changes
  useEffect(() => {
    if (!rawPhotoDataUrl) {
      setStampedPhotoDataUrl(null);
      return;
    }
    let cancelled = false;
    void stampGeoTagOntoPhoto(rawPhotoDataUrl, {
      latitude: geo.latitude,
      longitude: geo.longitude,
      accuracyMeters: geo.accuracyMeters,
      district,
      locality: wardOrPanchayat || landmark,
    })
      .then((stamped) => {
        if (!cancelled) setStampedPhotoDataUrl(stamped);
      })
      .catch(() => {
        if (!cancelled) setStampedPhotoDataUrl(rawPhotoDataUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [rawPhotoDataUrl, geo.latitude, geo.longitude, geo.accuracyMeters, district, wardOrPanchayat, landmark]);

  const captureGpsLocation = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatusMsg(
        isOr
          ? 'ଏହି ବ୍ରାଉଜର୍‌ରେ GPS ଉପଲବ୍ଧ ନାହିଁ; ଜିଲ୍ଲା ସ୍ଥାନ ବ୍ୟବହାର ହେଉଛି।'
          : 'GPS is unavailable in this browser; using selected district coordinates.'
      );
      return;
    }
    setLocatingGps(true);
    setGpsStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
          source: 'gps',
          capturedAt: new Date().toISOString(),
        });
        setLocatingGps(false);
        setGpsStatusMsg(
          isOr
            ? 'ଲାଇଭ୍ GPS ସ୍ଥାନ ସଫଳତାର ସହ ଯୋଡ଼ାଗଲା।'
            : 'Live GPS coordinates locked and attached.'
        );
      },
      () => {
        setLocatingGps(false);
        setGpsStatusMsg(
          isOr
            ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ; ଜିଲ୍ଲା କେନ୍ଦ୍ର ସ୍ଥାନ ବ୍ୟବହାର ହେଉଛି।'
            : 'GPS permission unavailable; using district reference coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    const preset = ODISHA_CIVIC_DISTRICTS.find((d) => d.name === nextDistrict);
    if (preset) {
      setWardOrPanchayat(
        localityType === 'urban_municipal' ? preset.sampleWard : preset.samplePanchayat
      );
      if (geo.source !== 'gps') {
        setGeo({
          latitude: preset.latitude,
          longitude: preset.longitude,
          accuracyMeters: null,
          source: 'manual_district',
          capturedAt: new Date().toISOString(),
        });
      }
    }
  };

  const handleLocalityTypeChange = (nextType: CivicLocalityType) => {
    setLocalityType(nextType);
    const preset = ODISHA_CIVIC_DISTRICTS.find((d) => d.name === district);
    if (preset) {
      setWardOrPanchayat(
        nextType === 'urban_municipal' ? preset.sampleWard : preset.samplePanchayat
      );
    }
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setPhotoError(null);
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError(
        isOr
          ? 'କ୍ୟାମେରା ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Camera access is not supported in this browser. Please upload a photo instead.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setFacingMode(mode);
      // Automatically try locking GPS while camera opens
      if (geo.source !== 'gps') {
        captureGpsLocation();
      }
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setPhotoError(
        isOr
          ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଫଟୋ ଅପଲୋଡ୍ ବଟନ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Could not open camera. Please allow camera permission or upload an image.'
      );
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setRawPhotoDataUrl(dataUrl);
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError(
        isOr ? 'କେବଳ JPG, PNG କିମ୍ବା WebP ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।' : 'Please select a JPG, PNG, or WebP photo.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError(isOr ? 'ଫଟୋ 8 MB ରୁ କମ୍ ହେବା ଉଚିତ।' : 'Photo file must be under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawPhotoDataUrl(reader.result);
        if (geo.source !== 'gps') {
          captureGpsLocation();
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 4) {
      setFormError(
        isOr
          ? 'ଦୟାକରି ସମସ୍ୟାର ସଂକ୍ଷିପ୍ତ ଶୀର୍ଷକ ଲେଖନ୍ତୁ (ଅତି କମ୍‌ରେ ୪ ଅକ୍ଷର)।'
          : 'Please enter a short issue title (at least 4 characters).'
      );
      return;
    }
    if (description.trim().length < 10) {
      setFormError(
        isOr
          ? 'ଦୟାକରି ସମସ୍ୟାର ବିବରଣୀ ଅତି କମ୍‌ରେ ୧୦ ଅକ୍ଷରରେ ଲେଖନ୍ତୁ।'
          : 'Please describe the issue in at least 10 characters.'
      );
      return;
    }

    try {
      const created = await onSubmit({
        category,
        severity,
        title: title.trim(),
        description: description.trim(),
        localityType,
        district,
        wardOrPanchayat: wardOrPanchayat.trim(),
        landmark: landmark.trim(),
        reporterName: reporterName.trim() || 'Citizen Reporter',
        reporterPhone: reporterPhone.trim(),
        geo: {
          ...geo,
          capturedAt: geo.capturedAt || new Date().toISOString(),
        },
        photoDataUrl: stampedPhotoDataUrl || rawPhotoDataUrl,
      });
      setLastSubmitted(created);
      setTitle('');
      setDescription('');
      setLandmark('');
      setRawPhotoDataUrl(null);
      setStampedPhotoDataUrl(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit grievance.');
    }
  };

  const selectedCategoryMeta = CIVIC_CATEGORIES.find((c) => c.id === category)!;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT 8 COLUMNS: CITIZEN SUBMISSION FORM */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6"
      >
        <div className="space-y-1 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-950 tracking-tight">
            {isOr ? 'ନୂତନ ନାଗରିକ ସମସ୍ୟା ରିପୋର୍ଟ କରନ୍ତୁ' : 'Report a Civic Issue'}
          </h2>
          <p className="text-sm text-slate-600">
            {isOr
              ? 'ଜିଓ-ଟ୍ୟାଗ୍ ଫଟୋ ଉଠାନ୍ତୁ, ବିଭାଗ ବାଛନ୍ତୁ ଏବଂ ସିଧାସଳଖ ସ୍ଥାନୀୟ କର୍ତ୍ତୃପକ୍ଷଙ୍କ ଡ୍ୟାସବୋର୍ଡକୁ ପଠାନ୍ତୁ।'
              : 'Capture or upload a geo-tagged photo, choose the issue category, and auto-route directly to the responsible local authority.'}
          </p>
        </div>

        {/* Success Receipt Banner */}
        {lastSubmitted && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-emerald-950">
                  {isOr ? 'ଅଭିଯୋଗ ପ୍ରେରିତ ହୋଇଛି' : 'Grievance Routed Successfully'} ·{' '}
                  <span className="font-mono tabular-nums">{lastSubmitted.trackingCode}</span>
                </p>
                <p className="text-xs text-emerald-800">
                  {isOr ? 'ପ୍ରେରିତ କର୍ତ୍ତୃପକ୍ଷ:' : 'Dispatched to:'}{' '}
                  <span className="font-semibold">{lastSubmitted.authority.authorityName}</span> ·{' '}
                  <span className="font-mono tabular-nums">
                    {lastSubmitted.authority.dispatchReceiptId}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSubmittedNavigate(lastSubmitted)}
              className="px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              {isOr ? 'ଲାଇଭ୍ ସ୍ଥିତି ଦେଖନ୍ତୁ' : 'Track Live Status'}
            </button>
          </div>
        )}

        {/* 1. CATEGORY SELECTION */}
        <div className="space-y-2.5">
          <label className="block text-sm font-semibold text-slate-900">
            {isOr ? '୧. ସମସ୍ୟାର ବର୍ଗ ବାଛନ୍ତୁ' : '1. Issue Category'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {CIVIC_CATEGORIES.map((item) => {
              const Icon = CATEGORY_ICONS[item.id];
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  aria-pressed={active}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer min-h-[68px] flex items-start gap-3 ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      active ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-tight">
                      {isOr ? item.labelOr : item.labelEn}
                    </p>
                    <p
                      className={`text-xs mt-1 leading-snug line-clamp-2 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {isOr ? item.shortDescOr : item.shortDescEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. GEO-TAGGED PHOTO CAPTURE / UPLOAD */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {isOr ? '୨. ଜିଓ-ଟ୍ୟାଗ୍ ଫଟୋ ପ୍ରମାଣ' : '2. Geo-Tagged Photo Evidence'}
              </p>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଫଟୋରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ GPS ଅକ୍ଷାଂଶ/ଦ୍ରାଘିମା ଏବଂ ସମୟ ଛାପ ଯୋଡ଼ି ହେବ।'
                  : 'GPS coordinates, locality, and timestamp are stamped automatically onto your photo.'}
              </p>
            </div>
            <button
              type="button"
              onClick={captureGpsLocation}
              disabled={locatingGps}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {locatingGps
                  ? isOr
                    ? 'GPS ଖୋଜୁଛି...'
                    : 'Locking GPS...'
                  : isOr
                  ? 'ଲାଇଭ୍ GPS ନିଅନ୍ତୁ'
                  : 'Lock Live GPS'}
              </span>
            </button>
          </div>

          {/* Coordinates summary line (unboxed metadata) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            <span className="font-semibold text-slate-900">
              {geo.latitude.toFixed(5)}°N, {geo.longitude.toFixed(5)}°E
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {geo.source === 'gps'
                ? isOr
                  ? `ଲାଇଭ୍ GPS (±${geo.accuracyMeters ?? 15}m)`
                  : `Live Device GPS (±${geo.accuracyMeters ?? 15}m)`
                : isOr
                ? `${district} ଜିଲ୍ଲା ସନ୍ଦର୍ଭ ସ୍ଥାନ`
                : `${district} District Reference`}
            </span>
            {gpsStatusMsg && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans text-emerald-800 font-medium">{gpsStatusMsg}</span>
              </>
            )}
          </div>

          {/* Camera / Upload Controls */}
          {!cameraActive && !stampedPhotoDataUrl && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void startCamera('environment')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                <Camera className="w-4 h-4" />
                <span>{isOr ? 'କ୍ୟାମେରାରେ ଫଟୋ ଉଠାନ୍ତୁ' : 'Capture Geo-Tagged Photo'}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                <Upload className="w-4 h-4" />
                <span>{isOr ? 'ଗ୍ୟାଲେରୀରୁ ଅପଲୋଡ୍' : 'Upload Photo'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          )}

          {/* Live Camera Viewport */}
          {cameraActive && (
            <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-950 space-y-0">
              <div className="relative aspect-video bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-2.5 text-xs text-white font-mono tabular-nums">
                  GPS {geo.latitude.toFixed(5)}°N, {geo.longitude.toFixed(5)}°E · {district}
                </div>
              </div>
              <div className="p-3 bg-slate-900 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void startCamera(facingMode === 'environment' ? 'user' : 'environment')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 whitespace-nowrap cursor-pointer min-h-[40px]"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span>{isOr ? 'କ୍ୟାମେରା ବଦଳାନ୍ତୁ' : 'Switch Camera'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    <X className="w-4 h-4" />
                    <span>{isOr ? 'ବାତିଲ୍' : 'Cancel'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isOr ? 'ଫଟୋ ନିଅନ୍ତୁ' : 'Take Photo'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Stamped Photo Preview */}
          {stampedPhotoDataUrl && (
            <div className="space-y-2">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={stampedPhotoDataUrl}
                  alt="Geo-tagged civic issue evidence preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  {isOr
                    ? 'ଜିଓ-ଟ୍ୟାଗ୍ ଷ୍ଟାମ୍ପ ସହିତ ଫଟୋ ପ୍ରସ୍ତୁତ'
                    : 'Geo-tag watermark stamped and ready for authority dispatch'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRawPhotoDataUrl(null);
                    setStampedPhotoDataUrl(null);
                  }}
                  className="inline-flex items-center gap-1 text-rose-700 font-semibold hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଫଟୋ ହଟାନ୍ତୁ' : 'Remove Photo'}</span>
                </button>
              </div>
            </div>
          )}

          {photoError && <p className="text-xs font-medium text-rose-700">{photoError}</p>}
        </div>

        {/* 3. JURISDICTION & LOCATION DETAILS */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-slate-900">
              {isOr ? '୩. ଅଞ୍ଚଳ ଓ ସ୍ଥାନ ବିବରଣୀ' : '3. Jurisdiction & Location'}
            </label>
            <div
              role="group"
              aria-label="Jurisdiction type"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200"
            >
              <button
                type="button"
                onClick={() => handleLocalityTypeChange('urban_municipal')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  localityType === 'urban_municipal'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ସହରୀ / ପୌରପାଳିକା' : 'Urban / Municipal'}
              </button>
              <button
                type="button"
                onClick={() => handleLocalityTypeChange('rural_panchayat')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  localityType === 'rural_panchayat'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isOr ? 'ଗ୍ରାମୀଣ / ପଞ୍ଚାୟତ' : 'Rural / Panchayat'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="civic-district" className="block text-xs font-semibold text-slate-700">
                {isOr ? 'ଜିଲ୍ଲା (ଓଡ଼ିଶାର ୩୦ ଜିଲ୍ଲା)' : 'District (All 30 Odisha Districts)'}
              </label>
              <SearchableDistrictSelect
                id="civic-district"
                lang={lang}
                value={district}
                onChange={handleDistrictChange}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="civic-ward" className="block text-xs font-semibold text-slate-700">
                {localityType === 'urban_municipal'
                  ? isOr
                    ? 'ବ୍ଲକ୍ / ULB ଓ ୱାର୍ଡ'
                    : 'Block / ULB & Ward'
                  : isOr
                  ? 'ବ୍ଲକ୍ / ଗ୍ରାମ ପଞ୍ଚାୟତ'
                  : 'Block / Gram Panchayat'}
              </label>
              <input
                id="civic-ward"
                type="text"
                maxLength={100}
                value={wardOrPanchayat}
                onChange={(e) => setWardOrPanchayat(e.target.value)}
                placeholder={
                  localityType === 'urban_municipal'
                    ? 'e.g., Sonepur ULB, Ward 06, Majhipada'
                    : 'e.g., Binika Block, Rampur Gram Panchayat'
                }
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="civic-landmark" className="block text-xs font-semibold text-slate-700">
                {isOr ? 'ନିକଟତମ ଚିହ୍ନଟ ସ୍ଥାନ (Landmark)' : 'Nearest Landmark'}
              </label>
              <input
                id="civic-landmark"
                type="text"
                maxLength={120}
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder={
                  isOr ? 'ଉଦା: ହାଇସ୍କୁଲ ଛକ / ମାର୍କେଟ୍ ଗେଟ୍' : 'e.g., Near High School Gate or Bus Stand'
                }
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="civic-severity" className="block text-xs font-semibold text-slate-700">
                {isOr ? 'ଜରୁରୀ ସ୍ତର (Severity)' : 'Urgency / Severity'}
              </label>
              <select
                id="civic-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as CivicSeverity)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                <option value="low">{isOr ? 'ସାଧାରଣ (୭୨ ଘଣ୍ଟା SLA)' : 'Low (72h SLA)'}</option>
                <option value="medium">{isOr ? 'ମଧ୍ୟମ (୪୮ ଘଣ୍ଟା SLA)' : 'Medium (48h SLA)'}</option>
                <option value="high">{isOr ? 'ଉଚ୍ଚ (୧୮ ଘଣ୍ଟା SLA)' : 'High (18h SLA)'}</option>
                <option value="urgent">{isOr ? 'ଅତ୍ୟନ୍ତ ଜରୁରୀ (୬ ଘଣ୍ଟା SLA)' : 'Urgent Safety Risk (6h SLA)'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* 4. ISSUE DETAILS & REPORTER */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <label htmlFor="civic-title" className="block text-xs font-semibold text-slate-700">
              {isOr ? '୪. ସମସ୍ୟାର ଶୀର୍ଷକ *' : '4. Issue Headline *'}
            </label>
            <input
              id="civic-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={selectedCategoryMeta.exampleEn}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="civic-desc" className="block text-xs font-semibold text-slate-700">
              {isOr ? 'ବିସ୍ତୃତ ବିବରଣୀ *' : 'Detailed Description *'}
            </label>
            <textarea
              id="civic-desc"
              required
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isOr
                  ? 'କେତେ ଦିନ ଧରି ସମସ୍ୟା ଅଛି, କେଉଁ ସ୍ଥାନରେ ଅଛି ଏବଂ ନାଗରିକମାନେ କି ଅସୁବିଧା ଭୋଗୁଛନ୍ତି ଲେଖନ୍ତୁ...'
                  : 'Describe how long the issue has persisted, exact spot, and impact on commuters or residents...'
              }
              className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="civic-name" className="block text-xs font-semibold text-slate-700">
                {isOr ? 'ଆପଣଙ୍କ ନାମ (ଐଚ୍ଛିକ)' : 'Your Name (Optional)'}
              </label>
              <input
                id="civic-name"
                type="text"
                maxLength={80}
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder={isOr ? 'ଉଦା: ସନ୍ତୋଷ ଦାସ' : 'e.g., Santosh Das'}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="civic-phone" className="block text-xs font-semibold text-slate-700">
                {isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର (ଐଚ୍ଛିକ)' : 'Contact Mobile (Optional)'}
              </label>
              <input
                id="civic-phone"
                type="tel"
                maxLength={20}
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder="98610-XXXXX"
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700 font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        {formError && (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {formError}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {isOr
              ? 'ଦାଖଲ କରିବା ପରେ ଏକ ଅନନ୍ୟ ଟ୍ରାକିଂ ନମ୍ବର ଓ କର୍ତ୍ତୃପକ୍ଷ ରସିଦ ମିଳିବ।'
              : 'Generates an instant tracking ID and dispatches directly to the authority queue.'}
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-800 text-white text-sm font-bold hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer min-h-[46px]"
          >
            {submitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? isOr
                  ? 'ପ୍ରେରଣ ହେଉଛି...'
                  : 'Routing to Authority...'
                : isOr
                ? 'ଅଭିଯୋଗ ଦାଖଲ ଓ ପ୍ରେରଣ କରନ୍ତୁ'
                : 'Submit & Route Grievance'}
            </span>
          </button>
        </div>
      </form>

      {/* RIGHT 4 COLUMNS: LIVE AUTOMATED ROUTING DESTINATION PREVIEW */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            {routingPreview.authorityType === 'MUNICIPAL_CORPORATION' ? (
              <Building2 className="w-5 h-5 text-slate-800 shrink-0" />
            ) : routingPreview.authorityType === 'GRAM_PANCHAYAT' ? (
              <Landmark className="w-5 h-5 text-emerald-800 shrink-0" />
            ) : (
              <Zap className="w-5 h-5 text-amber-700 shrink-0" />
            )}
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {isOr ? 'ସ୍ୱୟଂଚାଳିତ ରାଉଟିଂ ଗନ୍ତବ୍ୟ' : 'Automated Routing Destination'}
              </p>
              <h3 className="text-sm font-bold text-slate-950">
                {isOr ? routingPreview.typeBadgeOr : routingPreview.typeBadgeEn}
              </h3>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">
                {isOr ? 'ଦାୟିତ୍ୱପ୍ରାପ୍ତ କର୍ତ୍ତୃପକ୍ଷ' : 'Assigned Local Authority'}
              </p>
              <p className="font-bold text-slate-950 mt-0.5 leading-snug">
                {isOr ? routingPreview.authorityLabelOr : routingPreview.authorityLabelEn}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">{isOr ? 'ସମାଧାନ ଲକ୍ଷ୍ୟ (SLA)' : 'Target SLA'}</p>
                <p className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {routingPreview.slaHours} {isOr ? 'ଘଣ୍ଟା' : 'hours'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{isOr ? 'ହେଲ୍ପଲାଇନ୍' : 'Helpline'}</p>
                <p className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {routingPreview.helpline}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-500">{isOr ? 'ରାଉଟିଂ ନିୟମ' : 'Routing Rule'}</p>
              <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                {isOr
                  ? selectedCategoryMeta.defaultAuthorityHintOr
                  : selectedCategoryMeta.defaultAuthorityHintEn}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-950">
            {isOr ? 'କିପରି କାମ କରେ?' : 'How Auto-Routing Works'}
          </h3>
          <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
            <li>
              {isOr
                ? 'ଆପଣଙ୍କ ଫଟୋରେ GPS ସ୍ଥାନ ଓ ସମୟ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଛାପ ହୁଏ।'
                : 'Your photo is stamped with live GPS coordinates and capture timestamp.'}
            </li>
            <li>
              {isOr
                ? 'ବର୍ଗ ଓ ଅଞ୍ଚଳ ଅନୁସାରେ ମହାନଗର ନିଗମ, ଗ୍ରାମ ପଞ୍ଚାୟତ କିମ୍ବା ୟୁଟିଲିଟି ବୋର୍ଡକୁ ସିଧା ପ୍ରେରଣ ହୁଏ।'
                : 'Backend routing maps category + jurisdiction to the right Municipal Corporation, Panchayat, or Utility Board.'}
            </li>
            <li>
              {isOr
                ? 'ଅଧିକାରୀଙ୍କ ପ୍ରତ୍ୟେକ ପଦକ୍ଷେପ ଆପଣଙ୍କ ଟ୍ରାକର୍‌ରେ ଲାଇଭ୍ ଦେଖାଯାଏ।'
                : 'Every authority status update pushes in real time to your Grievance Tracker.'}
            </li>
          </ol>
        </div>
      </aside>
    </div>
  );
}
