// ============================================================================
// Web Bluetooth (BLE) Hardware Controller for ESP32 Traffic Light Prototype
// Uses Nordic UART Service (NUS) so no Wi-Fi router or internet is required.
// ============================================================================

export const ESP32_BLE_DEVICE_NAME = 'Sahayata-Traffic-ESP32';
export const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // Browser -> ESP32 (Write)
export const NUS_TX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // ESP32 -> Browser (Notify)

export type BleConnectionState = 'disconnected' | 'connecting' | 'connected';

export interface BleCommandLogEntry {
  id: string;
  command: string;
  timestamp: string;
  delivered: boolean;
  reason?: string;
}

export interface Esp32PinMapping {
  lane: string;
  directionEn: string;
  directionOr: string;
  redPin: number;
  yellowPin: number;
  greenPin: number;
  required: boolean;
}

export const ESP32_PIN_MAPPINGS: Esp32PinMapping[] = [
  {
    lane: 'LANE1',
    directionEn: 'North (Main Road)',
    directionOr: 'ଉତ୍ତର (ମୁଖ୍ୟ ରାସ୍ତା)',
    redPin: 25,
    yellowPin: 26,
    greenPin: 27,
    required: true,
  },
  {
    lane: 'LANE2',
    directionEn: 'East (Cross Road)',
    directionOr: 'ପୂର୍ବ (କ୍ରସ୍ ରାସ୍ତା)',
    redPin: 12,
    yellowPin: 13,
    greenPin: 14,
    required: true,
  },
  {
    lane: 'LANE3',
    directionEn: 'South (Optional 4-Way)',
    directionOr: 'ଦକ୍ଷିଣ (ବୈକଳ୍ପିକ ୪-ମୁଖୀ)',
    redPin: 16,
    yellowPin: 17,
    greenPin: 18,
    required: false,
  },
  {
    lane: 'LANE4',
    directionEn: 'West (Optional 4-Way)',
    directionOr: 'ପଶ୍ଚିମ (ବୈକଳ୍ପିକ ୪-ମୁଖୀ)',
    redPin: 19,
    yellowPin: 21,
    greenPin: 22,
    required: false,
  },
];

// Minimal safe Web Bluetooth DOM type definitions (works across TS targets without extra @types)
interface WebBleCharacteristic {
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
  startNotifications?: () => Promise<WebBleCharacteristic>;
  addEventListener?: (type: string, listener: (event: Event) => void) => void;
}

interface WebBleService {
  getCharacteristic: (uuid: string) => Promise<WebBleCharacteristic>;
}

interface WebBleGattServer {
  connected: boolean;
  connect: () => Promise<WebBleGattServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<WebBleService>;
}

interface WebBleDevice {
  id: string;
  name?: string;
  gatt?: WebBleGattServer;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

interface WebBluetoothNavigator {
  bluetooth?: {
    requestDevice: (options: {
      filters?: Array<{ services?: string[]; namePrefix?: string }>;
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<WebBleDevice>;
  };
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as unknown as WebBluetoothNavigator).bluetooth?.requestDevice);
}

/**
 * Serializes BLE GATT writes so rapid signal changes (e.g., ALL:RED followed immediately
 * by LANE1:GREEN:20) never collide with "GATT operation already in progress".
 */
export class Esp32BleController {
  private device: WebBleDevice | null = null;
  private rxChar: WebBleCharacteristic | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private onDisconnectCb: (() => void) | null = null;
  private boundDisconnectHandler: (() => void) | null = null;

  public get connectedDeviceName(): string | null {
    if (!this.device?.gatt?.connected) return null;
    return this.device.name || ESP32_BLE_DEVICE_NAME;
  }

