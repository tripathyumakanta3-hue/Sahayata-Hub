import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  Siren,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Camera,
  Gauge,
  OctagonAlert,
  Radio,
  Sparkles,
} from 'lucide-react';
import type {
  Language,
  TrafficCongestionLevel,
  TrafficDensityAnalysis,
  TrafficDirection,
} from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

export interface DemoDensityUpdate {
  level: 'LOW' | 'MEDIUM' | 'HEAVY';
  totalVehicles: number;
  greenSeconds: number;
  twoWheelers: number;
  carsAndAutos: number;
  busesAndTrucks: number;
  simulatedCamera?: boolean;
}

export interface SmartSignalSimulationProps {
  lang: Language;
  analysis: TrafficDensityAnalysis;
  monitoredLane: TrafficDirection;
  onChangeMonitoredLane: (dir: TrafficDirection) => void;
  bleConnected?: boolean;
  onSendBleCommands?: (commands: string[]) => void;
  onApplyDemoDensity?: (update: DemoDensityUpdate) => void;
  allRedHold?: boolean;
  onToggleAllRedHold?: (next: boolean) => void;
}

type PhasingMode = 'SEQUENTIAL_4' | 'PAIRED_NS_EW';
type LightState = 'GREEN' | 'AMBER' | 'RED';
type VehicleKind = 'TWO_WHEELER' | 'CAR' | 'BUS' | 'EMERGENCY';

interface ApproachVolume {
  twoWheelers: number;
  carsAndAutos: number;
  busesAndTrucks: number;
  emergencyVehicles: number;
}

interface SimVehicle {
  id: string;
  dir: TrafficDirection;
  laneSlot: 0 | 1; // 0 = inner lane, 1 = outer lane
  kind: VehicleKind;
  /** Progress along approach: 0 (edge) -> 185 (stop line) -> 600 (exit) */
  pos: number;
  speed: number;
  length: number;
  width: number;
}

const DIRECTIONS: TrafficDirection[] = ['NORTH', 'EAST', 'SOUTH', 'WEST'];
const AMBER_SECONDS = 3;

// Geometry constants for 600x600 SVG intersection coordinate system
const STOP_LINE_POS = 192;
const EXIT_POS = 640;

const BASE_OTHER_LANE_VOLUMES: Record<TrafficDirection, ApproachVolume> = {
  NORTH: { twoWheelers: 4, carsAndAutos: 4, busesAndTrucks: 1, emergencyVehicles: 0 },
  EAST: { twoWheelers: 7, carsAndAutos: 6, busesAndTrucks: 1, emergencyVehicles: 0 },
  SOUTH: { twoWheelers: 3, carsAndAutos: 4, busesAndTrucks: 0, emergencyVehicles: 0 },
  WEST: { twoWheelers: 6, carsAndAutos: 5, busesAndTrucks: 2, emergencyVehicles: 0 },
};

function directionLabel(dir: TrafficDirection, isOr: boolean): string {
  if (!isOr) {
    return dir === 'NORTH' ? 'North' : dir === 'EAST' ? 'East' : dir === 'SOUTH' ? 'South' : 'West';
  }
  return dir === 'NORTH' ? 'ଉତ୍ତର' : dir === 'EAST' ? 'ପୂର୍ବ' : dir === 'SOUTH' ? 'ଦକ୍ଷିଣ' : 'ପଶ୍ଚିମ';
}

function directionShort(dir: TrafficDirection, isOr: boolean): string {
  if (!isOr) return dir[0];
  return dir === 'NORTH' ? 'ଉ' : dir === 'EAST' ? 'ପୂ' : dir === 'SOUTH' ? 'ଦ' : 'ପ';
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
  return 'ଅତ୍ୟଧିକ';
}

function computeTotalVehicles(v: ApproachVolume): number {
  return v.twoWheelers + v.carsAndAutos + v.busesAndTrucks + v.emergencyVehicles;
}

const DIRECTION_TO_LANE_NUM: Record<TrafficDirection, number> = {
  NORTH: 1,
  EAST: 2,
  SOUTH: 3,
  WEST: 4,
};

function buildDemoDensityPayload(
  totalVehicles: number,
  explicitGreen?: number,
  simulatedCamera = false
): DemoDensityUpdate {
  const clamped = Math.max(2, Math.min(36, Math.round(totalVehicles)));
  const level: 'LOW' | 'MEDIUM' | 'HEAVY' =
    clamped <= 8 ? 'LOW' : clamped <= 19 ? 'MEDIUM' : 'HEAVY';
  const greenSeconds =
    explicitGreen ??
    (clamped <= 8 ? 5 : clamped <= 19 ? 10 : Math.min(25, Math.max(20, Math.round(10 + clamped * 0.4))));
  const twoWheelers = Math.max(1, Math.round(clamped * 0.48));
  const busesAndTrucks = clamped >= 12 ? Math.max(1, Math.round(clamped * 0.14)) : Math.round(clamped * 0.1);
  const carsAndAutos = Math.max(0, clamped - twoWheelers - busesAndTrucks);

  return {
    level,
    totalVehicles: twoWheelers + carsAndAutos + busesAndTrucks,
    greenSeconds,
    twoWheelers,
    carsAndAutos,
    busesAndTrucks,
    simulatedCamera,
  };
}

/**
 * Computes weighted Passenger Car Units (PCU) and synchronized adaptive green duration (5s–60s).
 */
function computeLaneMetrics(
  v: ApproachVolume,
  explicitRecommendedGreen?: number,
  explicitCongestion?: TrafficCongestionLevel
): {
  total: number;
  pcu: number;
  greenSeconds: number;
  congestion: TrafficCongestionLevel;
} {
  const total = computeTotalVehicles(v);
  const pcu = Math.round((v.twoWheelers * 0.5 + v.carsAndAutos * 1.0 + v.busesAndTrucks * 2.5 + v.emergencyVehicles * 1.5) * 10) / 10;

  let congestion: TrafficCongestionLevel;
  if (explicitCongestion) {
    congestion = explicitCongestion;
  } else if (pcu <= 7) {
    congestion = 'LOW';
  } else if (pcu <= 15) {
    congestion = 'MODERATE';
  } else if (pcu <= 24) {
    congestion = 'HIGH';
  } else {
    congestion = 'CRITICAL';
  }

  // Smooth adaptive formula: supports fast demo cycles (5s Low / 10s Medium / 20s Heavy) up to 60s
  const formulaGreen =
    total <= 8
      ? 5
      : total <= 18
      ? 10
      : Math.max(15, Math.min(60, Math.round(12 + pcu * 0.85)));
  const greenSeconds =
    typeof explicitRecommendedGreen === 'number' && explicitRecommendedGreen > 0
      ? Math.max(5, Math.min(60, Math.round(explicitRecommendedGreen)))
      : formulaGreen;

  return { total, pcu, greenSeconds, congestion };
}

function buildInitialVehiclesForLane(dir: TrafficDirection, vol: ApproachVolume): SimVehicle[] {
  const vehicles: SimVehicle[] = [];
  const total = computeTotalVehicles(vol);
  // Cap rendered SVG sprites per approach at 10 for crisp legibility while preserving category proportions
  const cap = Math.min(10, Math.max(1, total));
  const kinds: VehicleKind[] = [];

  if (vol.emergencyVehicles > 0) {
    kinds.push('EMERGENCY');
  }

  const remainingSlots = Math.max(0, cap - kinds.length);
  const nonEmTotal = Math.max(1, vol.twoWheelers + vol.carsAndAutos + vol.busesAndTrucks);
  const busCount = Math.min(remainingSlots, Math.round((vol.busesAndTrucks / nonEmTotal) * remainingSlots));
  const carCount = Math.min(remainingSlots - busCount, Math.round((vol.carsAndAutos / nonEmTotal) * remainingSlots));
  const bikeCount = Math.max(0, remainingSlots - busCount - carCount);

  for (let i = 0; i < busCount; i++) kinds.push('BUS');
  for (let i = 0; i < carCount; i++) kinds.push('CAR');
  for (let i = 0; i < bikeCount; i++) kinds.push('TWO_WHEELER');

  let slot0Cursor = STOP_LINE_POS - 16;
  let slot1Cursor = STOP_LINE_POS - 22;

  kinds.forEach((kind, idx) => {
    const laneSlot: 0 | 1 = kind === 'EMERGENCY' ? 0 : (idx % 2) as 0 | 1;
    const length = kind === 'BUS' ? 28 : kind === 'EMERGENCY' ? 23 : kind === 'CAR' ? 18 : 11;
    const width = kind === 'BUS' ? 11 : kind === 'EMERGENCY' ? 10 : kind === 'CAR' ? 9.5 : 5.5;
    const speed = kind === 'EMERGENCY' ? 108 : kind === 'TWO_WHEELER' ? 84 : kind === 'CAR' ? 76 : 58;

    let pos: number;
    if (laneSlot === 0) {
      pos = slot0Cursor;
      slot0Cursor -= length + 10;
    } else {
      pos = slot1Cursor;
      slot1Cursor -= length + 10;
    }

    vehicles.push({
      id: `${dir}-${idx}-${kind}`,
      dir,
      laneSlot,
      kind,
      pos,
      speed,
      length,
      width,
    });
  });

  return vehicles;
}

