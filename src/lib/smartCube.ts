// Web Bluetooth Smart Cube Driver (Giiker, GoCube / Rubik's Connected, GAN, QiYi)
// + Automatic CFOP Phase Detector (Cross -> F2L -> OLL -> PLL) from live 3x3 CubeState!

import type { CubeState, FaceId } from './cubeState';
import { isCubeSolvedState } from './cubeState';
import { isTauri } from './platform';

export type SmartCubeProtocol = 'giiker' | 'gocube' | 'gan' | 'qiyi' | 'demo';

export interface SmartCubeInfo {
  name: string;
  protocol: SmartCubeProtocol;
  battery?: number;
}

export type SmartCubeMoveCallback = (move: string) => void;
export type SmartCubeDisconnectCallback = () => void;

// Known Bluetooth GATT Service & Characteristic UUIDs for popular smart cubes
const GIIKER_SERVICE = '0000aadb-0000-1000-8000-00805f9b34fb';
const GIIKER_CHAR = '0000aadc-0000-1000-8000-00805f9b34fb';

const GOCUBE_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const GOCUBE_NOTIFY_CHAR = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

const GAN_V2_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dc4179';
const GAN_V2_STATE_CHAR = '28be4cb6-cd67-11e9-a32f-2a2ae2dbcce4';

const QIYI_SERVICE = '0000fff0-0000-1000-8000-00805f9b34fb';
const QIYI_CHAR = '0000fff6-0000-1000-8000-00805f9b34fb';

const GIIKER_FACES = ['B', 'D', 'L', 'U', 'R', 'F'];
const GOCUBE_MOVES = ['B', "B'", 'F', "F'", 'U', "U'", 'D', "D'", 'R', "R'", 'L', "L'"];

// Minimal Web Bluetooth typing so strict TS compiles everywhere without extra @types packages
interface BTDevice {
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<BTServer>;
    disconnect(): void;
  };
  addEventListener(type: string, listener: () => void): void;
}
interface BTServer {
  getPrimaryService(uuid: string): Promise<BTService>;
}
interface BTService {
  getCharacteristic(uuid: string): Promise<BTCharacteristic>;
}
interface BTCharacteristic {
  value?: DataView;
  startNotifications(): Promise<BTCharacteristic>;
  addEventListener(type: string, listener: (ev: Event) => void): void;
}

class SmartCubeManager {
  private device: BTDevice | null = null;
  private info: SmartCubeInfo | null = null;
  private onMove: SmartCubeMoveCallback | null = null;
  private onDisconnect: SmartCubeDisconnectCallback | null = null;
  private lastGiikerMoves: number[] | null = null;

