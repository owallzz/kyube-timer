// Optimal 3x3 Cross Solver (White D-cross & Yellow U-cross)
// Uses exact 4-edge coordinate state tracking with fast IDA* + pruning tables (solves any 3x3 cross in <= 8 HTM in a few milliseconds!)

// 12 edges indexed 0..11:
// 0: UF, 1: UR, 2: UB, 3: UL
// 4: DF, 5: DR, 6: DB, 7: DL
// 8: FR, 9: BR, 10: BL, 11: FL
//
// Orientation (0 = good/oriented wrt U/D, 1 = flipped):
// Standard convention: U, D, R, L moves preserve edge orientation; F and B quarter-turns flip the 4 edges on that face!

const MOVE_NAMES = [
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2',
] as const;

// Face index for each move (0=U, 1=D, 2=R, 3=L, 4=F, 5=B)
const MOVE_FACE = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];
// Axis for each face (0=U/D, 1=R/L, 2=F/B)
const FACE_AXIS = [0, 0, 1, 1, 2, 2];

// Single-edge transition table: EDGE_MOVE[moveIdx][edgeState] -> nextEdgeState
// where edgeState = pos * 2 + ori (0..23)
const EDGE_MOVE: Uint8Array[] = [];

function buildEdgeMoveTable() {
  if (EDGE_MOVE.length > 0) return;

  // Quarter-turn CW cycles for each face: [a, b, c, d] means a -> b -> c -> d -> a
  // Checked against standard WCA moves:
  // U CW: UF(0) -> UL(3) -> UB(2) -> UR(1) -> UF(0)
  // D CW: DF(4) -> DR(5) -> DB(6) -> DL(7) -> DF(4)
  // R CW: UR(1) -> BR(9) -> DR(5) -> FR(8) -> UR(1)
  // L CW: UL(3) -> FL(11) -> DL(7) -> BL(10) -> UL(3)
  // F CW: UF(0) -> FR(8) -> DF(4) -> FL(11) -> UF(0) (flips orientation)
  // B CW: UB(2) -> BL(10) -> DB(6) -> BR(9) -> UB(2) (flips orientation)
  const cycles: { edges: [number, number, number, number]; flip: boolean }[] = [
    { edges: [0, 3, 2, 1], flip: false }, // U
    { edges: [4, 5, 6, 7], flip: false }, // D
    { edges: [1, 9, 5, 8], flip: false }, // R
    { edges: [3, 11, 7, 10], flip: false }, // L
    { edges: [0, 8, 4, 11], flip: true }, // F
    { edges: [2, 10, 6, 9], flip: true }, // B
  ];

  const applyCW = (cycle: [number, number, number, number], flip: boolean, state: number): number => {
    const pos = state >> 1;
    const ori = state & 1;
    const idx = cycle.indexOf(pos);
    if (idx === -1) return state;
    const nextPos = cycle[(idx + 1) % 4];
    const nextOri = flip ? ori ^ 1 : ori;
    return (nextPos << 1) | nextOri;
  };

  for (let f = 0; f < 6; f++) {
    const { edges, flip } = cycles[f];
    const cw = new Uint8Array(24);
    const ccw = new Uint8Array(24);
    const dbl = new Uint8Array(24);

    for (let s = 0; s < 24; s++) {
      const s1 = applyCW(edges, flip, s);
      const s2 = applyCW(edges, flip, s1);
      const s3 = applyCW(edges, flip, s2);
      cw[s] = s1;
      dbl[s] = s2;
      ccw[s] = s3;
    }
    EDGE_MOVE.push(cw, ccw, dbl);
  }
}

// 2-edge pair pruning tables for D-cross (edges 4,5,6,7) and U-cross (edges 0,1,2,3)
// State space for 2 edges = 24 * 24 = 576 states -> builds in < 0.3ms!
let dPair1Prune: Uint8Array | null = null; // edges 4, 5
let dPair2Prune: Uint8Array | null = null; // edges 6, 7
let uPair1Prune: Uint8Array | null = null; // edges 0, 1
let uPair2Prune: Uint8Array | null = null; // edges 2, 3

function buildPairPruneTable(goalA: number, goalB: number): Uint8Array {
  const dist = new Uint8Array(576);
  dist.fill(255);
  const start = goalA * 24 + goalB;
  dist[start] = 0;
  const queue = new Int32Array(576);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;

  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    const a = Math.floor(cur / 24);
    const b = cur % 24;
    for (let m = 0; m < 18; m++) {
      const table = EDGE_MOVE[m];
      const na = table[a];
      const nb = table[b];
      const next = na * 24 + nb;
      if (dist[next] === 255) {
        dist[next] = d + 1;
        queue[tail++] = next;
      }
    }
  }
  return dist;
}

