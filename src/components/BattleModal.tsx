import { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, RotateCcw, Shuffle, Swords, X } from 'lucide-react';
import type { PuzzleType, Settings } from '../types';
import { generateScramble, getPuzzleMeta } from '../lib/scrambler';
import { formatDelta, formatTime } from '../lib/format';
import { soundEngine } from '../lib/audio';
import { ScramblePreview } from './ScramblePreview';

interface BattleModalProps {
  open: boolean;
  puzzle: PuzzleType;
  settings: Settings;
  onClose: () => void;
  onCelebrateWinner: () => void;
}

type PlayerPhase = 'idle' | 'holding' | 'ready' | 'running' | 'done';

interface RoundRecord {
  round: number;
  scramble: string;
  p1Ms: number;
  p2Ms: number;
  winner: 1 | 2 | 0; // 0 = tie
}

export function BattleModal({
  open,
  puzzle,
  settings,
  onClose,
  onCelebrateWinner,
}: BattleModalProps) {
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [targetWins, setTargetWins] = useState<3 | 5 | 0>(3); // 0 = endless
  const [scramble, setScramble] = useState(() => generateScramble(puzzle));
  const [rounds, setRounds] = useState<RoundRecord[]>([]);

  const [p1Phase, setP1Phase] = useState<PlayerPhase>('idle');
  const [p2Phase, setP2Phase] = useState<PlayerPhase>('idle');
  const [p1Ms, setP1Ms] = useState(0);
  const [p2Ms, setP2Ms] = useState(0);

  const p1PhaseRef = useRef<PlayerPhase>('idle');
  const p2PhaseRef = useRef<PlayerPhase>('idle');
  const p1StartRef = useRef(0);
  const p2StartRef = useRef(0);
  const p1MsRef = useRef(0);
  const p2MsRef = useRef(0);
  const p1HoldRef = useRef<number | null>(null);
  const p2HoldRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const roundCommittedRef = useRef(false);

  const p1Score = rounds.filter((r) => r.winner === 1).length;
  const p2Score = rounds.filter((r) => r.winner === 2).length;
  const matchWinner =
    targetWins > 0 ? (p1Score >= targetWins ? 1 : p2Score >= targetWins ? 2 : null) : null;

  const setP1Sync = (next: PlayerPhase) => {
    p1PhaseRef.current = next;
    setP1Phase(next);
  };

  const setP2Sync = (next: PlayerPhase) => {
    p2PhaseRef.current = next;
    setP2Phase(next);
  };

  const clearHandles = useCallback(() => {
    if (p1HoldRef.current) window.clearTimeout(p1HoldRef.current);
    if (p2HoldRef.current) window.clearTimeout(p2HoldRef.current);
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    p1HoldRef.current = null;
    p2HoldRef.current = null;
    rafRef.current = null;
  }, []);

  const nextRound = useCallback(() => {
    clearHandles();
    setScramble(generateScramble(puzzle));
    setP1Sync('idle');
    setP2Sync('idle');
    setP1Ms(0);
    setP2Ms(0);
    p1MsRef.current = 0;
    p2MsRef.current = 0;
    roundCommittedRef.current = false;
  }, [clearHandles, puzzle]);

  const resetMatch = useCallback(() => {
    setRounds([]);
    nextRound();
  }, [nextRound]);

  // Reset scramble if puzzle changes
  useEffect(() => {
    if (open) {
      setScramble(generateScramble(puzzle));
    }
  }, [open, puzzle]);

  // Animation loop when either player is running
  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    const tick = () => {
      const now = performance.now();
      let active = false;
      if (p1PhaseRef.current === 'running') {
        active = true;
        const ms = Math.round(now - p1StartRef.current);
        p1MsRef.current = ms;
        setP1Ms(ms);
      }
      if (p2PhaseRef.current === 'running') {
        active = true;
        const ms = Math.round(now - p2StartRef.current);
        p2MsRef.current = ms;
        setP2Ms(ms);
      }
      if (active) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const checkRoundComplete = useCallback(() => {
    if (
      p1PhaseRef.current === 'done' &&
      p2PhaseRef.current === 'done' &&
      !roundCommittedRef.current
    ) {
      roundCommittedRef.current = true;
      const t1 = p1MsRef.current;
      const t2 = p2MsRef.current;
      const winner: 1 | 2 | 0 = t1 < t2 ? 1 : t2 < t1 ? 2 : 0;

      setRounds((prev) => {
        const next = [...prev, { round: prev.length + 1, scramble, p1Ms: t1, p2Ms: t2, winner }];
        const nextP1 = next.filter((r) => r.winner === 1).length;
        const nextP2 = next.filter((r) => r.winner === 2).length;
        if (targetWins > 0 && (nextP1 >= targetWins || nextP2 >= targetWins)) {
          if (settings.soundEnabled) soundEngine.playPBChime();
          onCelebrateWinner();
        }
        return next;
      });
    }
  }, [onCelebrateWinner, scramble, settings.soundEnabled, targetWins]);

  const pressDown = useCallback(
    (player: 1 | 2) => {
      if (matchWinner !== null) return;
      const cur = player === 1 ? p1PhaseRef.current : p2PhaseRef.current;

      if (cur === 'running') {
        const elapsed = Math.max(20, Math.round(performance.now() - (player === 1 ? p1StartRef.current : p2StartRef.current)));
        if (player === 1) {
          p1MsRef.current = elapsed;
          setP1Ms(elapsed);
          setP1Sync('done');
        } else {
          p2MsRef.current = elapsed;
          setP2Ms(elapsed);
          setP2Sync('done');
        }
        if (settings.soundEnabled) soundEngine.playStop();
        checkRoundComplete();
        return;
      }

      if (cur === 'idle') {
        const holdMs = Math.max(150, Math.min(550, settings.holdDelay));
        if (player === 1) {
          setP1Sync('holding');
          p1HoldRef.current = window.setTimeout(() => {
            if (p1PhaseRef.current === 'holding') {
              setP1Sync('ready');
              if (settings.soundEnabled) soundEngine.playReady();
            }
          }, holdMs);
        } else {
          setP2Sync('holding');
          p2HoldRef.current = window.setTimeout(() => {
            if (p2PhaseRef.current === 'holding') {
              setP2Sync('ready');
              if (settings.soundEnabled) soundEngine.playReady();
            }
          }, holdMs);
        }
      }
    },
    [checkRoundComplete, matchWinner, settings.holdDelay, settings.soundEnabled]
  );

  const pressUp = useCallback(
    (player: 1 | 2) => {
      const cur = player === 1 ? p1PhaseRef.current : p2PhaseRef.current;
      if (player === 1 && p1HoldRef.current) {
        window.clearTimeout(p1HoldRef.current);
        p1HoldRef.current = null;
      }
      if (player === 2 && p2HoldRef.current) {
        window.clearTimeout(p2HoldRef.current);
        p2HoldRef.current = null;
      }

      if (cur === 'holding') {
        if (player === 1) setP1Sync('idle');
        else setP2Sync('idle');
      } else if (cur === 'ready') {
        if (player === 1) {
          p1StartRef.current = performance.now();
          setP1Sync('running');
        } else {
          p2StartRef.current = performance.now();
          setP2Sync('running');
        }
        if (settings.soundEnabled) soundEngine.playStart();
        ensureLoop();
      }
    },
    [ensureLoop, settings.soundEnabled]
  );

  useEffect(() => {
    if (!open) {
      clearHandles();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === 'Space' && p1PhaseRef.current === 'done' && p2PhaseRef.current === 'done') {
        e.preventDefault();
        if (matchWinner === null) nextRound();
        return;
      }
      if (e.repeat) return;

      if (e.key.toLowerCase() === 'z' || e.code === 'ShiftLeft') {
        e.preventDefault();
        pressDown(1);
      } else if (e.key === '/' || e.code === 'ShiftRight') {
        e.preventDefault();
        pressDown(2);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'z' || e.code === 'ShiftLeft') {
        pressUp(1);
      } else if (e.key === '/' || e.code === 'ShiftRight') {
        pressUp(2);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      clearHandles();
    };
  }, [clearHandles, matchWinner, nextRound, onClose, open, pressDown, pressUp]);

  if (!open) return null;

  const meta = getPuzzleMeta(puzzle);
  const bothDone = p1Phase === 'done' && p2Phase === 'done';

  const phaseColor = (ph: PlayerPhase) =>
    ph === 'ready'
      ? 'var(--ready)'
      : ph === 'holding'
        ? 'var(--holding)'
        : ph === 'done'
          ? 'var(--accent)'
          : 'var(--text)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="studio-modal animate-pop-in relative z-10 w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden">
        {/* Header */}
        <div
          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Swords className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                1v1 Local Battle Arena — {meta.shortName}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Hold <kbd className="font-mono-timer px-1 rounded bg-white/10">Z</kbd> / Left Pad vs{' '}
                <kbd className="font-mono-timer px-1 rounded bg-white/10">/</kbd> / Right Pad
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex rounded-xl p-0.5 text-xs"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              {([3, 5, 0] as const).map((tw) => (
                <button
                  key={tw}
                  type="button"
                  onClick={() => {
                    setTargetWins(tw);
                    resetMatch();
                  }}
                  className="px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
                  style={{
                    backgroundColor: targetWins === tw ? 'var(--accent-soft)' : 'transparent',
                    color: targetWins === tw ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {tw === 0 ? 'Endless' : `First to ${tw}`}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={resetMatch}
              title="Reset match" aria-label="Reset match"
              className="p-2 rounded-xl cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button aria-label="Close"
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Shared Scramble Strip */}
        <div
          className="px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}
        >
          <p className="font-mono-timer text-sm sm:text-base font-medium text-center sm:text-left leading-relaxed flex-1">
            {scramble}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-20 h-16">
              <ScramblePreview
                puzzle={puzzle}
                scramble={scramble}
                mode={settings.previewMode}
                colorScheme={settings.colorScheme}
              />
            </div>
            <button
              type="button"
              onClick={nextRound}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: bothDone ? 'var(--accent)' : 'var(--surface)',
                color: bothDone ? 'var(--accent-fg)' : 'var(--text)',
                border: '1px solid var(--border)',
              }}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{bothDone ? 'Next Round (Space)' : 'Skip'}</span>
            </button>
          </div>
        </div>

        {/* Split Dual Arena */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {matchWinner !== null && (
            <div
              className="animate-pop-in rounded-2xl p-4 flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--gold) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--gold) 45%, transparent)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-amber-400" />
                <div>
                  <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                    {matchWinner === 1 ? p1Name : p2Name} wins the match ({p1Score} – {p2Score})!
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Start a rematch anytime.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetMatch}
                className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Rematch
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                num: 1 as const,
                name: p1Name,
                setName: setP1Name,
                score: p1Score,
                phase: p1Phase,
                ms: p1Ms,
                keyHint: 'Hold Z or Left Shift / Touch Pad',
                wonRound: bothDone && p1Ms < p2Ms,
              },
              {
                num: 2 as const,
                name: p2Name,
                setName: setP2Name,
                score: p2Score,
                phase: p2Phase,
                ms: p2Ms,
                keyHint: 'Hold / or Right Shift / Touch Pad',
                wonRound: bothDone && p2Ms < p1Ms,
              },
            ].map((pl) => (
              <div
                key={pl.num}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('input')) return;
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  pressDown(pl.num);
                }}
                onPointerUp={() => pressUp(pl.num)}
                onPointerCancel={() => pressUp(pl.num)}
                className="no-touch-select touch-none rounded-2xl p-5 min-h-[210px] flex flex-col justify-between transition-all cursor-pointer"
                style={{
                  backgroundColor:
                    pl.phase === 'ready'
                      ? 'color-mix(in srgb, var(--ready) 14%, transparent)'
                      : pl.phase === 'holding'
                        ? 'color-mix(in srgb, var(--warn) 12%, transparent)'
                        : 'var(--surface)',
                  border: pl.wonRound
                    ? '2px solid var(--ready)'
                    : pl.phase === 'ready'
                      ? '2px solid var(--ready)'
                      : pl.phase === 'holding'
                        ? '2px solid var(--holding)'
                        : '1px solid var(--border-strong)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={pl.name}
                    onChange={(e) => pl.setName(e.target.value)}
                    className="bg-transparent text-sm font-bold outline-none w-36"
                    style={{ color: 'var(--text)' }}
                  />
                  <div
                    className="font-mono-timer text-2xl font-extrabold px-3 py-0.5 rounded-xl"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {pl.score}
                  </div>
                </div>

                <div className="my-4 text-center">
                  <div
                    className="font-mono-timer text-5xl sm:text-6xl font-bold tracking-tight"
                    style={{ color: phaseColor(pl.phase) }}
                  >
                    {formatTime(pl.ms, settings.decimals)}
                  </div>
                  {bothDone && (
                    <div
                      className="mt-1 font-mono-timer text-xs font-bold"
                      style={{ color: pl.wonRound ? 'var(--ready)' : 'var(--danger)' }}
                    >
                      {pl.wonRound
                        ? `Round Winner (${formatDelta(
                            pl.num === 1 ? p1Ms - p2Ms : p2Ms - p1Ms,
                            settings.decimals
                          )})`
                        : p1Ms === p2Ms
                          ? 'Exact Tie!'
                          : formatDelta(
                              pl.num === 1 ? p1Ms - p2Ms : p2Ms - p1Ms,
                              settings.decimals
                            )}
                    </div>
                  )}
                </div>

                <div className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                  {pl.phase === 'ready'
                    ? 'Release to Go!'
                    : pl.phase === 'running'
                      ? 'Tap pad or key to stop'
                      : pl.keyHint}
                </div>
              </div>
            ))}
          </div>

          {/* Round History */}
          {rounds.length > 0 && (
            <div
              className="rounded-2xl p-3.5"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                Round Log
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto text-xs font-mono-timer">
                {[...rounds].reverse().map((r) => (
                  <div key={r.round} className="grid grid-cols-4 items-center py-1 px-2 rounded-lg">
                    <span style={{ color: 'var(--text-muted)' }}>Round {r.round}</span>
                    <span style={{ color: r.winner === 1 ? 'var(--ready)' : 'var(--text)' }}>
                      {p1Name}: {formatTime(r.p1Ms, settings.decimals)}
                    </span>
                    <span style={{ color: r.winner === 2 ? 'var(--ready)' : 'var(--text)' }}>
                      {p2Name}: {formatTime(r.p2Ms, settings.decimals)}
                    </span>
                    <span className="text-right" style={{ color: 'var(--text-secondary)' }}>
                      Δ {formatTime(Math.abs(r.p1Ms - r.p2Ms), settings.decimals)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
