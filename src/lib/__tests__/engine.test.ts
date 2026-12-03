import { describe, expect, test } from 'bun:test';
import {
  createSolvedCube,
  createSolvedMegaminx,
  isCubeSolvedState,
  simulateCubeScramble,
  simulateClockScramble,
  simulateMegaminxScramble,
  simulatePyraminxScramble,
} from '../cubeState';
import { PUZZLES, generateScramble } from '../scrambler';
import {
  calculateSessionStats,
  computeDailyActivity,
  computeTrimmedAverage,
  detectNewPBs,
  extractAverageWindow,
} from '../stats';
import { solveColorNeutralCross, solveOptimalCross } from '../crossSolver';
import { CFOP_ALGORITHMS, invertAlgorithm } from '../algorithms';
import { parseReconstruction } from '../reconstruction';
import { computeLifetimeSummary } from '../records';
import { detectCfopStage } from '../smartCube';
import { computeBldMemo } from '../bldMemo';
import { parseMoveAnimSpec, rotateAroundAxis } from '../cubeAnim';
import { formatSolveTime, formatTime, parseManualTime } from '../format';
import { exportBackupJSON, parseImportedJSON, DEFAULT_SETTINGS } from '../storage';
import type { Session, Solve } from '../../types';

function isCubeSolved(size: number, moves: string): boolean {
  const solved = createSolvedCube(size);
  const actual = simulateCubeScramble(size, moves);
  return JSON.stringify(actual.faces) === JSON.stringify(solved.faces);
}

describe('N×N×N Cube State Simulator', () => {
  test('every face turn has order 4 on 3x3', () => {
    for (const face of ['U', 'D', 'R', 'L', 'F', 'B']) {
      expect(isCubeSolved(3, `${face} ${face} ${face} ${face}`)).toBe(true);
      expect(isCubeSolved(3, `${face} ${face}'`)).toBe(true);
      expect(isCubeSolved(3, `${face}2 ${face}2`)).toBe(true);
    }
  });

  test('sexy move (R U R\' U\')^6 is identity on 3x3', () => {
    const seq = Array(6).fill("R U R' U'").join(' ');
    expect(isCubeSolved(3, seq)).toBe(true);
  });

  test('T-Perm applied twice is identity on 3x3', () => {
    const tPerm = "R U R' U' R' F R2 U' R' U' R U R' F'";
    expect(isCubeSolved(3, tPerm)).toBe(false);
    expect(isCubeSolved(3, `${tPerm} ${tPerm}`)).toBe(true);
  });

  test('H-Perm (slice M moves) applied twice is identity on 3x3', () => {
    const hPerm = 'M2 U M2 U2 M2 U M2';
    expect(isCubeSolved(3, hPerm)).toBe(false);
    expect(isCubeSolved(3, `${hPerm} ${hPerm}`)).toBe(true);
  });

  test('wide moves on 4x4, 5x5, 7x7 invert cleanly', () => {
    expect(isCubeSolved(4, "Rw Uw Fw Fw' Uw' Rw'")).toBe(true);
    expect(isCubeSolved(5, "Rw Lw' Dw2 Uw Fw Bw' Bw Fw' Uw' Dw2 Lw Rw'")).toBe(true);
    expect(isCubeSolved(7, "3Rw 3Uw 3Fw 3Fw' 3Uw' 3Rw'")).toBe(true);
  });

  test('Clock and Pyraminx simulators run cleanly', () => {
    const clock = simulateClockScramble('UR2+ DR1- DL0+ UL3+ U4+ R2- D1+ L3- ALL2+ y2 U1+ R2+ D3- L4+ ALL0+');
    expect(clock.front).toHaveLength(9);
    expect(clock.back).toHaveLength(9);

    const pyra = simulatePyraminxScramble("U L' R B u r'");
    expect(pyra.faces).toHaveLength(4);
    expect(pyra.faces[0]).toHaveLength(9);
  });
});

describe('WCA Scramble Generator', () => {
  test('generates non-empty scrambles for every registered puzzle', () => {
    for (const meta of PUZZLES) {
      const scr = generateScramble(meta.id);
      expect(scr.length).toBeGreaterThan(5);
    }
  });

  test('3x3 scrambles never repeat consecutive faces', () => {
    for (let trial = 0; trial < 30; trial++) {
      const moves = generateScramble('333').split(' ');
      expect(moves.length).toBe(21);
      for (let i = 1; i < moves.length; i++) {
        expect(moves[i][0]).not.toBe(moves[i - 1][0]);
      }
    }
  });

  test('Square-1 scramble produces valid slice notation', () => {
    const scr = generateScramble('sq1');
    expect(scr).toContain('/');
    expect(scr).toMatch(/\(-?\d+,-?\d+\)/);
  });
});

