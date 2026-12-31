# Windows Development Environment

> **Back to:** [Home](Home)  
> **Related:** [Developer Guide](Developer-Guide) · [Architecture](Architecture)  
> **License:** [GNU General Public License v3.0](https://github.com/schadr/retake-the-kingdom/blob/main/LICENSE) (`GPL-3.0-only`)

This guide walks through setting up, running, verifying, and troubleshooting **Retake the Kingdom** on **Windows 10** and **Windows 11** (`x64` and `arm64`).

---

## Choosing a Windows Environment

Because the project is a browser-based TypeScript + Vite + PixiJS v8 application with headless Vitest unit tests, **both native Windows and WSL2 work cleanly**:

| Option | Best For | Key Tradeoffs |
| :--- | :--- | :--- |
| **Native Windows (PowerShell / Windows Terminal)** | Quickest setup with minimal overhead | No Linux VM required; note PowerShell execution policy and `&&` differences on Windows PowerShell 5.1. |
| **WSL2 (Ubuntu)** | Contributors who prefer a Linux/bash shell matching CI (`ubuntu-latest`) | Extra one-time WSL2 setup; keep the clone inside the Linux filesystem (`~/...`), not `/mnt/c/...`. |

> **Important:** Do **not** share a single `node_modules/` folder between native Windows and WSL2. [`package-lock.json`](https://github.com/schadr/retake-the-kingdom/blob/main/package-lock.json) resolves OS-specific optional native binaries (such as `@rolldown/binding-win32-*`, `@typescript/typescript-win32-*`, and `lightningcss-win32-*` on Windows versus their Linux counterparts in WSL2). Keep separate clones or re-run `npm ci` inside the environment you are using.

---

## Prerequisites & System Requirements

- **OS:** Windows 10 (64-bit) or Windows 11 (`x64` or `arm64`).
- **Node.js `>=22.12.0`:** Enforced by `engines.node` in [`package.json`](https://github.com/schadr/retake-the-kingdom/blob/main/package.json). GitHub Actions [CI](https://github.com/schadr/retake-the-kingdom/blob/main/.github/workflows/ci.yml) runs on Node `22`.
- **npm:** Bundled with Node.js (the repository commits `package-lock.json` for reproducible installs).
- **Git:** Git for Windows (Option A) or `git` inside WSL2 Ubuntu (Option B).
- **Modern desktop browser:** Chrome, Edge, or Firefox with WebGL (or WebGPU) enabled for the **PixiJS v8** backdrop. If WebGL/canvas initialization is unavailable, [`src/render/backdrop.ts`](https://github.com/schadr/retake-the-kingdom/blob/main/src/render/backdrop.ts) falls back cleanly to a CSS-only atmosphere (`fallback` renderer mode).
- **No C++ compiler or engine SDK needed:** Prebuilt optional Windows `x64` and `arm64` binaries are already listed in `package-lock.json`, and none of the Windows dependencies require `node-gyp` or Visual Studio Build Tools. You also do **not** need Unity, Java, or a dedicated GPU to run `typecheck`, `test`, or `build`.

---

## Option A: Native Windows Setup (PowerShell)

### 1. Install Git and Node.js

Using **Windows Package Manager (`winget`)** in PowerShell or Windows Terminal:

```powershell
winget install --id Git.Git -e --source winget
winget install --id OpenJS.NodeJS.LTS -e --source winget
```

Alternatively, download the official installers directly:

- **Git for Windows:** <https://git-scm.com/download/win>
- **Node.js:** <https://nodejs.org/> (choose Node `22` or any release `>=22.12.0`; Node `22` matches CI)

#### Optional: Manage Node Versions (`fnm` or `nvm-windows`)

If you work across multiple Node.js projects or want to pin Node `22` explicitly to match CI:

- **`fnm` (Fast Node Manager):**
  ```powershell
  winget install --id Schniz.fnm -e --source winget
  ```
  Restart your terminal, configure `fnm` shell integration per its docs, and install Node 22:
  ```powershell
  fnm install 22
  fnm use 22
  ```
- **`nvm-windows`:**
  ```powershell
  winget install --id CoreyButler.NVMforWindows -e --source winget
  ```
  Restart your terminal, then run:
  ```powershell
  nvm install 22
  nvm use 22
  ```

### 2. Restart Your Terminal and Verify Tools

Close and reopen PowerShell (or Windows Terminal) so `PATH` updates take effect, then verify:

```powershell
node --version   # Expect v22.12.0 or newer
npm --version
git --version
```

> **PowerShell Execution Policy Note:** If `npm` fails with *"running scripts is disabled on this system"*, PowerShell is blocking `npm.ps1`. You can either allow signed/local scripts for your user:
>
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```
>
> Or bypass `npm.ps1` without changing policy by running `npm.cmd` (for example, `npm.cmd ci` and `npm.cmd run dev`), or by using Command Prompt (`cmd.exe`) or **Git Bash**.

### 3. Configure Git for Windows (Recommended)

Configure LF-friendly line endings and long-path support to avoid spurious CRLF diffs and deep `node_modules/` path errors:

```powershell
git config --global core.autocrlf input
git config --global core.longpaths true
```

- `core.autocrlf input` converts CRLF to LF on commit without rewriting checked-out LF files to CRLF. (If you prefer the Git for Windows installer default, `true` also works as long as your editor respects repository line endings.)
- `core.longpaths true` prevents `Filename too long` errors when checking out or managing deep paths.

### 4. Clone the Repository and Install Dependencies

Clone into a short local path **outside OneDrive** (for example, `C:\dev\retake-the-kingdom`). OneDrive-synced folders such as `Desktop` or `Documents` often slow down `npm ci`, cause file-lock errors, and interfere with Vite file watching.

```powershell
New-Item -ItemType Directory -Force -Path C:\dev | Out-Null
Set-Location C:\dev
git clone https://github.com/schadr/retake-the-kingdom.git
Set-Location retake-the-kingdom
npm ci
```

Use `npm ci` for a clean, lockfile-exact install matching CI. Use `npm install` only when intentionally adding or updating dependencies.

### 5. Run the Game Locally

Start the Vite development server with hot module replacement:

```powershell
npm run dev
```

Open the URL printed in the terminal (default: `http://localhost:5173`). Because [`vite.config.ts`](https://github.com/schadr/retake-the-kingdom/blob/main/vite.config.ts) sets `strictPort: false`, Vite automatically selects the next available port if `5173` is already in use. Press `Ctrl+C` in the terminal to stop the server.

To build and preview the static production bundle (`dist/`):

```powershell
npm run build
npm run preview
```

Open the preview URL printed in the terminal (default: `http://localhost:4173`, `strictPort: false`). Because `vite.config.ts` sets `base: './'`, the built `dist/` folder works from both a domain root and subpaths.

### 6. Run Verification Checks (Matching CI)

Run the same checks defined in [`.github/workflows/ci.yml`](https://github.com/schadr/retake-the-kingdom/blob/main/.github/workflows/ci.yml) before opening a pull request:

```powershell
npm run typecheck
npm test
npm run build
```

> **Windows PowerShell 5.1 vs. PowerShell 7+:** The `&&` operator works in **PowerShell 7+ (`pwsh`)**, **Command Prompt**, and **Git Bash**, but **Windows PowerShell 5.1** throws a parser error on `&&`. On PowerShell 5.1, run the commands on separate lines (as above) or chain them explicitly with `$LASTEXITCODE` checks:
>
> ```powershell
> npm run typecheck; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }
> ```

---

## Option B: WSL2 Setup (Ubuntu)

Use WSL2 if you want a Linux bash environment matching CI's `ubuntu-latest` runner.

### 1. Install WSL2 and Ubuntu

Open **PowerShell as Administrator** and run:

```powershell
wsl --install -d Ubuntu
```

Reboot Windows if prompted, then launch **Ubuntu** from the Start menu and complete the initial Linux username/password setup.

### 2. Install Git and Node.js Inside Ubuntu

Inside your Ubuntu WSL2 terminal:

```bash
sudo apt update && sudo apt install -y git curl unzip
```

Install Node.js `22` (matching CI) using a version manager such as **`fnm`** or **[`nvm`](https://github.com/nvm-sh/nvm)** (check the `nvm` README for the latest release tag). For example, with `nvm`:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh | bash
# Reload your shell (or restart the terminal):
\. "$HOME/.nvm/nvm.sh"
nvm install 22
nvm use 22
```

Verify the installed versions:

```bash
node --version   # Expect v22.12.0 or newer
npm --version
git --version
```

### 3. Clone Inside the Linux Filesystem

Clone into your WSL2 home directory (for example, `~/dev/retake-the-kingdom`)—**not** under `/mnt/c/...`. Accessing Windows drives from WSL2 adds significant I/O overhead during `npm ci`, TypeScript checking, Vitest runs, and Vite HMR.

```bash
mkdir -p ~/dev
cd ~/dev
git clone https://github.com/schadr/retake-the-kingdom.git
cd retake-the-kingdom
npm ci
```

### 4. Run and Verify Inside WSL2

Start the dev server:

```bash
npm run dev
```

WSL2 automatically forwards `localhost`, so open `http://localhost:5173` directly in your Windows browser (Chrome, Edge, or Firefox).

Run the CI verification commands and static preview:

```bash
npm run typecheck && npm test && npm run build
npm run preview   # Default: http://localhost:4173
```

---

## Optional Editor Setup (VS Code)

- Install [Visual Studio Code](https://code.visualstudio.com/) (`winget install --id Microsoft.VisualStudioCode -e --source winget`).
- For **WSL2**, install the **WSL** extension (`ms-vscode-remote.remote-wsl`) and run `code .` from inside `~/dev/retake-the-kingdom`.
- Set line endings to LF (`"files.eol": "\n"` in VS Code settings) so new files stay consistent across Windows, macOS, Linux, and CI.
- Note that [`.gitignore`](https://github.com/schadr/retake-the-kingdom/blob/main/.gitignore) ignores `.vscode/*` except `.vscode/extensions.json`, so personal workspace settings remain local.

---

## Script & Port Quick Reference

All scripts are defined in [`package.json`](https://github.com/schadr/retake-the-kingdom/blob/main/package.json) (`"type": "module"`), with server ports configured in [`vite.config.ts`](https://github.com/schadr/retake-the-kingdom/blob/main/vite.config.ts) and test settings in [`vitest.config.ts`](https://github.com/schadr/retake-the-kingdom/blob/main/vitest.config.ts):

| Command | Underlying Tool | Default URL / Output | Notes |
| :--- | :--- | :--- | :--- |
| `npm ci` | `npm` | `node_modules/` | Clean lockfile-exact install matching CI. |
| `npm run dev` | `vite` | `http://localhost:5173` | Dev server with HMR (`strictPort: false`). |
| `npm run typecheck` | `tsc --noEmit` | Exit code `0` on success | Strict flags from [`tsconfig.json`](https://github.com/schadr/retake-the-kingdom/blob/main/tsconfig.json). |
| `npm test` | `vitest run` | Terminal summary | Headless Node.js tests (`tests/**/*.test.ts`). |
| `npm run build` | `vite build` | `dist/` | Static bundle (`base: './'`, `target: 'es2022'`, `sourcemap: false`). |
| `npm run preview` | `vite preview` | `http://localhost:4173` | Serves built `dist/` locally (`strictPort: false`). |

---

## Windows Troubleshooting

| Symptom | Likely Cause | Resolution |
| :--- | :--- | :--- |
| `PSSecurityException` / *"running scripts is disabled on this system"* when running `npm` | Default PowerShell execution policy blocks `npm.ps1` | Run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, use `npm.cmd` instead of `npm`, or run commands in `cmd.exe` / Git Bash. |
| `The token '&&' is not a valid statement separator` | Running bash/PowerShell 7 syntax in Windows PowerShell 5.1 | Run each command on its own line, check `$LASTEXITCODE` between commands, or switch to PowerShell 7 (`pwsh`). |
| `'node'`, `'npm'`, or `'git'` is not recognized | Terminal was opened before installation updated `PATH` | Close and reopen Windows Terminal / PowerShell (or sign out and back in). Confirm install paths are in **Environment Variables → Path**. |
| `EBADENGINE` warning or syntax errors during install/build | Node.js is older than `22.12.0` | Install Node.js `>=22.12.0` (Node `22` matches CI), reopen your terminal, and re-run `npm ci`. |
| `Filename too long` during `git clone` or file operations | Windows 260-character path limit | Run `git config --global core.longpaths true` and clone into a short path such as `C:\dev\retake-the-kingdom`. |
| Spurious CRLF diffs or line-ending warnings in Git | Git auto-converted LF files to CRLF or editor saved CRLF | Run `git config --global core.autocrlf input`, configure your editor to save LF (`\n`), and check `git diff --ignore-space-at-eol`. |
| Slow `npm ci`, `EPERM`/`EBUSY` locks, or missed HMR updates | Repo is in OneDrive, on `/mnt/c/...` in WSL2, or heavily scanned by antivirus | Move native clones outside OneDrive (e.g., `C:\dev\...`). Move WSL2 clones into `~/dev/...`. If endpoint security slows `node_modules/`, ask IT or review Windows Security exclusions per your policy. |
| Missing optional binding error (`@rolldown/binding-*`, `lightningcss-*`, or `@typescript/typescript-*`) | Same `node_modules/` directory shared between native Windows and WSL2 | Delete `node_modules/` and run `npm ci` inside the environment you are using; keep separate clones for Windows and WSL2. |
| Port `5173` or `4173` already in use | Another process is bound to that port | Vite uses `strictPort: false` and automatically picks the next port (check terminal output). You can also run `npm run dev -- --port 5180` or inspect the owner with `netstat -ano \| findstr :5173`. |
| Windows Defender Firewall prompt or testing from another device | Exposing Vite beyond `localhost` using `--host` | Local `http://localhost:5173` traffic does **not** require inbound firewall rules. Only pass `npm run dev -- --host` if you intentionally want LAN access (for example, testing from another device), and allow it only on **Private** networks. |
| WSL2 `localhost:5173` cannot be reached from Windows browser | Custom WSL networking or proxy settings | Verify `npm run dev` is running in WSL2, try `http://127.0.0.1:5173`, or run `npm run dev -- --host` and open the WSL2 IP printed by Vite (or check `wsl --status` / mirrored networking mode). |
| Blank canvas, slow rendering, or WebGL warning | Hardware acceleration disabled or outdated GPU driver | Check `chrome://gpu` or `edge://gpu`, enable hardware acceleration, and update GPU drivers. If WebGL is unavailable, the starting page still runs using the CSS-only `fallback` mode from `src/render/backdrop.ts`. |
| Saved games vanish after closing a private/InPrivate window | Browser clears or blocks IndexedDB storage | `src/persistence/storage.ts` falls back to session-only `MemorySaveStore`. Use the starting page's JSON export/import controls to back up saves. |
| General architecture, test, or CI questions | Non-Windows repository workflow details | See the [Developer Guide](Developer-Guide) and [Architecture](Architecture) Wiki pages. |
