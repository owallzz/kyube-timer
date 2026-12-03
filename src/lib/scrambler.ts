import type { PuzzleMeta, PuzzleType } from '../types';

export const PUZZLES: PuzzleMeta[] = [
  { id: '333', name: '3x3x3 Cube', shortName: '3x3', category: 'WCA Cubes', cubeSize: 3, previewKind: 'cube' },
  { id: '222', name: '2x2x2 Cube', shortName: '2x2', category: 'WCA Cubes', cubeSize: 2, previewKind: 'cube' },
  { id: '444', name: '4x4x4 Cube', shortName: '4x4', category: 'WCA Cubes', cubeSize: 4, previewKind: 'cube' },
  { id: '555', name: '5x5x5 Cube', shortName: '5x5', category: 'WCA Cubes', cubeSize: 5, previewKind: 'cube' },
  { id: '666', name: '6x6x6 Cube', shortName: '6x6', category: 'WCA Cubes', cubeSize: 6, previewKind: 'cube' },
  { id: '777', name: '7x7x7 Cube', shortName: '7x7', category: 'WCA Cubes', cubeSize: 7, previewKind: 'cube' },
  { id: '333oh', name: '3x3x3 One-Handed', shortName: '3x3 OH', category: 'WCA Cubes', cubeSize: 3, previewKind: 'cube' },
  { id: '333bld', name: '3x3x3 Blindfolded', shortName: '3x3 BLD', category: 'WCA Cubes', cubeSize: 3, previewKind: 'cube' },
  { id: 'pyram', name: 'Pyraminx', shortName: 'Pyra', category: 'WCA Side Events', previewKind: 'pyraminx' },
  { id: 'minx', name: 'Megaminx', shortName: 'Mega', category: 'WCA Side Events', previewKind: 'megaminx' },
  { id: 'skewb', name: 'Skewb', shortName: 'Skewb', category: 'WCA Side Events', previewKind: 'skewb' },
  { id: 'sq1', name: 'Square-1', shortName: 'Sq-1', category: 'WCA Side Events', previewKind: 'sq1' },
  { id: 'clock', name: 'Rubik\'s Clock', shortName: 'Clock', category: 'WCA Side Events', previewKind: 'clock' },
  { id: '333_2gen', name: '3x3 2-Gen <R, U>', shortName: '2-Gen', category: '3x3 Training', cubeSize: 3, previewKind: 'cube' },
  { id: '333_3gen', name: '3x3 3-Gen <R, U, F>', shortName: '3-Gen', category: '3x3 Training', cubeSize: 3, previewKind: 'cube' },
  { id: '333_mu', name: '3x3 Roux LSE <M, U>', shortName: 'MU-Gen', category: '3x3 Training', cubeSize: 3, previewKind: 'cube' },
  { id: '333_ll', name: '3x3 Last Layer', shortName: 'LL', category: '3x3 Training', cubeSize: 3, previewKind: 'cube' },
  { id: '333_f2l', name: '3x3 Cross Solved (F2L+LL)', shortName: 'F2L', category: '3x3 Training', cubeSize: 3, previewKind: 'cube' },
];

export function getPuzzleMeta(puzzle: PuzzleType): PuzzleMeta {
  return PUZZLES.find((p) => p.id === puzzle) ?? PUZZLES[0];
}

function randInt(max: number): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function pick<T>(arr: readonly T[]): T {
  return arr[randInt(arr.length)];
}

const MODS = ['', "'", '2'] as const;

interface AxisMove {
  base: string;
  axis: number; // 0: U/D, 1: R/L, 2: F/B
}

function generateAxisScramble(moves: AxisMove[], length: number): string {
  const result: string[] = [];
  let lastAxis = -1;
  const usedOnAxis = new Set<string>();

  while (result.length < length) {
    const candidate = pick(moves);
    if (candidate.axis === lastAxis) {
      if (usedOnAxis.has(candidate.base)) continue;
      // Avoid repeating same-axis move more than twice
      if (usedOnAxis.size >= 2) continue;
      usedOnAxis.add(candidate.base);
    } else {
      lastAxis = candidate.axis;
      usedOnAxis.clear();
      usedOnAxis.add(candidate.base);
    }
    result.push(candidate.base + pick(MODS));
  }
  return result.join(' ');
}

