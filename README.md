<img src="assets/icon.svg" width="64" height="64" alt="Kyube Timer">

# Kyube Timer

A commercial-grade, offline-first **speedcubing timer & training platform static PWA** built with React 19, TypeScript, Tailwind CSS v4, Vite, Workbox, and Bun.

## Features

- **Zero-Latency WCA Timer Engine**: `performance.now()` + direct `requestAnimationFrame` DOM updates via Spacebar, full-screen touch, **Two-Hand Stackmat Touchpads** (tablet/mobile), **Manual Typing** (`1234` → `12.34`, `12.34+` → `+2`, `dnf` → `DNF`), and **Physical Stackmat G3/G4/G5 Audio Input** (1200-baud RS-232 Web Audio decoder).
- **WCA 15s Inspection & Official Comp Mode**: Spoken `"8 seconds"` / `"12 seconds"` voice alerts, automatic `+2` / `DNF` penalties, and a dedicated **WCA 5-Solve Competition Round** simulator (`C`) with live BPA/WPA projections and downloadable PNG Round Scorecards.
- **1v1 Local Battle Arena (`B`)**: Split-screen head-to-head racing on the exact same scramble with dual keyboard controls (`Z` / Left Shift vs `/` / Right Shift) and independent touchpads, First-to-3 / First-to-5 / Endless modes, round deltas, and match victory celebrations.
- **Studio 3D Cube, 2D Nets & Scramble Queue (`Q`)**: Drag-to-orbit perspective 3D cube (`2x2`–`7x7`) with bevelled rounded stickers, custom sticker color schemes (`WCA Magnetic`, `High-Contrast Black`, `Soft Matte Pastel`, `Colorblind Safe`), 2D WCA nets, Pyraminx, Skewb, Square-1, Clock, Megaminx, clickable move-by-move scramble inspection, animated **Step Play**, and a **Scramble Queue / Batch Sheet Generator**.
- **Solve Reconstruction Studio & 3D Replay**: Paste or write SpeedCubeDB-syntax reconstructions (`// comments`) inside any solve to compute **HTM / ETM / exact TPS**, play back the solve live on the 3D cube (`0.5x` / `1x` / `2x`), and copy formatted Markdown.
- **Bluetooth Smart Cube Studio (`G`)**: Pair **GoCube / Rubik's Connected, Giiker, Xiaomi, GAN & QiYi** via Web Bluetooth for a live 3D Digital Twin, real-time **Automatic CFOP Phase Splits** (`Cross → F2L → OLL → PLL`), live TPS, and automatic Move-by-Move Solve Reconstructions — plus an interactive Live Demo Solve mode!
- **3D Virtual Speedcube Simulator (`V`)**: Solve a live 3D 3x3 cube with standard Heise / csTimer keyboard bindings, live HTM & TPS telemetry, automatic start/stop on solved state, and 1-click save to session.
- **Optimal 6-Face Color-Neutral 3x3 Cross Solver (IDA\*)**: Computes exact shortest solutions for all 6 faces (`White`, `Yellow`, `Green`, `Blue`, `Red`, `Orange`) with inspection rotation prefixes (`z2`, `x'`, `x`, `z`, `z'`) sorted shortest-first on any 3x3 scramble.
- **Full 57 OLL + 21 PLL Library, Drill Trainer & 3BLD Speffz Memo (`T`)**: 94 verified CFOP algorithms with computed top-layer SVG diagrams, persistent mastery tracking (`Unseen / Learning / Mastered`), live timed Drill Trainer with random AUF, and a **3x3 Blindfolded Speffz Letter-Pair Memo Analyzer** (`UF` / `UFR` buffers, parity, flipped edges, twisted corners).
- **All-Time Personal Bests (`R`), Analytics (`A`) & PNG Scorecards**: Cross-session PB matrix, 3x3 Sub-X milestone badges (`Sub-60` → `Sub-6`), daily practice streaks, 6-week activity heatmap, Consistency Grade (`S/A/B/C`), interactive progression chart, distribution histogram, live sidebar sparkline, clickable WCA average window inspector, PB confetti, and high-DPI PNG scorecards.
- **Power-User Ergonomics & Native-Grade Offline PWA**: `Ctrl+K` Spotlight Command Palette, collapsible sidebar (`[`), **Bulk Multi-Select** solve moving & deleting (with Undo), 1-click inline solve row actions (`+2` / `DNF` / `×`), multi-phase splits (CFOP/Roux/BLD), F2L lookahead metronome, csTimer & JSON/CSV import/export, OS PWA App Shortcuts, Screen Wake Lock, 6 curated dark & light themes, bundled offline fonts, and Workbox precaching.

## Development (Bun)

```bash
bun install
bun run dev      # Start development server
bun test         # Run unit tests
bun run build    # Typecheck & build static PWA to dist/
bun run preview  # Preview production static PWA
```

## Desktop app (Tauri v2)

