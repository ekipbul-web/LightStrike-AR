import { BluetoothLowEnergy as BLE } from '@capgo/capacitor-bluetooth-low-energy';

export const LS_SERVICE = 'a6e10000-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_ROOM = 'a6e10001-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_COMMAND = 'a6e10002-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_STATE = 'a6e10003-7b5a-4c8d-9f31-2d4e6a8b0001';

const enc = new TextEncoder();
const dec = new TextDecoder();
const bytes = (s) => Array.from(enc.encode(s));
const sameUuid = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
const str = (v) => dec.decode(new Uint8Array(v || []));
let listeners = [];
let connectedDevice = null;
let roomCode = null;
let roomNonce = null;
let joinedPlayers = new Set();
let discoveredPlayers = new Set();
let lastSequence = new Map();
let rateWindow = new Map();

const randomHex = (size = 16) => {
  const data = crypto.getRandomValues(new Uint8Array(size));
  return Array.from(data, (v) => v.toString(16).padStart(2, '0')).join('');
};
const randomPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8, '0');
const digest = async (pin, nonce) => {
  const data = await crypto.subtle.digest('SHA-256', enc.encode(`LightStrike|v2|${pin}|${nonce}`));
  return Array.from(new Uint8Array(data), (v) => v.toString(16).padStart(2, '0')).join('');
};
const safeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

async function clearListeners() {
  await Promise.all(listeners.map((item) => item.remove().catch(() => {})));
  listeners = [];
}

export async function prepareBluetooth(mode = 'central') {
  await BLE.initialize({ mode });
  const available = await BLE.isAvailable();
  if (!available.available) throw new Error('Bu cihaz BLE Bluetooth-u dəstəkləmir.');
  const enabled = await BLE.isEnabled();
  if (!enabled.enabled) throw new Error('Bluetooth-u telefonun ayarlarından aktivləşdirin.');
  const permission = await BLE.requestPermissions();
  if (Object.values(permission).some((value) => value === 'denied')) {
    throw new Error('Bluetooth icazəsi verilmədi. Tətbiq ayarlarından icazə verin.');
  }
}

