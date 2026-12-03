<img src="assets/icon.svg" width="64" height="64" alt="Kyube Timer">

# Kyube Timer

A commercial-grade, offline-first **speedcubing timer static PWA** built with React 19, TypeScript, Tailwind CSS v4, Vite, Workbox, and Bun.

## Features

- **Zero-Latency WCA Timer Engine**: `performance.now()` + direct `requestAnimationFrame` DOM updates via Spacebar, full-screen touch, **Two-Hand Stackmat Touchpads** (mobile/tablet), **Manual Typing** (`1234` → `12.34`, `12.34+` → `+2`, `dnf` → `DNF`), and **Physical Stackmat G3/G4/G5 Audio Input** (1200-baud RS-232 Web Audio decoder).
- **WCA 15s Inspection & Official Comp Mode**: Spoken `"8 seconds"` / `"12 seconds"` voice alerts, automatic `+2` / `DNF` penalties, and a dedicated **WCA 5-Solve Competition Round** simulator with live BPA/WPA projections and PNG Round Scorecards.
- **Interactive 3D Cube & 2D Net Scramble Visualizers**: Drag-to-orbit 3D perspective renderer (`2x2`–`7x7`), unfolded WCA 2D nets, Pyraminx, Skewb, Square-1 (state-tracked valid slices), Clock, Megaminx, clickable move-by-move scramble highlighting, and an animated **Step Play** scramble scrubber.
- **Optimal 3x3 Cross Solver (IDA*)**: Computes exact optimal White (U) & Yellow (D) Cross solutions in milliseconds on demand directly from any 3x3 scramble or inside the Solve Inspector.
- **3D Virtual Speedcube Simulator**: Practice anywhere using standard Heise / csTimer keyboard bindings with live move counter (HTM), live TPS, automatic start/stop on solved state, and 1-click save to session.
- **Full 57 OLL + 21 PLL Library & Spaced-Repetition Drill Trainer**: 94 algorithms with mathematically verified setups, computed top-layer SVG diagrams, persistent mastery tracking (`Unseen / Learning / Mastered`), and a timed Drill Trainer with random AUF that prioritizes unmastered cases.
- **Deep Analytics, Sparklines & PNG Scorecards**: Single, Mo3, Ao5, Ao12, Ao25, Ao50, Ao100, Mean, Median, σ, BPA/WPA, Consistency Grade (`S/A/B/C`), interactive progression chart, distribution histogram, 6-week activity heatmap, clickable WCA average window inspector, PB confetti & chimes, and exportable high-DPI PNG scorecards.
- **Power-User Ergonomics & Offline PWA**: `Ctrl+K` Spotlight Command Palette, collapsible sidebar, multi-phase splits (CFOP/Roux/BLD), F2L lookahead metronome, Target Goal tracking, csTimer & JSON/CSV import/export, Screen Wake Lock, 6 curated themes, bundled offline fonts, and Workbox precaching.

## Development (Bun)

```bash
bun install
bun run dev      # Start development server
bun test         # Run unit tests
bun run build    # Typecheck & build static PWA to dist/
bun run preview  # Preview production static PWA
```
