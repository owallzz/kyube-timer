import type { ColorSchemeId } from '../types';

// Accurate mathematical state simulators for WCA puzzles for 2D/3D scramble visualization

export type FaceId = 0 | 1 | 2 | 3 | 4 | 5; // U, R, F, D, L, B

// Vivid GAN / MoYu magnetic speedcube palette
export const WCA_COLORS: Record<FaceId, string> = {
  0: '#f8fafc', // U - Crisp Pearl White
  1: '#ef3e4a', // R - Crimson Speed Red
  2: '#16c964', // F - Vibrant Emerald Green
  3: '#ffd60a', // D - Electric Sun Yellow
  4: '#ff7a18', // L - Vivid Tangerine Orange
  5: '#2575fc', // B - Cobalt Speed Blue
};

export const COLOR_SCHEMES: Record<
  ColorSchemeId,
  { name: string; description: string; colors: Record<FaceId, string> }
> = {
  wca: {
    name: 'WCA Magnetic',
    description: 'Vivid competition GAN/MoYu stickerless palette',
    colors: WCA_COLORS,
  },
  'high-contrast': {
    name: 'High-Contrast Black',
    description: 'Carbon black U-face for extreme indoor visibility',
    colors: {
      0: '#1e2430',
      1: '#ff2e4c',
      2: '#00e676',
      3: '#ffee00',
      4: '#ff8a00',
      5: '#2979ff',
    },
  },
  pastel: {
    name: 'Soft Matte Pastel',
    description: 'Low-glare matte competition pastel shades',
    colors: {
      0: '#f8fafc',
      1: '#fb7185',
      2: '#4ade80',
      3: '#fde047',
      4: '#fb923c',
      5: '#60a5fa',
    },
  },
  colorblind: {
    name: 'Colorblind Safe',
    description: 'Okabe-Ito inspired maximally distinct hues',
    colors: {
      0: '#f8fafc', // White
      1: '#d55e00', // Vermillion
      2: '#009e73', // Bluish green
      3: '#f0e442', // Yellow
      4: '#cc79a7', // Reddish purple
      5: '#0072b2', // Strong blue
    },
  },
};

export function getFaceColors(scheme: ColorSchemeId = 'wca'): Record<FaceId, string> {
  return COLOR_SCHEMES[scheme]?.colors ?? WCA_COLORS;
}

export interface CubeState {
  size: number;
  /** faces[faceId][row][col] = color FaceId */
  faces: FaceId[][][];
}

export function createSolvedCube(size: number): CubeState {
  const faces: FaceId[][][] = [];
  for (let f = 0; f < 6; f++) {
    const grid: FaceId[][] = [];
    for (let r = 0; r < size; r++) {
      grid.push(new Array<FaceId>(size).fill(f as FaceId));
    }
    faces.push(grid);
  }
  return { size, faces };
}

function rotateFaceCW(grid: FaceId[][]): FaceId[][] {
  const n = grid.length;
  const out: FaceId[][] = Array.from({ length: n }, () => new Array<FaceId>(n));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[c][n - 1 - r] = grid[r][c];
    }
  }
  return out;
}

function rotateFaceCCW(grid: FaceId[][]): FaceId[][] {
  const n = grid.length;
  const out: FaceId[][] = Array.from({ length: n }, () => new Array<FaceId>(n));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[n - 1 - c][r] = grid[r][c];
    }
  }
  return out;
}

