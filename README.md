<img src="assets/icon.svg" width="64" height="64" alt="Kyube Timer">

# Kyube Timer

A precision, offline-first **speedcubing timer static PWA** built with React, TypeScript, Tailwind CSS, Vite, and Bun.

## Features

- **Zero-Latency WCA Timer Engine**: `performance.now()` + direct `requestAnimationFrame` DOM rendering for silky-smooth timing via Spacebar or touch, configurable Stackmat hold delay (`0ms`–`1.0s`), stop cooldown, Focus Mode, `0.00` / `0.000` precision, live/seconds/hidden solve display, and Manual Typing Mode (`1234` → `12.34`, `12.34+` → `+2`, `dnf` → `DNF`).
- **WCA 15s Inspection**: Optional 15-second countdown with spoken `"8 seconds"` / `"12 seconds"` voice alerts, audio cues, and automatic `+2` (15–17s) / `DNF` (≥17s) penalties.
- **Multi-Phase Splits**: Track CFOP (`Cross / F2L / OLL / PLL`), Roux (`FB / SB / CMLL / LSE`), BLD (`Memo / Exec`), or custom 2–4 phase splits with per-phase analytics.
- **Complete WCA Scramble Generator + 2D Visualizers**: Supports `2x2`–`7x7`, `3x3 OH`, `3x3 BLD`, `Pyraminx`, `Megaminx`, `Skewb`, `Square-1` (state-tracked sliceable moves), `Clock`, and 3x3 training subsets (`2-Gen`, `3-Gen`, `MU-Gen`, `Last Layer`, `F2L`) with mathematically accurate 2D SVG scramble previews.
- **Deep WCA Statistics & Interactive Charts**: Single, Mo3, Ao5, Ao12, Ao25, Ao50, Ao100, Session Mean, Median, Standard Deviation, BPA/WPA, PB detection with chimes, interactive SVG progression chart, and time distribution histogram.
- **Training Toolkit**: Built-in CFOP Algorithm Library (all 21 PLLs, 2-Look OLL, F2L essentials) with computed top-layer SVG diagrams and 1-click setup practice, F2L Lookahead Metronome (40–240 BPM + Tap Tempo), and Target Pace Goal tracker.
- **Session Management & csTimer Import**: Multiple named sessions, solve notes/search, JSON backup, CSV export, shareable text summaries, and direct **csTimer** export import.
- **Static Offline PWA**: Bundled offline fonts (`Inter` + `JetBrains Mono`), Workbox precaching service worker, install prompt, Screen Wake Lock, and 6 curated dark & light themes.

## Development (Bun)

```bash
bun install
bun run dev      # Start dev server
bun test         # Run unit tests
bun run build    # Typecheck & build static PWA to dist/
bun run preview  # Preview production static PWA
```
