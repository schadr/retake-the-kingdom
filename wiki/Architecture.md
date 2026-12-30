# Architecture

> **Status:** Platform direction, view strategy, and v1 delivery (browser + local static server) agreed on [Issue #6](https://github.com/schadr/retake-the-kingdom/issues/6); only the 2D rendering library is still pending confirmation.  
> **Source ADR:** [ADR 0001: Platform Selection](https://github.com/schadr/retake-the-kingdom/blob/main/docs/adr/0001-platform-selection.md)  
> **Back to:** [Home](Home)

This page summarizes the technical architecture and platform decisions for **Retake the Kingdom**, a real-time strategy, base-building, and subterranean exploration game licensed under **GNU GPLv3**.

---

## Platform Selection

**Chosen platform:** **Browser-based** application built with **TypeScript** and **Vite**, deploying to static files (`dist/`).

| Platform | Summary | Why Chosen / Rejected |
| :--- | :--- | :--- |
| **Browser-based (TS + Vite)** | Static web app with a decoupled headless simulation core, 2D Canvas/WebGL rendering layer, and HTML/CSS HUD overlay. | **Chosen.** Easiest hosting (GitHub Pages or any static server), trivial local/offline play (`npm run dev`, static server, optional PWA or desktop wrapper), clean GPLv3 license compatibility, and a natural fit for a 2D chokepoint RTS with strategy HUD panels. |
| **Unity (C#)** | Proprietary engine exporting to WebGL/WASM and native desktop builds. | **Not chosen.** Heavy WebGL bundles and proprietary editor overhead; more importantly, the closed-source Unity Runtime introduces GPLv3 redistribution conflicts. |
| **Java-based (Swing/JavaFX or libGDX)** | Desktop JVM stack (similar to *FreeCol*). | **Not chosen.** Poor web-hosting story (desktop installers for Swing/JavaFX; GWT/TeaVM friction for libGDX) and weaker ergonomics for real-time lighting/HUD effects compared to modern web tooling. |

---

## High-Level Architecture

Game rules are strictly separated from rendering, browser APIs, and persistence. The simulation owns canonical grid/world state and advances on a fixed timestep; rendering and UI layers observe throttled snapshots and dispatch serializable commands.

```mermaid
flowchart TD
    subgraph Core["Pure TypeScript Core (Zero DOM or Renderer Imports)"]
        Sim["Headless Fixed-Timestep Simulation Core"]
        Sim --> World["Grid and Tile World (The Underways)"]
        Sim --> Path["Pathfinding and Territory Flood-Fill (Barricades)"]
        Sim --> Fog["Fog-of-War and Visibility State"]
        Sim --> Economy["Tribute, Vardun Dispatches and Raids"]
        Sim --> RNG["Seeded PRNG"]
    end

    subgraph Views["Swappable View Layer"]
        Adapter["Projection and Rendering Adapter"]
        Adapter --> TopDown["2D Top-Down View (v1)"]
        Adapter -.->|"Future Option"| Iso["Isometric 2:1 Diamond View"]
    end

    Input["Player Input (Mouse, Keyboard, HUD Actions)"] --> CmdQueue["Command Queue"]
    CmdQueue --> Sim
    Sim -->|"State Snapshots and Events"| Adapter
    Sim -->|"Throttled HUD Snapshots"| HUD["HTML/CSS HUD Overlay"]
    Sim -->|"Serializable Save Data"| Save["Client-Side Persistence (IndexedDB + JSON Export/Import)"]
    Save -.->|"Restore Campaign"| Sim
```

### Core Boundaries

- **Headless Fixed-Timestep Simulation Core:** Pure TypeScript modules running at a fixed tick rate (e.g., 20-30 Hz) with a seeded PRNG. Handles maze/tile data, A* / flow-field pathfinding, barricade connectivity and territory flood-fill, fog-of-war state, tribute shipments to Vardun, reinforcement dispatch timing, enemy raids, and combat. Zero DOM, Canvas, WebGL, or rendering-library imports.
- **Projection & Rendering Adapter:** Translates canonical world coordinates and entity state into screen visuals (tunnels, lighting contrast, fog-of-war masks, barricades, units, projectiles) and maps pointer coordinates back to world tiles.
- **HTML/CSS HUD Overlay:** Lightweight strategy UI for resource/tribute meters, Vardun dispatch countdowns, build menus, unit status, alerts, and accessibility controls—bound to throttled snapshots rather than polling game objects directly.
- **Client-Side Persistence:** Autosaves and save slots stored locally in **IndexedDB**, paired with versioned **JSON export/import** for portable backups with zero backend dependency.
- **Optional Web Worker Offload:** Because simulation boundaries are serializable (command queue in, snapshots/events out), heavy pathfinding or large late-game raids can move into a Web Worker later without refactoring gameplay logic.

---

## View & Projection Strategy (2D Top-Down → Isometric-Ready)

Version 1 targets a **2D top-down** view for clarity in tight maze chokepoints and lighter initial asset scope, while keeping the simulation **projection-agnostic** so an **isometric** view can be added or switched later without rewriting game logic.

### How Decoupling Works

1. **Canonical Grid Coordinates `(x, y)`:** Every tile, barricade, unit, cavern, mine, and pathfinding node lives purely in logical grid/world coordinates inside the simulation core. Nothing in the core assumes pixel dimensions, camera tilt, or diamond projection.
2. **Coordinate Transform Interface:** All projection math lives inside the rendering adapter:
   - `worldToScreen(x, y, z?)` converts simulation coordinates into canvas pixels (simple orthogonal scaling for 2D top-down; `2:1` diamond projection for isometric).
   - `screenToWorld(px, py)` handles hit-testing, tile hovering, box selection, and barricade placement picking in reverse.
3. **Depth Sorting:** Top-down renders cleanly in flat layers (terrain, territory/fog, structures, units, effects). Isometric swaps in painter's-order depth sorting (typically ordered by `x + y` plus vertical offset) inside the renderer only.
4. **Asset & Fog-of-War Considerations:** Gameplay logic stays unchanged when switching views, though switching to isometric introduces new art and presentation work—angled/diamond tile art, wall height occlusion handling (so tall cavern walls do not hide units behind them), directional shadows, and isometric-shaped fog-of-war overlays.

---

## Stack & GPLv3 License Compatibility

*Retake the Kingdom* is licensed under **GNU GPLv3**. All planned core dependencies use permissive, GPLv3-compatible licenses:

| Layer | Technology | License | Status |
| :--- | :--- | :--- | :--- |
| **Language** | TypeScript | Apache-2.0 | Selected |
| **Build & Dev Server** | Vite | MIT | Selected |
| **Unit Testing** | Vitest | MIT | Selected |
| **Browser E2E Testing** | Playwright | Apache-2.0 | Selected |
| **2D Rendering Layer** | Phaser 4 / PixiJS v8 / Plain Canvas 2D | MIT / MIT / Built-in | **Pending selection** |
| **Optional Desktop Wrapper** | Tauri or Electron | MIT/Apache-2.0 / MIT | Deferred (browser + local static server for v1) |

---

## Testing & CI Strategy

- **Deterministic simulation tests (Vitest):** Because the core is pure TypeScript with a fixed timestep and seeded PRNG, maze generation, barricade flood-fill, pathfinding, fog-of-war, tribute pacing, and raid escalation can run fast in headless unit tests without a browser or GPU.
- **End-to-end smoke checks (Playwright):** Verify rendering startup, camera/input handling, save/load, and HUD bindings in real browsers on standard GitHub Actions Linux runners.
- **Static build verification:** Build the static `dist/` bundle cleanly in CI with no proprietary license keys or editor containers required.
- **Wiki synchronization:** Pushing changes under `wiki/**` to `main` automatically publishes them to the GitHub Wiki via `.github/workflows/sync-wiki.yml`.

---

## Open / Pending Decisions

Tracked on [Issue #6](https://github.com/schadr/retake-the-kingdom/issues/6):

1. **2D rendering library (open):**
   - **Phaser 4** (MIT) — most widely used open-source *game framework* on GitHub; batteries-included (scenes, audio, tilemaps, cameras, particles).
   - **PixiJS v8** (MIT) — widely used lean WebGL/WebGPU renderer (large overall ecosystem including non-game web apps), pairing cleanly with a strict headless simulation and custom view projections.
   - **Plain HTML5 Canvas 2D** (built-in, zero deps) — common in custom-engine strategy/base-building games and minimal prototypes; dynamic lighting/fog shaders require more manual work later.

*(Resolved on [Issue #6](https://github.com/schadr/retake-the-kingdom/issues/6): **2D top-down** view for v1 with a projection-agnostic core ready for **isometric** later; **browser + local static server** for v1, with optional PWA or Tauri/Electron packaging deferred.)*
