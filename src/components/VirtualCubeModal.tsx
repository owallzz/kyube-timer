import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Check, RotateCcw, Shuffle, Sparkles, X } from 'lucide-react';
import type { Settings } from '../types';
import {
  applyCubeMove,
  cloneCubeState,
  isCubeSolvedState,
  simulateCubeScramble,
  type CubeState,
} from '../lib/cubeState';
import { generateScramble } from '../lib/scrambler';
import { formatTime } from '../lib/format';
import { soundEngine } from '../lib/audio';
import { Cube3DView, type LiveMoveAnimation } from './Cube3DView';

interface VirtualCubeModalProps {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onSaveSolve: (timeMs: number, scramble: string, moveCount: number) => void;
}

// Standard csTimer / Heise virtual speedcube keyboard map
const KEY_MOVE_MAP: Record<string, string> = {
  i: 'R',
  k: "R'",
  j: 'U',
  f: "U'",
  d: 'L',
  e: "L'",
  h: 'F',
  g: "F'",
  s: 'D',
  l: "D'",
  w: 'B',
  o: "B'",
  u: 'Rw',
  m: "Rw'",
  r: "Lw'",
  v: 'Lw',
  '5': 'M',
  '6': 'M',
  '.': "M'",
  ';': 'y',
  a: "y'",
  t: 'x',
  y: 'x',
  b: "x'",
  n: "x'",
  p: 'z',
  q: "z'",
};

const ROTATIONS = new Set(['x', "x'", 'y', "y'", 'z', "z'"]);

