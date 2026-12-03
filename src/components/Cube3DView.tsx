import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ColorSchemeId } from '../types';
import {
  getFaceColors,
  simulateCubeScramble,
  type CubeState,
  type FaceId,
} from '../lib/cubeState';
import {
  invertMoveToken,
  parseMoveAnimSpec,
  rotateAroundAxis,
  type AnimAxis,
  type MoveAnimSpec,
} from '../lib/cubeAnim';

export interface LiveMoveAnimation {
  /** Move token being animated (e.g. "R", "U'", "F2") */
  move: string;
  /** Pre-move CubeState (the state BEFORE `move` was applied) */
  fromState: CubeState;
  /** Monotonically increasing sequence counter to trigger animation */
  seq: number;
}

interface Cube3DViewProps {
  size: number;
  scramble?: string;
  stateOverride?: CubeState;
  liveAnimation?: LiveMoveAnimation | null;
  colorScheme?: ColorSchemeId;
  interactive?: boolean;
  /** Gentle continuous 3D turntable rotation */
  autoOrbit?: boolean;
  /** Duration of animated 3D layer turn in ms (0 = disable animation) */
  animateDurationMs?: number;
  className?: string;
  defaultYaw?: number;
  defaultPitch?: number;
}

type Vec3 = [number, number, number];

// Face basis vectors in right-handed 3D space (X=R, Y=U, Z=F)
const FACE_BASES: Record<FaceId, { n: Vec3; u: Vec3; v: Vec3 }> = {
  0: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] }, // U
  1: { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0] }, // R
  2: { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0] }, // F
  3: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1] }, // D
  4: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0] }, // L
  5: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0] }, // B
};

function rotateCamera([x, y, z]: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y1 = y;

  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
  return [x1, y2, z2];
}

function unrotateCamera([x, y, z]: Vec3, yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(-pitch);
  const sp = Math.sin(-pitch);
  const cy = Math.cos(-yaw);
  const sy = Math.sin(-yaw);

  const y1 = y * cp - z * sp;
  const z1 = y * sp + z * cp;
  const x1 = x;

  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  return [x2, y1, z2];
}