describe('WCA Statistics Engine', () => {
  const makeSolve = (ms: number, penalty: Solve['penalty'] = 'OK', idx = 0): Solve => ({
    id: `s_${idx}`,
    time: ms,
    penalty,
    scramble: 'R U R\' U\'',
    puzzle: '333',
    timestamp: Date.now() + idx * 1000,
  });

  test('Ao5 trims best and worst accurately', () => {
    // 10s, 12s, 13s, 14s, 20s -> drops 10s & 20s -> mean(12, 13, 14) = 13000ms
    expect(computeTrimmedAverage([10000, 12000, 13000, 14000, 20000], 1)).toBe(13000);
  });

  test('Ao5 handles 1 DNF cleanly and returns DNF on 2 DNFs', () => {
    // 1 DNF is dropped as worst: drops 10000 & Inf -> mean(12000, 13000, 14000) = 13000
    expect(computeTrimmedAverage([10000, 12000, 13000, 14000, Infinity], 1)).toBe(13000);
    // 2 DNFs => Infinity (DNF)
    expect(computeTrimmedAverage([10000, 12000, 13000, Infinity, Infinity], 1)).toBe(Infinity);
  });

  test('session stats compute +2, BPA, WPA, and PB detection', () => {
    const solves = [
      makeSolve(12000, 'OK', 0),
      makeSolve(11000, '+2', 1), // effective 13000
      makeSolve(10500, 'OK', 2),
      makeSolve(11500, 'OK', 3),
    ];
    const stats4 = calculateSessionStats(solves);
    expect(stats4.count).toBe(4);
    expect(stats4.single.best).toBe(10500);
    expect(stats4.bpa5).toBe(Math.round((10500 + 11500 + 12000) / 3)); // 11333
    expect(stats4.wpa5).toBe(Math.round((11500 + 12000 + 13000) / 3)); // 12167

    const solves5 = [...solves, makeSolve(9800, 'OK', 4)];
    const stats5 = calculateSessionStats(solves5);
    const pb = detectNewPBs(stats4, stats5, 2);
    expect(pb).not.toBeNull();
    expect(pb!.types).toContain('Single');
    expect(pb!.types).toContain('Ao5');
  });
});

describe('Formatting & Manual Entry Parser', () => {
  test('formats milliseconds properly', () => {
    expect(formatTime(8439, 2)).toBe('8.43');
    expect(formatTime(8439, 3)).toBe('8.439');
    expect(formatTime(64219, 2)).toBe('1:04.21');
    expect(formatTime(Infinity, 2)).toBe('DNF');
    expect(formatSolveTime({ time: 10000, penalty: '+2' }, 2)).toBe('12.00+');
  });

  test('parses Stackmat shorthand & decimal manual entries', () => {
    expect(parseManualTime('1234')).toEqual({ time: 12340, penalty: 'OK' });
    expect(parseManualTime('10542')).toEqual({ time: 65420, penalty: 'OK' });
    expect(parseManualTime('1:05.42')).toEqual({ time: 65420, penalty: 'OK' });
    expect(parseManualTime('12.34+')).toEqual({ time: 12340, penalty: '+2' });
    expect(parseManualTime('dnf')).toEqual({ time: 0, penalty: 'DNF' });
  });
});

