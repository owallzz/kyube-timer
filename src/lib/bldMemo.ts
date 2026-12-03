// 3x3 Blindfolded (3BLD) Speffz Letter Scheme Memo Analyzer
// Computes exact Edge (UF buffer) & Corner (UFR buffer) memo letter pairs, parity, twisted corners & flipped edges!

import { simulateCubeScramble, type FaceId } from './cubeState';

export interface BldMemoResult {
  edgeLetters: string[];
  cornerLetters: string[];
  edgePairs: string[];
  cornerPairs: string[];
  hasParity: boolean;
  flippedEdgesCount: number;
  twistedCornersCount: number;
}

// Speffz 24-letter sticker positions for EDGES (each sticker defined by [faceId, row, col])
// Letter A..X in exact official Speffz order:
// U: A=UB, B=UR, C=UF, D=UL
// L: E=LU, F=LF, G=LD, H=LB
// F: I=FU, J=FR, K=FD, L=FL
// R: M=RU, N=RB, O=RD, P=RF
// B: Q=BU, R=BL, S=BD, T=BR
// D: U=DF, V=DR, W=DB, X=DL
const EDGE_SPEFFZ: { letter: string; pos: [FaceId, number, number]; opp: [FaceId, number, number]; piece: number }[] = [
  // U face
  { letter: 'A', pos: [0, 0, 1], opp: [5, 0, 1], piece: 0 }, // UB
  { letter: 'B', pos: [0, 1, 2], opp: [1, 0, 1], piece: 1 }, // UR
  { letter: 'C', pos: [0, 2, 1], opp: [2, 0, 1], piece: 2 }, // UF (buffer)
  { letter: 'D', pos: [0, 1, 0], opp: [4, 0, 1], piece: 3 }, // UL
  // L face
  { letter: 'E', pos: [4, 0, 1], opp: [0, 1, 0], piece: 3 }, // LU
  { letter: 'F', pos: [4, 1, 2], opp: [2, 1, 0], piece: 4 }, // LF
  { letter: 'G', pos: [4, 2, 1], opp: [3, 1, 0], piece: 5 }, // LD
  { letter: 'H', pos: [4, 1, 0], opp: [5, 1, 2], piece: 6 }, // LB
  // F face
  { letter: 'I', pos: [2, 0, 1], opp: [0, 2, 1], piece: 2 }, // FU (buffer)
  { letter: 'J', pos: [2, 1, 2], opp: [1, 1, 0], piece: 7 }, // FR
  { letter: 'K', pos: [2, 2, 1], opp: [3, 0, 1], piece: 8 }, // FD
  { letter: 'L', pos: [2, 1, 0], opp: [4, 1, 2], piece: 4 }, // FL
  // R face
  { letter: 'M', pos: [1, 0, 1], opp: [0, 1, 2], piece: 1 }, // RU
  { letter: 'N', pos: [1, 1, 2], opp: [5, 1, 0], piece: 9 }, // RB
  { letter: 'O', pos: [1, 2, 1], opp: [3, 1, 2], piece: 10 }, // RD
  { letter: 'P', pos: [1, 1, 0], opp: [2, 1, 2], piece: 7 }, // RF
  // B face
  { letter: 'Q', pos: [5, 0, 1], opp: [0, 0, 1], piece: 0 }, // BU
  { letter: 'R', pos: [5, 1, 2], opp: [4, 1, 0], piece: 6 }, // BL
  { letter: 'S', pos: [5, 2, 1], opp: [3, 2, 1], piece: 11 }, // BD
  { letter: 'T', pos: [5, 1, 0], opp: [1, 1, 2], piece: 9 }, // BR
  // D face
  { letter: 'U', pos: [3, 0, 1], opp: [2, 2, 1], piece: 8 }, // DF
  { letter: 'V', pos: [3, 1, 2], opp: [1, 2, 1], piece: 10 }, // DR
  { letter: 'W', pos: [3, 2, 1], opp: [5, 2, 1], piece: 11 }, // DB
  { letter: 'X', pos: [3, 1, 0], opp: [4, 2, 1], piece: 5 }, // DL
];

