export interface AlgEntry {
  id: string;
  name: string;
  group: 'PLL' | 'OLL' | '2-Look OLL' | 'F2L Essentials';
  subGroup: string;
  alg: string;
  /** Exact setup moves (mathematical inverse of alg) */
  setup: string;
  notes?: string;
}

/** Mathematically inverts a standard Rubik's cube algorithm string */
export function invertAlgorithm(alg: string): string {
  const tokens = alg
    .replace(/[()]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  return tokens
    .reverse()
    .map((tok) => {
      if (tok.endsWith('2')) return tok;
      if (tok.endsWith("'")) return tok.slice(0, -1);
      return `${tok}'`;
    })
    .join(' ');
}

function makeAlg(
  id: string,
  name: string,
  group: AlgEntry['group'],
  subGroup: string,
  alg: string,
  notes?: string
): AlgEntry {
  return {
    id,
    name,
    group,
    subGroup,
    alg,
    setup: invertAlgorithm(alg),
    notes,
  };
}

export const CFOP_ALGORITHMS: AlgEntry[] = [
  // ===================== ALL 21 PLLs =====================
  makeAlg('pll-ua', 'Ua Perm', 'PLL', 'Edges Only', "R U' R U R U R U' R' U' R2", 'Bar on back, 3-edge CCW'),
  makeAlg('pll-ub', 'Ub Perm', 'PLL', 'Edges Only', "R2 U R U R' U' R' U' R' U R'", 'Bar on back, 3-edge CW'),
  makeAlg('pll-h', 'H Perm', 'PLL', 'Edges Only', 'M2 U M2 U2 M2 U M2', 'Opposite edge swaps'),
  makeAlg('pll-z', 'Z Perm', 'PLL', 'Edges Only', "M' U M2 U M2 U M' U2 M2", 'Adjacent edge swaps'),
  makeAlg('pll-aa', 'Aa Perm', 'PLL', 'Corners Only', "x R' U R' D2 R U' R' D2 R2 x'", 'Headlights back, block FL'),
  makeAlg('pll-ab', 'Ab Perm', 'PLL', 'Corners Only', "x R2 D2 R U R' D2 R U' R x'", 'Headlights left, block BL'),
  makeAlg('pll-e', 'E Perm', 'PLL', 'Corners Only', "x' R U' R' D R U R' D' R U R' D R U' R' D' x", 'No headlights, swap FL/BL & FR/BR'),
  makeAlg('pll-t', 'T Perm', 'PLL', 'Adjacent Swap', "R U R' U' R' F R2 U' R' U' R U R' F'", 'Headlights left, two 2-bars'),
  makeAlg('pll-jb', 'Jb Perm', 'PLL', 'Adjacent Swap', "R U R' F' R U R' U' R' F R2 U' R' U'", '3-bar on left, fast RUF'),
  makeAlg('pll-ja', 'Ja Perm', 'PLL', 'Adjacent Swap', "x R2 F R F' R U2 r' U r U2 x'", '3-bar on back/left'),
  makeAlg('pll-f', 'F Perm', 'PLL', 'Adjacent Swap', "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", '3-bar left, no other blocks'),
  makeAlg('pll-ra', 'Ra Perm', 'PLL', 'Adjacent Swap', "R U' R' U' R U R D R' U' R D' R' U2 R'", 'Headlights front, 2-bar right'),
  makeAlg('pll-rb', 'Rb Perm', 'PLL', 'Adjacent Swap', "R' U2 R U2 R' F R U R' U' R' F' R2", 'Headlights back, 2-bar right'),
  makeAlg('pll-y', 'Y Perm', 'PLL', 'Diagonal Swap', "F R U' R' U' R U R' F' R U R' U' R' F R F'", 'Two 2-bars around UFL'),
  makeAlg('pll-v', 'V Perm', 'PLL', 'Diagonal Swap', "R' U R' U' y R' F' R2 U' R' U R' F R F", '2x2 block at UFL'),
  makeAlg('pll-na', 'Na Perm', 'PLL', 'Diagonal Swap', "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", 'Four 2-bars, right-shifted'),
  makeAlg('pll-nb', 'Nb Perm', 'PLL', 'Diagonal Swap', "R' U R U' R' F' U' F R U R' F R' F' R U' R", 'Four 2-bars, left-shifted'),
  makeAlg('pll-ga', 'Ga Perm', 'PLL', 'G Perms', "R2 U R' U R' U' R U' R2 U' D R' U R D'", 'Headlights left, 2-bar front-right'),
  makeAlg('pll-gb', 'Gb Perm', 'PLL', 'G Perms', "R' U' R U D' R2 U R' U R U' R U' R2 D", 'Headlights left, 2-bar back-right'),
  makeAlg('pll-gc', 'Gc Perm', 'PLL', 'G Perms', "R2 U' R U' R U R' U R2 U D' R U' R' D", 'Headlights left, 2-bar back-left'),
  makeAlg('pll-gd', 'Gd Perm', 'PLL', 'G Perms', "R U R' U' D R2 U' R U' R' U R' U R2 D'", 'Headlights left, 2-bar front-left'),

  // ===================== 2-LOOK OLL (10 Core Cases) =====================
  makeAlg('2oll-sune', 'Sune (OLL 27)', '2-Look OLL', 'OCLL Corners', "R U R' U R U2 R'", '1 corner FL, sticker FR'),
  makeAlg('2oll-antisune', 'Anti-Sune (OLL 26)', '2-Look OLL', 'OCLL Corners', "R U2 R' U' R U' R'", '1 corner BR, sticker FR'),
  makeAlg('2oll-h', 'H / Cross (OLL 21)', '2-Look OLL', 'OCLL Corners', "R U2 R' U' R U R' U' R U' R'", 'Headlights front & back'),
  makeAlg('2oll-pi', 'Pi / Bruno (OLL 22)', '2-Look OLL', 'OCLL Corners', "R U2 R2 U' R2 U' R2 U2 R", 'Headlights left, outward right'),
  makeAlg('2oll-u', 'Headlights (OLL 23)', '2-Look OLL', 'OCLL Corners', "R2 D R' U2 R D' R' U2 R'", '2 back corners solved'),
  makeAlg('2oll-t', 'Chameleon (OLL 24)', '2-Look OLL', 'OCLL Corners', "r U R' U' r' F R F'", '2 right corners solved'),
  makeAlg('2oll-l', 'Bowtie (OLL 25)', '2-Look OLL', 'OCLL Corners', "F' r U R' U' r' F R", '2 diagonal corners solved'),
  makeAlg('2oll-line', 'Line Shape (OLL 45)', '2-Look OLL', 'EOLL Edges', "F R U R' U' F'", 'Horizontal bar across top'),
  makeAlg('2oll-lshape', 'L-Shape (OLL 44)', '2-Look OLL', 'EOLL Edges', "f R U R' U' f'", 'Small L at front-right'),
  makeAlg('2oll-dot', 'Dot Case (OLL 2)', '2-Look OLL', 'EOLL Edges', "F R U R' U' F' f R U R' U' f'", 'No edges oriented'),

  // ===================== ALL 57 FULL OLLs =====================
  // Dot Cases (1–4, 17–20)
  makeAlg('oll-1', 'OLL 1 (Runway)', 'OLL', 'Dot', "R U2 R2 F R F' U2 R' F R F'"),
  makeAlg('oll-2', 'OLL 2 (Zamboni)', 'OLL', 'Dot', "r U r' U2 r U2 R' U2 R U' r'"),
  makeAlg('oll-3', 'OLL 3 (Anti-Mouse)', 'OLL', 'Dot', "r' R2 U R' U r U2 r' U M'"),
  makeAlg('oll-4', 'OLL 4 (Mouse)', 'OLL', 'Dot', "M U' r U2 r' U' R U' R' M'"),
  makeAlg('oll-17', 'OLL 17 (Slash)', 'OLL', 'Dot', "R U R' U R' F R F' U2 R' F R F'"),
  makeAlg('oll-18', 'OLL 18 (Crown)', 'OLL', 'Dot', "r U R' U R U2 r2 U' R U' R' U2 r"),
  makeAlg('oll-19', 'OLL 19 (Bunny)', 'OLL', 'Dot', "r' R U R U R' U' M' R' F R F'"),
  makeAlg('oll-20', 'OLL 20 (X-Shape)', 'OLL', 'Dot', "r U R' U' M2 U R U' R' U' M'"),
  // Square Shapes (5–6)
  makeAlg('oll-5', 'OLL 5 (Lefty Square)', 'OLL', 'Square', "r' U2 R U R' U r"),
  makeAlg('oll-6', 'OLL 6 (Righty Square)', 'OLL', 'Square', "r U2 R' U' R U' r'"),
  // Small Lightning Bolts (7–8, 11–12)
  makeAlg('oll-7', 'OLL 7 (Wide Sune)', 'OLL', 'Lightning', "r U R' U R U2 r'"),
  makeAlg('oll-8', 'OLL 8 (Left Wide Sune)', 'OLL', 'Lightning', "r' U' R U' R' U2 r"),
  makeAlg('oll-11', 'OLL 11 (Downstairs)', 'OLL', 'Lightning', "r U R' U R' F R F' R U2 r'"),
  makeAlg('oll-12', 'OLL 12 (Upstairs)', 'OLL', 'Lightning', "M' R' U' R U' R' U2 R U' R r'"),
  // Fish Shapes (9–10, 35, 37)
  makeAlg('oll-9', 'OLL 9 (Kite)', 'OLL', 'Fish', "R U R' U' R' F R2 U R' U' F'"),
  makeAlg('oll-10', 'OLL 10 (Anti-Kite)', 'OLL', 'Fish', "R U R' U R' F R F' R U2 R'"),
  makeAlg('oll-35', 'OLL 35 (Fish Salad)', 'OLL', 'Fish', "R U2 R2 F R F' R U2 R'"),
  makeAlg('oll-37', 'OLL 37 (Mounted Fish)', 'OLL', 'Fish', "F R' F' R U R U' R'"),
  // Knight Move Shapes (13–16)
  makeAlg('oll-13', 'OLL 13 (Gun)', 'OLL', 'Knight', "F U R U' R2 F' R U R U' R'"),
  makeAlg('oll-14', 'OLL 14 (Anti-Gun)', 'OLL', 'Knight', "R' F R U R' F' R F U' F'"),
  makeAlg('oll-15', 'OLL 15 (Squeegee)', 'OLL', 'Knight', "r' U' r R' U' R U r' U r"),
  makeAlg('oll-16', 'OLL 16 (Anti-Squeegee)', 'OLL', 'Knight', "r U r' R U R' U' r U' r'"),
  // All Edges Oriented / OCLL (21–27)
  makeAlg('oll-21', 'OLL 21 (H)', 'OLL', 'Cross / OCLL', "R U2 R' U' R U R' U' R U' R'"),
  makeAlg('oll-22', 'OLL 22 (Pi)', 'OLL', 'Cross / OCLL', "R U2 R2 U' R2 U' R2 U2 R"),
  makeAlg('oll-23', 'OLL 23 (Headlights)', 'OLL', 'Cross / OCLL', "R2 D R' U2 R D' R' U2 R'"),
  makeAlg('oll-24', 'OLL 24 (Chameleon)', 'OLL', 'Cross / OCLL', "r U R' U' r' F R F'"),
  makeAlg('oll-25', 'OLL 25 (Bowtie)', 'OLL', 'Cross / OCLL', "F' r U R' U' r' F R"),
  makeAlg('oll-26', 'OLL 26 (Anti-Sune)', 'OLL', 'Cross / OCLL', "R U2 R' U' R U' R'"),
  makeAlg('oll-27', 'OLL 27 (Sune)', 'OLL', 'Cross / OCLL', "R U R' U R U2 R'"),
  // All Corners Oriented (28, 57)
  makeAlg('oll-28', 'OLL 28 (Stealth)', 'OLL', 'Corners Solved', "r U R' U' r' R U R U' R'"),
  makeAlg('oll-57', 'OLL 57 (Mummy)', 'OLL', 'Corners Solved', "R U R' U' M' U R U' r'"),
  // Awkward Shapes (29–30, 41–42)
  makeAlg('oll-29', 'OLL 29 (Spotted Chameleon)', 'OLL', 'Awkward', "R U R' U' R U' R' F' U' F R U R'"),
  makeAlg('oll-30', 'OLL 30 (Anti-Spotted)', 'OLL', 'Awkward', "F R' F R2 U' R' U' R U R' F2"),
  makeAlg('oll-41', 'OLL 41 (Dalmatian)', 'OLL', 'Awkward', "R U R' U R U2 R' F R U R' U' F'"),
  makeAlg('oll-42', 'OLL 42 (Left Dalmatian)', 'OLL', 'Awkward', "R' U' R U' R' U2 R F R U R' U' F'"),
  // P Shapes (31–32, 43–44)
  makeAlg('oll-31', 'OLL 31 (Couch)', 'OLL', 'P-Shape', "R' U' F U R U' R' F' R"),
  makeAlg('oll-32', 'OLL 32 (Anti-Couch)', 'OLL', 'P-Shape', "L U F' U' L' U L F L'"),
  makeAlg('oll-43', 'OLL 43 (Anti-P)', 'OLL', 'P-Shape', "f' L' U' L U f"),
  makeAlg('oll-44', 'OLL 44 (P-Shape)', 'OLL', 'P-Shape', "f R U R' U' f'"),
  // T Shapes (33, 45)
  makeAlg('oll-33', 'OLL 33 (Key / T)', 'OLL', 'T-Shape', "R U R' U' R' F R F'"),
  makeAlg('oll-45', 'OLL 45 (Suit Up)', 'OLL', 'T-Shape', "F R U R' U' F'"),
  // C Shapes (34, 46)
  makeAlg('oll-34', 'OLL 34 (City)', 'OLL', 'C-Shape', "R U R2 U' R' F R U R U' F'"),
  makeAlg('oll-46', 'OLL 46 (Seein\' Headlights)', 'OLL', 'C-Shape', "R' U' R' F R F' U R"),
  // W Shapes (36, 38)
  makeAlg('oll-36', 'OLL 36 (Sea Mew)', 'OLL', 'W-Shape', "L' U' L U' L' U L U L F' L' F"),
  makeAlg('oll-38', 'OLL 38 (Mario)', 'OLL', 'W-Shape', "R U R' U R U' R' U' R' F R F'"),
  // Big Lightning Bolts (39–40)
  makeAlg('oll-39', 'OLL 39 (Fung)', 'OLL', 'Big Lightning', "L F' L' U' L U F U' L'"),
  makeAlg('oll-40', 'OLL 40 (Anti-Fung)', 'OLL', 'Big Lightning', "R' F R U R' U' F' U R"),
  // Small L Shapes (47–50, 53–54)
  makeAlg('oll-47', 'OLL 47 (Anti-Breakneck)', 'OLL', 'L-Shape', "R' U' R' F R F' R' F R F' U R"),
  makeAlg('oll-48', 'OLL 48 (Breakneck)', 'OLL', 'L-Shape', "F R U R' U' R U R' U' F'"),
  makeAlg('oll-49', 'OLL 49 (Right Back Squeezy)', 'OLL', 'L-Shape', "r U' r2 U r2 U r2 U' r"),
  makeAlg('oll-50', 'OLL 50 (Right Front Squeezy)', 'OLL', 'L-Shape', "r' U r2 U' r2 U' r2 U r'"),
  makeAlg('oll-53', 'OLL 53 (Frying Pan)', 'OLL', 'L-Shape', "r' U' R U' R' U R U' R' U2 r"),
  makeAlg('oll-54', 'OLL 54 (Anti-Frying Pan)', 'OLL', 'L-Shape', "r U R' U R U' R' U R U2 r'"),
  // Line Shapes (51–52, 55–56)
  makeAlg('oll-51', 'OLL 51 (Bottlecap)', 'OLL', 'Line', "f R U R' U' R U R' U' f'"),
  makeAlg('oll-52', 'OLL 52 (Rice Cooker)', 'OLL', 'Line', "R' F' U' F U' R U R' U R"),
  makeAlg('oll-55', 'OLL 55 (Highway)', 'OLL', 'Line', "R' F R U R U' R2 F' R2 U' R' U R U R'"),
  makeAlg('oll-56', 'OLL 56 (Streetlights)', 'OLL', 'Line', "r U r' U R U' R' U R U' R' r U' r'"),

  // ===================== F2L ESSENTIALS =====================
  makeAlg('f2l-basic-r', 'Basic Right Insert', 'F2L Essentials', 'Core Inserts', "U R U' R'", 'Direct FR pair insert'),
  makeAlg('f2l-sledge', 'Sledgehammer Insert', 'F2L Essentials', 'Core Inserts', "R' F R F'", 'Inserts pair + orients LL edges'),
  makeAlg('f2l-split-top', 'White Facing Up (Split)', 'F2L Essentials', 'Corner Up', "R U2 R' U' R U R'", 'Align edge with center, pair & insert'),
  makeAlg('f2l-connected', 'Connected Mismatched', 'F2L Essentials', 'Split & Pair', "R U' R' U2 y' R' U' R", 'Hide corner to split, re-pair on back'),
  makeAlg('f2l-backslot', 'Back-Right Free Insert', 'F2L Essentials', 'Back Slotting', "U' R' U R", 'Rotationless BR slot insert'),
  makeAlg('f2l-pseudo', 'Trapped Edge Flip', 'F2L Essentials', 'Edge Flips', "R U' R' U R U2 R' U R U' R'", 'Flip edge in slot without rotation'),
];