function turnLayerCW(state: CubeState, face: 'U' | 'D' | 'R' | 'L' | 'F' | 'B', k: number) {
  const n = state.size;
  const F = state.faces;
  // Face indices: 0=U, 1=R, 2=F, 3=D, 4=L, 5=B
  if (k === 0) {
    const faceMap = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 } as const;
    F[faceMap[face]] = rotateFaceCW(F[faceMap[face]]);
  } else if (k === n - 1) {
    const oppMap = { U: 3, D: 0, R: 4, L: 1, F: 5, B: 2 } as const;
    F[oppMap[face]] = rotateFaceCCW(F[oppMap[face]]);
  }

  if (face === 'U') {
    const tmp = [...F[2][k]];
    for (let i = 0; i < n; i++) {
      F[2][k][i] = F[1][k][i];
      F[1][k][i] = F[5][k][i];
      F[5][k][i] = F[4][k][i];
      F[4][k][i] = tmp[i];
    }
  } else if (face === 'D') {
    const r = n - 1 - k;
    const tmp = [...F[2][r]];
    for (let i = 0; i < n; i++) {
      F[2][r][i] = F[4][r][i];
      F[4][r][i] = F[5][r][i];
      F[5][r][i] = F[1][r][i];
      F[1][r][i] = tmp[i];
    }
  } else if (face === 'R') {
    const c = n - 1 - k;
    const tmp = Array.from({ length: n }, (_, i) => F[2][i][c]);
    for (let i = 0; i < n; i++) {
      F[2][i][c] = F[3][i][c];
      F[3][i][c] = F[5][n - 1 - i][k];
      F[5][n - 1 - i][k] = F[0][i][c];
      F[0][i][c] = tmp[i];
    }
  } else if (face === 'L') {
    const bc = n - 1 - k;
    const tmp = Array.from({ length: n }, (_, i) => F[2][i][k]);
    for (let i = 0; i < n; i++) {
      F[2][i][k] = F[0][i][k];
      F[0][i][k] = F[5][n - 1 - i][bc];
      F[5][n - 1 - i][bc] = F[3][i][k];
      F[3][i][k] = tmp[i];
    }
  } else if (face === 'F') {
    const r = n - 1 - k;
    const tmp = Array.from({ length: n }, (_, i) => F[0][r][i]);
    for (let i = 0; i < n; i++) {
      F[0][r][i] = F[4][n - 1 - i][r];
      F[4][n - 1 - i][r] = F[3][k][n - 1 - i];
      F[3][k][n - 1 - i] = F[1][i][k];
      F[1][i][k] = tmp[i];
    }
  } else if (face === 'B') {
    const r = n - 1 - k;
    const tmp = Array.from({ length: n }, (_, i) => F[0][k][i]);
    for (let i = 0; i < n; i++) {
      F[0][k][i] = F[1][i][r];
      F[1][i][r] = F[3][r][n - 1 - i];
      F[3][r][n - 1 - i] = F[4][n - 1 - i][k];
      F[4][n - 1 - i][k] = tmp[i];
    }
  }
}

export function applyCubeMove(state: CubeState, token: string) {
  const trimmed = token.trim();
  if (!trimmed) return;

  // Handle modifiers
  let reps = 1;
  let core = trimmed;
  if (core.endsWith("'")) {
    reps = 3;
    core = core.slice(0, -1);
  } else if (core.endsWith('2')) {
    reps = 2;
    core = core.slice(0, -1);
  }

  const n = state.size;

  // Slice moves M, E, S and rotations x, y, z
  if (core === 'M') {
    for (let t = 0; t < reps; t++) {
      for (let k = 1; k < n - 1; k++) turnLayerCW(state, 'L', k);
    }
    return;
  }
  if (core === 'E') {
    for (let t = 0; t < reps; t++) {
      for (let k = 1; k < n - 1; k++) turnLayerCW(state, 'D', k);
    }
    return;
  }
  if (core === 'S') {
    for (let t = 0; t < reps; t++) {
      for (let k = 1; k < n - 1; k++) turnLayerCW(state, 'F', k);
    }
    return;
  }
  if (core === 'x' || core === 'y' || core === 'z') {
    const axisFace = core === 'x' ? 'R' : core === 'y' ? 'U' : 'F';
    for (let t = 0; t < reps; t++) {
      for (let k = 0; k < n; k++) turnLayerCW(state, axisFace, k);
    }
    return;
  }

  // Standard / wide moves: e.g. R, Rw, 3Rw, r
  const match = core.match(/^(\d*)([UDRLFBudrlfb])(w?)$/);
  if (!match) return;

  const widthPrefix = match[1];
  const rawFace = match[2];
  const hasW = match[3] === 'w';
  const isLower = rawFace === rawFace.toLowerCase();
  const face = rawFace.toUpperCase() as 'U' | 'D' | 'R' | 'L' | 'F' | 'B';

  let layers = 1;
  if (widthPrefix) {
    layers = Math.min(n, Math.max(1, Number.parseInt(widthPrefix, 10)));
  } else if (hasW || isLower) {
    layers = Math.min(n, 2);
  }

  for (let t = 0; t < reps; t++) {
    for (let k = 0; k < layers; k++) {
      turnLayerCW(state, face, k);
    }
  }
}

export function simulateCubeScramble(size: number, scramble: string): CubeState {
  const state = createSolvedCube(size);
  const tokens = scramble.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    applyCubeMove(state, tok);
  }
  return state;
}