// Speffz 24-letter sticker positions for CORNERS (each sticker defined by [faceId, row, col] + CW & CCW neighbor stickers)
// U: A=UBL, B=UBR, C=UFR (buffer), D=UFL
const CORNER_SPEFFZ: {
  letter: string;
  pos: [FaceId, number, number];
  cw: [FaceId, number, number];
  ccw: [FaceId, number, number];
  piece: number;
}[] = [
  // U face
  { letter: 'A', pos: [0, 0, 0], cw: [5, 0, 2], ccw: [4, 0, 0], piece: 0 }, // UBL
  { letter: 'B', pos: [0, 0, 2], cw: [1, 0, 2], ccw: [5, 0, 0], piece: 1 }, // UBR
  { letter: 'C', pos: [0, 2, 2], cw: [2, 0, 2], ccw: [1, 0, 0], piece: 2 }, // UFR (buffer)
  { letter: 'D', pos: [0, 2, 0], cw: [4, 0, 2], ccw: [2, 0, 0], piece: 3 }, // UFL
  // L face
  { letter: 'E', pos: [4, 0, 0], cw: [0, 0, 0], ccw: [5, 0, 2], piece: 0 }, // LBU
  { letter: 'F', pos: [4, 0, 2], cw: [2, 0, 0], ccw: [0, 2, 0], piece: 3 }, // LUF
  { letter: 'G', pos: [4, 2, 2], cw: [3, 0, 0], ccw: [2, 2, 0], piece: 4 }, // LFD
  { letter: 'H', pos: [4, 2, 0], cw: [5, 2, 2], ccw: [3, 2, 0], piece: 5 }, // LDB
  // F face
  { letter: 'I', pos: [2, 0, 0], cw: [0, 2, 0], ccw: [4, 0, 2], piece: 3 }, // FLU
  { letter: 'J', pos: [2, 0, 2], cw: [1, 0, 0], ccw: [0, 2, 2], piece: 2 }, // FUR (buffer)
  { letter: 'K', pos: [2, 2, 2], cw: [3, 0, 2], ccw: [1, 2, 0], piece: 6 }, // FRD
  { letter: 'L', pos: [2, 2, 0], cw: [4, 2, 2], ccw: [3, 0, 0], piece: 4 }, // FDL
  // R face
  { letter: 'M', pos: [1, 0, 0], cw: [0, 2, 2], ccw: [2, 0, 2], piece: 2 }, // RFU (buffer)
  { letter: 'N', pos: [1, 0, 2], cw: [5, 0, 0], ccw: [0, 0, 2], piece: 1 }, // RUB
  { letter: 'O', pos: [1, 2, 2], cw: [3, 2, 2], ccw: [5, 2, 0], piece: 7 }, // RBD
  { letter: 'P', pos: [1, 2, 0], cw: [2, 2, 2], ccw: [3, 0, 2], piece: 6 }, // RDF
  // B face
  { letter: 'Q', pos: [5, 0, 0], cw: [0, 0, 2], ccw: [1, 0, 2], piece: 1 }, // BRU
  { letter: 'R', pos: [5, 0, 2], cw: [4, 0, 0], ccw: [0, 0, 0], piece: 0 }, // BUL
  { letter: 'S', pos: [5, 2, 2], cw: [3, 2, 0], ccw: [4, 2, 0], piece: 5 }, // BLD
  { letter: 'T', pos: [5, 2, 0], cw: [1, 2, 2], ccw: [3, 2, 2], piece: 7 }, // BDR
  // D face
  { letter: 'U', pos: [3, 0, 0], cw: [2, 2, 0], ccw: [4, 2, 2], piece: 4 }, // DFL
  { letter: 'V', pos: [3, 0, 2], cw: [1, 2, 0], ccw: [2, 2, 2], piece: 6 }, // DFR
  { letter: 'W', pos: [3, 2, 2], cw: [5, 2, 0], ccw: [1, 2, 2], piece: 7 }, // DBR
  { letter: 'X', pos: [3, 2, 0], cw: [4, 2, 0], ccw: [5, 2, 2], piece: 5 }, // DBL
];

function chunkPairs(letters: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < letters.length; i += 2) {
    out.push(letters.slice(i, i + 2).join(''));
  }
  return out;
}

/**
 * Computes 3BLD Speffz Memo (UF edge buffer, UFR corner buffer) for any 3x3 scramble.
 */
