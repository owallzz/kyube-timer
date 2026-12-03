export type Penalty = 'OK' | '+2' | 'DNF';

export type PuzzleType =
  | '333'
  | '222'
  | '444'
  | '555'
  | '666'
  | '777'
  | '333oh'
  | '333bld'
  | 'pyram'
  | 'minx'
  | 'skewb'
  | 'sq1'
  | 'clock'
  | '333_2gen'
  | '333_3gen'
  | '333_mu'
  | '333_ll'
  | '333_f2l';

export interface PuzzleMeta {
  id: PuzzleType;
  name: string;
  shortName: string;
  category: 'WCA Cubes' | 'WCA Side Events' | '3x3 Training';
  cubeSize?: number;
  previewKind: 'cube' | 'pyraminx' | 'clock' | 'skewb' | 'megaminx' | 'sq1';
}

export interface Solve {
  id: string;
  /** Raw solve duration in milliseconds (before +2 penalty) */
  time: number;
  penalty: Penalty;
  scramble: string;
  puzzle: PuzzleType;
  timestamp: number;
  comment?: string;
  /** Cumulative phase split timestamps in ms (e.g. [cross, f2l, oll, pll]) */
  splits?: number[];
  /** Inspection time used in ms, if inspection was active */
  inspectionTime?: number;
  /** Optional SpeedCubeDB-style move reconstruction with // comments */
  reconstruction?: string;
}

export interface Session {
  id: string;
  name: string;
  puzzle: PuzzleType;
  createdAt: number;
  solves: Solve[];
}

export type ThemeId =
  | 'obsidian'
  | 'midnight'
  | 'oled'
  | 'emerald'
  | 'nordic'
  | 'paper';

export type TimerUpdateMode = 'live' | 'seconds' | 'hidden';
export type TimerInputMode = 'timer' | 'manual' | 'stackmat';
export type PreviewMode = '2d' | '3d';
export type TouchpadMode = 'single' | 'two-hand';
export type ColorSchemeId = 'wca' | 'high-contrast' | 'pastel' | 'colorblind';

export interface AlgMasteryRecord {
  status: 'unseen' | 'learning' | 'mastered';
  times: number[]; // recent drill execution times in ms
}

export interface Settings {
  theme: ThemeId;
  /** Stackmat hold delay in ms (0, 150, 300, 550, 1000) */
  holdDelay: number;
  /** Cooldown after stopping timer in ms to prevent accidental restarts */
  stopCooldown: number;
  /** Decimal places: 2 (0.00) or 3 (0.000) */
  decimals: 2 | 3;
  /** Enable WCA 15s inspection countdown */
  inspectionEnabled: boolean;
  /** Speak "8 seconds" and "12 seconds" during inspection */
  inspectionVoice: boolean;
  /** Play subtle audio beeps for inspection / timer / PB */
  soundEnabled: boolean;
  /** Fade out UI chrome while solving for zero distraction */
  focusMode: boolean;
  /** How the timer updates while running */
  timerUpdateMode: TimerUpdateMode;
  /** Timer input mode: standard timer or manual typing */
  inputMode: TimerInputMode;
  /** Show scramble preview on main stage */
  showScramblePreview: boolean;
  /** 2D net vs Interactive 3D cube preview */
  previewMode: PreviewMode;
  /** Cube sticker color scheme */
  colorScheme: ColorSchemeId;
  /** Single full-screen touch vs two-hand Stackmat pad mode */
  touchpadMode: TouchpadMode;
  /** Celebratory confetti burst on Personal Bests */
  pbConfetti: boolean;
  /** Show optimal 3x3 cross solver hint option */
  showCrossHint: boolean;
  /** Collapse desktop sidebar for minimalist wide view */
  sidebarCollapsed: boolean;
  /** Show quick stats below timer */
  showQuickStats: boolean;
  /** Number of phases for multi-split timing (1 = normal single solve, 2-4 = CFOP/Roux splits) */
  phaseCount: number;
  /** Custom phase labels */
  phaseLabels: string[];
  /** Optional target time in ms for pace indicator (null = disabled) */
  targetTimeMs: number | null;
  /** Keep screen awake via Wake Lock API */
  wakeLock: boolean;
  /** Confirm before deleting a solve */
  confirmDelete: boolean;
  /** Timer font size scale */
  timerScale: 'compact' | 'normal' | 'large';
}

export type TimerPhase =
  | 'idle'
  | 'inspecting'
  | 'holding'
  | 'ready'
  | 'running'
  | 'stopped';

export interface AverageStat {
  current: number | null; // null = not enough solves, Infinity = DNF
  best: number | null;
  bestIndex: number; // ending solve index (0-based in chronological order)
}

export interface SessionStats {
  count: number;
  validCount: number;
  dnfCount: number;
  plus2Count: number;
  single: {
    current: number | null;
    best: number | null;
    bestIndex: number;
    worst: number | null;
  };
  mo3: AverageStat;
  ao5: AverageStat;
  ao12: AverageStat;
  ao25: AverageStat;
  ao50: AverageStat;
  ao100: AverageStat;
  mean: number | null;
  median: number | null;
  stdDev: number | null;
  bpa5: number | null; // Best possible Ao5 on next solve
  wpa5: number | null; // Worst possible Ao5 on next solve
  /** Rolling series aligned to chronological solves */
  rollingAo5: (number | null)[];
  rollingAo12: (number | null)[];
}

export interface PBEvent {
  types: string[];
  timeLabel: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'pb' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}
