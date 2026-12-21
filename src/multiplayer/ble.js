import { BluetoothLowEnergy as BLE } from '@capgo/capacitor-bluetooth-low-energy';

export const LS_SERVICE = 'a6e10000-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_ROOM = 'a6e10001-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_COMMAND = 'a6e10002-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_STATE = 'a6e10003-7b5a-4c8d-9f31-2d4e6a8b0001';

const enc = new TextEncoder();
const dec = new TextDecoder();
const bytes = (s) => Array.from(enc.encode(s));
const str = (v) => dec.decode(new Uint8Array(v || []));
const randomCode = () => String(Math.floor(100000 + Math.random() * 900000));

let activeListeners = [];
let activeDevice = null;
let hostCode = null;
let hostPlayers = new Set();\n  pendingPlayers = new Set();\nlet pendingPlayers = new Set();

async function clearListeners() {
  await Promise.all(activeListeners.map((h) => h.remove().catch(() => {})));
  activeListeners = [];
}

export async function prepareBluetooth(mode = 'central') {
  await BLE.initialize({ mode });
  const available = await BLE.isAvailable();
  if (!available.available) throw new Error('Bu cihaz BLE Bluetooth-u dəstəkləmir.');
  const enabled = await BLE.isEnabled();
  if (!enabled.enabled) throw new Error('Bluetooth-u telefonda aktivləşdirin.');
  const permissions = await BLE.requestPermissions();
  if (permissions.bluetooth !== 'granted') throw new Error('Bluetooth icazəsi verilmədi.');
}

export async function createBluetoothRoom(onPlayerChange = () => {}, onCommand = () => {}) {
  await clearListeners();
  await prepareBluetooth('peripheral');
  hostCode = randomCode();
  hostPlayers = new Set();
  await BLE.addGattService({
    service: LS_SERVICE,
    characteristics: [
      { uuid: LS_ROOM, properties: { read: true }, value: bytes(`R:${hostCode}:1`) },
      { uuid: LS_COMMAND, properties: { write: true, writeWithoutResponse: false }, value: bytes('') },
      { uuid: LS_STATE, properties: { read: true, notify: true }, value: bytes('WAIT') }
    ]
  });
  activeListeners.push(await BLE.addListener('centralConnected', ({ deviceId }) => {
    hostPlayers.add(deviceId);
    onPlayerChange(hostPlayers.size + 1);
  }));
  activeListeners.push(await BLE.addListener('centralDisconnected', ({ deviceId }) => {
    hostPlayers.delete(deviceId);
    onPlayerChange(hostPlayers.size + 1);
  }));
  activeListeners.push(await BLE.addListener('gattCharacteristicWriteRequest', ({ deviceId, characteristic, value }) => {
    if (characteristic !== LS_COMMAND || !hostPlayers.has(deviceId)) return;
    const message = str(value);
    if (message.length > 48) return;
    if (message.startsWith('J:') && message.slice(2) === hostCode) {
      onCommand({ type: 'join', deviceId });
      return;
    }
    if (message.startsWith('F:')) onCommand({ type: 'fire', deviceId, sequence: Number(message.slice(2)) || 0 });
    if (message === 'L') {
      hostPlayers.delete(deviceId);
      onPlayerChange(hostPlayers.size + 1);
    }
  }));
  await BLE.startAdvertising({ name: 'LIGHTSTRIKE', services: [LS_SERVICE], includeName: true });
  return { code: hostCode, stop: stopBluetooth };
}

export async function scanBluetoothRooms(onRoom = () => {}) {
  await clearListeners();
  await prepareBluetooth('central');
  await BLE.stopScan().catch(() => {});
  activeListeners.push(await BLE.addListener('deviceScanned', ({ device }) => {
    if (!(device.serviceUuids || []).some((id) => id.toLowerCase() === LS_SERVICE)) return;
    onRoom({ deviceId: device.deviceId, name: device.name || 'LightStrike player', rssi: device.rssi });
  }));
  await BLE.startScan({ services: [LS_SERVICE], timeout: 0, allowDuplicates: false });
  return stopBluetooth;
}

export async function joinBluetoothRoom(deviceId, onState = () => {}) {
  await BLE.stopScan().catch(() => {});
  await BLE.connect({ deviceId });
  activeDevice = deviceId;
  await BLE.discoverServices({ deviceId });
  const room = await BLE.readCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_ROOM });
  const roomText = str(room.value);
  if (!roomText.startsWith('R:')) throw new Error('Bu cihaz etibarlı LightStrike otağı deyil.');
  await BLE.startCharacteristicNotifications({ deviceId, service: LS_SERVICE, characteristic: LS_STATE });
  activeListeners.push(await BLE.addListener('characteristicChanged', (event) => {
    if (event.deviceId === deviceId && event.characteristic === LS_STATE) onState(str(event.value));
  }));
  await BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`J:${roomText.split(':')[1]}`), type: 'withResponse' });
  return { room: roomText, sendFire: (sequence) => BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`F:${sequence}`), type: 'withResponse' }), leave: stopBluetooth };
}

export async function broadcastMatchState(state) {
  const value = String(state).slice(0, 18);
  await BLE.notifyGattCharacteristicChanged({ service: LS_SERVICE, characteristic: LS_STATE, value: bytes(value) });
}

export async function stopBluetooth() {
  await BLE.stopScan().catch(() => {});
  await BLE.stopAdvertising().catch(() => {});
  if (activeDevice) await BLE.disconnect({ deviceId: activeDevice }).catch(() => {});
  activeDevice = null;
  hostCode = null;
  hostPlayers.clear();
  await clearListeners();
}
