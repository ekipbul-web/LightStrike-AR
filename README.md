# LightStrike AR

Mobile-first camera-overlay laser tag game built with React, Vite and Capacitor.

## Current build
- Rear-camera experience with permission handling and fallback arena
- Touch aiming, firing, hit feedback, score, timer, health and combo
- Training arena with procedural targets and difficulty selection
- Responsive landscape-first HUD with portrait guidance
- PWA manifest and service worker
- Android debug APK workflow through GitHub Actions

## Bluetooth multiplayer
The planned mode is offline BLE room play: one host phone advertises a room and other phones join. See [Bluetooth multiplayer design](docs/bluetooth-multiplayer.md). A free, maintained Capacitor/Cordova plugin supporting both BLE peripheral advertising and central connections must be validated before enabling host/join controls. The open-source Capacitor Community BLE plugin is central-only; the documented dual-role Capawesome plugin requires a paid license.

## Run locally
`npm install`
`npm run dev -- --host 0.0.0.0`

## Android APK
Push to `main` or manually run **Android APK** in Actions. The workflow builds a debug APK and uploads it as an artifact.

## AR / multiplayer roadmap
This first playable foundation uses a live camera background with screen-space targets; it is not yet world-anchored AR or network multiplayer. Browser WebXR support is uneven, especially on iOS and in embedded WebViews. Native ARKit/ARCore tracking and authoritative online rooms require dedicated native/runtime and backend work.
