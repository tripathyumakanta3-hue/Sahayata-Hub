import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Flashlight, Loader2, Upload, X, Zap } from 'lucide-react';
import type { Language, RollDigitCount } from '../types';
import {
  build16PointFrameFromQuad,
  detectLiveFiducialsOnCanvas,
  mapCanonicalToQuad,
  OMR_16_POINT_FIDUCIALS,
  processOmrSheetWithRegistrationMarks,
  type CornerQuad,
  type LiveFiducial16PointState,
  type LiveFiducialTrackingResult,
  type OmrOpticalPipelineResult,
  type PerimeterLineSlot,
} from '../utils/omrVisionEngine';
import { getCanonicalOmrLayout } from '../utils/omrLayout';

export interface ViewfinderCapturePayload {
  imageDataUrl: string;
  fileName: string;
  manualNormalizedCorners?: CornerQuad | null;
  precomputedOptical?: OmrOpticalPipelineResult | null;
  autoCaptured?: boolean;
}

interface OmrPrecisionViewfinderProps {
  open: boolean;
  lang: Language;
  questionCount: number;
  rollDigits?: RollDigitCount;
  targetLabel: string;
  answerKeyMap?: Map<number, string>;
  onClose: () => void;
  onConfirmCapture: (payload: ViewfinderCapturePayload) => void;
  onRequestDemoSheet?: () => string;
  /** Unskewed high-res synthetic 8-dot sheet data URL used by the Live 8-Point Demo */
  onRequestFlatDemoSheet?: () => string;
}

// A4 perimeter fiducial aspect ratio (172mm : 252mm)
const SHEET_ASPECT = 172 / 252;

// Instant lock: trigger auto-capture after 2 consecutive locked frames (~140ms) to guarantee crisp focus with zero lag
const INSTANT_LOCK_FRAMES = 2;
const TRACK_INTERVAL_MS = 70;
const MAX_CORNER_JITTER_NORM = 0.028;

const EMPTY_16_STATES: Record<string, LiveFiducial16PointState> = Object.fromEntries(
  OMR_16_POINT_FIDUCIALS.map((spec) => [
    spec.id,
    {
      id: spec.id,
      kind: spec.kind,
      detected: false,
      point: null,
      matched: false,
      lineDistanceError: 1,
      anchorDistanceError: 1,
    },
  ])
);

const EMPTY_TRACK: LiveFiducialTrackingResult = {
  found: false,
  detectedMarksCount: 0,
  detectedPerimeterCount: 0,
  matchedPerimeterCount: 0,
  detected16PointCount: 0,
  matched16PointCount: 0,
  all16PointsLocked: false,
  dotToLineErrorNorm: 1,
  normalizedCorners: null,
  cornerStates: {
    tl: { detected: false, point: null, aligned: false, offsetError: 1 },
    tr: { detected: false, point: null, aligned: false, offsetError: 1 },
    bl: { detected: false, point: null, aligned: false, offsetError: 1 },
    br: { detected: false, point: null, aligned: false, offsetError: 1 },
  },
  perimeterStates: {
    tl: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    tm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    tr: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    rm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    br: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    bm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    bl: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    lm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
  },
  fiducial16States: EMPTY_16_STATES,
  lineStates: {
    top: { locked: false, matchedDots: 0, maxLineError: 1 },
    right: { locked: false, matchedDots: 0, maxLineError: 1 },
    bottom: { locked: false, matchedDots: 0, maxLineError: 1 },
    left: { locked: false, matchedDots: 0, maxLineError: 1 },
  },
  skewAngleDeg: 0,
  perspectiveSkewPercent: 0,
  aspectErrorPercent: 100,
  areaCoveragePercent: 0,
  sharpnessScore: 0,
  markConfidence: 0,
  alignmentScore: 0,
  isPerfectlyAligned: false,
  reasonCode: 'SEARCHING',
};

function computeContainedRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): { left: number; top: number; width: number; height: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);

  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = safeDstW / safeDstH;

  if (srcAspect > dstAspect) {
    const width = safeDstW;
    const height = Math.max(1, width / srcAspect);
    return { left: 0, top: (safeDstH - height) / 2, width, height };
  }

  const height = safeDstH;
  const width = Math.max(1, height * srcAspect);
  return { left: (safeDstW - width) / 2, top: 0, width, height };
}

