# Multiplayer combat integration

## Implemented
- The room host owns the authoritative match state and validates incoming fire commands.
- Guests send shot sequence + normalized screen coordinates; the host applies hits/misses and updates team score and shield.
- Host broadcasts compact state snapshots (phase, round, timer, seed, team scores and shields).
- Every device derives the same five target positions from the shared seed and round.
- Match timer is driven by the host; guests render the latest host snapshot.
- Host is Team A; all joined phones share Team B score/shield (team-vs-team mode).

## Important validation limits
This stage is integrated in the app source but still needs two or more physical Android phones to validate BLE GATT writes, notification delivery, payload behavior, and timing under real radio conditions. The BLE plugin may have device/OS-specific limits. This is not yet verified as a tournament-grade real-time system. Shots use normalized screen coordinates against deterministic simulated targets; no physical laser or world-anchored AR hit detection is claimed.