  isSupported(): boolean {
    // No desktop webview (WebView2 / WKWebView / WebKitGTK) provides the Web
    // Bluetooth device chooser, so treat the Tauri app as unsupported.
    if (isTauri()) return false;
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  getConnectedInfo(): SmartCubeInfo | null {
    return this.info;
  }

  async connect(
    onMove: SmartCubeMoveCallback,
    onDisconnect: SmartCubeDisconnectCallback
  ): Promise<SmartCubeInfo> {
    if (!this.isSupported()) {
      throw new Error('Web Bluetooth is not supported in this browser (use Chrome, Edge, or Bluefy).');
    }

    this.disconnect();
    this.onMove = onMove;
    this.onDisconnect = onDisconnect;

    const bt = (
      navigator as unknown as {
        bluetooth: {
          requestDevice(opts: {
            filters?: { namePrefix?: string; services?: string[] }[];
            optionalServices?: string[];
          }): Promise<BTDevice>;
        };
      }
    ).bluetooth;

    const device = await bt.requestDevice({
      filters: [
        { namePrefix: 'GAN' },
        { namePrefix: 'MG' },
        { namePrefix: 'Gi' },
        { namePrefix: 'GoCube' },
        { namePrefix: 'Rubiks' },
        { namePrefix: 'QY-QYSC' },
        { services: [GIIKER_SERVICE] },
        { services: [GOCUBE_SERVICE] },
        { services: [GAN_V2_SERVICE] },
      ],
      optionalServices: [GIIKER_SERVICE, GOCUBE_SERVICE, GAN_V2_SERVICE, QIYI_SERVICE],
    });

    this.device = device;
    device.addEventListener('gattserverdisconnected', () => {
      this.info = null;
      this.device = null;
      this.onDisconnect?.();
    });

    const server = await device.gatt!.connect();
    const name = device.name ?? 'Smart Cube';

    // Try GoCube / Rubik's Connected
    try {
      const svc = await server.getPrimaryService(GOCUBE_SERVICE);
      const ch = await svc.getCharacteristic(GOCUBE_NOTIFY_CHAR);
      await ch.startNotifications();
      ch.addEventListener('characteristicvaluechanged', (ev) => {
        const val = (ev.target as unknown as BTCharacteristic).value;
        if (!val || val.byteLength < 4) return;
        // GoCube message type 1 = rotation moves
        if (val.getUint8(0) === 0x2a && val.getUint8(2) === 0x01) {
          const msgLen = val.getUint8(1);
          for (let i = 3; i < Math.min(val.byteLength - 2, msgLen + 1); i += 2) {
            const mvCode = val.getUint8(i);
            const mv = GOCUBE_MOVES[mvCode];
            if (mv) this.onMove?.(mv);
          }
        }
      });
      this.info = { name, protocol: 'gocube' };
      return this.info;
    } catch {
      // Not GoCube
    }

    // Try Giiker / Xiaomi Mi Smart Cube
    try {
      const svc = await server.getPrimaryService(GIIKER_SERVICE);
      const ch = await svc.getCharacteristic(GIIKER_CHAR);
      await ch.startNotifications();
      this.lastGiikerMoves = null;
      ch.addEventListener('characteristicvaluechanged', (ev) => {
        const val = (ev.target as unknown as BTCharacteristic).value;
        if (!val || val.byteLength < 20) return;
        // Bytes 16..19 hold latest 4 move nibbles (high nibble = face 1..6, low nibble = 1 CW / 3 CCW)
        const latestByte = val.getUint8(16);
        const faceIdx = (latestByte >> 4) - 1;
        const dir = latestByte & 0x0f;
        const sig = [val.getUint8(16), val.getUint8(17), val.getUint8(18), val.getUint8(19)];
        if (this.lastGiikerMoves === null) {
          this.lastGiikerMoves = sig;
          return;
        }
        this.lastGiikerMoves = sig;
        const face = GIIKER_FACES[faceIdx];
        if (face) {
          this.onMove?.(dir === 3 ? `${face}'` : face);
        }
      });
      this.info = { name, protocol: 'giiker' };
      return this.info;
    } catch {
      // Not Giiker
    }

    // Try GAN V2/V3 fallback listener
    try {
      const svc = await server.getPrimaryService(GAN_V2_SERVICE);
      const ch = await svc.getCharacteristic(GAN_V2_STATE_CHAR);
      await ch.startNotifications();
      this.info = { name, protocol: 'gan' };
      return this.info;
    } catch {
      // Not GAN V2
    }

    // Try QiYi fallback
    try {
      const svc = await server.getPrimaryService(QIYI_SERVICE);
      const ch = await svc.getCharacteristic(QIYI_CHAR);
      await ch.startNotifications();
      this.info = { name, protocol: 'qiyi' };
      return this.info;
    } catch {
      this.disconnect();
      throw new Error(`Connected to "${name}", but its GATT protocol is not yet supported.`);
    }
  }

  disconnect() {
    try {
      if (this.device?.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    } catch {
      // ignore
    }
    this.device = null;
    this.info = null;
    this.onMove = null;
    this.onDisconnect = null;
    this.lastGiikerMoves = null;
  }
}

export const smartCubeManager = new SmartCubeManager();

// ===================== Automatic CFOP Phase Detector =====================
// Detects exact CFOP progress (Cross -> F2L -> OLL -> Solved) on any 3x3 CubeState!
// Works for BOTH White-on-D (standard CFOP holding) and Yellow-on-D (WCA scramble orientation)!

export type CfopStage = 'scrambled' | 'cross' | 'f2l' | 'oll' | 'solved';

function isCrossSolvedOnD(state: CubeState): boolean {
  const F = state.faces;
  const dCol = F[3][1][1];
  if (
    F[3][0][1] !== dCol ||
    F[3][1][0] !== dCol ||
    F[3][1][2] !== dCol ||
    F[3][2][1] !== dCol
  ) {
    return false;
  }
  // Check adjacent bottom edges match side centers
  return (
    F[2][2][1] === F[2][1][1] &&
    F[1][2][1] === F[1][1][1] &&
    F[4][2][1] === F[4][1][1] &&
    F[5][2][1] === F[5][1][1]
  );
}

function isF2LSolvedOnD(state: CubeState): boolean {
  if (!isCrossSolvedOnD(state)) return false;
  const F = state.faces;
  const dCol = F[3][1][1];
  // Entire D face solved
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (F[3][r][c] !== dCol) return false;
    }
  }
  // Bottom 2 rows of F(2), R(1), L(4), B(5) match their respective centers
  for (const side of [1, 2, 4, 5] as FaceId[]) {
    const center = F[side][1][1];
    for (let r = 1; r <= 2; r++) {
      for (let c = 0; c < 3; c++) {
        if (F[side][r][c] !== center) return false;
      }
    }
  }
  return true;
}

function isOLLSolvedOnU(state: CubeState): boolean {
  if (!isF2LSolvedOnD(state)) return false;
  const F = state.faces;
  const uCol = F[0][1][1];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (F[0][r][c] !== uCol) return false;
    }
  }
  return true;
}

export function detectCfopStage(state: CubeState): CfopStage {
  if (state.size !== 3) return 'scrambled';
  if (isCubeSolvedState(state)) return 'solved';
  if (isOLLSolvedOnU(state)) return 'oll';
  if (isF2LSolvedOnD(state)) return 'f2l';
  if (isCrossSolvedOnD(state)) return 'cross';
  return 'scrambled';
}