export function cloneCubeState(state: CubeState): CubeState {
  return {
    size: state.size,
    faces: state.faces.map((grid) => grid.map((row) => [...row])),
  };
}

/** Returns true if every face has all stickers of one solid color (rotation-invariant solved check!) */
export function isCubeSolvedState(state: CubeState): boolean {
  for (let f = 0; f < 6; f++) {
    const first = state.faces[f][0][0];
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        if (state.faces[f][r][c] !== first) return false;
      }
    }
  }
  return true;
}

// ---------- Clock State Simulator ----------
export interface ClockState {
  /** 9 front dials (0..11 hours), row-major TL..BR */
  front: number[];
  /** 9 back dials (0..11 hours), row-major TL..BR */
  back: number[];
  /** 4 pins on back after scramble (UL, UR, DL, DR) */
  pins: [boolean, boolean, boolean, boolean];
}

const CLOCK_PIN_MASKS: Record<string, [number[], number[]]> = {
  // [front affected indices, back affected indices (when viewing front, corners mirror horizontally on back)]
  UR: [
    [1, 2, 4, 5],
    [0],
  ],
  DR: [
    [4, 5, 7, 8],
    [6],
  ],
  DL: [
    [3, 4, 6, 7],
    [8],
  ],
  UL: [
    [0, 1, 3, 4],
    [2],
  ],
  U: [
    [0, 1, 2, 3, 4, 5],
    [0, 2],
  ],
  R: [
    [1, 2, 4, 5, 7, 8],
    [0, 6],
  ],
  D: [
    [3, 4, 5, 6, 7, 8],
    [6, 8],
  ],
  L: [
    [0, 1, 3, 4, 6, 7],
    [2, 8],
  ],
  ALL: [
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
    [0, 2, 6, 8],
  ],
};

export function simulateClockScramble(scramble: string): ClockState {
  let front = new Array<number>(9).fill(0);
  let back = new Array<number>(9).fill(0);
  let flipped = false;

  const tokens = scramble.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok === 'y2') {
      flipped = !flipped;
      const tmp = front;
      front = back;
      back = tmp;
      continue;
    }
    const m = tok.match(/^(UR|DR|DL|UL|ALL|U|R|D|L)(\d+)([+-])$/);
    if (!m) continue;
    const key = m[1];
    const amt = Number.parseInt(m[2], 10) * (m[3] === '+' ? 1 : -1);
    const mask = CLOCK_PIN_MASKS[key];
    if (!mask) continue;

    for (const idx of mask[0]) {
      front[idx] = (((front[idx] + amt) % 12) + 12) % 12;
    }
    for (const idx of mask[1]) {
      back[idx] = (((back[idx] - amt) % 12) + 12) % 12;
    }
  }

  // Return front and back normalized to original perspective
  if (flipped) {
    return { front: back, back: front, pins: [false, false, false, false] };
  }
  return { front, back, pins: [false, false, false, false] };
}

// ---------- Pyraminx State Simulator ----------
// 4 faces: 0=F (Green), 1=L (Red), 2=R (Blue), 3=D (Yellow)
// Each face has 9 triangular stickers:
// Row 0: [0] (top tip)
// Row 1: [1 (up), 2 (down), 3 (up)]
// Row 2: [4 (up), 5 (down), 6 (up), 7 (down), 8 (up)]
export type PyraminxColor = 0 | 1 | 2 | 3;

export const PYRAMINX_COLORS: Record<PyraminxColor, string> = {
  0: '#22c55e', // F - Green
  1: '#ef4444', // L - Red
  2: '#3b82f6', // R - Blue
  3: '#facc15', // D - Yellow
};

export interface PyraminxState {
  faces: PyraminxColor[][]; // 4 faces x 9 stickers
}

function cycle3<T>(
  faces: T[][],
  a: [number, number],
  b: [number, number],
  c: [number, number]
) {
  const tmp = faces[a[0]][a[1]];
  faces[a[0]][a[1]] = faces[c[0]][c[1]];
  faces[c[0]][c[1]] = faces[b[0]][b[1]];
  faces[b[0]][b[1]] = tmp;
}

