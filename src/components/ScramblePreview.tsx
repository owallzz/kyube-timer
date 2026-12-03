import { useMemo } from 'react';
import type { ColorSchemeId, PreviewMode, PuzzleType } from '../types';
import { getPuzzleMeta } from '../lib/scrambler';
import {
  MEGAMINX_COLORS,
  PYRAMINX_COLORS,
  SQ1_PIECES,
  getFaceColors,
  simulateClockScramble,
  simulateCubeScramble,
  simulateMegaminxScramble,
  simulatePyraminxScramble,
  simulateSkewbScramble,
  simulateSq1Scramble,
} from '../lib/cubeState';
import { Cube3DView } from './Cube3DView';

interface ScramblePreviewProps {
  puzzle: PuzzleType;
  scramble: string;
  mode?: PreviewMode;
  colorScheme?: ColorSchemeId;
  interactive3D?: boolean;
  autoOrbit3D?: boolean;
  animateDurationMs?: number;
  className?: string;
  compact?: boolean;
}

function CubePreview({
  size,
  scramble,
  colorScheme = 'wca',
}: {
  size: number;
  scramble: string;
  colorScheme?: ColorSchemeId;
}) {
  const state = useMemo(() => simulateCubeScramble(size, scramble), [size, scramble]);
  const palette = getFaceColors(colorScheme);

  const faceSize = 54;
  const gap = 4;
  const pad = 6;
  const cell = faceSize / size;
  const stickerGap = size >= 6 ? 0.7 : size >= 4 ? 1.1 : 1.6;
  const radius = size >= 6 ? 1 : size >= 4 ? 1.5 : 2.5;

  // Layout positions (grid col, grid row)
  const positions: { faceIdx: number; gx: number; gy: number }[] = [
    { faceIdx: 0, gx: 1, gy: 0 }, // U
    { faceIdx: 4, gx: 0, gy: 1 }, // L
    { faceIdx: 2, gx: 1, gy: 1 }, // F
    { faceIdx: 1, gx: 2, gy: 1 }, // R
    { faceIdx: 5, gx: 3, gy: 1 }, // B
    { faceIdx: 3, gx: 1, gy: 2 }, // D
  ];

  const width = pad * 2 + faceSize * 4 + gap * 3;
  const height = pad * 2 + faceSize * 3 + gap * 2;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full select-none" aria-label={`${size}x${size} scramble preview`}>
      {positions.map(({ faceIdx, gx, gy }) => {
        const ox = pad + gx * (faceSize + gap);
        const oy = pad + gy * (faceSize + gap);
        const grid = state.faces[faceIdx];
        return (
          <g key={faceIdx} transform={`translate(${ox}, ${oy})`}>
            <rect
              x={-1}
              y={-1}
              width={faceSize + 2}
              height={faceSize + 2}
              rx={3}
              fill="rgba(0,0,0,0.45)"
            />
            {grid.map((row, r) =>
              row.map((colorId, c) => (
                <rect
                  key={`${r}-${c}`}
                  x={c * cell + stickerGap / 2}
                  y={r * cell + stickerGap / 2}
                  width={cell - stickerGap}
                  height={cell - stickerGap}
                  rx={radius}
                  fill={palette[colorId]}
                />
              ))
            )}
          </g>
        );
      })}
    </svg>
  );
}