/**
 * Builds a centered A4-proportioned 8-point perimeter frame strictly inside the visible camera container
 * with safe padding so all 8 perimeter dots remain clearly visible and unclipped on every device.
 */
function buildCenteredPerimeterQuad(viewportW: number, viewportH: number): CornerQuad {
  const safeW = Math.max(160, viewportW);
  const safeH = Math.max(180, viewportH);

  const padY = Math.min(safeH * 0.14, Math.max(24, safeH * 0.08));
  const padX = Math.min(safeW * 0.12, Math.max(24, safeW * 0.07));

  const usableW = Math.max(80, safeW - padX * 2);
  const usableH = Math.max(100, safeH - padY * 2);

  let boxH = usableH * 0.88;
  let boxW = boxH * SHEET_ASPECT;
  if (boxW > usableW * 0.9) {
    boxW = usableW * 0.9;
    boxH = boxW / SHEET_ASPECT;
  }

  const cx = safeW / 2;
  const cy = safeH / 2;
  const left = Math.max(padX, cx - boxW / 2) / safeW;
  const right = Math.min(safeW - padX, cx + boxW / 2) / safeW;
  const top = Math.max(padY, cy - boxH / 2) / safeH;
  const bottom = Math.min(safeH - padY, cy + boxH / 2) / safeH;

  return {
    tl: { x: left, y: top },
    tr: { x: right, y: top },
    bl: { x: left, y: bottom },
    br: { x: right, y: bottom },
  };
}

function maxQuadDelta(a: CornerQuad, b: CornerQuad): number {
  return Math.max(
    Math.hypot(a.tl.x - b.tl.x, a.tl.y - b.tl.y),
    Math.hypot(a.tr.x - b.tr.x, a.tr.y - b.tr.y),
    Math.hypot(a.bl.x - b.bl.x, a.bl.y - b.bl.y),
    Math.hypot(a.br.x - b.br.x, a.br.y - b.br.y)
  );
}

function playInstantLockChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1380, now + 0.075);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 240);
  } catch {
    // Optional audio feedback
  }
}