describe('Storage & csTimer Import', () => {
  test('round-trips Kyube JSON backup', () => {
    const sessions: Session[] = [
      {
        id: 'sess_1',
        name: '3x3 Main',
        puzzle: '333',
        createdAt: 1700000000000,
        solves: [
          {
            id: 'sol_1',
            time: 10420,
            penalty: 'OK',
            scramble: "R U R' U'",
            puzzle: '333',
            timestamp: 1700000001000,
            comment: 'PLL skip',
          },
        ],
      },
    ];
    const json = exportBackupJSON(sessions, DEFAULT_SETTINGS);
    const parsed = parseImportedJSON(json);
    expect(parsed).not.toBeNull();
    expect(parsed!.source).toBe('kyube');
    expect(parsed!.sessions[0].solves[0].comment).toBe('PLL skip');
  });

  test('imports csTimer export format cleanly', () => {
    const csExport = JSON.stringify({
      session1: [
        [[0, 9840], "R U R' U'", 'nice cross', 1700000000],
        [[2000, 11200], "F R U R' U' F'", '', 1700000010],
        [[-1, 15000], "U2 R2 F2", 'pop', 1700000020],
      ],
      properties: {
        sessionData: JSON.stringify({
          '1': { name: 'My 3x3', opt: { scrType: '333' } },
        }),
      },
    });
    const parsed = parseImportedJSON(csExport);
    expect(parsed).not.toBeNull();
    expect(parsed!.source).toBe('cstimer');
    expect(parsed!.sessions[0].name).toBe('My 3x3');
    expect(parsed!.sessions[0].solves).toHaveLength(3);
    expect(parsed!.sessions[0].solves[1].penalty).toBe('+2');
    expect(parsed!.sessions[0].solves[2].penalty).toBe('DNF');
  });
});

describe('Optimal 3x3 Cross Solver (IDA*)', () => {
  test('solves White (U) and Yellow (D) cross accurately on random WCA scrambles', () => {
    for (let trial = 0; trial < 12; trial++) {
      const scr = generateScramble('333');
      const { whiteCross, yellowCross } = solveOptimalCross(scr);
      expect(whiteCross).not.toBeNull();
      expect(yellowCross).not.toBeNull();
      expect(whiteCross!.moveCount).toBeLessThanOrEqual(8);
      expect(yellowCross!.moveCount).toBeLessThanOrEqual(8);

      // Verify White (U=0) cross edges are truly solved in 3x3 cube simulator!
      const whiteSolved = simulateCubeScramble(3, `${scr} ${whiteCross!.moves.join(' ')}`);
      // U face edges: [0][1], [1][0], [1][2], [2][1] must be White (0)
      expect(whiteSolved.faces[0][0][1]).toBe(0);
      expect(whiteSolved.faces[0][1][0]).toBe(0);
      expect(whiteSolved.faces[0][1][2]).toBe(0);
      expect(whiteSolved.faces[0][2][1]).toBe(0);
      // Side centers match adjacent U edges: F[0][1]=2, R[0][1]=1, L[0][1]=4, B[0][1]=5
      expect(whiteSolved.faces[2][0][1]).toBe(2);
      expect(whiteSolved.faces[1][0][1]).toBe(1);
      expect(whiteSolved.faces[4][0][1]).toBe(4);
      expect(whiteSolved.faces[5][0][1]).toBe(5);

      // Verify Yellow (D=3) cross edges are truly solved in 3x3 cube simulator!
      const yellowSolved = simulateCubeScramble(3, `${scr} ${yellowCross!.moves.join(' ')}`);
      expect(yellowSolved.faces[3][0][1]).toBe(3);
      expect(yellowSolved.faces[3][1][0]).toBe(3);
      expect(yellowSolved.faces[3][1][2]).toBe(3);
      expect(yellowSolved.faces[3][2][1]).toBe(3);
      expect(yellowSolved.faces[2][2][1]).toBe(2);
      expect(yellowSolved.faces[1][2][1]).toBe(1);
      expect(yellowSolved.faces[4][2][1]).toBe(4);
      expect(yellowSolved.faces[5][2][1]).toBe(5);
    }
  });
});

describe('CFOP Algorithm Library (All 57 OLL + 21 PLL)', () => {
  test('contains all 21 PLLs and all 57 OLLs', () => {
    const plls = CFOP_ALGORITHMS.filter((a) => a.group === 'PLL');
    const olls = CFOP_ALGORITHMS.filter((a) => a.group === 'OLL');
    expect(plls.length).toBe(21);
    expect(olls.length).toBe(57);
  });

  test('every algorithm inverse setup + alg returns cube to solved state', () => {
    expect(invertAlgorithm("R U R' U'")).toBe("U R U' R'");
    for (const entry of CFOP_ALGORITHMS) {
      const state = simulateCubeScramble(3, `${entry.setup} ${entry.alg}`);
      expect(isCubeSolvedState(state)).toBe(true);
    }
  });
});