function PyraminxPreview({ scramble }: { scramble: string }) {
  const state = useMemo(() => simulatePyraminxScramble(scramble), [scramble]);
  const s = 26; // small triangle side
  const h = (s * Math.sqrt(3)) / 2;

  // Render an upright triangle face of 9 sub-triangles with top apex at (ox, oy)
  const renderFace = (faceIdx: number, ox: number, oy: number, inverted = false) => {
    const colors = state.faces[faceIdx];
    const dir = inverted ? -1 : 1;

    // 9 sub-triangles in 3 rows:
    // Row 0: [0]
    // Row 1: [1(up), 2(down), 3(up)]
    // Row 2: [4(up), 5(down), 6(up), 7(down), 8(up)]
    const tris: { idx: number; pts: [number, number][] }[] = [];
    let idx = 0;
    for (let row = 0; row < 3; row++) {
      const yTop = oy + dir * row * h;
      const yBot = oy + dir * (row + 1) * h;
      const xStart = ox - ((row + 1) * s) / 2;
      const count = row * 2 + 1;
      for (let k = 0; k < count; k++) {
        const isUp = k % 2 === 0;
        const col = Math.floor(k / 2);
        if (isUp) {
          const xMid = xStart + col * s + s / 2;
          tris.push({
            idx,
            pts: [
              [xMid, yTop],
              [xMid - s / 2, yBot],
              [xMid + s / 2, yBot],
            ],
          });
        } else {
          const xLeft = xStart + col * s + s / 2;
          tris.push({
            idx,
            pts: [
              [xLeft, yTop],
              [xLeft + s, yTop],
              [xLeft + s / 2, yBot],
            ],
          });
        }
        idx++;
      }
    }

    return (
      <g key={faceIdx}>
        {tris.map((t) => (
          <polygon
            key={t.idx}
            points={t.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
            fill={PYRAMINX_COLORS[colors[t.idx]]}
            stroke="#0b0d12"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        ))}
      </g>
    );
  };

  const cx = 128;
  const topY = 12;
  const bigW = s * 3;
  const bigH = h * 3;

  return (
    <svg viewBox="0 0 256 170" className="w-full h-full select-none" aria-label="Pyraminx scramble preview">
      {/* L face (left) */}
      {renderFace(1, cx - bigW / 2 - 4, topY + bigH, true)}
      {/* F face (center upright) */}
      {renderFace(0, cx, topY, false)}
      {/* R face (right) */}
      {renderFace(2, cx + bigW / 2 + 4, topY + bigH, true)}
      {/* D face (bottom inverted) */}
      {renderFace(3, cx, topY + bigH * 2 + 6, true)}
    </svg>
  );
}

function ClockPreview({ scramble }: { scramble: string }) {
  const state = useMemo(() => simulateClockScramble(scramble), [scramble]);

  const renderSide = (dials: number[], cx: number, cy: number, isBack: boolean) => {
    const faceR = 54;
    const dialR = 12.5;
    const spacing = 29;
    return (
      <g>
        <circle
          cx={cx}
          cy={cy}
          r={faceR}
          fill={isBack ? '#1e293b' : '#334155'}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={2}
        />
        {dials.map((hour, idx) => {
          const r = Math.floor(idx / 3) - 1;
          const c = (idx % 3) - 1;
          const dx = cx + c * spacing;
          const dy = cy + r * spacing;
          const angle = ((hour % 12) * 30 - 90) * (Math.PI / 180);
          const hx = dx + Math.cos(angle) * (dialR - 3);
          const hy = dy + Math.sin(angle) * (dialR - 3);
          const is12 = hour % 12 === 0;
          return (
            <g key={idx}>
              <circle
                cx={dx}
                cy={dy}
                r={dialR}
                fill={isBack ? '#e2e8f0' : '#0f172a'}
                stroke={is12 ? '#ef4444' : 'rgba(148,163,184,0.45)'}
                strokeWidth={1.3}
              />
              {/* 12 o'clock tick */}
              <circle cx={dx} cy={dy - dialR + 2.2} r={1.2} fill="#ef4444" />
              {/* Clock hand */}
              <line
                x1={dx}
                y1={dy}
                x2={hx}
                y2={hy}
                stroke={isBack ? '#0f172a' : '#f8fafc'}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              <circle cx={dx} cy={dy} r={2} fill="#f59e0b" />
            </g>
          );
        })}
        <text
          x={cx}
          y={cy + faceR + 13}
          textAnchor="middle"
          fontSize="9"
          fill="currentColor"
          opacity="0.6"
        >
          {isBack ? 'BACK' : 'FRONT'}
        </text>
      </g>
    );
  };

  return (
    <svg viewBox="0 0 250 140" className="w-full h-full select-none" aria-label="Clock scramble preview">
      {renderSide(state.front, 64, 62, false)}
      {renderSide(state.back, 186, 62, true)}
    </svg>
  );
}

function SkewbPreview({
  scramble,
  colorScheme = 'wca',
}: {
  scramble: string;
  colorScheme?: ColorSchemeId;
}) {
  const state = useMemo(() => simulateSkewbScramble(scramble), [scramble]);
  const palette = getFaceColors(colorScheme);
  const s = 48;
  const gap = 4;
  const pad = 6;
  const positions = [
    { faceIdx: 0, gx: 1, gy: 0 }, // U
    { faceIdx: 4, gx: 0, gy: 1 }, // L
    { faceIdx: 2, gx: 1, gy: 1 }, // F
    { faceIdx: 1, gx: 2, gy: 1 }, // R
    { faceIdx: 5, gx: 3, gy: 1 }, // B
    { faceIdx: 3, gx: 1, gy: 2 }, // D
  ];

  const width = pad * 2 + s * 4 + gap * 3;
  const height = pad * 2 + s * 3 + gap * 2;
  const h = s / 2;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full select-none" aria-label="Skewb scramble preview">
      {positions.map(({ faceIdx, gx, gy }) => {
        const ox = pad + gx * (s + gap);
        const oy = pad + gy * (s + gap);
        const f = state.faces[faceIdx];
        return (
          <g key={faceIdx} transform={`translate(${ox}, ${oy})`}>
            {/* 4 corners */}
            <polygon points={`0,0 ${h},0 0,${h}`} fill={palette[f[1]]} stroke="#0b0d12" strokeWidth={1.5} />
            <polygon points={`${h},0 ${s},0 ${s},${h}`} fill={palette[f[2]]} stroke="#0b0d12" strokeWidth={1.5} />
            <polygon points={`${s},${h} ${s},${s} ${h},${s}`} fill={palette[f[3]]} stroke="#0b0d12" strokeWidth={1.5} />
            <polygon points={`0,${h} ${h},${s} 0,${s}`} fill={palette[f[4]]} stroke="#0b0d12" strokeWidth={1.5} />
            {/* Center diamond */}
            <polygon
              points={`${h},0 ${s},${h} ${h},${s} 0,${h}`}
              fill={palette[f[0]]}
              stroke="#0b0d12"
              strokeWidth={1.5}
            />
          </g>
        );
      })}
    </svg>
  );
}

