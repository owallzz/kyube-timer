import { useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ColorSchemeId } from '../types';
import { getFaceColors, simulateCubeScramble, type CubeState, type FaceId } from '../lib/cubeState';

interface Cube3DViewProps {
  size: number;
  scramble?: string;
  stateOverride?: CubeState;
  colorScheme?: ColorSchemeId;
  interactive?: boolean;
  className?: string;
  defaultYaw?: number;
  defaultPitch?: number;
}

type Vec3 = [number, number, number];

// Face basis vectors: center normal, right (+col), down (+row) in right-handed 3D space (X right, Y up, Z toward viewer)
// Matches WCA net orientation:
// U (0): top (+Y), col left->right (+X), row back->front (+Z)
// R (1): right (+X), col front->back (-Z), row top->bottom (-Y)
// F (2): front (+Z), col left->right (+X), row top->bottom (-Y)
// D (3): bottom (-Y), col left->right (+X), row front->back (-Z)
// L (4): left (-X), col back->front (+Z), row top->bottom (-Y)
// B (5): back (-Z), col right->left (-X), row top->bottom (-Y)
const FACE_BASES: Record<FaceId, { n: Vec3; u: Vec3; v: Vec3 }> = {
  0: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] }, // U
  1: { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0] }, // R
  2: { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0] }, // F
  3: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1] }, // D
  4: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0] }, // L
  5: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0] }, // B
};

function rotatePoint([x, y, z]: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  // Rotate around Y (yaw)
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y1 = y;

  // Rotate around X (pitch)
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
  return [x1, y2, z2];
}

function buildRoundedQuadPath(
  pts: [number, number][],
  cornerFrac = 0.17
): string {
  // Creates a smooth rounded-corner quad SVG path from 4 projected 2D points
  const segments: string[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const sx = curr[0] + (prev[0] - curr[0]) * cornerFrac;
    const sy = curr[1] + (prev[1] - curr[1]) * cornerFrac;
    const ex = curr[0] + (next[0] - curr[0]) * cornerFrac;
    const ey = curr[1] + (next[1] - curr[1]) * cornerFrac;
    if (i === 0) {
      segments.push(`M ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    } else {
      segments.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    }
    segments.push(`Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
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

export function Cube3DView({
  size,
  scramble = '',
  stateOverride,
  colorScheme = 'wca',
  interactive = false,
  className = '',
  defaultYaw = -0.58,
  defaultPitch = 0.44,
}: Cube3DViewProps) {
  const palette = getFaceColors(colorScheme);
  const [yaw, setYaw] = useState(defaultYaw);
  const [pitch, setPitch] = useState(defaultPitch);
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: defaultYaw,
    pitch: defaultPitch,
  });

  const cubeState = useMemo(
    () => stateOverride ?? simulateCubeScramble(size, scramble),
    [size, scramble, stateOverride]
  );

  // Perspective camera parameters
  const viewSize = 220;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const fov = 320;
  const camDist = 4.6;

  const project = (pt: Vec3): [number, number, number] => {
    const [rx, ry, rz] = rotatePoint(pt, yaw, pitch);
    const z = camDist - rz;
    const scale = fov / z;
    return [cx + rx * scale, cy - ry * scale, rz];
  };

  // Build visible faces sorted back-to-front
  const renderedFaces = useMemo(() => {
    const n = cubeState.size;
    const step = 2 / n;
    const inset = step * (n >= 6 ? 0.08 : n >= 4 ? 0.095 : 0.11);
    const facesOut: {
      faceId: FaceId;
      depth: number;
      housingPts: string;
      stickers: { key: string; pts: string; fill: string }[];
    }[] = [];

    // Light direction (top-front-left studio key light)
    const lightDir: Vec3 = [-0.28, 0.72, 0.63];

    for (let f = 0; f < 6; f++) {
      const faceId = f as FaceId;
      const basis = FACE_BASES[faceId];
      const rotN = rotatePoint(basis.n, yaw, pitch);
      // Perspective back-face culling: dot(rotN, viewVector) > 0 where viewVector = (0,0,camDist) - rotN
      const dotView = rotN[2] * camDist - (rotN[0] ** 2 + rotN[1] ** 2 + rotN[2] ** 2);
      if (dotView <= 0.02) continue;

      // Subtle directional lighting factor
      const diffuse = Math.max(0, rotN[0] * lightDir[0] + rotN[1] * lightDir[1] + rotN[2] * lightDir[2]);
      const shadeFactor = 0.8 + diffuse * 0.24;

      const makeCorner = (a: number, b: number, lift = 0): Vec3 => [
        basis.n[0] * (1 + lift) + basis.u[0] * a + basis.v[0] * b,
        basis.n[1] * (1 + lift) + basis.u[1] * a + basis.v[1] * b,
        basis.n[2] * (1 + lift) + basis.u[2] * a + basis.v[2] * b,
      ];

      // Matte dark magnetic cube housing with smooth bevelled corners
      const hCorners: [number, number][] = [
        project(makeCorner(-1, -1)),
        project(makeCorner(1, -1)),
        project(makeCorner(1, 1)),
        project(makeCorner(-1, 1)),
      ].map(([px, py]) => [px, py]);
      const housingPts = buildRoundedQuadPath(hCorners, 0.08);

      const stickers: { key: string; pts: string; fill: string }[] = [];
      const grid = cubeState.faces[faceId];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const u0 = -1 + c * step + inset;
          const u1 = -1 + (c + 1) * step - inset;
          const v0 = -1 + r * step + inset;
          const v1 = -1 + (r + 1) * step - inset;

          const p0 = project(makeCorner(u0, v0, 0.01));
          const p1 = project(makeCorner(u1, v0, 0.01));
          const p2 = project(makeCorner(u1, v1, 0.01));
          const p3 = project(makeCorner(u0, v1, 0.01));

          stickers.push({
            key: `${r}-${c}`,
            pts: buildRoundedQuadPath(
              [
                [p0[0], p0[1]],
                [p1[0], p1[1]],
                [p2[0], p2[1]],
                [p3[0], p3[1]],
              ],
              n >= 6 ? 0.14 : 0.2
            ),
            fill: shadeHex(palette[grid[r][c]], shadeFactor),
          });
        }
      }

      facesOut.push({
        faceId,
        depth: rotN[2],
        housingPts,
        stickers,
      });
    }

    facesOut.sort((a, b) => a.depth - b.depth);
    return facesOut;
  }, [cubeState, palette, yaw, pitch]);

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
        aria-label={`Interactive 3D ${cubeState.size}x${cubeState.size} cube`}
      >
        <defs>
          <radialGradient id="cubeFloorShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,0,0,0.42)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        {/* Soft diffused floor contact shadow */}
        <ellipse cx={cx} cy={viewSize - 14} rx={68} ry={14} fill="url(#cubeFloorShadow)" />

        {renderedFaces.map((face) => (
          <g key={face.faceId}>
            <path
              d={face.housingPts}
              fill="#0c0f16"
              stroke="#07090e"
              strokeWidth={3}
              strokeLinejoin="round"
            />
            {face.stickers.map((s) => (
              <path
                key={s.key}
                d={s.pts}
                fill={s.fill}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={0.5}
              />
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