describe('Average Window Detail & Daily Activity', () => {
  test('extracts WCA trimmed Ao5 brackets accurately', () => {
    const times = [10000, 12000, 11000, 15000, 11500];
    const solves: Solve[] = times.map((t, i) => ({
      id: `s${i}`,
      time: t,
      penalty: 'OK',
      scramble: 'R U',
      puzzle: '333',
      timestamp: Date.now() - i * 86400000,
    }));
    const detail = extractAverageWindow(solves, 5, 4, 'Current Ao5', 2);
    expect(detail).not.toBeNull();
    expect(detail!.averageMs).toBe(11500);
    expect(detail!.entries[0].trimmed).toBe('best');
    expect(detail!.entries[3].trimmed).toBe('worst');
    expect(detail!.wcaFormatted).toContain('(10.00)');
    expect(detail!.wcaFormatted).toContain('(15.00)');

    const activity = computeDailyActivity(solves, 42);
    expect(activity).toHaveLength(42);
    expect(activity.reduce((s, d) => s + d.count, 0)).toBe(5);
  });
});

describe('Solve Reconstruction Parser & Lifetime Records', () => {
  test('parses SpeedCubeDB syntax with comments, HTM/ETM, and TPS', () => {
    const recon = `
      z2 // inspection
      R' D F' D2 // cross
      U R U' R' // 1st pair
      R U R' U' R' F R2 U' R' U' R U R' F' // T-Perm
    `;
    const parsed = parseReconstruction(recon, 8000);
    expect(parsed.steps).toHaveLength(4);
    expect(parsed.totalHTM).toBe(22); // 4 + 4 + 14 (z2 excluded from HTM)
    expect(parsed.totalETM).toBe(23); // includes z2
    expect(parsed.tps).toBe(2.75);
  });

  test('computes lifetime streaks, cross-session PBs, and Sub-X milestones', () => {
    const now = Date.now();
    const sessions: Session[] = [
      {
        id: 's1',
        name: '3x3 Main',
        puzzle: '333',
        createdAt: now,
        solves: [
          { id: '1', time: 11200, penalty: 'OK', scramble: 'R U', puzzle: '333', timestamp: now - 2 * 86400000 },
          { id: '2', time: 9800, penalty: 'OK', scramble: 'R U', puzzle: '333', timestamp: now - 86400000 },
          { id: '3', time: 10400, penalty: 'OK', scramble: 'R U', puzzle: '333', timestamp: now },
        ],
      },
      {
        id: 's2',
        name: '2x2',
        puzzle: '222',
        createdAt: now,
        solves: [
          { id: '4', time: 2100, penalty: 'OK', scramble: 'R U', puzzle: '222', timestamp: now },
        ],
      },
    ];
    const summary = computeLifetimeSummary(sessions);
    expect(summary.totalSolves).toBe(4);
    expect(summary.currentStreakDays).toBe(3);
    expect(summary.longestStreakDays).toBe(3);
    expect(summary.recordsByPuzzle).toHaveLength(2);
    const sub10 = summary.milestones333.find((m) => m.id === 'sub-10');
    expect(sub10?.achieved).toBe(true);
    expect(sub10?.achievedBy).toBe('single');
    const sub8 = summary.milestones333.find((m) => m.id === 'sub-8');
    expect(sub8?.achieved).toBe(false);
  });
});

