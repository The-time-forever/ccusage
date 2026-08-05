# ccusage Desktop (Electron)

A cross-platform desktop GUI for [ccusage](https://github.com/ccusage/ccusage) — the command-line tool for analyzing AI coding agent token usage and costs.

> Built with Electron 28 + React 18 + TypeScript 5 + Vite 5.

## Features

- 🔍 **Seamless CLI integration** — invokes the same native `ccusage` binary with all arguments
- 📊 **Dashboard** — at-a-glance cost, token, and session stats for the current day
- 📄 **Reports** — Daily / Weekly / Monthly / Session / Blocks with JSON export + raw command copy
- 🧩 **Agent management** — 15 supported adapters (Codex, Claude, OpenCode, Pi, Copilot, Gemini, Qwen, Kimi, …) with per-adapter test + docs
- ⚙️ **Settings** — Theme, language, startup, tray behavior, custom binary path, auto-updates
- 🖼️ **Frameless window** with custom title bar, always-on-top pin, and tray minimize
- 🔄 **Auto-updates** via electron-updater / GitHub releases
- 🛡️ **Hardened security** — sandboxed renderer, contextIsolation, CSP, `nodeIntegration:false`, cross-origin navigation blocked

## Quick Start

```bash
# From the monorepo root
cd apps/ccusage-electron

# Install dependencies
pnpm install

# Run in development mode (Vite HMR + tsc --watch + Electron)
pnpm dev
```

## Scripts

| Script | Description |
| --- | --- |
| `pnpm dev` | Full dev stack: main watch, renderer Vite HMR, Electron |
| `pnpm dev:main` | Compile main/preload with tsc in watch mode |
| `pnpm dev:renderer` | Vite dev server only (http://localhost:5173) |
| `pnpm build` | TypeScript compile + Vite production build → `dist/` |
| `pnpm start` | Launch Electron against the built `dist/` |
| `pnpm pack` | Build + electron-builder `--dir` (unpacked local app) |
| `pnpm dist` | Build + platform-specific installer |
| `pnpm dist:win` | Windows NSIS installer + portable exe (x64/arm64) |
| `pnpm dist:mac` | macOS DMG + zip (x64 + arm64 universal) |
| `pnpm dist:linux` | Linux AppImage + deb + rpm |
| `pnpm release` | Build + publish to GitHub Releases (needs `GH_TOKEN`) |
| `pnpm lint` | ESLint across all `.ts/.tsx` files |
| `pnpm typecheck` | `tsc --noEmit` for both configs |

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│  Renderer Process (sandboxed, React + Vite)                │
│  window.electronAPI.* ←─── contextBridge (preload.ts) ───► │
└──────────────────────────────────┬─────────────────────────┘
                                   │ IPC (ipcRenderer.invoke)
┌──────────────────────────────────▼─────────────────────────┐
│  Main Process (Node.js, Electron)                           │
│   ├── window-manager.ts  ─►  BrowserWindow (frameless)     │
│   ├── menu-manager.ts    ─►  native macOS/Win/Linux menus  │
│   ├── tray-manager.ts    ─►  system tray + quick actions   │
│   ├── auto-updater.ts    ─►  electron-updater              │
│   ├── config-manager.ts  ─►  userData/config.json          │
│   ├── ipc-handlers.ts    ─►  ipcMain.handle contracts      │
│   └── cli-bridge.ts      ─►  child_process → native ccusage│
│          │                                                 │
└──────────┼─────────────────────────────────────────────────┘
           ▼
   Native ccusage binary (Rust, cross-platform packages/*/
   from the monorepo, injected via electron-builder extraResources)
```

### Security Model

The renderer **never** has direct Node access:

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`
- Only the typed `window.electronAPI` from `preload.ts` is exposed
- `Content-Security-Policy` set both as `<meta>` in `index.html` and as a
  runtime `webRequest` header — restricts `default-src 'self'`, blocks
  `object-src`/`frame-src`, scoped `connect-src`
- All window opens (`<a target=_blank>`) route through `shell.openExternal`
- Cross-origin navigations are blocked by `will-navigate`
- The CLI bridge only spawns the resolved ccusage binary — arbitrary shell
  execution is not possible through exposed IPC channels

## Packaging & Deployment

### Prerequisites

- A successful Rust build first — the `packages/ccusage-{platform}-{arch}`
  workspace packages must contain the compiled binaries (`ccusage`/`ccusage.exe`).
  These are copied into the app bundle via `extraResources` under
  `resources/binaries/`.
- For code signing:
  - **macOS**: `CSC_LINK`, `CSC_KEY_PASSWORD`, Apple ID + app-specific
    password for notarization (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
    `APPLE_TEAM_ID`).
  - **Windows**: `CSC_LINK` + `CSC_KEY_PASSWORD` for a code-signing cert
    (or `CSC_IDENTITY_AUTO_DISCOVERY=false` to disable).
- **GitHub releases publish**: export `GH_TOKEN` with `repo` scope.

### Build Matrix

electron-builder is configured for the following outputs:

| OS | Arch | Targets |
| --- | --- | --- |
| Windows | x64, arm64 | NSIS installer + portable `.exe` |
| macOS | x64, arm64 | DMG + ZIP (hardened runtime + entitlements) |
| Linux | x64, arm64 | AppImage + `.deb` + `.rpm` |

### Build Commands

```bash
# Local unpacked smoke test (fastest)
pnpm pack

# Build installers for the host OS
pnpm dist

# Build installers for a specific OS from a host that supports it
pnpm dist:win   # Windows host, or wine on Linux
pnpm dist:mac   # macOS host only (required for signing / notarization)
pnpm dist:linux # Linux / macOS / WSL2

# Release workflow: build + upload to GitHub Draft
GH_TOKEN=ghp_xxx pnpm release
```

Once uploaded, publish the GitHub Release draft. End users get the update
auto-downloaded via the `Updates` tab in Settings.

## Memory & Performance Tips

- Keep a single `BrowserWindow` — closing only hides to tray.
- Avoid persistent state in the renderer that duplicates CLI output.
  `terminal-output` previews are capped at 5,000 chars in the Dashboard.
- Dev mode triples memory (Vite HMR + tsc watch). Compare `pnpm start`
  (production build) when measuring baseline footprint.
- The native ccusage invocation runs with `windowsHide:true` and a generous
  100 MB stdout buffer; for huge reports, prefer `--json` and let the
  renderer paginate.

## Further Reading

- [`AGENTS.md`](./AGENTS.md) — contributor routing, module rules, and the security checklist.
- [Monorepo `AGENTS.md`](../../AGENTS.md) — workspace-wide conventions.
- [Official ccusage docs](../../docs/guide/index.md) — adapter setup and CLI options.
