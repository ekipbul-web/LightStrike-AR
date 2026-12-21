# Stage 2 — Multiplayer lobby

## Delivered
- Home screen now has a Bluetooth Multiplayer entry.
- Lobby offers Create Room and Find Rooms.
- Host advertises a LightStrike BLE GATT service and displays a six-digit room code.
- Nearby scan results can be selected to connect and perform the room-code join handshake.
- Host sees joined player count; room admission is capped at five total devices.
- Host can send a short START state notification to connected clients.
- Leave/close cleans up scan, advertising, connection, and event listeners.

## Scope and limitations
This stage delivers a native BLE lobby and basic room signaling only. It does not yet make the shooting match playable across devices: target positions, hit validation, health, score, timer, and match-end state are not yet synchronized. The browser/PWA cannot use the native peripheral APIs; use an Android/iOS Capacitor build.

No real phone-to-phone test has been run in this environment. BLE behavior, OS permissions, background behavior, and Android vendor compatibility still require testing on physical devices. Treat this as an integration build, not a verified release.

## Validation checklist
1. Build the Android APK with GitHub Actions.
2. Install on two physical Android phones and allow Nearby devices/Bluetooth permissions.
3. Create a room on phone A; scan and join from phone B.
4. Confirm the host player count becomes 2 and the guest receives START.
5. Repeat Android-to-iOS after an iOS Capacitor target and Bluetooth usage descriptions are configured.