describe('6-Face Color-Neutral Cross, Auto-CFOP Detector & 3BLD Speffz Memo', () => {
  test('6-face color-neutral cross solver solves every face accurately on 3x3 simulator', () => {
    const scr = generateScramble('333');
    const all6 = solveColorNeutralCross(scr);
    expect(all6).toHaveLength(6);
    // Sorted ascending by move count
    for (let i = 1; i < all6.length; i++) {
      expect(all6[i].moveCount).toBeGreaterThanOrEqual(all6[i - 1].moveCount);
    }

    for (const sol of all6) {
      // Apply scramble, then rotation (so target cross is on D), then solution moves!
      // Wait: rotation rotates the cube BEFORE solution moves -> check D-face cross matches D-center & side centers!
      const seq = [scr, sol.rotation, ...sol.moves].filter(Boolean).join(' ');
      const state = simulateCubeScramble(3, seq);
      const F = state.faces;
      const dCol = F[3][1][1];
      expect(F[3][0][1]).toBe(dCol);
      expect(F[3][1][0]).toBe(dCol);
      expect(F[3][1][2]).toBe(dCol);
      expect(F[3][2][1]).toBe(dCol);
      expect(F[2][2][1]).toBe(F[2][1][1]);
      expect(F[1][2][1]).toBe(F[1][1][1]);
      expect(F[4][2][1]).toBe(F[4][1][1]);
      expect(F[5][2][1]).toBe(F[5][1][1]);
    }
  });

  test('detectCfopStage accurately classifies solved, OLL, F2L, and scrambled states', () => {
    expect(detectCfopStage(createSolvedCube(3))).toBe('solved');
    expect(detectCfopStage(simulateCubeScramble(3, "R U R' U' R' F R2 U' R' U' R U R' F'"))).toBe('oll');
    expect(detectCfopStage(simulateCubeScramble(3, "R U R' U R U2 R'"))).toBe('f2l');
  });

  test('3BLD Speffz memo obeys Rubik group parity invariant across random 3BLD scrambles', () => {
    const solvedMemo = computeBldMemo('');
    expect(solvedMemo.edgeLetters).toHaveLength(0);
    expect(solvedMemo.cornerLetters).toHaveLength(0);
    expect(solvedMemo.hasParity).toBe(false);

    // T-Perm is an odd permutation of both edges and corners -> parity = true
    const tPermMemo = computeBldMemo("R U R' U' R' F R2 U' R' U' R U R' F'");
    expect(tPermMemo.hasParity).toBe(true);
    expect(tPermMemo.edgeLetters.length % 2).toBe(tPermMemo.cornerLetters.length % 2);

    // Group-theory invariant: on EVERY legal 3x3 scramble, edge swap parity === corner swap parity!
    for (let i = 0; i < 15; i++) {
      const scr = generateScramble('333bld');
      const memo = computeBldMemo(scr);
      expect(memo.edgeLetters.length % 2).toBe(memo.cornerLetters.length % 2);
    }
  });

  test('3D move animation axes & directions match WCA cubeState moves exactly', () => {
    const roundVec = (v: [number, number, number]) => v.map((x) => Math.round(x));
    const check = (move: string, input: [number, number, number], expected: [number, number, number]) => {
      const spec = parseMoveAnimSpec(move, 3);
      expect(spec).not.toBeNull();
      expect(roundVec(rotateAroundAxis(input, spec!.axis, spec!.angle))).toEqual(expected);
    };
    // F=(0,0,1), U=(0,1,0), R=(1,0,0), L=(-1,0,0), D=(0,-1,0), B=(0,0,-1)
    check('R', [0, 0, 1], [0, 1, 0]); // R CW: F -> U
    check("R'", [0, 0, 1], [0, -1, 0]); // R' CCW: F -> D
    check('L', [0, 0, 1], [0, -1, 0]); // L CW: F -> D
    check('U', [0, 0, 1], [-1, 0, 0]); // U CW: F -> L
    check('D', [0, 0, 1], [1, 0, 0]); // D CW: F -> R
    check('F', [0, 1, 0], [1, 0, 0]); // F CW: U -> R
    check('B', [0, 1, 0], [-1, 0, 0]); // B CW: U -> L
    check('M', [0, 0, 1], [0, -1, 0]); // M CW follows L: F -> D
    check('3Rw', [0, 0, 1], [0, 1, 0]); // Wide R follows R: F -> U
  });

  test('12-face (132-sticker) Megaminx Pochmann simulator obeys exact order-5 identities', () => {
    const solved = JSON.stringify(createSolvedMegaminx().faces);
    expect(JSON.stringify(simulateMegaminxScramble('R++ R--').faces)).toBe(solved);
    expect(JSON.stringify(simulateMegaminxScramble('D++ D--').faces)).toBe(solved);
    expect(JSON.stringify(simulateMegaminxScramble("U U'").faces)).toBe(solved);
    expect(JSON.stringify(simulateMegaminxScramble('R++ R++ R++ R++ R++').faces)).toBe(solved);
    expect(JSON.stringify(simulateMegaminxScramble('D++ D++ D++ D++ D++').faces)).toBe(solved);
    expect(JSON.stringify(simulateMegaminxScramble('U U U U U').faces)).toBe(solved);
    const scrambled = simulateMegaminxScramble(generateScramble('minx'));
    expect(scrambled.faces).toHaveLength(12);
    expect(scrambled.faces[0]).toHaveLength(11);
    expect(JSON.stringify(scrambled.faces)).not.toBe(solved);
  });
});
