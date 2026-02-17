# Repository Guidelines

## Project Structure & Module Organization
This is a small static web game with no build step.

- `index.html`: page shell, HUD text, and canvas mount point.
- `game.js`: core game loop, input handling, state machine, rendering, and deterministic test hooks.
- `style.css`: layout, responsive styles, and theme variables.
- `assets/images/` and `assets/audio/`: runtime art and sound assets.
- `actions-*.json`: input scripts for automated gameplay scenarios.
- `output/`: generated screenshots and state captures from automated runs.

Keep new gameplay logic in `game.js` unless a refactor introduces clear module boundaries.

## Build, Test, and Development Commands
No package manager scripts are configured in this repo.

- Run locally:
  - `python3 -m http.server 5187`
  - Open `http://127.0.0.1:5187/index.html`
- Quick codebase scan:
  - `rg --files`
  - `rg "render_game_to_text|advanceTime" game.js`
- Manual deterministic checks (browser console):
  - `window.advanceTime(1000)` to simulate ~1 second.
  - `window.render_game_to_text()` to inspect serialized game state.

## Coding Style & Naming Conventions
- Use 2-space indentation in HTML, CSS, and JS.
- Match existing JS style: `const`/`let`, semicolons, and double quotes.
- Naming patterns:
  - `camelCase` for functions/variables.
  - `UPPER_SNAKE_CASE` for constants.
  - `kebab-case` for asset filenames and scenario files (for example, `enemy-fast.svg`, `actions-smoke.json`).
- Prefer small, focused functions over deeply nested logic.

## Testing Guidelines
- Validate each gameplay change with:
  - One manual browser playthrough (movement, shooting, pause/restart).
  - One deterministic state check using `render_game_to_text`.
- If using action scripts, keep outputs under `output/<scenario>/` with `shot-*.png` and `state-*.json`.
- Treat console errors as test failures.

## Commit & Pull Request Guidelines
Git history is not available in this workspace snapshot, so follow Conventional Commits moving forward:

- Example commit messages:
  - `feat: add boss projectile warning flash`
  - `fix: prevent player damage during level transition`
- PRs should include:
  - What changed and why.
  - How it was tested (commands, screenshots, or `output/...` artifact paths).
  - Linked issue/task when applicable.