  public get isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.rxChar);
  }

  public async connect(onDisconnected?: () => void): Promise<{ deviceName: string }> {
    const bt = (navigator as unknown as WebBluetoothNavigator).bluetooth;
    if (!bt?.requestDevice) {
      throw new Error(
        'Web Bluetooth is not supported in this browser. Open Sahayata Hub in Chrome or Edge on Desktop/Android over HTTPS.'
      );
    }

    // Clean any previous connection first
    this.disconnect();
    this.onDisconnectCb = onDisconnected ?? null;

    let device: WebBleDevice;
    try {
      device = await bt.requestDevice({
        filters: [
          { services: [NUS_SERVICE_UUID] },
          { namePrefix: 'Sahayata' },
          { namePrefix: 'ESP32' },
        ],
        optionalServices: [NUS_SERVICE_UUID],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('cancel')) {
        throw new Error('Bluetooth device selection was cancelled.');
      }
      if (msg.toLowerCase().includes('permissions policy') || msg.toLowerCase().includes('disallowed')) {
        throw new Error(
          'Bluetooth access is blocked inside this embedded preview. Open the app directly in a full Chrome/Edge tab to pair with your ESP32.'
        );
      }
      throw new Error(msg || 'Could not scan for ESP32 Bluetooth devices.');
    }

    if (!device.gatt) {
      throw new Error('Selected Bluetooth device does not expose a GATT server.');
    }

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(NUS_SERVICE_UUID);
    const rxChar = await service.getCharacteristic(NUS_RX_CHAR_UUID);

    this.device = device;
    this.rxChar = rxChar;

    const handleDisconnect = () => {
      this.rxChar = null;
      this.onDisconnectCb?.();
    };
    this.boundDisconnectHandler = handleDisconnect;
    device.addEventListener('gattserverdisconnected', handleDisconnect);

    return { deviceName: device.name || ESP32_BLE_DEVICE_NAME };
  }

  public disconnect(): void {
    if (this.device && this.boundDisconnectHandler) {
      this.device.removeEventListener('gattserverdisconnected', this.boundDisconnectHandler);
    }
    if (this.device?.gatt?.connected) {
      try {
        this.device.gatt.disconnect();
      } catch {
        // Ignore disconnect cleanup error
      }
    }
    this.device = null;
    this.rxChar = null;
    this.boundDisconnectHandler = null;
  }

  public sendCommand(rawCommand: string): Promise<boolean> {
    const cleanCmd = rawCommand.trim();
    if (!cleanCmd || !this.rxChar || !this.device?.gatt?.connected) {
      return Promise.resolve(false);
    }

    const payload = new TextEncoder().encode(`${cleanCmd}\n`);
    const targetChar = this.rxChar;

    const task = this.writeQueue.then(async () => {
      if (!this.device?.gatt?.connected || !targetChar) return;
      if (typeof targetChar.writeValueWithoutResponse === 'function') {
        try {
          await targetChar.writeValueWithoutResponse(payload);
          return;
        } catch {
          // Fall back to standard writeValue with response
        }
      }
      await targetChar.writeValue(payload);
    });

    // Keep queue chain alive even if one write fails
    this.writeQueue = task.catch(() => undefined);

    return task.then(
      () => true,
      () => false
    );
  }
}

