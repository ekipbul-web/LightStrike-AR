# Bluetooth multiplayer — implementation plan

## Target experience
- One phone creates a room and acts as the host.
- Nearby phones discover the room over Bluetooth Low Energy (BLE), join, and receive a player slot.
- Host owns the match clock, teams, hit validation, health, score, and match result. Clients send compact player actions; host broadcasts authoritative state.
- Room sizes: 1v1, 2v2, and 5v5. Start with 1v1 and add larger rooms after connection stability tests.

## Transport decision
Use BLE GATT, not Bluetooth Classic. The app must be a native Capacitor build; a normal website/PWA cannot provide the same reliable cross-platform peripheral/advertising behavior.

The selected transport must support BOTH roles: peripheral/GATT server + advertising for the host, and central scan/connect/write/notifications for joining players.

Library findings:
- `@capacitor-community/bluetooth-le` is open source and supports Android/iOS central operations, but explicitly does not support the peripheral role. It cannot implement host rooms alone.
- Capawesome's BLE plugin documents both roles, but currently requires a paid Capawesome Insiders registry/license. It is not a zero-budget default.

No BLE package is added yet. Do not ship a fake "Bluetooth connected" UI or claim a room works until a free, maintained peripheral-capable Capacitor/Cordova integration is validated on real Android and iOS devices.

## GATT protocol draft
Service UUID: `a6e10000-7b5a-4c8d-9f31-2d4e6a8b0001`

Characteristics:
- Room info (read): protocol version, room code, game mode, current player count, capacity.
- Client command (write): join request, ready, fire event, leave.
- Match state (notify): authoritative timer, team/health/score snapshots, match start/end.
- Player events (notify): player joined/left, accepted hit, rejected hit, team assignment.

Use compact versioned JSON or a small binary schema. Validate incoming values on the host; rate-limit fire events and reject stale sequence numbers. Send state deltas rather than visual frames. Keep camera rendering and target animation local on each device.

## Security and fair play
BLE proximity is not identity or anti-cheat. Use a random room nonce, per-session player token, sequence numbers, host-side hit validation, and a short join window. Do not expose account secrets or personal data in advertisements.

## Build/test gates
1. Confirm a free plugin can advertise and accept multiple central connections on Android.
2. Confirm iOS peripheral advertising and Android↔iOS interoperability on physical devices.
3. Verify reconnect, host departure, permissions denied, Bluetooth disabled, and 2–5 player stress.
4. Only then enable multiplayer in the game UI and publish an APK.

## Current state
The repository contains the single-device training prototype and Android build workflow. Bluetooth multiplayer is designed here but is not implemented or tested yet.
