# Bluetooth multiplayer implementation status

## Added in this stage

- Added `@capgo/capacitor-bluetooth-low-energy` (Capacitor 8 compatible, open-source/free package).
- Added `src/multiplayer/ble.js` with a first BLE transport layer:
  - BLE peripheral host setup and room advertisement.
  - Central scan filtered by the LightStrike service UUID.
  - Join handshake using a short room code.
  - Player connect/disconnect tracking.
  - Fire command transport and match-state notifications.
  - Permission, Bluetooth availability, and Bluetooth enabled checks.
- BLE service UUID: `a6e10000-7b5a-4c8d-9f31-2d4e6a8b0001`.
- Room, command, and state characteristics use the UUIDs ending in `0001`, `0002`, and `0003`.

## Important status

This is transport groundwork, not a finished multiplayer mode. The BLE module is not yet connected to the game screens or scoring/health logic. No real-device Android-to-Android or iPhone interoperability test has been performed. The host-side write-request callback and notification behavior must be verified on both operating systems before calling multiplayer playable.

## Next integration steps

1. Add a Multiplayer lobby screen with Create Room / Find Room.
2. Connect the lobby callbacks to the match state and authoritative host scoring.
3. Add a short authenticated session token and replay/sequence validation; the six-digit room code is discovery/join convenience, not security.
4. Add iOS Bluetooth usage strings to the generated `Info.plist`.
5. Test two physical Android phones, then Android+iPhone; verify permissions, reconnect, host exit, and 2–5 players.
6. Never describe the web/PWA build as Bluetooth-capable: native Capacitor Android/iOS is required for peripheral mode.

## Protocol note

BLE payloads are deliberately short because default ATT MTU can be small. Do not send full JSON match snapshots over a single characteristic write. Use compact event packets or negotiated MTU and fragmentation with bounds checking.
