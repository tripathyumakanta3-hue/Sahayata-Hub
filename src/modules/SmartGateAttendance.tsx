import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  AlertCircle,
  Sparkles,
  ScanLine,
  UserCheck,
  Layers,
  BellRing,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText, stopSpeaking } from '../utils/speech';
import {
  MAX_DEMO_STUDENTS,
  MDM_UPDATED_EVENT,
  SMART_GATE_CLASSES,
  SMART_GATE_UPDATED_EVENT,
  areSmartGateModelsLoaded,
  classNameToMdmSection,
  computeTodayLiveMdmPreview,
  detectAndMatchFaces,
  drawSmartGateOverlay,
  extractSingleFaceDescriptor,
  formatTimeLabel,
  getAttendanceSyncSourceLabel,
  getSectionLabel,
  getTodayLocalIso,
  hydrateSmartGateFromIdb,
  loadImageFileToCanvas,
  loadRegisteredStudents,
  loadSmartGateMdmSyncMeta,
  loadSmartGateModels,
  loadTodayCheckIns,
  resetTodaySmartGateDemo,
  saveRegisteredStudents,
  saveTodayCheckIns,
  syncSmartGateAttendanceToMdm,
  type SmartGateCheckInRecord,
  type SmartGateDetectedFace,
  type SmartGateMdmSyncMeta,
  type SmartGateStudent,
} from '../utils/smartGateEngine';
import { SmartAttendance } from './SmartAttendance';
import { AbsenteeActionRouterPanel } from '../components/attendance/AbsenteeActionRouterPanel';

export type UnifiedAttendanceMode = 'gate' | 'manual' | 'ocr';

interface SmartGateAttendanceProps {
  lang: Language;
  initialMode?: UnifiedAttendanceMode;
  onOpenMdmToday?: () => void;
  onOpenAnalytics?: () => void;
  onOpenParentAlerts?: (studentId?: string) => void;
}

type GateSubView = 'scanner' | 'registry' | 'log' | 'absentee';

