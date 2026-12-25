import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  AlertCircle,
  Sparkles,
  UserCheck,
  Download,
  Upload,
  AlertTriangle,
  Check,
  X,
  Save,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText, stopSpeaking } from '../utils/speech';
import {
  GEMINI_FACE_CONFIDENCE_THRESHOLD,
  MAX_REGISTERED_STUDENTS,
  SMART_GATE_CLASSES,
  areSmartGateModelsLoaded,
  bulkImportStudentsToIdb,
  classNameToMdmSection,
  deleteStudentPermanentFromIdb,
  detectAndCropFacesForAi,
  detectAndMatchFaces,
  drawSmartGateOverlay,
  exportStudentRosterJson,
  extractSingleFaceDescriptor,
  formatTimeLabel,
  getSectionLabel,
  getTodayLocalIso,
  hydrateSmartGateFromIdb,
  loadImageFileToCanvas,
  loadRegisteredStudents,
  loadSmartGateModels,
  loadTodayCheckIns,
  matchCroppedFacesOffline,
  matchCroppedFacesWithGemini,
  parseImportedStudentRosterJson,
  saveStudentPermanentToIdb,
  saveTodayCheckIns,
  syncSmartGateAttendanceToMdm,
  type CroppedFaceCandidate,
  type FrameQualityReport,
  type SmartGateCheckInRecord,
  type SmartGateDetectedFace,
  type SmartGateStudent,
} from '../utils/smartGateEngine';
import { SmartAttendance } from './SmartAttendance';
import { LongAbsenteeTracker } from '../components/attendance/LongAbsenteeTracker';
import {
  compressDataUrlToFile,
  compressImageFile,
  uploadRegistrationImageMultipart,
  validateBoundImagePayload,
  type CompressedUploadImage,
} from '../utils/imageCompression';

export type UnifiedAttendanceMode = 'gate' | 'manual';

interface SmartGateAttendanceProps {
  lang: Language;
  initialMode?: UnifiedAttendanceMode;
  onOpenMdmToday?: () => void;
  onOpenAnalytics?: () => void;
  onOpenParentAlerts?: (studentId?: string) => void;
}

type GateSubView = 'scanner' | 'registry' | 'log';