/**
 * Converts a vehicle's 1D progress along its incoming approach (left-hand Indian driving rule!)
 * into SVG (x, y, rotationDeg) coordinates inside the 600x600 intersection canvas.
 *
 * Indian Left-Hand Traffic Geometry (Road centerlines at x=300, y=300; road half-width = 72):
 * - NORTH approach (heading South ↓): Left side of driver = EAST half of N road (x = 318 inner, 344 outer)
 * - SOUTH approach (heading North ↑): Left side of driver = WEST half of S road (x = 282 inner, 256 outer)
 * - EAST approach  (heading West  ←): Left side of driver = SOUTH half of E road (y = 318 inner, 344 outer)
 * - WEST approach  (heading East  →): Left side of driver = NORTH half of W road (y = 282 inner, 256 outer)
 */
function vehicleToSvgTransform(v: SimVehicle): { x: number; y: number; angle: number } {
  const offset = v.laneSlot === 0 ? 19 : 45;
  switch (v.dir) {
    case 'NORTH':
      // Moves from y=0 downwards toward y=600 on left-hand carriageway (x = 300 + offset)
      return { x: 300 + offset, y: v.pos, angle: 90 };
    case 'SOUTH':
      // Moves from y=600 upwards toward y=0 on left-hand carriageway (x = 300 - offset)
      return { x: 300 - offset, y: 600 - v.pos, angle: -90 };
    case 'EAST':
      // Moves from x=600 leftwards toward x=0 on left-hand carriageway (y = 300 + offset)
      return { x: 600 - v.pos, y: 300 + offset, angle: 180 };
    case 'WEST':
      // Moves from x=0 rightwards toward x=600 on left-hand carriageway (y = 300 - offset)
      return { x: v.pos, y: 300 - offset, angle: 0 };
  }
}

