import { BluetoothLowEnergy as BLE } from '@capgo/capacitor-bluetooth-low-energy';

export const LS_SERVICE = 'a6e10000-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_ROOM = 'a6e10001-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_COMMAND = 'a6e10002-7b5a-4c8d-9f31-2d4e6a8b0001';
export const LS_STATE = 'a6e10003-7b5a-4c8d-9f31-2d4e6a8b0001';

const enc = new TextEncoder();
const dec = new TextDecoder();
const bytes = (s) => Array.from(enc.encode(s));
const str = (v) => dec.decode(new Uint8Array(v || []));
let listeners = [];
let connectedDevice = null;
let roomCode = null;
let joinedPlayers = new Set();
let discoveredPlayers = new Set();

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
  await clearListeners();
  await prepareBluetooth('peripheral');
  roomCode = String(Math.floor(100000 + Math.random() * 900000));
  joinedPlayers = new Set();
  discoveredPlayers = new Set();
  await BLE.addGattService({
    service: LS_SERVICE,
    characteristics: [
      { uuid: LS_ROOM, properties: { read: true }, value: bytes(`R:${roomCode}:1`) },
      { uuid: LS_COMMAND, properties: { write: true, writeWithoutResponse: false }, value: bytes('') },
      { uuid: LS_STATE, properties: { read: true, notify: true }, value: bytes('WAIT') }
    ]
  });
  listeners.push(await BLE.addListener('centralConnected', ({ deviceId }) => {
    discoveredPlayers.add(deviceId);
  }));
  listeners.push(await BLE.addListener('centralDisconnected', ({ deviceId }) => {
    discoveredPlayers.delete(deviceId);
    if (joinedPlayers.delete(deviceId)) onPlayers(joinedPlayers.size + 1);
  }));
  listeners.push(await BLE.addListener('gattCharacteristicWriteRequest', ({ deviceId, characteristic, value }) => {
    if (characteristic !== LS_COMMAND || !discoveredPlayers.has(deviceId)) return;
    const message = str(value);
    if (message.length > 48) return;
    if (message.startsWith('J:') && message.slice(2) === roomCode && joinedPlayers.size < 4 && !joinedPlayers.has(deviceId)) {
      joinedPlayers.add(deviceId);
      onPlayers(joinedPlayers.size + 1);
      onEvent({ type: 'join', deviceId });
    } else if (joinedPlayers.has(deviceId) && message.startsWith('F:')) {
      const parts = message.split(':');
      const sequence = Number(parts[1]);
      const x = Number(parts[2]);
      const y = Number(parts[3]);
      if (Number.isSafeInteger(sequence) && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 100 && y >= 0 && y <= 100) onEvent({ type: 'fire', deviceId, sequence, x, y });
    } else if (message === 'L' && joinedPlayers.delete(deviceId)) {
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
    if (!services.includes(LS_SERVICE)) return;
    onRoom({ deviceId: device.deviceId, name: device.name || 'LIGHTSTRIKE', rssi: device.rssi });
  }));
  await BLE.startScan({ services: [LS_SERVICE], timeout: 0, allowDuplicates: false });
  return stopBluetooth;
}

export async function joinBluetoothRoom(deviceId, onState = () => {}) {
  await BLE.stopScan().catch(() => {});
  await BLE.connect({ deviceId });
  connectedDevice = deviceId;
  await BLE.discoverServices({ deviceId });
  const room = await BLE.readCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_ROOM });
  const roomText = str(room.value);
  if (!/^R:\d{6}:1$/.test(roomText)) throw new Error('Bu cihaz etibarlı LightStrike otağı deyil.');
  await BLE.startCharacteristicNotifications({ deviceId, service: LS_SERVICE, characteristic: LS_STATE });
  listeners.push(await BLE.addListener('characteristicChanged', (event) => {
    if (event.deviceId === deviceId && event.characteristic === LS_STATE) onState(str(event.value));
  }));
  await BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`J:${roomText.split(':')[1]}`), type: 'withResponse' });
  return {
    room: roomText,
    sendFire: (sequence, x, y) => BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes(`F:${sequence}:${Math.round(x)}:${Math.round(y)}`), type: 'withResponse' }),
    leave: async () => {
      await BLE.writeCharacteristic({ deviceId, service: LS_SERVICE, characteristic: LS_COMMAND, value: bytes('L'), type: 'withResponse' }).catch(() => {});
      await stopBluetooth();
    }
  };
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
  joinedPlayers.clear();
  discoveredPlayers.clear();
  await clearListeners();
}
