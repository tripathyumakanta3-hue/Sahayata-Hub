import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Copy,
  Fan,
  Home,
  IndianRupee,
  Leaf,
  Lightbulb,
  Loader2,
  MessageCircle,
  Monitor,
  Play,
  RefreshCw,
  RotateCcw,
  School,
  Send,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Thermometer,
  UserCheck,
  UserX,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText, stopSpeaking } from '../utils/speech';
import { playSequentialChimes } from '../utils/smartBellEngine';
import {
  APPLIANCE_SPECS,
  HOME_ROOMS,
  buildEnergyAlertMessage,
  buildSmsAlertUrl,
  buildWhatsAppAlertUrl,
  calculateAcknowledgedSavings,
  calculateActiveWatts,
  detectPersonsInVideo,
  drawPersonDetectionOverlay,
  getActiveApplianceIds,
  isPersonDetectorLoaded,
  loadEnergyContact,
  loadEnergySavingsLog,
  loadPersonDetectorModel,
  resolveClassroomBellContext,
  saveEnergyContact,
  saveEnergySavingsLog,
  summarizeEnergySavings,
  type ApplianceId,
  type ApplianceState,
  type ClassroomBellScheduleState,
  type EmptyDelayPreset,
  type EnergyContactConfig,
  type EnergyMode,
  type EnergySavingsEvent,
} from '../utils/energyAlertEngine';

interface EnergyConservationHubProps {
  lang: Language;
  initialMode?: EnergyMode;
}

