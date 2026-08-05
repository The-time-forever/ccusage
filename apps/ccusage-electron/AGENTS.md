# AGENTS.md - ccusage-electron Desktop App

Desktop GUI for the `ccusage` CLI tool, built with Electron + React + TypeScript.

## Module Boundaries

```
apps/ccusage-electron/
├── src/
│   ├── main/           Electron main process (Node.js, CommonJS output)
│   │   ├── main.ts           App entry, single-instance lock, CSP setup
│   │   ├── cli-bridge.ts     Spawns the native ccusage binary, path resolution
│   │   ├── window-manager.ts BrowserWindow creation, state, dev/prod loading
│   │   ├── menu-manager.ts   Standard app menu (macOS/Win/Linux templates)
│   │   ├── tray-manager.ts   System tray icon and context menu
│   │   ├── auto-updater.ts   electron-updater orchestration (disabled in dev)
│   │   ├── config-manager.ts Persists settings to userData/config.json
│   │   └── ipc-handlers.ts   IPC contracts registered via ipcMain.handle
│   ├── preload/        contextBridge only — no Node access in renderer
│   │   └── preload.ts        Exposes window.electronAPI scoped channels
│   ├── renderer/       React SPA (Vite + React Router, HashRouter)
│   │   ├── index.html        Hardened CSP meta tag
│   │   └── src/
│   │       ├── components/   TitleBar, Sidebar
│   │       ├── pages/        Dashboard, Reports, Agents, Settings, About
│   │       └── styles/       global.css — CSS variables for theming
│   └── shared/         Types + constants imported by both processes
├── build/              electron-builder resources (icons, entitlements)
├── package.json        Dependencies, scripts, electron-builder config
├── tsconfig.json       Renderer + shared (ESNext, JSX react-jsx)
└── tsconfig.main.json  Main + preload + shared (CommonJS, Node lib only)
```

## Key Rules

- **Never add Node APIs to the renderer.** The renderer is sandboxed with
  `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. New
  capabilities must be exposed via `ipcMain.handle` in `ipc-handlers.ts` and
  bridged through `preload.ts` with typed wrappers.
- **Native binary resolution lives in `cli-bridge.ts`.** It checks, in order:
  1. Dev: `packages/ccusage-{platform}-{arch}/` → `rust/target/release` → PATH
  2. Packaged: `resources/binaries/ccusage-{platform}-{arch}/` (via `extraResources`)
  Allow the user to override via Settings → Advanced → Custom Binary Path.
- **Close-to-tray is the default.** Don't call `app.quit()` on window close
  unless the user explicitly opted out in settings or triggers Quit from the
  tray/menu. The `app.isQuiting` flag gates this in `main.ts`.
- **Single-instance enforced** via `app.requestSingleInstanceLock()` at the
  top of `main.ts`, *before* the `ready` event — do not move this.
- **Themes.** Renderer reads `data-theme` on `<html>`. Three values: `dark`
  (default embedded CSS), `light` (override variables), `system` (defer to
  OS-level detection — a future enhancement can read via
  `nativeTheme.shouldUseDarkColors` from main).

## Build / Pack

- Dev mode runs three concurrent processes: `tsc --watch` for main/preload,
  Vite dev server on `http://localhost:5173` for the renderer, and Electron
  itself (via `wait-on` so it waits for compiled JS).
- Production build compiles main/preload with tsc first, then runs `vite build`
  to emit `dist/renderer/`. electron-builder packs `dist/**/*` plus the
  `extraResources` binaries folder.
- Publish is GitHub-based (`electron-builder` `publish: github`). Provide the
  `GH_TOKEN` env var for `npm run release`.

## Security Checklist (non-negotiable)

- `webPreferences` in `window-manager.ts`:
  `contextIsolation + sandbox + nodeIntegration:false + webSecurity:true` — all.
- CSP meta tag in `index.html` AND runtime header injection via
  `session.webRequest.onHeadersReceived` in `main.ts`. Keep both.
- `will-navigate` handler rejects cross-origin navigations.
- `setWindowOpenHandler` defers all `<a target=_blank>` to `shell.openExternal`.
- IPC handlers validate inputs (types are enforced at the preload layer via TS).
  Do **not** pass arbitrary args to `child_process` without bound checking —
  `cli-bridge.ts` whitelists the ccusage binary only.