function ensureTables() {
  buildEdgeMoveTable();
  if (!dPair1Prune) {
    dPair1Prune = buildPairPruneTable(4 * 2, 5 * 2);
    dPair2Prune = buildPairPruneTable(6 * 2, 7 * 2);
    uPair1Prune = buildPairPruneTable(0 * 2, 1 * 2);
    uPair2Prune = buildPairPruneTable(2 * 2, 3 * 2);
  }
}

function parseScrambleToMoves(scramble: string): number[] {
  const tokens = scramble.split(/\s+/).filter(Boolean);
  const moves: number[] = [];
  for (const tok of tokens) {
    const idx = MOVE_NAMES.indexOf(tok as (typeof MOVE_NAMES)[number]);
    if (idx !== -1) moves.push(idx);
  }
  return moves;
}

function solveFourEdges(
  initial: [number, number, number, number],
  goal: [number, number, number, number],
  prune1: Uint8Array,
  prune2: Uint8Array,
  maxDepth = 8
): string[] | null {
  const [g0, g1, g2, g3] = goal;
  const path: number[] = [];

  const dfs = (
    e0: number,
    e1: number,
    e2: number,
    e3: number,
    depth: number,
    lastFace: number,
    secondLastFace: number
  ): boolean => {
    const h1 = prune1[e0 * 24 + e1];
    const h2 = prune2[e2 * 24 + e3];
    const h = h1 > h2 ? h1 : h2;
    if (h > depth) return false;
    if (depth === 0) {
      return e0 === g0 && e1 === g1 && e2 === g2 && e3 === g3;
    }

    for (let m = 0; m < 18; m++) {
      const f = MOVE_FACE[m];
      if (f === lastFace) continue;
      // Canonical ordering for commutative opposite faces (e.g. allow U then D, forbid D then U)
      if (lastFace !== -1 && FACE_AXIS[f] === FACE_AXIS[lastFace]) {
        if (f < lastFace) continue;
        if (secondLastFace === f) continue;
      }

      const tbl = EDGE_MOVE[m];
      const n0 = tbl[e0];
      const n1 = tbl[e1];
      const n2 = tbl[e2];
      const n3 = tbl[e3];
      path.push(m);
      if (dfs(n0, n1, n2, n3, depth - 1, f, lastFace)) {
        return true;
      }
      path.pop();
    }
    return false;
  };

  for (let d = 0; d <= maxDepth; d++) {
    path.length = 0;
    if (dfs(initial[0], initial[1], initial[2], initial[3], d, -1, -1)) {
      return path.map((m) => MOVE_NAMES[m]);
    }
  }
  return null;
}

export interface CrossSolution {
  face: 'White (U)' | 'Yellow (D)' | 'Green (F)' | 'Blue (B)' | 'Red (R)' | 'Orange (L)';
  colorHex: string;
  /** Inspection rotation to hold this cross on D (bottom) */
  rotation: string;
  /** Optimal move sequence (in the rotated orientation if rotation is non-empty, or direct U/D) */
  moves: string[];
  moveCount: number;
}

// Face-mapping tables for whole-cube rotations applied to a scramble so any color moves to D (bottom):
// When we rotate the cube by `rot` BEFORE solving, a move `M` in the original scramble becomes `rot(M)` in the rotated frame.
const FACE_REMAP: Record<string, Record<string, string>> = {
  // Yellow (D) -> already on D
  '': { U: 'U', D: 'D', R: 'R', L: 'L', F: 'F', B: 'B' },
  // White (U) -> z2 puts U on D (R<->L, U<->D, F->F, B->B)
  z2: { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' },
  // Green (F) -> x' puts F on D (F->D, D->B, B->U, U->F, R->R, L->L)
  "x'": { U: 'F', F: 'D', D: 'B', B: 'U', R: 'R', L: 'L' },
  // Blue (B) -> x puts B on D (B->D, D->F, F->U, U->B, R->R, L->L)
  x: { U: 'B', B: 'D', D: 'F', F: 'U', R: 'R', L: 'L' },
  // Red (R) -> z puts R on D (R->D, D->L, L->U, U->R, F->F, B->B)
  z: { U: 'R', R: 'D', D: 'L', L: 'U', F: 'F', B: 'B' },
  // Orange (L) -> z' puts L on D (L->D, D->R, R->U, U->L, F->F, B->B)
  "z'": { U: 'L', L: 'D', D: 'R', R: 'U', F: 'F', B: 'B' },
};

function remapScramble(scramble: string, rot: string): string {
  const map = FACE_REMAP[rot];
  if (!map || rot === '') return scramble;
  return scramble
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const f = tok[0];
      const mapped = map[f];
      return mapped ? mapped + tok.slice(1) : tok;
    })
    .join(' ');
}

