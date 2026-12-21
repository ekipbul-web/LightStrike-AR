# LightStrike AR

Mobile-first camera-overlay laser tag game built with React, Vite and Capacitor.

## Platforms
- Android: debug APK via GitHub Actions.
- Apple: iOS Simulator app build via GitHub Actions on macOS. A signed IPA for a physical iPhone/TestFlight requires Apple Developer signing credentials and provisioning.

## Bluetooth multiplayer security
- Rooms use a cryptographically generated, one-time 8-digit PIN and a random per-room challenge.
- Joining proves knowledge of the PIN with a SHA-256 challenge response; the PIN is not sent over BLE.
- Host rejects malformed packets, unjoined devices, replayed shot sequence numbers, out-of-range coordinates and excessive message rates.
- Disconnects clear per-device membership and anti-replay state.
- Bluetooth is proximity-based, not an encrypted end-to-end transport. Do not treat the room PIN as protection against a sophisticated nearby radio attacker; authenticated encryption and platform pairing remain future hardening work.

## Run locally
`npm install`
`npm run dev -- --host 0.0.0.0`

## Builds
- Android: **Android APK** workflow.
- Apple: **Apple iOS Build** workflow creates an unsigned iOS Simulator artifact. To distribute to iPhone devices or TestFlight, configure Apple signing certificates and provisioning profiles.

## AR limitation
The current playable foundation uses a live camera background with screen-space targets; it is not yet world-anchored AR. Native ARKit/ARCore tracking and authoritative online rooms require dedicated native/runtime and backend work.