export function EnergyConservationHub({ lang, initialMode }: EnergyConservationHubProps) {
  const isOr = lang === 'or';

  // Core Mode & Room selection
  const [mode, setMode] = useState<EnergyMode>(initialMode ?? 'classroom');
  const [bellOverride, setBellOverride] = useState<ClassroomBellScheduleState>('live_auto');
  const [now, setNow] = useState(() => new Date());

  const bellContext = useMemo(
    () => resolveClassroomBellContext(bellOverride, now),
    [bellOverride, now]
  );

  const [selectedClassroom, setSelectedClassroom] = useState<string>(
    () => bellContext.classes[bellContext.classes.length - 1] || 'Class X'
  );
  const [selectedHomeRoom, setSelectedHomeRoom] = useState<string>(HOME_ROOMS[0].id);

  // Presence & Temperature Simulator + Appliances state
  const [occupancy, setOccupancy] = useState<'occupied' | 'empty'>('occupied');
  const [delayPreset, setDelayPreset] = useState<EmptyDelayPreset>('demo_5s');
  const [roomTempC, setRoomTempC] = useState<number>(27);
  const [appliances, setAppliances] = useState<ApplianceState>({
    lights: true,
    fans: true,
    computers: true,
    ac: false,
  });

  // Voice & Recipient config
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [contact, setContact] = useState<EnergyContactConfig>(() => loadEnergyContact(mode));
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Live Webcam TensorFlow.js coco-ssd state
  const [webcamActive, setWebcamActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [modelLoading, setModelLoading] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [detectedPersonCount, setDetectedPersonCount] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectTimerRef = useRef<number | null>(null);
  const detectBusyRef = useRef(false);
  const consecutiveEmptyFramesRef = useRef(0);

  // Empty Countdown & Active Alert state
  const [emptyElapsedSec, setEmptyElapsedSec] = useState<number>(0);
  const [unoccupiedAlertActive, setUnoccupiedAlertActive] = useState(false);
  const [alertTriggerReason, setAlertTriggerReason] = useState<string>('');
  const [tempTipDismissedKey, setTempTipDismissedKey] = useState<string | null>(null);
  const lastTempSpokenKeyRef = useRef<string | null>(null);

  // Persistent Energy & Cost Savings Log
  const [savingsLog, setSavingsLog] = useState<EnergySavingsEvent[]>(() =>
    loadEnergySavingsLog()
  );
  const savingsSummary = useMemo(() => summarizeEnergySavings(savingsLog), [savingsLog]);

  // 1-second clock tick for live timetable sync
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 5000);
    return () => window.clearInterval(id);
  }, []);

  // Load mode-specific recipient contact when switching Classroom <-> Home
  useEffect(() => {
    setContact(loadEnergyContact(mode));
  }, [mode]);

  const updateContact = (patch: Partial<EnergyContactConfig>) => {
    setContact((prev) => {
      const next = { ...prev, ...patch };
      saveEnergyContact(mode, next);
      return next;
    });
  };

  const activeRoomName = mode === 'classroom' ? selectedClassroom : selectedHomeRoom;
  const delaySeconds = delayPreset === 'demo_5s' ? 5 : 300;
  const activeWatts = useMemo(() => calculateActiveWatts(mode, appliances), [mode, appliances]);
  const activeApplianceIds = useMemo(() => getActiveApplianceIds(appliances), [appliances]);
  const hasRunningAppliances = activeApplianceIds.length > 0;

  // Is Classroom currently in Recess / PT / After-School according to timetable or demo override?
  const isClassroomUnscheduledBreak =
    mode === 'classroom' &&
    (bellContext.status === 'recess' ||
      bellContext.status === 'pt_period' ||
      bellContext.status === 'after_school');

  // Speak Bilingual Unoccupied Room Alert (Odia + English)
  const speakUnoccupiedRoomAlert = useCallback(
    (currentMode: EnergyMode) => {
      if (!voiceEnabled) return;
      void playSequentialChimes(2, { style: 'electronic', volume: 0.7 });

      const odiaText =
        currentMode === 'classroom'
          ? 'ସତର୍କ ସୂଚନା: ଶ୍ରେଣୀଗୃହ ଖାଲି ଅଛି, ଦୟାକରି ଫ୍ୟାନ୍, ଲାଇଟ୍ ଓ କମ୍ପ୍ୟୁଟର ବନ୍ଦ କରନ୍ତୁ।'
          : 'ସତର୍କ ସୂଚନା: ଘର ଖାଲି ଅଛି, ଦୟାକରି ଲାଇଟ୍, ଫ୍ୟାନ୍ ଓ ବିଦ୍ୟୁତ୍ ଉପକରଣ ବନ୍ଦ କରନ୍ତୁ।';

      const englishText =
        'Alert: Room is empty. Please switch off lights, fans, and computers to save energy.';

      window.setTimeout(() => {
        void speakText(odiaText, 'or', {
          playbackRate: 0.96,
          onEnd: () => {
            void speakText(englishText, 'en', { playbackRate: 0.98 });
          },
        });
      }, 900);
    },
    [voiceEnabled]
  );

  // Trigger Unoccupied Room Alert cleanly
  const fireUnoccupiedAlert = useCallback(
    (reason: string) => {
      setAlertTriggerReason(reason);
      setUnoccupiedAlertActive(true);
      speakUnoccupiedRoomAlert(mode);
    },
    [mode, speakUnoccupiedRoomAlert]
  );

  // Occupancy countdown watcher (runs 1-second timer while room is empty & appliances are ON)
  useEffect(() => {
    if (!hasRunningAppliances) {
      setEmptyElapsedSec(0);
      setUnoccupiedAlertActive(false);
      return;
    }

    if (occupancy === 'occupied' && !isClassroomUnscheduledBreak) {
      setEmptyElapsedSec(0);
      setUnoccupiedAlertActive(false);
      return;
    }

    if (unoccupiedAlertActive) return;

    const timer = window.setInterval(() => {
      setEmptyElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= delaySeconds) {
          const reason = isClassroomUnscheduledBreak
            ? isOr
              ? `${bellContext.labelOr} — ଉପକରଣ ଚାଲୁ ଅଛି`
              : `${bellContext.labelEn} — Appliances Left ON`
            : isOr
            ? `${delaySeconds} ସେକେଣ୍ଡ ଧରି କୋଠରୀ ଖାଲି ଅଛି`
            : `Room unoccupied for ${delayPreset === 'demo_5s' ? '5 seconds (Demo)' : '5 minutes'}`;
          fireUnoccupiedAlert(reason);
          return delaySeconds;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    bellContext.labelEn,
    bellContext.labelOr,
    delayPreset,
    delaySeconds,
    fireUnoccupiedAlert,
    hasRunningAppliances,
    isClassroomUnscheduledBreak,
    isOr,
    occupancy,
    unoccupiedAlertActive,
  ]);

  /* ------------------------------------------------------------------------ */
  /* TEMPERATURE EFFICIENCY ALERT (<24°C WITH AC ON  OR  >30°C SHADE ADVICE)  */
  /* ------------------------------------------------------------------------ */

  const tempEfficiencyTip = useMemo<{
    key: string;
    kind: 'ac_cold' | 'heat_shade';
    titleEn: string;
    titleOr: string;
    tipEn: string;
    tipOr: string;
  } | null>(() => {
    if (roomTempC < 24 && appliances.ac) {
      return {
        key: `ac_cold_${roomTempC}`,
        kind: 'ac_cold',
        titleEn: `AC Over-Cooling Detected (${roomTempC}°C)`,
        titleOr: `AC ଅତ୍ୟଧିକ ଥଣ୍ଡା ଚିହ୍ନଟ (${roomTempC}°C)`,
        tipEn: 'Set AC to 24°C–26°C to save up to 20% electricity while staying comfortable.',
        tipOr:
          '୨୦% ପର୍ଯ୍ୟନ୍ତ ବିଦ୍ୟୁତ୍ ସଞ୍ଚୟ ପାଇଁ AC ତାପମାତ୍ରାକୁ ୨୪°C–୨୬°C ମଧ୍ୟରେ ସେଟ୍ କରନ୍ତୁ।',
      };
    }
    if (roomTempC > 30) {
      return {
        key: `heat_shade_${roomTempC >= 35 ? 'high' : 'warm'}`,
        kind: 'heat_shade',
        titleEn: `High Room Temperature (${roomTempC}°C)`,
        titleOr: `ଉଚ୍ଚ କୋଠରୀ ତାପମାତ୍ରା (${roomTempC}°C)`,
        tipEn:
          'Draw window curtains to block direct sun heat and open shaded cross-ventilation windows before increasing fan/AC power.',
        tipOr:
          'ସିଧା ଖରା ରୋକିବା ପାଇଁ ଝରକା ପରଦା ଟାଣନ୍ତୁ ଏବଂ AC/ଫ୍ୟାନ୍ ବଢ଼ାଇବା ପୂର୍ବରୁ ପ୍ରାକୃତିକ ବାୟୁ ଚଳାଚଳ ବ୍ୟବହାର କରନ୍ତୁ।',
      };
    }
    return null;
  }, [appliances.ac, roomTempC]);

  // Speak polite temperature tip once when crossing threshold (non-spammy)
  useEffect(() => {
    if (!tempEfficiencyTip) {
      lastTempSpokenKeyRef.current = null;
      return;
    }
    if (tempEfficiencyTip.key === tempTipDismissedKey) return;
    if (unoccupiedAlertActive) return; // Don't overlap urgent unoccupied alert
    if (lastTempSpokenKeyRef.current === tempEfficiencyTip.kind) return;

    lastTempSpokenKeyRef.current = tempEfficiencyTip.kind;
    if (voiceEnabled) {
      void speakText(
        isOr ? tempEfficiencyTip.tipOr : tempEfficiencyTip.tipEn,
        isOr ? 'or' : 'en',
        { playbackRate: 0.98 }
      );
    }
  }, [isOr, tempEfficiencyTip, tempTipDismissedKey, unoccupiedAlertActive, voiceEnabled]);

  /* ------------------------------------------------------------------------ */
  /* LIVE WEBCAM PERSON DETECTION (TENSORFLOW.JS COCO-SSD)                    */
  /* ------------------------------------------------------------------------ */

  const stopWebcam = useCallback(() => {
    if (detectTimerRef.current !== null) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const overlay = overlayCanvasRef.current;
    if (overlay) {
      const ctx = overlay.getContext('2d');
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }
    detectBusyRef.current = false;
    consecutiveEmptyFramesRef.current = 0;
    setWebcamActive(false);
    setDetectedPersonCount(0);
  }, []);

  useEffect(() => {
    return () => {
      stopWebcam();
      stopSpeaking();
    };
  }, [stopWebcam]);

  const startWebcam = useCallback(
    async (preferredFacing: 'user' | 'environment' = facingMode) => {
      setWebcamError(null);
      stopWebcam();

      try {
        if (!isPersonDetectorLoaded()) {
          setModelLoading(true);
          await loadPersonDetectorModel();
          setModelLoading(false);
        }
      } catch {
        setModelLoading(false);
        setWebcamError(
          isOr
            ? 'TensorFlow.js coco-ssd ମଡେଲ୍ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ (ଅଫଲାଇନ୍ ଥିଲେ ଡେମୋ ଟୋଗଲ୍ ବ୍ୟବହାର କରନ୍ତୁ)।'
            : 'Could not load TensorFlow.js coco-ssd model (offline? Use the Room Occupied / Room Empty Demo Simulator below).'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        streamRef.current = stream;
        setWebcamActive(true);

        window.setTimeout(() => {
          const video = videoRef.current;
          if (!video) return;
          video.srcObject = stream;
          void video.play().catch(() => {});

          detectTimerRef.current = window.setInterval(async () => {
            if (detectBusyRef.current) return;
            const v = videoRef.current;
            const canvas = overlayCanvasRef.current;
            if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
              return;
            }

            detectBusyRef.current = true;
            try {
              if (canvas.width !== v.videoWidth || canvas.height !== v.videoHeight) {
                canvas.width = v.videoWidth;
                canvas.height = v.videoHeight;
              }
              const persons = await detectPersonsInVideo(v);
              setDetectedPersonCount(persons.length);
              drawPersonDetectionOverlay(canvas, persons, {
                mirror: preferredFacing === 'user',
                isOr,
              });

              if (persons.length > 0) {
                consecutiveEmptyFramesRef.current = 0;
                setOccupancy('occupied');
              } else {
                consecutiveEmptyFramesRef.current += 1;
                if (consecutiveEmptyFramesRef.current >= 2) {
                  setOccupancy('empty');
                }
              }
            } catch {
              // Resilient single-frame error guard
            } finally {
              detectBusyRef.current = false;
            }
          }, 500);
        }, 80);
      } catch {
        stopWebcam();
        setWebcamError(
          isOr
            ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଆପଣ ତଳେ ଥିବା "Room Empty / Occupied" ଡେମୋ ସିମୁଲେଟର୍ ବ୍ୟବହାର କରିପାରିବେ।'
            : 'Camera access unavailable or denied. Use the Room Occupied / Room Empty Demo Simulator below.'
        );
      }
    },
    [facingMode, isOr, stopWebcam]
  );

  /* ------------------------------------------------------------------------ */
  /* ACTIONS: ACKNOWLEDGE, 5-SECOND LIVE DEMO, TEMPERATURE TIP LOG            */
  /* ------------------------------------------------------------------------ */

  const handleAcknowledgeSwitchedOff = () => {
    stopSpeaking();
    const { wattsSaved, kwhSaved, rupeesSaved } = calculateAcknowledgedSavings(
      mode,
      appliances,
      1.0
    );

    const newEvent: EnergySavingsEvent = {
      id: `es-${Date.now()}`,
      timestampIso: new Date().toISOString(),
      timeLabel: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      mode,
      roomName: activeRoomName,
      appliancesOff: [...activeApplianceIds],
      wattsSaved,
      kwhSaved,
      rupeesSaved,
      reason:
        alertTriggerReason ||
        (isOr ? 'ଖାଲି କୋଠରୀ ସୁଇଚ୍ ବନ୍ଦ' : 'Switched off unoccupied room appliances'),
    };

    const nextLog = [newEvent, ...savingsLog];
    setSavingsLog(nextLog);
    saveEnergySavingsLog(nextLog);

    // Mark appliances OFF & clear flash alert cleanly
    setAppliances({ lights: false, fans: false, computers: false, ac: false });
    setUnoccupiedAlertActive(false);
    setEmptyElapsedSec(0);
  };

  const handleApplyAcEfficiencyTip = () => {
    stopSpeaking();
    setRoomTempC(25);
    const savedWatts = 300; // ~20% savings on a 1500W AC
    const kwhSaved = Number((savedWatts / 1000).toFixed(3));
    const rupeesSaved = Number((kwhSaved * 6).toFixed(2));
    const newEvent: EnergySavingsEvent = {
      id: `es-ac-${Date.now()}`,
      timestampIso: new Date().toISOString(),
      timeLabel: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      mode,
      roomName: activeRoomName,
      appliancesOff: ['ac'],
      wattsSaved: savedWatts,
      kwhSaved,
      rupeesSaved,
      reason: isOr ? 'AC କୁ ୨୫°C ସେଟ୍ କରି ୨୦% ବିଦ୍ୟୁତ୍ ସଞ୍ଚୟ' : 'Set AC to 25°C (20% energy saved)',
    };
    const nextLog = [newEvent, ...savingsLog];
    setSavingsLog(nextLog);
    saveEnergySavingsLog(nextLog);
  };

  const handleRunFiveSecondLiveDemo = () => {
    stopSpeaking();
    // Ensure demo appliances are ON, delay is 5s, room becomes Empty -> 5-second countdown -> full alert!
    setDelayPreset('demo_5s');
    setAppliances({
      lights: true,
      fans: true,
      computers: true,
      ac: mode === 'home',
    });
    if (mode === 'classroom') {
      setBellOverride('recess');
    }
    setUnoccupiedAlertActive(false);
    setEmptyElapsedSec(0);
    setOccupancy('empty');
  };

  // Pre-filled WhatsApp & SMS Alert links
  const alertMessage = useMemo(
    () =>
      buildEnergyAlertMessage({
        mode,
        roomName: activeRoomName,
        appliances,
        recipientRole: contact.recipientRole,
        bellLabel:
          mode === 'classroom' ? (isOr ? bellContext.labelOr : bellContext.labelEn) : undefined,
        isOr,
      }),
    [activeRoomName, appliances, bellContext.labelEn, bellContext.labelOr, contact.recipientRole, isOr, mode]
  );

  const whatsAppUrl = useMemo(
    () => buildWhatsAppAlertUrl(contact.phone, alertMessage),
    [contact.phone, alertMessage]
  );
  const smsUrl = useMemo(
    () => buildSmsAlertUrl(contact.phone, alertMessage),
    [contact.phone, alertMessage]
  );

  const handleCopyAlertMessage = async () => {
    try {
      await navigator.clipboard.writeText(alertMessage);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const remainingCountdownSec = Math.max(0, delaySeconds - emptyElapsedSec);
  const isCountingDown =
    !unoccupiedAlertActive &&
    hasRunningAppliances &&
    (occupancy === 'empty' || isClassroomUnscheduledBreak);

  const applianceIcon = (id: ApplianceId) => {
    switch (id) {
      case 'lights':
        return Lightbulb;
      case 'fans':
        return Fan;
      case 'computers':
        return Monitor;
      case 'ac':
        return Snowflake;
    }
  };

  return (
    <div className="space-y-6">
      {/* ================================================================== */}
      {/* 1. HEADER BANNER, MODE SWITCHER & 5-SECOND LIVE DEMO BUTTON        */}
      {/* ================================================================== */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-900 text-white p-5 sm:p-6 space-y-5 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                {isOr
                  ? '୧୦୦% ସଫ୍ଟୱେର୍ ଆଲର୍ଟ ପ୍ରଣାଳୀ · କୌଣସି ହାର୍ଡୱେର୍ ଦରକାର ନାହିଁ'
                  : '100% Software Alert-Only · Zero Smart Relays Required'}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
              <Zap className="w-7 h-7 text-amber-300 shrink-0" />
              <span>
                {isOr
                  ? 'ଶକ୍ତି ସଞ୍ଚୟ ସତର୍କତା ପ୍ରଣାଳୀ (Energy Conservation Alert)'
                  : 'Energy Conservation Alert System (Demo)'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
              {isOr
                ? 'ଲାଇଭ୍ ୱେବ୍‌କ୍ୟାମ୍ (TensorFlow.js), ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ ଓ ତାପମାତ୍ରା ଆଧାରରେ ଖାଲି ଶ୍ରେଣୀଗୃହ କିମ୍ବା ଘର ପାଇଁ ଓଡ଼ିଆ-ଇଂରାଜୀ ଭଏସ୍ ଓ WhatsApp/SMS ସତର୍କତା।'
                : 'Detects empty classrooms or home rooms via in-browser TensorFlow.js webcam AI, school bell schedule & temperature—triggering bilingual Odia/English voice and WhatsApp/SMS alerts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold border cursor-pointer min-h-[44px] ${
                voiceEnabled
                  ? 'bg-white/15 border-white/25 text-white hover:bg-white/20'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>
                {voiceEnabled
                  ? isOr
                    ? 'ଭଏସ୍ ଆଲର୍ଟ: ଅନ୍'
                    : 'Voice Alerts: ON'
                  : isOr
                  ? 'ଭଏସ୍ ଆଲର୍ଟ: ଅଫ୍'
                  : 'Voice Alerts: OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRunFiveSecondLiveDemo}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[44px] shadow-md"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>
                {isOr ? '୫-ସେକେଣ୍ଡ ଲାଇଭ୍ ଡେମୋ ଚଲାନ୍ତୁ' : 'Run 5-Second Live Demo'}
              </span>
            </button>
          </div>
        </div>

        {/* CLASSROOM MODE vs HOME MODE SWITCHER */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {[
            {
              id: 'classroom' as const,
              icon: School,
              title: isOr ? 'ଶ୍ରେଣୀଗୃହ ମୋଡ୍ (Classroom Mode)' : 'Classroom Mode',
              sub: isOr
                ? `ସମୟସାରଣୀ ଓ ବେଲ୍ ସୂଚୀ ସହ ସିଙ୍କ୍ (${bellContext.schoolName})`
                : `Synced with school timetable & bell schedule (${bellContext.schoolName})`,
            },
            {
              id: 'home' as const,
              icon: Home,
              title: isOr ? 'ଘର ମୋଡ୍ (Home Mode)' : 'Home Mode',
              sub: isOr
                ? 'ବୈଠକଖାନା, ଶୟନକକ୍ଷ, ପଢ଼ାଘର ଓ ରୋଷେଇଘର ନିରୀକ୍ଷଣ'
                : 'Monitors Living Room, Bedroom, Study Room & Kitchen idle load & temp',
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setUnoccupiedAlertActive(false);
                  setEmptyElapsedSec(0);
                }}
                className={`flex items-center gap-3.5 rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 border-white shadow-lg'
                    : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    active ? 'bg-emerald-700 text-white' : 'bg-white/15 text-emerald-300'
                  }`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-extrabold truncate">{item.title}</p>
                  <p
                    className={`text-xs truncate ${
                      active ? 'text-slate-600' : 'text-emerald-100/80'
                    }`}
                  >
                    {item.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================== */}
      {/* 2. FULL-CARD FLASH ALERT (UNOCCUPIED ROOM WITH APPLIANCES ON!)     */}
      {/* ================================================================== */}
      {unoccupiedAlertActive && (
        <section
          role="alert"
          aria-live="assertive"
          className="rounded-2xl border-4 border-red-500 bg-gradient-to-br from-red-600 via-rose-700 to-amber-700 text-white p-5 sm:p-6 shadow-2xl space-y-5 animate-pulse"
          style={{ animationDuration: '2.2s' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white text-red-700 flex items-center justify-center shrink-0 shadow-lg">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  <BellRing className="w-3.5 h-3.5" />
                  <span>
                    {isOr ? 'ତୁରନ୍ତ ବିଦ୍ୟୁତ୍ ଅପଚୟ ସତର୍କତା!' : 'UNOCCUPIED ROOM ENERGY ALERT!'}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold leading-tight">
                  {isOr
                    ? `ସତର୍କ ସୂଚନା: ${activeRoomName} ଖାଲି ଅଛି — ଦୟାକରି ଫ୍ୟାନ୍, ଲାଇଟ୍ ଓ କମ୍ପ୍ୟୁଟର ବନ୍ଦ କରନ୍ତୁ!`
                    : `Alert: ${activeRoomName} is Empty — Switch Off Lights, Fans & Computers!`}
                </h3>
                <p className="text-xs sm:text-sm text-red-100 font-semibold">
                  {alertTriggerReason} ·{' '}
                  {isOr ? 'ବର୍ତ୍ତମାନ ବିଦ୍ୟୁତ୍ ବ୍ୟୟ:' : 'Active Waste Load:'}{' '}
                  <strong className="font-mono-tabular text-amber-200">{activeWatts} W</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAcknowledgeSwitchedOff}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white hover:bg-emerald-50 text-emerald-950 px-6 py-4 text-sm sm:text-base font-extrabold shadow-xl cursor-pointer shrink-0 min-h-[54px]"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>
                {isOr ? 'ମୁଁ ସୁଇଚ୍ ବନ୍ଦ କରିଦେଲି (ସ୍ୱୀକାର)' : 'I Switched It Off (Acknowledge)'}
              </span>
            </button>
          </div>

          {/* ONE-TAP WHATSAPP / SMS / VOICE REPLAY BAR */}
          <div className="rounded-xl bg-black/25 border border-white/20 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="text-xs text-red-50 space-y-0.5">
              <p className="font-extrabold text-amber-200">
                {isOr
                  ? `ୱାନ୍-ଟ୍ୟାପ୍ WhatsApp / SMS ପଠାନ୍ତୁ (${contact.recipientRole})`
                  : `One-Tap WhatsApp / SMS Alert (${contact.recipientRole})`}
              </p>
              <p className="opacity-90 line-clamp-2">{alertMessage.replace(/\n/g, ' · ')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2.5 text-xs font-extrabold shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isOr ? 'WhatsApp ପଠାନ୍ତୁ' : 'Send WhatsApp Alert'}</span>
              </a>

              <a
                href={smsUrl}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 px-4 py-2.5 text-xs font-extrabold shadow-sm"
              >
                <Send className="w-4 h-4" />
                <span>{isOr ? 'SMS ପଠାନ୍ତୁ' : 'Send SMS'}</span>
              </a>

              <button
                type="button"
                onClick={() => speakUnoccupiedRoomAlert(mode)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white px-3.5 py-2.5 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>{isOr ? 'ପୁଣି ଶୁଣନ୍ତୁ' : 'Replay Voice'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* 3. TEMPERATURE EFFICIENCY ALERT BANNER (<24°C AC OR >30°C SHADE)   */}
      {/* ================================================================== */}
      {tempEfficiencyTip && tempEfficiencyTip.key !== tempTipDismissedKey && (
        <section className="rounded-2xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-50 via-white to-amber-50 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-700 text-white flex items-center justify-center shrink-0">
              {tempEfficiencyTip.kind === 'ac_cold' ? (
                <Snowflake className="w-6 h-6" />
              ) : (
                <Wind className="w-6 h-6" />
              )}
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-cyan-800">
                {isOr ? tempEfficiencyTip.titleOr : tempEfficiencyTip.titleEn}
              </p>
              <p className="text-sm font-bold text-slate-900">
                {isOr ? tempEfficiencyTip.tipOr : tempEfficiencyTip.tipEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tempEfficiencyTip.kind === 'ac_cold' && (
              <button
                type="button"
                onClick={handleApplyAcEfficiencyTip}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-extrabold cursor-pointer"
              >
                <Leaf className="w-4 h-4" />
                <span>
                  {isOr ? 'AC ୨୫°C ସେଟ୍ (୨୦% ସଞ୍ଚୟ)' : 'Set AC to 25°C (Save 20%)'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void speakText(
                  isOr ? tempEfficiencyTip.tipOr : tempEfficiencyTip.tipEn,
                  isOr ? 'or' : 'en'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2.5 text-xs font-bold cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଶୁଣନ୍ତୁ' : 'Speak Tip'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTempTipDismissedKey(tempEfficiencyTip.key)}
              className="rounded-xl px-2.5 py-2 text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* 4. MAIN WORKSPACE: WEBCAM / DEMO SIMULATOR + APPLIANCES + SAVINGS  */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT 7 COLS: PRESENCE DETECTION (WEBCAM + DEMO SIMULATOR) & TEMPERATURE */}
        <div className="xl:col-span-7 space-y-5">
          {/* ROOM & TIMETABLE BELL SYNC CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  {mode === 'classroom'
                    ? isOr
                      ? 'ଶ୍ରେଣୀଗୃହ ଓ ବିଦ୍ୟାଳୟ ବେଲ୍ ସୂଚୀ ସିଙ୍କ୍'
                      : 'Classroom & School Bell Schedule Sync'
                    : isOr
                    ? 'ଘର କୋଠରୀ ଚୟନ (Home Room Monitor)'
                    : 'Home Room Selection & Idle Monitor'}
                </h3>
                <p className="text-xs text-slate-600">
                  {mode === 'classroom'
                    ? isOr
                      ? bellContext.detailOr
                      : bellContext.detailEn
                    : isOr
                    ? 'ପ୍ରତ୍ୟେକ କୋଠରୀର ଉପସ୍ଥିତି ଓ ତାପମାତ୍ରା ଅନୁସାରେ ସତର୍କତା।'
                    : 'Tracks occupancy delay and room temperature thresholds without smart hardware.'}
                </p>
              </div>

              {isCountingDown && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 px-3.5 py-2 text-xs font-extrabold font-mono-tabular">
                  <Clock className="w-4 h-4 text-amber-700 animate-spin" />
                  <span>
                    {isOr
                      ? `ସତର୍କତା ${remainingCountdownSec} ସେକେଣ୍ଡରେ...`
                      : `Alert in ${remainingCountdownSec}s...`}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {mode === 'classroom'
                    ? isOr
                      ? 'ଶ୍ରେଣୀଗୃହ ବାଛନ୍ତୁ'
                      : 'Select Classroom'
                    : isOr
                    ? 'ଘର କୋଠରୀ ବାଛନ୍ତୁ'
                    : 'Select Room'}
                </label>
                {mode === 'classroom' ? (
                  <select
                    value={selectedClassroom}
                    onChange={(e) => setSelectedClassroom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-950"
                  >
                    {bellContext.classes.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={selectedHomeRoom}
                    onChange={(e) => setSelectedHomeRoom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-950"
                  >
                    {HOME_ROOMS.map((room) => (
                      <option key={room.id} value={room.id}>
                        {isOr ? room.labelOr : room.labelEn}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {mode === 'classroom' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ବେଲ୍ ସୂଚୀ ଅବସ୍ଥା (Timetable Bell)' : 'Bell Schedule Status'}
                  </label>
                  <select
                    value={bellOverride}
                    onChange={(e) =>
                      setBellOverride(e.target.value as ClassroomBellScheduleState)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-950"
                  >
                    <option value="live_auto">
                      {isOr ? 'ସମୟସାରଣୀ ସହ ଲାଇଭ୍ ସିଙ୍କ୍' : 'Live Timetable Sync (Auto)'}
                    </option>
                    <option value="class_active">
                      {isOr ? 'ନିୟମିତ ଶ୍ରେଣୀ ଚାଲୁଛି' : 'Regular Class Active'}
                    </option>
                    <option value="recess">
                      {isOr ? 'ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ (Recess)' : 'Recess / Lunch Break'}
                    </option>
                    <option value="pt_period">
                      {isOr ? 'PT / ଖେଳ ପିରିୟଡ୍ (Outdoor)' : 'PT / Outdoor Period'}
                    </option>
                    <option value="after_school">
                      {isOr ? 'ଛୁଟି ଘଣ୍ଟି ପରେ (After School)' : 'After Final Bell'}
                    </option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଖାଲି ସମୟ ସୀମା (Empty Timer)' : 'Idle Empty Timer'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'demo_5s' as const, label: isOr ? '5s ଡେମୋ' : '5s Demo' },
                      { id: 'real_5m' as const, label: isOr ? '5m ବାସ୍ତବ' : '5m Real' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDelayPreset(opt.id);
                          setEmptyElapsedSec(0);
                        }}
                        className={`rounded-xl py-2.5 text-xs font-extrabold border cursor-pointer ${
                          delayPreset === opt.id
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* LIVE WEBCAM PERSON DETECTION + EXHIBITION DEMO SIMULATOR */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  {isOr
                    ? 'ଲାଇଭ୍ ୱେବ୍‌କ୍ୟାମ୍ ଉପସ୍ଥିତି ଚିହ୍ନଟ ଓ ଡେମୋ ସିମୁଲେଟର୍'
                    : 'Live Webcam Person Detection & Demo Simulator'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ବ୍ରାଉଜର୍‌ରେ TensorFlow.js (coco-ssd) ଦ୍ୱାରା ବ୍ୟକ୍ତି ଚିହ୍ନଟ କରନ୍ତୁ କିମ୍ବା ତଳେ ଥିବା ଡେମୋ ବଟନ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
                    : 'Uses lightweight in-browser TensorFlow.js coco-ssd to detect persons in frame, or switch instantly with Demo Controls.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!webcamActive ? (
                  <button
                    type="button"
                    disabled={modelLoading}
                    onClick={() => void startWebcam(facingMode)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
                  >
                    {modelLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span>
                      {modelLoading
                        ? isOr
                          ? 'AI ମଡେଲ୍ ଲୋଡ୍ ହେଉଛି...'
                          : 'Loading coco-ssd...'
                        : isOr
                        ? 'ଲାଇଭ୍ ୱେବ୍‌କ୍ୟାମ୍ ଅନ୍'
                        : 'Start Webcam AI'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'user' ? 'environment' : 'user';
                        setFacingMode(next);
                        void startWebcam(next);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଫ୍ଲିପ୍' : 'Flip'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopWebcam}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer"
                    >
                      <CameraOff className="w-4 h-4" />
                      <span>{isOr ? 'କ୍ୟାମେରା ବନ୍ଦ' : 'Stop Webcam'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {webcamError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 font-medium">
                {webcamError}
              </div>
            )}

            {/* LIVE WEBCAM VIDEO + BOUNDING BOX CANVAS */}
            {webcamActive && (
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[4/3] w-full">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-contain ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
                <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-slate-950/80 backdrop-blur-sm border border-white/15 px-3 py-1.5 text-xs font-bold text-white">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      detectedPersonCount > 0 ? 'bg-emerald-400' : 'bg-red-400 animate-ping'
                    }`}
                  />
                  <span>
                    {detectedPersonCount > 0
                      ? isOr
                        ? `${detectedPersonCount} ଜଣ ବ୍ୟକ୍ତି ଚିହ୍ନଟ (Occupied)`
                        : `${detectedPersonCount} Person(s) Detected — Occupied`
                      : isOr
                      ? 'କେହି ନାହାନ୍ତି (Room Empty)'
                      : '0 Persons Detected — Room Empty'}
                  </span>
                </div>
              </div>
            )}

            {/* EXHIBITION DEMO CONTROLS: OCCUPANCY + TIMER + TEMPERATURE SLIDER */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  {isOr ? 'ଉପସ୍ଥିତି ଡେମୋ ଟୋଗଲ୍ (Occupancy)' : 'Occupancy Status (Demo Toggle)'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOccupancy('occupied');
                      setEmptyElapsedSec(0);
                      setUnoccupiedAlertActive(false);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 px-3 text-xs font-extrabold border cursor-pointer ${
                      occupancy === 'occupied'
                        ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'କୋଠରୀରେ ଲୋକ ଅଛନ୍ତି' : 'Room Occupied'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOccupancy('empty');
                      setEmptyElapsedSec(0);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 px-3 text-xs font-extrabold border cursor-pointer ${
                      occupancy === 'empty'
                        ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <UserX className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'କୋଠରୀ ଖାଲି ଅଛି' : 'Room Empty'}</span>
                  </button>
                </div>
              </div>

              {mode === 'classroom' && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    {isOr ? 'ଖାଲି ସମୟ ସୀମା (Empty Timer)' : 'Empty Delay Timer'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'demo_5s' as const, label: isOr ? '5s ଡେମୋ (5 Sec)' : '5s Demo' },
                      { id: 'real_5m' as const, label: isOr ? '5m ବାସ୍ତବ (5 Min)' : '5m Real' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDelayPreset(opt.id);
                          setEmptyElapsedSec(0);
                        }}
                        className={`rounded-xl py-3 px-3 text-xs font-extrabold border cursor-pointer ${
                          delayPreset === opt.id
                            ? 'bg-slate-900 text-white border-slate-950'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ROOM TEMPERATURE °C SLIDER */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="energy-temp-slider"
                  className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5"
                >
                  <Thermometer className="w-4 h-4 text-cyan-700" />
                  <span>
                    {isOr ? 'କୋଠରୀ ତାପମାତ୍ରା ସିମୁଲେଟର୍ (°C)' : 'Room Ambient Temperature (°C)'}
                  </span>
                </label>
                <span
                  className={`font-mono-tabular text-lg font-extrabold ${
                    roomTempC < 24
                      ? 'text-cyan-700'
                      : roomTempC > 30
                      ? 'text-rose-700'
                      : 'text-emerald-800'
                  }`}
                >
                  {roomTempC}°C
                </span>
              </div>
              <input
                id="energy-temp-slider"
                type="range"
                min={16}
                max={42}
                step={1}
                value={roomTempC}
                onChange={(e) => {
                  setRoomTempC(Number(e.target.value));
                  setTempTipDismissedKey(null);
                }}
                className="w-full accent-emerald-700 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>16°C ({isOr ? 'AC ଅତ୍ୟଧିକ ଥଣ୍ଡା' : 'AC Over-cool <24°C'})</span>
                <span className="text-emerald-700 font-bold">
                  24°C–26°C ({isOr ? 'ଆଦର୍ଶ' : 'Optimal'})
                </span>
                <span>42°C ({isOr ? 'ଅତ୍ୟଧିକ ଗରମ >30°C' : 'Hot >30°C'})</span>
              </div>
            </div>
          </section>

          {/* RUNNING APPLIANCES TOGGLE GRID */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  {isOr ? 'ବର୍ତ୍ତମାନ ଚାଲୁଥିବା ବିଦ୍ୟୁତ୍ ଉପକରଣ' : 'Appliances Currently Running'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'କୋଠରୀରେ କେଉଁ ଉପକରଣ ON ଅଛି ଚୟନ କରନ୍ତୁ (ଅନୁମାନିତ ୱାଟ୍ ସହିତ)।'
                    : 'Toggle which appliances are currently ON in the room to monitor live wattage draw.'}
                </p>
              </div>
              <span className="rounded-xl bg-slate-900 text-amber-300 px-3 py-1.5 text-xs font-mono-tabular font-extrabold">
                {activeWatts} W {isOr ? 'ଚାଲୁ ଅଛି' : 'Active'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {APPLIANCE_SPECS.map((spec) => {
                const Icon = applianceIcon(spec.id);
                const isOn = appliances[spec.id];
                const watts = mode === 'classroom' ? spec.classroomWatts : spec.homeWatts;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() =>
                      setAppliances((prev) => ({ ...prev, [spec.id]: !prev[spec.id] }))
                    }
                    className={`rounded-xl border-2 p-3.5 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                      isOn
                        ? 'border-amber-400 bg-amber-50/80 text-slate-950 shadow-xs'
                        : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isOn
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold truncate">
                          {isOr ? spec.labelOr : spec.labelEn}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-slate-600">~{watts} W</p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${
                        isOn ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT 5 COLS: WHATSAPP/SMS ALERT RECIPIENT + LIVE ENERGY & COST SAVINGS TRACKER */}
        <div className="xl:col-span-5 space-y-5">
          {/* LIVE ENERGY & COST SAVINGS TRACKER DASHBOARD */}
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଲାଇଭ୍ ଶକ୍ତି ଓ ଖର୍ଚ୍ଚ ସଞ୍ଚୟ' : 'LIVE ENERGY & COST SAVINGS'}</span>
                </div>
                <h3 className="text-base font-extrabold text-slate-950 mt-0.5">
                  {isOr ? 'ସଞ୍ଚୟ ଡ୍ୟାଶବୋର୍ଡ (Savings Tracker)' : 'Energy Conservation Dashboard'}
                </h3>
              </div>

              {savingsLog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSavingsLog([]);
                    saveEnergySavingsLog([]);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ରିସେଟ୍' : 'Reset'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5">
                <p className="text-[11px] font-bold text-amber-900">
                  {isOr ? 'ୱାଟ୍ ସଞ୍ଚୟ' : 'Watts Saved'}
                </p>
                <p className="text-xl font-extrabold font-mono-tabular text-slate-950 mt-1">
                  {savingsSummary.totalWattsSaved.toLocaleString('en-IN')}
                </p>
                <p className="text-[10px] font-semibold text-amber-800">Watts</p>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                <p className="text-[11px] font-bold text-emerald-900">
                  {isOr ? 'ୟୁନିଟ୍ (kWh)' : 'Units Saved'}
                </p>
                <p className="text-xl font-extrabold font-mono-tabular text-emerald-900 mt-1">
                  {savingsSummary.totalKwhSaved.toFixed(2)}
                </p>
                <p className="text-[10px] font-semibold text-emerald-700">kWh</p>
              </div>

              <div className="rounded-xl bg-teal-900 text-white p-3.5">
                <p className="text-[11px] font-bold text-emerald-200 flex items-center gap-0.5">
                  <IndianRupee className="w-3 h-3" />
                  <span>{isOr ? 'ଟଙ୍କା ସଞ୍ଚୟ' : '₹ Saved'}</span>
                </p>
                <p className="text-xl font-extrabold font-mono-tabular text-amber-300 mt-1">
                  ₹{savingsSummary.totalRupeesSaved.toFixed(2)}
                </p>
                <p className="text-[10px] font-semibold text-emerald-200">
                  {savingsSummary.totalAlertsAcknowledged} {isOr ? 'ସତର୍କତା' : 'actions'}
                </p>
              </div>
            </div>

            {/* RECENT ACKNOWLEDGED SAVINGS LOG */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {isOr ? 'ସଦ୍ୟତମ ସଞ୍ଚୟ ତାଲିକା' : 'Recent Acknowledged Alerts'}
              </p>
              {savingsLog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-600">
                  {isOr
                    ? 'ସଞ୍ଚୟ ଦେଖିବା ପାଇଁ "୫-ସେକେଣ୍ଡ ଲାଇଭ୍ ଡେମୋ" ଚଲାନ୍ତୁ ଏବଂ "ମୁଁ ସୁଇଚ୍ ବନ୍ଦ କରିଦେଲି" କ୍ଲିକ୍ କରନ୍ତୁ।'
                    : 'Tap "Run 5-Second Live Demo" and click "I Switched It Off" to record live Watts, kWh & ₹ savings.'}
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 max-h-56 overflow-y-auto">
                  {savingsLog.slice(0, 8).map((ev) => (
                    <li
                      key={ev.id}
                      className="p-3 bg-white flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950 truncate">
                          {ev.roomName} · {ev.timeLabel}
                        </p>
                        <p className="text-slate-600 truncate">{ev.reason}</p>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <p className="font-extrabold text-emerald-800">
                          +{ev.kwhSaved.toFixed(2)} kWh
                        </p>
                        <p className="text-[11px] font-bold text-slate-600">
                          ₹{ev.rupeesSaved.toFixed(2)} ({ev.wattsSaved}W)
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* ONE-TAP WHATSAPP / SMS ALERT DISPATCH CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-700" />
                <span>
                  {isOr
                    ? 'ୱାନ୍-ଟ୍ୟାପ୍ WhatsApp / SMS ସତର୍କତା'
                    : 'One-Tap WhatsApp / SMS Alert Setup'}
                </span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOr
                  ? 'କ୍ଲାସ୍ ମନିଟର୍, ସ୍କୁଲ୍ ପିଅନ୍ କିମ୍ବା ପରିବାର ସଦସ୍ୟଙ୍କୁ ତୁରନ୍ତ ଖବର ପଠାନ୍ତୁ।'
                  : 'Notify the assigned Class Monitor, School Peon, or Family Member with pre-filled room & appliance details.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ପ୍ରାପକ ଭୂମିକା (Role)' : 'Recipient Role'}
                </label>
                <select
                  value={contact.recipientRole}
                  onChange={(e) => updateContact({ recipientRole: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                >
                  {mode === 'classroom' ? (
                    <>
                      <option value="Class Monitor">Class Monitor</option>
                      <option value="School Peon">School Peon</option>
                      <option value="Class Monitor / School Peon">
                        Class Monitor / School Peon
                      </option>
                      <option value="Headmaster / Duty Teacher">Headmaster / Duty Teacher</option>
                    </>
                  ) : (
                    <>
                      <option value="Family Member">Family Member</option>
                      <option value="Parents">Parents</option>
                      <option value="Home Caretaker">Home Caretaker</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର (ଇଚ୍ଛାଧୀନ)' : 'Mobile Number (Optional)'}
                </label>
                <input
                  type="tel"
                  value={contact.phone}
                  onChange={(e) => updateContact({ phone: e.target.value })}
                  placeholder="9876543210"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular font-semibold text-slate-900"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-line font-medium">
              {alertMessage}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2.5 text-xs font-extrabold"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'WhatsApp ପଠାନ୍ତୁ' : 'WhatsApp Alert'}</span>
              </a>
              <a
                href={smsUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white px-3.5 py-2.5 text-xs font-extrabold"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'SMS ପଠାନ୍ତୁ' : 'SMS Alert'}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyAlertMessage()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>
                {copiedNotice
                  ? isOr
                    ? '✓ ସତର୍କତା ବାର୍ତ୍ତା କପି ହେଲା!'
                    : '✓ Alert Message Copied!'
                  : isOr
                  ? 'ବାର୍ତ୍ତା କପି କରନ୍ତୁ'
                  : 'Copy Pre-Filled Alert Message'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