export function OmrPrecisionViewfinder({
  open,
  lang,
  questionCount,
  rollDigits = 3,
  targetLabel,
  answerKeyMap,
  onClose,
  onConfirmCapture,
  onRequestDemoSheet,
  onRequestFlatDemoSheet,
}: OmrPrecisionViewfinderProps) {
  const isOr = lang === 'or';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const simSheetImgRef = useRef<HTMLImageElement | null>(null);
  const simStartTimeRef = useRef<number>(0);

  const lastTrackTsRef = useRef<number>(0);
  const lockedFramesRef = useRef<number>(0);
  const lastStableQuadRef = useRef<CornerQuad | null>(null);
  const captureInFlightRef = useRef<boolean>(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [simActive, setSimActive] = useState(false);
  const [simSheetReady, setSimSheetReady] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [lockingAndDecoding, setLockingAndDecoding] = useState(false);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 960,
    height: 640,
  });
  const [videoNaturalSize, setVideoNaturalSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 960,
  });
  const [liveTrack, setLiveTrack] = useState<LiveFiducialTrackingResult>(EMPTY_TRACK);

  const mediaRect = useMemo(() => {
    if (simActive) {
      return { left: 0, top: 0, width: stageSize.width, height: stageSize.height };
    }
    if (cameraReady && videoNaturalSize.width > 0 && videoNaturalSize.height > 0) {
      return computeContainedRect(
        videoNaturalSize.width,
        videoNaturalSize.height,
        stageSize.width,
        stageSize.height
      );
    }
    return { left: 0, top: 0, width: stageSize.width, height: stageSize.height };
  }, [simActive, cameraReady, videoNaturalSize, stageSize]);

  const frameQuad = useMemo(
    () => buildCenteredPerimeterQuad(mediaRect.width, mediaRect.height),
    [mediaRect.width, mediaRect.height]
  );

  const frameSixteenPoints = useMemo(() => build16PointFrameFromQuad(frameQuad), [frameQuad]);
  const canonicalLayout = useMemo(
    () => getCanonicalOmrLayout(questionCount, rollDigits),
    [questionCount, rollDigits]
  );

  // Build dynamic quad-mapped overlay geometry for roll grid, columns, rows, and option bubbles
  const mappedOverlay = useMemo(() => {
    const q = frameQuad;
    const mapRectPolygon = (leftN: number, topN: number, widthN: number, heightN: number) => {
      const p1 = mapCanonicalToQuad(leftN, topN, q);
      const p2 = mapCanonicalToQuad(leftN + widthN, topN, q);
      const p3 = mapCanonicalToQuad(leftN + widthN, topN + heightN, q);
      const p4 = mapCanonicalToQuad(leftN, topN + heightN, q);
      return `${p1.x * 1000},${p1.y * 1000} ${p2.x * 1000},${p2.y * 1000} ${p3.x * 1000},${p3.y * 1000} ${p4.x * 1000},${p4.y * 1000}`;
    };

    const rg = canonicalLayout.rollGrid;
    const rollBoxPoly = mapRectPolygon(rg.leftN, rg.topN, rg.widthN, rg.heightN);

    const frameWidthSvg = Math.max(1, (q.tr.x - q.tl.x) * 1000);
    const columnBoxes = canonicalLayout.columns.map((col) => {
      const poly = mapRectPolygon(col.leftN, col.topN, col.widthN, col.heightN);
      const rows: Array<{
        qNum: number;
        leftPt: { x: number; y: number };
        rightPt: { x: number; y: number };
        bubbles: Array<{ x: number; y: number; r: number }>;
      }> = [];

      for (let qNum = col.startQ; qNum <= col.endQ; qNum++) {
        const qBubbles = canonicalLayout.bubblesByQuestion.get(qNum);
        if (!qBubbles || qBubbles.length === 0) continue;
        const rowNy = qBubbles[0].ny;
        const leftPt = mapCanonicalToQuad(col.leftN, rowNy, q);
        const rightPt = mapCanonicalToQuad(col.leftN + col.widthN, rowNy, q);
        rows.push({
          qNum,
          leftPt: { x: leftPt.x * 1000, y: leftPt.y * 1000 },
          rightPt: { x: rightPt.x * 1000, y: rightPt.y * 1000 },
          bubbles: qBubbles.map((b) => {
            const p = mapCanonicalToQuad(b.nx, b.ny, q);
            return {
              x: p.x * 1000,
              y: p.y * 1000,
              r: Math.max(2.2, b.radiusNx * frameWidthSvg),
            };
          }),
        });
      }

      return { colIndex: col.colIndex, poly, rows };
    });

    return { rollBoxPoly, columnBoxes };
  }, [canonicalLayout, frameQuad]);

  const frameQuadRef = useRef<CornerQuad>(frameQuad);
  useEffect(() => {
    frameQuadRef.current = frameQuad;
  }, [frameQuad]);

  const resetTracking = useCallback(() => {
    lockedFramesRef.current = 0;
    lastStableQuadRef.current = null;
    captureInFlightRef.current = false;
    setLiveTrack(EMPTY_TRACK);
    setLockingAndDecoding(false);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraReady(false);
    setSimActive(false);
    resetTracking();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        isOr
          ? 'କ୍ୟାମେରା ଉପଲବ୍ଧ ନାହିଁ। ଫଟୋ ଅପଲୋଡ୍ କିମ୍ବା ଲାଇଭ୍ ଡେମୋ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Camera unavailable on this device. Use Upload Photo or Live 8-Point Demo.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 960, max: 1440 },
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];

      if (track && typeof track.getCapabilities === 'function') {
        const caps = track.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean;
          zoom?: { min: number; max: number; step?: number };
          focusMode?: string[];
        };
        setTorchSupported(Boolean(caps.torch));

        const advanced: Array<Record<string, unknown>> = [];
        if (caps.zoom && typeof caps.zoom.min === 'number') {
          const targetZoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.0));
          advanced.push({ zoom: targetZoom });
        }
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
          advanced.push({ focusMode: 'continuous' });
        }
        if (advanced.length > 0) {
          try {
            await track.applyConstraints({
              advanced: advanced as MediaTrackConstraintSet[],
            });
          } catch {
            // Optional hardware tuning
          }
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
          setVideoNaturalSize({
            width: videoRef.current.videoWidth,
            height: videoRef.current.videoHeight,
          });
        }
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        isOr
          ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଫଟୋ ଅପଲୋଡ୍ କିମ୍ବା ଲାଇଭ୍ ଡେମୋ ଚଲାନ୍ତୁ।'
          : 'Camera permission unavailable. Tap Live 8-Point Demo or Upload Photo.'
      );
    }
  }, [isOr, resetTracking]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setSimActive(false);
      resetTracking();
      return;
    }
    void startCamera();
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera, resetTracking]);

  // Measure live stage dimensions cleanly
  useEffect(() => {
    if (!open) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const updateSize = () => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(stageEl);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [open]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  /**
   * Instant Capture & Direct 8-Point Decode:
   * Captures the locked high-resolution frame, executes 8-point homography + adaptive threshold
   * bubble decoding immediately, and returns the scored payload directly with zero confirmation prompts.
   */
  const executeInstantCapture = useCallback(
    async (triggeredAutomatically: boolean) => {
      if (captureInFlightRef.current) return;
      captureInFlightRef.current = true;

      let dataUrl = '';
      const fileName = `${triggeredAutomatically ? 'omr-8pt-lock' : 'omr-snap'}-${Date.now()}.jpg`;

      if (simActive && simSheetImgRef.current && simSheetImgRef.current.complete) {
        const sheetImg = simSheetImgRef.current;
        const hiCanvas = document.createElement('canvas');
        hiCanvas.width = Math.max(1080, sheetImg.naturalWidth + 120);
        hiCanvas.height = Math.max(1480, sheetImg.naturalHeight + 120);
        const hCtx = hiCanvas.getContext('2d');
        if (!hCtx) {
          captureInFlightRef.current = false;
          return;
        }
        hCtx.fillStyle = '#334155';
        hCtx.fillRect(0, 0, hiCanvas.width, hiCanvas.height);
        hCtx.drawImage(
          sheetImg,
          (hiCanvas.width - sheetImg.naturalWidth) / 2,
          (hiCanvas.height - sheetImg.naturalHeight) / 2
        );
        dataUrl = hiCanvas.toDataURL('image/jpeg', 0.95);
      } else {
        const video = videoRef.current;
        if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
          captureInFlightRef.current = false;
          return;
        }
        const snapCanvas = document.createElement('canvas');
        snapCanvas.width = video.videoWidth;
        snapCanvas.height = video.videoHeight;
        const ctx = snapCanvas.getContext('2d');
        if (!ctx) {
          captureInFlightRef.current = false;
          return;
        }
        ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
        dataUrl = snapCanvas.toDataURL('image/jpeg', 0.95);
      }

      playInstantLockChime();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(35);
      }
      setShutterFlash(true);
      setLockingAndDecoding(true);
      window.setTimeout(() => setShutterFlash(false), 160);

      stopCamera();
      setSimActive(false);

      let precomputedOptical: OmrOpticalPipelineResult | null = null;
      try {
        precomputedOptical = await processOmrSheetWithRegistrationMarks(dataUrl, {
          questionCount,
          rollDigits,
          answerKeyMap,
        });
      } catch {
        precomputedOptical = null;
      }

      onConfirmCapture({
        imageDataUrl: dataUrl,
        fileName,
        precomputedOptical,
        autoCaptured: triggeredAutomatically,
      });

      resetTracking();
      onClose();
    },
    [
      simActive,
      stopCamera,
      questionCount,
      rollDigits,
      answerKeyMap,
      onConfirmCapture,
      resetTracking,
      onClose,
    ]
  );

  // Live 8-Point Demo: glides an 8-dot sheet into exact dot-to-line lock and auto-captures instantly
  const startLiveDemo = () => {
    const flatUrl = onRequestFlatDemoSheet?.() || onRequestDemoSheet?.();
    if (!flatUrl) return;
    stopCamera();
    setCameraError(null);
    resetTracking();
    setSimSheetReady(false);
    setSimActive(true);

    const img = new Image();
    img.onload = () => {
      simSheetImgRef.current = img;
      simStartTimeRef.current = performance.now();
      setSimSheetReady(true);
    };
    img.src = flatUrl;
  };

  // Continuous Real-Time Direct Dot-to-Line Tracking & Instant Auto-Capture Loop
  useEffect(() => {
    const isLiveRunning = (cameraReady || (simActive && simSheetReady)) && open && !lockingAndDecoding;
    if (!isLiveRunning) return;

    let rafId = 0;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled || captureInFlightRef.current) return;

      const stage = stageRef.current;
      const stageW = Math.max(320, stage?.clientWidth ?? 960);
      const stageH = Math.max(320, stage?.clientHeight ?? 640);
      const stageAspect = stageW / stageH;

      // Render smooth 8-point alignment demo if simulator is active
      if (simActive && simSheetReady && simCanvasRef.current && simSheetImgRef.current) {
        const simCanvas = simCanvasRef.current;
        const targetW = Math.min(960, stageW);
        const targetH = Math.round(targetW / stageAspect);
        if (simCanvas.width !== targetW || simCanvas.height !== targetH) {
          simCanvas.width = targetW;
          simCanvas.height = targetH;
        }
        const sCtx = simCanvas.getContext('2d');
        if (sCtx) {
          const elapsedSec = (now - simStartTimeRef.current) / 1000;
          const t = Math.min(1, elapsedSec / 1.45);
          const ease = 1 - Math.pow(1 - t, 3);
          const angleDeg = -7.5 * (1 - ease);
          const offsetX = targetW * 0.04 * (1 - ease);
          const offsetY = targetH * 0.025 * (1 - ease);
          const sheetScale = 0.84 + 0.16 * ease;

          sCtx.fillStyle = '#1e293b';
          sCtx.fillRect(0, 0, targetW, targetH);

          const q = frameQuadRef.current;
          const frameW = (q.tr.x - q.tl.x) * targetW;
          const frameH = (q.bl.y - q.tl.y) * targetH;
          const drawW = frameW * (190 / 172) * sheetScale;
          const drawH = frameH * (270 / 252) * sheetScale;
          const centerX = ((q.tl.x + q.br.x) / 2) * targetW + offsetX;
          const centerY = ((q.tl.y + q.br.y) / 2) * targetH + offsetY;

          sCtx.save();
          sCtx.translate(centerX, centerY);
          sCtx.rotate((angleDeg * Math.PI) / 180);
          sCtx.shadowColor = 'rgba(0, 0, 0, 0.4)';
          sCtx.shadowBlur = 16;
          sCtx.drawImage(simSheetImgRef.current, -drawW / 2, -drawH / 2, drawW, drawH);
          sCtx.restore();
        }
      }

      if (now - lastTrackTsRef.current >= TRACK_INTERVAL_MS) {
        lastTrackTsRef.current = now;

        if (!liveCanvasRef.current) {
          liveCanvasRef.current = document.createElement('canvas');
        }
        const workCanvas = liveCanvasRef.current;
        const maxSide = 440;

        let sampled = false;
        if (simActive && simCanvasRef.current) {
          if (stageAspect >= 1) {
            workCanvas.width = maxSide;
            workCanvas.height = Math.max(180, Math.round(maxSide / stageAspect));
          } else {
            workCanvas.height = maxSide;
            workCanvas.width = Math.max(180, Math.round(maxSide * stageAspect));
          }
          const wCtx = workCanvas.getContext('2d', { willReadFrequently: true });
          if (wCtx) {
            wCtx.drawImage(simCanvasRef.current, 0, 0, workCanvas.width, workCanvas.height);
            sampled = true;
          }
        } else {
          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth >= 120 && video.videoHeight >= 120) {
            const vidAspect = video.videoWidth / video.videoHeight;
            if (vidAspect >= 1) {
              workCanvas.width = maxSide;
              workCanvas.height = Math.max(180, Math.round(maxSide / vidAspect));
            } else {
              workCanvas.height = maxSide;
              workCanvas.width = Math.max(180, Math.round(maxSide * vidAspect));
            }
            const wCtx = workCanvas.getContext('2d', { willReadFrequently: true });
            if (wCtx) {
              wCtx.drawImage(
                video,
                0,
                0,
                video.videoWidth,
                video.videoHeight,
                0,
                0,
                workCanvas.width,
                workCanvas.height
              );
              sampled = true;
            }
          }
        }

        if (sampled) {
          const det = detectLiveFiducialsOnCanvas(workCanvas, frameQuadRef.current);
          setLiveTrack(det);

          if (det.isPerfectlyAligned && det.normalizedCorners) {
            const prevQuad = lastStableQuadRef.current;
            const jitter = prevQuad ? maxQuadDelta(prevQuad, det.normalizedCorners) : 0;
            if (prevQuad && jitter <= MAX_CORNER_JITTER_NORM) {
              lockedFramesRef.current += 1;
            } else {
              lockedFramesRef.current = 1;
            }
            lastStableQuadRef.current = det.normalizedCorners;

            // INSTANT AUTO-CAPTURE THE MOMENT 8-POINT PERIMETER ALIGNMENT LOCKS
            if (lockedFramesRef.current >= INSTANT_LOCK_FRAMES && !captureInFlightRef.current) {
              void executeInstantCapture(true);
              return;
            }
          } else {
            lockedFramesRef.current = 0;
            lastStableQuadRef.current = null;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [open, cameraReady, simActive, simSheetReady, lockingAndDecoding, executeInstantCapture]);

  const handleUploadPhoto = (file: File) => {
    if (!file.type.startsWith('image/') || captureInFlightRef.current) return;
    captureInFlightRef.current = true;
    setLockingAndDecoding(true);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        captureInFlightRef.current = false;
        setLockingAndDecoding(false);
        return;
      }
      stopCamera();
      setSimActive(false);
      let precomputedOptical: OmrOpticalPipelineResult | null = null;
      try {
        precomputedOptical = await processOmrSheetWithRegistrationMarks(reader.result, {
          questionCount,
          rollDigits,
          answerKeyMap,
        });
      } catch {
        precomputedOptical = null;
      }
      onConfirmCapture({
        imageDataUrl: reader.result,
        fileName: file.name,
        precomputedOptical,
        autoCaptured: false,
      });
      resetTracking();
      onClose();
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  const isLiveVisualReady = cameraReady || (simActive && simSheetReady);
  const allLocked = liveTrack.isPerfectlyAligned;
  const activeStrokeColor = allLocked ? '#10b981' : 'rgba(255, 255, 255, 0.42)';
  const activeRowColor = allLocked ? 'rgba(16, 185, 129, 0.48)' : 'rgba(148, 163, 184, 0.28)';

  const perimeterLines: Array<{
    key: PerimeterLineSlot;
    a: { x: number; y: number };
    b: { x: number; y: number };
  }> = [
    { key: 'top', a: frameQuad.tl, b: frameQuad.tr },
    { key: 'right', a: frameQuad.tr, b: frameQuad.br },
    { key: 'bottom', a: frameQuad.br, b: frameQuad.bl },
    { key: 'left', a: frameQuad.bl, b: frameQuad.tl },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="16-Point OMR Alignment Scanner"
      className="fixed inset-0 h-[100dvh] z-50 bg-slate-950 text-white flex flex-col select-none overflow-hidden"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadPhoto(f);
          e.target.value = '';
        }}
      />

      {/* MINIMAL SINGLE-ROW TOP BAR */}
      <header className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14 bg-slate-950/95 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            {isOr ? 'OMR ସ୍କାନର୍' : 'OMR Scanner'}
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">
            {targetLabel} ({questionCount}Q)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              allLocked ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            {lockingAndDecoding
              ? isOr
                ? 'ସ୍କାନ୍ ହେଉଛି...'
                : 'Scanning...'
              : allLocked
              ? isOr
                ? 'ପ୍ରସ୍ତୁତ'
                : 'Ready'
              : isOr
              ? 'ସିଟ୍ ମିଳାନ୍ତୁ'
              : 'Align sheet'}
          </span>

          {torchSupported && !simActive && (
            <button
              type="button"
              onClick={toggleTorch}
              aria-label={torchOn ? 'Turn off flash' : 'Turn on flash'}
              className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                torchOn
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Flashlight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setSimActive(false);
              resetTracking();
              onClose();
            }}
            aria-label="Close scanner"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* FULL-BLEED CAMERA STAGE WITH PURE 8-POINT PERIMETER ALIGNMENT FRAME */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 w-full bg-black overflow-hidden flex items-center justify-center"
      >
        {/* Unzoomed Wide-Angle Rear Camera Video */}
        <video
          ref={videoRef}
          playsInline
          muted
          onLoadedMetadata={() => {
            if (
              videoRef.current &&
              videoRef.current.videoWidth > 0 &&
              videoRef.current.videoHeight > 0
            ) {
              setVideoNaturalSize({
                width: videoRef.current.videoWidth,
                height: videoRef.current.videoHeight,
              });
            }
          }}
          className={`w-full h-full object-contain ${
            cameraReady && !simActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Live 8-Point Demo Canvas */}
        {simActive && (
          <canvas
            ref={simCanvasRef}
            className="absolute inset-0 w-full h-full object-contain"
          />
        )}

        {/* Instant Capture Shutter Flash */}
        {shutterFlash && (
          <div className="pointer-events-none absolute inset-0 bg-emerald-400/35 z-40 transition-opacity duration-150" />
        )}

        {/* Brief Instant Decoding State */}
        {lockingAndDecoding && (
          <div className="absolute inset-0 z-30 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold text-white">
              {isOr
                ? 'ସିଟ୍ ଯାଞ୍ଚ ଓ ସ୍କୋରିଂ ହେଉଛି...'
                : 'Scoring sheet...'}
            </p>
          </div>
        )}

        {/* Camera Fallback State (Zero Error Loops — Instant Switch to Demo or Upload) */}
        {!isLiveVisualReady && !lockingAndDecoding && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90">
            <div className="max-w-sm space-y-4">
              {cameraError ? (
                <p className="text-sm text-slate-300 leading-relaxed">{cameraError}</p>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                  <p className="text-sm text-slate-300">
                    {isOr ? 'କ୍ୟାମେରା ଆରମ୍ଭ ହେଉଛି...' : 'Initializing camera...'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {(onRequestFlatDemoSheet || onRequestDemoSheet) && (
                  <button
                    type="button"
                    onClick={startLiveDemo}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px]"
                  >
                    <Zap className="w-4 h-4" />
                    <span>{isOr ? 'ଲାଇଭ୍ 8-Point ଡେମୋ' : 'Run Live 8-Point Demo'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 px-4 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <Upload className="w-4 h-4" />
                  <span>{isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Photo'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* DYNAMIC 16-POINT MATRIX & ROW-LOCKED BOUNDING OVERLAY */}
        {isLiveVisualReady && !lockingAndDecoding && (
          <div
            style={{
              left: `${mediaRect.left}px`,
              top: `${mediaRect.top}px`,
              width: `${mediaRect.width}px`,
              height: `${mediaRect.height}px`,
            }}
            className="pointer-events-none absolute z-10"
          >
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="w-full h-full"
            >
              {/* Dynamic Roll Number Grid Bounding Box (auto-sizes for 2–5 roll digits) */}
              <polygon
                points={mappedOverlay.rollBoxPoly}
                fill={allLocked ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.03)'}
                stroke={allLocked ? 'rgba(16, 185, 129, 0.72)' : 'rgba(255, 255, 255, 0.35)'}
                strokeWidth="1.2"
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />

              {/* Dynamic Answer Columns & Precision Row-Locked Option Target Markers */}
              {mappedOverlay.columnBoxes.map((col) => (
                <g key={`col-${col.colIndex}`}>
                  <polygon
                    points={col.poly}
                    fill="none"
                    stroke={activeStrokeColor}
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />

                  {col.rows.map((row) => (
                    <g key={`row-${row.qNum}`}>
                      {/* Exact row center rail line & anchor tick so no row is skipped or shifted */}
                      <line
                        x1={row.leftPt.x}
                        y1={row.leftPt.y}
                        x2={row.rightPt.x}
                        y2={row.rightPt.y}
                        stroke={activeRowColor}
                        strokeWidth="0.7"
                        vectorEffect="non-scaling-stroke"
                      />
                      <circle
                        cx={row.leftPt.x}
                        cy={row.leftPt.y}
                        r="1.8"
                        fill={allLocked ? '#10b981' : 'rgba(255, 255, 255, 0.55)'}
                      />

                      {/* Option A / B / C / D target bounding circles locked to exact printed centers */}
                      {row.bubbles.map((b, bi) => (
                        <circle
                          key={`b-${row.qNum}-${bi}`}
                          cx={b.x}
                          cy={b.y}
                          r={b.r}
                          fill="none"
                          stroke={allLocked ? 'rgba(52, 211, 153, 0.78)' : 'rgba(255, 255, 255, 0.36)'}
                          strokeWidth="0.9"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </g>
                  ))}
                </g>
              ))}

              {/* 4 Perimeter Alignment Lines (5-Point Edge Lock Feedback) */}
              {perimeterLines.map((ln) => {
                const locked = liveTrack.lineStates[ln.key].locked;
                return (
                  <line
                    key={ln.key}
                    x1={ln.a.x * 1000}
                    y1={ln.a.y * 1000}
                    x2={ln.b.x * 1000}
                    y2={ln.b.y * 1000}
                    stroke={locked ? '#10b981' : 'rgba(255, 255, 255, 0.78)'}
                    strokeWidth={locked ? '3' : '2'}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}

              {/* Live Detected 16-Point Fiducial Dots on Sheet */}
              {OMR_16_POINT_FIDUCIALS.map((spec) => {
                const state = liveTrack.fiducial16States?.[spec.id];
                if (!state || !state.detected || !state.point) return null;
                return (
                  <circle
                    key={`live-16-${spec.id}`}
                    cx={state.point.x * 1000}
                    cy={state.point.y * 1000}
                    r={spec.kind === 'corner' ? 6 : spec.kind === 'midpoint' ? 5 : 4}
                    fill={state.matched ? '#10b981' : '#f59e0b'}
                    fillOpacity="0.92"
                  />
                );
              })}

              {/* All 16 Precision Perimeter Target Markers (4 corners + 4 midpoints + 8 quarter dots) */}
              {OMR_16_POINT_FIDUCIALS.map((spec) => {
                const pt = frameSixteenPoints[spec.id];
                const state = liveTrack.fiducial16States?.[spec.id];
                const matched = Boolean(state?.matched);
                const isCorner = spec.kind === 'corner';
                const isMid = spec.kind === 'midpoint';
                const outerR = isCorner ? 14 : isMid ? 10 : 7.5;
                const innerR = isCorner ? 4 : isMid ? 3 : 2.2;

                return (
                  <g key={`target-16-${spec.id}`}>
                    <circle
                      cx={pt.x * 1000}
                      cy={pt.y * 1000}
                      r={outerR}
                      fill={matched ? 'rgba(16, 185, 129, 0.28)' : 'rgba(2, 6, 23, 0.48)'}
                      stroke={matched ? '#10b981' : '#ffffff'}
                      strokeWidth={matched ? '2.8' : isCorner ? '2.2' : '1.6'}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx={pt.x * 1000}
                      cy={pt.y * 1000}
                      r={innerR}
                      fill={matched ? '#34d399' : '#ffffff'}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* MINIMAL BOTTOM BAR — ZERO COMPLEX PROMPTS */}
      <footer className="px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-slate-950/95 border-t border-slate-800/80 shrink-0">
        <div className="max-w-4xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200 px-3 py-2 text-xs font-semibold cursor-pointer min-h-[42px] whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଫଟୋ' : 'Upload'}</span>
            </button>
          </div>

          <div className="flex flex-col items-center justify-center gap-1 text-center">
            <button
              type="button"
              disabled={!isLiveVisualReady || lockingAndDecoding || !allLocked}
              onClick={() => {
                if (!allLocked) return;
                void executeInstantCapture(false);
              }}
              aria-label={isOr ? 'ସ୍କାନ୍ କରନ୍ତୁ' : 'Scan sheet'}
              className={`flex items-center justify-center w-12 h-12 rounded-full border-2 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                allLocked
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-white/70 bg-white/10 text-white'
              }`}
            >
              <Camera className="w-5 h-5" />
            </button>
            <p className="text-xs font-medium text-slate-300 whitespace-nowrap">
              {allLocked
                ? isOr
                  ? 'ସ୍କାନ୍ ହେଉଛି...'
                  : 'Locked — capturing'
                : isOr
                ? 'ସମ୍ପୂର୍ଣ୍ଣ OMR ସିଟ୍ ଫ୍ରେମ୍ ଭିତରେ ରଖନ୍ତୁ'
                : 'Fit full OMR sheet inside frame'}
            </p>
          </div>

          <div className="flex items-center justify-end">
            {(onRequestFlatDemoSheet || onRequestDemoSheet) && (
              <button
                type="button"
                onClick={simActive ? () => void startCamera() : startLiveDemo}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer min-h-[42px] whitespace-nowrap ${
                  simActive
                    ? 'border-emerald-500/70 bg-emerald-950/70 text-emerald-200'
                    : 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-emerald-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {simActive
                    ? isOr
                      ? 'କ୍ୟାମେରା'
                      : 'Camera'
                    : isOr
                    ? 'ଲାଇଭ୍ ଡେମୋ'
                    : 'Live Demo'}
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
