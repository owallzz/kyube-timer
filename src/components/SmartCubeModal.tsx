import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  Check,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import type { Settings } from '../types';
import {
  applyCubeMove,
  cloneCubeState,
  createSolvedCube,
  simulateCubeScramble,
  type CubeState,
} from '../lib/cubeState';
import {
  detectCfopStage,
  smartCubeManager,
  type CfopStage,
  type SmartCubeInfo,
} from '../lib/smartCube';
import { generateScramble } from '../lib/scrambler';
import { invertAlgorithm } from '../lib/algorithms';
import { formatTime } from '../lib/format';
import { soundEngine } from '../lib/audio';
import { Cube3DView, type LiveMoveAnimation } from './Cube3DView';

interface SmartCubeModalProps {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onSaveSmartSolve: (payload: {
    time: number;
    scramble: string;
    splits?: number[];
    reconstruction: string;
    comment: string;
  }) => void;
}

export function SmartCubeModal({
  open,
  settings,
  onClose,
  onSaveSmartSolve,
}: SmartCubeModalProps) {
  const [connected, setConnected] = useState<SmartCubeInfo | null>(() =>
    smartCubeManager.getConnectedInfo()
  );
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);

  const [scramble, setScramble] = useState(() => generateScramble('333'));
  const [guidedScramble, setGuidedScramble] = useState(false);
  const [scrambleCursor, setScrambleCursor] = useState(0);
  const [wrongMoveStack, setWrongMoveStack] = useState<string[]>([]);
  const [cube, setCube] = useState<CubeState>(() => createSolvedCube(3));
  const [liveAnim, setLiveAnim] = useState<LiveMoveAnimation | null>(null);
  const animSeqRef = useRef(0);
  const [phase, setPhase] = useState<'scrambling' | 'ready' | 'solving' | 'solved'>('ready');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [movesLog, setMovesLog] = useState<string[]>([]);
  const [stage, setStage] = useState<CfopStage>('scrambled');
  const [stageSplits, setStageSplits] = useState<{
    cross?: number;
    f2l?: number;
    oll?: number;
    pll?: number;
  }>({});
  const [saved, setSaved] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const scrambleCursorRef = useRef(scrambleCursor);
  scrambleCursorRef.current = scrambleCursor;
  const wrongStackRef = useRef(wrongMoveStack);
  wrongStackRef.current = wrongMoveStack;
  const startRef = useRef(0);

  // Expand double turns (e.g. R2 -> R, R) for physical quarter-turn smart cube guidance
  const quarterTokens = scramble
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((tok) => {
      if (tok.endsWith('2')) {
        const base = tok.slice(0, -1);
        return [base, base];
      }
      return [tok];
    });
  const quarterTokensRef = useRef(quarterTokens);
  quarterTokensRef.current = quarterTokens;
  const rafRef = useRef<number | null>(null);
  const splitsRef = useRef<{ cross?: number; f2l?: number; oll?: number; pll?: number }>({});
  const movesRef = useRef<string[]>([]);
  const demoTimerRef = useRef<number | null>(null);

  const stopLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  const resetSolveState = useCallback(
    (nextScr?: string, startFromScrambled = true, startGuided = false) => {
      stopLoops();
      const scr = nextScr ?? generateScramble('333');
      setScramble(scr);
      setCube(startFromScrambled && !startGuided ? simulateCubeScramble(3, scr) : createSolvedCube(3));
      setLiveAnim(null);
      setScrambleCursor(0);
      scrambleCursorRef.current = 0;
      setWrongMoveStack([]);
      wrongStackRef.current = [];
      const nextPhase = startGuided ? 'scrambling' : 'ready';
      setPhase(nextPhase);
      phaseRef.current = nextPhase;
      setElapsedMs(0);
      setMovesLog([]);
      movesRef.current = [];
      setStage('scrambled');
      setStageSplits({});
      splitsRef.current = {};
      setSaved(false);
    },
    [stopLoops]
  );

  const handleIncomingMove = useCallback(
    (move: string) => {
      if (phaseRef.current === 'solved') return;

      // Guided Physical Scramble Mode: verify each quarter-turn against expected scramble!
      if (phaseRef.current === 'scrambling') {
        setCube((prev) => {
          const prevSnap = cloneCubeState(prev);
          const next = cloneCubeState(prev);
          applyCubeMove(next, move);
          animSeqRef.current += 1;
          setLiveAnim({ move, fromState: prevSnap, seq: animSeqRef.current });
          return next;
        });

        const stack = wrongStackRef.current;
        if (stack.length > 0) {
          const expectedFix = stack[stack.length - 1];
          if (move === expectedFix) {
            const nextStack = stack.slice(0, -1);
            wrongStackRef.current = nextStack;
            setWrongMoveStack(nextStack);
          } else {
            const nextStack = [...stack, invertAlgorithm(move)];
            wrongStackRef.current = nextStack;
            setWrongMoveStack(nextStack);
          }
          return;
        }

        const expected = quarterTokensRef.current[scrambleCursorRef.current];
        if (move === expected) {
          const nextIdx = scrambleCursorRef.current + 1;
          scrambleCursorRef.current = nextIdx;
          setScrambleCursor(nextIdx);
          if (nextIdx >= quarterTokensRef.current.length) {
            phaseRef.current = 'ready';
            setPhase('ready');
            if (settings.soundEnabled) soundEngine.playReady();
          }
        } else {
          const nextStack = [invertAlgorithm(move)];
          wrongStackRef.current = nextStack;
          setWrongMoveStack(nextStack);
        }
        return;
      }

      setCube((prev) => {
        const prevSnap = cloneCubeState(prev);
        const next = cloneCubeState(prev);
        applyCubeMove(next, move);
        animSeqRef.current += 1;
        setLiveAnim({ move, fromState: prevSnap, seq: animSeqRef.current });

        const now = performance.now();
        if (phaseRef.current === 'ready') {
          startRef.current = now;
          phaseRef.current = 'solving';
          setPhase('solving');
          const tick = () => {
            if (phaseRef.current !== 'solving') return;
            setElapsedMs(Math.round(performance.now() - startRef.current));
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }

        const elapsed = Math.max(20, Math.round(now - startRef.current));
        movesRef.current = [...movesRef.current, move];
        setMovesLog(movesRef.current);

        // Live automatic CFOP phase detection!
        const detected = detectCfopStage(next);
        setStage(detected);

        const curSplits = { ...splitsRef.current };
        if ((detected === 'cross' || detected === 'f2l' || detected === 'oll' || detected === 'solved') && curSplits.cross === undefined) {
          curSplits.cross = elapsed;
        }
        if ((detected === 'f2l' || detected === 'oll' || detected === 'solved') && curSplits.f2l === undefined) {
          curSplits.f2l = elapsed;
        }
        if ((detected === 'oll' || detected === 'solved') && curSplits.oll === undefined) {
          curSplits.oll = elapsed;
        }

        if (detected === 'solved') {
          curSplits.pll = elapsed;
          stopLoops();
          phaseRef.current = 'solved';
          setPhase('solved');
          setElapsedMs(elapsed);
          if (settings.soundEnabled) soundEngine.playPBChime();
        }

        splitsRef.current = curSplits;
        setStageSplits(curSplits);
        return next;
      });
    },
    [settings.soundEnabled, stopLoops]
  );

  const handleConnectBT = async () => {
    setError(null);
    setConnecting(true);
    try {
      const info = await smartCubeManager.connect(
        (move) => handleIncomingMove(move),
        () => {
          setConnected(null);
        }
      );
      setConnected(info);
      setDemoMode(false);
      resetSolveState(scramble, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to Bluetooth Smart Cube.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    stopLoops();
    smartCubeManager.disconnect();
    setConnected(null);
    setDemoMode(false);
  };

  // Live Interactive Demo Solve (replays inverse of scramble in real time so anyone can test CFOP auto-split & auto-recon!)
  const startDemoSolve = () => {
    const scr = generateScramble('333');
    setDemoMode(true);
    setError(null);
    resetSolveState(scr, true);
    const solutionMoves = invertAlgorithm(scr).split(/\s+/).filter(Boolean);
    let idx = 0;
    demoTimerRef.current = window.setInterval(() => {
      if (idx >= solutionMoves.length) {
        if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
        demoTimerRef.current = null;
        return;
      }
      handleIncomingMove(solutionMoves[idx]);
      idx++;
    }, 175);
  };

  useEffect(() => {
    if (!open) {
      stopLoops();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopLoops();
    };
  }, [open, onClose, stopLoops]);

  if (!open) return null;

  const tps = elapsedMs > 100 ? (movesLog.length / (elapsedMs / 1000)).toFixed(2) : '0.00';

  const handleSave = () => {
    const reconText = `${movesLog.join(' ')} // Smart Cube auto-capture (${movesLog.length} moves)`;
    const splitsArr =
      stageSplits.cross && stageSplits.f2l && stageSplits.oll && stageSplits.pll
        ? [stageSplits.cross, stageSplits.f2l, stageSplits.oll, stageSplits.pll]
        : undefined;
    onSaveSmartSolve({
      time: elapsedMs,
      scramble,
      splits: splitsArr,
      reconstruction: reconText,
      comment: connected
        ? `Smart Cube (${connected.name}, ${tps} TPS)`
        : `Smart Cube Demo (${tps} TPS)`,
    });
    setSaved(true);
  };

  const btSupported = smartCubeManager.isSupported();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="studio-modal animate-pop-in relative z-10 w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden">
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{
                backgroundColor: connected ? 'color-mix(in srgb, var(--ready) 18%, transparent)' : 'var(--accent-soft)',
                color: connected ? 'var(--ready)' : 'var(--accent)',
              }}
            >
              {connected ? <BluetoothConnected className="w-4 h-4" /> : <Bluetooth className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Bluetooth Smart Cube Studio
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                GoCube, Rubik&apos;s Connected, Giiker, Xiaomi, GAN & QiYi • Auto CFOP splits & reconstruction
              </p>
            </div>
          </div>

          <button aria-label="Close"
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Connection Control Bar */}
          <div
            className="rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center gap-2.5 text-xs">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: connected
                    ? 'var(--ready)'
                    : demoMode
                      ? 'var(--accent)'
                      : 'var(--text-muted)',
                }}
              />
              <div>
                <div className="font-bold" style={{ color: 'var(--text)' }}>
                  {connected
                    ? `Connected: ${connected.name} (${connected.protocol.toUpperCase()})`
                    : demoMode
                      ? 'Simulated Smart Cube Demo Active'
                      : 'No Smart Cube Connected'}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {!btSupported
                    ? 'Web Bluetooth requires Chrome, Edge, or Bluefy (iOS)'
                    : 'Pair your hardware cube or run a live simulated solve'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {connected ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)' }}
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={startDemoSolve}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-strong)',
                      color: 'var(--text)',
                    }}
                  >
                    <Play className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    Live Demo Solve
                  </button>
                  <button
                    type="button"
                    disabled={!btSupported || connecting}
                    onClick={handleConnectBT}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    {connecting ? 'Pairing…' : 'Pair Bluetooth Cube'}
                  </button>
                </>
              )}
            </div>
          </div>

          {error && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--danger) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--danger) 35%, transparent)',
                color: 'var(--danger)',
              }}
            >
              {error}
            </div>
          )}

          {/* Scramble Strip + Guided Physical Scramble Progress */}
          <div
            className="rounded-2xl px-4 py-3 space-y-2"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {phase === 'scrambling'
                    ? `Guided Scramble (${scrambleCursor}/${quarterTokens.length})`
                    : 'Active Scramble'}
                </span>
                {wrongMoveStack.length > 0 && (
                  <span
                    className="text-xs font-mono-timer font-bold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: 'color-mix(in srgb, var(--danger) 18%, transparent)', color: 'var(--danger)' }}
                  >
                    Undo: {wrongMoveStack[wrongMoveStack.length - 1]}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextGuided = !guidedScramble;
                    setGuidedScramble(nextGuided);
                    resetSolveState(scramble, !nextGuided, nextGuided);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: guidedScramble ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    color: guidedScramble ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {guidedScramble ? 'Guided: ON' : 'Guided Scramble'}
                </button>
                <button
                  type="button"
                  onClick={() => resetSolveState(undefined, !guidedScramble, guidedScramble)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                >
                  <Shuffle className="w-3 h-3" />
                  New
                </button>
              </div>
            </div>

            {phase === 'scrambling' ? (
              <div className="flex flex-wrap gap-1 font-mono-timer text-xs">
                {quarterTokens.map((tok, i) => {
                  const done = i < scrambleCursor;
                  const current = i === scrambleCursor;
                  return (
                    <span
                      key={i}
                      className="px-1.5 py-0.5 rounded-md font-bold"
                      style={{
                        backgroundColor: current
                          ? 'var(--accent-soft)'
                          : done
                            ? 'color-mix(in srgb, var(--ready) 14%, transparent)'
                            : 'transparent',
                        color: current
                          ? 'var(--accent)'
                          : done
                            ? 'var(--ready)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {tok}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="font-mono-timer text-sm font-medium leading-relaxed">
                {scramble}
              </div>
            )}
          </div>

          {/* 2-Column Live Telemetry & 3D Digital Twin */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 3D Digital Twin */}
            <div
              className="h-64 rounded-2xl p-3 relative"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <Cube3DView
                size={3}
                stateOverride={cube}
                liveAnimation={liveAnim}
                animateDurationMs={140}
                colorScheme={settings.colorScheme}
                interactive
              />
              <span
                className="absolute top-2.5 left-3 px-2 py-0.5 rounded-full text-xs font-bold uppercase"
                style={{
                  backgroundColor: stage === 'solved' ? 'color-mix(in srgb, var(--ready) 20%, transparent)' : 'var(--bg-subtle)',
                  color: stage === 'solved' ? 'var(--ready)' : 'var(--text-secondary)',
                }}
              >
                Stage: {stage}
              </span>
            </div>

            {/* Live Timer + Auto CFOP Split Cards */}
            <div className="flex flex-col justify-between gap-3">
              <div
                className="rounded-2xl p-4 text-center"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div
                  className="font-mono-timer text-5xl font-bold tracking-tight"
                  style={{ color: phase === 'solved' ? 'var(--ready)' : 'var(--text)' }}
                >
                  {formatTime(elapsedMs, settings.decimals)}
                </div>
                <div className="mt-2 flex items-center justify-center gap-4 text-xs font-mono-timer" style={{ color: 'var(--text-secondary)' }}>
                  <span>
                    <strong style={{ color: 'var(--text)' }}>{movesLog.length}</strong> moves
                  </span>
                  <span>
                    <strong style={{ color: 'var(--accent)' }}>{tps}</strong> TPS
                  </span>
                </div>
              </div>

              {/* Auto-Detected CFOP Splits */}
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['Cross', stageSplits.cross],
                    [
                      'F2L',
                      stageSplits.f2l !== undefined && stageSplits.cross !== undefined
                        ? stageSplits.f2l - stageSplits.cross
                        : undefined,
                    ],
                    [
                      'OLL',
                      stageSplits.oll !== undefined && stageSplits.f2l !== undefined
                        ? stageSplits.oll - stageSplits.f2l
                        : undefined,
                    ],
                    [
                      'PLL',
                      stageSplits.pll !== undefined && stageSplits.oll !== undefined
                        ? stageSplits.pll - stageSplits.oll
                        : undefined,
                    ],
                  ] as const
                ).map(([label, segMs]) => (
                  <div
                    key={label}
                    className="rounded-xl p-2 text-center"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    <div className="text-xs font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                      {label}
                    </div>
                    <div className="font-mono-timer text-xs font-bold mt-0.5" style={{ color: 'var(--text)' }}>
                      {segMs !== undefined ? formatTime(segMs, 2) : '—'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Save / Reset Controls */}
              <div className="flex items-center gap-2">
                {phase === 'solved' && !saved && (
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--ready)', color: '#03150e' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Save Solve + Auto Reconstruction
                  </button>
                )}
                {saved && (
                  <div className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-emerald-400">
                    <Check className="w-4 h-4" /> Saved to Active Session
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => resetSolveState(scramble, true)}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Live Captured Move Stream */}
          <div
            className="rounded-2xl p-3.5"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div className="text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Live Captured Move Stream
            </div>
            <div className="font-mono-timer text-xs leading-relaxed min-h-[2rem] select-text" style={{ color: 'var(--text-secondary)' }}>
              {movesLog.length > 0
                ? movesLog.join(' ')
                : 'Turn your paired Bluetooth cube (or click "Live Demo Solve") to capture moves in real time.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
