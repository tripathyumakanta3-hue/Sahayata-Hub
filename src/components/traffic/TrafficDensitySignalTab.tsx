import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Siren,
  Car,
  Bike,
  Bus,
  Loader2,
  Video,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import type {
  Language,
  TrafficCongestionLevel,
  TrafficDensityAnalysis,
  TrafficDirection,
} from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';
import {
  SmartSignalSimulation,
  type DemoDensityUpdate,
} from './SmartSignalSimulation';
import { Esp32HardwareBar } from './Esp32HardwareBar';
import {
  Esp32BleController,
  type BleCommandLogEntry,
  type BleConnectionState,
} from '../../utils/esp32BleController';
import {
  TRAFFIC_DENSITY_SAMPLES,
  extractVideoFrameDataUrl,
  imageUrlToJpegDataUrl,
  type TrafficDensitySampleScenario,
} from '../../utils/trafficStore';

interface TrafficDensitySignalTabProps {
  lang: Language;
}

function congestionLabel(level: TrafficCongestionLevel, isOr: boolean): string {
  if (!isOr) {
    if (level === 'LOW') return 'Low';
    if (level === 'MODERATE') return 'Moderate';
    if (level === 'HIGH') return 'High';
    return 'Critical';
  }
  if (level === 'LOW') return 'କମ୍';
  if (level === 'MODERATE') return 'ମଧ୍ୟମ';
  if (level === 'HIGH') return 'ଅଧିକ';
  return 'ଅତ୍ୟଧିକ (ଜାମ)';
}

function congestionTextColor(level: TrafficCongestionLevel): string {
  if (level === 'LOW') return 'text-emerald-700';
  if (level === 'MODERATE') return 'text-amber-700';
  if (level === 'HIGH') return 'text-orange-700';
  return 'text-rose-700';
}