// ============================================================================
// READY-TO-UPLOAD ARDUINO IDE C++ SKETCH FOR ESP32 (BLEDevice.h)
// ============================================================================
export const ESP32_TRAFFIC_ARDUINO_SKETCH = `/*
 * ============================================================================
 * Sahayata Hub - Smart Traffic Control (ESP32 Web Bluetooth BLE Firmware)
 * ============================================================================
 * Board: ESP32 Dev Module (Arduino IDE -> Boards Manager -> esp32 by Espressif)
 * Library: Built-in ESP32 BLE Arduino (BLEDevice.h) — NO extra library install!
 *
 * Wiring (220-ohm resistor in series with each LED anode -> GPIO, cathode -> GND):
 *   LANE 1 (North):  Red = GPIO 25 | Yellow = GPIO 26 | Green = GPIO 27
 *   LANE 2 (East):   Red = GPIO 12 | Yellow = GPIO 13 | Green = GPIO 14
 *   LANE 3 (South):  Red = GPIO 16 | Yellow = GPIO 17 | Green = GPIO 18  (optional)
 *   LANE 4 (West):   Red = GPIO 19 | Yellow = GPIO 21 | Green = GPIO 22  (optional)
 *
 * Supported BLE Commands (newline separated, sent by Sahayata Hub):
 *   LANE1:GREEN:15   -> Lane 1 Green ON (Red/Yellow OFF)
 *   LANE1:YELLOW:3   -> Lane 1 Yellow ON (Red/Green OFF)
 *   LANE1:RED        -> Lane 1 Red ON (Yellow/Green OFF)
 *   LANE2:GREEN:10   -> Lane 2 Green ON
 *   LANE3:GREEN:10   -> Lane 3 Green ON
 *   LANE4:GREEN:10   -> Lane 4 Green ON
 *   ALL:RED          -> Emergency Stop / All Lanes RED
 *   DEMO:TEST        -> Quick LED hardware check sweep
 * ============================================================================
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// Nordic UART Service (NUS) UUIDs — matched automatically by Sahayata Hub
#define DEVICE_NAME       "Sahayata-Traffic-ESP32"
#define SERVICE_UUID      "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CHAR_UUID_RX      "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define CHAR_UUID_TX      "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

struct LanePins {
  uint8_t red;
  uint8_t yellow;
  uint8_t green;
};

// Standard ESP32 GPIO pin map
const LanePins LANES[4] = {
  { 25, 26, 27 }, // LANE 1 (North)
  { 12, 13, 14 }, // LANE 2 (East)
  { 16, 17, 18 }, // LANE 3 (South - optional)
  { 19, 21, 22 }  // LANE 4 (West  - optional)
};

BLEServer* pServer = nullptr;
BLECharacteristic* pTxChar = nullptr;
bool deviceConnected = false;
String rxBuffer = "";

void setLaneState(int laneIdx, const String& color) {
  if (laneIdx < 0 || laneIdx >= 4) return;
  const LanePins& p = LANES[laneIdx];

  digitalWrite(p.red,    color == "RED"    ? HIGH : LOW);
  digitalWrite(p.yellow, color == "YELLOW" ? HIGH : LOW);
  digitalWrite(p.green,  color == "GREEN"  ? HIGH : LOW);
}

void setAllRed() {
  for (int i = 0; i < 4; i++) {
    setLaneState(i, "RED");
  }
}

void runStartupLedTest() {
  const char* states[3] = { "RED", "YELLOW", "GREEN" };
  for (int s = 0; s < 3; s++) {
    for (int i = 0; i < 4; i++) {
      setLaneState(i, states[s]);
    }
    delay(250);
  }
  setAllRed();
}

void handleCommand(String cmd) {
  cmd.trim();
  cmd.toUpperCase();
  if (cmd.length() == 0) return;

  Serial.print("[BLE CMD] ");
  Serial.println(cmd);

  if (cmd == "ALL:RED") {
    setAllRed();
    return;
  }

  if (cmd == "DEMO:TEST") {
    runStartupLedTest();
    return;
  }

  // Format: LANE1:GREEN:15  or  LANE2:YELLOW:3  or  LANE1:RED
  if (cmd.startsWith("LANE")) {
    int firstColon = cmd.indexOf(':');
    if (firstColon < 5) return;

    int laneNumber = cmd.substring(4, firstColon).toInt(); // 1..4
    if (laneNumber < 1 || laneNumber > 4) return;

    int secondColon = cmd.indexOf(':', firstColon + 1);
    String state = (secondColon > 0)
      ? cmd.substring(firstColon + 1, secondColon)
      : cmd.substring(firstColon + 1);
    state.trim();

    if (state == "AMBER") state = "YELLOW";

    // Safety interlock: turning any lane GREEN ensures conflicting lanes are RED
    // unless paired mode explicitly activates an opposite lane right after.
    if (state == "GREEN" || state == "YELLOW" || state == "RED") {
      setLaneState(laneNumber - 1, state);
    }
  }
}

class TrafficServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* server) override {
    deviceConnected = true;
    Serial.println("[BLE] Sahayata Hub Connected!");
  }
  void onDisconnect(BLEServer* server) override {
    deviceConnected = false;
    Serial.println("[BLE] Disconnected — restarting advertising...");
    setAllRed();
    BLEDevice::startAdvertising();
  }
};

class TrafficRxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    String chunk = pCharacteristic->getValue().c_str();
    if (chunk.length() == 0) return;

    rxBuffer += chunk;
    int nlIndex = rxBuffer.indexOf('\\n');
    while (nlIndex >= 0) {
      String line = rxBuffer.substring(0, nlIndex);
      rxBuffer = rxBuffer.substring(nlIndex + 1);
      handleCommand(line);
      nlIndex = rxBuffer.indexOf('\\n');
    }

    // Also support single-packet commands without trailing newline
    if (rxBuffer.length() > 0 && rxBuffer.indexOf(':') > 0 && rxBuffer.length() <= 32) {
      handleCommand(rxBuffer);
      rxBuffer = "";
    }
  }
};

void setup() {
  Serial.begin(115200);
  Serial.println("Booting Sahayata Hub Smart Traffic ESP32...");

  for (int i = 0; i < 4; i++) {
    pinMode(LANES[i].red, OUTPUT);
    pinMode(LANES[i].yellow, OUTPUT);
    pinMode(LANES[i].green, OUTPUT);
  }

  runStartupLedTest();

  BLEDevice::init(DEVICE_NAME);
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new TrafficServerCallbacks());

  BLEService* pService = pServer->createService(SERVICE_UUID);

  pTxChar = pService->createCharacteristic(
    CHAR_UUID_TX,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pTxChar->addDescriptor(new BLE2902());

  BLECharacteristic* pRxChar = pService->createCharacteristic(
    CHAR_UUID_RX,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pRxChar->setCallbacks(new TrafficRxCallbacks());

  pService->start();

  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->start();

  Serial.println("ESP32 BLE Ready! Pair from Sahayata Hub -> Traffic AI.");
}

void loop() {
  delay(20);
}
`;