The same frontend is packaged as a native desktop app with [Tauri v2](https://v2.tauri.app) (`src-tauri/`). It needs a [Rust toolchain](https://rustup.rs) plus the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/) (WebView2 on Windows, Xcode CLT on macOS, WebKitGTK 4.1 on Linux).

```bash
bun run tauri:dev    # Vite dev server on :5173 inside a native window
bun run tauri:build  # Release build + installers in src-tauri/target/release/bundle/
bun run tauri:icon   # Regenerate src-tauri/icons/ from assets/icon.svg
```

The PWA service worker is not registered inside the desktop app (`src/lib/platform.ts` → `isTauri()`); assets ship inside the binary and updates come through new releases.

The desktop window draws its own **title bar** (`src/components/TitleBar.tsx`), and the window frame is set up per platform in `src-tauri/src/lib.rs`:

- On macOS the native traffic lights sit over an overlay title bar, with the title centred.
- On Windows and Linux the native frame is removed, and the bar draws minimize, maximize/restore and close buttons.
- Dragging the bar moves the window and double-clicking it maximizes. Full-screen overlays such as modals start below the bar, so the window stays movable and closable.

### Auto-updates

The desktop app updates itself with [`tauri-plugin-updater`](https://v2.tauri.app/plugin/updater/) (`src/lib/desktopUpdater.ts`):

- About 8 seconds after launch, and then every 6 hours, it fetches `latest.json` from the **latest published, non-pre-release** GitHub Release (`releases/latest/download/latest.json`). Pre-releases (RCs) are never offered as updates.
- When a newer version exists, a toast offers **Install & restart**. Nothing installs until the user clicks it. Users can also run **Check for Updates** from the `Ctrl+K` palette.
- Every update is verified against the public key in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`) before it is installed.
- Updates work for the macOS `.app`, the Windows installer (NSIS, passive mode) and the Linux **AppImage**. The `.deb` and `.rpm` packages don't self-update; users reinstall them from the release.

The release workflow signs update bundles and uploads `latest.json` when the `TAURI_SIGNING_PRIVATE_KEY` secret is set. Without that secret it still builds, but publishes no update manifest. **Keep the private key safe:** if it is lost, existing installs can never verify another update, and users have to reinstall by hand. To rotate the key, generate a new pair with `bun run tauri signer generate -w ~/.tauri/kyube-timer-updater.key`, put the new `.pub` contents into `plugins.updater.pubkey`, and update both secrets.

### Webview limitations

The desktop app runs in the OS webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux), not Chrome, so some browser features differ from the web app:

| Feature | Windows (WebView2) | macOS (WKWebView) | Linux (WebKitGTK) |
| --- | --- | --- | --- |
| Bluetooth smart cubes (Web Bluetooth) | ❌ | ❌ | ❌ |
| Stackmat audio input (`getUserMedia`) | ✅ (permission prompt) | ✅ macOS 12+ (mic prompt) | ⚠️ depends on WebKitGTK build/permissions |
| Screen Wake Lock | ✅ | ⚠️ newer macOS only | ❌ (silently ignored) |
| Spoken inspection alerts (`speechSynthesis`) | ✅ | ✅ | ⚠️ often unavailable (silent) |
| Vibration / haptics | ❌ (no-op on desktop) | ❌ | ❌ |
| Install prompt, PWA app shortcuts | n/a | n/a | n/a |

Smart Cube Studio shows "not supported" in the desktop app (the demo solve still works); use the web app in Chrome or Edge for smart cubes. Solves are stored in the webview's own storage, separate from the browser PWA; move them with JSON export/import.

### Desktop releases

`.github/workflows/release.yml` builds macOS (universal `.dmg`), Windows x64 (`.msi`, NSIS `-setup.exe`) and Linux x64 (`.AppImage`, `.deb`, `.rpm`) and attaches them to a **draft** GitHub Release.

1. Bump `version` in `package.json` (the Tauri app reads its version from there) and merge to `main`.
2. Tag and push: `git tag v1.2.3 && git push origin v1.2.3`. The workflow fails fast if the tag doesn't match `package.json`. It can also be started by hand from the Actions tab (`workflow_dispatch`).
3. Check the draft release, then publish it. A `notes` job puts download links, grouped by platform, at the top of the release notes (`scripts/release-notes.ts`).

**Release candidates:** tag `vX.Y.Z-rc.N` while `package.json` stays at `X.Y.Z` (MSI versions must be numeric, so the bundle file names keep `X.Y.Z`). Tags with a `-` suffix are published as pre-releases. The step-by-step process (also for Claude Code) is in `.claude/skills/release/SKILL.md`.

Signing is optional. Without these repository secrets the bundles are unsigned (macOS builds are ad-hoc signed, so users right-click → Open the first time; Windows shows SmartScreen's "More info → Run anyway").

| Secret | Purpose |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64 of the exported Developer ID Application `.p12` |
| `APPLE_CERTIFICATE_PASSWORD` | Password of that `.p12` |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Name (TEAMID)` |
| `APPLE_ID` | Apple ID email used for notarization |
| `APPLE_PASSWORD` | App-specific password for that Apple ID |
| `APPLE_TEAM_ID` | Apple Developer Team ID |
| `WINDOWS_CERTIFICATE` | Base64 of the Authenticode code-signing `.pfx` |
| `WINDOWS_CERTIFICATE_PASSWORD` | Password of that `.pfx` |
| `TAURI_SIGNING_PRIVATE_KEY` | Contents of the updater private key (`~/.tauri/kyube-timer-updater.key`). Needed for auto-updates (`latest.json` and `.sig` files) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Password of that key |

macOS signing turns on when `APPLE_CERTIFICATE` is set; notarization also needs all three of `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`. Windows signing turns on when `WINDOWS_CERTIFICATE` is set (the certificate is imported on the runner and passed to Tauri by thumbprint, timestamped via DigiCert).

`.github/workflows/ci.yml` runs typecheck, tests and the web build on every PR and push to `main`, then a full unsigned Tauri build on Ubuntu, macOS and Windows (bundles are kept as workflow artifacts for 7 days).