export function SmartSignalSimulation({
  lang,
  analysis,
  monitoredLane,
  onChangeMonitoredLane,
  bleConnected = false,
  onSendBleCommands,
  onApplyDemoDensity,
  allRedHold = false,
  onToggleAllRedHold,
}: SmartSignalSimulationProps) {
  const isOr = lang === 'or';

  // Simulation controls
  const [phasingMode, setPhasingMode] = useState<PhasingMode>('PAIRED_NS_EW');
  const [running, setRunning] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [showVolumeControls, setShowVolumeControls] = useState(false);

  // Per-approach vehicle volume state (monitoredLane stays synced with Gemini Vision / Demo controls)
  const [customOtherVolumes, setCustomOtherVolumes] = useState<Record<TrafficDirection, ApproachVolume>>(
    () => ({ ...BASE_OTHER_LANE_VOLUMES })
  );

  // Active signal phase state
  const [activePhaseIndex, setActivePhaseIndex] = useState<number>(0);
  const [phaseLight, setPhaseLight] = useState<'GREEN' | 'AMBER'>('GREEN');
  const [secondsLeft, setSecondsLeft] = useState<number>(
    Math.max(5, Math.min(60, Math.round(analysis.recommendedGreenSeconds || 10)))
  );
  const [emergencyOverride, setEmergencyOverride] = useState<boolean>(
    analysis.emergencyVehicles > 0 || analysis.emergencyType !== 'NONE'
  );
  const [corridorTargetLane, setCorridorTargetLane] = useState<TrafficDirection>(monitoredLane);
  const [clearedCount, setClearedCount] = useState<number>(0);
  const lastBleSignatureRef = useRef<string>('');
  const onSendBleRef = useRef(onSendBleCommands);
  onSendBleRef.current = onSendBleCommands;

  // Build synchronized 4-approach volume map
  const laneVolumes = useMemo<Record<TrafficDirection, ApproachVolume>>(() => {
    return {
      NORTH:
        monitoredLane === 'NORTH'
          ? {
              twoWheelers: analysis.twoWheelers,
              carsAndAutos: analysis.carsAndAutos,
              busesAndTrucks: analysis.busesAndTrucks,
              emergencyVehicles: analysis.emergencyVehicles,
            }
          : customOtherVolumes.NORTH,
      EAST:
        monitoredLane === 'EAST'
          ? {
              twoWheelers: analysis.twoWheelers,
              carsAndAutos: analysis.carsAndAutos,
              busesAndTrucks: analysis.busesAndTrucks,
              emergencyVehicles: analysis.emergencyVehicles,
            }
          : customOtherVolumes.EAST,
      SOUTH:
        monitoredLane === 'SOUTH'
          ? {
              twoWheelers: analysis.twoWheelers,
              carsAndAutos: analysis.carsAndAutos,
              busesAndTrucks: analysis.busesAndTrucks,
              emergencyVehicles: analysis.emergencyVehicles,
            }
          : customOtherVolumes.SOUTH,
      WEST:
        monitoredLane === 'WEST'
          ? {
              twoWheelers: analysis.twoWheelers,
              carsAndAutos: analysis.carsAndAutos,
              busesAndTrucks: analysis.busesAndTrucks,
              emergencyVehicles: analysis.emergencyVehicles,
            }
          : customOtherVolumes.WEST,
    };
  }, [analysis, customOtherVolumes, monitoredLane]);

  // Compute adaptive metrics & synchronized timing plan for each approach
  const laneMetrics = useMemo(() => {
    return {
      NORTH: computeLaneMetrics(
        laneVolumes.NORTH,
        monitoredLane === 'NORTH' ? analysis.recommendedGreenSeconds : undefined,
        monitoredLane === 'NORTH' ? analysis.congestionLevel : undefined
      ),
      EAST: computeLaneMetrics(
        laneVolumes.EAST,
        monitoredLane === 'EAST' ? analysis.recommendedGreenSeconds : undefined,
        monitoredLane === 'EAST' ? analysis.congestionLevel : undefined
      ),
      SOUTH: computeLaneMetrics(
        laneVolumes.SOUTH,
        monitoredLane === 'SOUTH' ? analysis.recommendedGreenSeconds : undefined,
        monitoredLane === 'SOUTH' ? analysis.congestionLevel : undefined
      ),
      WEST: computeLaneMetrics(
        laneVolumes.WEST,
        monitoredLane === 'WEST' ? analysis.recommendedGreenSeconds : undefined,
        monitoredLane === 'WEST' ? analysis.congestionLevel : undefined
      ),
    };
  }, [analysis.congestionLevel, analysis.recommendedGreenSeconds, laneVolumes, monitoredLane]);

  // Synchronized Phase Definitions (either 4 sequential phases or 2 paired N-S / E-W phases)
  const phases = useMemo(() => {
    if (phasingMode === 'PAIRED_NS_EW') {
      const nsGreen = Math.max(laneMetrics.NORTH.greenSeconds, laneMetrics.SOUTH.greenSeconds);
      const ewGreen = Math.max(laneMetrics.EAST.greenSeconds, laneMetrics.WEST.greenSeconds);
      return [
        {
          id: 'NS',
          lanes: ['NORTH', 'SOUTH'] as TrafficDirection[],
          labelEn: 'North + South',
          labelOr: 'ଉତ୍ତର + ଦକ୍ଷିଣ',
          greenSeconds: nsGreen,
        },
        {
          id: 'EW',
          lanes: ['EAST', 'WEST'] as TrafficDirection[],
          labelEn: 'East + West',
          labelOr: 'ପୂର୍ବ + ପଶ୍ଚିମ',
          greenSeconds: ewGreen,
        },
      ];
    }

    return DIRECTIONS.map((dir) => ({
      id: dir,
      lanes: [dir] as TrafficDirection[],
      labelEn: directionLabel(dir, false),
      labelOr: directionLabel(dir, true),
      greenSeconds: laneMetrics[dir].greenSeconds,
    }));
  }, [laneMetrics, phasingMode]);

  const safePhaseIdx = activePhaseIndex % phases.length;
  const currentPhase = phases[safePhaseIdx];
  const totalCycleSeconds = useMemo(
    () => phases.reduce((sum, p) => sum + p.greenSeconds + AMBER_SECONDS, 0),
    [phases]
  );

  // Keep corridorTargetLane synced when monitoredLane changes while not locked in override
  useEffect(() => {
    if (!emergencyOverride) {
      setCorridorTargetLane(monitoredLane);
    }
  }, [emergencyOverride, monitoredLane]);

  // When Gemini Vision analysis or monitoredLane changes, synchronize the controller immediately!
  useEffect(() => {
    const hasEmergency = analysis.emergencyVehicles > 0 || analysis.emergencyType !== 'NONE';
    const targetIdx =
      phasingMode === 'PAIRED_NS_EW'
        ? monitoredLane === 'NORTH' || monitoredLane === 'SOUTH'
          ? 0
          : 1
        : DIRECTIONS.indexOf(monitoredLane);

    setActivePhaseIndex(targetIdx);
    setPhaseLight('GREEN');
    setEmergencyOverride(hasEmergency);
    if (hasEmergency) {
      setCorridorTargetLane(monitoredLane);
    }
    setSecondsLeft(
      hasEmergency
        ? 30
        : phases[targetIdx]?.greenSeconds ??
            Math.max(5, Math.min(60, Math.round(analysis.recommendedGreenSeconds || 10)))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, monitoredLane, phasingMode]);

  // Synchronized countdown timer tick
  useEffect(() => {
    if (!running || emergencyOverride || allRedHold) return;

    const tickMs = speedMultiplier === 2 ? 500 : 1000;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        if (phaseLight === 'GREEN') {
          setPhaseLight('AMBER');
          return AMBER_SECONDS;
        }

        const nextIdx = (safePhaseIdx + 1) % phases.length;
        setActivePhaseIndex(nextIdx);
        setPhaseLight('GREEN');
        return phases[nextIdx].greenSeconds;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [running, emergencyOverride, allRedHold, speedMultiplier, phaseLight, safePhaseIdx, phases]);

  // Determine exact signal light state for each direction
  const laneLights = useMemo<Record<TrafficDirection, LightState>>(() => {
    const map: Record<TrafficDirection, LightState> = {
      NORTH: 'RED',
      EAST: 'RED',
      SOUTH: 'RED',
      WEST: 'RED',
    };

    if (allRedHold) {
      return map;
    }

    if (emergencyOverride) {
      map[corridorTargetLane] = 'GREEN';
      return map;
    }

    for (const dir of currentPhase.lanes) {
      map[dir] = phaseLight;
    }
    return map;
  }, [allRedHold, corridorTargetLane, currentPhase.lanes, emergencyOverride, phaseLight]);

  // ============================================================================
  // REAL-TIME ESP32 BLE HARDWARE SYNCHRONIZATION
  // Immediately sends clean serial/BLE commands on every signal transition
  // (e.g., ALL:RED, LANE1:GREEN:10, LANE1:YELLOW:3, LANE2:RED).
  // ============================================================================
  const activeDurationForBle = emergencyOverride
    ? 30
    : phaseLight === 'AMBER'
    ? AMBER_SECONDS
    : currentPhase.greenSeconds;

  const bleStateSignature = `${allRedHold ? 'HOLD' : emergencyOverride ? `SOS:${corridorTargetLane}` : `${currentPhase.id}:${phaseLight}:${activeDurationForBle}`}|${laneLights.NORTH}-${laneLights.EAST}-${laneLights.SOUTH}-${laneLights.WEST}|${bleConnected ? '1' : '0'}`;

  useEffect(() => {
    if (!onSendBleRef.current) return;
    if (lastBleSignatureRef.current === bleStateSignature) return;
    lastBleSignatureRef.current = bleStateSignature;

    if (allRedHold) {
      onSendBleRef.current(['ALL:RED']);
      return;
    }

    const cmds: string[] = [];

    if (emergencyOverride) {
      // Turn all lanes RED first, then immediately open target VIP/Ambulance lane GREEN
      const targetNum = DIRECTION_TO_LANE_NUM[corridorTargetLane];
      cmds.push('ALL:RED');
      cmds.push(`LANE${targetNum}:GREEN:30`);
      onSendBleRef.current(cmds);
      return;
    }

    // Send RED commands first for safety interlock, then active YELLOW/GREEN with duration
    for (const dir of DIRECTIONS) {
      const laneNum = DIRECTION_TO_LANE_NUM[dir];
      if (laneLights[dir] === 'RED') {
        cmds.push(`LANE${laneNum}:RED`);
      }
    }
    for (const dir of DIRECTIONS) {
      const laneNum = DIRECTION_TO_LANE_NUM[dir];
      const light = laneLights[dir];
      if (light === 'GREEN') {
        cmds.push(`LANE${laneNum}:GREEN:${activeDurationForBle}`);
      } else if (light === 'AMBER') {
        cmds.push(`LANE${laneNum}:YELLOW:${AMBER_SECONDS}`);
      }
    }

    if (cmds.length > 0) {
      onSendBleRef.current(cmds);
    }
  }, [activeDurationForBle, allRedHold, bleStateSignature, corridorTargetLane, emergencyOverride, laneLights]);

  // Compute exact synchronized wait time (seconds until GREEN) for RED approaches
  const laneCountdowns = useMemo<Record<TrafficDirection, { label: string; isWait: boolean }>>(() => {
    const out = {} as Record<TrafficDirection, { label: string; isWait: boolean }>;

    for (const dir of DIRECTIONS) {
      if (allRedHold) {
        out[dir] = { label: 'STOP', isWait: true };
        continue;
      }

      if (emergencyOverride) {
        out[dir] =
          dir === corridorTargetLane
            ? { label: 'VIP/SOS', isWait: false }
            : { label: isOr ? 'ରହନ୍ତୁ' : 'HOLD', isWait: true };
        continue;
      }

      if (currentPhase.lanes.includes(dir)) {
        out[dir] = { label: `${secondsLeft}s`, isWait: false };
        continue;
      }

      // Accumulate remaining time in current phase + intervening phases before this direction turns green
      let wait = phaseLight === 'GREEN' ? secondsLeft + AMBER_SECONDS : secondsLeft;
      for (let step = 1; step < phases.length; step++) {
        const candidate = phases[(safePhaseIdx + step) % phases.length];
        if (candidate.lanes.includes(dir)) break;
        wait += candidate.greenSeconds + AMBER_SECONDS;
      }
      out[dir] = { label: `${wait}s`, isWait: true };
    }

    return out;
  }, [allRedHold, corridorTargetLane, currentPhase.lanes, emergencyOverride, isOr, phaseLight, phases, safePhaseIdx, secondsLeft]);

  // ============================================================================
  // LIVE ANIMATED VEHICLE SIMULATION ENGINE (60fps SVG Vehicle Sprites)
  // ============================================================================
  const [vehicles, setVehicles] = useState<SimVehicle[]>(() => [
    ...buildInitialVehiclesForLane('NORTH', laneVolumes.NORTH),
    ...buildInitialVehiclesForLane('EAST', laneVolumes.EAST),
    ...buildInitialVehiclesForLane('SOUTH', laneVolumes.SOUTH),
    ...buildInitialVehiclesForLane('WEST', laneVolumes.WEST),
  ]);

  const laneLightsRef = useRef(laneLights);
  laneLightsRef.current = laneLights;
  const runningRef = useRef(running);
  runningRef.current = running;
  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;

  // Rebuild lane vehicle sprites whenever volume profile changes significantly
  const volumeSignature = `${laneVolumes.NORTH.twoWheelers}-${laneVolumes.NORTH.carsAndAutos}-${laneVolumes.NORTH.busesAndTrucks}-${laneVolumes.NORTH.emergencyVehicles}|${laneVolumes.EAST.twoWheelers}-${laneVolumes.EAST.carsAndAutos}-${laneVolumes.EAST.busesAndTrucks}|${laneVolumes.SOUTH.twoWheelers}-${laneVolumes.SOUTH.carsAndAutos}-${laneVolumes.SOUTH.busesAndTrucks}|${laneVolumes.WEST.twoWheelers}-${laneVolumes.WEST.carsAndAutos}-${laneVolumes.WEST.busesAndTrucks}|${monitoredLane}`;

  useEffect(() => {
    setVehicles([
      ...buildInitialVehiclesForLane('NORTH', laneVolumes.NORTH),
      ...buildInitialVehiclesForLane('EAST', laneVolumes.EAST),
      ...buildInitialVehiclesForLane('SOUTH', laneVolumes.SOUTH),
      ...buildInitialVehiclesForLane('WEST', laneVolumes.WEST),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volumeSignature]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (runningRef.current) {
        const lights = laneLightsRef.current;
        const mult = speedRef.current;
        let clearedThisFrame = 0;

        setVehicles((prev) => {
          // Group by (dir, laneSlot) sorted front-to-back by highest pos so following cars keep safe gap
          const buckets = new Map<string, SimVehicle[]>();
          for (const v of prev) {
            const key = `${v.dir}:${v.laneSlot}`;
            const arr = buckets.get(key);
            if (arr) arr.push(v);
            else buckets.set(key, [v]);
          }

          const nextAll: SimVehicle[] = [];

          buckets.forEach((group) => {
            group.sort((a, b) => b.pos - a.pos);
            let frontBoundary = Infinity;

            for (const v of group) {
              const light = lights[v.dir];
              const nosePos = v.pos + v.length / 2;
              const alreadyInBox = nosePos > STOP_LINE_POS + 6;
              const mustStopAtLine = (light === 'RED' || light === 'AMBER') && !alreadyInBox;

              let targetPos = v.pos + v.speed * mult * dt;

              // Respect white stop line on RED/AMBER
              if (mustStopAtLine) {
                const maxStopPos = STOP_LINE_POS - v.length / 2 - 4;
                if (targetPos > maxStopPos) {
                  targetPos = Math.max(v.pos, maxStopPos);
                }
              }

              // Keep safe bumper-to-bumper spacing behind vehicle ahead in same lane
              const maxFollowPos = frontBoundary - v.length / 2 - 8;
              if (targetPos > maxFollowPos) {
                targetPos = Math.min(targetPos, Math.max(v.pos, maxFollowPos));
              }

              let wrappedPos = targetPos;
              if (wrappedPos > EXIT_POS) {
                clearedThisFrame += 1;
                // Re-enter cleanly behind tail of this lane
                const tailPos = group.reduce((minP, item) => Math.min(minP, item.pos), 0);
                wrappedPos = Math.min(-24, tailPos - v.length - 18);
              }

              frontBoundary = wrappedPos - v.length / 2;
              nextAll.push({ ...v, pos: wrappedPos });
            }
          });

          return nextAll;
        });

        if (clearedThisFrame > 0) {
          setClearedCount((c) => c + clearedThisFrame);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Timeline progress calculation
  const cycleElapsed = useMemo(() => {
    if (emergencyOverride) return 0;
    let elapsed = 0;
    for (let i = 0; i < safePhaseIdx; i++) {
      elapsed += phases[i].greenSeconds + AMBER_SECONDS;
    }
    const curTotal = currentPhase.greenSeconds + AMBER_SECONDS;
    const remainingInCur = phaseLight === 'GREEN' ? secondsLeft + AMBER_SECONDS : secondsLeft;
    elapsed += Math.max(0, curTotal - remainingInCur);
    return elapsed;
  }, [currentPhase.greenSeconds, emergencyOverride, phaseLight, phases, safePhaseIdx, secondsLeft]);

  const handleStepNextPhase = () => {
    onToggleAllRedHold?.(false);
    setEmergencyOverride(false);
    const nextIdx = (safePhaseIdx + 1) % phases.length;
    setActivePhaseIndex(nextIdx);
    setPhaseLight('GREEN');
    setSecondsLeft(phases[nextIdx].greenSeconds);
  };

  const handleToggleEmergencyCorridor = (targetDir?: TrafficDirection) => {
    onToggleAllRedHold?.(false);
    const chosen = targetDir ?? corridorTargetLane;
    if (emergencyOverride && (!targetDir || targetDir === corridorTargetLane)) {
      setEmergencyOverride(false);
      setSecondsLeft(currentPhase.greenSeconds);
    } else {
      setCorridorTargetLane(chosen);
      setEmergencyOverride(true);
      setPhaseLight('GREEN');
      setSecondsLeft(30);
    }
  };

  const handleApplyDensityPreset = (level: 'LOW' | 'MEDIUM' | 'HEAVY') => {
    onToggleAllRedHold?.(false);
    setEmergencyOverride(false);
    const presetConfig =
      level === 'LOW'
        ? { vehicles: 4, green: 5 }
        : level === 'MEDIUM'
        ? { vehicles: 14, green: 10 }
        : { vehicles: 28, green: 20 };
    onApplyDemoDensity?.(buildDemoDensityPayload(presetConfig.vehicles, presetConfig.green, false));
  };

  const handleMonitoredSliderChange = (nextTotal: number) => {
    onToggleAllRedHold?.(false);
    setEmergencyOverride(false);
    onApplyDemoDensity?.(buildDemoDensityPayload(nextTotal, undefined, false));
  };

  const handleSimulateCameraCount = () => {
    onToggleAllRedHold?.(false);
    setEmergencyOverride(false);
    // Cycle realistically across Low (3-6), Medium (11-17), and Heavy (23-32) so judges see instant green-time changes
    const currentTotal = laneMetrics[monitoredLane].total;
    const bands = [
      { min: 3, max: 6, green: 5 },
      { min: 11, max: 17, green: 10 },
      { min: 23, max: 32, green: 20 },
    ];
    const currentBandIdx = currentTotal <= 8 ? 0 : currentTotal <= 19 ? 1 : 2;
    const nextBand = bands[(currentBandIdx + 1) % bands.length];
    const simulatedTotal =
      nextBand.min + Math.floor(Math.random() * (nextBand.max - nextBand.min + 1));
    onApplyDemoDensity?.(buildDemoDensityPayload(simulatedTotal, nextBand.green, true));
  };

  const handleAdjustOtherLaneTotal = (dir: TrafficDirection, newTotal: number) => {
    if (dir === monitoredLane) return;
    const clamped = Math.max(1, Math.min(40, Math.round(newTotal)));
    const twoWheelers = Math.round(clamped * 0.45);
    const busesAndTrucks = Math.max(0, Math.round(clamped * 0.12));
    const carsAndAutos = Math.max(0, clamped - twoWheelers - busesAndTrucks);
    setCustomOtherVolumes((prev) => ({
      ...prev,
      [dir]: {
        twoWheelers,
        carsAndAutos,
        busesAndTrucks,
        emergencyVehicles: 0,
      },
    }));
  };

  const totalIntersectionVehicles =
    laneMetrics.NORTH.total +
    laneMetrics.EAST.total +
    laneMetrics.SOUTH.total +
    laneMetrics.WEST.total;

  const speechSummary = isOr
    ? emergencyOverride
      ? `ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍ ସିମୁଲେସନ୍: ${directionLabel(monitoredLane, true)} ଲେନ୍‌ରେ ଜରୁରୀ ଗ୍ରୀନ୍ କରିଡର୍ ସକ୍ରିୟ ଅଛି। ଅନ୍ୟ ସମସ୍ତ ଲେନ୍ ଲାଲ୍ ରଖାଯାଇଛି।`
      : `୪-ମୁଖୀ ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍ ସିମୁଲେସନ୍: ମୋଟ ${totalIntersectionVehicles} ଟି ଯାନ ଚିହ୍ନଟ। ବର୍ତ୍ତମାନ ${currentPhase.labelOr} ଲେନ୍ ${phaseLight === 'GREEN' ? 'ସବୁଜ' : 'ହଳଦିଆ'} ଅଛି, ${secondsLeft} ସେକେଣ୍ଡ୍ ବାକି। ସମ୍ପୂର୍ଣ୍ଣ ଚକ୍ର ${totalCycleSeconds} ସେକେଣ୍ଡ୍।`
    : emergencyOverride
    ? `Smart Signal Simulation: Emergency Green Corridor is active on the ${directionLabel(monitoredLane, false)} approach. All perpendicular lanes are held red.`
    : `Four-way Smart Signal Simulation: ${totalIntersectionVehicles} total vehicles across all approaches. ${currentPhase.labelEn} is currently ${phaseLight.toLowerCase()} with ${secondsLeft} seconds remaining in a ${totalCycleSeconds} second synchronized cycle.`;

  return (
    <section className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
      {/* Header & Simulation Playback Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-base sm:text-lg font-bold text-stone-900">
            {isOr ? 'ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍ ସିମୁଲେସନ୍ · ୪-ମୁଖୀ ଛକ ମାନଚିତ୍ର' : 'Smart Signal Simulation · 4-Way Intersection Map'}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-600">
            <span>
              {isOr ? `ମୋଟ ଯାନ: ${totalIntersectionVehicles}` : `Junction Volume: ${totalIntersectionVehicles} vehicles`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {isOr ? `ସମ୍ପୂର୍ଣ୍ଣ ଚକ୍ର: ${totalCycleSeconds}s` : `Sync Cycle: ${totalCycleSeconds}s`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-emerald-700 font-semibold">
              {isOr ? `ଅତିକ୍ରମ: ${clearedCount}` : `Cleared: ${clearedCount}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? (isOr ? 'ବିରାମ' : 'Pause') : isOr ? 'ଚାଲୁ' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={handleStepNextPhase}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>{isOr ? 'ପରବର୍ତ୍ତୀ' : 'Next Phase'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
            className={`inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] rounded-lg border text-xs font-mono-tabular font-bold cursor-pointer whitespace-nowrap ${
              speedMultiplier === 2
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
            title={isOr ? 'ସିମୁଲେସନ୍ ଗତି' : 'Simulation speed'}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{speedMultiplier}×</span>
          </button>

          <ReadAloudButton text={speechSummary} lang={lang} />
        </div>
      </div>

      {/* LIVE HARDWARE DEMO CONTROLS: Density Presets + Slider + Camera Sim + VIP/Ambulance Override */}
      <div className="rounded-xl border border-stone-200 bg-stone-50/85 p-3.5 space-y-3.5">
        {/* Row 1: Traffic Density Presets + Simulate Vehicle Camera Count */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-stone-700 mr-1">
              {isOr ? 'ଟ୍ରାଫିକ୍ ଘନତ୍ୱ:' : 'Density Presets:'}
            </span>
            <button
              type="button"
              onClick={() => handleApplyDensityPreset('LOW')}
              className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                laneMetrics[monitoredLane].greenSeconds <= 6 && !emergencyOverride && !allRedHold
                  ? 'bg-emerald-700 text-white border-emerald-800'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-emerald-50'
              }`}
            >
              {isOr ? 'କମ୍ (5s ସବୁଜ)' : 'Low Traffic · 5s'}
            </button>
            <button
              type="button"
              onClick={() => handleApplyDensityPreset('MEDIUM')}
              className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                laneMetrics[monitoredLane].greenSeconds >= 7 &&
                laneMetrics[monitoredLane].greenSeconds <= 14 &&
                !emergencyOverride &&
                !allRedHold
                  ? 'bg-amber-600 text-white border-amber-700'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-amber-50'
              }`}
            >
              {isOr ? 'ମଧ୍ୟମ (10s ସବୁଜ)' : 'Medium · 10s'}
            </button>
            <button
              type="button"
              onClick={() => handleApplyDensityPreset('HEAVY')}
              className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                laneMetrics[monitoredLane].greenSeconds >= 15 && !emergencyOverride && !allRedHold
                  ? 'bg-rose-700 text-white border-rose-800'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-rose-50'
              }`}
            >
              {isOr ? 'ଅତ୍ୟଧିକ ଭିଡ଼ (20s ସବୁଜ)' : 'Heavy Congestion · 20s'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSimulateCameraCount}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {isOr ? 'ଯାନ କ୍ୟାମେରା ଗଣନା ସିମୁଲେଟ୍' : 'Simulate Vehicle Camera Count'}
            </span>
          </button>
        </div>

        {/* Row 2: Live Monitored Lane Density Slider */}
        <div className="bg-white border border-stone-200/90 rounded-lg px-3 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label htmlFor="monitored-density-slider" className="font-bold text-stone-800">
              {isOr
                ? `Lane ${DIRECTION_TO_LANE_NUM[monitoredLane]} (${directionLabel(monitoredLane, true)}) ଯାନ ଘନତ୍ୱ ସ୍ଲାଇଡର୍`
                : `Lane ${DIRECTION_TO_LANE_NUM[monitoredLane]} (${directionLabel(monitoredLane, false)}) Live Vehicle Density Slider`}
            </label>
            <span className="font-mono-tabular text-stone-700">
              <strong className="text-stone-950">{laneMetrics[monitoredLane].total}</strong>{' '}
              {isOr ? 'ଯାନ' : 'vehicles'} ·{' '}
              <strong className="text-emerald-700">
                {laneMetrics[monitoredLane].greenSeconds}s {isOr ? 'ସବୁଜ' : 'Green'}
              </strong>
            </span>
          </div>
          <input
            id="monitored-density-slider"
            type="range"
            min={2}
            max={36}
            value={Math.max(2, Math.min(36, laneMetrics[monitoredLane].total))}
            onChange={(e) => handleMonitoredSliderChange(Number(e.target.value))}
            className="w-full accent-indigo-700 cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] text-stone-500 font-mono-tabular">
            <span>2–8 veh → 5s Green</span>
            <span>9–19 veh → 10s Green</span>
            <span>20–36 veh → 20s+ Green</span>
          </div>
        </div>

        {/* Row 3: VIP / Ambulance Green Corridor Override + ALL:RED Safety Stop */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-stone-200/80">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={isOr ? 'ଗ୍ରୀନ୍ କରିଡର୍ ଲେନ୍' : 'Green Corridor Target Lane'}
              value={corridorTargetLane}
              onChange={(e) => {
                const dir = e.target.value as TrafficDirection;
                setCorridorTargetLane(dir);
                if (emergencyOverride) {
                  handleToggleEmergencyCorridor(dir);
                }
              }}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 min-h-[40px] text-xs font-bold text-stone-900"
            >
              {DIRECTIONS.map((dir) => (
                <option key={`vip-${dir}`} value={dir}>
                  {`Lane ${DIRECTION_TO_LANE_NUM[dir]} · ${directionLabel(dir, isOr)}`}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleToggleEmergencyCorridor()}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                emergencyOverride
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-rose-700 hover:bg-rose-800 text-white'
              }`}
            >
              <Siren className="w-4 h-4 shrink-0" />
              <span>
                {emergencyOverride
                  ? isOr
                    ? 'VIP / ଆମ୍ବୁଲାନ୍ସ କରିଡର୍ ବନ୍ଦ କରନ୍ତୁ'
                    : 'Release VIP / Ambulance Corridor'
                  : isOr
                  ? 'VIP / ଆମ୍ବୁଲାନ୍ସ ଗ୍ରୀନ୍ କରିଡର୍ ଓଭରରାଇଡ୍'
                  : 'VIP / Ambulance Green Corridor Override'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !allRedHold;
              if (next) setEmergencyOverride(false);
              onToggleAllRedHold?.(next);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
              allRedHold
                ? 'bg-rose-950 text-white border-rose-950'
                : 'bg-white text-rose-800 border-rose-300 hover:bg-rose-50'
            }`}
          >
            <OctagonAlert className="w-3.5 h-3.5 shrink-0" />
            <span>
              {allRedHold
                ? isOr
                  ? 'ALL:RED ସକ୍ରିୟ (ପୁନଃଚାଲୁ)'
                  : 'ALL:RED Active · Resume'
                : 'ALL:RED Hold'}
            </span>
          </button>
        </div>
      </div>

      {/* Mode Switcher + Monitored AI Camera Approach Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-stone-50 border border-stone-200/80 rounded-lg p-2">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-200/70">
          <button
            type="button"
            onClick={() => setPhasingMode('PAIRED_NS_EW')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              phasingMode === 'PAIRED_NS_EW'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {isOr ? 'ଯୁଗ୍ମ N-S / E-W (2-Lane ESP32)' : 'Paired N-S / E-W (2-Lane ESP32)'}
          </button>
          <button
            type="button"
            onClick={() => setPhasingMode('SEQUENTIAL_4')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              phasingMode === 'SEQUENTIAL_4'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {isOr ? '୪-ପର୍ଯ୍ୟାୟ କ୍ରମିକ' : '4-Phase Sequential'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
            <Camera className="w-3.5 h-3.5 text-emerald-700" />
            {isOr ? 'AI କ୍ୟାମେରା:' : 'AI Feed Lane:'}
          </span>
          <div className="flex items-center gap-1">
            {DIRECTIONS.map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => onChangeMonitoredLane(dir)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  monitoredLane === dir
                    ? 'bg-slate-900 text-white'
                    : 'text-stone-600 hover:bg-stone-200/80'
                }`}
              >
                {`L${DIRECTION_TO_LANE_NUM[dir]} ${directionLabel(dir, isOr)}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ALL:RED Emergency Hold Banner */}
      {allRedHold && (
        <div className="bg-rose-950 text-rose-50 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
            <OctagonAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              {isOr
                ? 'ALL:RED ଜରୁରୀ ରୋକ ସକ୍ରିୟ — ସମସ୍ତ ଲେନ୍ ଲାଲ୍ (ESP32 LED ସିଙ୍କ୍)'
                : 'ALL:RED SAFETY HOLD ACTIVE — All 4 Lanes Held RED on Screen & ESP32 Hardware'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleAllRedHold?.(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isOr ? 'ସାଧାରଣ ଚକ୍ର' : 'Resume Auto-Cycle'}</span>
          </button>
        </div>
      )}

      {/* Emergency Green Corridor Override Strip */}
      {emergencyOverride && !allRedHold && (
        <div className="bg-emerald-950 text-emerald-50 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
            <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isOr
                ? `VIP / ଆମ୍ବୁଲାନ୍ସ ଗ୍ରୀନ୍ କରିଡର୍ — Lane ${DIRECTION_TO_LANE_NUM[corridorTargetLane]} (${directionLabel(corridorTargetLane, true)}) ସବୁଜ, ଅନ୍ୟ ସବୁ ଲାଲ୍`
                : `VIP / AMBULANCE CORRIDOR — Lane ${DIRECTION_TO_LANE_NUM[corridorTargetLane]} (${directionLabel(corridorTargetLane, false)}) GREEN, All Other Lanes RED`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleToggleEmergencyCorridor()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isOr ? 'ସାଧାରଣ ଚକ୍ର' : 'Resume Sync Cycle'}</span>
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* INTERACTIVE 4-WAY INTERSECTION MAP STAGE (PRECISION SVG)           */}
      {/* ================================================================== */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
        <svg
          viewBox="0 0 600 600"
          role="img"
          aria-label={
            isOr
              ? '୪-ମୁଖୀ ସ୍ମାର୍ଟ ଟ୍ରାଫିକ୍ ସିଗ୍ନାଲ୍ ଛକ ମାନଚିତ୍ର'
              : 'Interactive 4-Way Smart Traffic Signal Intersection Map'
          }
          className="w-full h-auto max-h-[500px] block select-none"
        >
          <defs>
            <pattern id="urbanGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.7" />
            </pattern>
            <linearGradient id="corridorGlow" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.06" />
              <stop offset="50%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="corridorGlowH" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.06" />
              <stop offset="50%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {/* Urban Quadrant Backdrop */}
          <rect x="0" y="0" width="600" height="600" fill="#0b1220" />
          <rect x="0" y="0" width="600" height="600" fill="url(#urbanGrid)" opacity="0.55" />

          {/* Architectural City Corner Blocks + Subtle Green Medians */}
          <g fill="#111c30" stroke="#1e293b" strokeWidth="1.2">
            <rect x="14" y="14" width="194" height="194" rx="14" />
            <rect x="392" y="14" width="194" height="194" rx="14" />
            <rect x="14" y="392" width="194" height="194" rx="14" />
            <rect x="392" y="392" width="194" height="194" rx="14" />
          </g>

          {/* Subtle Sidewalk Curbs */}
          <rect x="218" y="0" width="164" height="600" fill="#334155" />
          <rect x="0" y="218" width="600" height="164" fill="#334155" />

          {/* Asphalt Carriageways (4-lane crossroad: 144px wide) */}
          <rect x="228" y="0" width="144" height="600" fill="#1e293b" />
          <rect x="0" y="228" width="600" height="144" fill="#1e293b" />
          <rect x="228" y="228" width="144" height="144" fill="#172033" />

          {/* Active Green Lane Flow Highlight Strips */}
          {laneLights.NORTH === 'GREEN' && (
            <rect
              x="301"
              y="0"
              width="68"
              height="600"
              fill={emergencyOverride && corridorTargetLane === 'NORTH' ? 'url(#corridorGlow)' : '#10b981'}
              opacity={emergencyOverride && corridorTargetLane === 'NORTH' ? 1 : 0.14}
            />
          )}
          {laneLights.SOUTH === 'GREEN' && (
            <rect
              x="231"
              y="0"
              width="68"
              height="600"
              fill={emergencyOverride && corridorTargetLane === 'SOUTH' ? 'url(#corridorGlow)' : '#10b981'}
              opacity={emergencyOverride && corridorTargetLane === 'SOUTH' ? 1 : 0.14}
            />
          )}
          {laneLights.EAST === 'GREEN' && (
            <rect
              x="0"
              y="301"
              width="600"
              height="68"
              fill={emergencyOverride && corridorTargetLane === 'EAST' ? 'url(#corridorGlowH)' : '#10b981'}
              opacity={emergencyOverride && corridorTargetLane === 'EAST' ? 1 : 0.14}
            />
          )}
          {laneLights.WEST === 'GREEN' && (
            <rect
              x="0"
              y="231"
              width="600"
              height="68"
              fill={emergencyOverride && corridorTargetLane === 'WEST' ? 'url(#corridorGlowH)' : '#10b981'}
              opacity={emergencyOverride && corridorTargetLane === 'WEST' ? 1 : 0.14}
            />
          )}

          {/* Double-Amber Center Road Dividers */}
          <g stroke="#d97706" strokeWidth="1.8" opacity="0.85">
            <line x1="298" y1="0" x2="298" y2="205" />
            <line x1="302" y1="0" x2="302" y2="205" />
            <line x1="298" y1="395" x2="298" y2="600" />
            <line x1="302" y1="395" x2="302" y2="600" />
            <line x1="0" y1="298" x2="205" y2="298" />
            <line x1="0" y1="302" x2="205" y2="302" />
            <line x1="395" y1="298" x2="600" y2="298" />
            <line x1="395" y1="302" x2="600" y2="302" />
          </g>

          {/* Dashed Inner Lane Separators */}
          <g stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="8 8" opacity="0.55">
            <line x1="264" y1="0" x2="264" y2="195" />
            <line x1="336" y1="0" x2="336" y2="195" />
            <line x1="264" y1="405" x2="264" y2="600" />
            <line x1="336" y1="405" x2="336" y2="600" />
            <line x1="0" y1="264" x2="195" y2="264" />
            <line x1="0" y1="336" x2="195" y2="336" />
            <line x1="405" y1="264" x2="600" y2="264" />
            <line x1="405" y1="336" x2="600" y2="336" />
          </g>

          {/* Pedestrian Zebra Crossings (All 4 Approaches) */}
          <g fill="#e2e8f0" opacity="0.72">
            {[236, 250, 264, 278, 292, 306, 320, 334, 348].map((x) => (
              <g key={`zebra-v-${x}`}>
                <rect x={x} y="206" width="7" height="18" rx="1" />
                <rect x={x} y="376" width="7" height="18" rx="1" />
              </g>
            ))}
            {[236, 250, 264, 278, 292, 306, 320, 334, 348].map((y) => (
              <g key={`zebra-h-${y}`}>
                <rect x="206" y={y} width="18" height="7" rx="1" />
                <rect x="376" y={y} width="18" height="7" rx="1" />
              </g>
            ))}
          </g>

          {/* Stop Lines (Dynamic color accent reflecting RED/AMBER/GREEN per approach) */}
          <line
            x1="303"
            y1="196"
            x2="370"
            y2="196"
            stroke={laneLights.NORTH === 'GREEN' ? '#34d399' : laneLights.NORTH === 'AMBER' ? '#fbbf24' : '#f43f5e'}
            strokeWidth="3.5"
          />
          <line
            x1="230"
            y1="404"
            x2="297"
            y2="404"
            stroke={laneLights.SOUTH === 'GREEN' ? '#34d399' : laneLights.SOUTH === 'AMBER' ? '#fbbf24' : '#f43f5e'}
            strokeWidth="3.5"
          />
          <line
            x1="404"
            y1="303"
            x2="404"
            y2="370"
            stroke={laneLights.EAST === 'GREEN' ? '#34d399' : laneLights.EAST === 'AMBER' ? '#fbbf24' : '#f43f5e'}
            strokeWidth="3.5"
          />
          <line
            x1="196"
            y1="230"
            x2="196"
            y2="297"
            stroke={laneLights.WEST === 'GREEN' ? '#34d399' : laneLights.WEST === 'AMBER' ? '#fbbf24' : '#f43f5e'}
            strokeWidth="3.5"
          />

          {/* AI Vision Camera FOV Cone on Monitored Approach */}
          {monitoredLane === 'NORTH' && (
            <polygon points="336,192 304,68 368,68" fill="#38bdf8" opacity="0.14" stroke="#38bdf8" strokeDasharray="4 4" strokeWidth="1" />
          )}
          {monitoredLane === 'SOUTH' && (
            <polygon points="264,408 232,532 296,532" fill="#38bdf8" opacity="0.14" stroke="#38bdf8" strokeDasharray="4 4" strokeWidth="1" />
          )}
          {monitoredLane === 'EAST' && (
            <polygon points="408,336 532,304 532,368" fill="#38bdf8" opacity="0.14" stroke="#38bdf8" strokeDasharray="4 4" strokeWidth="1" />
          )}
          {monitoredLane === 'WEST' && (
            <polygon points="192,264 68,232 68,296" fill="#38bdf8" opacity="0.14" stroke="#38bdf8" strokeDasharray="4 4" strokeWidth="1" />
          )}

          {/* Directional Flow Arrows inside Junction */}
          <g fill="none" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.65">
            {/* North -> South */}
            <path d="M 334 155 L 334 176 M 329 171 L 334 177 L 339 171" />
            {/* South -> North */}
            <path d="M 266 445 L 266 424 M 261 429 L 266 423 L 271 429" />
            {/* East -> West */}
            <path d="M 445 334 L 424 334 M 429 329 L 423 334 L 429 339" />
            {/* West -> East */}
            <path d="M 155 266 L 176 266 M 171 261 L 177 266 L 171 271" />
          </g>

          {/* Animated Real-Time Vehicles Layer */}
          <g>
            {vehicles.map((v) => {
              const { x, y, angle } = vehicleToSvgTransform(v);
              if (x < -40 || x > 640 || y < -40 || y > 640) return null;

              const fill =
                v.kind === 'EMERGENCY'
                  ? '#f8fafc'
                  : v.kind === 'BUS'
                  ? '#f59e0b'
                  : v.kind === 'CAR'
                  ? '#38bdf8'
                  : '#a5b4fc';
              const stroke =
                v.kind === 'EMERGENCY'
                  ? '#e11d48'
                  : v.kind === 'BUS'
                  ? '#b45309'
                  : v.kind === 'CAR'
                  ? '#0284c7'
                  : '#4f46e5';

              return (
                <g key={v.id} transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${angle})`}>
                  <rect
                    x={-v.length / 2}
                    y={-v.width / 2}
                    width={v.length}
                    height={v.width}
                    rx={v.kind === 'TWO_WHEELER' ? 2.5 : 3}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={v.kind === 'EMERGENCY' ? 1.8 : 1.1}
                  />
                  {/* Windshield / Headlight cue */}
                  {v.kind !== 'TWO_WHEELER' && (
                    <rect
                      x={v.length / 2 - 5}
                      y={-v.width / 2 + 1.5}
                      width="3"
                      height={v.width - 3}
                      rx="0.8"
                      fill="#0f172a"
                      opacity="0.55"
                    />
                  )}
                  {/* Emergency Siren Beacon */}
                  {v.kind === 'EMERGENCY' && (
                    <>
                      <rect x="-4" y="-3.5" width="4" height="7" rx="1" fill="#e11d48" />
                      <circle cx="0" cy="0" r="9" fill="none" stroke="#f43f5e" strokeWidth="1.2" opacity="0.7" />
                    </>
                  )}
                </g>
              );
            })}
          </g>

          {/* Center Smart Controller Hub */}
          <g transform="translate(300, 300)">
            <rect
              x="-36"
              y="-36"
              width="72"
              height="72"
              rx="14"
              fill="#020617"
              stroke={
                allRedHold
                  ? '#f43f5e'
                  : emergencyOverride
                  ? '#10b981'
                  : phaseLight === 'GREEN'
                  ? '#10b981'
                  : '#f59e0b'
              }
              strokeWidth="2"
            />
            <text
              x="0"
              y="-14"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="9"
              fontWeight="700"
              letterSpacing="0.5"
            >
              {allRedHold
                ? 'ALL:RED'
                : emergencyOverride
                ? `L${DIRECTION_TO_LANE_NUM[corridorTargetLane]} VIP`
                : currentPhase.lanes.map((d) => directionShort(d, isOr)).join('+')}
            </text>
            <text
              x="0"
              y="10"
              textAnchor="middle"
              fill={
                allRedHold
                  ? '#fb7185'
                  : emergencyOverride || phaseLight === 'GREEN'
                  ? '#34d399'
                  : '#fbbf24'
              }
              fontSize={allRedHold ? '16' : '22'}
              fontWeight="800"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {allRedHold ? 'HOLD' : emergencyOverride ? 'SOS' : `${secondsLeft}s`}
            </text>
            <text x="0" y="25" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="700">
              {allRedHold
                ? isOr
                  ? 'ସବୁ ଲାଲ୍'
                  : 'STOP'
                : emergencyOverride
                ? isOr
                  ? 'ଗ୍ରୀନ୍'
                  : 'CORRIDOR'
                : phaseLight === 'GREEN'
                ? isOr
                  ? 'ସବୁଜ'
                  : 'GREEN'
                : isOr
                ? 'ହଳଦିଆ'
                : 'AMBER'}
            </text>
          </g>

          {/* Interactive 4 Corner Approach Telemetry & Signal Mast Cards */}
          {(
            [
              { dir: 'NORTH' as TrafficDirection, x: 404, y: 26, anchor: 'N' },
              { dir: 'EAST' as TrafficDirection, x: 404, y: 404, anchor: 'E' },
              { dir: 'SOUTH' as TrafficDirection, x: 26, y: 404, anchor: 'S' },
              { dir: 'WEST' as TrafficDirection, x: 26, y: 26, anchor: 'W' },
            ] as const
          ).map(({ dir, x, y }) => {
            const light = laneLights[dir];
            const metrics = laneMetrics[dir];
            const countdown = laneCountdowns[dir];
            const isMon = dir === monitoredLane;
            const loadPct = Math.min(100, Math.round((metrics.pcu / 30) * 100));
            const barColor =
              metrics.congestion === 'CRITICAL'
                ? '#f43f5e'
                : metrics.congestion === 'HIGH'
                ? '#fb923c'
                : metrics.congestion === 'MODERATE'
                ? '#fbbf24'
                : '#34d399';

            return (
              <g
                key={dir}
                transform={`translate(${x}, ${y})`}
                onClick={() => onChangeMonitoredLane(dir)}
                className="cursor-pointer"
              >
                <rect
                  x="0"
                  y="0"
                  width="170"
                  height="168"
                  rx="12"
                  fill="#0f172a"
                  stroke={
                    light === 'GREEN'
                      ? '#10b981'
                      : isMon
                      ? '#38bdf8'
                      : '#334155'
                  }
                  strokeWidth={light === 'GREEN' || isMon ? 2 : 1.2}
                />

                {/* Top Header: Direction Name + Hardware Lane Tag & AI Cam Marker */}
                <text x="12" y="23" fill="#f8fafc" fontSize="12.5" fontWeight="800">
                  {`L${DIRECTION_TO_LANE_NUM[dir]} · ${directionLabel(dir, isOr)}`}
                </text>
                {isMon && (
                  <text x="158" y="22" textAnchor="end" fill="#38bdf8" fontSize="9.5" fontWeight="700">
                    {isOr ? 'AI କ୍ୟାମ୍' : 'AI CAM'}
                  </text>
                )}

                {/* 3-Aspect Traffic Signal Housing + Synchronized Countdown */}
                <rect x="12" y="34" width="66" height="26" rx="13" fill="#020617" stroke="#334155" strokeWidth="1" />
                <circle cx="26" cy="47" r="6.5" fill={light === 'RED' ? '#f43f5e' : '#3f121d'} />
                <circle cx="45" cy="47" r="6.5" fill={light === 'AMBER' ? '#fbbf24' : '#3b2b0a'} />
                <circle cx="64" cy="47" r="6.5" fill={light === 'GREEN' ? '#34d399' : '#083324'} />

                <text
                  x="158"
                  y="52"
                  textAnchor="end"
                  fill={light === 'GREEN' ? '#34d399' : light === 'AMBER' ? '#fbbf24' : '#cbd5e1'}
                  fontSize="16"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {countdown.label}
                </text>

                <text x="158" y="67" textAnchor="end" fill="#94a3b8" fontSize="9" fontWeight="600">
                  {countdown.isWait
                    ? isOr
                      ? 'ସବୁଜ ଅପେକ୍ଷା'
                      : 'Next green'
                    : light === 'GREEN'
                    ? isOr
                      ? 'ସବୁଜ ବାକି'
                      : 'Green left'
                    : isOr
                    ? 'ହଳଦିଆ'
                    : 'Amber'}
                </text>

                {/* Live Traffic Volume & Allocated Green Slot */}
                <line x1="12" y1="78" x2="158" y2="78" stroke="#1e293b" strokeWidth="1" />

                <text x="12" y="96" fill="#94a3b8" fontSize="10" fontWeight="600">
                  {isOr ? 'ଯାନ ସଂଖ୍ୟା' : 'Traffic Volume'}
                </text>
                <text
                  x="158"
                  y="96"
                  textAnchor="end"
                  fill="#f8fafc"
                  fontSize="12"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {metrics.total} {isOr ? 'ଯାନ' : 'veh'}
                </text>

                {/* Real-Time Density Bar */}
                <rect x="12" y="104" width="146" height="6" rx="3" fill="#1e293b" />
                <rect x="12" y="104" width={Math.max(8, (146 * loadPct) / 100)} height="6" rx="3" fill={barColor} />

                {/* Congestion Level & Synchronized Green Allocation */}
                <text x="12" y="127" fill={barColor} fontSize="10.5" fontWeight="700">
                  {congestionLabel(metrics.congestion, isOr)}
                </text>
                <text
                  x="158"
                  y="127"
                  textAnchor="end"
                  fill="#cbd5e1"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {isOr ? `ସବୁଜ: ${metrics.greenSeconds}s` : `Green: ${metrics.greenSeconds}s`}
                </text>

                {/* PCU & Category Micro-Readout */}
                <text x="12" y="148" fill="#64748b" fontSize="9.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  2W:{laneVolumes[dir].twoWheelers} · C:{laneVolumes[dir].carsAndAutos} · H:{laneVolumes[dir].busesAndTrucks}
                </text>
                <text
                  x="158"
                  y="148"
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {metrics.pcu} PCU
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom Map Legend Strip (Unboxed Typography) */}
        <div className="bg-slate-900/95 border-t border-slate-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-1.5 rounded-sm bg-indigo-300 inline-block" />
              {isOr ? 'ଦୁଇଚକିଆ' : '2-Wheelers'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-sm bg-sky-400 inline-block" />
              {isOr ? 'କାର/ଅଟୋ' : 'Cars/Autos'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2 rounded-sm bg-amber-500 inline-block" />
              {isOr ? 'ବସ୍/ଟ୍ରକ୍' : 'Buses/Trucks'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-sm bg-white border border-rose-500 inline-block" />
              {isOr ? 'ଆମ୍ବୁଲାନ୍ସ' : 'Emergency'}
            </span>
          </div>
          <span className="text-slate-400">
            {isOr ? 'AI କ୍ୟାମେରା ବଦଳାଇବାକୁ କୋଣରେ କ୍ଲିକ୍ କରନ୍ତୁ' : 'Click any corner card to assign AI Vision feed'}
          </span>
        </div>
      </div>

      {/* ================================================================== */}
      {/* SYNCHRONIZED GREEN-LIGHT CYCLE TIMELINE                            */}
      {/* ================================================================== */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-stone-800">
            {isOr ? 'ସମନ୍ୱିତ ସବୁଜ-ବତୀ ସମୟ ସାରଣୀ' : 'Synchronized Signal Phase Timeline'}
          </span>
          <span className="font-mono-tabular text-stone-500">
            {emergencyOverride
              ? isOr
                ? 'ଜରୁରୀ ଓଭରରାଇଡ୍'
                : 'Emergency Preemption Active'
              : `${Math.min(totalCycleSeconds, Math.round(cycleElapsed))}s / ${totalCycleSeconds}s`}
          </span>
        </div>

        <div className="relative h-8 rounded-lg bg-stone-100 border border-stone-200 overflow-hidden flex">
          {phases.map((p, idx) => {
            const widthPct = ((p.greenSeconds + AMBER_SECONDS) / Math.max(1, totalCycleSeconds)) * 100;
            const isCurrent = !emergencyOverride && idx === safePhaseIdx;
            const hasMonitored = p.lanes.includes(monitoredLane);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setEmergencyOverride(false);
                  setActivePhaseIndex(idx);
                  setPhaseLight('GREEN');
                  setSecondsLeft(p.greenSeconds);
                }}
                style={{ width: `${widthPct}%` }}
                className={`relative h-full flex items-center justify-center text-[11px] font-bold border-r border-white/70 last:border-r-0 transition-colors cursor-pointer overflow-hidden px-1 ${
                  isCurrent
                    ? phaseLight === 'AMBER'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-emerald-600 text-white'
                    : hasMonitored
                    ? 'bg-slate-800 text-white hover:bg-slate-700'
                    : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                }`}
                title={`${isOr ? p.labelOr : p.labelEn}: ${p.greenSeconds}s Green + ${AMBER_SECONDS}s Amber`}
              >
                <span className="truncate font-mono-tabular">
                  {p.lanes.map((d) => directionShort(d, isOr)).join('+')} {p.greenSeconds}s
                </span>
              </button>
            );
          })}
          {/* Live Cycle Progress Scrubber */}
          {!emergencyOverride && (
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-slate-950 shadow-sm"
              style={{
                left: `${Math.min(99.5, (cycleElapsed / Math.max(1, totalCycleSeconds)) * 100)}%`,
              }}
            />
          )}
        </div>
      </div>

      {/* ================================================================== */}
      {/* CROSS-TRAFFIC VOLUME & EMERGENCY TEST CONTROLS (COLLAPSIBLE)       */}
      {/* ================================================================== */}
      <div className="border-t border-stone-200 pt-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowVolumeControls((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700 hover:text-stone-950 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {isOr ? 'ଅନ୍ୟ ଲେନ୍ ଟ୍ରାଫିକ୍ ପରିମାଣ ପରୀକ୍ଷା କରନ୍ତୁ' : 'Adjust Cross-Traffic Approach Volumes'}
            </span>
            {showVolumeControls ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => handleToggleEmergencyCorridor()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              emergencyOverride
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            <Siren className="w-3.5 h-3.5 shrink-0" />
            <span>
              {emergencyOverride
                ? isOr
                  ? 'କରିଡର୍ ବନ୍ଦ କରନ୍ତୁ'
                  : 'Clear Corridor'
                : isOr
                ? 'ଆମ୍ବୁଲାନ୍ସ କରିଡର୍ ପରୀକ୍ଷା'
                : 'Simulate Emergency Override'}
            </span>
          </button>
        </div>

        {showVolumeControls && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-stone-50 border border-stone-200/80 rounded-lg p-3">
            {DIRECTIONS.map((dir) => {
              const isMon = dir === monitoredLane;
              const m = laneMetrics[dir];
              return (
                <div key={`slider-${dir}`} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`vol-${dir}`} className="font-bold text-stone-800">
                      {directionLabel(dir, isOr)}
                      {isMon ? (isOr ? ' (AI ଭିଜନ୍ ସିଙ୍କ୍)' : ' (AI Vision Synced)') : ''}
                    </label>
                    <span className="font-mono-tabular text-stone-600">
                      {m.total} {isOr ? 'ଯାନ' : 'veh'} ·{' '}
                      <strong className="text-emerald-700">{m.greenSeconds}s</strong>
                    </span>
                  </div>
                  <input
                    id={`vol-${dir}`}
                    type="range"
                    min={1}
                    max={40}
                    disabled={isMon}
                    value={m.total}
                    onChange={(e) => handleAdjustOtherLaneTotal(dir, Number(e.target.value))}
                    className="w-full accent-slate-900 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
