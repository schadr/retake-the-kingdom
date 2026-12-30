# retake-the-kingdom

A subterranean dwarven real-time strategy (RTS), base-building, and exploration game built with TypeScript, Vite, and PixiJS v8.

## How to Start the Game

**Prerequisites:** [Node.js](https://nodejs.org/) `>=22.12.0` (CI uses Node `22`), `npm`, Git, and a modern web browser with JavaScript enabled.

### 1. Clone and install dependencies

```bash
git clone https://github.com/schadr/retake-the-kingdom.git
cd retake-the-kingdom
npm install
```

### 2. Launch locally

Start the Vite development server:

```bash
npm run dev
```

Open the URL printed in your terminal (default: `http://localhost:5173`; if port `5173` is already in use, Vite automatically selects the next available port).

### 3. Or build and preview the static bundle

To build the static bundle into `dist/` and serve it locally:

```bash
npm run build
npm run preview
```

Open the URL printed in your terminal (default: `http://localhost:4173`; Vite automatically selects another port if `4173` is busy).

### Starting Page Menu

When the game loads in your browser, you will see the **Retake the Kingdom** starting page with three menu options (navigate with a mouse or `↑` / `↓` and `Enter`; press `Esc` to return to the main menu):

- **New Game** — Set an optional expedition name and campaign seed (or click **Randomize**) and enter the forward camp shell outside Vardun's Gates.
- **Load Game** — Resume saved expeditions stored locally in IndexedDB (or session memory fallback), delete saves, or import/export versioned JSON backups.
- **Settings** — Adjust **Master Volume**, **Mute Audio**, **Reduced Motion**, and **High-Contrast UI** (and view the current `2D Top-Down` display mode and renderer status).

## Development & Verification

Verify types, tests, and the production build:

```bash
npm run typecheck  # Strict TypeScript typecheck (tsc --noEmit)
npm test           # Run headless Vitest unit tests
npm run build      # Build static bundle into dist/
npm run preview    # Preview the built dist/ bundle (default: http://localhost:4173)
```

For full setup instructions, project layout, architecture guardrails, contributing guidelines, and troubleshooting, see the [Developer Guide](https://github.com/schadr/retake-the-kingdom/wiki/Developer-Guide) on the GitHub Wiki (along with [Home](https://github.com/schadr/retake-the-kingdom/wiki) and [Architecture](https://github.com/schadr/retake-the-kingdom/wiki/Architecture)).

## License

This project's source code is licensed under the [GNU General Public License v3.0](LICENSE).