export function simulatePyraminxScramble(scramble: string): PyraminxState {
  const faces: PyraminxColor[][] = [0, 1, 2, 3].map((f) =>
    new Array<PyraminxColor>(9).fill(f as PyraminxColor)
  );

  const turnTip = (tip: 'u' | 'l' | 'r' | 'b') => {
    if (tip === 'u') {
      cycle3(faces, [0, 0], [1, 0], [2, 0]);
    } else if (tip === 'l') {
      cycle3(faces, [0, 4], [3, 4], [1, 8]);
    } else if (tip === 'r') {
      cycle3(faces, [0, 8], [2, 4], [3, 8]);
    } else if (tip === 'b') {
      cycle3(faces, [1, 4], [3, 0], [2, 8]);
    }
  };

  const turnLayer = (axis: 'U' | 'L' | 'R' | 'B') => {
    if (axis === 'U') {
      turnTip('u');
      cycle3(faces, [0, 1], [1, 1], [2, 1]);
      cycle3(faces, [0, 2], [1, 2], [2, 2]);
      cycle3(faces, [0, 3], [1, 3], [2, 3]);
    } else if (axis === 'L') {
      turnTip('l');
      cycle3(faces, [0, 1], [3, 1], [1, 7]);
      cycle3(faces, [0, 5], [3, 5], [1, 6]);
      cycle3(faces, [0, 6], [3, 6], [1, 3]);
    } else if (axis === 'R') {
      turnTip('r');
      cycle3(faces, [0, 3], [2, 1], [3, 7]);
      cycle3(faces, [0, 7], [2, 5], [3, 6]);
      cycle3(faces, [0, 6], [2, 6], [3, 3]);
    } else if (axis === 'B') {
      turnTip('b');
      cycle3(faces, [1, 1], [3, 3], [2, 7]);
      cycle3(faces, [1, 5], [3, 2], [2, 6]);
      cycle3(faces, [1, 6], [3, 1], [2, 3]);
    }
  };

  for (const tok of scramble.split(/\s+/).filter(Boolean)) {
    const ccw = tok.endsWith("'");
    const base = ccw ? tok.slice(0, -1) : tok;
    const reps = ccw ? 2 : 1;
    for (let r = 0; r < reps; r++) {
      if (base === 'U' || base === 'L' || base === 'R' || base === 'B') {
        turnLayer(base);
      } else if (base === 'u' || base === 'l' || base === 'r' || base === 'b') {
        turnTip(base);
      }
    }
  }

  return { faces };
}

// ---------- Skewb State Simulator ----------
// 6 faces: 0=U(White), 1=R(Red), 2=F(Green), 3=D(Yellow), 4=L(Orange), 5=B(Blue)
// Each face has 5 stickers: [0=center, 1=TL, 2=TR, 3=BR, 4=BL]
export interface SkewbState {
  faces: FaceId[][];
}

export function simulateSkewbScramble(scramble: string): SkewbState {
  const faces: FaceId[][] = [0, 1, 2, 3, 4, 5].map((f) =>
    new Array<FaceId>(5).fill(f as FaceId)
  );

  // Standard WCA Skewb notation: U, L, R, B (corners around fixed UFL? WCA fixes F-U-R? Actually WCA turns UBL, DFL, DBR, DBL)
  const applyTurn = (move: 'U' | 'L' | 'R' | 'B') => {
    if (move === 'R') {
      // Turn around B-R-D vertex: cycles R, B, D centers + adjacent corners
      cycle3(faces, [1, 0], [5, 0], [3, 0]);
      cycle3(faces, [1, 3], [5, 4], [3, 3]);
      cycle3(faces, [1, 2], [5, 1], [3, 4]);
      cycle3(faces, [1, 4], [5, 3], [3, 2]);
      cycle3(faces, [0, 2], [4, 4], [2, 3]);
    } else if (move === 'L') {
      // Turn around F-L-D vertex: cycles F, D, L centers
      cycle3(faces, [2, 0], [3, 0], [4, 0]);
      cycle3(faces, [2, 4], [3, 1], [4, 3]);
      cycle3(faces, [2, 1], [3, 2], [4, 4]);
      cycle3(faces, [2, 3], [3, 4], [4, 2]);
      cycle3(faces, [0, 4], [1, 4], [5, 3]);
    } else if (move === 'U') {
      // Turn around U-B-L vertex: cycles U, B, L centers
      cycle3(faces, [0, 0], [5, 0], [4, 0]);
      cycle3(faces, [0, 1], [5, 2], [4, 1]);
      cycle3(faces, [0, 2], [5, 3], [4, 4]);
      cycle3(faces, [0, 4], [5, 1], [4, 2]);
      cycle3(faces, [1, 2], [3, 4], [2, 1]);
    } else if (move === 'B') {
      // Turn around D-B-L vertex: cycles B, D, L centers
      cycle3(faces, [5, 0], [3, 0], [4, 0]);
      cycle3(faces, [5, 3], [3, 4], [4, 4]);
      cycle3(faces, [5, 2], [3, 3], [4, 1]);
      cycle3(faces, [5, 4], [3, 1], [4, 3]);
      cycle3(faces, [0, 1], [1, 3], [2, 4]);
    }
  };

  for (const tok of scramble.split(/\s+/).filter(Boolean)) {
    const ccw = tok.endsWith("'");
    const base = ccw ? tok.slice(0, -1) : tok;
    const reps = ccw ? 2 : 1;
    if (base === 'U' || base === 'L' || base === 'R' || base === 'B') {
      for (let r = 0; r < reps; r++) applyTurn(base);
    }
  }

  return { faces };
}

