import { useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Cpu,
  Download,
  Loader2,
  OctagonAlert,
  Play,
  Terminal,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ESP32_BLE_DEVICE_NAME,
  ESP32_PIN_MAPPINGS,
  ESP32_TRAFFIC_ARDUINO_SKETCH,
  isWebBluetoothSupported,
  type BleCommandLogEntry,
  type BleConnectionState,
} from '../../utils/esp32BleController';

interface Esp32HardwareBarProps {
  lang: Language;
  connectionState: BleConnectionState;
  deviceName: string | null;
  bleError: string | null;
  commandLog: BleCommandLogEntry[];
  onConnect: () => void;
  onDisconnect: () => void;
  onDismissError: () => void;
  onSendManualCommand: (cmd: string) => void;
}

export function Esp32HardwareBar({
  lang,
  connectionState,
  deviceName,
  bleError,
  commandLog,
  onConnect,
  onDisconnect,
  onDismissError,
  onSendManualCommand,
}: Esp32HardwareBarProps) {
  const isOr = lang === 'or';
  const bleSupported = isWebBluetoothSupported();

  const [setupOpen, setSetupOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const latestCommand = commandLog[0];

  const handleCopySketch = async () => {
    try {
      await navigator.clipboard.writeText(ESP32_TRAFFIC_ARDUINO_SKETCH);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // Fallback copy via temporary textarea
      const textarea = document.createElement('textarea');
      textarea.value = ESP32_TRAFFIC_ARDUINO_SKETCH;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    }
  };

  const handleDownloadIno = () => {
    const blob = new Blob([ESP32_TRAFFIC_ARDUINO_SKETCH], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Sahayata_Traffic_ESP32_BLE.ino';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        {/* Top Live Hardware Control Strip */}
        <div className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Left: Live Connection Telemetry & Latest BLE Frame */}
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-stone-100 border-stone-200 text-stone-600'
              }`}
            >
              {isConnected ? (
                <BluetoothConnected className="w-5 h-5" />
              ) : (
                <Cpu className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-950">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isConnected
                        ? 'bg-emerald-500'
                        : isConnecting
                        ? 'bg-amber-500'
                        : 'bg-stone-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {isConnected
                      ? isOr
                        ? 'ESP32 ହାର୍ଡୱେର୍ ସଂଯୁକ୍ତ'
                        : 'ESP32 Hardware Connected'
                      : isConnecting
                      ? isOr
                        ? 'ESP32 ସହ ସଂଯୋଗ ହେଉଛି...'
                        : 'Connecting to ESP32...'
                      : isOr
                      ? 'ସିମୁଲେସନ୍ ମୋଡ୍ (ହାର୍ଡୱେର୍ ପ୍ରସ୍ତୁତ)'
                      : 'Simulation Mode'}
                  </span>
                </span>

                {isConnected && deviceName && (
                  <>
                    <span className="text-stone-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-mono-tabular font-semibold text-emerald-800 truncate">
                      {deviceName}
                    </span>
                  </>
                )}

                {latestCommand && (
                  <>
                    <span className="text-stone-300 hidden sm:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-stone-600 font-mono-tabular">
                      {isConnected ? 'TX:' : 'SIM:'}{' '}
                      <strong className="text-stone-900">{latestCommand.command}</strong>
                    </span>
                  </>
                )}
              </div>

              <p className="text-xs text-stone-600 leading-relaxed">
                {isConnected
                  ? isOr
                    ? 'ସବୁଜ/ହଳଦିଆ/ଲାଲ୍ ସିଗ୍ନାଲ୍ ଓ ଜରୁରୀ ଓଭରରାଇଡ୍ ସିଧାସଳଖ ESP32 LED ସହ ସିଙ୍କ୍ ହେଉଛି (ୱାଇ-ଫାଇ ବିନା)।'
                    : 'Physical Red, Yellow, and Green LEDs are synced live via Web Bluetooth (no Wi-Fi required).'
                  : isOr
                  ? 'ୱାଇ-ଫାଇ ବିନା ବ୍ଲୁଟୁଥ୍ ଦ୍ୱାରା ଅସଲି ESP32 ଟ୍ରାଫିକ୍ ଲାଇଟ୍ ମଡେଲ୍ ନିୟନ୍ତ୍ରଣ କରନ୍ତୁ।'
                  : 'Pair directly with an ESP32 traffic light prototype over Web Bluetooth (BLE) — zero Wi-Fi setup required.'}
              </p>
            </div>
          </div>

          {/* Right: Connect Hardware Primary CTA + Collapsible Setup Drawer Toggle */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isConnected ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BluetoothOff className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ESP32 ବିଚ୍ଛିନ୍ନ କରନ୍ତୁ' : 'Disconnect ESP32'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnect}
                disabled={isConnecting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isConnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Bluetooth className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isConnecting
                    ? isOr
                      ? 'ଖୋଜୁଛି...'
                      : 'Pairing BLE...'
                    : isOr
                    ? 'ଅସଲି ହାର୍ଡୱେର୍ ଯୋଡ଼ନ୍ତୁ (ESP32 BLE)'
                    : 'Connect Real Hardware (ESP32 BLE)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSetupOpen((v) => !v)}
              aria-expanded={setupOpen}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-4 h-4 text-stone-600 shrink-0" />
              <span>{isOr ? 'ESP32 ସେଟଅପ୍ ଓ କୋଡ୍' : 'ESP32 Setup & Code'}</span>
              {setupOpen ? (
                <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Inline Warning if Browser Lacks Web Bluetooth or Pairing Fails */}
        {(bleError || !bleSupported) && (
          <div className="px-4 sm:px-5 pb-3.5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  {bleError ||
                    (isOr
                      ? 'ଏହି ବ୍ରାଉଜରରେ Web Bluetooth ସମର୍ଥିତ ନୁହେଁ। ଅସଲି ESP32 ସଂଯୋଗ ପାଇଁ Chrome କିମ୍ବା Edge (Desktop/Android) ବ୍ୟବହାର କରନ୍ତୁ। ସିମୁଲେସନ୍ ମୋଡ୍ ପୂର୍ଣ୍ଣ କାମ କରୁଛି।'
                      : 'Web Bluetooth requires Chrome or Edge on Desktop/Android over HTTPS. You can continue demonstrating everything seamlessly in Simulation Mode.')}
                </span>
              </div>
              {bleError && (
                <button
                  type="button"
                  onClick={onDismissError}
                  className="text-xs font-bold text-amber-900 hover:underline cursor-pointer shrink-0"
                >
                  {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Collapsible ESP32 Hardware Setup Drawer (Pin Wiring + BLE Command Log + Open Sketch Modal) */}
        {setupOpen && (
          <div className="border-t border-stone-200 bg-stone-50/75 p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-stone-900">
                  {isOr
                    ? 'ESP32 ବ୍ଲୁଟୁଥ୍ ହାର୍ଡୱେର୍ ସେଟଅପ୍ ଓ ପିନ୍-ୱାୟାରିଂ ଗାଇଡ୍'
                    : 'ESP32 BLE Hardware Setup & Pin-Wiring Guide'}
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  {isOr
                    ? `Arduino IDE ରେ କୋଡ୍ ଅପଲୋଡ୍ କରନ୍ତୁ → "${ESP32_BLE_DEVICE_NAME}" ଭାବେ ପେୟାର୍ କରନ୍ତୁ (220Ω ରେଜିଷ୍ଟର୍ ସହ LED ସଂଯୋଗ)`
                    : `Flash the Arduino sketch to your ESP32 DevKit, wire LEDs via 220Ω resistors, and pair as "${ESP32_BLE_DEVICE_NAME}".`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCodeModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Code2 className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ESP32 କୋଡ୍ ଦେଖନ୍ତୁ / କପି କରନ୍ତୁ' : 'View / Copy ESP32 Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadIno}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isOr ? '.ino ଡାଉନଲୋଡ୍' : 'Download .ino'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Precision SVG ESP32 Pin-Wiring Diagram */}
              <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-stone-900">
                    {isOr ? 'ESP32 DevKit ପିନ୍ ୱାୟାରିଂ ଚିତ୍ର (Lane 1 & Lane 2)' : 'ESP32 DevKit Pin-Wiring Diagram (Lane 1 & Lane 2)'}
                  </span>
                  <span className="font-mono-tabular text-stone-500">3.3V Logic · 220Ω × 6</span>
                </div>

                <svg
                  viewBox="0 0 640 275"
                  role="img"
                  aria-label="ESP32 GPIO Pin Wiring Diagram for Lane 1 and Lane 2 Traffic Signal LEDs"
                  className="w-full h-auto rounded-lg bg-slate-950 border border-slate-800 block"
                >
                  {/* Subtle PCB Grid */}
                  <defs>
                    <pattern id="pcbGrid" width="16" height="16" patternUnits="userSpaceOnUse">
                      <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#1e293b" strokeWidth="0.6" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="640" height="275" fill="#0b1220" />
                  <rect x="0" y="0" width="640" height="275" fill="url(#pcbGrid)" opacity="0.6" />

                  {/* ESP32 DevKit Module (Center) */}
                  <rect x="235" y="24" width="170" height="224" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="1.8" />
                  {/* RF Shield */}
                  <rect x="262" y="40" width="116" height="68" rx="4" fill="#334155" stroke="#64748b" strokeWidth="1.2" />
                  <text x="320" y="69" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                    ESP32-WROOM
                  </text>
                  <text x="320" y="86" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="600">
                    BLE UART Controller
                  </text>
                  {/* USB Port at bottom */}
                  <rect x="296" y="232" width="48" height="18" rx="3" fill="#64748b" />
                  <text x="320" y="244" textAnchor="middle" fill="#0f172a" fontSize="8" fontWeight="800">
                    USB
                  </text>

                  {/* Left Pin Headers (Lane 1: GPIO 25, 26, 27 + GND) */}
                  {[
                    { pin: 'GPIO 25', y: 66, color: '#ef4444', label: 'L1 RED' },
                    { pin: 'GPIO 26', y: 112, color: '#f59e0b', label: 'L1 YEL' },
                    { pin: 'GPIO 27', y: 158, color: '#10b981', label: 'L1 GRN' },
                  ].map((item) => (
                    <g key={item.pin}>
                      {/* Pin Pad */}
                      <circle cx="243" cy={item.y} r="4" fill="#fbbf24" stroke="#0f172a" strokeWidth="1" />
                      <text x="252" y={item.y + 3.5} fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                        {item.pin}
                      </text>
                      {/* Wire to Resistor */}
                      <line x1="239" y1={item.y} x2="178" y2={item.y} stroke={item.color} strokeWidth="2.2" />
                      {/* 220Ω Resistor */}
                      <rect x="142" y={item.y - 6} width="36" height="12" rx="3" fill="#d6c5a3" stroke="#92400e" strokeWidth="1" />
                      <text x="160" y={item.y + 3} textAnchor="middle" fill="#1e293b" fontSize="7.5" fontWeight="800">
                        220Ω
                      </text>
                      {/* Wire to LED */}
                      <line x1="142" y1={item.y} x2="108" y2={item.y} stroke={item.color} strokeWidth="2.2" />
                      {/* LED Housing */}
                      <circle cx="96" cy={item.y} r="10" fill={item.color} opacity="0.24" />
                      <circle cx="96" cy={item.y} r="6.5" fill={item.color} stroke="#f8fafc" strokeWidth="1" />
                      {/* Cathode to Common GND Bus */}
                      <line x1="86" y1={item.y} x2="46" y2={item.y} stroke="#64748b" strokeWidth="1.8" />
                      {/* Label */}
                      <text x="96" y={item.y - 14} textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                        {item.label}
                      </text>
                    </g>
                  ))}

                  {/* Left Common GND Bus */}
                  <line x1="46" y1="66" x2="46" y2="208" stroke="#64748b" strokeWidth="2.2" />
                  <line x1="46" y1="208" x2="239" y2="208" stroke="#64748b" strokeWidth="2.2" strokeDasharray="5 3" />
                  <circle cx="243" cy="208" r="4" fill="#94a3b8" stroke="#0f172a" strokeWidth="1" />
                  <text x="252" y="211.5" fill="#94a3b8" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    GND
                  </text>
                  <text x="34" y="142" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="700" transform="rotate(-90 34 142)">
                    COMMON GND
                  </text>
                  <text x="115" y="28" textAnchor="middle" fill="#38bdf8" fontSize="10.5" fontWeight="800">
                    LANE 1 (NORTH)
                  </text>

                  {/* Right Pin Headers (Lane 2: GPIO 12, 13, 14 + GND) */}
                  {[
                    { pin: 'GPIO 12', y: 66, color: '#ef4444', label: 'L2 RED' },
                    { pin: 'GPIO 13', y: 112, color: '#f59e0b', label: 'L2 YEL' },
                    { pin: 'GPIO 14', y: 158, color: '#10b981', label: 'L2 GRN' },
                  ].map((item) => (
                    <g key={item.pin}>
                      <circle cx="397" cy={item.y} r="4" fill="#fbbf24" stroke="#0f172a" strokeWidth="1" />
                      <text x="388" y={item.y + 3.5} textAnchor="end" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                        {item.pin}
                      </text>
                      <line x1="401" y1={item.y} x2="462" y2={item.y} stroke={item.color} strokeWidth="2.2" />
                      <rect x="462" y={item.y - 6} width="36" height="12" rx="3" fill="#d6c5a3" stroke="#92400e" strokeWidth="1" />
                      <text x="480" y={item.y + 3} textAnchor="middle" fill="#1e293b" fontSize="7.5" fontWeight="800">
                        220Ω
                      </text>
                      <line x1="498" y1={item.y} x2="532" y2={item.y} stroke={item.color} strokeWidth="2.2" />
                      <circle cx="544" cy={item.y} r="10" fill={item.color} opacity="0.24" />
                      <circle cx="544" cy={item.y} r="6.5" fill={item.color} stroke="#f8fafc" strokeWidth="1" />
                      <line x1="554" y1={item.y} x2="594" y2={item.y} stroke="#64748b" strokeWidth="1.8" />
                      <text x="544" y={item.y - 14} textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                        {item.label}
                      </text>
                    </g>
                  ))}

                  {/* Right Common GND Bus */}
                  <line x1="594" y1="66" x2="594" y2="208" stroke="#64748b" strokeWidth="2.2" />
                  <line x1="594" y1="208" x2="401" y2="208" stroke="#64748b" strokeWidth="2.2" strokeDasharray="5 3" />
                  <circle cx="397" cy="208" r="4" fill="#94a3b8" stroke="#0f172a" strokeWidth="1" />
                  <text x="388" y="211.5" textAnchor="end" fill="#94a3b8" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    GND
                  </text>
                  <text x="608" y="142" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="700" transform="rotate(90 608 142)">
                    COMMON GND
                  </text>
                  <text x="525" y="28" textAnchor="middle" fill="#38bdf8" fontSize="10.5" fontWeight="800">
                    LANE 2 (EAST)
                  </text>

                  {/* Footer Note */}
                  <text x="320" y="266" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                    Optional 4-Way Extension: Lane 3 (South) = GPIO 16/17/18 · Lane 4 (West) = GPIO 19/21/22
                  </text>
                </svg>

                {/* Compact GPIO Reference Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-stone-500">
                        <th className="py-1.5 pr-3 font-semibold">{isOr ? 'ଲେନ୍' : 'Lane'}</th>
                        <th className="py-1.5 pr-3 font-semibold">{isOr ? 'ଦିଗ' : 'Direction'}</th>
                        <th className="py-1.5 pr-3 font-semibold text-rose-700">Red</th>
                        <th className="py-1.5 pr-3 font-semibold text-amber-700">Yellow</th>
                        <th className="py-1.5 font-semibold text-emerald-700">Green</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-mono-tabular">
                      {ESP32_PIN_MAPPINGS.map((row) => (
                        <tr key={row.lane} className="text-stone-800">
                          <td className="py-1.5 pr-3 font-bold">{row.lane}</td>
                          <td className="py-1.5 pr-3 font-sans text-stone-600">
                            {isOr ? row.directionOr : row.directionEn}
                          </td>
                          <td className="py-1.5 pr-3">GPIO {row.redPin}</td>
                          <td className="py-1.5 pr-3">GPIO {row.yellowPin}</td>
                          <td className="py-1.5">GPIO {row.greenPin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right Column: Live BLE Command Monitor & Quick Hardware Tests */}
              <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                    <Terminal className="w-4 h-4 text-indigo-700" />
                    <span>{isOr ? 'ଲାଇଭ୍ BLE କମାଣ୍ଡ୍ ଲଗ୍' : 'Live BLE Serial Command Stream'}</span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-stone-500">
                    {isConnected ? 'BLE TX Active' : 'Preview Log'}
                  </span>
                </div>

                {/* Quick Hardware Test Triggers */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSendManualCommand('DEMO:TEST')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 text-indigo-700" />
                    <span>{isOr ? 'LED ପରୀକ୍ଷା (DEMO:TEST)' : 'Test LEDs (DEMO:TEST)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendManualCommand('ALL:RED')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer whitespace-nowrap"
                  >
                    <OctagonAlert className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ALL:RED ପଠାନ୍ତୁ' : 'Send ALL:RED'}</span>
                  </button>
                </div>

                {/* Command History Console */}
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono-tabular text-xs space-y-1.5 min-h-[168px] max-h-[210px] overflow-y-auto">
                  {commandLog.length === 0 ? (
                    <p className="text-slate-400">
                      {isOr
                        ? 'ସିଗ୍ନାଲ୍ ବଦଳିଲେ BLE କମାଣ୍ଡ୍ ଏଠାରେ ଦେଖାଯିବ (ଯଥା LANE1:GREEN:10)...'
                        : 'Signal state commands (e.g., LANE1:GREEN:10, LANE1:YELLOW:3, ALL:RED) appear here live...'}
                    </p>
                  ) : (
                    commandLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 text-[11px] border-b border-slate-800/70 pb-1 last:border-b-0 last:pb-0"
                      >
                        <span className="text-slate-500 shrink-0">{entry.timestamp}</span>
                        <span className="text-emerald-300 font-bold truncate flex-1">
                          {entry.command}
                        </span>
                        <span
                          className={`shrink-0 ${
                            entry.delivered ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {entry.delivered ? 'BLE OK' : 'SIM'}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* 3-Step Quick Setup Reminder */}
                <ol className="text-xs text-stone-600 space-y-1 list-decimal list-inside">
                  <li>
                    {isOr
                      ? 'Arduino IDE ରେ "ESP32 Dev Module" ବାଛି କୋଡ୍ ଅପଲୋଡ୍ କରନ୍ତୁ।'
                      : 'Upload sketch in Arduino IDE (Board: ESP32 Dev Module).'}
                  </li>
                  <li>
                    {isOr
                      ? 'ପ୍ରତ୍ୟେକ LED ସହ 220Ω ରେଜିଷ୍ଟର୍ ଲଗାଇ GPIO 25–27 ଓ 12–14 ରେ ଯୋଡ଼ନ୍ତୁ।'
                      : 'Wire Lane 1 (GPIO 25/26/27) & Lane 2 (GPIO 12/13/14) LEDs via 220Ω resistors.'}
                  </li>
                  <li>
                    {isOr
                      ? 'ଉପରେ ଥିବା "Connect Real Hardware (ESP32 BLE)" ବଟନ୍ ଦବାଇ ପେୟାର୍ କରନ୍ତୁ।'
                      : 'Click "Connect Real Hardware (ESP32 BLE)" above and select Sahayata-Traffic-ESP32.'}
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ================================================================== */}
      {/* READY-TO-UPLOAD ESP32 ARDUINO C++ SKETCH MODAL                     */}
      {/* ================================================================== */}
      {codeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="esp32-code-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCodeModalOpen(false);
          }}
        >
          <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="esp32-code-modal-title"
                  className="text-base sm:text-lg font-extrabold text-stone-950"
                >
                  {isOr
                    ? 'ESP32 Arduino IDE C++ କୋଡ୍ (BLEDevice.h)'
                    : 'ESP32 Arduino IDE C++ Sketch (BLEDevice.h)'}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {isOr
                    ? 'GPIO 25/26/27 (Lane 1) · GPIO 12/13/14 (Lane 2) · GPIO 16–22 (Optional Lane 3 & 4)'
                    : 'Ready to upload · Lane 1: GPIO 25/26/27 · Lane 2: GPIO 12/13/14 · Optional Lane 3/4: GPIO 16–22'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySketch()}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    copiedCode
                      ? 'bg-emerald-700 text-white'
                      : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                  }`}
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{isOr ? 'କପି ହୋଇଗଲା!' : 'Copied to Clipboard'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ କୋଡ୍ କପି କରନ୍ତୁ' : 'Copy ESP32 Code'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadIno}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>.ino</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCodeModalOpen(false)}
                  aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close modal'}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Code Viewer */}
            <div className="flex-1 overflow-auto bg-slate-950 p-4 sm:p-5">
              <pre className="text-xs sm:text-[13px] leading-relaxed font-mono-tabular text-slate-100 whitespace-pre select-all">
                <code>{ESP32_TRAFFIC_ARDUINO_SKETCH}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
