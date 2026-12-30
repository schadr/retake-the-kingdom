# ADR 0001: Platform Selection for *Retake the Kingdom*

- **Status:** Accepted in principle (platform, decoupled headless architecture, 2D top-down / isometric-ready view, and browser + local static server for v1 confirmed on #6; only 2D rendering library pending)
- **Date:** 2026-12-29 (updated 2026-12-30)
- **Issue:** Refs #6
- **Wiki:** [`wiki/Architecture.md`](../../wiki/Architecture.md)
- **License Context:** [GNU General Public License v3.0](../../LICENSE) (see [README.md](../../README.md))

> **Note:** Licensing observations in this ADR are engineering guidance based on publicly published license terms, not legal advice.

## Context

[*Retake the Kingdom*](../../wiki/Home.md) is a real-time strategy (RTS), base-building, and subterranean exploration game set in the labyrinthine **Underways** outside **Vardun**, the last surviving dwarven city.

Key technical and product requirements derived from [`wiki/Home.md`](../../wiki/Home.md), [`LICENSE`](../../LICENSE), and issue #6:

1. **Owner preference (issue #6):** A browser-based game is preferred for easier hosting, provided it remains easy to play locally (and offline).
2. **GPLv3 copyleft compatibility:** The repository is licensed under the GNU General Public License v3.0. All bundled runtime dependencies and build targets should be cleanly compatible with GPLv3 redistribution so contributors and players can freely build, modify, share, and self-host the game.
3. **Subterranean chokepoint RTS mechanics:**
   - **The Underways:** A dense, interconnected maze of carved stone highways, intersections, side passages, and caverns requiring reliable grid/graph pathfinding and dynamic obstacle updates (including cleared collapsed shortcuts).
   - **Barricades & territory expansion:** Placing walls, gatehouses, and bulwarks across tunnel mouths dynamically recomputes safe, buildable territory (connectivity back to Vardun's gates) and reroutes both friendly haulers and enemy raids.
   - **Fog of war & lighting contrast:** Exploring dark tunnels into lit, reclaimed dwarven territory is central to both gameplay readability and atmosphere—well-suited to tile/visibility layers, shadow masks, and additive/emissive lighting effects.
   - **Base-building & camp sustenance:** Constructing and managing food, equipment, and building-material structures inside secured caverns.
   - **Tribute-driven reinforcement cadence:** Rather than barracks unit training, mined ores, gems, and artifacts are shipped back to Vardun to accelerate periodic reinforcement dispatches. Clear, responsive strategy UI (timers, resource flows, supply alerts, unit status) is critical because every dwarf is precious.
   - **Periodic enemy assaults & entrenched hubs:** Escalating attacks from the *Terrors of the Deep* alongside fortified cavern lairs require stable fixed-timestep simulation, predictable AI scheduling, and smooth unit selection/command handling.
4. **Contributor accessibility & long-term maintainability:** At project inception there is no existing game engine, build system, or asset pipeline in the repository—giving us a clean slate to choose tooling with fast onboarding, low friction for contributors, and strong automated testing in CI.

## Options Considered

1. **Browser-based:** TypeScript + Vite with a 2D HTML5 Canvas / WebGL rendering layer (evaluating Phaser, PixiJS, plain Canvas 2D, and briefly noting Three.js for 3D).
2. **Unity:** C# game engine exporting to WebGL and native desktop builds.
3. **Java-based (like FreeCol):** Desktop JVM application using Java + Swing / JavaFX, or a cross-platform Java game framework such as libGDX (which can also target HTML5 via GWT or community TeaVM backends).

## Platform Comparison

| Criterion | Browser-based (TypeScript + Vite + 2D Canvas/WebGL) | Unity (C# + WebGL / Desktop) | Java-based like FreeCol (Swing/JavaFX or libGDX) |
| :--- | :--- | :--- | :--- |
| **Hosting & distribution** | **Excellent.** Builds to static HTML/JS/CSS assets; hosts trivially on GitHub Pages, Netlify, Cloudflare Pages, or any static web server. Zero install to play; instant shareable URL. | **Mixed.** Native desktop builds work well, but WebGL exports produce heavy WebAssembly bundles with slower cold loads, browser memory/heap constraints, single-threaded defaults (no Burst/Jobs in standard WebGL), and no direct `System.Net`/`System.IO` access. | **Poor for web / Moderate for desktop.** FreeCol-style Swing/JavaFX targets desktop JAR/JRE installers (`jpackage`). libGDX supports HTML5 via GWT (no longer actively maintained by Google) or community TeaVM (`gdx-teavm`), which adds transpilation friction and library restrictions. |
| **Local & offline play** | **Excellent.** Runs locally via `npm run dev` or serving the static `dist/` folder; optional PWA/Service Worker enables offline caching in-browser; optional Tauri/Electron wrapper produces native desktop installers later without rewriting game code. | **Excellent.** First-class Windows/macOS/Linux standalone executables run completely offline with native filesystem access. | **Good.** Runs completely offline as a desktop app once packaged with a bundled JRE (e.g., via `jpackage`) or installed JVM. |
| **Suitability for RTS, maze, barricades & fog of war** | **Strong.** 2D top-down or angled grid rendering maps directly to maze geometry, tilemaps, dynamic fog-of-war masks, barricade placement, light-falloff effects, and HTML/CSS HUD panels for tribute/supply/unit management. Decoupled JS/TS graph algorithms handle A*, flow fields, and territory flood-fill cleanly. | **Strong.** Mature built-in scene editor, tilemaps, lighting, audio, animation, navigation, and 2D/3D tooling. Best fit *if* rich 3D subterranean visuals or large-scale native-only physics become core goals, though editor overhead is heavy for a classic 2D chokepoint RTS. | **Moderate.** Swing/JavaFX works for turn-based UIs like FreeCol (and its strategy HUDs), but lacks GPU-accelerated game rendering ergonomics for real-time lighting, particles, camera pan/zoom, and fog-of-war transitions. libGDX solves rendering well for 2D/3D real-time games, though UI/HUD ergonomics remain lower-level than HTML/CSS. |
| **Tooling & contributor onboarding** | **Excellent.** Lightweight text-based codebase; standard Node.js/npm workflow; instant Vite HMR; easy code reviews and diffs (no opaque scene/prefab merge conflicts). Huge web contributor pool. | **Moderate–Heavy.** Multi-GB proprietary editor install, Unity account sign-in, editor version pinning, and YAML/binary scene, prefab, and `.meta` files that complicate Git diffs and PR reviews. | **Moderate.** Standard Maven/Gradle + JDK setup, clean Java diffs, strong IDE support—though fewer hobbyist contributors gravitate to Swing/JavaFX for new real-time games, and UI styling is slower than web tech. |
| **Testing & CI** | **Excellent.** Fast headless simulation unit tests with Vitest (MIT) and end-to-end browser tests with Playwright (Apache-2.0) run cleanly on standard GitHub Actions Linux runners with no proprietary licenses or editor containers. | **Moderate–Heavy.** Unity Test Framework supports EditMode/PlayMode tests, but headless CI builds require Unity license activation/credentials, large Docker images, and slower build times. | **Good.** Mature JUnit/Gradle testing for headless simulation logic on standard CI runners; GUI/GPU rendering verification requires headless display setup or virtual framebuffers. |
| **Performance & scaling** | **Good–Strong** for a 2D subterranean RTS. GPU-accelerated WebGL handles thousands of sprites, dynamic lighting/fog masks, and particles at 60 FPS on modern browsers. Heavy simulation (many units/pathfinding) stays smooth with typed arrays, spatial indexing, flow fields, or moving the sim tick into a Web Worker if needed. | **Excellent** on native desktop (C++/IL2CPP, Jobs/Burst). Good on desktop WebGL for moderate scale, though constrained by single-threaded execution and fixed WASM heap budgets (typically 256–512 MB). | **Strong** on desktop JVM with multithreading and mature profiling. Swing/JavaFX software/UI-thread rendering can bottleneck on real-time effects; libGDX delivers solid OpenGL/WebGL performance, minus HTML5 transpilation overhead. |
| **GPLv3 license compatibility** | **Clean.** Core stack uses permissive, GPLv3-compatible open-source licenses: TypeScript (Apache-2.0), Vite (MIT), Phaser (MIT), PixiJS (MIT), Three.js (MIT), Vitest (MIT), Playwright (Apache-2.0), and optional wrappers Tauri (MIT/Apache-2.0) or Electron (MIT). | **Poor / Friction.** Although Unity cancelled its Runtime Fee in late 2024 and raised the free Unity Personal threshold to $200,000 USD annual revenue/funding (Unity 6+), the **Unity Runtime** and Editor remain proprietary and closed-source. Distributing compiled builds combining GPLv3 game code with the closed-source Unity Runtime (or Unity Asset Store items) creates major GPLv3 compliance and copyleft incompatibility risks. | **Mostly Clean.** FreeCol itself is GPLv2+ (with Java + Swing). OpenJDK and OpenJFX (JavaFX) use GPLv2 with the Classpath Exception (allowing independent GPLv3 applications to link against them via the classpath, though copying GPLv2+CE source directly without GPLv2+ compatibility would conflict). libGDX is Apache-2.0, which the FSF explicitly lists as compatible with GPLv3 (resulting combined work distributed under GPLv3). |

### Browser 2D/3D Rendering Layer Sub-Comparison

Within the recommended browser-based option, the rendering layer can be selected separately once the simulation boundary is defined:

| Layer | License | Strengths | Trade-offs | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Phaser 4** (released April 2026) | MIT | Batteries-included 2D game framework: rewritten WebGL renderer, scenes, cameras, input, audio, tilemaps, particles, tweens, and Arcade/Matter.js physics. Largest HTML5 game community and ecosystem. | Larger surface area than a bare renderer; WebGL only (no WebGPU yet); you should deliberately keep core RTS state *outside* Phaser Scenes to avoid coupling. | Fastest path to a polished 2D RTS if we want built-in audio, tilemap, camera, and particle primitives out of the box. |
| **PixiJS v8** | MIT | Fast, lightweight 2D renderer with WebGL (default), WebGPU, and an experimental Canvas fallback (added in v8.16.0, Feb 2026). Subpath imports keep bundles lean and give full architectural control. | Renderer only—does not bundle audio, physics, tilemap loaders, or scene management, so we compose small focused modules alongside it. | Strongest fit with a strict headless-sim architecture when we want minimal framework opinions and crisp rendering control. |
| **Plain HTML5 Canvas 2D** | Browser built-in (zero deps) | Zero dependencies, trivial setup, great for quick maze/barricade/pathfinding prototypes and inspecting state. | CPU-bound on complex scenes; dynamic subterranean lighting, soft fog-of-war shaders, and large particle/unit counts take far more manual optimization than WebGL. | Early throwaway prototypes or a minimalist stylized ASCII/vector aesthetic. |
| **Three.js** | MIT | Mature 3D WebGL/WebGPU library for true 3D or tilted isometric cavern views with dynamic point lights and shadows. | Substantially higher asset, camera, picking, and performance complexity (3D models, rigging, shaders) than 2D sprites/tiles. | Only if the owner wants a 3D or true-3D-lit diorama presentation instead of 2D top-down/2.5D sprites. |

## Decision

Adopt a **Browser-based architecture** built with:

- **Language & Build Tooling:** **TypeScript** (Apache-2.0) + **Vite** (MIT)
- **Architecture:** A **decoupled headless simulation core** paired with a thin **2D WebGL/Canvas rendering layer** (recommended default: **Phaser 4** or **PixiJS v8**, both MIT — pending owner confirmation below) and an **HTML/CSS overlay** for strategy UI/HUD panels.
- **View & Projection (confirmed on #6, 2026-12-30):** Target **2D top-down** for v1, while keeping simulation/world coordinates **projection-agnostic** so an **isometric view** can be added or switched later as a pure rendering/input coordinate-transform change without rewriting game logic.
- **Hosting & Local Play (confirmed on #6, 2026-12-30):** Static build (`dist/`) deployable to static hosts such as **GitHub Pages** for effortless sharing, playable locally via `npm run dev` or any local static server for v1. Optional PWA offline caching and native desktop wrappers (**Tauri** or **Electron**) are deferred unless needed later.
- **Testing:** **Vitest** (MIT) for fast deterministic headless simulation tests and **Playwright** (Apache-2.0) for browser smoke/integration checks in GitHub Actions.

### Why This Option Wins

1. **Directly matches the owner's stated goal:** Easiest hosting (static files, free GitHub Pages deployment, shareable URL) while remaining trivial to run locally and fully offline.
2. **Clean GPLv3 alignment:** Every proposed dependency is permissively licensed (MIT or Apache-2.0) and cleanly compatible with distributing *Retake the Kingdom* under GPLv3—unlike Unity's proprietary runtime.
3. **Ideal fit for the game design:** A subterranean maze RTS centered on narrow chokepoints, barricade territory expansion, fog-of-war lighting transitions, tribute-driven reinforcement timers, and tactical squad control thrives in 2D WebGL with crisp HTML/CSS strategy UI panels.
4. **Best contributor and CI ergonomics:** Plain-text TypeScript files, fast GitHub Actions CI without proprietary license keys, easy code reviews, and zero multi-GB editor barriers.
5. **Preserves future flexibility:** Keeping the simulation headless and projection-agnostic ensures the view projection or rendering layer can evolve (e.g., 2D top-down → isometric, Canvas → PixiJS/Phaser → Three.js) and native desktop wrappers (Tauri/Electron) can be added without rewriting gameplay rules.

### Architecture Guardrails

Regardless of which rendering library is selected, implementation should adhere to these guardrails from the start:

1. **Decoupled headless simulation core:** All game rules, map/maze representation, pathfinding, barricade connectivity/territory flood-fill, fog-of-war state, tribute shipments, Vardun reinforcement dispatches, enemy assault scheduling, and combat live in pure TypeScript modules with **zero DOM, Canvas, WebGL, or rendering-library imports**.
2. **Fixed-timestep deterministic loop:** Run simulation ticks on a fixed timestep (e.g., 20–30 Hz simulation ticks with interpolated rendering) driven by a seeded PRNG so replays, bug reproductions, and unit tests remain deterministic.
3. **Client-side persistence & portability:** Store autosaves and save slots locally in **IndexedDB**, paired with versioned **JSON export/import** so players can back up, archive, or transfer campaigns between browsers or local/hosted instances with zero backend dependency.
4. **Optional worker offloading:** Keep simulation inputs/outputs serializable (command queue in, snapshot/event delta out) so heavy pathfinding or large-scale late-game raids can move into a Web Worker later without refactoring gameplay code.
5. **Thin UI boundary:** Render world visuals (tunnels, lighting, fog of war, units, barricades, projectiles) on the WebGL/Canvas surface and strategy HUD elements (resource/tribute meters, Vardun dispatch countdown, build menus, alerts, accessibility controls) in lightweight HTML/CSS bound to throttled state snapshots.
6. **Projection-agnostic coordinates:** Store all tile, barricade, unit, and pathfinding positions in canonical logical grid coordinates `(x, y)` inside the simulation core. Keep `worldToScreen` / `screenToWorld` projection math, hit-testing/picking, depth sorting, and tile/sprite orientation strictly inside the rendering adapter so switching between **2D top-down** and **isometric** (e.g., 2:1 diamond) never touches simulation logic.

## Consequences

### Positive

- Static, zero-backend hosting on GitHub Pages or any HTTP server; players can try the game from a single link with no installation.
- Effortless local development (`npm run dev`), local static play, and optional offline support (PWA or Tauri/Electron packaging).
- Clean GPLv3 license compatibility across the entire toolchain and runtime stack.
- Fast, deterministic unit testing and automated CI checks on standard runners.
- Low contributor friction and clean, reviewable Git diffs (no binary scene files).

### Trade-offs & Mitigations

- **No built-in visual scene/level editor** (unlike Unity): *Mitigation:* Design *The Underways* around data-driven map definitions (JSON/tiled formats) and procedural/seeded maze generation; add an in-browser debug/map editor tool if handcrafted campaigns need it.
- **Browser audio/input quirks** (autoplay restrictions, right-click context menus, high-DPI scaling, WebGL context loss): *Mitigation:* Suppress default context menus on the game canvas, gate Web Audio initialization on the first user gesture, handle `devicePixelRatio` consistently, and gracefully recover/re-init textures on context loss.
- **Browser memory and main-thread limits** for very large maps or hundreds of simultaneous units: *Mitigation:* Use typed arrays for grid/fog-of-war/pathfinding layers, flow-field or cached-graph pathfinding updated incrementally on barricade changes, and reserve Web Worker offloading for simulation ticks if profiling warrants it.
- **Browser storage eviction risk** (clearing browser site data deletes IndexedDB saves): *Mitigation:* Request persistent storage (`navigator.storage.persist()`) where supported and provide first-class JSON save export/import from v1.

## Open Questions for Owner Confirmation

The core platform choice (**browser-based TypeScript + Vite** with a decoupled headless simulation), presentation choice (**2D top-down** for v1, projection-agnostic for an optional **isometric** view later), and v1 delivery (**browser + local static server**) are agreed on #6. Before finalizing this ADR to **Accepted** and scaffolding the project, please confirm:

1. ~~**2D vs. 3D presentation:**~~ **Resolved (2026-12-30 on #6):** Target **2D top-down** for v1, keeping simulation coordinates projection-agnostic so an **isometric view** can be added or switched later without rewriting game logic.
2. **Rendering framework preference:** Within 2D browser rendering, do you prefer:
   - **Phaser 4** (batteries-included: scenes, audio, tilemaps, cameras, particles out of the box),
   - **PixiJS v8** (lean, high-control WebGL/WebGPU renderer paired with our headless sim core), or
   - **Plain HTML5 Canvas 2D** (minimal zero-dependency prototype first)?
3. ~~**Native desktop packaging for v1:**~~ **Resolved (2026-12-30 on #6):** **Browser + local static server** is sufficient for v1; optional PWA offline caching and **Tauri** / **Electron** desktop packaging are deferred unless needed later.

*(Note: [`wiki/Architecture.md`](../../wiki/Architecture.md) mirrors this decision for the GitHub Wiki and is linked from [`wiki/Home.md`](../../wiki/Home.md). Merging this change to `main` will trigger `.github/workflows/sync-wiki.yml` to publish both wiki pages.)*