// ---------- Square-1 State Simulator ----------
export interface Sq1Piece {
  id: number; // 0..15 (8 corners + 8 edges)
  size: 1 | 2; // 1 = 30deg edge, 2 = 60deg corner
  topColor: string;
  sideA: string;
  sideB?: string;
}

export interface Sq1State {
  top: number[]; // 12 slots storing piece IDs
  bottom: number[]; // 12 slots storing piece IDs
}

export const SQ1_PIECES: Sq1Piece[] = [
  // Top layer corners (0..3) and edges (4..7) - White top
  { id: 0, size: 2, topColor: '#f8fafc', sideA: '#22c55e', sideB: '#ef4444' },
  { id: 1, size: 2, topColor: '#f8fafc', sideA: '#ef4444', sideB: '#3b82f6' },
  { id: 2, size: 2, topColor: '#f8fafc', sideA: '#3b82f6', sideB: '#f97316' },
  { id: 3, size: 2, topColor: '#f8fafc', sideA: '#f97316', sideB: '#22c55e' },
  { id: 4, size: 1, topColor: '#f8fafc', sideA: '#ef4444' },
  { id: 5, size: 1, topColor: '#f8fafc', sideA: '#3b82f6' },
  { id: 6, size: 1, topColor: '#f8fafc', sideA: '#f97316' },
  { id: 7, size: 1, topColor: '#f8fafc', sideA: '#22c55e' },
  // Bottom layer corners (8..11) and edges (12..15) - Yellow bottom
  { id: 8, size: 2, topColor: '#facc15', sideA: '#22c55e', sideB: '#ef4444' },
  { id: 9, size: 2, topColor: '#facc15', sideA: '#ef4444', sideB: '#3b82f6' },
  { id: 10, size: 2, topColor: '#facc15', sideA: '#3b82f6', sideB: '#f97316' },
  { id: 11, size: 2, topColor: '#facc15', sideA: '#f97316', sideB: '#22c55e' },
  { id: 12, size: 1, topColor: '#facc15', sideA: '#ef4444' },
  { id: 13, size: 1, topColor: '#facc15', sideA: '#3b82f6' },
  { id: 14, size: 1, topColor: '#facc15', sideA: '#f97316' },
  { id: 15, size: 1, topColor: '#facc15', sideA: '#22c55e' },
];

export function simulateSq1Scramble(scramble: string): Sq1State {
  // 12 unit slots per layer: corner takes 2 adjacent slots with same id, edge takes 1 slot
  let top = [0, 0, 4, 1, 1, 5, 2, 2, 6, 3, 3, 7];
  let bottom = [8, 8, 12, 9, 9, 13, 10, 10, 14, 11, 11, 15];

  const rotate = (arr: number[], amt: number) => {
    const k = ((amt % 12) + 12) % 12;
    return arr.map((_, i) => arr[((i - k) % 12 + 12) % 12]);
  };

  const parts = scramble.split('/');
  parts.forEach((part, idx) => {
    const m = part.match(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/);
    if (m) {
      const u = Number.parseInt(m[1], 10);
      const d = Number.parseInt(m[2], 10);
      top = rotate(top, u);
      bottom = rotate(bottom, d);
    }
    if (idx < parts.length - 1) {
      // Apply slice swap on indices 0..5
      const nextTop = [...top];
      const nextBot = [...bottom];
      for (let i = 0; i < 6; i++) {
        nextTop[i] = bottom[5 - i];
        nextBot[i] = top[5 - i];
      }
      top = nextTop;
      bottom = nextBot;
    }
  });

  return { top, bottom };
}
