import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Droplets,
  FlaskConical,
  Gamepad2,
  Leaf,
  Lock,
  Play,
  Power,
  RotateCcw,
  Sparkles,
  Sun,
  Timer,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types';

interface VirtualLabsAndGamesProps {
  lang: Language;
  completedLevels: number[];
  demoUnlockedAll: boolean;
  formulaSprintBest: number;
  mirrorLevelsCleared: number;
  onFormulaBestScore: (score: number) => void;
  onMirrorLevelCleared: (clearedCount: number) => void;
}

type ActiveRewardExperience =
  | 'lab-photosynthesis'
  | 'lab-ohms-circuit'
  | 'lab-ph-neutralization'
  | 'game-formula-sprint'
  | 'game-mirror-ray';

// ---------------------------------------------------------------------------
// VIRTUAL LAB 1: PHOTOSYNTHESIS OXYGEN BUBBLE SIMULATOR
// ---------------------------------------------------------------------------
function PhotosynthesisLab({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const [light, setLight] = useState(75);
  const [co2, setCo2] = useState(70);
  const [water, setWater] = useState(85);

  const effectiveRate = Math.round(Math.min(light, co2, water) * 0.6); // bubbles/min (0-60)
  const limitingFactor =
    light <= co2 && light <= water
      ? isOr
        ? 'ସୂର୍ଯ୍ୟାଲୋକ (Sunlight)'
        : 'Sunlight Intensity'
      : co2 <= light && co2 <= water
        ? isOr
          ? 'ଅଙ୍ଗାରକାମ୍ଳ (CO₂)'
          : 'CO₂ Concentration'
        : isOr
          ? 'ଜଳ ଉପଲବ୍ଧତା (H₂O)'
          : 'Water Supply';

  const bubbleCount = Math.max(0, Math.min(12, Math.round(effectiveRate / 5)));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Interactive Visual Stage (7 cols) */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-950 p-4 sm:p-5 flex flex-col justify-between text-white">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <span className="font-semibold text-emerald-300">
            {isOr ? 'ଭର୍ଚୁଆଲ୍ ହାଇଡ୍ରିଲା ଆଲୋକ ସଂଶ୍ଳେଷଣ ଲ୍ୟାବ୍' : 'Virtual Hydrilla Photosynthesis Stage'}
          </span>
          <span className="font-mono-tabular text-sky-300">
            6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂
          </span>
        </div>

        <div className="my-3 w-full">
          <svg
            viewBox="0 0 420 230"
            className="w-full h-56 sm:h-64 rounded-xl bg-slate-900/90 border border-slate-800"
            role="img"
            aria-label="Interactive photosynthesis beaker emitting oxygen bubbles"
          >
            {/* Sun Lamp */}
            <circle
              cx="65"
              cy="46"
              r={18 + light * 0.12}
              fill="#facc15"
              opacity={0.2 + (light / 100) * 0.8}
            />
            <circle cx="65" cy="46" r="14" fill="#fde047" />
            {light > 15 && (
              <g stroke="#fde047" strokeWidth="2" opacity={Math.max(0.2, light / 100)}>
                <line x1="88" y1="60" x2="175" y2="115" strokeDasharray="5 4" />
                <line x1="84" y1="70" x2="165" y2="145" strokeDasharray="5 4" />
                <line x1="94" y1="48" x2="200" y2="100" strokeDasharray="5 4" />
              </g>
            )}

            {/* Glass Beaker */}
            <rect
              x="145"
              y="60"
              width="170"
              height="145"
              rx="10"
              fill="#0f172a"
              stroke="#64748b"
              strokeWidth="2.5"
            />
            {/* Water Fill */}
            <rect
              x="148"
              y={202 - Math.max(24, water * 1.25)}
              width="164"
              height={Math.max(24, water * 1.25)}
              rx="7"
              fill="#0284c7"
              opacity={0.28 + (co2 / 100) * 0.25}
            />

            {/* Hydrilla Aquatic Plant Stems & Leaves */}
            <g stroke="#10b981" strokeWidth="3" fill="none">
              <path d="M 230 198 Q 222 155 228 110" />
              <path d="M 230 198 Q 250 160 258 122" />
              <path d="M 230 198 Q 204 168 196 130" />
            </g>
            {[
              [220, 165],
              [236, 152],
              [222, 134],
              [248, 146],
              [256, 128],
              [206, 150],
              [198, 134],
            ].map(([cx, cy], i) => (
              <ellipse
                key={i}
                cx={cx}
                cy={cy}
                rx="11"
                ry="5"
                fill={light > 10 ? '#22c55e' : '#15803d'}
                transform={`rotate(${i % 2 === 0 ? -25 : 25} ${cx} ${cy})`}
              />
            ))}

            {/* Rising Oxygen (O2) Bubbles */}
            {Array.from({ length: bubbleCount }).map((_, idx) => {
              const bx = 195 + ((idx * 19) % 72);
              const by = 165 - ((idx * 17) % 88);
              const r = 2.8 + (idx % 3) * 1.1;
              return (
                <g key={idx}>
                  <circle cx={bx} cy={by} r={r} fill="#bae6fd" stroke="#e0f2fe" strokeWidth="1">
                    <animate
                      attributeName="cy"
                      values={`${by + 16};${Math.max(68, by - 26)}`}
                      dur={`${Math.max(1.1, 3.2 - effectiveRate * 0.03)}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.95;0.2"
                      dur={`${Math.max(1.1, 3.2 - effectiveRate * 0.03)}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                </g>
              );
            })}

            {/* O2 Meter Label */}
            <text x="330" y="95" fill="#7dd3fc" fontSize="11" fontWeight="700">
              O₂ Output
            </text>
            <text x="330" y="118" fill="#ffffff" fontSize="20" fontWeight="800">
              {effectiveRate}
            </text>
            <text x="330" y="134" fill="#94a3b8" fontSize="10">
              bubbles/min
            </text>
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 border-t border-slate-800 pt-3">
          <span>
            {isOr ? 'ସୀମିତକାରୀ ଉପାଦାନ (Limiting Factor):' : 'Current Limiting Factor:'}{' '}
            <strong className="text-amber-300">{limitingFactor}</strong>
          </span>
          <span className="font-mono-tabular font-semibold text-emerald-300">
            {effectiveRate >= 45
              ? isOr
                ? '● ଉଚ୍ଚ ଉତ୍ପାଦନ'
                : '● OPTIMAL RATE'
              : effectiveRate >= 20
                ? isOr
                  ? '● ମଧ୍ୟମ ହାର'
                  : '● MODERATE RATE'
                : isOr
                  ? '▲ ନିମ୍ନ ହାର'
                  : '▲ LOW RATE'}
          </span>
        </div>
      </div>

      {/* Parameter Control Deck (5 cols) */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 flex flex-col justify-between">
        <div className="space-y-4">
          <div>
            <h4 className="text-base font-bold text-slate-950">
              {isOr ? 'ପରୀକ୍ଷଣ ନିୟନ୍ତ୍ରଣ (Controls)' : 'Experiment Controls'}
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              {isOr
                ? 'ସୂର୍ଯ୍ୟାଲୋକ, CO₂ ଓ ଜଳ ପରିବର୍ତ୍ତନ କରି O₂ ବୁଦ୍‌ବୁଦ୍ ହାର ଲକ୍ଷ୍ୟ କରନ୍ତୁ।'
                : 'Adjust Sunlight, CO₂, and Water to observe Blackman’s Law of Limiting Factors live.'}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{isOr ? 'ସୂର୍ଯ୍ୟାଲୋକ ତୀବ୍ରତା (Sunlight)' : 'Sunlight Intensity'}</span>
                <span className="font-mono-tabular text-amber-700">{light}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={light}
                onChange={(e) => setLight(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{isOr ? 'ଦ୍ରବୀଭୂତ CO₂ ସାନ୍ଦ୍ରତା' : 'Dissolved CO₂ Level'}</span>
                <span className="font-mono-tabular text-sky-700">{co2}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={co2}
                onChange={(e) => setCo2(Number(e.target.value))}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{isOr ? 'ଜଳ ଉପଲବ୍ଧତା (Water H₂O)' : 'Water Availability'}</span>
                <span className="font-mono-tabular text-emerald-700">{water}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={water}
                onChange={(e) => setWater(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 space-y-1">
          <p className="font-bold">
            {isOr ? 'ବୈଜ୍ଞାନିକ ପର୍ଯ୍ୟବେକ୍ଷଣ:' : 'Live Scientific Takeaway:'}
          </p>
          <p>
            {effectiveRate === 0
              ? isOr
                ? 'ସୂର୍ଯ୍ୟାଲୋକ, CO₂ କିମ୍ବା ଜଳ ଶୂନ୍ୟ ଥିବାରୁ ଆଲୋକ ସଂଶ୍ଳେଷଣ ବନ୍ଦ ହୋଇଯାଇଛି।'
                : 'Photosynthesis stops when any one essential factor drops to zero.'
              : isOr
                ? `ବର୍ତ୍ତମାନ ${effectiveRate} O₂ ବୁଦ୍‌ବୁଦ୍/ମିନିଟ୍ ବାହାରୁଛି। ସର୍ବାଧିକ ହାର ପାଇଁ ${limitingFactor} ବଢ଼ାନ୍ତୁ।`
                : `Producing ${effectiveRate} O₂ bubbles/min. Increase ${limitingFactor} to lift the overall reaction speed.`}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// VIRTUAL LAB 2: OHM'S LAW INTERACTIVE CIRCUIT BENCH
// ---------------------------------------------------------------------------
function OhmsCircuitLab({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(4);
  const [switchOn, setSwitchOn] = useState(true);

  const current = switchOn ? Math.round((voltage / resistance) * 100) / 100 : 0;
  const power = Math.round(voltage * current * 10) / 10;
  const isOverload = switchOn && current > 6;
  const glowOpacity = switchOn ? Math.min(1, 0.15 + current / 5.5) : 0.05;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-950 p-4 sm:p-5 flex flex-col justify-between text-white">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <span className="font-semibold text-amber-300">
            {isOr ? 'ଓମ୍‌ଙ୍କ ନିୟମ ଇଣ୍ଟରାକ୍ଟିଭ୍ ପରିପଥ ବେଞ୍ଚ୍' : "Ohm's Law Interactive Circuit Bench"}
          </span>
          <span className="font-mono-tabular text-emerald-300">I = V / R · P = V × I</span>
        </div>

        <div className="my-3">
          <svg
            viewBox="0 0 420 225"
            className="w-full h-56 sm:h-64 rounded-xl bg-slate-900/90 border border-slate-800"
            role="img"
            aria-label="Interactive electrical circuit showing battery, resistor, switch, ammeter, and glowing bulb"
          >
            {/* Copper Wire Loop */}
            <rect
              x="55"
              y="45"
              width="310"
              height="135"
              rx="14"
              fill="none"
              stroke={isOverload ? '#ef4444' : switchOn ? '#f59e0b' : '#475569'}
              strokeWidth="4"
            />

            {/* Animated Current Flow Dots */}
            {switchOn && !isOverload && (
              <rect
                x="55"
                y="45"
                width="310"
                height="135"
                rx="14"
                fill="none"
                stroke="#fef08a"
                strokeWidth="3"
                strokeDasharray="6 18"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-48"
                  dur={`${Math.max(0.25, 1.8 / Math.max(0.4, current))}s`}
                  repeatCount="indefinite"
                />
              </rect>
            )}

            {/* Battery (Left) */}
            <rect x="36" y="88" width="38" height="48" rx="6" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
            <text x="55" y="109" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="800">
              {voltage}V
            </text>
            <text x="55" y="124" textAnchor="middle" fill="#94a3b8" fontSize="9">
              DC Cell
            </text>

            {/* Glowing Bulb (Top Center) */}
            <circle
              cx="210"
              cy="45"
              r={26}
              fill={isOverload ? '#ef4444' : '#facc15'}
              opacity={glowOpacity * 0.45}
            />
            <circle
              cx="210"
              cy="45"
              r="16"
              fill={isOverload ? '#f87171' : switchOn ? '#fef08a' : '#334155'}
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            <text x="210" y="49" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="800">
              {power}W
            </text>

            {/* Ammeter (Right) */}
            <circle cx="365" cy="112" r="24" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
            <text x="365" y="110" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="800">
              {current}A
            </text>
            <text x="365" y="124" textAnchor="middle" fill="#94a3b8" fontSize="8">
              AMMETER
            </text>

            {/* Resistor (Bottom Left-Center) */}
            <rect x="125" y="166" width="76" height="28" rx="6" fill="#1e293b" stroke="#10b981" strokeWidth="2" />
            <text x="163" y="184" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="800">
              R = {resistance} Ω
            </text>

            {/* Switch (Bottom Right-Center) */}
            <rect x="245" y="166" width="76" height="28" rx="6" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
            <text
              x="283"
              y="184"
              textAnchor="middle"
              fill={switchOn ? '#34d399' : '#f87171'}
              fontSize="11"
              fontWeight="800"
            >
              {switchOn ? 'CLOSED' : 'OPEN'}
            </text>
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-800 pt-3">
          <div className="flex items-center gap-4 font-mono-tabular">
            <span>
              I = <strong className="text-sky-300">{current} A</strong>
            </span>
            <span>
              P = <strong className="text-amber-300">{power} W</strong>
            </span>
          </div>
          {isOverload ? (
            <span className="inline-flex items-center gap-1 font-bold text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              {isOr ? '▲ ଫ୍ୟୁଜ୍ ଓଭରଲୋଡ୍ (> 6A)' : '▲ FUSE OVERLOAD (> 6A)'}
            </span>
          ) : (
            <span className="font-semibold text-emerald-300">
              {switchOn ? (isOr ? '● ସୁରକ୍ଷିତ ପ୍ରବାହ' : '● NOMINAL FLOW') : isOr ? '● ପରିପଥ ଖୋଲା ଅଛି' : '● CIRCUIT OPEN'}
            </span>
          )}
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-base font-bold text-slate-950">
              {isOr ? 'ପରିପଥ ପାରାମିଟର୍' : 'Circuit Controls'}
            </h4>
            <button
              type="button"
              onClick={() => setSwitchOn((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[38px] ${
                switchOn
                  ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                  : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{switchOn ? (isOr ? 'ସୁଇଚ୍: ON' : 'Switch: ON') : isOr ? 'ସୁଇଚ୍: OFF' : 'Switch: OFF'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{isOr ? 'ବ୍ୟାଟେରୀ ଭୋଲ୍ଟେଜ୍ (V)' : 'Battery Voltage (V)'}</span>
                <span className="font-mono-tabular text-amber-700">{voltage} V</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={24}
                step={0.5}
                value={voltage}
                onChange={(e) => setVoltage(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{isOr ? 'ପ୍ରତିରୋଧକ (Resistance R)' : 'Resistor Value (R)'}</span>
                <span className="font-mono-tabular text-emerald-700">{resistance} Ω</span>
              </div>
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                value={resistance}
                onChange={(e) => setResistance(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 space-y-1">
          <p className="font-mono-tabular font-bold text-slate-950">
            I = {voltage} V ÷ {resistance} Ω = {current} A
          </p>
          <p>
            {isOverload
              ? isOr
                ? 'ସତର୍କତା! ପ୍ରତିରୋଧ ବଢ଼ାନ୍ତୁ କିମ୍ବା ଭୋଲ୍ଟେଜ୍ କମାନ୍ତୁ — 6A ରୁ ଅଧିକ ସ୍ରୋତ ଫ୍ୟୁଜ୍ ଉଡ଼ାଇପାରେ।'
                : 'Caution: Current exceeds 6A safety fuse limit! Increase resistance or reduce voltage.'
              : isOr
                ? 'ଭୋଲ୍ଟେଜ୍ ବଢ଼ାଇଲେ ସ୍ରୋତ ବଢ଼େ, କିନ୍ତୁ ପ୍ରତିରୋଧ ବଢ଼ାଇଲେ ସ୍ରୋତ କମେ।'
                : 'Raising Voltage increases current directly, while increasing Resistance slows current flow.'}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// VIRTUAL LAB 3: ACID-BASE pH & NEUTRALIZATION LAB
// ---------------------------------------------------------------------------
function PhNeutralizationLab({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const [ph, setPh] = useState(3.0);

  const phState = useMemo(() => {
    if (ph < 6.5) {
      return {
        label: isOr ? 'ଅମ୍ଳୀୟ (Acidic)' : 'Acidic Solution',
        color: ph < 3.5 ? '#ef4444' : '#f97316',
        litmus: isOr ? 'ନୀଳ ଲିଟମସ୍ → ଲାଲ୍' : 'Blue Litmus → RED',
        litmusFill: '#ef4444',
      };
    }
    if (ph <= 7.5) {
      return {
        label: isOr ? 'ନିରପେକ୍ଷ / ପ୍ରଶମିତ (Neutral)' : 'Neutralized (Salt + Water)',
        color: '#10b981',
        litmus: isOr ? 'ନିରପେକ୍ଷ (କୌଣସି ପରିବର୍ତ୍ତନ ନାହିଁ)' : 'Neutral — No Litmus Change',
        litmusFill: '#10b981',
      };
    }
    return {
      label: isOr ? 'କ୍ଷାରୀୟ (Basic / Alkaline)' : 'Basic / Alkaline Solution',
      color: ph > 10.5 ? '#4f46e5' : '#0284c7',
      litmus: isOr ? 'ଲାଲ୍ ଲିଟମସ୍ → ନୀଳ' : 'Red Litmus → BLUE',
      litmusFill: '#2563eb',
    };
  }, [ph, isOr]);

  const presets = [
    { labelEn: 'Lemon (2.2)', labelOr: 'ଲେମ୍ବୁ (2.2)', val: 2.2 },
    { labelEn: 'Acidic Soil (5.0)', labelOr: 'ଅମ୍ଳୀୟ ମାଟି (5.0)', val: 5.0 },
    { labelEn: 'Pure Water (7.0)', labelOr: 'ଶୁଦ୍ଧ ଜଳ (7.0)', val: 7.0 },
    { labelEn: 'Baking Soda (8.5)', labelOr: 'ସୋଡ଼ା (8.5)', val: 8.5 },
    { labelEn: 'Lime Water (12.0)', labelOr: 'ଚୂନ ପାଣି (12.0)', val: 12.0 },
  ];

  const adjustPh = (delta: number) => {
    setPh((curr) => Math.round(Math.max(1.0, Math.min(14.0, curr + delta)) * 10) / 10);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-950 p-4 sm:p-5 flex flex-col justify-between text-white">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <span className="font-semibold text-violet-300">
            {isOr ? 'ଅମ୍ଳ-କ୍ଷାର pH ଓ ପ୍ରଶମନ ବିକର୍' : 'Universal Indicator & Neutralization Beaker'}
          </span>
          <span className="font-mono-tabular text-emerald-300">H⁺ + OH⁻ → H₂O</span>
        </div>

        <div className="my-3 flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
          <svg
            viewBox="0 0 240 190"
            className="w-56 h-48 shrink-0"
            role="img"
            aria-label={`Beaker solution at pH ${ph}`}
          >
            {/* Beaker outline */}
            <path
              d="M 55 25 L 55 155 Q 55 170 70 170 L 170 170 Q 185 170 185 155 L 185 25"
              fill="#0f172a"
              stroke="#94a3b8"
              strokeWidth="3"
            />
            {/* Liquid color */}
            <path
              d="M 59 78 L 59 154 Q 59 166 71 166 L 169 166 Q 181 166 181 154 L 181 78 Z"
              fill={phState.color}
              opacity="0.72"
            />
            {/* Dipped Litmus Strip */}
            <rect x="108" y="18" width="24" height="62" rx="3" fill="#e2e8f0" />
            <rect x="108" y="76" width="24" height="44" rx="2" fill={phState.litmusFill} />
            <text x="120" y="148" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800">
              pH {ph.toFixed(1)}
            </text>
          </svg>

          <div className="space-y-3 text-xs w-full max-w-xs">
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1">
              <p className="text-slate-400">{isOr ? 'ଦ୍ରବଣ ଅବସ୍ଥା' : 'Solution State'}</p>
              <p className="text-base font-bold text-white">{phState.label}</p>
              <p className="text-sky-300 font-semibold">{phState.litmus}</p>
            </div>
            {/* Visual pH Gradient Bar */}
            <div>
              <div className="h-3 w-full rounded-full bg-gradient-to-r from-red-500 via-emerald-500 to-indigo-600 relative">
                <div
                  className="absolute -top-1 w-3 h-5 rounded-sm bg-white border-2 border-slate-950 transition-all"
                  style={{ left: `calc(${((ph - 1) / 13) * 100}% - 6px)` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400 mt-1">
                <span>1 (Acid)</span>
                <span>7 (Neutral)</span>
                <span>14 (Base)</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-300 border-t border-slate-800 pt-2.5">
          {ph >= 6.8 && ph <= 7.2
            ? isOr
              ? 'ସଫଳ ପ୍ରଶମନ! ଅମ୍ଳ ଓ କ୍ଷାର ମିଶି pH 7.0 ରେ ନିରପେକ୍ଷ ଲବଣ ଓ ଜଳ ତିଆରି କରିଛନ୍ତି।'
              : 'Perfect Neutralization achieved at pH 7.0 — H⁺ and OH⁻ ions balanced into neutral Salt + Water!'
            : isOr
              ? 'ତଳେ ଥିବା ଡ୍ରପର୍ ବଟନ୍ ଦବାଇ ଦ୍ରବଣକୁ ଠିକ୍ pH 7.0 (ନିରପେକ୍ଷ) କୁ ଆଣିବାକୁ ଚେଷ୍ଟା କରନ୍ତୁ!'
              : 'Challenge: Use the Acid (+H⁺) and Base (+OH⁻) droppers to titrate the beaker to exact pH 7.0!'}
        </p>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 flex flex-col justify-between">
        <div className="space-y-4">
          <h4 className="text-base font-bold text-slate-950">
            {isOr ? 'ନମୁନା ଓ ଡ୍ରପର୍ ନିୟନ୍ତ୍ରଣ' : 'Samples & Titration Droppers'}
          </h4>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.labelEn}
                type="button"
                onClick={() => setPh(p.val)}
                className="rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                {isOr ? p.labelOr : p.labelEn}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => adjustPh(-0.5)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-3 py-3 text-xs font-bold text-rose-900 cursor-pointer min-h-[44px]"
            >
              <Droplets className="w-4 h-4 text-rose-600" />
              <span>{isOr ? '+ ଅମ୍ଳ ବୁନ୍ଦା (-0.5)' : '+ Acid Drop (-0.5)'}</span>
            </button>
            <button
              type="button"
              onClick={() => adjustPh(+0.5)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 px-3 py-3 text-xs font-bold text-indigo-900 cursor-pointer min-h-[44px]"
            >
              <Droplets className="w-4 h-4 text-indigo-600" />
              <span>{isOr ? '+ କ୍ଷାର ବୁନ୍ଦା (+0.5)' : '+ Base Drop (+0.5)'}</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <strong className="text-slate-950 block mb-0.5">
            {isOr ? 'ଓଡ଼ିଶା କୃଷି ସଂଯୋଗ:' : 'Real-World Odisha Connection:'}
          </strong>
          {isOr
            ? 'ଅମ୍ଳୀୟ ମାଟି (pH < 5.5) ରେ କୃଷି ଚୂନ (କ୍ଷାର) ମିଶାଇଲେ ମାଟି pH 6.5–7.0 ହୋଇ ଧାନ ଅମଳ ବଢ଼େ।'
            : 'Adding slaked lime (base) to acidic laterite soil (pH 5.0) neutralizes excess H⁺ ions for healthy crop roots.'}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// BONUS MINI-GAME 1: FORMULA & SYMBOL SPRINT (45s)
// ---------------------------------------------------------------------------
const SPRINT_PAIRS = [
  { id: 'nacl', formula: 'NaCl', meaningEn: 'Common Table Salt', meaningOr: 'ସାଧାରଣ ଖାଇବା ଲୁଣ' },
  { id: 'h2so4', formula: 'H₂SO₄', meaningEn: 'Sulphuric Acid', meaningOr: 'ସଲଫ୍ୟୁରିକ୍ ଏସିଡ୍' },
  { id: 'co2', formula: 'CO₂', meaningEn: 'Carbon Dioxide', meaningOr: 'ଅଙ୍ଗାରକାମ୍ଳ ଗ୍ୟାସ୍' },
  { id: 'ohm', formula: 'V = I × R', meaningEn: "Ohm's Law", meaningOr: 'ଓମ୍‌ଙ୍କ ନିୟମ' },
  { id: 'newton', formula: 'F = m × a', meaningEn: "Newton's 2nd Law", meaningOr: 'ନିଉଟନ୍‌ଙ୍କ ଦ୍ୱିତୀୟ ନିୟମ' },
  { id: 'soda', formula: 'NaHCO₃', meaningEn: 'Baking Soda', meaningOr: 'ଖାଇବା ସୋଡ଼ା' },
  { id: 'lime', formula: 'Ca(OH)₂', meaningEn: 'Slaked Lime', meaningOr: 'ଶମିତ ଚୂନ' },
  { id: 'power', formula: 'P = V × I', meaningEn: 'Electrical Power', meaningOr: 'ବିଦ୍ୟୁତ୍ କ୍ଷମତା (Power)' },
  { id: 'ozone', formula: 'O₃', meaningEn: 'Ozone Layer Gas', meaningOr: 'ଓଜୋନ୍ ଗ୍ୟାସ୍' },
  { id: 'glucose', formula: 'C₆H₁₂O₆', meaningEn: 'Glucose Sugar', meaningOr: 'ଗ୍ଲୁକୋଜ୍' },
];

function FormulaSprintGame({
  lang,
  bestScore,
  onNewBest,
}: {
  lang: Language;
  bestScore: number;
  onNewBest: (score: number) => void;
}) {
  const isOr = lang === 'or';
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(45);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedback, setFeedback] = useState<'hit' | 'miss' | null>(null);

  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      if (score > bestScore) onNewBest(score);
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [running, timeLeft, score, bestScore, onNewBest]);

  const currentPair = SPRINT_PAIRS[currentIndex % SPRINT_PAIRS.length];
  const choices = useMemo(() => {
    const distractors = SPRINT_PAIRS.filter((p) => p.id !== currentPair.id)
      .slice((currentIndex * 3) % 6, ((currentIndex * 3) % 6) + 3);
    const list = [currentPair, ...distractors];
    // Deterministic shuffle per question index
    return list.sort((a, b) =>
      ((a.id.charCodeAt(0) + currentIndex * 7) % 13) -
      ((b.id.charCodeAt(0) + currentIndex * 7) % 13)
    );
  }, [currentPair, currentIndex]);

  const startGame = () => {
    setScore(0);
    setStreak(0);
    setTimeLeft(45);
    setCurrentIndex(0);
    setFeedback(null);
    setRunning(true);
  };

  const handlePick = (id: string) => {
    if (!running) return;
    if (id === currentPair.id) {
      const gained = 10 + streak * 5;
      const nextScore = score + gained;
      setScore(nextScore);
      setStreak((s) => s + 1);
      setFeedback('hit');
      if (nextScore > bestScore) onNewBest(nextScore);
    } else {
      setStreak(0);
      setFeedback('miss');
    }
    setCurrentIndex((i) => i + 1);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h4 className="text-base sm:text-lg font-bold text-slate-950">
            {isOr ? 'ସୂତ୍ର ଓ ସଂକେତ ସ୍ପ୍ରିଣ୍ଟ୍ (45s ମିନି-ଗେମ୍)' : 'Formula & Symbol Sprint (45s Mini-Game)'}
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            {isOr
              ? 'ସମୟ ସରିବା ପୂର୍ବରୁ ସଠିକ୍ ବିଜ୍ଞାନ ସୂତ୍ରର ନାମ ଚିହ୍ନଟ କରି ସର୍ବାଧିକ ସ୍କୋର୍ କରନ୍ତୁ!'
              : 'Match each science formula or chemical symbol to its name before time runs out!'}
          </p>
        </div>

        <div className="flex items-center gap-4 font-mono-tabular text-sm">
          <div className="flex items-center gap-1.5 text-slate-800 font-bold">
            <Timer className="w-4 h-4 text-amber-600" />
            <span>{timeLeft}s</span>
          </div>
          <div className="text-emerald-800 font-bold">
            {isOr ? 'ସ୍କୋର୍:' : 'Score:'} {score}
          </div>
          <div className="text-indigo-800 font-bold">
            {isOr ? 'ଶ୍ରେଷ୍ଠ:' : 'Best:'} {Math.max(bestScore, score)}
          </div>
        </div>
      </div>

      {!running ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            {timeLeft === 0
              ? isOr
                ? `ସମୟ ସମାପ୍ତ! ଆପଣ ${score} ପଏଣ୍ଟ୍ ଅର୍ଜନ କଲେ।`
                : `Time’s up! You scored ${score} points.`
              : isOr
                ? '୪୫ ସେକେଣ୍ଡ୍ ଚ୍ୟାଲେଞ୍ଜ୍ ଆରମ୍ଭ କରିବାକୁ ପ୍ରସ୍ତୁତ କି?'
                : 'Ready to beat your personal Formula Sprint high score?'}
          </p>
          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-bold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
          >
            <Play className="w-4 h-4" />
            <span>{timeLeft === 0 ? (isOr ? 'ପୁଣି ଖେଳନ୍ତୁ' : 'Play Again') : isOr ? 'ସ୍ପ୍ରିଣ୍ଟ୍ ଆରମ୍ଭ କରନ୍ତୁ' : 'Start 45s Sprint'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-950 text-white p-6 text-center space-y-1.5">
            <p className="text-xs text-slate-400">
              {isOr ? 'ଏହି ବିଜ୍ଞାନ ସୂତ୍ର / ସଂକେତ କଣ?' : 'Identify this Science Formula / Symbol'}
              {streak >= 2 ? ` · ${streak}x Combo!` : ''}
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-amber-300">
              {currentPair.formula}
            </p>
            {feedback && (
              <p className={`text-xs font-bold ${feedback === 'hit' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {feedback === 'hit'
                  ? isOr
                    ? '✓ ସଠିକ୍ ଉତ୍ତର! ବୋନସ୍ ପଏଣ୍ଟ୍ ମିଳିଲା'
                    : '✓ Spot on! Combo bonus added'
                  : isOr
                    ? '× ଭୁଲ୍ ଉତ୍ତର — ପରବର୍ତ୍ତୀ ଚେଷ୍ଟା କରନ୍ତୁ'
                    : '× Missed — streak reset, keep going!'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {choices.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePick(opt.id)}
                className="rounded-xl border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-500 px-4 py-3.5 text-sm font-bold text-slate-900 text-left cursor-pointer transition min-h-[48px]"
              >
                {isOr ? opt.meaningOr : opt.meaningEn}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// BONUS MINI-GAME 2: MIRROR & LIGHT BEAM PUZZLE (5x5 OPTICS GRID)
// ---------------------------------------------------------------------------
type MirrorCell = '' | '/' | '\\';
type Direction = 'R' | 'L' | 'U' | 'D';

interface OpticsPuzzleDef {
  id: number;
  titleEn: string;
  titleOr: string;
  emitter: { r: number; c: number; dir: Direction };
  target: { r: number; c: number };
  blocks: Array<{ r: number; c: number }>;
  hintEn: string;
  hintOr: string;
}

const OPTICS_PUZZLES: OpticsPuzzleDef[] = [
  {
    id: 1,
    titleEn: 'Board 1: Single Bounce',
    titleOr: 'ବୋର୍ଡ ୧: ଏକକ ପ୍ରତିଫଳନ',
    emitter: { r: 2, c: 0, dir: 'R' },
    target: { r: 0, c: 3 },
    blocks: [{ r: 1, c: 1 }],
    hintEn: 'Place a "/" mirror at Row 3, Col 4 (index 2,3) to bounce the horizontal ray upward.',
    hintOr: 'ରଶ୍ମିକୁ ଉପରକୁ ମୋଡ଼ିବା ପାଇଁ ସଠିକ୍ କୋଠରୀରେ "/" ଦର୍ପଣ ରଖନ୍ତୁ।',
  },
  {
    id: 2,
    titleEn: 'Board 2: Double Reflection',
    titleOr: 'ବୋର୍ଡ ୨: ଦ୍ୱୈତ ପ୍ରତିଫଳନ',
    emitter: { r: 0, c: 0, dir: 'R' },
    target: { r: 4, c: 4 },
    blocks: [
      { r: 0, c: 3 },
      { r: 2, c: 2 },
    ],
    hintEn: 'Bounce down with "\\" at (0,2), then bounce right with "\\" at (4,2) to reach (4,4)!',
    hintOr: 'ପ୍ରଥମେ ତଳକୁ ଓ ପରେ ଡାହାଣକୁ ମୋଡ଼ିବା ପାଇଁ ଦୁଇଟି "\\" ଦର୍ପଣ ବ୍ୟବହାର କରନ୍ତୁ।',
  },
  {
    id: 3,
    titleEn: 'Board 3: Periscope Z-Path',
    titleOr: 'ବୋର୍ଡ ୩: ପେରିସ୍କୋପ୍ ପଥ',
    emitter: { r: 4, c: 0, dir: 'R' },
    target: { r: 0, c: 4 },
    blocks: [
      { r: 4, c: 3 },
      { r: 2, c: 1 },
      { r: 0, c: 2 },
    ],
    hintEn: 'Bounce upward with "/" at (4,2), go up to (1,2), turn right with "/" to (1,4), then up to (0,4)!',
    hintOr: 'ଅବରୋଧ ଏଡ଼ାଇ ସୌର ଲକ୍ଷ୍ୟରେ ପହଞ୍ଚିବାକୁ ଦର୍ପଣଗୁଡ଼ିକୁ ୪୫° କୋଣରେ ସଜାନ୍ତୁ।',
  },
];

function reflectDirection(dir: Direction, mirror: MirrorCell): Direction {
  if (mirror === '/') {
    if (dir === 'R') return 'U';
    if (dir === 'U') return 'R';
    if (dir === 'L') return 'D';
    return 'L';
  }
  if (mirror === '\\') {
    if (dir === 'R') return 'D';
    if (dir === 'D') return 'R';
    if (dir === 'L') return 'U';
    return 'L';
  }
  return dir;
}

function MirrorRayMiniGame({
  lang,
  clearedCount,
  onClearedUpdate,
}: {
  lang: Language;
  clearedCount: number;
  onClearedUpdate: (n: number) => void;
}) {
  const isOr = lang === 'or';
  const [boardIdx, setBoardIdx] = useState(0);
  const [mirrors, setMirrors] = useState<Record<string, MirrorCell>>({});
  const [solvedBoards, setSolvedBoards] = useState<number[]>([]);

  const puzzle = OPTICS_PUZZLES[boardIdx];

  const trace = useMemo(() => {
    const points: Array<{ r: number; c: number }> = [];
    let r = puzzle.emitter.r;
    let c = puzzle.emitter.c;
    let dir = puzzle.emitter.dir;
    let hitTarget = false;
    const visited = new Set<string>();

    for (let step = 0; step < 30; step++) {
      points.push({ r, c });
      if (r === puzzle.target.r && c === puzzle.target.c) {
        hitTarget = true;
        break;
      }
      const key = `${r},${c}`;
      const stateKey = `${key}:${dir}`;
      if (visited.has(stateKey)) break;
      visited.add(stateKey);

      const m = mirrors[key] || '';
      if (m) dir = reflectDirection(dir, m);

      const nr = r + (dir === 'D' ? 1 : dir === 'U' ? -1 : 0);
      const nc = c + (dir === 'R' ? 1 : dir === 'L' ? -1 : 0);
      if (nr < 0 || nr >= 5 || nc < 0 || nc >= 5) break;
      if (puzzle.blocks.some((b) => b.r === nr && b.c === nc)) {
        points.push({ r: nr, c: nc });
        break;
      }
      r = nr;
      c = nc;
    }

    return { points, hitTarget };
  }, [puzzle, mirrors]);

  useEffect(() => {
    if (trace.hitTarget && !solvedBoards.includes(puzzle.id)) {
      const next = [...solvedBoards, puzzle.id];
      setSolvedBoards(next);
      if (next.length > clearedCount) onClearedUpdate(next.length);
    }
  }, [trace.hitTarget, puzzle.id, solvedBoards, clearedCount, onClearedUpdate]);

  const toggleCell = (r: number, c: number) => {
    if (
      (r === puzzle.emitter.r && c === puzzle.emitter.c) ||
      (r === puzzle.target.r && c === puzzle.target.c) ||
      puzzle.blocks.some((b) => b.r === r && b.c === c)
    ) {
      return;
    }
    const key = `${r},${c}`;
    setMirrors((prev) => {
      const cur = prev[key] || '';
      const next: MirrorCell = cur === '' ? '/' : cur === '/' ? '\\' : '';
      return { ...prev, [key]: next };
    });
  };

  const selectBoard = (idx: number) => {
    setBoardIdx(idx);
    setMirrors({});
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h4 className="text-base sm:text-lg font-bold text-slate-950">
            {isOr ? 'ଆଲୋକ ରଶ୍ମି ଓ ଦର୍ପଣ ପଜଲ୍ (Optics Mini-Game)' : 'Mirror & Light Beam Puzzle (Optics Mini-Game)'}
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            {isOr
              ? 'ଖାଲି କୋଠରୀରେ କ୍ଲିକ୍ କରି "/" ବା "\\" ଦର୍ପଣ ରଖନ୍ତୁ ଏବଂ ଆଲୋକ ରଶ୍ମିକୁ ସୌର ଲକ୍ଷ୍ୟ (Target) ରେ ପହଞ୍ଚାନ୍ତୁ।'
              : 'Tap any open square to place "/" or "\\" 45° mirrors and guide the light ray into the Solar Target.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {OPTICS_PUZZLES.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectBoard(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                boardIdx === idx
                  ? 'bg-slate-950 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isOr ? `ବୋର୍ଡ ${p.id}` : `Board ${p.id}`}
              {solvedBoards.includes(p.id) ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-7 flex justify-center">
          <div className="relative w-full max-w-[320px] aspect-square rounded-2xl bg-slate-950 p-2 border border-slate-800">
            {/* Live Ray SVG Overlay */}
            <svg
              viewBox="0 0 500 500"
              className="absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] pointer-events-none z-10"
            >
              <polyline
                fill="none"
                stroke={trace.hitTarget ? '#34d399' : '#facc15'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={trace.points.map((p) => `${p.c * 100 + 50},${p.r * 100 + 50}`).join(' ')}
              />
            </svg>

            {/* Interactive 5x5 Grid */}
            <div className="grid grid-cols-5 grid-rows-5 gap-1.5 w-full h-full relative z-20">
              {Array.from({ length: 25 }).map((_, i) => {
                const r = Math.floor(i / 5);
                const c = i % 5;
                const isEmitter = r === puzzle.emitter.r && c === puzzle.emitter.c;
                const isTarget = r === puzzle.target.r && c === puzzle.target.c;
                const isBlock = puzzle.blocks.some((b) => b.r === r && b.c === c);
                const mirror = mirrors[`${r},${c}`] || '';

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => toggleCell(r, c)}
                    disabled={isEmitter || isTarget || isBlock}
                    aria-label={`Grid row ${r + 1} column ${c + 1} ${mirror || 'empty'}`}
                    className={`rounded-lg flex items-center justify-center text-lg font-extrabold transition cursor-pointer disabled:cursor-default ${
                      isEmitter
                        ? 'bg-amber-500/30 border-2 border-amber-400 text-amber-300'
                        : isTarget
                          ? trace.hitTarget
                            ? 'bg-emerald-500/40 border-2 border-emerald-400 text-emerald-200'
                            : 'bg-sky-500/25 border-2 border-sky-400 text-sky-300'
                          : isBlock
                            ? 'bg-slate-700 border border-slate-600 text-slate-400'
                            : 'bg-slate-900/80 border border-slate-800 hover:border-sky-400 text-cyan-300'
                    }`}
                  >
                    {isEmitter ? (
                      <Sun className="w-5 h-5" />
                    ) : isTarget ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : isBlock ? (
                      '■'
                    ) : mirror === '/' ? (
                      <span className="text-2xl font-mono-tabular text-cyan-300">/</span>
                    ) : mirror === '\\' ? (
                      <span className="text-2xl font-mono-tabular text-cyan-300">\</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="md:col-span-5 space-y-3">
          <div
            className={`rounded-xl border p-4 text-xs sm:text-sm ${
              trace.hitTarget
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <p className="font-bold text-slate-950 mb-1">
              {trace.hitTarget
                ? isOr
                  ? '✓ ବୋର୍ଡ ସମାଧାନ ହେଲା! ସୌର ଲକ୍ଷ୍ୟ ଆଲୋକିତ ହେଲା।'
                  : '✓ Target Illuminated! Reflection Law Mastered.'
                : isOr
                  ? puzzle.titleOr
                  : puzzle.titleEn}
            </p>
            <p>{isOr ? puzzle.hintOr : puzzle.hintEn}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMirrors({})}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isOr ? 'ସଫା କରନ୍ତୁ' : 'Reset Mirrors'}</span>
            </button>

            {trace.hitTarget && boardIdx + 1 < OPTICS_PUZZLES.length && (
              <button
                type="button"
                onClick={() => selectBoard(boardIdx + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-bold hover:bg-emerald-900 cursor-pointer"
              >
                <span>{isOr ? 'ପରବର୍ତ୍ତୀ ବୋର୍ଡ →' : 'Next Puzzle Board →'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MAIN EXPORTED REWARD EXPERIENCES HUB (VIRTUAL LABS + BONUS MINI-GAMES)
// ---------------------------------------------------------------------------
export function JoyfulVirtualLabsAndGames({
  lang,
  completedLevels,
  demoUnlockedAll,
  formulaSprintBest,
  mirrorLevelsCleared,
  onFormulaBestScore,
  onMirrorLevelCleared,
}: VirtualLabsAndGamesProps) {
  const isOr = lang === 'or';
  const [activeExp, setActiveExp] = useState<ActiveRewardExperience>('lab-photosynthesis');

  const items: Array<{
    id: ActiveRewardExperience;
    reqLevel: number;
    kind: 'lab' | 'game';
    titleEn: string;
    titleOr: string;
    icon: typeof Leaf;
  }> = [
    {
      id: 'lab-photosynthesis',
      reqLevel: 1,
      kind: 'lab',
      titleEn: 'Lab 1: Photosynthesis',
      titleOr: 'ଲ୍ୟାବ୍ ୧: ଆଲୋକ ସଂଶ୍ଳେଷଣ',
      icon: Leaf,
    },
    {
      id: 'lab-ohms-circuit',
      reqLevel: 2,
      kind: 'lab',
      titleEn: "Lab 2: Ohm's Circuit",
      titleOr: 'ଲ୍ୟାବ୍ ୨: ଓମ୍‌ଙ୍କ ପରିପଥ',
      icon: Zap,
    },
    {
      id: 'game-formula-sprint',
      reqLevel: 2,
      kind: 'game',
      titleEn: 'Mini-Game: Formula Sprint',
      titleOr: 'ମିନି-ଗେମ୍: ସୂତ୍ର ସ୍ପ୍ରିଣ୍ଟ୍',
      icon: Gamepad2,
    },
    {
      id: 'lab-ph-neutralization',
      reqLevel: 3,
      kind: 'lab',
      titleEn: 'Lab 3: Acid-Base pH',
      titleOr: 'ଲ୍ୟାବ୍ ୩: ଅମ୍ଳ-କ୍ଷାର pH',
      icon: FlaskConical,
    },
    {
      id: 'game-mirror-ray',
      reqLevel: 4,
      kind: 'game',
      titleEn: 'Mini-Game: Optics Ray',
      titleOr: 'ମିନି-ଗେମ୍: ଆଲୋକ ଦର୍ପଣ',
      icon: Sparkles,
    },
  ];

  const isUnlocked = (reqLevel: number) =>
    demoUnlockedAll || completedLevels.includes(reqLevel);

  const selectedMeta = items.find((i) => i.id === activeExp) ?? items[0];
  const unlockedSelected = isUnlocked(selectedMeta.reqLevel);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          const unlocked = isUnlocked(item.reqLevel);
          const isActive = activeExp === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveExp(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap min-h-[42px] ${
                isActive
                  ? 'bg-slate-950 text-white border-slate-950'
                  : unlocked
                    ? 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {unlocked ? (
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-emerald-700'}`} />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
              <span>{isOr ? item.titleOr : item.titleEn}</span>
            </button>
          );
        })}
      </div>

      {!unlockedSelected ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-500">
            <Lock className="w-6 h-6" />
          </div>
          <h4 className="text-base sm:text-lg font-bold text-slate-950">
            {isOr ? selectedMeta.titleOr : selectedMeta.titleEn}
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            {isOr
              ? `ଏହି ${selectedMeta.kind === 'lab' ? 'ଭର୍ଚୁଆଲ୍ ବିଜ୍ଞାନ ଲ୍ୟାବ୍' : 'ବୋନସ୍ ମିନି-ଗେମ୍'} ଅନଲକ୍ କରିବା ପାଇଁ Science Quest ର ସ୍ତର ${selectedMeta.reqLevel} ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ।`
              : `Complete Science Quest Level ${selectedMeta.reqLevel} with your team to unlock this ${
                  selectedMeta.kind === 'lab' ? 'Virtual Science Experiment' : 'Bonus Mini-Game'
                }!`}
          </p>
          <p className="text-xs font-semibold text-indigo-800 inline-flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>
              {isOr
                ? `ସ୍ତର ${selectedMeta.reqLevel} ପୁରସ୍କାର`
                : `Level ${selectedMeta.reqLevel} Completion Reward`}
            </span>
          </p>
        </div>
      ) : (
        <>
          {activeExp === 'lab-photosynthesis' && <PhotosynthesisLab lang={lang} />}
          {activeExp === 'lab-ohms-circuit' && <OhmsCircuitLab lang={lang} />}
          {activeExp === 'lab-ph-neutralization' && <PhNeutralizationLab lang={lang} />}
          {activeExp === 'game-formula-sprint' && (
            <FormulaSprintGame
              lang={lang}
              bestScore={formulaSprintBest}
              onNewBest={onFormulaBestScore}
            />
          )}
          {activeExp === 'game-mirror-ray' && (
            <MirrorRayMiniGame
              lang={lang}
              clearedCount={mirrorLevelsCleared}
              onClearedUpdate={onMirrorLevelCleared}
            />
          )}
        </>
      )}
    </div>
  );
}