export async function createBluetoothRoom(onPlayers = () => {}, onEvent = () => {}) {
  await stopBluetooth();
  await prepareBluetooth('peripheral');
  roomCode = randomPin();
  roomNonce = randomHex(16);
  joinedPlayers = new Set();
  discoveredPlayers = new Set();
  lastSequence = new Map();
  rateWindow = new Map();
  await BLE.addGattService({
    service: LS_SERVICE,
    characteristics: [
      { uuid: LS_ROOM, properties: { read: true }, value: bytes(`R2:${roomNonce}`) },
      { uuid: LS_COMMAND, properties: { write: true, writeWithoutResponse: false }, value: bytes('') },
      { uuid: LS_STATE, properties: { read: true, notify: true }, value: bytes('WAIT') }
    ]
  });
  listeners.push(await BLE.addListener('centralConnected', ({ deviceId }) => {
    if (typeof deviceId === 'string') discoveredPlayers.add(deviceId);
  }));
  listeners.push(await BLE.addListener('centralDisconnected', ({ deviceId }) => {
    discoveredPlayers.delete(deviceId);
    joinedPlayers.delete(deviceId);
    lastSequence.delete(deviceId);
    rateWindow.delete(deviceId);
    onPlayers(joinedPlayers.size + 1);
  }));
  listeners.push(await BLE.addListener('gattCharacteristicWriteRequest', async ({ deviceId, characteristic, value }) => {
    if (!sameUuid(characteristic, LS_COMMAND) || !discoveredPlayers.has(deviceId)) return;
    const message = str(value);
    if (!message || message.length > 96) return;

    const now = Date.now();
    const window = rateWindow.get(deviceId) || { started: now, count: 0 };
    if (now - window.started > 1000) { window.started = now; window.count = 0; }
    window.count += 1;
    rateWindow.set(deviceId, window);
    if (window.count > 12) return;

    if (message.startsWith('J:') && !joinedPlayers.has(deviceId) && joinedPlayers.size < 1) {
      const supplied = message.slice(2);
      if (!/^[a-f0-9]{64}$/.test(supplied)) return;
      const expected = await digest(roomCode, roomNonce);
      if (!safeEqual(supplied, expected)) return;
      joinedPlayers.add(deviceId);
      lastSequence.set(deviceId, -1);
      onPlayers(joinedPlayers.size + 1);
      onEvent({ type: 'join', deviceId });
      return;
    }

    if (!joinedPlayers.has(deviceId)) return;
    if (message.startsWith('F:')) {
      const parts = message.split(':');
      if (parts.length !== 4) return;
      const sequence = Number(parts[1]);
      const x = Number(parts[2]);
      const y = Number(parts[3]);
      const previous = lastSequence.get(deviceId) ?? -1;
      if (!Number.isSafeInteger(sequence) || sequence <= previous || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return;
      lastSequence.set(deviceId, sequence);
      onEvent({ type: 'fire', deviceId, sequence, x, y });
    } else if (message === 'L') {
      joinedPlayers.delete(deviceId);
      lastSequence.delete(deviceId);
      onPlayers(joinedPlayers.size + 1);
      onEvent({ type: 'leave', deviceId });
    }
  }));
  await BLE.startAdvertising({ name: 'LIGHTSTRIKE', services: [LS_SERVICE], includeName: true });
  return { code: roomCode, stop: stopBluetooth };
}

export async function scanBluetoothRooms(onRoom = () => {}) {
  await clearListeners();
  await prepareBluetooth('central');
  await BLE.stopScan().catch(() => {});
  listeners.push(await BLE.addListener('deviceScanned', ({ device }) => {
    const services = (device.serviceUuids || []).map((item) => item.toLowerCase());
    if (!services.includes(LS_SERVICE) || !device.deviceId) return;
    onRoom({ deviceId: device.deviceId, name: device.name || 'LIGHTSTRIKE', rssi: device.rssi });
  }));
  await BLE.startScan({ services: [LS_SERVICE], timeout: 0, allowDuplicates: false });
  return stopBluetooth;
}

export async function joinBluetoothRoom(deviceId, pin, onState = () => {}) {
  if (!/^\d{8}$/.test(String(pin))) throw new Error('Otaq PIN-i 8 rəqəm olmalıdır.');
  await BLE.stopScan().catch(() => {});
  await BLE.connect({ deviceId });
  connectedDevice = deviceId;
  try {
    await BLE.discoverServices({ deviceId });
    const room = await BLE.readCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_ROOM });
    const roomText = str(room.value);
    const match = roomText.match(/^R2:([a-f0-9]{32})$/);
    if (!match) throw new Error('Bu cihaz etibarlı LightStrike otağı deyil.');
    const proof = await digest(String(pin), match[1]);
    await BLE.startCharacteristicNotifications({ deviceId, service: LS_SERVICE, characteristic: LS_STATE });
    listeners.push(await BLE.addListener('characteristicChanged', (event) => {
      if (event.deviceId === deviceId && sameUuid(event.service, LS_SERVICE) && sameUuid(event.characteristic, LS_STATE)) onState(str(event.value));
    }));
    await BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`J:${proof}`), type: 'withResponse' });
    return {
      room: 'SECURE ROOM',
      sendFire: (sequence, x, y) => {
        if (!Number.isSafeInteger(sequence) || sequence < 0 || !Number.isFinite(x) || !Number.isFinite(y)) return Promise.reject(new Error('Yanlış atəş məlumatı.'));
        return BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`F:${sequence}:${Math.round(Math.max(0, Math.min(100, x)))}:${Math.round(Math.max(0, Math.min(100, y)))}`), type: 'withResponse' });
      },
      leave: async () => {
        await BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes('L'), type: 'withResponse' }).catch(() => {});
        await stopBluetooth();
      }
    };
  } catch (error) {
    await BLE.disconnect({ deviceId }).catch(() => {});
    connectedDevice = null;
    await clearListeners();
    throw error;
  }
}

export async function broadcastMatchState(state) {
  const value = typeof state === 'string' ? state.slice(0, 180) : JSON.stringify({p:state.phase==='LIVE'?1:2,r:state.round,t:state.time,d:state.seed,s:state.scores,h:state.health,n:state.hits,m:state.misses}).slice(0, 180);
  await BLE.setGattCharacteristicValue({ service: LS_SERVICE, characteristic: LS_STATE, value: bytes(value) });
  await BLE.notifyGattCharacteristicChanged({ service: LS_SERVICE, characteristic: LS_STATE, value: bytes(value) });
}

export async function stopBluetooth() {
  await BLE.stopScan().catch(() => {});
  await BLE.stopAdvertising().catch(() => {});
  if (connectedDevice) await BLE.disconnect({ deviceId: connectedDevice }).catch(() => {});
  connectedDevice = null;
  roomCode = null;
  roomNonce = null;
  joinedPlayers.clear();
  discoveredPlayers.clear();
  lastSequence.clear();
  rateWindow.clear();
  await clearListeners();
}
