Original prompt: I am new in coding and games. Can you teach me on how to make a game?

- Initialized `space-shooter-101` project structure with HTML/CSS/JS entry files.
- Planned gameplay systems: game loop, player movement, bullets, enemies, collisions, score/lives, game states, deterministic testing hooks.

- Implemented complete game in `game.js`:
  - State machine (`loading`, `start`, `playing`, `paused`, `gameover`)
  - Player movement, shooting cooldown, enemy wave spawning, collisions, score/lives, level scaling
  - Particle effects and HUD (score/lives/level/wave/time)
  - Keyboard controls: movement, shoot, pause, mute, restart, fullscreen
  - Deterministic testing hooks: `window.render_game_to_text()` and `window.advanceTime(ms)`
- Added first-pass assets:
  - Sprites in `assets/images/` (`player`, `bullet`, `enemy-basic`, `enemy-fast`, `enemy-tank`, `background`)
  - Generated WAV audio in `assets/audio/` (`shoot`, `explosion`, `hit`, `bgm`)
- Added Playwright action payloads:
  - `actions-smoke.json`
  - `actions-combat.json`

Test runs:
- Ran Playwright client with elevated permissions (sandbox browser launch restriction) against local server on `http://127.0.0.1:5187/space-shooter-101/index.html`.
- Captured and inspected screenshots/state artifacts:
  - `output/web-game-smoke/shot-0.png` .. `shot-2.png`
  - `output/web-game-combat/shot-0.png` .. `shot-2.png`
  - corresponding `state-*.json` files in both folders
- No `errors-*.json` generated in either run (no console/page errors captured).

Known TODOs / next pass ideas:
- Add a scripted Playwright scenario for pause/resume + restart flow (current action payload format focuses on arrows/space only).
- Add optional mobile/touch controls as a follow-up lesson.
- Tune difficulty curve in late waves (Level 3+) after beginner playtesting.
- Changed gameplay rule: enemies that move off the bottom are now removed without reducing player lives.
- Replaced wave-based progression with a 5-level campaign model.
- Added per-level phases: normal target-kill phase, boss phase, transition, and mission complete.
- Added boss entity + boss projectile system; regular enemy spawning now stops during boss fights.
- Added explicit favicon link in `index.html` to avoid browser 404 noise during automated runs.

Test runs (post-refactor):
- Playwright smoke run output: `output/web-game-smoke-levels-v2`
- Playwright campaign run output: `output/web-game-campaign-v2`
- Verified screenshots and `state-*.json` show:
  - 5-level HUD (`Level X/5`)
  - normal phase objective (`Targets Left`)
  - boss phase with boss HP and boss projectiles
  - no wave counters
- No `errors-*.json` emitted in v2 runs.
- Implemented progression upgrade pass (medium scope) in `game.js`:
  - Added session currency (`coins`) and coin rewards from enemy/boss kills.
  - Added pickup entities (`coin`, `rapid_fire`, `shield`, `pierce`) with drop tables by enemy type.
  - Added timed power-up system (`rapidFireMs`, `pierceMs`) + shield-hit charges.
  - Added between-level shop during transition (`shopOpen`, `shopOptions`), purchase keys `1/2/3`, and continue key `Enter`.
  - Added 5 level movement-pattern profiles (`classic`, `zigzag`, `dive`, `flank`, `weave`) and enemy pattern motion updates.
  - Extended HUD + overlays for coins, active effects, and shop cards.
  - Extended deterministic state output with `coins`, `activePowerUps`, `shopOpen`, `shopOptions`, `pickups`, `player.shotMode`, and enemy pattern data.
- Updated UI controls text in `index.html` to include shop keys and pause alternate key (`B`).
- Added new action payload files:
  - `actions-progression.json` (campaign movement/shoot + continue)
  - `actions-pause-resume.json` (pause/resume coverage using `B`)

Validation notes:
- `node --check game.js` passes.
- Could not run Playwright client in this environment because `playwright` package is not installed (`ERR_MODULE_NOT_FOUND`).
- `npx` exists, but runtime Playwright execution was not available during this pass.

TODOs / next pass:
- Run `$WEB_GAME_CLIENT` after Playwright is available to confirm visuals + no console errors.
- Add automated key support for `Digit1/2/3` in the Playwright client mapping so shop purchases can be scripted directly.
- Tune shop prices/drop rates after first playtest loop.
