# Developer Guide

> **Back to:** [Home](Home)  
> **Related:** [Architecture](Architecture) · [Windows Development](Windows-Development) · [ADR 0001: Platform Selection](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md)  
> **License:** [GNU General Public License v3.0](https://github.com/schadr/retake-the-kingdom/blob/main/LICENSE) (`GPL-3.0-only`)

This guide covers local development setup, repository layout, architecture guardrails, testing, CI, documentation publishing, licensing, and troubleshooting for **Retake the Kingdom**.

> **Scaffold status:** The initial project scaffold (`package.json`, `src/`, `tests/`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, and `.github/workflows/ci.yml`) is introduced in [PR #12](https://github.com/schadr/retake-the-kingdom/pull/12) for [Issue #9](https://github.com/schadr/retake-the-kingdom/issues/9). Until PR #12 is merged into `main`, check out the `feat/starting-page` branch (or wait for PR #12 to merge) before running the `npm` commands below.

---

## Prerequisites

Install the following before working on the repository:

- **Node.js `>=22.12.0`** — Enforced via `engines.node` in `package.json`. GitHub Actions CI runs on Node `22`.
- **npm** — Bundled with Node.js (the repository uses `package-lock.json` for reproducible installs).
- **Git** — For branching, pull requests, and working with the repository history.
- **A modern desktop browser** — With WebGL (or WebGPU) enabled for running the **PixiJS v8** backdrop and UI locally.

Verify your installed versions:

```bash
node --version   # Expect v22.12.0 or newer
npm --version
git --version
```

---

## Local Setup & Quick Commands

Clone the repository and install dependencies:

```bash
git clone https://github.com/schadr/retake-the-kingdom.git
cd retake-the-kingdom
npm install
```

Use `npm ci` instead of `npm install` when you want a clean, lockfile-exact install matching CI.

> **Developing on Windows?** See [Windows Development](Windows-Development) for native Windows (PowerShell) and WSL2 (Ubuntu) setup steps, `winget` installation, line-ending/long-path settings, and Windows-specific troubleshooting.

### Available `npm` Scripts

All scripts are defined in `package.json` (`"type": "module"`):

| Command | Underlying Tool | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Starts the local Vite dev server with hot module replacement (default: `http://localhost:5173`, `strictPort: false`). |
| `npm run typecheck` | `tsc --noEmit` | Runs strict TypeScript typechecking across `src`, `tests`, `vite.config.ts`, and `vitest.config.ts`. |
| `npm test` | `vitest run` | Executes headless unit tests once in Vitest's Node environment. |
| `npm run build` | `vite build` | Produces the static production bundle in `dist/` (`target: 'es2022'`, `base: './'`, `sourcemap: false`). |
| `npm run preview` | `vite preview` | Serves the built `dist/` folder locally to test the production bundle (default: `http://localhost:4173`, `strictPort: false`). |

### Serving the Static Build Without Vite

Because `vite.config.ts` sets `base: './'`, the output in `dist/` works from either a domain root or a subpath (such as GitHub Pages). After running `npm run build`, you can serve `dist/` with `npm run preview` or any local static HTTP server.

---

## Project Structure

The repository follows the layout introduced by [PR #12](https://github.com/schadr/retake-the-kingdom/pull/12) (plus this page added for [Issue #11](https://github.com/schadr/retake-the-kingdom/issues/11)):

```text
.github/workflows/ci.yml
.github/workflows/sync-wiki.yml
.gitignore
LICENSE
README.md
docs/adr/0001-platform-selection.md
index.html
package.json
package-lock.json
tsconfig.json
vite.config.ts
vitest.config.ts
wiki/Architecture.md
wiki/Developer-Guide.md
wiki/Home.md
wiki/Windows-Development.md
src/
├── main.ts
├── persistence/
│   ├── index.ts
│   ├── serialization.ts
│   ├── settingsStore.ts
│   └── storage.ts
├── render/
│   ├── backdrop.ts
│   ├── index.ts
│   └── projection.ts
├── sim/
│   ├── campaign.ts
│   ├── coordinates.ts
│   ├── index.ts
│   ├── prng.ts
│   └── settings.ts
├── styles/
│   └── main.css
└── ui/
    ├── icons.ts
    ├── index.ts
    └── startPage.ts
tests/
├── helpers/
│   └── mockDom.ts
├── main.test.ts
├── persistence.test.ts
├── render.test.ts
├── sim-boundaries.test.ts
├── sim.test.ts
└── ui.test.ts
```

### Key Files & Modules

| Path | Responsibility |
| :--- | :--- |
| `index.html` | HTML entry point loading the Vite application bundle. |
| `src/main.ts` | Application bootstrap wiring `src/styles/main.css`, `src/persistence`, `src/render`, `src/ui`, and `src/sim`. |
| `src/sim/coordinates.ts` | Logical world/grid coordinate helpers (`WorldPoint`, `GridCoord`, `toGridCoord`, distance and equality helpers). |
| `src/sim/prng.ts` | Deterministic seeded Mulberry32 PRNG (`createPrng`, `normalizeSeed`, `hashSeedToUint32`, `DEFAULT_CAMPAIGN_SEED = 'VARDUN-1'`). |
| `src/sim/settings.ts` | Settings schema (`SETTINGS_SCHEMA_VERSION = 1`), `ViewMode = 'top-down'`, defaults, validation/clamping, and effective volume helper. |
| `src/sim/campaign.ts` | Pure campaign state and save envelope definitions (`SAVE_FORMAT_ID = 'retake-the-kingdom-save'`, `SAVE_FORMAT_VERSION = 1`, `DEFAULT_TICK_RATE_HZ = 20`, validation). |
| `src/render/projection.ts` | Projection interface (`ViewProjection`) and 2D top-down implementation (`createTopDownProjection`) for `worldToScreen` / `screenToWorld` conversion. |
| `src/render/backdrop.ts` | PixiJS v8 backdrop renderer (`mountBackdrop`) consuming `src/sim` PRNG/coordinates and `projection.ts`. |
| `src/persistence/serialization.ts` | Save envelope JSON serialization/parsing and filename suggestion (`MAX_IMPORT_BYTES = 5 * 1024 * 1024`). |
| `src/persistence/storage.ts` | IndexedDB save store (`SAVES_DB_NAME = 'retake-the-kingdom'`, `SAVES_STORE_NAME = 'saves'`) with `MemorySaveStore` fallback. |
| `src/persistence/settingsStore.ts` | Key-value settings persistence (`SETTINGS_STORAGE_KEY = 'retake-the-kingdom.settings.v1'`) with `MemoryKeyValueStorage` fallback. |
| `src/ui/startPage.ts` | Starting page overlay (`StartingPage`) consuming `src/sim` and `src/persistence`. |
| `src/ui/icons.ts` | Inline SVG icon helpers (`createGateCrestSvg`, `createDiamondBulletSvg`). |
| `src/styles/main.css` | Stylesheet for the HTML/CSS overlay and layout. |
| `tests/helpers/mockDom.ts` | Lightweight strict-TypeScript DOM and browser globals mock helper for Node-based Vitest tests. |
| `tests/sim-boundaries.test.ts` | Automated check verifying `src/sim/` contains zero DOM, Canvas, WebGL, PixiJS, persistence, render, or UI imports/globals. |
| `tests/sim.test.ts` | Unit tests for coordinates, seeded PRNG determinism, settings validation, and campaign/save envelope validation. |
| `tests/persistence.test.ts` | Unit tests for save serialization, `MemorySaveStore` and `IndexedDBSaveStore` behavior, and settings persistence. |
| `tests/render.test.ts` | Unit tests for 2D top-down projection math and `mountBackdrop` PixiJS/fallback lifecycle. |
| `tests/ui.test.ts` | Unit tests for inline SVG icons and `StartingPage` navigation, campaign, save/import/export, and settings UI flows. |
| `tests/main.test.ts` | Unit tests for `src/main.ts` bootstrap wiring, OS reduced-motion preference handling, and `beforeunload` cleanup. |
| `tsconfig.json` | Strict TypeScript compiler configuration (`noEmit: true`, bundler resolution). |
| `vite.config.ts` | Vite build/server configuration (`base: './'`, `outDir: 'dist'`, ports `5173`/`4173`). |
| `vitest.config.ts` | Vitest configuration (`environment: 'node'`, includes `tests/**/*.test.ts`). |
| `.github/workflows/ci.yml` | Pull request and `main` branch CI workflow (`Typecheck, Test & Build`). |
| `.github/workflows/sync-wiki.yml` | Publishes changes under `wiki/**` on `main` to the GitHub Wiki. |

---

## Architecture Guardrails

The codebase follows the accepted guardrails in [ADR 0001: Platform Selection](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md) and [Architecture](Architecture):

```mermaid
flowchart LR
    Main["src/main.ts (Bootstrap)"] --> UI["src/ui (HTML/CSS Overlay)"]
    Main --> Render["src/render (PixiJS v8 Adapter)"]
    Main --> Persist["src/persistence (IndexedDB + JSON)"]
    Main --> Sim["src/sim (Pure Headless Core)"]
    UI --> Sim
    UI --> Persist
    Render --> Sim
    Persist --> Sim
```

1. **Decoupled headless simulation core (`src/sim/`):** All game rules, map/maze state, pathfinding, barricade connectivity/territory flood-fill, fog of war, tribute shipments, reinforcement dispatches, enemy raids, and combat live in pure TypeScript with **zero** DOM, Canvas, WebGL, PixiJS, storage, render, or UI imports/globals.
   - This boundary is **automatically enforced** by `tests/sim-boundaries.test.ts`, which scans all `.ts` files under `src/sim/` (after stripping comments) for forbidden imports (`pixi.js`, `../render`, `../ui`, `../persistence`) and forbidden browser globals (`window`, `document`, `HTMLElement`, `HTMLCanvasElement`, `CanvasRenderingContext2D`, `WebGLRenderingContext`, `WebGL2RenderingContext`, `indexedDB`, `localStorage`, `navigator`, `requestAnimationFrame`).
2. **Fixed-timestep deterministic loop:** Advance simulation state on a fixed tick rate (baseline `DEFAULT_TICK_RATE_HZ = 20`) using the seeded Mulberry32 PRNG (`src/sim/prng.ts`). Avoid `Math.random()` or wall-clock time inside `src/sim/` so tests, replays, and bug reproductions remain deterministic.
3. **Projection-agnostic coordinates:** Store all positions in canonical logical coordinates `(x, y)` inside `src/sim/`. Keep `worldToScreen` / `screenToWorld` projection math, picking/hit-testing, depth sorting, and sprite orientation inside `src/render/projection.ts` so v1 **2D top-down** can expand to an **isometric** view later without changing simulation logic.
4. **Thin PixiJS v8 rendering adapter (`src/render/`):** Render world visuals on the WebGL/WebGPU surface via PixiJS v8 without owning canonical gameplay state.
5. **HTML/CSS HUD overlay (`src/ui/`, `src/styles/`):** Build menus, strategy HUD panels, timers, and accessibility controls in lightweight HTML/CSS fed by validated state snapshots and serializable commands.
6. **Client-side persistence & portability (`src/persistence/`):** Store autosaves and save slots locally in IndexedDB alongside versioned JSON export/import (`SaveEnvelope`, `MAX_IMPORT_BYTES`), with in-memory fallbacks (`MemorySaveStore`, `MemoryKeyValueStorage`) for headless tests or restricted browser contexts.
7. **Optional Web Worker readiness:** Keep inputs (commands) and outputs (state snapshots/events) serializable so heavy pathfinding or late-game simulation ticks can move into a Web Worker later without refactoring game logic.

### Code Conventions

- **License headers:** Source and config files use `// SPDX-License-Identifier: GPL-3.0-only` at the top of the file.
- **ESM relative imports:** TypeScript files use explicit `.js` extensions on relative imports (e.g., `export * from './coordinates.js';`).
- **Strict TypeScript:** Write code compatible with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax` (use `import type` for type-only imports).

---

## Testing & Quality Checks

### Unit Tests (Vitest)

**Unit tests are expected across the entire codebase:** all existing modules under `src/` (`src/sim/`, `src/persistence/`, `src/render/`, `src/ui/`, and `src/main.ts`) must maintain unit test coverage, and every new module, feature, bug fix, or behavioral change is expected to include or update Vitest unit tests under `tests/`.

Tests run in a pure Node.js environment (`vitest.config.ts`: `environment: 'node'`, `include: ['tests/**/*.test.ts']`, `clearMocks: true`) with no browser or GPU required. For modules that interact with PixiJS, the DOM, or browser APIs (`IndexedDB`, `localStorage`, `ResizeObserver`, `matchMedia`), mock those dependencies cleanly in tests (for example, using [`tests/helpers/mockDom.ts`](https://github.com/schadr/retake-the-kingdom/blob/main/tests/helpers/mockDom.ts) and Vitest mocks) rather than adding heavy browser runtime dependencies.

The test suite includes **6 test files / 36 tests**:

- `tests/sim-boundaries.test.ts` — Enforces the ADR 0001 boundary keeping `src/sim/` free of DOM, Canvas, WebGL, PixiJS, persistence, render, and UI imports/globals.
- `tests/sim.test.ts` — Covers coordinates and top-down projection round-trip checks, Mulberry32 PRNG determinism, settings validation/clamping, and campaign/save envelope validation.
- `tests/persistence.test.ts` — Covers JSON save serialization/parsing, `MemorySaveStore` and `IndexedDBSaveStore` CRUD/fallback behavior, and settings persistence fallbacks.
- `tests/render.test.ts` — Covers 2D top-down projection bounds/transforms and `mountBackdrop` PixiJS initialization, ticker animation, resize handling, WebGL context loss/restore, and headless/error fallbacks.
- `tests/ui.test.ts` — Covers inline SVG icon generation and `StartingPage` keyboard navigation, new/load campaign flows, JSON import/export, error states, and settings controls.
- `tests/main.test.ts` — Covers `src/main.ts` application bootstrap, OS `prefers-reduced-motion` detection, settings synchronization, storage fallback warnings, and `beforeunload` cleanup.

Run tests locally with:

```bash
npm test
```

> **Future E2E testing:** Per [ADR 0001](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md), browser smoke/integration checks with **Playwright** (Apache-2.0) are planned once gameplay views and flows warrant them.

### TypeScript Strict Checking

`npm run typecheck` runs `tsc --noEmit` with strict compiler flags in `tsconfig.json`, including:

- `strict: true`
- `noUncheckedIndexedAccess: true`
- `exactOptionalPropertyTypes: true`
- `verbatimModuleSyntax: true`
- `noImplicitOverride: true`
- `noUnusedLocals: true` and `noUnusedParameters: true`
- `noFallthroughCasesInSwitch: true`
- `isolatedModules: true`

### Static Build Verification

`npm run build` compiles and bundles the app via Vite into `dist/` (`target: 'es2022'`, `base: './'`, `sourcemap: false`). Always run `npm run typecheck`, `npm test`, and `npm run build` before opening or updating a pull request.

### Continuous Integration (GitHub Actions)

`.github/workflows/ci.yml` defines the **`Typecheck, Test & Build`** job on `ubuntu-latest` for pull requests targeting `main` and pushes to `main`:

1. Checks out the repository (`actions/checkout@v4`).
2. Sets up Node.js `22` with npm caching (`actions/setup-node@v4`).
3. Runs `npm ci`.
4. Runs `npm run typecheck`.
5. Runs `npm test`.
6. Runs `npm run build`.

Note that the `sync-wiki` workflow runs separately when `wiki/**` changes are pushed to `main`.

---

## Contributing Workflow

1. **Start from `main`:** Pull the latest `main` branch and create a descriptive feature or docs branch (for example, `feat/...`, `fix/...`, `test/...`, or `docs/...`). Never push directly to `main`.
2. **Keep changes focused and small:** Match each branch and pull request to a single issue or cohesive change. Keep `src/sim/` pure and respect the architectural boundaries above.
3. **Unit tests are expected:** Add or update Vitest unit tests under `tests/` for all new code, bug fixes, and behavioral changes (across `src/sim/`, `src/persistence/`, `src/render/`, `src/ui/`, and `src/main.ts`), mocking browser or PixiJS APIs cleanly when needed. Update documentation in `wiki/` or `docs/adr/` when changing behavior, scripts, or architecture.
4. **Verify locally:** Run the same checks CI runs:
   ```bash
   npm run typecheck && npm test && npm run build
   ```
5. **Open a pull request targeting `main`:**
   - Use a concise conventional title (e.g., `feat: ... (closes #N)` or `docs: ... (closes #N)`).
   - Summarize what changed, why, and how it was verified.
   - Include `Closes #N` (or `Refs #N` if partial) in the PR description so the issue links properly.
   - Confirm CI passes before requesting review or merging.
6. **Code review expectations:** Reviewers check correctness, adherence to ADR 0001 boundaries, GPLv3-compatible licensing for any new dependencies, strict TypeScript hygiene, unit test coverage, and documentation accuracy.

---

## Wiki & Documentation Workflow

### GitHub Wiki Auto-Sync

All Wiki pages are version-controlled inside the repository under `wiki/` rather than edited directly in the GitHub Wiki web UI:

- `.github/workflows/sync-wiki.yml` triggers on **pushes to `main` touching `wiki/**`** (and supports manual `workflow_dispatch`).
- The workflow clones the `.wiki.git` repository, copies `wiki/.` into it, commits any changes as `github-actions[bot]`, and pushes to the live GitHub Wiki automatically.
- Changes made on feature branches or open PRs appear on the live Wiki only after merging into `main`.

### Wiki Authoring Rules

- **Links between Wiki pages:** Use bare page names without `.md` (e.g., `[Home](Home)`, `[Architecture](Architecture)`, `[Developer Guide](Developer-Guide)`).
- **Links to repository files:** Inside `wiki/`, use full GitHub URLs (e.g., `https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md`) rather than relative `../` paths, which break once copied to the separate `.wiki.git` repo.
- **Diagrams:** Use native fenced `mermaid` code blocks (`flowchart TD`, `flowchart LR`, etc.). Do **not** embed raw HTML `<img>` tags or `data:image/svg+xml;base64,...` URIs, because GitHub strips `data:` URIs on Wiki pages. Quote Mermaid node labels that contain parentheses or brackets, and avoid HTML tags inside labels.

### Architecture Decision Records (ADRs)

Significant technical decisions are documented under `docs/adr/` (starting with [ADR 0001: Platform Selection](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md)). When adding or changing architectural decisions, record a numbered ADR under `docs/adr/` and summarize the accepted decision in [Architecture](Architecture).

---

## Licensing & Dependencies

*Retake the Kingdom* is licensed under the **[GNU General Public License v3.0](https://github.com/schadr/retake-the-kingdom/blob/main/LICENSE)** (`"license": "GPL-3.0-only"` in `package.json`).

### Dependency Policy

All bundled runtime dependencies and build/test tooling must use permissive, GPLv3-compatible open-source licenses (such as MIT or Apache-2.0). Avoid proprietary runtimes or copyleft-incompatible packages. Before adding a dependency to `package.json`, verify its license and keep `package-lock.json` committed.

> **Note:** Licensing observations in this repository are engineering guidance based on publicly published license terms, not legal advice.

### Current Dependencies (PR #12)

| Package | Type | `package.json` Range | Locked Version | License | Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `pixi.js` | Runtime | `^8.24.0` | `8.24.0` | MIT | 2D WebGL/WebGPU rendering layer |
| `typescript` | Dev | `^7.1.2` | `7.1.2` | Apache-2.0 | Language and strict typechecking |
| `vite` | Dev | `^8.4.6` | `8.4.6` | MIT | Dev server and static bundler |
| `vitest` | Dev | `^5.1.2` | `5.1.2` | MIT | Headless unit test runner |
| `@types/node` | Dev | `^22.0.0` | `22.20.8` | MIT | Node.js TypeScript type definitions |

*(Per [ADR 0001](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md), Playwright (Apache-2.0) is planned for browser E2E checks later.)*

---

## Troubleshooting

| Symptom | Likely Cause | Resolution |
| :--- | :--- | :--- |
| `EBADENGINE` warning or tool syntax errors on install/build | Node.js version is older than `22.12.0` | Upgrade to Node.js `>=22.12.0` (matching CI's Node `22`) and re-run `npm ci`. |
| `npm ci` fails with lockfile out of sync | `package.json` and `package-lock.json` differ | Check that you are on the right branch (e.g., after PR #12 merges). If intentionally updating dependencies, run `npm install` and commit the updated `package-lock.json`. |
| Port `5173` or `4173` already in use | Another Vite or local server is bound to the default port | `vite.config.ts` sets `strictPort: false`, so Vite automatically selects the next available port (printed in terminal output). You can also pass `npm run dev -- --port 5180`. |
| `tests/sim-boundaries.test.ts` fails | A file under `src/sim/` references a DOM/browser global or imports `pixi.js`, `../render`, `../ui`, or `../persistence` | Move browser, rendering, storage, or UI code into `src/render/`, `src/ui/`, `src/persistence/`, or `src/main.ts`, and pass plain serializable data/commands across the boundary. |
| Blank canvas, slow rendering, or WebGL context loss warning | Hardware acceleration disabled, headless browser without WebGL, or GPU driver reset | Verify WebGL is enabled in browser settings (`chrome://gpu` or equivalent), try restarting the browser tab, and ensure PixiJS errors are visible in DevTools Console. |
| Saves disappear after clearing site data or running in private mode | Browser cleared IndexedDB or blocked persistent storage | `src/persistence/storage.ts` falls back to `MemorySaveStore` (session-only) when IndexedDB is unavailable. Use versioned JSON export/import to back up important saves. |
| Static build fails to load assets under a subpath | Hosting path or dev proxy mismatch | Confirm `vite.config.ts` retains `base: './'` and that you built with `npm run build` rather than serving source files directly. |
| Changes to `wiki/` do not appear on the GitHub Wiki | PR has not merged into `main`, or `Sync Wiki` workflow is still running / failed | Remember `.github/workflows/sync-wiki.yml` only triggers on pushes to `main` touching `wiki/**`. Check the repository's **Actions** tab for the `Sync Wiki` workflow run status. |
| `tests/` or `typecheck` fails on missing `package.json` / scripts | Working on `main` before PR #12 merges | PR #12 (`feat/starting-page`) adds the initial scaffold. Check out `feat/starting-page` or pull `main` once PR #12 has been merged. |
| PowerShell script policy, `&&` parser errors, CRLF diffs, long paths, or WSL2 `/mnt/c` slowness | Windows-specific shell, Git, or filesystem defaults | See [Windows Development](Windows-Development) for PowerShell, Git for Windows, antivirus/OneDrive, and WSL2 troubleshooting. |