function Sq1Preview({ scramble }: { scramble: string }) {
  const state = useMemo(() => simulateSq1Scramble(scramble), [scramble]);

  const renderLayer = (slots: number[], cx: number, cy: number, label: string) => {
    const rInner = 40;
    const rOuter = 47;

    // Extract contiguous piece segments
    const segments: { pieceId: number; start: number; span: number }[] = [];
    let i = 0;
    while (i < 12) {
      const id = slots[i];
      let span = 1;
      if (i + 1 < 12 && slots[i + 1] === id) span = 2;
      segments.push({ pieceId: id, start: i, span });
      i += span;
    }

    const toXY = (deg: number, r: number): [number, number] => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
    };

    return (
      <g>
        {segments.map((seg, idx) => {
          const piece = SQ1_PIECES[seg.pieceId] ?? SQ1_PIECES[0];
          const a0 = seg.start * 30 - 15;
          const a1 = (seg.start + seg.span) * 30 - 15;
          const [x0, y0] = toXY(a0, rInner);
          const [x1, y1] = toXY(a1, rInner);
          const [ox0, oy0] = toXY(a0, rOuter);
          const [ox1, oy1] = toXY(a1, rOuter);

          const isCorner = seg.span === 2;
          const midA = (a0 + a1) / 2;
          const cornerR = rInner * 1.15;
          const outerCornerR = rOuter * 1.15;
          const [mx, my] = toXY(midA, cornerR);
          const [omx, omy] = toXY(midA, outerCornerR);

          const topPts = isCorner
            ? `${cx},${cy} ${x0.toFixed(1)},${y0.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
            : `${cx},${cy} ${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;

          return (
            <g key={idx}>
              <polygon points={topPts} fill={piece.topColor} stroke="#0b0d12" strokeWidth={1.4} />
              {isCorner ? (
                <>
                  <polygon
                    points={`${x0.toFixed(1)},${y0.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)} ${omx.toFixed(1)},${omy.toFixed(1)} ${ox0.toFixed(1)},${oy0.toFixed(1)}`}
                    fill={piece.sideA}
                    stroke="#0b0d12"
                    strokeWidth={1.1}
                  />
                  <polygon
                    points={`${mx.toFixed(1)},${my.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${ox1.toFixed(1)},${oy1.toFixed(1)} ${omx.toFixed(1)},${omy.toFixed(1)}`}
                    fill={piece.sideB ?? piece.sideA}
                    stroke="#0b0d12"
                    strokeWidth={1.1}
                  />
                </>
              ) : (
                <polygon
                  points={`${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${ox1.toFixed(1)},${oy1.toFixed(1)} ${ox0.toFixed(1)},${oy0.toFixed(1)}`}
                  fill={piece.sideA}
                  stroke="#0b0d12"
                  strokeWidth={1.1}
                />
              )}
            </g>
          );
        })}
        {/* Slice line */}
        <line
          x1={cx - 4}
          y1={cy - 54}
          x2={cx + 4}
          y2={cy + 54}
          stroke="#ef4444"
          strokeWidth={1.4}
          strokeDasharray="3 3"
          opacity={0.75}
        />
        <text x={cx} y={cy + 65} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.6">
          {label}
        </text>
      </g>
    );
  };

  return (
    <svg viewBox="0 0 250 144" className="w-full h-full select-none" aria-label="Square-1 scramble preview">
      {renderLayer(state.top, 65, 64, 'TOP (U)')}
      {renderLayer(state.bottom, 185, 64, 'BOTTOM (D)')}
    </svg>
  );
}

