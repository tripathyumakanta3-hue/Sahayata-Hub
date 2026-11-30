import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Signpost,
  HardHat,
  Footprints,
  Loader2,
  X,
  Languages,
} from 'lucide-react';
import type { Language, TrafficSafetyAnalysis } from '../../types';
import {
  TRAFFIC_SAFETY_SAMPLES,
  imageUrlToJpegDataUrl,
  type TrafficSafetySample,
} from '../../utils/trafficStore';
import { ReadAloudButton } from '../ReadAloudButton';

interface RoadSafetyCheckerTabProps {
  lang: Language;
}

export function RoadSafetyCheckerTab({ lang }: RoadSafetyCheckerTabProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(
    TRAFFIC_SAFETY_SAMPLES[0].id
  );
  const [previewUrl, setPreviewUrl] = useState<string>(TRAFFIC_SAFETY_SAMPLES[0].imageUrl);
  const [previewLabel, setPreviewLabel] = useState<string>(
    isOr ? TRAFFIC_SAFETY_SAMPLES[0].titleOr : TRAFFIC_SAFETY_SAMPLES[0].titleEn
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TrafficSafetyAnalysis>(
    TRAFFIC_SAFETY_SAMPLES[0].fallbackAnalysis
  );
  const [showBothLanguages, setShowBothLanguages] = useState(true);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ କ୍ୟାମେରା ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Camera unavailable in this browser. Please upload a road or rider image.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError(
        isOr
          ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଦୟାକରି ଫଟୋ ଅପଲୋଡ୍ କିମ୍ବା ନମୁନା ଦୃଶ୍ୟ ବାଛନ୍ତୁ।'
          : 'Camera permission denied. Upload an image or pick one of the sample road scenes.'
      );
    }
  };

  const runSafetyAudit = async (
    jpegDataUrl: string,
    fallback?: TrafficSafetyAnalysis
  ) => {
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/traffic/safety', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: jpegDataUrl, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Road safety inspection failed.');

      const parsed: TrafficSafetyAnalysis = {
        complianceStatus:
          data.complianceStatus === 'SAFE' ||
          data.complianceStatus === 'CAUTION' ||
          data.complianceStatus === 'VIOLATION'
            ? data.complianceStatus
            : 'CAUTION',
        overallScore: Math.max(0, Math.min(100, Math.round(Number(data.overallScore) || 70))),
        helmetCheck: {
          detectedRiders: Math.max(0, Math.round(Number(data.helmetCheck?.detectedRiders) || 0)),
          withoutHelmetCount: Math.max(
            0,
            Math.round(Number(data.helmetCheck?.withoutHelmetCount) || 0)
          ),
          status:
            data.helmetCheck?.status === 'COMPLIANT' ||
            data.helmetCheck?.status === 'VIOLATION' ||
            data.helmetCheck?.status === 'NOT_APPLICABLE'
              ? data.helmetCheck.status
              : 'NOT_APPLICABLE',
          detailEn: String(data.helmetCheck?.detailEn || 'Helmet compliance checked.'),
          detailOr: String(data.helmetCheck?.detailOr || 'ହେଲମେଟ୍ ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି।'),
        },
        zebraCrossingCheck: {
          status:
            data.zebraCrossingCheck?.status === 'CLEAR' ||
            data.zebraCrossingCheck?.status === 'OBSTRUCTED' ||
            data.zebraCrossingCheck?.status === 'NOT_VISIBLE'
              ? data.zebraCrossingCheck.status
              : 'NOT_VISIBLE',
          detailEn: String(data.zebraCrossingCheck?.detailEn || 'Zebra crossing area inspected.'),
          detailOr: String(data.zebraCrossingCheck?.detailOr || 'ଜେବ୍ରା କ୍ରସିଂ ଯାଞ୍ଚ ହୋଇଛି।'),
        },
        roadSignage: Array.isArray(data.roadSignage) ? data.roadSignage : [],
        violationsFound: Array.isArray(data.violationsFound) ? data.violationsFound : [],
        safetyTipsEn: Array.isArray(data.safetyTipsEn) ? data.safetyTipsEn : [],
        safetyTipsOr: Array.isArray(data.safetyTipsOr) ? data.safetyTipsOr : [],
        citizenAdvisoryEn: String(data.citizenAdvisoryEn || ''),
        citizenAdvisoryOr: String(data.citizenAdvisoryOr || ''),
        spokenSummaryEn: String(data.spokenSummaryEn || data.citizenAdvisoryEn || ''),
        spokenSummaryOr: String(data.spokenSummaryOr || data.citizenAdvisoryOr || ''),
        sourceEngine: 'GEMINI_VISION',
      };
      setResult(parsed);
    } catch (err) {
      if (fallback) {
        setResult(fallback);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to inspect road safety compliance.'
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCaptureCamera = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement('canvas');
    const vw = video.videoWidth || 960;
    const vh = video.videoHeight || 540;
    const scale = Math.min(1, 1100 / Math.max(vw, vh));
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    setSelectedSampleId(null);
    setPreviewUrl(dataUrl);
    setPreviewLabel(isOr ? 'କ୍ୟାମେରା ସୁରକ୍ଷା ଯାଞ୍ଚ' : 'Camera Safety Scan');
    await runSafetyAudit(dataUrl);
  };

  const handleFileUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg(
        isOr ? 'ଦୟାକରି ଏକ ଫଟୋ (JPG/PNG) ଅପଲୋଡ୍ କରନ୍ତୁ।' : 'Please upload a road or rider image (JPG/PNG).'
      );
      return;
    }
    setSelectedSampleId(null);
    setPreviewLabel(file.name);
    const objUrl = URL.createObjectURL(file);
    try {
      const dataUrl = await imageUrlToJpegDataUrl(objUrl);
      setPreviewUrl(dataUrl);
      await runSafetyAudit(dataUrl);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const handleSelectSample = async (sample: TrafficSafetySample) => {
    stopCamera();
    setSelectedSampleId(sample.id);
    setPreviewUrl(sample.imageUrl);
    setPreviewLabel(isOr ? sample.titleOr : sample.titleEn);
    try {
      const dataUrl = await imageUrlToJpegDataUrl(sample.imageUrl);
      await runSafetyAudit(dataUrl, sample.fallbackAnalysis);
    } catch {
      setResult(sample.fallbackAnalysis);
    }
  };

  const statusTone =
    result.complianceStatus === 'SAFE'
      ? { color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', icon: ShieldCheck }
      : result.complianceStatus === 'CAUTION'
      ? { color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: AlertTriangle }
      : { color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200', icon: ShieldAlert };

  const StatusIcon = statusTone.icon;

  return (
    <div className="space-y-6">
      {/* Header & Input Bar */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900">
              {isOr ? 'AI ସଡ଼କ ସୁରକ୍ଷା ଓ ନିୟମ ଯାଞ୍ଚକାରୀ' : 'AI Road Safety & Violation Checker'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              {isOr
                ? 'ଦୁଇଚକିଆ ହେଲମେଟ୍ ଯାଞ୍ଚ, ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ, ସଡ଼କ ଚିହ୍ନଟ ଏବଂ ଓଡ଼ିଆ-ଇଂରାଜୀ ସଚେତନତା ପରାମର୍ଶ'
                : 'Inspect rider helmet compliance, zebra-crossing obstruction, road signage, and bilingual citizen advisories.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cameraOpen ? stopCamera : handleOpenCamera}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {cameraOpen ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              {cameraOpen
                ? isOr
                  ? 'ବନ୍ଦ କରନ୍ତୁ'
                  : 'Close Camera'
                : isOr
                ? 'କ୍ୟାମେରା ଯାଞ୍ଚ'
                : 'Open Camera'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-white border border-stone-300 text-stone-800 text-xs sm:text-sm font-semibold hover:bg-stone-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Photo'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* 3 Sample Safety Scenes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {TRAFFIC_SAFETY_SAMPLES.map((sample) => {
            const active = selectedSampleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                disabled={analyzing}
                onClick={() => void handleSelectSample(sample)}
                className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900/15'
                    : 'border-stone-200 bg-white hover:bg-stone-50'
                }`}
              >
                <img
                  src={sample.imageUrl}
                  alt={isOr ? sample.titleOr : sample.titleEn}
                  className="w-14 h-12 rounded-md object-cover shrink-0 bg-stone-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-stone-900 line-clamp-2">
                    {isOr ? sample.titleOr : sample.titleEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {cameraError && (
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}
        {errorMsg && (
          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Main Inspection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Image & Core Compliance Score */}
        <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="relative bg-stone-950 aspect-[16/10] w-full overflow-hidden">
            {cameraOpen ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => void handleCaptureCamera()}
                    disabled={analyzing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-bold shadow-lg hover:bg-emerald-500 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {isOr ? 'ସୁରକ୍ଷା ଯାଞ୍ଚ କରନ୍ତୁ' : 'Capture & Inspect'}
                  </button>
                </div>
              </>
            ) : (
              <img src={previewUrl} alt={previewLabel} className="w-full h-full object-cover" />
            )}

            {analyzing && (
              <div className="absolute inset-0 bg-stone-950/65 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                <span className="text-xs sm:text-sm font-semibold">
                  {isOr ? 'AI ସଡ଼କ ସୁରକ୍ଷା ଯାଞ୍ଚ କରୁଛି...' : 'Inspecting helmet, crossing & road signs...'}
                </span>
              </div>
            )}
          </div>

          <div className="p-4 space-y-3">
            <div className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${statusTone.bg}`}>
              <div className="flex items-center gap-2.5">
                <StatusIcon className={`w-6 h-6 shrink-0 ${statusTone.color}`} />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {isOr ? 'ସୁରକ୍ଷା ସ୍ଥିତି' : 'Safety Compliance'}
                  </div>
                  <div className={`text-base font-extrabold ${statusTone.color}`}>
                    {result.complianceStatus}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-stone-600">{isOr ? 'ସ୍କୋର୍' : 'Score'}</div>
                <div className={`text-2xl font-extrabold font-mono-tabular ${statusTone.color}`}>
                  {result.overallScore}/100
                </div>
              </div>
            </div>

            {/* Violations List */}
            {result.violationsFound.length > 0 ? (
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-800">
                  {isOr ? 'ଚିହ୍ନଟ ନିୟମ ଉଲ୍ଲଂଘନ' : 'Detected Safety Violations'}
                </div>
                {result.violationsFound.map((v, idx) => (
                  <div
                    key={`${v.ruleReference}-${idx}`}
                    className="border border-rose-200 bg-rose-50/50 rounded-lg p-2.5 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-rose-900">
                      <span>{isOr ? v.titleOr : v.titleEn}</span>
                      <span className="font-mono-tabular text-[11px] text-rose-700">
                        {v.severity}
                      </span>
                    </div>
                    {showBothLanguages && (
                      <div className="text-stone-700">{isOr ? v.titleEn : v.titleOr}</div>
                    )}
                    <div className="text-[11px] text-stone-500 font-mono-tabular">
                      {v.ruleReference}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isOr
                    ? 'କୌଣସି ଗୁରୁତର ନିୟମ ଉଲ୍ଲଂଘନ ଚିହ୍ନଟ ହୋଇନାହିଁ।'
                    : 'No safety violations detected in this road image.'}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Right: Helmet, Zebra Crossing, Signage & Bilingual Advisories */}
        <section className="lg:col-span-7 space-y-4">
          {/* 3-Check Breakdown Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Helmet Detection */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                  <HardHat className="w-4 h-4 text-indigo-600" />
                  {isOr ? 'ହେଲମେଟ୍ ଯାଞ୍ଚ' : 'Helmet Detection'}
                </div>
                <span
                  className={`text-xs font-bold ${
                    result.helmetCheck.status === 'COMPLIANT'
                      ? 'text-emerald-700'
                      : result.helmetCheck.status === 'VIOLATION'
                      ? 'text-rose-700'
                      : 'text-stone-500'
                  }`}
                >
                  {result.helmetCheck.status}
                </span>
              </div>
              <div className="text-xs font-mono-tabular text-stone-600">
                {isOr ? 'ଚାଳକ:' : 'Riders:'} <strong>{result.helmetCheck.detectedRiders}</strong> ·{' '}
                {isOr ? 'ବିନା ହେଲମେଟ୍:' : 'No Helmet:'}{' '}
                <strong
                  className={
                    result.helmetCheck.withoutHelmetCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }
                >
                  {result.helmetCheck.withoutHelmetCount}
                </strong>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                {isOr ? result.helmetCheck.detailOr : result.helmetCheck.detailEn}
              </p>
              {showBothLanguages && (
                <p className="text-xs text-stone-500 leading-relaxed border-t border-stone-100 pt-1.5">
                  {isOr ? result.helmetCheck.detailEn : result.helmetCheck.detailOr}
                </p>
              )}
            </div>

            {/* Zebra Crossing Check */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                  <Footprints className="w-4 h-4 text-amber-600" />
                  {isOr ? 'ଜେବ୍ରା କ୍ରସିଂ ଯାଞ୍ଚ' : 'Zebra Crossing Check'}
                </div>
                <span
                  className={`text-xs font-bold ${
                    result.zebraCrossingCheck.status === 'CLEAR'
                      ? 'text-emerald-700'
                      : result.zebraCrossingCheck.status === 'OBSTRUCTED'
                      ? 'text-rose-700'
                      : 'text-stone-500'
                  }`}
                >
                  {result.zebraCrossingCheck.status}
                </span>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                {isOr ? result.zebraCrossingCheck.detailOr : result.zebraCrossingCheck.detailEn}
              </p>
              {showBothLanguages && (
                <p className="text-xs text-stone-500 leading-relaxed border-t border-stone-100 pt-1.5">
                  {isOr ? result.zebraCrossingCheck.detailEn : result.zebraCrossingCheck.detailOr}
                </p>
              )}
            </div>
          </div>

          {/* Recognized Road Signage */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-stone-900">
              <Signpost className="w-4 h-4 text-sky-700" />
              {isOr ? 'ଚିହ୍ନଟ ସଡ଼କ ସଙ୍କେତ (Road Signage)' : 'Recognized Road Signage'}
            </div>
            {result.roadSignage.length === 0 ? (
              <p className="text-xs text-stone-500">
                {isOr
                  ? 'ଏହି ଫଟୋରେ କୌଣସି ସ୍ପଷ୍ଟ ସଡ଼କ ସଙ୍କେତ ଦେଖାଯାଇନାହିଁ।'
                  : 'No distinct regulatory road signage visible in this frame.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.roadSignage.map((sign, i) => (
                  <div
                    key={`${sign.signName}-${i}`}
                    className="bg-stone-50 border border-stone-200/80 rounded-lg p-3 space-y-1"
                  >
                    <div className="text-xs font-bold text-stone-900">{sign.signName}</div>
                    <div className="text-xs text-stone-700">
                      {isOr ? sign.meaningOr : sign.meaningEn}
                    </div>
                    {showBothLanguages && (
                      <div className="text-[11px] text-stone-500">
                        {isOr ? sign.meaningEn : sign.meaningOr}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bilingual Citizen Awareness Advisory & Safety Tips */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
              <div className="text-xs sm:text-sm font-bold text-stone-900">
                {isOr
                  ? 'ଦ୍ୱିଭାଷୀ ନାଗରିକ ସଚେତନତା ଓ ସୁରକ୍ଷା ପରାମର୍ଶ (English & ଓଡ଼ିଆ)'
                  : 'Bilingual Citizen Awareness & Traffic Safety Tips (EN & ଓଡ଼ିଆ)'}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBothLanguages((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {showBothLanguages ? 'EN + ଓଡ଼ିଆ' : isOr ? 'କେବଳ ଓଡ଼ିଆ' : 'Active Lang'}
                </button>
                <ReadAloudButton
                  text={isOr ? result.spokenSummaryOr : result.spokenSummaryEn}
                  lang={lang}
                />
              </div>
            </div>

            {/* Citizen Advisory */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs sm:text-sm">
              <p className="font-semibold text-slate-900">
                {isOr ? result.citizenAdvisoryOr : result.citizenAdvisoryEn}
              </p>
              {showBothLanguages && (
                <p className="text-slate-600 text-xs">
                  {isOr ? result.citizenAdvisoryEn : result.citizenAdvisoryOr}
                </p>
              )}
            </div>

            {/* Actionable Safety Tips */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(showBothLanguages || !isOr) && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    English Safety Tips
                  </div>
                  <ul className="space-y-1.5 text-xs text-stone-700">
                    {result.safetyTipsEn.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(showBothLanguages || isOr) && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    ଓଡ଼ିଆ ସୁରକ୍ଷା ପରାମର୍ଶ
                  </div>
                  <ul className="space-y-1.5 text-xs text-stone-700">
                    {result.safetyTipsOr.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