function solveDCrossForScramble(scramble: string): string[] | null {
  ensureTables();
  const scrMoves = parseScrambleToMoves(scramble);
  let d0 = 4 * 2;
  let d1 = 5 * 2;
  let d2 = 6 * 2;
  let d3 = 7 * 2;

  for (const m of scrMoves) {
    const tbl = EDGE_MOVE[m];
    d0 = tbl[d0];
    d1 = tbl[d1];
    d2 = tbl[d2];
    d3 = tbl[d3];
  }

  return solveFourEdges([d0, d1, d2, d3], [8, 10, 12, 14], dPair1Prune!, dPair2Prune!, 8);
}

/**
 * Computes exact optimal 3x3 Cross solutions for White (U) and Yellow (D) in WCA orientation.
 */
export function solveOptimalCross(scramble: string): {
  whiteCross: CrossSolution | null;
  yellowCross: CrossSolution | null;
} {
  ensureTables();
  const scrMoves = parseScrambleToMoves(scramble);

  let d0 = 4 * 2;
  let d1 = 5 * 2;
  let d2 = 6 * 2;
  let d3 = 7 * 2;

  let u0 = 0 * 2;
  let u1 = 1 * 2;
  let u2 = 2 * 2;
  let u3 = 3 * 2;

  for (const m of scrMoves) {
    const tbl = EDGE_MOVE[m];
    d0 = tbl[d0];
    d1 = tbl[d1];
    d2 = tbl[d2];
    d3 = tbl[d3];

    u0 = tbl[u0];
    u1 = tbl[u1];
    u2 = tbl[u2];
    u3 = tbl[u3];
  }

  const yellowMoves = solveFourEdges([d0, d1, d2, d3], [8, 10, 12, 14], dPair1Prune!, dPair2Prune!, 8);
  const whiteMoves = solveFourEdges([u0, u1, u2, u3], [0, 2, 4, 6], uPair1Prune!, uPair2Prune!, 8);

  return {
    whiteCross: whiteMoves
      ? { face: 'White (U)', colorHex: '#f8fafc', rotation: '', moves: whiteMoves, moveCount: whiteMoves.length }
      : null,
    yellowCross: yellowMoves
      ? { face: 'Yellow (D)', colorHex: '#ffd60a', rotation: '', moves: yellowMoves, moveCount: yellowMoves.length }
      : null,
  };
}

/**
 * Full 6-Face Color-Neutral Optimal Cross Solver!
 * Returns all 6 cross solutions sorted by move count (shortest first), each with its exact inspection rotation so the cross is held on D (bottom)!
 */
export function solveColorNeutralCross(scramble: string): CrossSolution[] {
  const configs: {
    face: CrossSolution['face'];
    colorHex: string;
    rotation: string;
  }[] = [
    { face: 'White (U)', colorHex: '#f8fafc', rotation: 'z2' },
    { face: 'Yellow (D)', colorHex: '#ffd60a', rotation: '' },
    { face: 'Green (F)', colorHex: '#16c964', rotation: "x'" },
    { face: 'Blue (B)', colorHex: '#2575fc', rotation: 'x' },
    { face: 'Red (R)', colorHex: '#ef3e4a', rotation: 'z' },
    { face: 'Orange (L)', colorHex: '#ff7a18', rotation: "z'" },
  ];

  const results: CrossSolution[] = [];
  for (const cfg of configs) {
    const mappedScr = remapScramble(scramble, cfg.rotation);
    const moves = solveDCrossForScramble(mappedScr);
    if (moves) {
      results.push({
        face: cfg.face,
        colorHex: cfg.colorHex,
        rotation: cfg.rotation,
        moves,
        moveCount: moves.length,
      });
    }
  }

  results.sort((a, b) => a.moveCount - b.moveCount);
  return results;
}