export function VirtualCubeModal({
  open,
  settings,
  onClose,
  onSaveSolve,
}: VirtualCubeModalProps) {
  const [scramble, setScramble] = useState(() => generateScramble('333'));
  const [cube, setCube] = useState<CubeState>(() => simulateCubeScramble(3, scramble));
  const [liveAnim, setLiveAnim] = useState<LiveMoveAnimation | null>(null);
  const animSeqRef = useRef(0);
  const [status, setStatus] = useState<'ready' | 'solving' | 'solved'>('ready');
  const [moveCount, setMoveCount] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [saved, setSaved] = useState(false);

  const startRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const resetWithNewScramble = useCallback(() => {
    stopLoop();
    const nextScr = generateScramble('333');
    setScramble(nextScr);
    setCube(simulateCubeScramble(3, nextScr));
    setLiveAnim(null);
    setStatus('ready');
    setMoveCount(0);
    setElapsedMs(0);
    setSaved(false);
  }, [stopLoop]);

  useEffect(() => {
    if (!open) {
      stopLoop();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        resetWithNewScramble();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const move = KEY_MOVE_MAP[e.key.toLowerCase()];
      if (!move) return;
      e.preventDefault();

      if (statusRef.current === 'solved') return;

      setCube((prev) => {
        const prevSnap = cloneCubeState(prev);
        const next = cloneCubeState(prev);
        applyCubeMove(next, move);
        animSeqRef.current += 1;
        setLiveAnim({ move, fromState: prevSnap, seq: animSeqRef.current });

        const isRot = ROTATIONS.has(move);

        if (statusRef.current === 'ready' && !isRot) {
          startRef.current = performance.now();
          statusRef.current = 'solving';
          setStatus('solving');
          const tick = () => {
            if (statusRef.current !== 'solving') return;
            setElapsedMs(Math.round(performance.now() - startRef.current));
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }

        if (!isRot) {
          setMoveCount((c) => c + 1);
        }

        if (statusRef.current === 'solving' && isCubeSolvedState(next)) {
          const finalMs = Math.max(50, Math.round(performance.now() - startRef.current));
          stopLoop();
          statusRef.current = 'solved';
          setStatus('solved');
          setElapsedMs(finalMs);
          if (settings.soundEnabled) soundEngine.playPBChime();
        }

        return next;
      });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopLoop();
    };
  }, [open, onClose, resetWithNewScramble, settings.soundEnabled, stopLoop]);

  if (!open) return null;

  const tps = elapsedMs > 100 ? (moveCount / (elapsedMs / 1000)).toFixed(2) : '0.00';

  const applyButtonMove = (mv: string) => {
    if (status === 'solved') return;
    setCube((prev) => {
      const prevSnap = cloneCubeState(prev);
      const next = cloneCubeState(prev);
      applyCubeMove(next, mv);
      animSeqRef.current += 1;
      setLiveAnim({ move: mv, fromState: prevSnap, seq: animSeqRef.current });
      const isRot = ROTATIONS.has(mv);
      if (statusRef.current === 'ready' && !isRot) {
        startRef.current = performance.now();
        statusRef.current = 'solving';
        setStatus('solving');
        const tick = () => {
          if (statusRef.current !== 'solving') return;
          setElapsedMs(Math.round(performance.now() - startRef.current));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }
      if (!isRot) setMoveCount((c) => c + 1);
      if (statusRef.current === 'solving' && isCubeSolvedState(next)) {
        const finalMs = Math.max(50, Math.round(performance.now() - startRef.current));
        stopLoop();
        statusRef.current = 'solved';
        setStatus('solved');
        setElapsedMs(finalMs);
        if (settings.soundEnabled) soundEngine.playPBChime();
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 flex items-center justify-between shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Box className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                3D Virtual Speedcube
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Heise / csTimer keyboard layout • Timer starts on first turn, stops when solved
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

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center gap-4">
          {/* Live Telemetry Row */}
          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-4">
              <div
                className="font-mono-timer text-4xl font-bold"
                style={{ color: status === 'solved' ? 'var(--ready)' : 'var(--text)' }}
              >
                {formatTime(elapsedMs, settings.decimals)}
              </div>
              <div className="text-xs font-mono-timer space-x-3" style={{ color: 'var(--text-secondary)' }}>
                <span>
                  <strong style={{ color: 'var(--text)' }}>{moveCount}</strong> HTM
                </span>
                <span>
                  <strong style={{ color: 'var(--accent)' }}>{tps}</strong> TPS
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {status === 'solved' && !saved && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveSolve(elapsedMs, scramble, moveCount);
                    setSaved(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--ready)', color: '#03150e' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Save to Session
                </button>
              )}
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <Check className="w-3.5 h-3.5" /> Saved
                </span>
              )}
              <button
                type="button"
                onClick={resetWithNewScramble}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text)',
                }}
              >
                <Shuffle className="w-3.5 h-3.5" />
                New Scramble (Space)
              </button>
            </div>
          </div>

          {/* 3D Interactive Cube Viewport */}
          <div
            className="w-full h-64 sm:h-72 rounded-2xl p-2 relative"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <Cube3DView
              size={3}
              stateOverride={cube}
              liveAnimation={liveAnim}
              animateDurationMs={135}
              colorScheme={settings.colorScheme}
              interactive
            />
            {status === 'solved' && (
              <div
                className="animate-pop-in absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5"
                style={{ backgroundColor: 'color-mix(in srgb, var(--ready) 20%, transparent)', color: 'var(--ready)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Cube Solved in {moveCount} moves ({tps} TPS)!
              </div>
            )}
          </div>

          {/* Clickable Touch/Mouse Controls */}
          <div className="w-full flex flex-wrap justify-center gap-1.5">
            {['U', "U'", 'R', "R'", 'F', "F'", 'L', "L'", 'D', "D'", 'B', "B'", 'M', "M'", 'y', "y'"].map((mv) => (
              <button
                key={mv}
                type="button"
                onClick={() => applyButtonMove(mv)}
                className="w-10 py-1.5 rounded-lg font-mono-timer text-xs font-bold cursor-pointer transition-colors hover:opacity-100 opacity-90"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              >
                {mv}
              </button>
            ))}
          </div>

          {/* Keyboard Cheat Sheet */}
          <div
            className="w-full rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            <span>
              <strong style={{ color: 'var(--text)' }}>R/R&apos;:</strong> I / K •{' '}
              <strong style={{ color: 'var(--text)' }}>U/U&apos;:</strong> J / F •{' '}
              <strong style={{ color: 'var(--text)' }}>L/L&apos;:</strong> D / E •{' '}
              <strong style={{ color: 'var(--text)' }}>F/F&apos;:</strong> H / G •{' '}
              <strong style={{ color: 'var(--text)' }}>D/D&apos;:</strong> S / L •{' '}
              <strong style={{ color: 'var(--text)' }}>y/y&apos;:</strong> ; / A •{' '}
              <strong style={{ color: 'var(--text)' }}>x/x&apos;:</strong> T / N
            </span>
            <button
              type="button"
              onClick={() => {
                setCube(simulateCubeScramble(3, scramble));
                setStatus('ready');
                setMoveCount(0);
                setElapsedMs(0);
                setSaved(false);
                stopLoop();
              }}
              className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              <RotateCcw className="w-3 h-3" /> Retry Scramble
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
