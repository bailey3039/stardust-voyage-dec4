# 星尘远航 · STARDUST VOYAGE

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/bailey3039/stardust-voyage-dec4/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/bailey3039/stardust-voyage-dec4/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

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