function generate333(length = 21): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'D', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'L', axis: 1 },
    { base: 'F', axis: 2 },
    { base: 'B', axis: 2 },
  ];
  return generateAxisScramble(moves, length);
}

function generate222(): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'F', axis: 2 },
  ];
  return generateAxisScramble(moves, 10 + randInt(2));
}

function generate444(): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'D', axis: 0 },
    { base: 'Uw', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'L', axis: 1 },
    { base: 'Rw', axis: 1 },
    { base: 'F', axis: 2 },
    { base: 'B', axis: 2 },
    { base: 'Fw', axis: 2 },
  ];
  return generateAxisScramble(moves, 42);
}

function generate555(): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'D', axis: 0 },
    { base: 'Uw', axis: 0 },
    { base: 'Dw', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'L', axis: 1 },
    { base: 'Rw', axis: 1 },
    { base: 'Lw', axis: 1 },
    { base: 'F', axis: 2 },
    { base: 'B', axis: 2 },
    { base: 'Fw', axis: 2 },
    { base: 'Bw', axis: 2 },
  ];
  return generateAxisScramble(moves, 60);
}

function generate666(): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'D', axis: 0 },
    { base: 'Uw', axis: 0 },
    { base: 'Dw', axis: 0 },
    { base: '3Uw', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'L', axis: 1 },
    { base: 'Rw', axis: 1 },
    { base: 'Lw', axis: 1 },
    { base: '3Rw', axis: 1 },
    { base: 'F', axis: 2 },
    { base: 'B', axis: 2 },
    { base: 'Fw', axis: 2 },
    { base: 'Bw', axis: 2 },
    { base: '3Fw', axis: 2 },
  ];
  return generateAxisScramble(moves, 80);
}

function generate777(): string {
  const moves: AxisMove[] = [
    { base: 'U', axis: 0 },
    { base: 'D', axis: 0 },
    { base: 'Uw', axis: 0 },
    { base: 'Dw', axis: 0 },
    { base: '3Uw', axis: 0 },
    { base: '3Dw', axis: 0 },
    { base: 'R', axis: 1 },
    { base: 'L', axis: 1 },
    { base: 'Rw', axis: 1 },
    { base: 'Lw', axis: 1 },
    { base: '3Rw', axis: 1 },
    { base: '3Lw', axis: 1 },
    { base: 'F', axis: 2 },
    { base: 'B', axis: 2 },
    { base: 'Fw', axis: 2 },
    { base: 'Bw', axis: 2 },
    { base: '3Fw', axis: 2 },
    { base: '3Bw', axis: 2 },
  ];
  return generateAxisScramble(moves, 100);
}

function generate333BLD(): string {
  const base = generate333(20);
  const wide1 = pick(['', 'Rw', "Rw'", 'Rw2', 'Fw', "Fw'"]);
  const wide2 = pick(['', 'Uw', "Uw'", 'Uw2']);
  return [base, wide1, wide2].filter(Boolean).join(' ');
}

function generatePyraminx(): string {
  const faces = ['U', 'L', 'R', 'B'] as const;
  const mods = ['', "'"] as const;
  const moves: string[] = [];
  let last = '';
  const len = 10 + randInt(2);
  while (moves.length < len) {
    const f = pick(faces);
    if (f === last) continue;
    last = f;
    moves.push(f + pick(mods));
  }
  // WCA tips: u l r b (each randomly omitted, clockwise, or counter-clockwise)
  const tips = ['l', 'r', 'b', 'u'] as const;
  for (const tip of tips) {
    const r = randInt(3);
    if (r === 1) moves.push(tip);
    else if (r === 2) moves.push(`${tip}'`);
  }
  return moves.join(' ');
}