export function TrafficDensitySignalTab({ lang }: TrafficDensitySignalTabProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(
    TRAFFIC_DENSITY_SAMPLES[0].id
  );
  const [previewUrl, setPreviewUrl] = useState<string>(TRAFFIC_DENSITY_SAMPLES[0].imageUrl);
  const [previewLabel, setPreviewLabel] = useState<string>(
    isOr ? TRAFFIC_DENSITY_SAMPLES[0].titleOr : TRAFFIC_DENSITY_SAMPLES[0].titleEn
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<TrafficDensityAnalysis>(
    isOr ? TRAFFIC_DENSITY_SAMPLES[0].fallbackAnalysisOr : TRAFFIC_DENSITY_SAMPLES[0].fallbackAnalysisEn
  );

  // Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Monitored intersection approach linked to AI Vision feed
  const [monitoredLane, setMonitoredLane] = useState<TrafficDirection>('NORTH');

  // Direct Web Bluetooth (ESP32 BLE) Hardware Controller state
  const bleControllerRef = useRef<Esp32BleController | null>(null);
  if (!bleControllerRef.current) {
    bleControllerRef.current = new Esp32BleController();
  }
  const [bleState, setBleState] = useState<BleConnectionState>('disconnected');
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);
  const [bleCommandLog, setBleCommandLog] = useState<BleCommandLogEntry[]>([]);
  const [allRedHold, setAllRedHold] = useState(false);

  // Clean up camera stream & BLE connection on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      bleControllerRef.current?.disconnect();
    };
  }, []);

  const appendBleLog = (command: string, delivered: boolean) => {
    const now = new Date();
    const ts = now.toLocaleTimeString('en-IN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setBleCommandLog((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          command,
          timestamp: ts,
          delivered,
        },
        ...prev,
      ].slice(0, 14)
    );
  };

  const handleSendBleCommands = (commands: string[]) => {
    const ctrl = bleControllerRef.current;
    for (const cmd of commands) {
      if (ctrl?.isConnected) {
        void ctrl.sendCommand(cmd).then((ok) => {
          appendBleLog(cmd, ok);
        });
      } else {
        appendBleLog(cmd, false);
      }
    }
  };

  const handleConnectEsp32 = async () => {
    setBleError(null);
    setBleState('connecting');
    try {
      const { deviceName } = await bleControllerRef.current!.connect(() => {
        setBleState('disconnected');
        setBleDeviceName(null);
      });
      setBleState('connected');
      setBleDeviceName(deviceName);
    } catch (err) {
      setBleState('disconnected');
      setBleDeviceName(null);
      setBleError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ESP32 ବ୍ଲୁଟୁଥ୍ ସଂଯୋଗ ହୋଇପାରିଲା ନାହିଁ।'
          : 'Could not connect to ESP32 Bluetooth hardware.'
      );
    }
  };

  const handleDisconnectEsp32 = () => {
    bleControllerRef.current?.disconnect();
    setBleState('disconnected');
    setBleDeviceName(null);
  };

  const handleApplyDemoDensity = (update: DemoDensityUpdate) => {
    const congestionLevel: TrafficCongestionLevel =
      update.level === 'LOW' ? 'LOW' : update.level === 'MEDIUM' ? 'MODERATE' : 'HIGH';

    const labelText = update.simulatedCamera
      ? isOr
        ? `ସିମୁଲେଟେଡ୍ କ୍ୟାମେରା ସ୍କାନ୍ (${update.totalVehicles} ଯାନ)`
        : `Simulated Vehicle Camera Count (${update.totalVehicles} vehicles)`
      : isOr
      ? `ଲାଇଭ୍ ଡେମୋ ଘନତ୍ୱ (${update.greenSeconds}s ସବୁଜ)`
      : `Live Demo Density Control (${update.greenSeconds}s Green)`;

    setSelectedSampleId(null);
    setPreviewLabel(labelText);

    setAnalysis({
      twoWheelers: update.twoWheelers,
      carsAndAutos: update.carsAndAutos,
      busesAndTrucks: update.busesAndTrucks,
      emergencyVehicles: 0,
      totalVehicles: update.totalVehicles,
      emergencyType: 'NONE',
      congestionLevel,
      recommendedGreenSeconds: update.greenSeconds,
      confidencePercent: update.simulatedCamera ? 95 : 98,
      sceneSummary: isOr
        ? `${update.totalVehicles} ଟି ଯାନ ଚିହ୍ନଟ ହୋଇଛି (ଦୁଇଚକିଆ ${update.twoWheelers}, କାର/ଅଟୋ ${update.carsAndAutos}, ବସ୍/ଟ୍ରକ୍ ${update.busesAndTrucks})।`
        : `${update.totalVehicles} vehicles detected (${update.twoWheelers} two-wheelers, ${update.carsAndAutos} cars/autos, ${update.busesAndTrucks} buses/trucks).`,
      signalAdvisory: isOr
        ? `ସ୍ୱୟଂଚାଳିତ ଟାଇମର୍ ${update.greenSeconds} ସେକେଣ୍ଡ୍ ସବୁଜ-ବତୀ ନିର୍ଦ୍ଧାରଣ କରିଛି ଏବଂ ESP32 ହାର୍ଡୱେର୍ ସହ ସିଙ୍କ୍ କରାଯାଇଛି।`
        : `Adaptive timer allocated ${update.greenSeconds}s green phase and synced live to the Smart Signal & ESP32 controller.`,
      spokenSummary: isOr
        ? `${update.totalVehicles} ଟି ଯାନ ପାଇଁ ${update.greenSeconds} ସେକେଣ୍ଡ୍ ସବୁଜ ସିଗ୍ନାଲ୍ ସେଟ୍ କରାଯାଇଛି।`
        : `${update.totalVehicles} vehicles detected. Green signal timer automatically set to ${update.greenSeconds} seconds.`,
      sourceEngine: 'LOCAL_SIMULATION',
    });
  };

  // Sync camera stream to <video> element once mounted
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {
        // Autoplay handled by muted + playsInline
      });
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
          ? 'ଏହି ବ୍ରାଉଜରରେ ଲାଇଭ୍ କ୍ୟାମେରା ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Live camera is unavailable in this browser. Please upload a road photo or video.'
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
          ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଦୟାକରି ଫଟୋ/ଭିଡିଓ ଅପଲୋଡ୍ କିମ୍ବା ନମୁନା ଦୃଶ୍ୟ ବାଛନ୍ତୁ।'
          : 'Camera permission was denied. You can upload a photo/video or test the built-in scenarios below.'
      );
    }
  };

  const applyDensityResultToSignal = (res: TrafficDensityAnalysis) => {
    setAnalysis(res);
  };

  const analyzeImageDataUrl = async (
    jpegDataUrl: string,
    fallback?: TrafficDensityAnalysis
  ) => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const resp = await fetch('/api/traffic/density', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: jpegDataUrl, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Traffic analysis request failed.');

      const twoWheelers = Math.max(0, Math.round(Number(data.twoWheelers) || 0));
      const carsAndAutos = Math.max(0, Math.round(Number(data.carsAndAutos) || 0));
      const busesAndTrucks = Math.max(0, Math.round(Number(data.busesAndTrucks) || 0));
      const emergencyVehicles = Math.max(0, Math.round(Number(data.emergencyVehicles) || 0));
      const totalVehicles = twoWheelers + carsAndAutos + busesAndTrucks + emergencyVehicles;

      const rawCongestion = String(data.congestionLevel || '').toUpperCase();
      const congestionLevel: TrafficCongestionLevel =
        rawCongestion === 'LOW' ||
        rawCongestion === 'MODERATE' ||
        rawCongestion === 'HIGH' ||
        rawCongestion === 'CRITICAL'
          ? rawCongestion
          : totalVehicles <= 7
          ? 'LOW'
          : totalVehicles <= 15
          ? 'MODERATE'
          : totalVehicles <= 25
          ? 'HIGH'
          : 'CRITICAL';

      const rawEmType = String(data.emergencyType || 'NONE').toUpperCase();
      const emergencyType: TrafficDensityAnalysis['emergencyType'] =
        rawEmType === 'AMBULANCE' || rawEmType === 'FIRE_ENGINE' || rawEmType === 'POLICE'
          ? rawEmType
          : emergencyVehicles > 0
          ? 'AMBULANCE'
          : 'NONE';

      const result: TrafficDensityAnalysis = {
        twoWheelers,
        carsAndAutos,
        busesAndTrucks,
        emergencyVehicles,
        totalVehicles,
        emergencyType,
        congestionLevel,
        recommendedGreenSeconds: Math.max(
          5,
          Math.min(60, Math.round(Number(data.recommendedGreenSeconds) || 15))
        ),
        confidencePercent: Math.max(60, Math.min(99, Math.round(Number(data.confidencePercent) || 91))),
        sceneSummary: String(data.sceneSummary || ''),
        signalAdvisory: String(data.signalAdvisory || ''),
        spokenSummary: String(data.spokenSummary || data.sceneSummary || ''),
        sourceEngine: 'GEMINI_VISION',
      };

      applyDensityResultToSignal(result);
    } catch (err) {
      if (fallback) {
        applyDensityResultToSignal(fallback);
      } else {
        setAnalysisError(
          err instanceof Error
            ? err.message
            : isOr
            ? 'ଟ୍ରାଫିକ୍ ବିଶ୍ଳେଷଣ ହୋଇପାରିଲା ନାହିଁ।'
            : 'Could not analyze traffic frame.'
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCaptureCameraFrame = async () => {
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
    setPreviewLabel(isOr ? 'ଲାଇଭ୍ କ୍ୟାମେରା କ୍ୟାପ୍ଚର୍' : 'Live Camera Capture');
    await analyzeImageDataUrl(dataUrl);
  };

  const handleFileUpload = async (file: File) => {
    setAnalysisError(null);
    setSelectedSampleId(null);
    try {
      let dataUrl: string;
      if (file.type.startsWith('video/')) {
        setPreviewLabel(`${isOr ? 'ଭିଡିଓ ଫ୍ରେମ୍' : 'Video Frame'} · ${file.name}`);
        dataUrl = await extractVideoFrameDataUrl(file);
      } else if (file.type.startsWith('image/')) {
        setPreviewLabel(file.name);
        const objUrl = URL.createObjectURL(file);
        try {
          dataUrl = await imageUrlToJpegDataUrl(objUrl);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      } else {
        setAnalysisError(
          isOr
            ? 'ଦୟାକରି ଏକ ଫଟୋ (JPG/PNG) କିମ୍ବା ଭିଡିଓ (MP4/WebM) ବାଛନ୍ତୁ।'
            : 'Please select an image (JPG/PNG) or traffic video clip (MP4/WebM).'
        );
        return;
      }
      setPreviewUrl(dataUrl);
      await analyzeImageDataUrl(dataUrl);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Failed to process uploaded road media.'
      );
    }
  };

  const handleSelectSample = async (scenario: TrafficDensitySampleScenario) => {
    stopCamera();
    setSelectedSampleId(scenario.id);
    setPreviewUrl(scenario.imageUrl);
    setPreviewLabel(isOr ? scenario.titleOr : scenario.titleEn);
    const fallback = isOr ? scenario.fallbackAnalysisOr : scenario.fallbackAnalysisEn;

    try {
      const dataUrl = await imageUrlToJpegDataUrl(scenario.imageUrl);
      await analyzeImageDataUrl(dataUrl, fallback);
    } catch {
      applyDensityResultToSignal(fallback);
    }
  };

  return (
    <div className="space-y-6">
      {/* Direct Web Bluetooth (ESP32 BLE) Hardware Controller Bar + Setup Drawer */}
      <Esp32HardwareBar
        lang={lang}
        connectionState={bleState}
        deviceName={bleDeviceName}
        bleError={bleError}
        commandLog={bleCommandLog}
        onConnect={() => void handleConnectEsp32()}
        onDisconnect={handleDisconnectEsp32}
        onDismissError={() => setBleError(null)}
        onSendManualCommand={(cmd) => {
          if (cmd === 'ALL:RED') {
            setAllRedHold(true);
          }
          handleSendBleCommands([cmd]);
        }}
      />

      {/* Input Bar & 3 Built-In Road Scenarios */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900">
              {isOr ? 'AI ଟ୍ରାଫିକ୍ ଘନତ୍ୱ ଓ ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍' : 'AI Traffic Density & Smart Signal'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              {isOr
                ? 'ଲାଇଭ୍ କ୍ୟାମେରା, ଫଟୋ/ଭିଡିଓ କିମ୍ବା ନମୁନା ରାସ୍ତା ଦୃଶ୍ୟରୁ ଯାନ ଗଣନା ଓ ସ୍ୱୟଂଚାଳିତ ସିଗ୍ନାଲ୍ ସମୟ ନିୟନ୍ତ୍ରଣ'
                : 'Detect vehicles from live camera, road photo/video, or sample scenes to optimize signal timing automatically.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cameraOpen ? stopCamera : handleOpenCamera}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {cameraOpen ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              {cameraOpen
                ? isOr
                  ? 'କ୍ୟାମେରା ବନ୍ଦ'
                  : 'Close Camera'
                : isOr
                ? 'ଲାଇଭ୍ କ୍ୟାମେରା'
                : 'Live Camera'}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-white border border-stone-300 text-stone-800 text-xs sm:text-sm font-semibold hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {isOr ? 'ଫଟୋ / ଭିଡିଓ' : 'Upload Photo / Video'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* 3 Built-in Road Scenarios */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {TRAFFIC_DENSITY_SAMPLES.map((scenario) => {
            const isSelected = selectedSampleId === scenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                disabled={analyzing}
                onClick={() => void handleSelectSample(scenario)}
                className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900/15'
                    : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/70'
                }`}
              >
                <img
                  src={scenario.imageUrl}
                  alt={isOr ? scenario.titleOr : scenario.titleEn}
                  className="w-14 h-12 rounded-md object-cover shrink-0 bg-stone-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                    {isOr ? scenario.titleOr : scenario.titleEn}
                  </div>
                  <div className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                    {isOr ? scenario.subtitleOr : scenario.subtitleEn}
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

        {analysisError && (
          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{analysisError}</span>
          </div>
        )}
      </section>

      {/* Main Two-Column Grid: Vision Feed + Vehicle Counts | Visual Smart Signal Simulation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Feed & AI Vehicle Classification */}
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
                    onClick={() => void handleCaptureCameraFrame()}
                    disabled={analyzing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-bold shadow-lg hover:bg-emerald-500 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    {isOr ? 'ଫ୍ରେମ୍ ବିଶ୍ଳେଷଣ କରନ୍ତୁ' : 'Snap & Analyze Traffic'}
                  </button>
                </div>
              </>
            ) : (
              <img
                src={previewUrl}
                alt={previewLabel}
                className="w-full h-full object-cover"
              />
            )}

            {analyzing && (
              <div className="absolute inset-0 bg-stone-950/65 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                <span className="text-xs sm:text-sm font-semibold">
                  {isOr ? 'AI ଯାନ ଗଣନା କରୁଛି...' : 'Running Gemini Vision vehicle detection...'}
                </span>
              </div>
            )}

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="bg-stone-950/80 text-white text-[11px] font-medium px-2.5 py-1 rounded-md backdrop-blur-sm truncate">
                {previewLabel}
              </div>
              <div className="bg-stone-950/80 text-emerald-300 text-[11px] font-mono-tabular px-2.5 py-1 rounded-md backdrop-blur-sm whitespace-nowrap">
                {analysis.confidencePercent}% {isOr ? 'ନିଶ୍ଚିତ' : 'conf'}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Congestion & Summary Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-stone-600">
                <span className="font-semibold text-stone-800">
                  {isOr ? 'ଭିଡ଼ ସ୍ତର:' : 'Congestion:'}
                </span>
                <span className={`font-bold uppercase tracking-wide ${congestionTextColor(analysis.congestionLevel)}`}>
                  {congestionLabel(analysis.congestionLevel, isOr)}
                </span>
                <span className="text-stone-300">·</span>
                <span className="font-mono-tabular font-semibold text-stone-900">
                  {analysis.totalVehicles} {isOr ? 'ଯାନ' : 'vehicles'}
                </span>
              </div>
              <ReadAloudButton
                text={analysis.spokenSummary || analysis.sceneSummary}
                lang={lang}
              />
            </div>

            {/* Emergency Alert Banner if detected */}
            {(analysis.emergencyVehicles > 0 || analysis.emergencyType !== 'NONE') && (
              <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 flex items-start gap-2.5">
                <Siren className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 animate-pulse" />
                <div className="text-xs sm:text-sm text-rose-900">
                  <div className="font-bold">
                    {isOr
                      ? 'ଜରୁରୀକାଳୀନ ଯାନ ଚିହ୍ନଟ — ଗ୍ରୀନ୍ କରିଡର୍ ସକ୍ରିୟ!'
                      : `Emergency Vehicle Detected (${analysis.emergencyType}) — Green Corridor Active`}
                  </div>
                  <div className="text-rose-700 mt-0.5">{analysis.signalAdvisory}</div>
                </div>
              </div>
            )}

            {/* 4-Category Vehicle Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-stone-50 border border-stone-200/80 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-stone-500 text-[11px] font-semibold">
                  <Bike className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{isOr ? 'ଦୁଇଚକିଆ' : '2-Wheelers'}</span>
                </div>
                <div className="text-2xl font-extrabold text-stone-900 font-mono-tabular mt-1">
                  {analysis.twoWheelers}
                </div>
              </div>

              <div className="bg-stone-50 border border-stone-200/80 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-stone-500 text-[11px] font-semibold">
                  <Car className="w-3.5 h-3.5 text-sky-600" />
                  <span>{isOr ? 'କାର / ଅଟୋ' : 'Cars / Autos'}</span>
                </div>
                <div className="text-2xl font-extrabold text-stone-900 font-mono-tabular mt-1">
                  {analysis.carsAndAutos}
                </div>
              </div>

              <div className="bg-stone-50 border border-stone-200/80 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-stone-500 text-[11px] font-semibold">
                  <Bus className="w-3.5 h-3.5 text-amber-600" />
                  <span>{isOr ? 'ବସ୍ / ଟ୍ରକ୍' : 'Buses / Trucks'}</span>
                </div>
                <div className="text-2xl font-extrabold text-stone-900 font-mono-tabular mt-1">
                  {analysis.busesAndTrucks}
                </div>
              </div>

              <div
                className={`border rounded-lg p-3 ${
                  analysis.emergencyVehicles > 0
                    ? 'bg-rose-50 border-rose-300'
                    : 'bg-stone-50 border-stone-200/80'
                }`}
              >
                <div className="flex items-center gap-1.5 text-stone-500 text-[11px] font-semibold">
                  <Siren className="w-3.5 h-3.5 text-rose-600" />
                  <span>{isOr ? 'ଜରୁରୀ ଯାନ' : 'Emergency'}</span>
                </div>
                <div
                  className={`text-2xl font-extrabold font-mono-tabular mt-1 ${
                    analysis.emergencyVehicles > 0 ? 'text-rose-700' : 'text-stone-900'
                  }`}
                >
                  {analysis.emergencyVehicles}
                </div>
              </div>
            </div>

            {/* Scene Summary & Signal Recommendation */}
            <div className="text-xs sm:text-sm text-stone-700 space-y-1.5">
              <p>{analysis.sceneSummary}</p>
              <p className="text-stone-600 flex items-start gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{analysis.signalAdvisory}</span>
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Visual Smart Signal Simulation (4-Way Intersection Map + ESP32 Sync) */}
        <div className="lg:col-span-7">
          <SmartSignalSimulation
            lang={lang}
            analysis={analysis}
            monitoredLane={monitoredLane}
            onChangeMonitoredLane={setMonitoredLane}
            bleConnected={bleState === 'connected'}
            onSendBleCommands={handleSendBleCommands}
            onApplyDemoDensity={handleApplyDemoDensity}
            allRedHold={allRedHold}
            onToggleAllRedHold={setAllRedHold}
          />
        </div>
      </div>
    </div>
  );
}
