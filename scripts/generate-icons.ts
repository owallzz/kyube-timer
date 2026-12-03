import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Pure-TypeScript anti-aliased PNG renderer for the Kyube Timer isometric 3x3 cube icon
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function encodePNG(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, width, false);
  iv.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  const chunks = [
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', new Uint8Array(0)),
  ];
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

type RGB = [number, number, number];

function sampleIcon(u: number, v: number, maskable: boolean): [number, number, number, number] {
  // u, v in [-1, 1]
  // Background gradient
  const t = Math.max(0, Math.min(1, (u + v + 2) / 4));
  let r = 23 + (11 - 23) * t;
  let g = 25 + (13 - 25) * t;
  let b = 35 + (18 - 35) * t;
  let a = 255;

  if (!maskable) {
    // Rounded rect mask (radius 0.44 in [-1,1] space)
    const rad = 0.44;
    const ax = Math.max(Math.abs(u) - (1 - rad), 0);
    const ay = Math.max(Math.abs(v) - (1 - rad), 0);
    const dist = Math.hypot(ax, ay) - rad;
    if (dist > 0.01) return [0, 0, 0, 0];
    if (dist > -0.01) {
      a = Math.round(255 * (0.5 - dist / 0.02));
    }
  }

  // Scale cube slightly smaller for maskable safe area
  const scale = maskable ? 0.72 : 0.88;
  const x = u / scale;
  const y = (v - 0.015) / scale;

  // Isometric cube projection:
  // Hexagon vertices with R = 0.62
  const R = 0.62;
  const dx = x / (R * 0.8660254); // cos(30)
  const dy = y / R;

  // Check top face: p, q in [0, 1]
  // Top face maps (p, q) -> dx = p - q, dy = -1 + 0.5*(p + q)
  // => p + q = 2*(dy + 1), p - q = dx
  const topP = dy + 1 + 0.5 * dx;
  const topQ = dy + 1 - 0.5 * dx;

  // Left face: u_l in [0, 1] (left to center), v_l in [0, 1] (top to bottom)
  // dx = -1 + u_l, dy = -0.5 + 0.5*u_l + v_l
  const leftU = dx + 1;
  const leftV = dy + 0.5 - 0.5 * leftU;

  // Right face: u_r in [0, 1] (center to right), v_r in [0, 1] (top to bottom)
  // dx = u_r, dy = -0.5*u_r + v_r
  const rightU = dx;
  const rightV = dy + 0.5 * rightU;

  const gridEdge = 0.048;

  const drawFace = (fu: number, fv: number, color: RGB, centerHighlight?: RGB): boolean => {
    if (fu < 0 || fu > 1 || fv < 0 || fv > 1) return false;
    const cu = fu * 3;
    const cv = fv * 3;
    const cellU = Math.floor(cu);
    const cellV = Math.floor(cv);
    const fracU = cu - cellU;
    const fracV = cv - cellV;

    // Outer border or inner cell gap
    if (
      fu < gridEdge * 0.55 ||
      fu > 1 - gridEdge * 0.55 ||
      fv < gridEdge * 0.55 ||
      fv > 1 - gridEdge * 0.55 ||
      fracU < gridEdge ||
      fracU > 1 - gridEdge ||
      fracV < gridEdge ||
      fracV > 1 - gridEdge
    ) {
      r = 11;
      g = 13;
      b = 18;
      return true;
    }

    const col = centerHighlight && cellU === 1 && cellV === 1 ? centerHighlight : color;
    const shade = 0.92 + 0.14 * (1 - (fu + fv) * 0.5);
    r = Math.min(255, col[0] * shade);
    g = Math.min(255, col[1] * shade);
    b = Math.min(255, col[2] * shade);
    return true;
  };

  if (drawFace(topP, topQ, [241, 245, 249], [251, 191, 36])) {
    return [r, g, b, a];
  }
  if (drawFace(leftU, leftV, [139, 92, 246])) {
    return [r, g, b, a];
  }
  if (drawFace(rightU, rightV, [16, 185, 129])) {
    return [r, g, b, a];
  }

  return [r, g, b, a];
}

function renderIcon(size: number, maskable: boolean): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  const ss = 3; // 3x3 supersampling for razor-sharp edges
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = ((px + (sx + 0.5) / ss) / size) * 2 - 1;
          const v = ((py + (sy + 0.5) / ss) / size) * 2 - 1;
          const [r, g, b, a] = sampleIcon(u, v, maskable);
          sr += r;
          sg += g;
          sb += b;
          sa += a;
        }
      }
      const n = ss * ss;
      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(sr / n);
      rgba[idx + 1] = Math.round(sg / n);
      rgba[idx + 2] = Math.round(sb / n);
      rgba[idx + 3] = Math.round(sa / n);
    }
  }
  return encodePNG(size, size, rgba);
}

const outDir = join(process.cwd(), 'public');
mkdirSync(outDir, { recursive: true });

writeFileSync(join(outDir, 'pwa-192x192.png'), renderIcon(192, false));
writeFileSync(join(outDir, 'pwa-512x512.png'), renderIcon(512, false));
writeFileSync(join(outDir, 'pwa-maskable-512x512.png'), renderIcon(512, true));
writeFileSync(join(outDir, 'apple-touch-icon.png'), renderIcon(180, true));

console.log('Generated PWA PNG icons in public/');
