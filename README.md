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