function generateMegaminx(): string {
  // Official WCA Pochmann notation: 7 lines of 10 R/D moves + U/U'
  const lines: string[] = [];
  for (let row = 0; row < 7; row++) {
    const tokens: string[] = [];
    for (let i = 0; i < 5; i++) {
      tokens.push(randInt(2) === 0 ? 'R++' : 'R--');
      tokens.push(randInt(2) === 0 ? 'D++' : 'D--');
    }
    tokens.push(randInt(2) === 0 ? 'U' : "U'");
    lines.push(tokens.join(' '));
  }
  return lines.join('\n');
}

function generateSkewb(): string {
  const faces = ['U', 'L', 'R', 'B'] as const;
  const mods = ['', "'"] as const;
  const moves: string[] = [];
  let last = '';
  const len = 9 + randInt(2);
  while (moves.length < len) {
    const f = pick(faces);
    if (f === last) continue;
    last = f;
    moves.push(f + pick(mods));
  }
  return moves.join(' ');
}

/**
 * Valid physical Square-1 scramble generator.
 * Tracks 12-unit top and bottom layers (1 = edge 30deg, 2 = corner 60deg)
 * so every slice `/` is guaranteed physically aligned!
 */
function generateSquare1(): string {
  // Solved top/bottom layers: alternating corner (2) and edge (1)
  // Represented as boundary array of length 12 where true = piece boundary exists at clock position i
  // Initial boundaries for solved Sq-1:
  // Top: corners occupy 2 units, edges 1 unit; aligned at 0 and 6 for slicing.
  let top = [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1];
  let bot = [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1];

  const rotate = (arr: number[], amt: number): number[] => {
    // Positive amt = clockwise shift
    const n = 12;
    const k = ((amt % n) + n) % n;
    const res = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      res[(i + k) % n] = arr[i];
    }
    return res;
  };

  const canSlice = (arr: number[]): boolean => arr[0] === 1 && arr[6] === 1;

  const validTurns = (arr: number[]): number[] => {
    const turns: number[] = [];
    for (let d = -5; d <= 6; d++) {
      const rotated = rotate(arr, d);
      if (canSlice(rotated)) turns.push(d);
    }
    return turns;
  };

  const moves: string[] = [];
  const targetSlices = 12 + randInt(3);

  for (let i = 0; i < targetSlices; i++) {
    const tOpts = validTurns(top);
    const bOpts = validTurns(bot);

    let u = 0;
    let d = 0;
    for (let tries = 0; tries < 20; tries++) {
      u = pick(tOpts);
      d = pick(bOpts);
      if (u !== 0 || d !== 0) break;
    }

    top = rotate(top, u);
    bot = rotate(bot, d);
    moves.push(`(${u},${d})`);

    // Apply slice: swap right half [0..5] of top with right half [0..5] of bottom (reversed)
    const nextTop = [...top];
    const nextBot = [...bot];
    for (let k = 0; k < 6; k++) {
      nextTop[k] = bot[k];
      nextBot[k] = top[k];
    }
    top = nextTop;
    bot = nextBot;
  }

  return moves.join(' / ') + (randInt(2) === 0 ? ' /' : '');
}

function generateClock(): string {
  const fmt = () => {
    const n = randInt(12) - 5; // -5..6
    return n >= 0 ? `${n}+` : `${Math.abs(n)}-`;
  };
  const front = [
    `UR${fmt()}`,
    `DR${fmt()}`,
    `DL${fmt()}`,
    `UL${fmt()}`,
    `U${fmt()}`,
    `R${fmt()}`,
    `D${fmt()}`,
    `L${fmt()}`,
    `ALL${fmt()}`,
  ];
  const back = [
    `U${fmt()}`,
    `R${fmt()}`,
    `D${fmt()}`,
    `L${fmt()}`,
    `ALL${fmt()}`,
  ];
  return `${front.join(' ')} y2 ${back.join(' ')}`;
}

