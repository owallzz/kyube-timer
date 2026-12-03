// Exact 3D axis, angle, and slice-selection math for animating NxNxN cube layer turns

export type AnimAxis = 'x' | 'y' | 'z';

export interface MoveAnimSpec {
  axis: AnimAxis;
  /** Target rotation angle in radians (right-hand rule around +axis) */
  angle: number;
  /** Inclusive slice index range [minIdx, maxIdx] along the axis (0..size-1) */
  minLayer: number;
  maxLayer: number;
}

/**
 * Parses a WCA move token (U, R', F2, Rw, 3Uw', M, E, S, x, y, z) into exact 3D rotation parameters
 * matching cubeState.ts's right-handed coordinate frame (X=R, Y=U, Z=F).
 */
export function parseMoveAnimSpec(token: string, size: number): MoveAnimSpec | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  let mult = 1; // 1 = CW, -1 = CCW, 2 = 180deg
  let core = trimmed;
  if (core.endsWith("'")) {
    mult = -1;
    core = core.slice(0, -1);
  } else if (core.endsWith('2')) {
    mult = 2;
    core = core.slice(0, -1);
  }

  const halfPi = Math.PI / 2;

  // Whole-cube rotations
  if (core === 'x') return { axis: 'x', angle: -halfPi * mult, minLayer: 0, maxLayer: size - 1 };
  if (core === 'y') return { axis: 'y', angle: -halfPi * mult, minLayer: 0, maxLayer: size - 1 };
  if (core === 'z') return { axis: 'z', angle: -halfPi * mult, minLayer: 0, maxLayer: size - 1 };

  // Middle slice moves
  if (core === 'M') {
    if (size < 3) return null;
    return { axis: 'x', angle: halfPi * mult, minLayer: 1, maxLayer: size - 2 };
  }
  if (core === 'E') {
    if (size < 3) return null;
    return { axis: 'y', angle: halfPi * mult, minLayer: 1, maxLayer: size - 2 };
  }
  if (core === 'S') {
    if (size < 3) return null;
    return { axis: 'z', angle: -halfPi * mult, minLayer: 1, maxLayer: size - 2 };
  }

  // Standard / wide face moves: e.g. R, Rw, 3Rw, r
  const match = core.match(/^(\d*)([UDRLFBudrlfb])(w?)$/);
  if (!match) return null;

  const widthPrefix = match[1];
  const rawFace = match[2];
  const hasW = match[3] === 'w';
  const isLower = rawFace === rawFace.toLowerCase();
  const face = rawFace.toUpperCase() as 'U' | 'D' | 'R' | 'L' | 'F' | 'B';

  let layers = 1;
  if (widthPrefix) {
    layers = Math.min(size, Math.max(1, Number.parseInt(widthPrefix, 10)));
  } else if (hasW || isLower) {
    layers = Math.min(size, 2);
  }

  switch (face) {
    case 'R':
      return { axis: 'x', angle: -halfPi * mult, minLayer: size - layers, maxLayer: size - 1 };
    case 'L':
      return { axis: 'x', angle: halfPi * mult, minLayer: 0, maxLayer: layers - 1 };
    case 'U':
      return { axis: 'y', angle: -halfPi * mult, minLayer: size - layers, maxLayer: size - 1 };
    case 'D':
      return { axis: 'y', angle: halfPi * mult, minLayer: 0, maxLayer: layers - 1 };
    case 'F':
      return { axis: 'z', angle: -halfPi * mult, minLayer: size - layers, maxLayer: size - 1 };
    case 'B':
      return { axis: 'z', angle: halfPi * mult, minLayer: 0, maxLayer: layers - 1 };
  }
}

export function invertMoveToken(token: string): string {
  const t = token.trim();
  if (!t) return t;
  if (t.endsWith('2')) return t;
  if (t.endsWith("'")) return t.slice(0, -1);
  return `${t}'`;
}

export function rotateAroundAxis(
  [x, y, z]: [number, number, number],
  axis: AnimAxis,
  angle: number
): [number, number, number] {
  if (angle === 0) return [x, y, z];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === 'x') {
    return [x, y * c - z * s, y * s + z * c];
  }
  if (axis === 'y') {
    return [x * c + z * s, y, -x * s + z * c];
  }
  return [x * c - y * s, x * s + y * c, z];
}
