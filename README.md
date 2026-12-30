# retake-the-kingdom

A subterranean dwarven real-time strategy (RTS), base-building, and exploration game built with TypeScript, Vite, and PixiJS v8.

## Quick Start

> **Note:** The initial project scaffold, scripts, and dependencies are introduced in [PR #12](https://github.com/schadr/retake-the-kingdom/pull/12) (#9). Until PR #12 is merged into `main`, check out `feat/starting-page` to run these commands.

**Prerequisites:** [Node.js](https://nodejs.org/) `>=22.12.0` (CI uses Node `22`), `npm`, and Git.

```bash
git clone https://github.com/schadr/retake-the-kingdom.git
cd retake-the-kingdom
npm install
npm run dev        # Start local dev server (default: http://localhost:5173)
```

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