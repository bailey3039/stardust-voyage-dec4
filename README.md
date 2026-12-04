# 星尘远航 · STARDUST VOYAGE

[![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun)
[![offline](https://img.shields.io/badge/offline-zero%20requests-green)](https://make.fun)
[![canvas](https://img.shields.io/badge/canvas-960%C3%97540-orange)](https://make.fun)

A single-player space exploration game for the make.fun bounty
"Make the best space exploration game". Fly the FAINTLIGHT system,
find 12 discoveries, follow 3 relic clues, and reach THE SIGNAL.

## Play

- Mouse aims, **W** thrusts, **S** brakes, **A / D** nudge
- **Space** scans for the nearest undiscovered signal
- **E** lands (slow and close) to refuel, restock oxygen, and log discoveries
- **P** pauses, **M** mutes, **H** points home, **R** restarts, **Enter** starts

## Rules

- Fuel or oxygen running out never ends the run: the ship is towed back
  to HOME, loses half its cargo, and keeps everything it discovered.
- The ship never upgrades; knowledge is the only progress.

## Run locally

```sh
python3 -m http.server 8000 --directory game
# open http://localhost:8000/
```

Fully static, zero network requests. Self-test: `?selftest=1`.
Screenshot hooks: `?shot=title|game|result`.