export function SmartGateAttendance({
  lang,
  initialMode = 'gate',
  onOpenMdmToday,
  onOpenAnalytics,
  onOpenParentAlerts,
}: SmartGateAttendanceProps) {
  const isOr = lang === 'or';

  // Primary Default Active View: Smart Gate Photo Scan ('gate'); Backup Modes: 'manual' & 'ocr'
  const [attendanceMode, setAttendanceMode] = useState<UnifiedAttendanceMode>(initialMode);
  const [mdmSyncVersion, setMdmSyncVersion] = useState(0);
  const [syncMeta, setSyncMeta] = useState<SmartGateMdmSyncMeta | null>(() =>
    loadSmartGateMdmSyncMeta()
  );

  useEffect(() => {
    setAttendanceMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const refreshLiveMdm = () => {
      setSyncMeta(loadSmartGateMdmSyncMeta());
      setMdmSyncVersion((v) => v + 1);
    };
    window.addEventListener(MDM_UPDATED_EVENT, refreshLiveMdm);
    window.addEventListener(SMART_GATE_UPDATED_EVENT, refreshLiveMdm);
    return () => {
      window.removeEventListener(MDM_UPDATED_EVENT, refreshLiveMdm);
      window.removeEventListener(SMART_GATE_UPDATED_EVENT, refreshLiveMdm);
    };
  }, []);

  const [students, setStudents] = useState<SmartGateStudent[]>(() => loadRegisteredStudents());
  const [todayCheckIns, setTodayCheckIns] = useState<SmartGateCheckInRecord[]>(() =>
    loadTodayCheckIns()
  );
  // Always open directly into the Live Gate Face-Scanning view by default
  const [subView, setSubView] = useState<GateSubView>('scanner');

  // Offline face-api model loading status
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    areSmartGateModelsLoaded() ? 'ready' : 'loading'
  );
  const [modelError, setModelError] = useState<string | null>(null);

  // Voice announcement toggle
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  // Banner / Toast feedback
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  // Live Gate Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [liveFacesCount, setLiveFacesCount] = useState(0);
  const [lastCheckInBanner, setLastCheckInBanner] = useState<SmartGateCheckInRecord | null>(null);

  const gateVideoRef = useRef<HTMLVideoElement | null>(null);
  const gateOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gateStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanBusyRef = useRef(false);

  // Group Photo fallback state
  const [groupScanning, setGroupScanning] = useState(false);
  const [groupResultSummary, setGroupResultSummary] = useState<{
    totalFaces: number;
    newlyMarked: number;
    alreadyMarked: number;
    unregistered: number;
    matchedNames: string[];
  } | null>(null);
  const groupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const groupInputRef = useRef<HTMLInputElement | null>(null);

  // Registry form state
  const [regName, setRegName] = useState('');
  const [regRoll, setRegRoll] = useState('');
  const [regClass, setRegClass] = useState('Class 5');
  const [regBusy, setRegBusy] = useState(false);
  const [regCameraOpen, setRegCameraOpen] = useState(false);
  const regVideoRef = useRef<HTMLVideoElement | null>(null);
  const regStreamRef = useRef<MediaStream | null>(null);
  const regFileInputRef = useRef<HTMLInputElement | null>(null);

  // Latest refs for async scan callbacks (prevents stale closures inside camera loop)
  const studentsRef = useRef<SmartGateStudent[]>(students);
  const todayCheckInsRef = useRef<SmartGateCheckInRecord[]>(todayCheckIns);
  const voiceEnabledRef = useRef(voiceEnabled);
  const isOrRef = useRef(isOr);
  const lastSpokenAtRef = useRef(0);

  useEffect(() => {
    studentsRef.current = students;
  }, [students]);

  useEffect(() => {
    todayCheckInsRef.current = todayCheckIns;
  }, [todayCheckIns]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    isOrRef.current = isOr;
  }, [isOr]);

  // Hydrate from IndexedDB on mount + load local offline face models once
  useEffect(() => {
    let active = true;

    void hydrateSmartGateFromIdb().then(({ students: s, todayCheckIns: c }) => {
      if (!active) return;
      if (s.length > 0) setStudents(s);
      if (c.length > 0) setTodayCheckIns(c);
    });

    if (!areSmartGateModelsLoaded()) {
      setModelStatus('loading');
      loadSmartGateModels()
        .then(() => {
          if (!active) return;
          setModelStatus('ready');
          setModelError(null);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setModelStatus('error');
          setModelError(
            err instanceof Error
              ? err.message
              : isOrRef.current
              ? 'ଅଫଲାଇନ୍ ଫେସ୍ ମଡେଲ୍ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
              : 'Failed to load offline face recognition models.'
          );
        });
    } else {
      setModelStatus('ready');
    }

    return () => {
      active = false;
    };
  }, []);

  // Cleanup camera streams & speech on unmount
  const stopGateCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (gateStreamRef.current) {
      gateStreamRef.current.getTracks().forEach((track) => track.stop());
      gateStreamRef.current = null;
    }
    if (gateVideoRef.current) {
      gateVideoRef.current.srcObject = null;
    }
    const overlay = gateOverlayCanvasRef.current;
    if (overlay) {
      const ctx = overlay.getContext('2d');
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }
    scanBusyRef.current = false;
    setCameraActive(false);
    setLiveFacesCount(0);
  }, []);

  const stopRegCamera = useCallback(() => {
    if (regStreamRef.current) {
      regStreamRef.current.getTracks().forEach((track) => track.stop());
      regStreamRef.current = null;
    }
    if (regVideoRef.current) {
      regVideoRef.current.srcObject = null;
    }
    setRegCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopGateCamera();
      stopRegCamera();
      stopSpeaking();
    };
  }, [stopGateCamera, stopRegCamera]);

  // Stop cameras cleanly when switching sub-views or switching to Backup Modes
  useEffect(() => {
    if (attendanceMode !== 'gate' || subView !== 'scanner') {
      stopGateCamera();
    }
    if (attendanceMode !== 'gate' || subView !== 'registry') {
      stopRegCamera();
    }
  }, [attendanceMode, subView, stopGateCamera, stopRegCamera]);

  // Today's check-in lookup map
  const checkedInMap = useMemo(() => {
    const map = new Map<string, SmartGateCheckInRecord>();
    for (const r of todayCheckIns) {
      map.set(r.studentId, r);
    }
    return map;
  }, [todayCheckIns]);

  // Live MDM daily preview synced across ALL 3 modes (Smart Gate, Manual Roll Call & Register OCR)
  const mdmPreview = useMemo(() => {
    void mdmSyncVersion;
    void todayCheckIns;
    return computeTodayLiveMdmPreview(getTodayLocalIso());
  }, [mdmSyncVersion, todayCheckIns]);

  // Brief Odia spoken confirmation
  const announceOdiaCheckIn = useCallback((newlyMarked: SmartGateCheckInRecord[]) => {
    if (!voiceEnabledRef.current || newlyMarked.length === 0) return;
    const now = Date.now();
    if (now - lastSpokenAtRef.current < 1600) return;
    lastSpokenAtRef.current = now;

    if (newlyMarked.length === 1) {
      const s = newlyMarked[0];
      void speakText(`${s.name}, ଆପଣଙ୍କ ଉପସ୍ଥାନ ପଞ୍ଜୀକୃତ ହେଲା।`, 'or');
    } else {
      void speakText(`${newlyMarked.length} ଜଣ ଛାତ୍ରଙ୍କ ଉପସ୍ଥାନ ପଞ୍ଜୀକୃତ ହେଲା।`, 'or');
    }
  }, []);

  // Core deduplicated check-in commit + instant MDM Tab 2 sync
  const commitVerifiedFaces = useCallback(
    (
      faces: SmartGateDetectedFace[],
      source: 'camera' | 'group_photo'
    ): {
      newlyMarked: SmartGateCheckInRecord[];
      updatedFaces: SmartGateDetectedFace[];
    } => {
      const todayIso = getTodayLocalIso();
      const existingList = todayCheckInsRef.current;
      const existingMap = new Map<string, SmartGateCheckInRecord>();
      for (const r of existingList) {
        existingMap.set(r.studentId, r);
      }

      const newlyMarked: SmartGateCheckInRecord[] = [];
      const now = new Date();
      const timestampLabel = formatTimeLabel(now);
      const checkedInAt = now.toISOString();

      const updatedFaces = faces.map((face) => {
        if (!face.matchedStudent) return face;
        const already = existingMap.get(face.matchedStudent.id);
        if (already) {
          return {
            ...face,
            alreadyPresent: true,
            timestampLabel: already.timestampLabel,
          };
        }

        const record: SmartGateCheckInRecord = {
          studentId: face.matchedStudent.id,
          name: face.matchedStudent.name,
          rollNo: face.matchedStudent.rollNo,
          className: face.matchedStudent.className,
          section: face.matchedStudent.section,
          photoDataUrl: face.matchedStudent.photoDataUrl,
          dateIso: todayIso,
          checkedInAt,
          timestampLabel,
          confidence: face.confidence,
          source,
        };
        existingMap.set(record.studentId, record);
        newlyMarked.push(record);
        return {
          ...face,
          alreadyPresent: false,
          timestampLabel,
        };
      });

      if (newlyMarked.length > 0) {
        const nextList = [...newlyMarked, ...existingList];
        todayCheckInsRef.current = nextList;
        setTodayCheckIns(nextList);
        saveTodayCheckIns(nextList, todayIso);
        syncSmartGateAttendanceToMdm(nextList, { dateIso: todayIso, markActive: true });
        setLastCheckInBanner(newlyMarked[0]);
        announceOdiaCheckIn(newlyMarked);
      }

      return { newlyMarked, updatedFaces };
    },
    [announceOdiaCheckIn]
  );

  /* ------------------------------------------------------------------------ */
  /* LIVE GATE CAMERA SCANNER                                                 */
  /* ------------------------------------------------------------------------ */

  const startGateCamera = useCallback(
    async (preferredFacing: 'user' | 'environment' = facingMode) => {
      setCameraError(null);
      setGroupResultSummary(null);

      if (studentsRef.current.length === 0) {
        setCameraError(
          isOr
            ? 'ପ୍ରଥମେ "ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି" ଟ୍ୟାବ୍‌ରେ ଅତି କମ୍‌ରେ ଜଣେ ଛାତ୍ରଙ୍କୁ ପଞ୍ଜୀକରଣ କରନ୍ତୁ।'
            : 'Please register at least 1 demo student in the Student Face Registry first.'
        );
        return;
      }

      try {
        if (!areSmartGateModelsLoaded()) {
          setModelStatus('loading');
          await loadSmartGateModels();
          setModelStatus('ready');
        }
      } catch {
        setModelStatus('error');
        setCameraError(
          isOr
            ? 'ଅଫଲାଇନ୍ ଫେସ୍ ମଡେଲ୍ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
            : 'Could not load offline face recognition models.'
        );
        return;
      }

      stopGateCamera();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        gateStreamRef.current = stream;
        setCameraActive(true);

        // Wait one tick for video element mount if needed
        window.setTimeout(() => {
          const video = gateVideoRef.current;
          if (!video) return;
          video.srcObject = stream;
          void video.play().catch(() => {});

          scanTimerRef.current = window.setInterval(async () => {
            if (scanBusyRef.current) return;
            const v = gateVideoRef.current;
            const overlay = gateOverlayCanvasRef.current;
            if (!v || !overlay || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
              return;
            }

            scanBusyRef.current = true;
            try {
              if (overlay.width !== v.videoWidth || overlay.height !== v.videoHeight) {
                overlay.width = v.videoWidth;
                overlay.height = v.videoHeight;
              }

              const currentMap = new Map<string, SmartGateCheckInRecord>();
              for (const r of todayCheckInsRef.current) {
                currentMap.set(r.studentId, r);
              }

              const detected = await detectAndMatchFaces(v, studentsRef.current, currentMap, {
                inputSize: 320,
                scoreThreshold: 0.36,
              });

              setLiveFacesCount(detected.length);
              const { updatedFaces } = commitVerifiedFaces(detected, 'camera');
              drawSmartGateOverlay(overlay, updatedFaces, {
                mirror: preferredFacing === 'user',
                isOr: isOrRef.current,
              });
            } catch {
              // Keep live scanner resilient if a single frame fails
            } finally {
              scanBusyRef.current = false;
            }
          }, 420);
        }, 80);
      } catch (err) {
        stopGateCamera();
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? isOr
              ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଦୟାକରି ବ୍ରାଉଜର୍‌ରେ କ୍ୟାମେରା ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା "ଗ୍ରୁପ୍ ଫଟୋ ଅପଲୋଡ୍" ବ୍ୟବହାର କରନ୍ତୁ।'
              : 'Camera permission was denied. Please allow camera access or use the Upload Group Photo option below.'
            : isOr
            ? 'କ୍ୟାମେରା ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ। ଆପଣ "ଗ୍ରୁପ୍ ଫଟୋ ଅପଲୋଡ୍" ବ୍ୟବହାର କରିପାରିବେ।'
            : 'Could not start camera on this device. You can use the Upload Group Photo fallback option.';
        setCameraError(msg);
      }
    },
    [commitVerifiedFaces, facingMode, isOr, stopGateCamera]
  );

  const handleSwitchCamera = useCallback(() => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      void startGateCamera(next);
    }
  }, [cameraActive, facingMode, startGateCamera]);

  /* ------------------------------------------------------------------------ */
  /* GROUP PHOTO UPLOAD SCAN FALLBACK                                         */
  /* ------------------------------------------------------------------------ */

  const handleGroupPhotoUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      if (studentsRef.current.length === 0) {
        setFeedback({
          type: 'error',
          message: isOr
            ? 'ପ୍ରଥମେ "ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି" ରେ ଛାତ୍ରଙ୍କ ଫଟୋ ପଞ୍ଜୀକରଣ କରନ୍ତୁ।'
            : 'Register at least 1 demo student in the Student Face Registry before scanning a group photo.',
        });
        return;
      }

      stopGateCamera();
      setCameraError(null);
      setGroupScanning(true);
      setFeedback(null);

      try {
        if (!areSmartGateModelsLoaded()) {
          setModelStatus('loading');
          await loadSmartGateModels();
          setModelStatus('ready');
        }

        const offscreenCanvas = await loadImageFileToCanvas(file, 1280);
        const currentMap = new Map<string, SmartGateCheckInRecord>();
        for (const r of todayCheckInsRef.current) {
          currentMap.set(r.studentId, r);
        }

        const detected = await detectAndMatchFaces(
          offscreenCanvas,
          studentsRef.current,
          currentMap,
          {
            inputSize: 512,
            scoreThreshold: 0.28,
          }
        );

        const { newlyMarked, updatedFaces } = commitVerifiedFaces(detected, 'group_photo');

        // Draw photo + bounding boxes onto the visible group result canvas
        const displayCanvas = groupCanvasRef.current;
        if (displayCanvas) {
          displayCanvas.width = offscreenCanvas.width;
          displayCanvas.height = offscreenCanvas.height;
          const ctx = displayCanvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(offscreenCanvas, 0, 0);
            // Draw bounding boxes on top of the drawn image (without clearing photo)
            const overlayTemp = document.createElement('canvas');
            overlayTemp.width = offscreenCanvas.width;
            overlayTemp.height = offscreenCanvas.height;
            drawSmartGateOverlay(overlayTemp, updatedFaces, { mirror: false, isOr });
            ctx.drawImage(overlayTemp, 0, 0);
          }
        }

        const matchedAll = updatedFaces.filter((f) => f.matchedStudent);
        const alreadyMarked = matchedAll.length - newlyMarked.length;
        const unregistered = updatedFaces.length - matchedAll.length;
        const matchedNames = matchedAll
          .map((f) => f.matchedStudent?.name || '')
          .filter(Boolean);

        setGroupResultSummary({
          totalFaces: updatedFaces.length,
          newlyMarked: newlyMarked.length,
          alreadyMarked,
          unregistered,
          matchedNames,
        });

        if (updatedFaces.length === 0) {
          setFeedback({
            type: 'info',
            message: isOr
              ? 'ଏହି ଫଟୋରେ କୌଣସି ସ୍ପଷ୍ଟ ମୁହଁ ଚିହ୍ନଟ ହେଲା ନାହିଁ। ଭଲ ଆଲୋକ ଥିବା ସ୍ପଷ୍ଟ ଫଟୋ ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'No clear faces were detected in this photo. Please try a well-lit front-facing photo.',
          });
        } else if (newlyMarked.length > 0) {
          setFeedback({
            type: 'success',
            message: isOr
              ? `ଗ୍ରୁପ୍ ଫଟୋରୁ ${newlyMarked.length} ଜଣ ଛାତ୍ର ଉପସ୍ଥିତ ଚିହ୍ନିତ ହେଲେ ଏବଂ MDM ଟ୍ୟାବ୍ ୨ ସ୍ୱୟଂଚାଳିତ ଅପଡେଟ୍ ହେଲା!`
              : `Marked ${newlyMarked.length} student(s) Present from group photo and auto-synced MDM Tab 2!`,
          });
        } else if (alreadyMarked > 0) {
          setFeedback({
            type: 'info',
            message: isOr
              ? `ଚିହ୍ନଟ ${alreadyMarked} ଜଣ ଛାତ୍ର ଆଜି ପୂର୍ବରୁ ଉପସ୍ଥିତ ଚିହ୍ନିତ ହୋଇସାରିଛନ୍ତି (ଡୁପ୍ଲିକେଟ୍ ରୋକାଗଲା)।`
              : `All ${alreadyMarked} recognized student(s) were already marked Present today (duplicate prevented).`,
          });
        } else {
          setFeedback({
            type: 'info',
            message: isOr
              ? `${updatedFaces.length} ଟି ମୁହଁ ଦେଖାଗଲା, କିନ୍ତୁ କେହି ପଞ୍ଜୀକୃତ ଡେମୋ ଛାତ୍ରଙ୍କ ସହ ମେଳ ଖାଇଲେ ନାହିଁ।`
              : `Detected ${updatedFaces.length} face(s), but none matched the registered demo students.`,
          });
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'ଗ୍ରୁପ୍ ଫଟୋ ସ୍କାନ୍ ବିଫଳ ହେଲା।'
              : 'Failed to scan uploaded group photo.',
        });
      } finally {
        setGroupScanning(false);
      }
    },
    [commitVerifiedFaces, isOr, stopGateCamera]
  );

  /* ------------------------------------------------------------------------ */
  /* STUDENT FACE REGISTRY (UP TO 10 DEMO STUDENTS)                           */
  /* ------------------------------------------------------------------------ */

  const startRegCamera = useCallback(async () => {
    setFeedback(null);
    stopRegCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      regStreamRef.current = stream;
      setRegCameraOpen(true);
      window.setTimeout(() => {
        if (regVideoRef.current) {
          regVideoRef.current.srcObject = stream;
          void regVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setFeedback({
        type: 'error',
        message: isOr
          ? 'କ୍ୟାମେରା ଖୋଲିପାରିଲା ନାହିଁ। ଦୟାକରି "ଫଟୋ ଅପଲୋଡ୍" ବଟନ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Could not access camera. Please use the Upload Clear Face Photo button instead.',
      });
    }
  }, [isOr, stopRegCamera]);

  const registerFromSource = useCallback(
    async (source: HTMLVideoElement | HTMLCanvasElement) => {
      const trimmedName = regName.trim();
      const trimmedRoll = regRoll.trim();

      if (!trimmedName) {
        setFeedback({
          type: 'error',
          message: isOr ? 'ଦୟାକରି ଛାତ୍ରଙ୍କ ନାମ ଲେଖନ୍ତୁ।' : 'Please enter the student name.',
        });
        return;
      }
      if (!trimmedRoll) {
        setFeedback({
          type: 'error',
          message: isOr ? 'ଦୟାକରି ରୋଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ।' : 'Please enter the Roll No.',
        });
        return;
      }
      if (students.length >= MAX_DEMO_STUDENTS) {
        setFeedback({
          type: 'error',
          message: isOr
            ? `ସର୍ବାଧିକ ${MAX_DEMO_STUDENTS} ଜଣ ଡେମୋ ଛାତ୍ର ପଞ୍ଜୀକରଣ ହୋଇସାରିଛନ୍ତି।`
            : `Maximum ${MAX_DEMO_STUDENTS} demo students reached. Remove a student to add another.`,
        });
        return;
      }

      setRegBusy(true);
      setFeedback(null);
      try {
        if (!areSmartGateModelsLoaded()) {
          setModelStatus('loading');
          await loadSmartGateModels();
          setModelStatus('ready');
        }

        const extracted = await extractSingleFaceDescriptor(source);
        if (!extracted) {
          setFeedback({
            type: 'error',
            message: isOr
              ? 'ସ୍ପଷ୍ଟ ମୁହଁ ଚିହ୍ନଟ ହେଲା ନାହିଁ। ଦୟାକରି ଭଲ ଆଲୋକରେ ସିଧା କ୍ୟାମେରା ଆଡ଼କୁ ଚାହିଁ ଫଟୋ ନିଅନ୍ତୁ।'
              : 'No clear face detected. Please ensure good lighting and a clear front-facing photo.',
          });
          return;
        }

        const newStudent: SmartGateStudent = {
          id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          rollNo: trimmedRoll,
          className: regClass,
          section: classNameToMdmSection(regClass),
          photoDataUrl: extracted.photoDataUrl,
          descriptor: extracted.descriptor,
          registeredAt: new Date().toISOString(),
        };

        const nextStudents = [...students, newStudent];
        setStudents(nextStudents);
        saveRegisteredStudents(nextStudents);
        setRegName('');
        setRegRoll('');
        stopRegCamera();

        setFeedback({
          type: 'success',
          message: isOr
            ? `${newStudent.name} (ରୋଲ୍ ${newStudent.rollNo}, ${newStudent.className}) ସଫଳତାର ସହ ଅଫଲାଇନ୍ ଫେସ୍ ରେଜିଷ୍ଟ୍ରିରେ ଯୋଡ଼ାଗଲା!`
            : `${newStudent.name} (Roll ${newStudent.rollNo}, ${newStudent.className}) registered offline with 128-d face embedding!`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'ଫେସ୍ ପଞ୍ଜୀକରଣ ବିଫଳ ହେଲା।'
              : 'Face registration failed.',
        });
      } finally {
        setRegBusy(false);
      }
    },
    [isOr, regClass, regName, regRoll, stopRegCamera, students]
  );

  const handleRegCaptureFromCamera = useCallback(() => {
    const video = regVideoRef.current;
    if (!video || video.readyState < 2) return;
    void registerFromSource(video);
  }, [registerFromSource]);

  const handleRegUploadFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const canvas = await loadImageFileToCanvas(file, 960);
        await registerFromSource(canvas);
      } catch {
        setFeedback({
          type: 'error',
          message: isOr ? 'ଫଟୋ ଫାଇଲ୍ ପଢ଼ିପାରିଲା ନାହିଁ।' : 'Could not read the selected photo.',
        });
      }
    },
    [isOr, registerFromSource]
  );

  const handleDeleteStudent = useCallback(
    (studentId: string) => {
      const nextStudents = students.filter((s) => s.id !== studentId);
      setStudents(nextStudents);
      saveRegisteredStudents(nextStudents);

      // Remove from today's check-ins if present and re-sync MDM
      const hadCheckIn = todayCheckIns.some((c) => c.studentId === studentId);
      if (hadCheckIn) {
        const nextCheckIns = todayCheckIns.filter((c) => c.studentId !== studentId);
        setTodayCheckIns(nextCheckIns);
        todayCheckInsRef.current = nextCheckIns;
        saveTodayCheckIns(nextCheckIns, getTodayLocalIso());
        syncSmartGateAttendanceToMdm(nextCheckIns, {
          dateIso: getTodayLocalIso(),
          markActive: nextCheckIns.length > 0,
        });
      }
    },
    [students, todayCheckIns]
  );

  /* ------------------------------------------------------------------------ */
  /* EXHIBITION DEMO CONTROL: RESET TODAY'S DEMO ATTENDANCE                   */
  /* ------------------------------------------------------------------------ */

  const handleResetTodayDemo = useCallback(() => {
    stopSpeaking();
    resetTodaySmartGateDemo(getTodayLocalIso());
    setTodayCheckIns([]);
    todayCheckInsRef.current = [];
    setLastCheckInBanner(null);
    setGroupResultSummary(null);

    const groupCanvas = groupCanvasRef.current;
    if (groupCanvas) {
      const ctx = groupCanvas.getContext('2d');
      ctx?.clearRect(0, 0, groupCanvas.width, groupCanvas.height);
    }

    setFeedback({
      type: 'info',
      message: isOr
        ? 'ଆଜିର ଡେମୋ ଉପସ୍ଥାନ ୦ କୁ ରିସେଟ୍ ହୋଇଛି ଏବଂ MDM ଟ୍ୟାବ୍ ୨ (ଆଜିର ଉପସ୍ଥାନ) ମଧ୍ୟ ସଫା ହୋଇଛି — ପୁନଃ ଡେମୋ ପାଇଁ ପ୍ରସ୍ତୁତ!'
        : "Today's demo attendance reset to 0 and synced to MDM Tab 2 — ready for your next live demo!",
    });
  }, [isOr]);

  const handleRetryModelLoad = useCallback(() => {
    setModelStatus('loading');
    setModelError(null);
    loadSmartGateModels()
      .then(() => setModelStatus('ready'))
      .catch((err: unknown) => {
        setModelStatus('error');
        setModelError(err instanceof Error ? err.message : 'Model load error');
      });
  }, []);

  return (
    <div className="space-y-5">
      {/* TOP HEADER & EXHIBITION DEMO CONTROLS */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-200">
              <span className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                {isOr ? '୧୦୦% ଅଫଲାଇନ୍ AI ଓ PM POSHAN ସିଙ୍କ୍' : '100% Offline AI & PM POSHAN Sync'}
              </span>
              {syncMeta && syncMeta.active && syncMeta.dateIso === getTodayLocalIso() && (
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/25 border border-emerald-300/30 text-emerald-100 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  {isOr ? 'ସକ୍ରିୟ ଉତ୍ସ:' : 'Synced via:'}{' '}
                  {getAttendanceSyncSourceLabel(syncMeta.source, isOr)}
                </span>
              )}
              {attendanceMode === 'gate' && modelStatus === 'loading' && (
                <span className="inline-flex items-center gap-1.5 bg-amber-500/20 border border-amber-300/30 text-amber-100 px-2.5 py-1 rounded-full">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {isOr ? 'ଅଫଲାଇନ୍ AI ମଡେଲ୍ ଲୋଡ୍ ହେଉଛି...' : 'Loading Local AI Models...'}
                </span>
              )}
              {attendanceMode === 'gate' && modelStatus === 'ready' && (
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/25 border border-emerald-300/30 text-emerald-100 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  {isOr ? 'ଫେସ୍ ଇଞ୍ଜିନ୍ ପ୍ରସ୍ତୁତ' : 'Face Engine Ready'}
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
              <ScanFace className="w-7 h-7 text-emerald-300 shrink-0" />
              <span>
                {isOr ? 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ ଓ MDM ସିଙ୍କ୍' : 'Smart Attendance & MDM Sync'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
              {isOr
                ? 'ଲାଇଭ୍ ସ୍ମାର୍ଟ ଗେଟ୍ ଫଟୋ ସ୍କାନ୍ (ମୁଖ୍ୟ ବ୍ୟବସ୍ଥା) ସହ ମାନୁଆଲ୍ ଉପସ୍ଥାନ ଓ ଖାତା OCR ସ୍କାନ୍ ବିକଳ୍ପ — ସମସ୍ତ ଉପସ୍ଥାନ ସିଧାସଳଖ PM POSHAN (MDM) ବିଲ୍ (ଟ୍ୟାବ୍ ୨) ରେ ଅପଡେଟ୍ ହେବ।'
                : 'Default live Smart Gate Photo Scan with Manual Roll Call & Register OCR backup modes — all syncing to the exact same daily attendance count and PM POSHAN (MDM) Bill Calculator.'}
            </p>
          </div>

          {/* Exhibition Demo Control Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition-colors cursor-pointer min-h-[42px] ${
                voiceEnabled
                  ? 'bg-white/15 border-white/25 text-white hover:bg-white/20'
                  : 'bg-white/5 border-white/15 text-emerald-200 hover:bg-white/10'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>
                {voiceEnabled
                  ? isOr
                    ? 'ଓଡ଼ିଆ ଭଏସ୍: ଅନ୍'
                    : 'Odia Voice: ON'
                  : isOr
                  ? 'ଓଡ଼ିଆ ଭଏସ୍: ଅଫ୍'
                  : 'Odia Voice: OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetTodayDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer min-h-[42px] shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {isOr ? 'ଆଜିର ଡେମୋ ଉପସ୍ଥାନ ରିସେଟ୍' : "Reset Today's Demo Attendance"}
              </span>
            </button>

            {onOpenMdmToday && (
              <button
                type="button"
                onClick={onOpenMdmToday}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-emerald-950 hover:bg-emerald-50 px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer min-h-[42px] shadow-sm"
              >
                <UtensilsCrossed className="w-4 h-4 text-emerald-700" />
                <span>{isOr ? 'MDM ବିଲ୍ (ଟ୍ୟାବ୍ ୨)' : 'Open MDM Bill (Tab 2)'}</span>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
              </button>
            )}
          </div>
        </div>

        {/* LIVE SUMMARY METRICS STRIP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {isOr ? 'ପଞ୍ଜୀକୃତ ଛାତ୍ର (ଡେମୋ)' : 'Registered Faces'}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular mt-1">
              {students.length}{' '}
              <span className="text-sm font-semibold text-emerald-200">/ {MAX_DEMO_STUDENTS}</span>
            </p>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {isOr ? 'ଆଜିର ଯାଞ୍ଚ ଉପସ୍ଥାନ' : 'Verified Present Today'}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular mt-1 text-emerald-300">
              {mdmPreview.totalPresent}
            </p>
            <p className="text-[11px] text-emerald-100/85 mt-0.5 font-mono-tabular">
              {isOr ? 'ପ୍ରାଥମିକ' : 'Primary'}: {mdmPreview.primaryGroupPresent} ·{' '}
              {isOr ? 'ଉଚ୍ଚ ପ୍ରା.' : 'Upper Pry'}: {mdmPreview.upperPrimaryGroupPresent}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {isOr ? 'ଆଜିର MDM ଚାଉଳ ଓ ଡାଲି' : "Today's Synced Rice & Pulses"}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular mt-1">
              {mdmPreview.riceKg.toFixed(3)} kg
            </p>
            <p className="text-[11px] text-emerald-100/85 mt-0.5 font-mono-tabular">
              {isOr ? 'ଡାଲି/ସୋୟା' : 'Pulses/Soya'}: {mdmPreview.pulsesKg.toFixed(3)} kg
            </p>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {isOr ? 'ଆଜିର MDM ରୋଷେଇ ଖର୍ଚ୍ଚ' : "Today's MDM Cooking Cost"}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular mt-1 text-amber-300">
              ₹{mdmPreview.totalCookingCost.toFixed(2)}
            </p>
            <p className="text-[11px] text-emerald-100/85 mt-0.5 truncate">
              {isOr ? mdmPreview.menuLabelOr : mdmPreview.menuLabelEn}
            </p>
          </div>
        </div>
      </section>

      {/* MODEL ERROR ALERT */}
      {modelStatus === 'error' && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>
              {modelError ||
                (isOr
                  ? 'ଅଫଲାଇନ୍ ଫେସ୍ ମଡେଲ୍ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
                  : 'Offline face recognition models could not be loaded.')}
            </span>
          </div>
          <button
            type="button"
            onClick={handleRetryModelLoad}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 text-white px-3 py-1.5 text-xs font-bold hover:bg-red-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isOr ? 'ପୁନଃ ଚେଷ୍ଟା' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* UNIFIED MODE BAR: PRIMARY SMART GATE PHOTO SCAN + SECONDARY BACKUP MODES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Default Active View: Smart Gate Photo Scan */}
        <button
          type="button"
          onClick={() => {
            setAttendanceMode('gate');
            setSubView('scanner');
          }}
          className={`flex items-center justify-between sm:justify-start gap-3 rounded-xl px-4 py-3 text-left transition-all cursor-pointer border min-h-[50px] ${
            attendanceMode === 'gate'
              ? 'bg-emerald-800 text-white border-emerald-900 shadow-sm'
              : 'bg-emerald-50/70 text-emerald-950 border-emerald-200 hover:bg-emerald-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ScanFace className="w-5 h-5 shrink-0" />
            <div>
              <p className="text-xs sm:text-sm font-extrabold leading-tight">
                {isOr ? 'ସ୍ମାର୍ଟ ଗେଟ୍ ଫଟୋ ସ୍କାନ୍' : 'Smart Gate Photo Scan'}
              </p>
              <p
                className={`text-[11px] font-medium ${
                  attendanceMode === 'gate' ? 'text-emerald-100' : 'text-emerald-800/80'
                }`}
              >
                {isOr
                  ? 'ମୁଖ୍ୟ ଲାଇଭ୍ ଫେସ୍ ସ୍କାନର୍ (Default)'
                  : 'Default Live Face Scanner & MDM Auto-Sync'}
              </p>
            </div>
          </div>
          {attendanceMode === 'gate' && (
            <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white shrink-0">
              {isOr ? 'ସକ୍ରିୟ' : 'Active'}
            </span>
          )}
        </button>

        {/* Compact Secondary Fallback Tabs: Backup Modes (ବିକଳ୍ପ ବ୍ୟବସ୍ଥା) */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/90 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 whitespace-nowrap shrink-0">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>{isOr ? 'ବିକଳ୍ପ ବ୍ୟବସ୍ଥା:' : 'Backup Modes (ବିକଳ୍ପ ବ୍ୟବସ୍ଥା):'}</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAttendanceMode('manual')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer min-h-[38px] border whitespace-nowrap ${
                attendanceMode === 'manual'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOr ? 'ମାନୁଆଲ୍ ଉପସ୍ଥାନ (Manual Roll Call)' : 'Manual Roll Call (ମାନୁଆଲ୍ ଉପସ୍ଥାନ)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAttendanceMode('ocr')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer min-h-[38px] border whitespace-nowrap ${
                attendanceMode === 'ocr'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOr ? 'ଖାତା ସ୍କାନ୍ (Register OCR)' : 'Register OCR Scan (ଖାତା ସ୍କାନ୍)'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* BACKUP MODE 1: MANUAL ROLL CALL (SYNCED TO SHARED MDM COUNT)       */}
      {/* ================================================================== */}
      {attendanceMode === 'manual' && (
        <SmartAttendance
          lang={lang}
          embeddedMode="live"
          onOpenMdmToday={onOpenMdmToday}
          onOpenAnalytics={onOpenAnalytics}
          onOpenParentAlerts={onOpenParentAlerts}
        />
      )}

      {/* ================================================================== */}
      {/* BACKUP MODE 2: REGISTER OCR SCAN (SYNCED TO SHARED MDM COUNT)      */}
      {/* ================================================================== */}
      {attendanceMode === 'ocr' && (
        <SmartAttendance
          lang={lang}
          embeddedMode="scanner"
          onOpenMdmToday={onOpenMdmToday}
          onOpenAnalytics={onOpenAnalytics}
          onOpenParentAlerts={onOpenParentAlerts}
        />
      )}

      {/* ================================================================== */}
      {/* PRIMARY DEFAULT MODE: SMART GATE PHOTO SCAN                        */}
      {/* ================================================================== */}
      {attendanceMode === 'gate' && (
        <>
          {/* SMART GATE SUB-VIEW NAVIGATION */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
            {[
              {
                id: 'scanner' as const,
                icon: Camera,
                label: isOr ? '୧. ଲାଇଭ୍ ଗେଟ୍ ଓ ଗ୍ରୁପ୍ ସ୍କାନ୍' : '1. Live Gate & Group Scan',
                badge: cameraActive ? (isOr ? 'ଲାଇଭ୍' : 'LIVE') : null,
              },
              {
                id: 'registry' as const,
                icon: UserPlus,
                label: isOr ? '୨. ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି' : '2. Student Face Registry',
                badge: `${students.length}/${MAX_DEMO_STUDENTS}`,
              },
              {
                id: 'log' as const,
                icon: ClipboardList,
                label: isOr ? '୩. ଆଜିର ଉପସ୍ଥାନ ଓ MDM ସିଙ୍କ୍' : "3. Today's Log & MDM Impact",
                badge: `${todayCheckIns.length}`,
              },
              {
                id: 'absentee' as const,
                icon: BellRing,
                label: isOr ? '୪. ୧୦:୩୦ AM ଅନୁପସ୍ଥିତି ଓ AI ରାଉଟର୍' : '4. 10:30 AM Absentee & AI Router',
                badge: '10:30 AM',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono-tabular ${
                        active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* VIEW 1: LIVE GATE CAMERA & GROUP PHOTO SCANNER */}
          {subView === 'scanner' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* LEFT 2 COLS: CAMERA / GROUP PHOTO VIEWPORT */}
          <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                  {isOr ? 'ଲାଇଭ୍ ଗେଟ୍ କ୍ୟାମେରା ଏବଂ ଗ୍ରୁପ୍ ଫଟୋ ସ୍କାନର୍' : 'Live Gate Camera & Group Photo Scanner'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ପଞ୍ଜୀକୃତ ଛାତ୍ର କ୍ୟାମେରା ସାମ୍ନାକୁ ଆସିବା ମାତ୍ରେ ସବୁଜ ବକ୍ସ ସହ ସ୍ୱୟଂଚାଳିତ ଉପସ୍ଥାନ ଚିହ୍ନିତ ହେବ।'
                    : 'Registered students entering the frame are automatically boxed in green, marked Present once per day, and synced to MDM.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    disabled={modelStatus === 'loading'}
                    onClick={() => void startGateCamera(facingMode)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[42px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isOr ? 'ଲାଇଭ୍ ଗେଟ୍ କ୍ୟାମେରା ଅନ୍' : 'Start Live Gate Camera'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2.5 text-xs font-bold cursor-pointer min-h-[42px]"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{isOr ? 'କ୍ୟାମେରା ବଦଳାନ୍ତୁ' : 'Flip Camera'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopGateCamera}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[42px]"
                    >
                      <CameraOff className="w-4 h-4" />
                      <span>{isOr ? 'କ୍ୟାମେରା ବନ୍ଦ' : 'Stop Camera'}</span>
                    </button>
                  </>
                )}

                <input
                  ref={groupInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGroupPhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={groupScanning || modelStatus === 'loading'}
                  onClick={() => groupInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-950 px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[42px]"
                >
                  {groupScanning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <span>{isOr ? 'ଗ୍ରୁପ୍ ଫଟୋ ଅପଲୋଡ୍' : 'Upload Group Photo'}</span>
                </button>
              </div>
            </div>

            {/* Empty registry helper */}
            {students.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-amber-950">
                    {isOr
                      ? 'କୌଣସି ଛାତ୍ର ପଞ୍ଜୀକୃତ ହୋଇନାହାନ୍ତି'
                      : 'No Demo Students Registered Yet'}
                  </p>
                  <p className="text-xs text-amber-900">
                    {isOr
                      ? 'ଲାଇଭ୍ ଗେଟ୍ ଚିହ୍ନଟ ଆରମ୍ଭ କରିବା ପୂର୍ବରୁ ଅତି କମ୍‌ରେ ୧ ଜଣ (ସର୍ବାଧିକ ୧୦ ଜଣ) ଛାତ୍ରଙ୍କ ଫଟୋ ପଞ୍ଜୀକରଣ କରନ୍ତୁ।'
                      : 'Register up to 10 demo students with a clear face photo first so the offline scanner can recognize them.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('registry')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 text-xs font-bold cursor-pointer shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isOr ? 'ଛାତ୍ର ପଞ୍ଜୀକରଣ କରନ୍ତୁ' : 'Register Demo Students'}</span>
                </button>
              </div>
            )}

            {cameraError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm text-red-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* LIVE VIDEO + BOUNDING BOX CANVAS VIEWPORT */}
            {cameraActive && (
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[4/3] w-full">
                <video
                  ref={gateVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-contain ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
                <canvas
                  ref={gateOverlayCanvasRef}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />

                <div className="absolute top-3 left-3 flex items-center gap-2 bg-slate-950/75 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-xs font-bold border border-white/15">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {isOr ? 'ଅଫଲାଇନ୍ ଗେଟ୍ ସ୍କାନ୍ ଚାଲିଛି' : 'Offline Gate Scan Active'} ·{' '}
                    {liveFacesCount} {isOr ? 'ମୁହଁ' : 'face(s)'}
                  </span>
                </div>
              </div>
            )}

            {/* GROUP PHOTO RESULT VIEWPORT */}
            <div className={groupResultSummary && !cameraActive ? 'space-y-3' : 'hidden'}>
              <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center">
                <canvas
                  ref={groupCanvasRef}
                  className="max-w-full max-h-[460px] w-auto h-auto object-contain"
                />
              </div>

              {groupResultSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <span className="text-slate-500 block">
                      {isOr ? 'ମୋଟ ମୁହଁ ଚିହ୍ନଟ' : 'Faces Detected'}
                    </span>
                    <span className="text-lg font-extrabold text-slate-950 font-mono-tabular">
                      {groupResultSummary.totalFaces}
                    </span>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                    <span className="text-emerald-700 block">
                      {isOr ? 'ନୂଆ ଉପସ୍ଥିତ' : 'Newly Marked'}
                    </span>
                    <span className="text-lg font-extrabold text-emerald-900 font-mono-tabular">
                      +{groupResultSummary.newlyMarked}
                    </span>
                  </div>
                  <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                    <span className="text-blue-700 block">
                      {isOr ? 'ପୂର୍ବରୁ ଉପସ୍ଥିତ' : 'Already Present'}
                    </span>
                    <span className="text-lg font-extrabold text-blue-900 font-mono-tabular">
                      {groupResultSummary.alreadyMarked}
                    </span>
                  </div>
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                    <span className="text-amber-700 block">
                      {isOr ? 'ଅପଞ୍ଜୀକୃତ' : 'Unregistered'}
                    </span>
                    <span className="text-lg font-extrabold text-amber-900 font-mono-tabular">
                      {groupResultSummary.unregistered}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* IDLE SCANNER PLACEHOLDER */}
            {!cameraActive && !groupResultSummary && (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-8 sm:p-10 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                  <ScanFace className="w-8 h-8" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  {isOr
                    ? 'ସ୍ମାର୍ଟ ଗେଟ୍ ସ୍କାନିଂ ପାଇଁ ପ୍ରସ୍ତୁତ'
                    : 'Ready for Smart Gate Check-In'}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  {isOr
                    ? 'ଉପରେ ଥିବା "ଲାଇଭ୍ ଗେଟ୍ କ୍ୟାମେରା ଅନ୍" କିମ୍ବା "ଗ୍ରୁପ୍ ଫଟୋ ଅପଲୋଡ୍" ବଟନ୍ କ୍ଲିକ୍ କରନ୍ତୁ। ସମସ୍ତ ଫେସ୍ ମ୍ୟାଚିଂ ଆପଣଙ୍କ ଡିଭାଇସ୍‌ରେ ୧୦୦% ଅଫଲାଇନ୍‌ରେ କାମ କରେ।'
                    : 'Tap Start Live Gate Camera for real-time green bounding-box attendance, or Upload Group Photo to mark an entire class photo offline in one tap.'}
                </p>
              </div>
            )}

            {/* LATEST CHECK-IN LIVE TICKER */}
            {lastCheckInBanner && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 flex items-center gap-3">
                <img
                  src={lastCheckInBanner.photoDataUrl}
                  alt={lastCheckInBanner.name}
                  className="w-12 h-12 rounded-xl object-cover border border-emerald-300 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {isOr ? 'ସଦ୍ୟତମ ଯାଞ୍ଚ ଉପସ୍ଥାନ · MDM ସିଙ୍କ୍ ହେଲା' : 'Latest Verified Check-In · Synced to MDM'}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-slate-950 truncate">
                    {lastCheckInBanner.name} ({lastCheckInBanner.className},{' '}
                    {isOr ? 'ରୋଲ୍' : 'Roll'} {lastCheckInBanner.rollNo})
                  </p>
                  <p className="text-xs text-slate-600 font-mono-tabular">
                    {lastCheckInBanner.timestampLabel} · {lastCheckInBanner.confidence}%{' '}
                    {isOr ? 'ମେଳ' : 'match'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COL: LIVE DIRECT MDM BILL SYNC PREVIEW */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    {isOr ? 'ସିଧାସଳଖ MDM ଟ୍ୟାବ୍ ୨ ସିଙ୍କ୍' : 'Live MDM Tab 2 Auto-Sync'}
                  </span>
                  <h4 className="text-base font-extrabold text-slate-950 mt-0.5">
                    {isOr ? 'ଆଜିର ମଧ୍ୟାହ୍ନ ଭୋଜନ ହିସାବ' : "Today's Live MDM Ration & Bill"}
                  </h4>
                </div>
                <UtensilsCrossed className="w-5 h-5 text-emerald-700 shrink-0 mt-1" />
              </div>

              {/* Section-wise Present Counts */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <span className="text-slate-600 font-semibold block">
                    {isOr ? 'ପ୍ରାଥମିକ (BV + I–V)' : 'Primary (BV + I–V)'}
                  </span>
                  <span className="text-xl font-extrabold text-slate-950 font-mono-tabular">
                    {mdmPreview.primaryGroupPresent}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <span className="text-slate-600 font-semibold block">
                    {isOr ? 'ଉଚ୍ଚ ପ୍ରା. (VI–X)' : 'Upper Pry (VI–X)'}
                  </span>
                  <span className="text-xl font-extrabold text-slate-950 font-mono-tabular">
                    {mdmPreview.upperPrimaryGroupPresent}
                  </span>
                </div>
              </div>

              {/* Live Calculated Ration & Cost Rows */}
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs sm:text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-slate-600 font-medium">
                    {isOr ? 'ଆଜିର ମେନୁ' : "Today's Menu"}
                  </span>
                  <span className="font-bold text-emerald-900 text-right">
                    {isOr ? mdmPreview.menuLabelOr : mdmPreview.menuLabelEn}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-slate-600 font-medium">
                    {isOr ? 'ଚାଉଳ (Rice)' : 'Rice Required'}
                  </span>
                  <span className="font-extrabold font-mono-tabular text-slate-950">
                    {mdmPreview.riceKg.toFixed(3)} kg
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-slate-600 font-medium">
                    {isOr ? 'ଡାଲି / ସୋୟାବଡ଼ି' : 'Pulses (Dal / Soyabadi)'}
                  </span>
                  <span className="font-extrabold font-mono-tabular text-slate-950">
                    {mdmPreview.pulsesKg.toFixed(3)} kg
                  </span>
                </div>
                {mdmPreview.eggsCount > 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-slate-600 font-medium">
                      {isOr ? 'ଅଣ୍ଡା (Eggs)' : 'Eggs Required'}
                    </span>
                    <span className="font-extrabold font-mono-tabular text-slate-950">
                      {mdmPreview.eggsCount} pcs
                    </span>
                  </div>
                )}
                {mdmPreview.laddooCount > 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-slate-600 font-medium">
                      {isOr ? 'ମାଣ୍ଡିଆ ଲଡ଼ୁ' : 'Millet Laddoos'}
                    </span>
                    <span className="font-extrabold font-mono-tabular text-slate-950">
                      {mdmPreview.laddooCount} pcs
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-slate-600 font-medium">
                    {isOr ? 'ତେଲ ଓ ପନିପରିବା' : 'Oil & Vegetables'}
                  </span>
                  <span className="font-bold font-mono-tabular text-slate-900">
                    {mdmPreview.oilLitre.toFixed(3)} L · {mdmPreview.vegKg.toFixed(3)} kg
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-3 bg-emerald-50/80">
                  <span className="font-bold text-emerald-950">
                    {isOr ? 'ମୋଟ ରୋଷେଇ ଖର୍ଚ୍ଚ' : 'Total Cooking Cost'}
                  </span>
                  <span className="text-lg font-extrabold font-mono-tabular text-emerald-900">
                    ₹{mdmPreview.totalCookingCost.toFixed(2)}
                  </span>
                </div>
              </div>

              {mdmPreview.isSunday && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {isOr
                    ? 'ସୂଚନା: ଆଜି ରବିବାର ହୋଇଥିବାରୁ ମାନକ ହିସାବ ଦେଖାଯାଉଛି; କାର୍ଯ୍ୟଦିବସ (ସୋମ–ଶନି) ରେ MDM ଟ୍ୟାବ୍ ୨ ସ୍ୱୟଂ-ଗଣନା କରେ।'
                    : 'Note: Showing standard per-student preview on Sunday; Mon–Sat counts auto-populate MDM Tab 2 directly.'}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2">
              {onOpenMdmToday && (
                <button
                  type="button"
                  onClick={onOpenMdmToday}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-3 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>
                    {isOr
                      ? 'MDM ଟ୍ୟାବ୍ ୨ (ଆଜିର ଉପସ୍ଥାନ) ଖୋଲନ୍ତୁ'
                      : 'View Live in MDM Tab 2 (ଆଜିର ଉପସ୍ଥାନ)'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleResetTodayDemo}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isOr ? 'ଆଜିର ଡେମୋ ଉପସ୍ଥାନ ରିସେଟ୍ କରନ୍ତୁ' : "Reset Today's Demo Attendance"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: STUDENT FACE REGISTRY (DEMO SETUP — MAX 10 STUDENTS)       */}
      {/* ================================================================== */}
      {subView === 'registry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* REGISTRATION FORM */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-950">
                  {isOr ? 'ନୂଆ ଛାତ୍ର ଫେସ୍ ପଞ୍ଜୀକରଣ' : 'Register Demo Student Face'}
                </h3>
                <span className="text-xs font-mono-tabular font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {students.length} / {MAX_DEMO_STUDENTS}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {isOr
                  ? 'ଛାତ୍ରଙ୍କ ନାମ, ରୋଲ୍ ଓ ଶ୍ରେଣୀ ଲେଖି ସ୍ପଷ୍ଟ ଫଟୋ ନିଅନ୍ତୁ — ଫେସ୍ ଏମ୍ବେଡିଂ ଅଫଲାଇନ୍‌ରେ ସଂରକ୍ଷିତ ହେବ।'
                  : 'Enter details and capture or upload a clear face photo. 128-d face embeddings are stored locally for 100% offline matching.'}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଛାତ୍ରଙ୍କ ନାମ *' : 'Student Name *'}
                </label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder={isOr ? 'ଉଦା: ଆରବ୍ ପଣ୍ଡା' : 'e.g., Aarav Panda'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ରୋଲ୍ ନମ୍ବର *' : 'Roll No *'}
                  </label>
                  <input
                    type="text"
                    value={regRoll}
                    onChange={(e) => setRegRoll(e.target.value)}
                    placeholder="01"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଶ୍ରେଣୀ (Class) *' : 'Class *'}
                  </label>
                  <select
                    value={regClass}
                    onChange={(e) => setRegClass(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {SMART_GATE_CLASSES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isOr ? `${c.labelOr} (${c.value})` : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between">
                <span>{isOr ? 'MDM ବିଭାଗ:' : 'Mapped MDM Section:'}</span>
                <span className="font-bold text-emerald-800">
                  {getSectionLabel(classNameToMdmSection(regClass), isOr)}
                </span>
              </div>

              {/* INLINE CAMERA CAPTURE PREVIEW */}
              {regCameraOpen && (
                <div className="space-y-2.5">
                  <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-[4/3]">
                    <video
                      ref={regVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-40 h-48 rounded-full border-2 border-dashed border-emerald-400/90" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={regBusy}
                      onClick={handleRegCaptureFromCamera}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      {regBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {regBusy
                          ? isOr
                            ? 'ଫେସ୍ ଏମ୍ବେଡିଂ ବାହାର ହେଉଛି...'
                            : 'Extracting Face...'
                          : isOr
                          ? 'ଫଟୋ କ୍ୟାପଚର୍ ଓ ପଞ୍ଜୀକରଣ'
                          : 'Capture & Register Face'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={stopRegCamera}
                      className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {/* CAPTURE / UPLOAD ACTION BUTTONS */}
              {!regCameraOpen && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={regBusy || students.length >= MAX_DEMO_STUDENTS || modelStatus === 'loading'}
                    onClick={() => void startRegCamera()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-3.5 py-3 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isOr ? 'କ୍ୟାମେରାରୁ ଫଟୋ' : 'Capture Camera'}</span>
                  </button>

                  <input
                    ref={regFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleRegUploadFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={regBusy || students.length >= MAX_DEMO_STUDENTS || modelStatus === 'loading'}
                    onClick={() => regFileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-950 px-3.5 py-3 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    {regBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4" />
                    )}
                    <span>{isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Face Photo'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* REGISTERED DEMO STUDENTS GRID */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-700" />
                  <span>
                    {isOr ? 'ପଞ୍ଜୀକୃତ ଛାତ୍ର ଫେସ୍ ତାଲିକା' : 'Registered Student Face Registry'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ସମସ୍ତ ଫେସ୍ ଡେସ୍କ୍ରିପ୍ଟର୍ localStorage ଓ IndexedDB ରେ ଅଫଲାଇନ୍ ସଂରକ୍ଷିତ।'
                    : 'All 128-d face embeddings are persisted locally in localStorage & IndexedDB.'}
                </p>
              </div>
              {students.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubView('scanner')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <ScanFace className="w-4 h-4" />
                  <span>{isOr ? 'ଗେଟ୍ ସ୍କାନ୍ ଆରମ୍ଭ' : 'Go to Live Gate Scanner'}</span>
                </button>
              )}
            </div>

            {students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center space-y-2">
                <UserPlus className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଛାତ୍ର ପଞ୍ଜୀକୃତ ହୋଇନାହାନ୍ତି' : 'No students registered yet'}
                </p>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ବାମ ପାଖ ଫର୍ମ ବ୍ୟବହାର କରି ସର୍ବାଧିକ ୧୦ ଜଣ ଡେମୋ ଛାତ୍ରଙ୍କୁ ଯୋଡ଼ନ୍ତୁ।'
                    : 'Use the form on the left to register up to 10 demo students.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {students.map((student) => {
                  const checkIn = checkedInMap.get(student.id);
                  return (
                    <div
                      key={student.id}
                      className={`rounded-xl border p-3 flex items-center gap-3 transition-colors ${
                        checkIn
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <img
                        src={student.photoDataUrl}
                        alt={student.name}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-extrabold text-slate-950 truncate">
                          {student.name}
                        </p>
                        <p className="text-xs text-slate-600 font-medium truncate">
                          {isOr ? 'ରୋଲ୍' : 'Roll'} {student.rollNo} · {student.className}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {getSectionLabel(student.section, isOr)}
                          </span>
                          {checkIn ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              ✓ {checkIn.timestampLabel}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {isOr ? 'ଅପେକ୍ଷାରତ' : 'Not yet scanned'}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteStudent(student.id)}
                        aria-label={`Remove ${student.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 3: TODAY'S VERIFIED ATTENDANCE LOG & MDM BREAKDOWN            */}
      {/* ================================================================== */}
      {subView === 'log' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                {isOr
                  ? `ଆଜିର ଯାଞ୍ଚ ଉପସ୍ଥାନ ତାଲିକା (${getTodayLocalIso()})`
                  : `Today's Verified Gate Attendance Log (${getTodayLocalIso()})`}
              </h3>
              <p className="text-xs text-slate-600">
                {isOr
                  ? 'ପ୍ରତ୍ୟେକ ଛାତ୍ର ଦିନକୁ କେବଳ ଥରେ ପଞ୍ଜୀକୃତ ହୁଅନ୍ତି (ଡୁପ୍ଲିକେଟ୍ ସୁରକ୍ଷା ସକ୍ରିୟ)।'
                  : 'Duplicate check-ins are automatically blocked per day; live totals sync directly into MDM Tab 2.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenMdmToday && (
                <button
                  type="button"
                  onClick={onOpenMdmToday}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  <span>{isOr ? 'MDM ଟ୍ୟାବ୍ ୨ ଦେଖନ୍ତୁ' : 'Open MDM Tab 2'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleResetTodayDemo}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଆଜିର ଡେମୋ ରିସେଟ୍' : "Reset Today's Demo"}</span>
              </button>
            </div>
          </div>

          {todayCheckIns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center space-y-2">
              <ClipboardList className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                {isOr
                  ? 'ଆଜି ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଛାତ୍ର ଗେଟ୍ ସ୍କାନ୍ କରିନାହାନ୍ତି'
                  : 'No students checked in today yet'}
              </p>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଲାଇଭ୍ ଗେଟ୍ କ୍ୟାମେରା କିମ୍ବା ଗ୍ରୁପ୍ ଫଟୋ ସ୍କାନ୍ କରି ଉପସ୍ଥାନ ଆରମ୍ଭ କରନ୍ତୁ।'
                  : 'Use the Live Gate Camera or Upload Group Photo scanner to record verified check-ins.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-left">
                    <th className="p-3">{isOr ? 'ଛାତ୍ର' : 'Student'}</th>
                    <th className="p-3">{isOr ? 'ରୋଲ୍ ଓ ଶ୍ରେଣୀ' : 'Roll & Class'}</th>
                    <th className="p-3">{isOr ? 'MDM ବିଭାଗ' : 'MDM Section'}</th>
                    <th className="p-3">{isOr ? 'ସମୟ' : 'Check-In Time'}</th>
                    <th className="p-3">{isOr ? 'ମାଧ୍ୟମ' : 'Source'}</th>
                    <th className="p-3 text-right">{isOr ? 'ସଠିକତା' : 'Match'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {todayCheckIns.map((rec) => (
                    <tr key={rec.studentId} className="bg-white hover:bg-slate-50">
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={rec.photoDataUrl}
                            alt={rec.name}
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                          <span className="font-bold text-slate-950">{rec.name}</span>
                        </div>
                      </td>
                      <td className="p-3 font-medium text-slate-700">
                        {isOr ? 'ରୋଲ୍' : 'Roll'} {rec.rollNo} · {rec.className}
                      </td>
                      <td className="p-3">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {getSectionLabel(rec.section, isOr)}
                        </span>
                      </td>
                      <td className="p-3 font-mono-tabular font-semibold text-slate-900">
                        {rec.timestampLabel}
                      </td>
                      <td className="p-3 text-slate-600">
                        {rec.source === 'camera'
                          ? isOr
                            ? 'ଲାଇଭ୍ ଗେଟ୍ କ୍ୟାମେରା'
                            : 'Live Gate Camera'
                          : isOr
                          ? 'ଗ୍ରୁପ୍ ଫଟୋ ସ୍କାନ୍'
                          : 'Group Photo Scan'}
                      </td>
                      <td className="p-3 text-right font-mono-tabular font-bold text-emerald-700">
                        {rec.confidence}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subView === 'absentee' && (
        <AbsenteeActionRouterPanel
          lang={lang}
          faceStudents={students}
          todayCheckIns={todayCheckIns}
        />
      )}
        </>
      )}
    </div>
  );
}