// Last-layer preserving building blocks for LL practice
const LL_SEQS = [
  "R U R' U R U2 R'",
  "R U2 R' U' R U' R'",
  "F R U R' U' F'",
  "F U R U' R' F'",
  "R U R' U' R' F R2 U' R' U' R U R' F'",
  "R' U R' U' R' U' R' U R U R2",
  "R U' R U R U R U' R' U' R2",
  "R' U2 R U2 R' F R U R' U' R' F' R2",
  "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  "M2 U M2 U2 M2 U M2",
  "M2 U M2 U M' U2 M2 U2 M'",
  "R U R' F' R U R' U' R' F R2 U' R'",
];

function generateLL(): string {
  const parts: string[] = [];
  const count = 2 + randInt(2);
  for (let i = 0; i < count; i++) {
    const auf = pick(['', 'U', "U'", 'U2']);
    if (auf) parts.push(auf);
    parts.push(pick(LL_SEQS));
  }
  const endAuf = pick(['', 'U', "U'", 'U2']);
  if (endAuf) parts.push(endAuf);
  return simplifyMoveList(parts.join(' ').split(/\s+/)).join(' ');
}

// Cross-preserving triggers for F2L practice
const F2L_TRIGGERS = [
  "R U R'",
  "R U' R'",
  "R U2 R'",
  "L' U' L",
  "L' U L",
  "L' U2 L",
  "F' U' F",
  "F' U F",
  "F U F'",
  "B' U' B",
  "B U B'",
  "R' U' R",
  "R' U R",
  "L U L'",
  "L U' L'",
];

function generateF2L(): string {
  const tokens: string[] = [];
  for (let i = 0; i < 6; i++) {
    tokens.push(...pick(F2L_TRIGGERS).split(' '));
    const u = pick(['U', "U'", 'U2']);
    tokens.push(u);
  }
  return simplifyMoveList(tokens).join(' ');
}

function simplifyMoveList(tokens: string[]): string[] {
  const out: string[] = [];
  const parse = (tok: string) => {
    if (tok.endsWith("'")) return { base: tok.slice(0, -1), q: 3 };
    if (tok.endsWith('2')) return { base: tok.slice(0, -1), q: 2 };
    return { base: tok, q: 1 };
  };
  const fmt = (base: string, q: number) => {
    const m = ((q % 4) + 4) % 4;
    if (m === 0) return '';
    if (m === 1) return base;
    if (m === 2) return `${base}2`;
    return `${base}'`;
  };

  for (const tok of tokens) {
    if (!tok) continue;
    if (out.length === 0) {
      out.push(tok);
      continue;
    }
    const prev = parse(out[out.length - 1]);
    const curr = parse(tok);
    if (prev.base === curr.base) {
      const merged = fmt(prev.base, prev.q + curr.q);
      out.pop();
      if (merged) out.push(merged);
    } else {
      out.push(tok);
    }
  }
  return out;
}

export function generateScramble(puzzle: PuzzleType): string {
  switch (puzzle) {
    case '222':
      return generate222();
    case '333':
    case '333oh':
      return generate333(21);
    case '333bld':
      return generate333BLD();
    case '444':
      return generate444();
    case '555':
      return generate555();
    case '666':
      return generate666();
    case '777':
      return generate777();
    case 'pyram':
      return generatePyraminx();
    case 'minx':
      return generateMegaminx();
    case 'skewb':
      return generateSkewb();
    case 'sq1':
      return generateSquare1();
    case 'clock':
      return generateClock();
    case '333_2gen':
      return generateAxisScramble(
        [
          { base: 'R', axis: 1 },
          { base: 'U', axis: 0 },
        ],
        20
      );
    case '333_3gen':
      return generateAxisScramble(
        [
          { base: 'R', axis: 1 },
          { base: 'U', axis: 0 },
          { base: 'F', axis: 2 },
        ],
        20
      );
    case '333_mu':
      return generateAxisScramble(
        [
          { base: 'M', axis: 1 },
          { base: 'U', axis: 0 },
        ],
        18
      );
    case '333_ll':
      return generateLL();
    case '333_f2l':
      return generateF2L();
    default:
      return generate333(21);
  }
}