export function SmartGateAttendance({
  lang,
  onOpenMdmToday,
  onOpenAnalytics,
  onOpenParentAlerts,
}: SmartGateAttendanceProps) {
  const isOr = lang === 'or';

  // Streamlined strictly to Manual Present/Absent Roll Call synced directly with MDM
  const [attendanceMode] = useState<UnifiedAttendanceMode>('manual');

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

  // Selected Class Filter for High-Accuracy AI Matching
  const [selectedScanClass, setSelectedScanClass] = useState<string>('ALL');

  // High-Accuracy Gemini 2.5 Flash Scan + Review & Manual Override state
  const [groupScanning, setGroupScanning] = useState(false);
  const [scanStatusText, setScanStatusText] = useState<string | null>(null);
  const [qualityWarning, setQualityWarning] = useState<{
    report: FrameQualityReport;
    pendingCanvas: HTMLCanvasElement;
    pendingCrops: CroppedFaceCandidate[];
  } | null>(null);
  const [aiScanReview, setAiScanReview] = useState<{
    scannedClass: string;
    engineLabel: string;
    totalFaces: number;
    matchedCount: number;
    unmatchedCount: number;
    avgConfidence: number;
    matchedRollNumbers: string[];
    detectedFaces: SmartGateDetectedFace[];
    draftPresentByStudentId: Record<string, boolean>;
    aiConfidenceByStudentId: Record<string, number>;
    savedToMdm: boolean;
  } | null>(null);
  const groupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const groupInputRef = useRef<HTMLInputElement | null>(null);
  const importRosterInputRef = useRef<HTMLInputElement | null>(null);

  // Manual Delete Confirmation Modal state (never auto-deletes!)
  const [pendingDeleteStudent, setPendingDeleteStudent] = useState<SmartGateStudent | null>(null);
  const [deletingStudentBusy, setDeletingStudentBusy] = useState(false);

  // Registry form state
  const [regName, setRegName] = useState('');
  const [regRoll, setRegRoll] = useState('');
  const [regClass, setRegClass] = useState('Class 5');
  const [regSection, setRegSection] = useState('A');
  const [regParentPhone, setRegParentPhone] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regCompressingPhoto, setRegCompressingPhoto] = useState(false);
  const [regStagedPhoto, setRegStagedPhoto] = useState<
    (CompressedUploadImage & { source: 'upload' | 'camera' }) | null
  >(null);
  const [regPhotoError, setRegPhotoError] = useState<string | null>(null);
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
      setStudents(s);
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

  // Distinct registered classes for the Class Filter dropdown
  const availableScanClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) set.add(s.className);
    return SMART_GATE_CLASSES.filter((c) => set.has(c.value));
  }, [students]);

  // Registered students scoped to the selected class for high-accuracy comparison
  const scopedClassStudents = useMemo(() => {
    if (selectedScanClass === 'ALL') return students;
    return students.filter((s) => s.className === selectedScanClass);
  }, [selectedScanClass, students]);

  // Reset scan class selector if the previously chosen class has no registered students left
  useEffect(() => {
    if (
      selectedScanClass !== 'ALL' &&
      !students.some((s) => s.className === selectedScanClass)
    ) {
      setSelectedScanClass('ALL');
    }
  }, [selectedScanClass, students]);

  // Brief Odia spoken confirmation
  const announceOdiaCheckIn = useCallback((newlyMarked: SmartGateCheckInRecord[]) => {
    if (!voiceEnabledRef.current || newlyMarked.length === 0) return;
    const now = Date.now();
    if (now - lastSpokenAtRef.current < 1600) return;
    lastSpokenAtRef.current = now;

    if (newlyMarked.length === 1) {
      const s = newlyMarked[0];
      void speakText(`${s.name}, ଆପଣଙ୍କ ଉପସ୍ଥାନ ପଞ୍ଜୀକୃତ ହେଲା।`, 'or', { engine: 'system' });
    } else {
      void speakText(`${newlyMarked.length} ଜଣ ଛାତ୍ରଙ୍କ ଉପସ୍ଥାନ ପଞ୍ଜୀକୃତ ହେଲା।`, 'or', {
        engine: 'system',
      });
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
      setQualityWarning(null);

      if (studentsRef.current.length === 0) {
        setCameraError(
          isOr
            ? 'ପ୍ରଥମେ "ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି" ଟ୍ୟାବ୍‌ରେ ଅତି କମ୍‌ରେ ଜଣେ ଛାତ୍ରଙ୍କୁ ପଞ୍ଜୀକରଣ କରନ୍ତୁ।'
            : 'Please register at least 1 student in the Student Face Registry first.'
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
  /* HIGH-ACCURACY AI MULTI-FACE DETECTION, CROPPING & GEMINI 2.5 MATCHING    */
  /* ------------------------------------------------------------------------ */

  const executeAiFaceMatchingOnCrops = useCallback(
    async (
      frameCanvas: HTMLCanvasElement,
      crops: CroppedFaceCandidate[],
      targetStudents: SmartGateStudent[],
      targetClassLabel: string
    ) => {
      setGroupScanning(true);
      setQualityWarning(null);
      setFeedback(null);

      try {
        const currentMap = new Map<string, SmartGateCheckInRecord>();
        for (const r of todayCheckInsRef.current) {
          currentMap.set(r.studentId, r);
        }

        let detectedFaces: SmartGateDetectedFace[] = [];
        let matchedRollNumbers: string[] = [];
        let avgConfidence = 0;
        let unmatchedCount = crops.length;
        let engineLabel = 'Gemini 2.5 Flash Geometry (≥80%)';

        if (crops.length > 0) {
          setScanStatusText(
            isOr
              ? `${crops.length} ଟି କ୍ରପ୍ ହୋଇଥିବା ମୁହଁକୁ Gemini 2.5 Flash ରେ ଯାଞ୍ଚ କରାଯାଉଛି...`
              : `Comparing ${crops.length} cropped face(s) against ${targetStudents.length} registered student(s) with Gemini 2.5 Flash...`
          );

          try {
            const { apiResult, detectedFaces: aiFaces } = await matchCroppedFacesWithGemini({
              className: targetClassLabel,
              crops,
              referenceStudents: targetStudents,
              alreadyCheckedInMap: currentMap,
            });
            detectedFaces = aiFaces;
            matchedRollNumbers = apiResult.matchedRollNumbers || [];
            avgConfidence = Math.round((apiResult.confidenceScore || 0) * 100);
            unmatchedCount = apiResult.unmatchedCount;
            engineLabel = `${apiResult.model} · ≥${Math.round(apiResult.threshold * 100)}%`;
          } catch (aiErr) {
            // Graceful offline fallback if network/Gemini is unavailable
            console.warn('[FaceScan] Falling back to offline 128-d matcher:', aiErr);
            detectedFaces = matchCroppedFacesOffline(crops, targetStudents, currentMap);
            const matchedOffline = detectedFaces.filter((f) => f.matchedStudent);
            matchedRollNumbers = matchedOffline
              .map((f) => f.matchedStudent?.rollNo || '')
              .filter(Boolean);
            avgConfidence =
              matchedOffline.length > 0
                ? Math.round(
                    matchedOffline.reduce((sum, f) => sum + f.confidence, 0) /
                      matchedOffline.length
                  )
                : 0;
            unmatchedCount = detectedFaces.length - matchedOffline.length;
            engineLabel = isOr
              ? 'ଅଫଲାଇନ୍ 128-d ମ୍ୟାଚର୍ (≥80%)'
              : 'Offline 128-d Fallback (≥80%)';
          }
        }

        // Draw preview image + green (matched >=80%) / yellow (unrecognized) bounding boxes
        const displayCanvas = groupCanvasRef.current;
        if (displayCanvas) {
          displayCanvas.width = frameCanvas.width;
          displayCanvas.height = frameCanvas.height;
          const ctx = displayCanvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(frameCanvas, 0, 0);
            const overlayTemp = document.createElement('canvas');
            overlayTemp.width = frameCanvas.width;
            overlayTemp.height = frameCanvas.height;
            drawSmartGateOverlay(overlayTemp, detectedFaces, { mirror: false, isOr });
            ctx.drawImage(overlayTemp, 0, 0);
          }
        }

        // Build editable review draft (teacher can tap any student to toggle Present / Absent)
        const matchedIds = new Set<string>();
        const aiConfidenceByStudentId: Record<string, number> = {};
        for (const f of detectedFaces) {
          if (f.matchedStudent) {
            matchedIds.add(f.matchedStudent.id);
            aiConfidenceByStudentId[f.matchedStudent.id] = f.confidence;
          }
        }

        const draftPresentByStudentId: Record<string, boolean> = {};
        for (const stu of targetStudents) {
          // Pre-check AI matched (>=80%) OR already marked Present today
          draftPresentByStudentId[stu.id] = matchedIds.has(stu.id) || currentMap.has(stu.id);
        }

        setAiScanReview({
          scannedClass: targetClassLabel,
          engineLabel,
          totalFaces: detectedFaces.length,
          matchedCount: matchedIds.size,
          unmatchedCount,
          avgConfidence,
          matchedRollNumbers,
          detectedFaces,
          draftPresentByStudentId,
          aiConfidenceByStudentId,
          savedToMdm: false,
        });

        if (detectedFaces.length === 0) {
          setFeedback({
            type: 'info',
            message: isOr
              ? 'ଫଟୋରେ କୌଣସି ସ୍ପଷ୍ଟ ମୁହଁ ଚିହ୍ନଟ ହେଲା ନାହିଁ। ଆପଣ ତଳେ ଅନଲାଇନ୍ ଛାତ୍ର ଉପସ୍ଥାନ ଚୟନ କରିପାରିବେ କିମ୍ବା ଭଲ ଆଲୋକରେ ପୁଣି ଫଟୋ ନିଅନ୍ତୁ।'
              : 'No clear faces were detected in this photo. You can retake in better light or toggle students manually below.',
          });
        } else {
          setFeedback({
            type: 'success',
            message: isOr
              ? `${detectedFaces.length} ଟି ମୁହଁରୁ ${matchedIds.size} ଜଣ ଛାତ୍ର ≥80% ସଠିକତା ସହ ମେଳ ଖାଇଲେ। ତଳେ ଯାଞ୍ଚ କରି "Save Attendance" କ୍ଲିକ୍ କରନ୍ତୁ।`
              : `Detected ${detectedFaces.length} face(s): ${matchedIds.size} verified at ≥80% confidence, ${unmatchedCount} unrecognized. Review below and click "Save Attendance".`,
          });
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'AI ଫେସ୍ ମ୍ୟାଚିଂ ବିଫଳ ହେଲା।'
              : 'AI face matching failed.',
        });
      } finally {
        setScanStatusText(null);
        setGroupScanning(false);
      }
    },
    [isOr]
  );

  const runClassroomPreScanAndMatch = useCallback(
    async (source: HTMLVideoElement | HTMLCanvasElement, skipQualityGate = false) => {
      const targetStudents =
        selectedScanClass === 'ALL'
          ? studentsRef.current
          : studentsRef.current.filter((s) => s.className === selectedScanClass);
      const targetClassLabel =
        selectedScanClass === 'ALL' ? 'All Classes' : selectedScanClass;

      if (targetStudents.length === 0) {
        setFeedback({
          type: 'error',
          message: isOr
            ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ପଞ୍ଜୀକୃତ ଛାତ୍ର ନାହାନ୍ତି। ପ୍ରଥମେ "ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି" ରେ ଛାତ୍ର ଯୋଡ଼ନ୍ତୁ।'
            : `No registered students found in ${targetClassLabel}. Register students in the Student Face Registry first.`,
        });
        return;
      }

      setCameraError(null);
      setGroupScanning(true);
      setQualityWarning(null);
      setFeedback(null);
      setScanStatusText(
        isOr
          ? 'ଫଟୋର ଆଲୋକ, ସ୍ପଷ୍ଟତା ଯାଞ୍ଚ ଏବଂ ପ୍ରତ୍ୟେକ ମୁହଁ କ୍ରପ୍ କରାଯାଉଛି...'
          : 'Checking lighting & sharpness and cropping all visible faces...'
      );

      try {
        const preScan = await detectAndCropFacesForAi(source);
        stopGateCamera();

        // Draw immediate preview onto canvas even if quality warning triggers
        const displayCanvas = groupCanvasRef.current;
        if (displayCanvas) {
          displayCanvas.width = preScan.frameCanvas.width;
          displayCanvas.height = preScan.frameCanvas.height;
          const ctx = displayCanvas.getContext('2d');
          ctx?.drawImage(preScan.frameCanvas, 0, 0);
        }

        if (!skipQualityGate && !preScan.quality.ok) {
          setQualityWarning({
            report: preScan.quality,
            pendingCanvas: preScan.frameCanvas,
            pendingCrops: preScan.crops,
          });
          setScanStatusText(null);
          setGroupScanning(false);
          return;
        }

        await executeAiFaceMatchingOnCrops(
          preScan.frameCanvas,
          preScan.crops,
          targetStudents,
          targetClassLabel
        );
      } catch (err) {
        setScanStatusText(null);
        setGroupScanning(false);
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'ଫଟୋ ସ୍କାନ୍ ବିଫଳ ହେଲା।'
              : 'Failed to scan classroom photo.',
        });
      }
    },
    [executeAiFaceMatchingOnCrops, isOr, selectedScanClass, stopGateCamera]
  );

  const handleCaptureLiveCameraForAiScan = useCallback(async () => {
    const video = gateVideoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setFeedback({
        type: 'error',
        message: isOr
          ? 'କ୍ୟାମେରା ଫ୍ରେମ୍ ପ୍ରସ୍ତୁତ ନାହିଁ। ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ।'
          : 'Live camera frame is not ready yet. Please wait a moment and try again.',
      });
      return;
    }
    await runClassroomPreScanAndMatch(video, false);
  }, [isOr, runClassroomPreScanAndMatch]);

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
            : 'Register at least 1 student in the Student Face Registry before scanning a classroom photo.',
        });
        return;
      }

      setGroupScanning(true);
      setScanStatusText(
        isOr ? 'ଗ୍ରୁପ୍ ଫଟୋ ପ୍ରସ୍ତୁତ କରାଯାଉଛି...' : 'Preparing uploaded classroom photo...'
      );
      try {
        const compressedGroup = await compressImageFile(file, {
          maxWidth: 1280,
          maxHeight: 1280,
          quality: 0.86,
          maxBytes: 600 * 1024,
          fileNamePrefix: 'smartgate_group',
        });
        const offscreenCanvas = await loadImageFileToCanvas(compressedGroup.file, 1280);
        await runClassroomPreScanAndMatch(offscreenCanvas, false);
      } catch (err) {
        setScanStatusText(null);
        setGroupScanning(false);
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'ଗ୍ରୁପ୍ ଫଟୋ ପଢ଼ିପାରିଲା ନାହିଁ।'
              : 'Could not read uploaded classroom photo.',
        });
      }
    },
    [isOr, runClassroomPreScanAndMatch]
  );

  const handleToggleStudentReviewAttendance = useCallback((studentId: string) => {
    setAiScanReview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        savedToMdm: false,
        draftPresentByStudentId: {
          ...prev.draftPresentByStudentId,
          [studentId]: !prev.draftPresentByStudentId[studentId],
        },
      };
    });
  }, []);

  const handleSaveReviewedAttendanceAndUpdateMdm = useCallback(() => {
    if (!aiScanReview) return;

    const todayIso = getTodayLocalIso();
    const now = new Date();
    const timestampLabel = formatTimeLabel(now);
    const checkedInAt = now.toISOString();

    const scopedIds = new Set(Object.keys(aiScanReview.draftPresentByStudentId));
    // Keep check-ins for students OUTSIDE the scanned class untouched
    const preservedOtherClass = todayCheckInsRef.current.filter(
      (r) => !scopedIds.has(r.studentId)
    );
    const existingById = new Map<string, SmartGateCheckInRecord>();
    for (const r of todayCheckInsRef.current) {
      existingById.set(r.studentId, r);
    }

    const updatedScopedRecords: SmartGateCheckInRecord[] = [];
    const newlyAddedForVoice: SmartGateCheckInRecord[] = [];

    for (const stu of studentsRef.current) {
      if (!scopedIds.has(stu.id)) continue;
      if (!aiScanReview.draftPresentByStudentId[stu.id]) continue;

      const existing = existingById.get(stu.id);
      if (existing) {
        updatedScopedRecords.push(existing);
      } else {
        const aiConf = aiScanReview.aiConfidenceByStudentId[stu.id];
        const rec: SmartGateCheckInRecord = {
          studentId: stu.id,
          name: stu.name,
          rollNo: stu.rollNo,
          className: stu.className,
          section: stu.section,
          photoDataUrl: stu.photoDataUrl,
          dateIso: todayIso,
          checkedInAt,
          timestampLabel,
          confidence: aiConf || 100,
          source: aiConf ? 'gemini_vision' : 'manual_override',
        };
        updatedScopedRecords.push(rec);
        newlyAddedForVoice.push(rec);
      }
    }

    const finalTodayList = [...updatedScopedRecords, ...preservedOtherClass];
    todayCheckInsRef.current = finalTodayList;
    setTodayCheckIns(finalTodayList);
    saveTodayCheckIns(finalTodayList, todayIso);
    syncSmartGateAttendanceToMdm(finalTodayList, {
      dateIso: todayIso,
      markActive: finalTodayList.length > 0,
    });

    if (newlyAddedForVoice.length > 0) {
      setLastCheckInBanner(newlyAddedForVoice[0]);
      announceOdiaCheckIn(newlyAddedForVoice);
    }

    setAiScanReview((prev) => (prev ? { ...prev, savedToMdm: true } : prev));
    setFeedback({
      type: 'success',
      message: isOr
        ? `ଉପସ୍ଥାନ ସଂରକ୍ଷିତ ହେଲା (${updatedScopedRecords.length} ଜଣ ଉପସ୍ଥିତ)!`
        : `Attendance saved (${updatedScopedRecords.length} Present in ${aiScanReview.scannedClass}).`,
    });
  }, [aiScanReview, announceOdiaCheckIn, isOr]);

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

  const handleRegCaptureFromCamera = useCallback(async () => {
    const video = regVideoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

    setRegCompressingPhoto(true);
    setRegPhotoError(null);
    setFeedback(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not capture frame from camera.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const rawDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const compressed = await compressDataUrlToFile(rawDataUrl, {
        maxWidth: 960,
        maxHeight: 960,
        quality: 0.82,
        maxBytes: 240 * 1024,
        fileName: `student_cam_${Date.now()}.jpg`,
      });
      setRegStagedPhoto({ ...compressed, source: 'camera' });
      stopRegCamera();
    } catch {
      setRegPhotoError(
        isOr
          ? 'କ୍ୟାମେରା ଫଟୋ ପ୍ରକ୍ରିୟାକରଣ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Could not process camera capture. Please try again or upload a photo.'
      );
    } finally {
      setRegCompressingPhoto(false);
    }
  }, [isOr, stopRegCamera]);

  const handleRegUploadFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      setRegCompressingPhoto(true);
      setRegPhotoError(null);
      setFeedback(null);
      try {
        const compressed = await compressImageFile(file, {
          maxWidth: 960,
          maxHeight: 960,
          quality: 0.82,
          maxBytes: 240 * 1024,
          fileNamePrefix: 'student_face',
        });
        setRegStagedPhoto({ ...compressed, source: 'upload' });
        stopRegCamera();
      } catch (err) {
        setRegPhotoError(
          err instanceof Error
            ? err.message
            : isOr
            ? 'ଫଟୋ ଫାଇଲ୍ ପଢ଼ିପାରିଲା ନାହିଁ। ଦୟାକରି ଅନ୍ୟ ଏକ ସ୍ପଷ୍ଟ ଛବି ବାଛନ୍ତୁ।'
            : 'Could not read or compress the selected photo. Please try another image.'
        );
      } finally {
        setRegCompressingPhoto(false);
      }
    },
    [isOr, stopRegCamera]
  );

  const handleRegisterStudentSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedName = regName.trim();
      const trimmedRoll = regRoll.trim();

      if (regCompressingPhoto) {
        setFeedback({
          type: 'info',
          message: isOr
            ? 'ଫଟୋ କମ୍ପ୍ରେସ୍ ହେଉଛି, ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ...'
            : 'Please wait while the selected photo finishes compressing.',
        });
        return;
      }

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
      if (students.length >= MAX_REGISTERED_STUDENTS) {
        setFeedback({
          type: 'error',
          message: isOr
            ? `ସର୍ବାଧିକ ${MAX_REGISTERED_STUDENTS} ଜଣ ଛାତ୍ର ପଞ୍ଜୀକରଣ ହୋଇସାରିଛନ୍ତି।`
            : `Maximum ${MAX_REGISTERED_STUDENTS} registered students reached. Remove a student to add another.`,
        });
        return;
      }

      const imageValidation = validateBoundImagePayload(
        {
          file: regStagedPhoto?.file,
          dataUrl: regStagedPhoto?.dataUrl,
        },
        { required: true }
      );
      if (!imageValidation.valid || !regStagedPhoto) {
        const errText = isOr
          ? 'ଦାଖଲ କରିବା ପୂର୍ବରୁ ଦୟାକରି ଛାତ୍ରଙ୍କ ସ୍ପଷ୍ଟ ଫଟୋ ଅପଲୋଡ୍ କିମ୍ବା କ୍ୟାପଚର୍ କରନ୍ତୁ।'
          : imageValidation.error || 'Please capture or upload a clear student face photo before registering.';
        setRegPhotoError(errText);
        setFeedback({ type: 'error', message: errText });
        return;
      }

      setRegBusy(true);
      setRegPhotoError(null);
      setFeedback(null);
      try {
        const [canvas, multipartUpload] = await Promise.all([
          loadImageFileToCanvas(regStagedPhoto.file, 960),
          uploadRegistrationImageMultipart(regStagedPhoto.file, {
            context: 'student_registration',
            fieldName: 'photo',
          }),
        ]);

        // Extract tight cropped face + 128-d descriptor when offline models are available;
        // still allow permanent registration with the compressed photo if offline CDN is unavailable.
        let extracted: { descriptor: number[]; photoDataUrl: string } | null = null;
        try {
          if (!areSmartGateModelsLoaded()) {
            setModelStatus('loading');
            await loadSmartGateModels();
            setModelStatus('ready');
          }
          extracted = await extractSingleFaceDescriptor(canvas);
        } catch {
          extracted = null;
        }

        const boundPhotoDataUrl = extracted?.photoDataUrl || regStagedPhoto.dataUrl;
        const payloadCheck = validateBoundImagePayload(
          {
            dataUrl: boundPhotoDataUrl,
            uploadedUrl: multipartUpload.ok ? multipartUpload.imageUrl : undefined,
          },
          { required: true }
        );
        if (!payloadCheck.valid) {
          throw new Error(payloadCheck.error || 'Student photo could not be bound to payload.');
        }

        const newStudent: SmartGateStudent = {
          id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          rollNo: trimmedRoll,
          className: regClass,
          classSection: regSection.trim().slice(0, 8) || undefined,
          section: classNameToMdmSection(regClass),
          photoDataUrl: boundPhotoDataUrl,
          uploadedPhotoUrl: multipartUpload.ok ? multipartUpload.imageUrl : undefined,
          descriptor: extracted?.descriptor || [],
          registeredAt: new Date().toISOString(),
          parentPhone: regParentPhone.replace(/[^\d+]/g, '').slice(0, 16) || undefined,
          permanent: true,
          excludeFromAutoCleanup: true,
        };

        await saveStudentPermanentToIdb(newStudent);
        const refreshed = await hydrateSmartGateFromIdb();
        setStudents(refreshed.students);
        setRegName('');
        setRegRoll('');
        setRegParentPhone('');
        setRegStagedPhoto(null);
        stopRegCamera();

        setFeedback({
          type: 'success',
          message: isOr
            ? `${newStudent.name} (ରୋଲ୍ ${newStudent.rollNo}, ${newStudent.className}${
                newStudent.classSection ? `-${newStudent.classSection}` : ''
              }) IndexedDB ରେ ସ୍ଥାୟୀ ଭାବେ ପଞ୍ଜୀକୃତ ହେଲା!`
            : `${newStudent.name} (Roll ${newStudent.rollNo}, ${newStudent.className}${
                newStudent.classSection ? `-${newStudent.classSection}` : ''
              }) permanently saved in IndexedDB (${regStagedPhoto.compressedKb} KB).`,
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
    [
      isOr,
      regClass,
      regCompressingPhoto,
      regName,
      regRoll,
      regSection,
      regStagedPhoto,
      stopRegCamera,
      students.length,
    ]
  );

  // Manual Delete Only: executed strictly AFTER teacher confirms the in-app confirmation modal
  const handleConfirmPermanentDelete = useCallback(async () => {
    if (!pendingDeleteStudent) return;
    setDeletingStudentBusy(true);
    try {
      const target = pendingDeleteStudent;
      const remaining = await deleteStudentPermanentFromIdb(target.id);
      setStudents(remaining);

      // Remove from today's check-ins if present and re-sync MDM
      const hadCheckIn = todayCheckInsRef.current.some((c) => c.studentId === target.id);
      if (hadCheckIn) {
        const nextCheckIns = todayCheckInsRef.current.filter((c) => c.studentId !== target.id);
        setTodayCheckIns(nextCheckIns);
        todayCheckInsRef.current = nextCheckIns;
        saveTodayCheckIns(nextCheckIns, getTodayLocalIso());
        syncSmartGateAttendanceToMdm(nextCheckIns, {
          dateIso: getTodayLocalIso(),
          markActive: nextCheckIns.length > 0,
        });
      }

      setPendingDeleteStudent(null);
      setFeedback({
        type: 'info',
        message: isOr
          ? `${target.name} (ରୋଲ୍ ${target.rollNo}) ଙ୍କ ଫେସ୍ ତଥ୍ୟ IndexedDB ରୁ ସ୍ଥାୟୀ ଭାବେ ହଟାଗଲା।`
          : `Permanently removed face data for ${target.name} (Roll ${target.rollNo}) from IndexedDB.`,
      });
    } finally {
      setDeletingStudentBusy(false);
    }
  }, [isOr, pendingDeleteStudent]);

  // Backup: Export all permanent registered student profiles + face images as JSON
  const handleExportStudentRoster = useCallback(() => {
    if (students.length === 0) {
      setFeedback({
        type: 'info',
        message: isOr
          ? 'ଏକ୍ସପୋର୍ଟ କରିବା ପାଇଁ କୌଣସି ପଞ୍ଜୀକୃତ ଛାତ୍ର ନାହାନ୍ତି।'
          : 'No registered students to export yet.',
      });
      return;
    }
    const jsonText = exportStudentRosterJson(students);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sahayata_student_face_roster_${getTodayLocalIso()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setFeedback({
      type: 'success',
      message: isOr
        ? `${students.length} ଜଣ ଛାତ୍ରଙ୍କ ଫେସ୍ ତାଲିକା (JSON) ବ୍ୟାକଅପ୍ ଡାଉନଲୋଡ୍ ହେଲା।`
        : `Exported ${students.length} registered student face profile(s) to JSON backup.`,
    });
  }, [isOr, students]);

  // Restore: Import JSON student roster backup and merge into permanent IndexedDB
  const handleImportStudentRoster = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const { students: parsedStudents, skipped } = parseImportedStudentRosterJson(text);
        const result = await bulkImportStudentsToIdb(parsedStudents);
        setStudents(result.students);
        setFeedback({
          type: 'success',
          message: isOr
            ? `ରୋଷ୍ଟର୍ ପୁନରୁଦ୍ଧାର ସଫଳ: ${result.added} ନୂଆ ଯୋଡ଼ାଗଲା, ${result.updated} ଅପଡେଟ୍ ହେଲା${
                skipped > 0 ? ` (${skipped} ଅମାନ୍ୟ)` : ''
              }।`
            : `Roster restored into permanent IndexedDB: ${result.added} added, ${result.updated} updated${
                skipped > 0 ? ` (${skipped} skipped)` : ''
              }.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : isOr
              ? 'JSON ରୋଷ୍ଟର୍ ଇମ୍ପୋର୍ଟ ବିଫଳ ହେଲା।'
              : 'Failed to import Student Roster JSON file.',
        });
      }
    },
    [isOr]
  );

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
      {/* CLEAN HEADER: MANUAL ATTENDANCE */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
            <UserCheck className="w-6 h-6 text-emerald-300 shrink-0" />
            <span>{isOr ? 'ଉପସ୍ଥାନ' : 'Attendance'}</span>
          </h2>

          {onOpenMdmToday && (
            <button
              type="button"
              onClick={onOpenMdmToday}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 text-xs font-extrabold cursor-pointer min-h-[40px] shrink-0"
            >
              <span>{isOr ? 'MDM ରାସନ' : 'View MDM'}</span>
            </button>
          )}
        </div>
      </section>

      {/* MODEL ERROR ALERT */}
      {attendanceMode === 'gate' && modelStatus === 'error' && (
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

      {/* MANUAL PRESENT/ABSENT ATTENDANCE — AUTO-SYNCED WITH MDM RATIONS */}
      <SmartAttendance
        lang={lang}
        embeddedMode="live"
        onOpenMdmToday={onOpenMdmToday}
        onOpenAnalytics={onOpenAnalytics}
        onOpenParentAlerts={onOpenParentAlerts}
      />

      {/* OPTION 1: FACE SCAN ATTENDANCE */}
      {attendanceMode === 'gate' && (
        <>
          {/* FACE SCAN SUB-VIEW NAVIGATION */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
            {[
              {
                id: 'scanner' as const,
                icon: Camera,
                label: isOr ? '୧. ଫେସ୍ ସ୍କାନର୍' : '1. Face Scanner',
                badge: cameraActive ? (isOr ? 'ଲାଇଭ୍' : 'LIVE') : null,
              },
              {
                id: 'registry' as const,
                icon: UserPlus,
                label: isOr ? '୨. ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି' : '2. Student Registry',
                badge: `${students.length}`,
              },
              {
                id: 'log' as const,
                icon: ClipboardList,
                label: isOr ? '୩. ଆଜିର ଉପସ୍ଥାନ ତାଲିକା' : "3. Today's Log",
                badge: `${todayCheckIns.length}`,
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

          {/* VIEW 1: LIVE CAMERA & GROUP PHOTO SCANNER */}
          {subView === 'scanner' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                    {isOr
                      ? 'ଲାଇଭ୍ କ୍ୟାମେରା ଓ ଗ୍ରୁପ୍ ଫଟୋ ସ୍କାନର୍'
                      : 'Live Camera & Group Photo Face Scanner'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      disabled={groupScanning}
                      onClick={() => void startGateCamera(facingMode)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[42px]"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{isOr ? 'ଲାଇଭ୍ କ୍ୟାମେରା ଅନ୍' : 'Start Live Camera'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={groupScanning}
                        onClick={() => void handleCaptureLiveCameraForAiScan()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-3.5 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[42px] shadow-sm"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          {isOr
                            ? 'କ୍ୟାପଚର୍ ଓ AI ସ୍କାନ୍'
                            : 'Capture & AI Match (≥80%)'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSwitchCamera}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2.5 text-xs font-bold cursor-pointer min-h-[42px]"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>{isOr ? 'ବଦଳାନ୍ତୁ' : 'Flip'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopGateCamera}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3 py-2.5 text-xs font-bold cursor-pointer min-h-[42px]"
                      >
                        <CameraOff className="w-4 h-4" />
                        <span>{isOr ? 'ବନ୍ଦ' : 'Stop'}</span>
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
                    disabled={groupScanning}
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

              {/* CLASS FILTER FOR HIGH-ACCURACY SCOPED COMPARISON */}
              {students.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="scan-class-select"
                      className="text-xs font-extrabold text-slate-700"
                    >
                      {isOr ? 'ସ୍କାନ୍ ପାଇଁ ଶ୍ରେଣୀ ବାଛନ୍ତୁ:' : 'Target Class for Matching:'}
                    </label>
                    <select
                      id="scan-class-select"
                      value={selectedScanClass}
                      onChange={(e) => setSelectedScanClass(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="ALL">
                        {isOr
                          ? `ସମସ୍ତ ଶ୍ରେଣୀ (${students.length} ଛାତ୍ର)`
                          : `All Registered Classes (${students.length} students)`}
                      </option>
                      {availableScanClasses.map((cls) => {
                        const count = students.filter((s) => s.className === cls.value).length;
                        return (
                          <option key={cls.value} value={cls.value}>
                            {isOr ? `${cls.labelOr} (${count})` : `${cls.labelEn} (${count} students)`}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-800">
                    {isOr
                      ? `${scopedClassStudents.length} ରେଫରେନ୍ସ ଫଟୋ · ≥${Math.round(
                          GEMINI_FACE_CONFIDENCE_THRESHOLD * 100
                        )}% ସୀମା`
                      : `${scopedClassStudents.length} reference portrait(s) · ≥${Math.round(
                          GEMINI_FACE_CONFIDENCE_THRESHOLD * 100
                        )}% geometry threshold`}
                  </span>
                </div>
              )}
            </div>

            {/* Empty registry helper */}
            {students.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-amber-950">
                    {isOr
                      ? 'କୌଣସି ଛାତ୍ର ପଞ୍ଜୀକୃତ ହୋଇନାହାନ୍ତି'
                      : 'No Students Registered Yet'}
                  </p>
                  <p className="text-xs text-amber-900">
                    {isOr
                      ? 'ପ୍ରଥମେ "ଛାତ୍ର ଫେସ୍ ରେଜିଷ୍ଟ୍ରି" ରେ ଛାତ୍ରଙ୍କ ଫଟୋ ସ୍ଥାୟୀ ଭାବେ ପଞ୍ଜୀକରଣ କରନ୍ତୁ (କିମ୍ବା JSON ରୋଷ୍ଟର୍ ଇମ୍ପୋର୍ଟ କରନ୍ତୁ)।'
                      : 'Register student reference photos permanently in the Student Face Registry (or import a JSON roster backup) before scanning.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('registry')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 text-xs font-bold cursor-pointer shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isOr ? 'ଛାତ୍ର ପଞ୍ଜୀକରଣ କରନ୍ତୁ' : 'Open Student Face Registry'}</span>
                </button>
              </div>
            )}

            {cameraError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm text-red-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* SCANNING PROGRESS BAR */}
            {groupScanning && scanStatusText && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-3 text-xs sm:text-sm font-bold text-emerald-950">
                <Loader2 className="w-5 h-5 text-emerald-700 animate-spin shrink-0" />
                <span>{scanStatusText}</span>
              </div>
            )}

            {/* PRE-SCAN QUALITY WARNING GATE (TOO DARK OR TOO BLURRY) */}
            {qualityWarning && !groupScanning && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-amber-950">
                      {isOr
                        ? 'ଫଟୋ ଗୁଣବତ୍ତା ସତର୍କତା — ପୁଣି ଫଟୋ ନେବାକୁ ପରାମର୍ଶ'
                        : 'Image Quality Alert — Please Retake Photo'}
                    </p>
                    <p className="text-xs text-amber-900">
                      {isOr
                        ? qualityWarning.report.warningOr
                        : qualityWarning.report.warningEn}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-amber-800">
                      {isOr ? 'ଆଲୋକ' : 'Brightness'}: {qualityWarning.report.brightness}/255 ·{' '}
                      {isOr ? 'ସ୍ପଷ୍ଟତା' : 'Sharpness'}: {qualityWarning.report.sharpness} ·{' '}
                      {isOr ? 'ଚିହ୍ନଟ ମୁହଁ' : 'Faces found'}: {qualityWarning.pendingCrops.length}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQualityWarning(null);
                      void startGateCamera(facingMode);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isOr ? 'କ୍ୟାମେରାରୁ ପୁଣି ନିଅନ୍ତୁ' : 'Retake with Camera'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQualityWarning(null);
                      groupInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଅନ୍ୟ ଫଟୋ ଅପଲୋଡ୍' : 'Upload Clearer Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetStudents =
                        selectedScanClass === 'ALL'
                          ? studentsRef.current
                          : studentsRef.current.filter((s) => s.className === selectedScanClass);
                      const targetClassLabel =
                        selectedScanClass === 'ALL' ? 'All Classes' : selectedScanClass;
                      void executeAiFaceMatchingOnCrops(
                        qualityWarning.pendingCanvas,
                        qualityWarning.pendingCrops,
                        targetStudents,
                        targetClassLabel
                      );
                    }}
                    className="text-xs font-bold text-amber-900 underline ml-auto cursor-pointer"
                  >
                    {isOr ? 'ତଥାପି ସ୍କାନ୍ କରନ୍ତୁ' : 'Scan Anyway'}
                  </button>
                </div>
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
                    {isOr ? 'ଲାଇଭ୍ କ୍ୟାମେରା ସକ୍ରିୟ' : 'Live Camera Active'} ·{' '}
                    {liveFacesCount} {isOr ? 'ମୁହଁ' : 'face(s)'}
                  </span>
                </div>
              </div>
            )}

            {/* SCANNED PREVIEW CANVAS (GREEN MATCHED + YELLOW UNRECOGNIZED BOXES) */}
            <div className={(aiScanReview || qualityWarning) && !cameraActive ? 'space-y-4' : 'hidden'}>
              <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center relative">
                <canvas
                  ref={groupCanvasRef}
                  className="max-w-full max-h-[460px] w-auto h-auto object-contain"
                />
              </div>

              {aiScanReview && (
                <>
                  {/* Legend & Engine Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                        <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                        {isOr ? 'ସବୁଜ ବକ୍ସ: ଯାଞ୍ଚ ମେଳ (≥80%)' : 'Green Box: Verified Match (≥80%)'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-amber-800">
                        <span className="w-3 h-3 rounded-sm bg-yellow-400 border border-amber-500 inline-block" />
                        {isOr ? 'ହଳଦିଆ ବକ୍ସ: ଅଚିହ୍ନା / <80%' : 'Yellow Box: Unrecognized / <80%'}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {aiScanReview.engineLabel}
                    </span>
                  </div>

                  {/* Summary Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <span className="text-slate-500 block">
                        {isOr ? 'କ୍ରପ୍ ମୁହଁ' : 'Cropped Faces'}
                      </span>
                      <span className="text-lg font-extrabold text-slate-950 font-mono-tabular">
                        {aiScanReview.totalFaces}
                      </span>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                      <span className="text-emerald-700 block">
                        {isOr ? 'AI ମେଳ (≥80%)' : 'Verified (≥80%)'}
                      </span>
                      <span className="text-lg font-extrabold text-emerald-900 font-mono-tabular">
                        {aiScanReview.matchedCount}
                      </span>
                    </div>
                    <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                      <span className="text-blue-700 block">
                        {isOr ? 'ହାରାହାରି ସଠିକତା' : 'Avg Confidence'}
                      </span>
                      <span className="text-lg font-extrabold text-blue-900 font-mono-tabular">
                        {aiScanReview.avgConfidence > 0 ? `${aiScanReview.avgConfidence}%` : '—'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                      <span className="text-amber-700 block">
                        {isOr ? 'ଅଚିହ୍ନା ମୁହଁ' : 'Unrecognized'}
                      </span>
                      <span className="text-lg font-extrabold text-amber-900 font-mono-tabular">
                        {aiScanReview.unmatchedCount}
                      </span>
                    </div>
                  </div>

                  {/* Cropped Face Thumbnails Strip */}
                  {aiScanReview.detectedFaces.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-extrabold text-slate-700">
                        {isOr
                          ? 'କ୍ରପ୍ ହୋଇଥିବା ମୁହଁ ଓ AI ଯାଞ୍ଚ ଫଳାଫଳ:'
                          : 'Cropped Face Thumbnails Compared by Facial Geometry:'}
                      </p>
                      <div className="flex gap-2.5 overflow-x-auto pb-1">
                        {aiScanReview.detectedFaces.map((face, idx) => (
                          <div
                            key={`crop-${idx}`}
                            className={`shrink-0 w-24 rounded-xl border p-1.5 text-center space-y-1 ${
                              face.matchedStudent
                                ? 'border-emerald-400 bg-emerald-50/70'
                                : 'border-yellow-400 bg-yellow-50/80'
                            }`}
                          >
                            {face.cropDataUrl && (
                              <img
                                src={face.cropDataUrl}
                                alt={
                                  face.matchedStudent
                                    ? face.matchedStudent.name
                                    : `Face #${idx + 1}`
                                }
                                className="w-20 h-20 mx-auto rounded-lg object-cover border border-white shadow-xs"
                              />
                            )}
                            <p className="text-[11px] font-extrabold text-slate-900 truncate">
                              {face.matchedStudent
                                ? face.matchedStudent.name
                                : isOr
                                ? `ମୁହଁ #${idx + 1}`
                                : `Face #${idx + 1}`}
                            </p>
                            <p
                              className={`text-[10px] font-bold truncate ${
                                face.matchedStudent ? 'text-emerald-800' : 'text-amber-800'
                              }`}
                            >
                              {face.matchedStudent
                                ? `Roll ${face.matchedStudent.rollNo} · ${face.confidence}%`
                                : isOr
                                ? 'ଅଚିହ୍ନା'
                                : 'Unrecognized'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TEACHER MANUAL OVERRIDE REVIEW PANEL + EXPLICIT SAVE & UPDATE MDM */}
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/30 p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                          {isOr
                            ? `ଉପସ୍ଥାନ ଯାଞ୍ଚ ଓ ମାନୁଆଲ୍ ପରିବର୍ତ୍ତନ (${aiScanReview.scannedClass})`
                            : `Review & Manual Override (${aiScanReview.scannedClass})`}
                        </h4>
                        <p className="text-xs text-slate-600">
                          {isOr
                            ? 'ଯେକୌଣସି ଛାତ୍ରଙ୍କ ଉପରେ ଟ୍ୟାପ୍ କରି Present / Absent ବଦଳାନ୍ତୁ, ତା’ପରେ "Save Attendance" କ୍ଲିକ୍ କରନ୍ତୁ।'
                            : 'Tap any student below to toggle Present or Absent before saving attendance.'}
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular font-extrabold px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-emerald-900">
                        {
                          Object.values(aiScanReview.draftPresentByStudentId).filter(Boolean).length
                        }{' '}
                        / {Object.keys(aiScanReview.draftPresentByStudentId).length}{' '}
                        {isOr ? 'ଉପସ୍ଥିତ' : 'Present'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] overflow-y-auto pr-1">
                      {students
                        .filter((s) => s.id in aiScanReview.draftPresentByStudentId)
                        .map((student) => {
                          const isPresent = Boolean(
                            aiScanReview.draftPresentByStudentId[student.id]
                          );
                          const aiConf = aiScanReview.aiConfidenceByStudentId[student.id];
                          return (
                            <button
                              key={student.id}
                              type="button"
                              onClick={() => handleToggleStudentReviewAttendance(student.id)}
                              className={`w-full text-left rounded-xl border p-2.5 flex items-center gap-2.5 transition-all cursor-pointer ${
                                isPresent
                                  ? 'border-emerald-500 bg-emerald-50 shadow-xs'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <img
                                src={student.photoDataUrl}
                                alt={student.name}
                                className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-extrabold text-slate-950 truncate">
                                  {student.name}
                                </p>
                                <p className="text-[11px] text-slate-600 font-medium truncate">
                                  {isOr ? 'ରୋଲ୍' : 'Roll'} {student.rollNo} · {student.className}
                                  {student.classSection ? `-${student.classSection}` : ''}
                                </p>
                                {aiConf ? (
                                  <span className="inline-block text-[10px] font-bold text-emerald-700">
                                    AI {aiConf}%
                                  </span>
                                ) : (
                                  <span className="inline-block text-[10px] font-semibold text-slate-400">
                                    {isOr ? 'ମାନୁଆଲ୍ ଚୟନ' : 'Not auto-matched'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                                  isPresent
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-slate-100 text-slate-600 border border-slate-300'
                                }`}
                              >
                                {isPresent ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>{isOr ? 'ଉପସ୍ଥିତ' : 'Present'}</span>
                                  </>
                                ) : (
                                  <>
                                    <X className="w-3 h-3" />
                                    <span>{isOr ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}</span>
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleSaveReviewedAttendanceAndUpdateMdm}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px] shadow-sm"
                      >
                        <Save className="w-4 h-4" />
                        <span>
                          {aiScanReview.savedToMdm
                            ? isOr
                              ? '✓ ସଂରକ୍ଷିତ — ପୁଣି ସେଭ୍ କରନ୍ତୁ'
                              : '✓ Saved — Save Changes Again'
                            : isOr
                            ? 'Save Attendance (ଉପସ୍ଥାନ ସେଭ୍ କରନ୍ତୁ)'
                            : 'Save Attendance'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAiScanReview(null);
                          setQualityWarning(null);
                        }}
                        className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        {isOr ? 'ନୂଆ ସ୍କାନ୍' : 'Clear Preview'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* IDLE SCANNER PLACEHOLDER */}
            {!cameraActive && !aiScanReview && !qualityWarning && (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-8 sm:p-10 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                  <ScanFace className="w-8 h-8" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  {isOr
                    ? 'ଉଚ୍ଚ-ସଠିକତା AI ଫେସ୍ ସ୍କାନ୍ ପାଇଁ ପ୍ରସ୍ତୁତ'
                    : 'Ready for High-Accuracy Face Scan Attendance'}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
                  {isOr
                    ? 'ଶ୍ରେଣୀ ବାଛନ୍ତୁ ଏବଂ "ଲାଇଭ୍ କ୍ୟାମେରା ଅନ୍" କିମ୍ବା "ଗ୍ରୁପ୍ ଫଟୋ ଅପଲୋଡ୍" କ୍ଲିକ୍ କରନ୍ତୁ।'
                    : 'Select a class, then start the Live Camera or upload a Group Photo to mark attendance.'}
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
                      {isOr ? 'ସଦ୍ୟତମ ଯାଞ୍ଚ ଉପସ୍ଥାନ' : 'Latest Verified Check-In'}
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
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: STUDENT FACE REGISTRY (DEMO SETUP — MAX 10 STUDENTS)       */}
      {/* ================================================================== */}
      {subView === 'registry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* REGISTRATION FORM */}
          <form
            onSubmit={(e) => void handleRegisterStudentSubmit(e)}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm"
          >
            <div className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-slate-950">
                  {isOr ? 'ନୂଆ ଛାତ୍ର ଫେସ୍ ପଞ୍ଜୀକରଣ' : 'Register Student Face Profile'}
                </h3>
                <span className="text-xs font-mono-tabular font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {students.length} {isOr ? 'ସ୍ଥାୟୀ' : 'Saved'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {isOr
                  ? 'ଛାତ୍ରଙ୍କ ନାମ, ରୋଲ୍, ଶ୍ରେଣୀ/ବିଭାଗ ଓ ସ୍ପଷ୍ଟ ଫଟୋ IndexedDB ରେ ସ୍ଥାୟୀ ଭାବେ ସଂରକ୍ଷିତ ହୁଏ (କେବଳ ମାନୁଆଲ୍ ଡିଲିଟ୍ ଦ୍ୱାରା ହଟାଯାଇପାରିବ)।'
                  : 'Student name, roll number, class/section, and compressed reference face are saved permanently in IndexedDB — manual delete only.'}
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

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ରୋଲ୍ ନଂ *' : 'Roll No *'}
                  </label>
                  <input
                    type="text"
                    value={regRoll}
                    onChange={(e) => setRegRoll(e.target.value)}
                    placeholder="01"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଶ୍ରେଣୀ *' : 'Class *'}
                  </label>
                  <select
                    value={regClass}
                    onChange={(e) => setRegClass(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {SMART_GATE_CLASSES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isOr ? `${c.labelOr} (${c.value})` : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ସେକ୍ସନ୍' : 'Section'}
                  </label>
                  <input
                    type="text"
                    value={regSection}
                    onChange={(e) => setRegSection(e.target.value)}
                    placeholder="A"
                    maxLength={8}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଗାର୍ଡିଆନ୍‌ଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର (WhatsApp/SMS)' : 'Guardian Phone (WhatsApp/SMS)'}
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={regParentPhone}
                  onChange={(e) => setRegParentPhone(e.target.value)}
                  placeholder={isOr ? 'ଉଦା: 9876543210' : 'e.g., 9876543210'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* Hidden file input accepting ALL image types */}
              <input
                ref={regFileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleRegUploadFile(e)}
                className="hidden"
              />

              {/* STAGED PHOTO PREVIEW (BOUND TO REGISTRATION PAYLOAD) */}
              {regStagedPhoto && !regCameraOpen && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 flex items-center gap-3">
                  <img
                    src={regStagedPhoto.dataUrl}
                    alt="Selected student registration photo"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover border border-emerald-300 bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        {isOr ? 'ଫଟୋ ସଂଲଗ୍ନ ଓ କମ୍ପ୍ରେସ୍ ହୋଇଛି' : 'Photo Compressed & Attached'}
                      </span>
                    </p>
                    <p className="text-[11px] font-mono-tabular text-emerald-800">
                      {regStagedPhoto.width}×{regStagedPhoto.height}px · {regStagedPhoto.compressedKb} KB
                      {regStagedPhoto.savedPercent > 5
                        ? ` (−${regStagedPhoto.savedPercent}%)`
                        : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={regBusy || regCompressingPhoto}
                        onClick={() => regFileInputRef.current?.click()}
                        className="text-[11px] font-bold text-emerald-900 underline cursor-pointer"
                      >
                        {isOr ? 'ଫଟୋ ବଦଳାନ୍ତୁ' : 'Replace Photo'}
                      </button>
                      <button
                        type="button"
                        disabled={regBusy || regCompressingPhoto}
                        onClick={() => setRegStagedPhoto(null)}
                        className="text-[11px] font-bold text-rose-700 underline cursor-pointer"
                      >
                        {isOr ? 'ହଟାନ୍ତୁ' : 'Remove'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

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
                      disabled={regCompressingPhoto || regBusy}
                      onClick={() => void handleRegCaptureFromCamera()}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      {regCompressingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      <span>
                        {regCompressingPhoto
                          ? isOr
                            ? 'ଫଟୋ କମ୍ପ୍ରେସ୍ ହେଉଛି...'
                            : 'Compressing Photo...'
                          : isOr
                          ? 'ଫଟୋ କ୍ୟାପଚର୍ କରନ୍ତୁ'
                          : 'Capture Face Photo'}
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
                    disabled={
                      regBusy || regCompressingPhoto || students.length >= MAX_REGISTERED_STUDENTS
                    }
                    onClick={() => void startRegCamera()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-emerald-700" />
                    <span>{isOr ? 'କ୍ୟାମେରାରୁ ଫଟୋ' : 'Capture Camera'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      regBusy || regCompressingPhoto || students.length >= MAX_REGISTERED_STUDENTS
                    }
                    onClick={() => regFileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-950 px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    {regCompressingPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4" />
                    )}
                    <span>
                      {regCompressingPhoto
                        ? isOr
                          ? 'କମ୍ପ୍ରେସ୍ ହେଉଛି...'
                          : 'Compressing...'
                        : isOr
                        ? 'ଫଟୋ ଅପଲୋଡ୍'
                        : 'Upload Face Photo'}
                    </span>
                  </button>
                </div>
              )}

              {regPhotoError && (
                <p role="alert" className="text-xs font-bold text-rose-700">
                  {regPhotoError}
                </p>
              )}

              {/* EXPLICIT FORM SUBMIT BUTTON WITH PAYLOAD VALIDATION */}
              <button
                type="submit"
                disabled={
                  regBusy || regCompressingPhoto || students.length >= MAX_REGISTERED_STUDENTS
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-4 py-3 text-sm font-extrabold cursor-pointer min-h-[46px]"
              >
                {regBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>
                  {regBusy
                    ? isOr
                      ? 'IndexedDB ରେ ସେଭ୍ ହେଉଛି...'
                      : 'Saving Permanently...'
                    : isOr
                    ? 'ଛାତ୍ର ପଞ୍ଜୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ'
                    : 'Register Student Permanently'}
                </span>
              </button>
            </div>
          </form>

          {/* PERMANENT REGISTERED STUDENTS GRID + BACKUP & RESTORE */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                    <Users className="w-5 h-5 text-emerald-700" />
                    <span>
                      {isOr ? 'ସ୍ଥାୟୀ ଛାତ୍ର ଫେସ୍ ତାଲିକା' : 'Permanent Student Face Registry'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    {isOr
                      ? 'IndexedDB ରେ ସ୍ଥାୟୀ ସଂରକ୍ଷିତ (ଅଟୋ-ଡିଲିଟ୍ ବନ୍ଦ) — କେବଳ ମାନୁଆଲ୍ ଡିଲିଟ୍ ଦ୍ୱାରା ହଟାଯାଇପାରିବ।'
                      : 'Stored permanently in IndexedDB (excluded from auto-cleanup & cache pruning) — manual delete only.'}
                  </p>
                </div>
                {students.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubView('scanner')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    <ScanFace className="w-4 h-4" />
                    <span>{isOr ? 'ଫେସ୍ ସ୍କାନର୍ ଖୋଲନ୍ତୁ' : 'Go to Face Scanner'}</span>
                  </button>
                )}
              </div>

              {/* BACKUP & RESTORE TOOLBAR */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportStudentRoster}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {isOr ? 'ଛାତ୍ର ତାଲିକା ଏକ୍ସପୋର୍ଟ (JSON)' : 'Export Student Roster (JSON)'}
                  </span>
                </button>

                <input
                  ref={importRosterInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportStudentRoster(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importRosterInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{isOr ? 'ରୋଷ୍ଟର୍ ଇମ୍ପୋର୍ଟ କରନ୍ତୁ' : 'Import Roster'}</span>
                </button>
              </div>
            </div>

            {students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center space-y-2">
                <UserPlus className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଛାତ୍ର ପଞ୍ଜୀକୃତ ହୋଇନାହାନ୍ତି' : 'No students registered yet'}
                </p>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ବାମ ପାଖ ଫର୍ମ ବ୍ୟବହାର କରି ଛାତ୍ରଙ୍କୁ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା ପୂର୍ବରୁ ବ୍ୟାକଅପ୍ ଥିବା JSON ରୋଷ୍ଟର୍ ଇମ୍ପୋର୍ଟ କରନ୍ତୁ।'
                    : 'Use the form on the left to register students permanently or import a previously exported JSON roster.'}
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
                          {student.classSection ? `-${student.classSection}` : ''}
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
                              {isOr ? 'ସ୍ଥାୟୀ ସଂରକ୍ଷିତ' : 'Saved permanently'}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteStudent(student)}
                        aria-label={`Delete ${student.name}`}
                        title={isOr ? 'ସ୍ଥାୟୀ ଭାବେ ଡିଲିଟ୍ କରନ୍ତୁ' : 'Permanently delete student face'}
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

      {/* VIEW 3: TODAY'S VERIFIED ATTENDANCE LOG */}
      {subView === 'log' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
              {isOr
                ? `ଆଜିର ଉପସ୍ଥାନ ତାଲିକା (${getTodayLocalIso()})`
                : `Today's Attendance Log (${getTodayLocalIso()})`}
            </h3>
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
                    <th className="p-3">{isOr ? 'ବିଭାଗ' : 'Section'}</th>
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
                        {rec.source === 'gemini_vision'
                          ? isOr
                            ? 'Gemini 2.5 Flash AI'
                            : 'Gemini 2.5 Flash AI'
                          : rec.source === 'manual_override'
                          ? isOr
                            ? 'ଶିକ୍ଷକ ମାନୁଆଲ୍ ଯାଞ୍ଚ'
                            : 'Teacher Override'
                          : rec.source === 'camera'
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

        </>
      )}

      {/* LONG ABSENTEE TRACKER — ALWAYS VISIBLE WITH RED FLAGS & ONE-CLICK WHATSAPP / SMS */}
      <LongAbsenteeTracker
        lang={lang}
        faceStudents={students}
        onStudentUpdated={(updated) =>
          setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
        }
      />

      {/* MANUAL DELETE CONFIRMATION MODAL (NEVER AUTO-DELETES STUDENT FACE DATA) */}
      {pendingDeleteStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-face-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4
                  id="confirm-delete-face-title"
                  className="text-base font-extrabold text-slate-950"
                >
                  {isOr ? 'ଛାତ୍ର ଫେସ୍ ତଥ୍ୟ ସ୍ଥାୟୀ ଭାବେ ହଟାନ୍ତୁ?' : 'Permanently Remove Student Face Data?'}
                </h4>
                <p className="text-xs sm:text-sm text-slate-700">
                  {isOr
                    ? 'ଆପଣ ନିଶ୍ଚିତ କି ଏହି ଛାତ୍ରଙ୍କ ଫେସ୍ ତଥ୍ୟ ସ୍ଥାୟୀ ଭାବେ ହଟାଇବାକୁ ଚାହୁଁଛନ୍ତି?'
                    : "Are you sure you want to permanently remove this student's face data?"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
              <img
                src={pendingDeleteStudent.photoDataUrl}
                alt={pendingDeleteStudent.name}
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-950 truncate">
                  {pendingDeleteStudent.name}
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  {isOr ? 'ରୋଲ୍' : 'Roll'} {pendingDeleteStudent.rollNo} ·{' '}
                  {pendingDeleteStudent.className}
                  {pendingDeleteStudent.classSection
                    ? `-${pendingDeleteStudent.classSection}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingStudentBusy}
                onClick={() => setPendingDeleteStudent(null)}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
              >
                {isOr ? 'ବାତିଲ୍ କରନ୍ତୁ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingStudentBusy}
                onClick={() => void handleConfirmPermanentDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                {deletingStudentBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{isOr ? 'ସ୍ଥାୟୀ ଭାବେ ଡିଲିଟ୍ କରନ୍ତୁ' : 'Permanently Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