function buildRoundedQuadPath(pts: [number, number][], cornerFrac = 0.17): string {
  const segments: string[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const sx = curr[0] + (prev[0] - curr[0]) * cornerFrac;
    const sy = curr[1] + (prev[1] - curr[1]) * cornerFrac;
    const ex = curr[0] + (next[0] - curr[0]) * cornerFrac;
    const ey = curr[1] + (next[1] - curr[1]) * cornerFrac;
    segments.push(
      `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
    );
  }
  segments.push('Z');
  return segments.join(' ');
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const r = Math.min(255, Math.max(0, Math.round(Number.parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(Number.parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(Number.parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

/** Maps a sticker (faceId, row, col) on an NxN cube to its 3D cubie index along axis x/y/z */
function getStickerLayerOnAxis(
  faceId: FaceId,
  r: number,
  c: number,
  n: number,
  axis: AnimAxis
): number {
  let ix = 0;
  let iy = 0;
  let iz = 0;
  switch (faceId) {
    case 0: // U
      ix = c;
      iy = n - 1;
      iz = r;
      break;
    case 3: // D
      ix = c;
      iy = 0;
      iz = n - 1 - r;
      break;
    case 2: // F
      ix = c;
      iy = n - 1 - r;
      iz = n - 1;
      break;
    case 5: // B
      ix = n - 1 - c;
      iy = n - 1 - r;
      iz = 0;
      break;
    case 1: // R
      ix = n - 1;
      iy = n - 1 - r;
      iz = n - 1 - c;
      break;
    case 4: // L
      ix = 0;
      iy = n - 1 - r;
      iz = c;
      break;
  }
  return axis === 'x' ? ix : axis === 'y' ? iy : iz;
}

interface ActiveAnim {
  fromState: CubeState;
  spec: MoveAnimSpec;
  progress: number; // 0..1 eased
}

interface SlabDef {
  id: string;
  minLayer: number;
  maxLayer: number;
  angle: number;
}

export function Cube3DView({
  size,
  scramble = '',
  stateOverride,
  liveAnimation = null,
  colorScheme = 'wca',
  interactive = false,
  autoOrbit = false,
  animateDurationMs = 240,
  className = '',
  defaultYaw = -0.58,
  defaultPitch = 0.44,
}: Cube3DViewProps) {
  const palette = getFaceColors(colorScheme);
  const [yaw, setYaw] = useState(defaultYaw);
  const [pitch, setPitch] = useState(defaultPitch);
  const [activeAnim, setActiveAnim] = useState<ActiveAnim | null>(null);

  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: defaultYaw,
    pitch: defaultPitch,
  });

  const prevTokensRef = useRef<string[]>(scramble.split(/\s+/).filter(Boolean));
  const prevSizeRef = useRef<number>(size);
  const lastLiveSeqRef = useRef<number>(0);
  const animRafRef = useRef<number | null>(null);

  const targetState = useMemo(
    () => stateOverride ?? simulateCubeScramble(size, scramble),
    [size, scramble, stateOverride]
  );

  // Trigger smooth 60fps 3D layer turn animation helper
  const runAnimation = (fromState: CubeState, moveToken: string, durationMs: number) => {
    if (animRafRef.current !== null) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    const spec = parseMoveAnimSpec(moveToken, fromState.size);
    if (!spec || durationMs <= 0) {
      setActiveAnim(null);
      return;
    }

    // Double turns (180deg) get slightly longer smooth sweep
    const totalMs = Math.abs(spec.angle) > Math.PI * 0.75 ? durationMs * 1.25 : durationMs;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / totalMs);
      // Cubic ease-out for crisp magnetic speedcube snap feel
      const eased = 1 - (1 - t) ** 3;
      if (t >= 1) {
        animRafRef.current = null;
        setActiveAnim(null);
        return;
      }
      setActiveAnim({ fromState, spec, progress: eased });
      animRafRef.current = window.requestAnimationFrame(step);
    };

    setActiveAnim({ fromState, spec, progress: 0.01 });
    animRafRef.current = window.requestAnimationFrame(step);
  };

  // Auto-detect single-move forward/backward steps when `scramble` prop updates (Step Play, Replay, ScrambleBar!)
  useEffect(() => {
    if (stateOverride) return;
    const nextTokens = scramble.split(/\s+/).filter(Boolean);
    const prevTokens = prevTokensRef.current;
    const prevSize = prevSizeRef.current;

    prevTokensRef.current = nextTokens;
    prevSizeRef.current = size;

    if (prevSize !== size || animateDurationMs <= 0) {
      setActiveAnim(null);
      return;
    }

    // Forward by 1 move: prevTokens is exact prefix of nextTokens
    if (
      nextTokens.length === prevTokens.length + 1 &&
      prevTokens.every((tok, i) => tok === nextTokens[i])
    ) {
      const addedMove = nextTokens[nextTokens.length - 1];
      const fromState = simulateCubeScramble(size, prevTokens.join(' '));
      runAnimation(fromState, addedMove, animateDurationMs);
      return;
    }

    // Backward by 1 move: nextTokens is exact prefix of prevTokens -> animate inverse move!
    if (
      prevTokens.length === nextTokens.length + 1 &&
      nextTokens.every((tok, i) => tok === prevTokens[i])
    ) {
      const undoneMove = prevTokens[prevTokens.length - 1];
      const fromState = simulateCubeScramble(size, prevTokens.join(' '));
      runAnimation(fromState, invertMoveToken(undoneMove), animateDurationMs);
      return;
    }

    // Multi-move jump (new scramble / reset) -> snap cleanly
    if (animRafRef.current !== null) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    setActiveAnim(null);
  }, [scramble, size, stateOverride, animateDurationMs]);

  // Trigger animation from live Virtual Cube / Smart Cube turn events
  useEffect(() => {
    if (!liveAnimation || liveAnimation.seq === lastLiveSeqRef.current) return;
    lastLiveSeqRef.current = liveAnimation.seq;
    runAnimation(liveAnimation.fromState, liveAnimation.move, animateDurationMs);
  }, [liveAnimation, animateDurationMs]);

  useEffect(() => {
    return () => {
      if (animRafRef.current !== null) {
        window.cancelAnimationFrame(animRafRef.current);
      }
    };
  }, []);

  // Optional smooth cinematic auto-orbit turntable (pauses automatically while user drags)
  useEffect(() => {
    if (!autoOrbit) return;
    let rafId = 0;
    let last = performance.now();
    const spin = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragRef.current.active) {
        setYaw((y) => y + dt * 0.55);
      }
      rafId = window.requestAnimationFrame(spin);
    };
    rafId = window.requestAnimationFrame(spin);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoOrbit]);

  const displayState = activeAnim ? activeAnim.fromState : targetState;

  // Perspective camera parameters
  const viewSize = 220;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const fov = 320;
  const camDist = 4.6;
  const lightDir: Vec3 = [-0.28, 0.72, 0.63];

  const projectPoint = (pt: Vec3): [number, number] => {
    const [rx, ry, rz] = rotateCamera(pt, yaw, pitch);
    const scale = fov / (camDist - rz);
    return [cx + rx * scale, cy - ry * scale];
  };

  // Render either standard static cube OR exact BSP-sorted multi-slab animated cube!
  const renderedSlabs = useMemo(() => {
    const n = displayState.size;
    const step = 2 / n;
    const inset = step * (n >= 6 ? 0.08 : n >= 4 ? 0.095 : 0.11);
    const camLocal = unrotateCamera([0, 0, camDist], yaw, pitch);

    const buildSlabRender = (slab: SlabDef, axis: AnimAxis | null) => {
      // Axis-aligned bounding box of this slab in cube-local [-1, 1]^3 coords
      const minX = axis === 'x' ? -1 + slab.minLayer * step : -1;
      const maxX = axis === 'x' ? -1 + (slab.maxLayer + 1) * step : 1;
      const minY = axis === 'y' ? -1 + slab.minLayer * step : -1;
      const maxY = axis === 'y' ? -1 + (slab.maxLayer + 1) * step : 1;
      const minZ = axis === 'z' ? -1 + slab.minLayer * step : -1;
      const maxZ = axis === 'z' ? -1 + (slab.maxLayer + 1) * step : 1;

      const xform = (pt: Vec3): Vec3 =>
        axis && slab.angle !== 0 ? rotateAroundAxis(pt, axis, slab.angle) : pt;

      // 6 bounding box faces for solid dark plastic housing (including internal cut caps!)
      const boxFaces: { faceId: FaceId; normal: Vec3; corners: Vec3[]; isInternal: boolean }[] = [
        {
          faceId: 0,
          normal: [0, 1, 0],
          corners: [
            [minX, maxY, minZ],
            [maxX, maxY, minZ],
            [maxX, maxY, maxZ],
            [minX, maxY, maxZ],
          ],
          isInternal: maxY < 0.999,
        },
        {
          faceId: 3,
          normal: [0, -1, 0],
          corners: [
            [minX, minY, maxZ],
            [maxX, minY, maxZ],
            [maxX, minY, minZ],
            [minX, minY, minZ],
          ],
          isInternal: minY > -0.999,
        },
        {
          faceId: 2,
          normal: [0, 0, 1],
          corners: [
            [minX, maxY, maxZ],
            [maxX, maxY, maxZ],
            [maxX, minY, maxZ],
            [minX, minY, maxZ],
          ],
          isInternal: maxZ < 0.999,
        },
        {
          faceId: 5,
          normal: [0, 0, -1],
          corners: [
            [maxX, maxY, minZ],
            [minX, maxY, minZ],
            [minX, minY, minZ],
            [maxX, minY, minZ],
          ],
          isInternal: minZ > -0.999,
        },
        {
          faceId: 1,
          normal: [1, 0, 0],
          corners: [
            [maxX, maxY, maxZ],
            [maxX, maxY, minZ],
            [maxX, minY, minZ],
            [maxX, minY, maxZ],
          ],
          isInternal: maxX < 0.999,
        },
        {
          faceId: 4,
          normal: [-1, 0, 0],
          corners: [
            [minX, maxY, minZ],
            [minX, maxY, maxZ],
            [minX, minY, maxZ],
            [minX, minY, minZ],
          ],
          isInternal: minX > -0.999,
        },
      ];

      const visibleFaces: {
        key: string;
        depth: number;
        housingPath: string;
        isInternal: boolean;
        stickers: { key: string; path: string; fill: string }[];
      }[] = [];

      for (const bf of boxFaces) {
        const worldN = xform(bf.normal);
        const rotN = rotateCamera(worldN, yaw, pitch);
        const centerPt: Vec3 = [
          (bf.corners[0][0] + bf.corners[2][0]) * 0.5,
          (bf.corners[0][1] + bf.corners[2][1]) * 0.5,
          (bf.corners[0][2] + bf.corners[2][2]) * 0.5,
        ];
        const rotCenter = rotateCamera(xform(centerPt), yaw, pitch);
        // Perspective visibility test: dot(rotN, camera - rotCenter) > 0
        const dotView =
          rotN[0] * -rotCenter[0] +
          rotN[1] * -rotCenter[1] +
          rotN[2] * (camDist - rotCenter[2]);
        if (dotView <= 0.01) continue;

        const projHousing = bf.corners.map((c) => projectPoint(xform(c)));
        const housingPath = buildRoundedQuadPath(projHousing, bf.isInternal ? 0.03 : 0.07);

        const stickers: { key: string; path: string; fill: string }[] = [];

        if (!bf.isInternal) {
          const basis = FACE_BASES[bf.faceId];
          const diffuse = Math.max(
            0,
            rotN[0] * lightDir[0] + rotN[1] * lightDir[1] + rotN[2] * lightDir[2]
          );
          const shadeFactor = 0.8 + diffuse * 0.24;
          const grid = displayState.faces[bf.faceId];

          const makePt = (a: number, b: number): Vec3 => [
            basis.n[0] * 1.01 + basis.u[0] * a + basis.v[0] * b,
            basis.n[1] * 1.01 + basis.u[1] * a + basis.v[1] * b,
            basis.n[2] * 1.01 + basis.u[2] * a + basis.v[2] * b,
          ];

          for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
              if (axis) {
                const layer = getStickerLayerOnAxis(bf.faceId, r, c, n, axis);
                if (layer < slab.minLayer || layer > slab.maxLayer) continue;
              }
              const u0 = -1 + c * step + inset;
              const u1 = -1 + (c + 1) * step - inset;
              const v0 = -1 + r * step + inset;
              const v1 = -1 + (r + 1) * step - inset;

              const pts: [number, number][] = [
                projectPoint(xform(makePt(u0, v0))),
                projectPoint(xform(makePt(u1, v0))),
                projectPoint(xform(makePt(u1, v1))),
                projectPoint(xform(makePt(u0, v1))),
              ];
              stickers.push({
                key: `${bf.faceId}-${r}-${c}`,
                path: buildRoundedQuadPath(pts, n >= 6 ? 0.14 : 0.2),
                fill: shadeHex(palette[grid[r][c]], shadeFactor),
              });
            }
          }
        }

        visibleFaces.push({
          key: `${slab.id}-${bf.faceId}`,
          depth: rotCenter[2],
          housingPath,
          isInternal: bf.isInternal,
          stickers,
        });
      }

      visibleFaces.sort((a, b) => a.depth - b.depth);
      return { id: slab.id, faces: visibleFaces };
    };

    // Fast path: no active turn animation -> single convex slab!
    if (!activeAnim) {
      return [buildSlabRender({ id: 'whole', minLayer: 0, maxLayer: n - 1, angle: 0 }, null)];
    }

    const { spec, progress } = activeAnim;
    const curAngle = spec.angle * progress;

    // Whole-cube rotation (x, y, z) -> single rotating slab!
    if (spec.minLayer === 0 && spec.maxLayer === n - 1) {
      return [
        buildSlabRender(
          { id: 'rot-all', minLayer: 0, maxLayer: n - 1, angle: curAngle },
          spec.axis
        ),
      ];
    }

    // Partition along spec.axis into convex slabs & BSP-order strictly back-to-front!
    const low: SlabDef | null =
      spec.minLayer > 0
        ? { id: 'low', minLayer: 0, maxLayer: spec.minLayer - 1, angle: 0 }
        : null;
    const mid: SlabDef = {
      id: 'mid',
      minLayer: spec.minLayer,
      maxLayer: spec.maxLayer,
      angle: curAngle,
    };
    const high: SlabDef | null =
      spec.maxLayer < n - 1
        ? { id: 'high', minLayer: spec.maxLayer + 1, maxLayer: n - 1, angle: 0 }
        : null;

    const camAxis =
      spec.axis === 'x' ? camLocal[0] : spec.axis === 'y' ? camLocal[1] : camLocal[2];
    const p1 = -1 + spec.minLayer * step; // plane between low & mid
    const p2 = -1 + (spec.maxLayer + 1) * step; // plane between mid & high

    const ordered: SlabDef[] = [];
    if (low && high) {
      // 3 slabs (M/E/S middle slice)
      if (camAxis >= p2) ordered.push(low, mid, high);
      else if (camAxis <= p1) ordered.push(high, mid, low);
      else ordered.push(low, high, mid);
    } else if (low) {
      // 2 slabs: low (stationary) & mid (high-side rotating) separated by p1
      if (camAxis >= p1) ordered.push(low, mid);
      else ordered.push(mid, low);
    } else if (high) {
      // 2 slabs: mid (low-side rotating) & high (stationary) separated by p2
      if (camAxis >= p2) ordered.push(mid, high);
      else ordered.push(high, mid);
    } else {
      ordered.push(mid);
    }

    return ordered.map((slab) => buildSlabRender(slab, spec.axis));
  }, [activeAnim, displayState, palette, yaw, pitch]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, yaw, pitch };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || !dragRef.current.active) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setYaw(dragRef.current.yaw + dx * 0.011);
    setPitch(Math.max(-1.35, Math.min(1.35, dragRef.current.pitch + dy * 0.011)));
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    dragRef.current.active = false;
  };

  const isMoved = Math.abs(yaw - defaultYaw) > 0.05 || Math.abs(pitch - defaultPitch) > 0.05;

  return (
    <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
      <svg
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className={`w-full h-full select-none ${interactive ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          if (interactive) {
            setYaw(defaultYaw);
            setPitch(defaultPitch);
          }
        }}
        aria-label={`Interactive 3D ${displayState.size}x${displayState.size} cube`}
      >
        <defs>
          <radialGradient id="cubeFloorShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,0,0,0.42)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        <ellipse cx={cx} cy={viewSize - 14} rx={68} ry={14} fill="url(#cubeFloorShadow)" />

        {renderedSlabs.map((slab) => (
          <g key={slab.id}>
            {slab.faces.map((face) => (
              <g key={face.key}>
                <path
                  d={face.housingPath}
                  fill={face.isInternal ? '#141822' : '#0c0f16'}
                  stroke="#07090e"
                  strokeWidth={face.isInternal ? 1.5 : 3}
                  strokeLinejoin="round"
                />
                {face.stickers.map((s) => (
                  <path
                    key={s.key}
                    d={s.path}
                    fill={s.fill}
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth={0.5}
                  />
                ))}
              </g>
            ))}
          </g>
        ))}
      </svg>

      {interactive && isMoved && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setYaw(defaultYaw);
            setPitch(defaultPitch);
          }}
          title="Reset 3D camera angle"
          className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer opacity-80 hover:opacity-100"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      )}
    </div>
  );
}