function MegaminxPreview({ scramble }: { scramble: string }) {
  // True 12-face x 11-sticker (132 stickers total) Megaminx net renderer!
  const state = useMemo(() => simulateMegaminxScramble(scramble), [scramble]);

  const pt = (cx: number, cy: number, r: number, deg: number): [number, number] => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
  };

  const lerp = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];

  const fmtPts = (pts: [number, number][]) =>
    pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const renderFace = (faceIdx: number, cx: number, cy: number, R: number, rotDeg: number) => {
    const f = state.faces[faceIdx];
    const outer = [0, 1, 2, 3, 4].map((i) => pt(cx, cy, R, rotDeg + i * 72));
    const inner = [0, 1, 2, 3, 4].map((i) => pt(cx, cy, R * 0.44, rotDeg + i * 72));

    const pieces: { key: string; pts: [number, number][]; color: string }[] = [];

    // 5 corners (even indices 0,2,4,6,8) & 5 edges (odd indices 1,3,5,7,9)
    for (let i = 0; i < 5; i++) {
      const next = (i + 1) % 5;
      const prev = (i + 4) % 5;

      const oCurr = outer[i];
      const oPrevMid = lerp(outer[prev], oCurr, 0.64);
      const oNextMid = lerp(oCurr, outer[next], 0.36);
      const iCurr = inner[i];

      // Corner kite at vertex i
      pieces.push({
        key: `c${i}`,
        pts: [oCurr, oNextMid, iCurr, oPrevMid],
        color: MEGAMINX_COLORS[f[i * 2]],
      });

      // Edge trapezoid between vertex i and next
      const eStart = lerp(outer[i], outer[next], 0.36);
      const eEnd = lerp(outer[i], outer[next], 0.64);
      pieces.push({
        key: `e${i}`,
        pts: [eStart, eEnd, inner[next], inner[i]],
        color: MEGAMINX_COLORS[f[i * 2 + 1]],
      });
    }

    return (
      <g key={faceIdx}>
        {pieces.map((p) => (
          <polygon
            key={p.key}
            points={fmtPts(p.pts)}
            fill={p.color}
            stroke="#0b0d12"
            strokeWidth={0.9}
            strokeLinejoin="round"
          />
        ))}
        {/* Center pentagon */}
        <polygon
          points={fmtPts(inner)}
          fill={MEGAMINX_COLORS[f[10]]}
          stroke="#0b0d12"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </g>
    );
  };

  const R = 21;
  const dist = 36.5;

  const renderHemisphere = (
    cx: number,
    cy: number,
    centerFace: number,
    ringFaces: number[],
    baseRot: number
  ) => (
    <g>
      {renderFace(centerFace, cx, cy, R, baseRot)}
      {ringFaces.map((fIdx, i) => {
        const angle = baseRot + 36 + i * 72;
        const [px, py] = pt(cx, cy, dist, angle);
        return renderFace(fIdx, px, py, R, angle + 180);
      })}
    </g>
  );

  return (
    <svg viewBox="0 0 260 132" className="w-full h-full select-none" aria-label="Megaminx 132-sticker scramble preview">
      {/* Top hemisphere: U(0) surrounded by BR(3), R(2), F(1), L(5), BL(4) */}
      {renderHemisphere(68, 66, 0, [3, 2, 1, 5, 4], 0)}
      {/* Bottom hemisphere: D(6) surrounded by DBR(8), DR(7), DF(11), DL(10), DBL(9) */}
      {renderHemisphere(192, 66, 6, [8, 7, 11, 10, 9], 36)}
    </svg>
  );
}

export function ScramblePreview({
  puzzle,
  scramble,
  mode = '2d',
  colorScheme = 'wca',
  interactive3D = false,
  autoOrbit3D = false,
  animateDurationMs = 260,
  className = '',
  compact,
}: ScramblePreviewProps) {
  const meta = getPuzzleMeta(puzzle);
  const use3D = mode === '3d' && meta.previewKind === 'cube';

  return (
    <div
      className={`flex items-center justify-center ${
        compact ? (use3D ? 'h-24 w-28' : 'h-24 w-36') : 'w-full h-full'
      } ${className}`}
    >
      {meta.previewKind === 'cube' &&
        (use3D ? (
          <Cube3DView
            size={meta.cubeSize ?? 3}
            scramble={scramble}
            colorScheme={colorScheme}
            interactive={interactive3D}
            autoOrbit={autoOrbit3D}
            animateDurationMs={animateDurationMs}
          />
        ) : (
          <CubePreview size={meta.cubeSize ?? 3} scramble={scramble} colorScheme={colorScheme} />
        ))}
      {meta.previewKind === 'pyraminx' && <PyraminxPreview scramble={scramble} />}
      {meta.previewKind === 'clock' && <ClockPreview scramble={scramble} />}
      {meta.previewKind === 'skewb' && <SkewbPreview scramble={scramble} colorScheme={colorScheme} />}
      {meta.previewKind === 'sq1' && <Sq1Preview scramble={scramble} />}
      {meta.previewKind === 'megaminx' && <MegaminxPreview scramble={scramble} />}
    </div>
  );
}