export function computeBldMemo(scramble: string): BldMemoResult {
  const state = simulateCubeScramble(3, scramble);
  const F = state.faces;

  // Map each face's center color -> canonical FaceId (handles wide moves like Rw/Uw in BLD scrambles!)
  const colorToCenterFace = new Map<FaceId, FaceId>();
  for (let f = 0; f < 6; f++) {
    colorToCenterFace.set(F[f][1][1], f as FaceId);
  }
  const getHomeFace = (pos: [FaceId, number, number]): FaceId =>
    colorToCenterFace.get(F[pos[0]][pos[1]][pos[2]]) ?? pos[0];

  // Lookup table: "faceA,faceB" -> Speffz edge entry
  const edgeTargetMap = new Map<string, (typeof EDGE_SPEFFZ)[number]>();
  for (const e of EDGE_SPEFFZ) {
    edgeTargetMap.set(`${e.pos[0]},${e.opp[0]}`, e);
  }

  // Trace Edges (buffer = piece 2, sticker 'C' at UF)
  const visitedEdgePieces = new Set<number>([2]);
  const edgeLetters: string[] = [];
  let flippedEdgesCount = 0;

  const isEdgeSolved = (piece: number): boolean => {
    const entry = EDGE_SPEFFZ.find((e) => e.piece === piece)!;
    return getHomeFace(entry.pos) === entry.pos[0] && getHomeFace(entry.opp) === entry.opp[0];
  };

  const isEdgeFlippedInPlace = (piece: number): boolean => {
    const entry = EDGE_SPEFFZ.find((e) => e.piece === piece)!;
    return getHomeFace(entry.pos) === entry.opp[0] && getHomeFace(entry.opp) === entry.pos[0];
  };

  // Mark solved or flipped-in-place non-buffer edges first
  for (let p = 0; p < 12; p++) {
    if (p === 2) continue;
    if (isEdgeSolved(p)) visitedEdgePieces.add(p);
    else if (isEdgeFlippedInPlace(p)) {
      flippedEdgesCount++;
      visitedEdgePieces.add(p);
    }
  }

  const traceEdgeCycle = (startSticker: (typeof EDGE_SPEFFZ)[number], isBuffer: boolean) => {
    let cur = startSticker;
    if (!isBuffer) {
      edgeLetters.push(cur.letter);
      visitedEdgePieces.add(cur.piece);
    }
    for (let guard = 0; guard < 24; guard++) {
      const target = edgeTargetMap.get(`${getHomeFace(cur.pos)},${getHomeFace(cur.opp)}`);
      if (!target) break;
      if (isBuffer && target.piece === 2) break;
      if (!isBuffer && target.piece === startSticker.piece) {
        edgeLetters.push(target.letter);
        break;
      }
      edgeLetters.push(target.letter);
      visitedEdgePieces.add(target.piece);
      cur = target;
    }
  };

  // Trace from buffer UF ('C')
  const ufBuf = EDGE_SPEFFZ.find((e) => e.letter === 'C')!;
  if (!isEdgeSolved(2) && !isEdgeFlippedInPlace(2)) {
    traceEdgeCycle(ufBuf, true);
  }
  // Cycle breaks
  for (const e of EDGE_SPEFFZ) {
    if (!visitedEdgePieces.has(e.piece)) {
      traceEdgeCycle(e, false);
    }
  }

  // Lookup table: "faceA,faceB,faceC" (unordered pair for neighbors) -> Speffz corner entry
  const cornerTargetMap = new Map<string, (typeof CORNER_SPEFFZ)[number]>();
  for (const c of CORNER_SPEFFZ) {
    const k1 = `${c.pos[0]},${c.cw[0]},${c.ccw[0]}`;
    const k2 = `${c.pos[0]},${c.ccw[0]},${c.cw[0]}`;
    cornerTargetMap.set(k1, c);
    cornerTargetMap.set(k2, c);
  }

  // Trace Corners (buffer = piece 2, sticker 'C' at UFR)
  const visitedCornerPieces = new Set<number>([2]);
  const cornerLetters: string[] = [];
  let twistedCornersCount = 0;

  const getCornerTarget = (c: (typeof CORNER_SPEFFZ)[number]) =>
    cornerTargetMap.get(`${getHomeFace(c.pos)},${getHomeFace(c.cw)},${getHomeFace(c.ccw)}`);

  const isCornerSolved = (piece: number): boolean => {
    const entry = CORNER_SPEFFZ.find((c) => c.piece === piece)!;
    return getCornerTarget(entry)?.letter === entry.letter;
  };

  const isCornerTwistedInPlace = (piece: number): boolean => {
    const entry = CORNER_SPEFFZ.find((c) => c.piece === piece)!;
    const target = getCornerTarget(entry);
    return target !== undefined && target.piece === piece && target.letter !== entry.letter;
  };

  for (let p = 0; p < 8; p++) {
    if (p === 2) continue;
    if (isCornerSolved(p)) visitedCornerPieces.add(p);
    else if (isCornerTwistedInPlace(p)) {
      twistedCornersCount++;
      visitedCornerPieces.add(p);
    }
  }

  const traceCornerCycle = (startSticker: (typeof CORNER_SPEFFZ)[number], isBuffer: boolean) => {
    let cur = startSticker;
    if (!isBuffer) {
      cornerLetters.push(cur.letter);
      visitedCornerPieces.add(cur.piece);
    }
    for (let guard = 0; guard < 18; guard++) {
      const target = getCornerTarget(cur);
      if (!target) break;
      if (isBuffer && target.piece === 2) break;
      if (!isBuffer && target.piece === startSticker.piece) {
        cornerLetters.push(target.letter);
        break;
      }
      cornerLetters.push(target.letter);
      visitedCornerPieces.add(target.piece);
      cur = target;
    }
  };

  const ufrBuf = CORNER_SPEFFZ.find((c) => c.letter === 'C')!;
  if (!isCornerSolved(2) && !isCornerTwistedInPlace(2)) {
    traceCornerCycle(ufrBuf, true);
  }
  for (const c of CORNER_SPEFFZ) {
    if (!visitedCornerPieces.has(c.piece)) {
      traceCornerCycle(c, false);
    }
  }

  return {
    edgeLetters,
    cornerLetters,
    edgePairs: chunkPairs(edgeLetters),
    cornerPairs: chunkPairs(cornerLetters),
    hasParity: edgeLetters.length % 2 === 1,
    flippedEdgesCount,
    twistedCornersCount,
  };
}
