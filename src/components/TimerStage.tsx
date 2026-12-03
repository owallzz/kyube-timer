import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flag,
  Maximize2,
  MessageSquarePlus,
  RotateCcw,
  Trash2,
  Timer as TimerIcon,
  Keyboard,
  Target,
  Sparkles,
} from 'lucide-react';
import type { Penalty, PuzzleType, SessionStats, Settings, Solve, TimerPhase } from '../types';
import { formatDelta, formatSolveTime, formatTime, getEffectiveTime, parseManualTime } from '../lib/format';
import { soundEngine } from '../lib/audio';
import { ScramblePreview } from './ScramblePreview';

interface TimerStageProps {
  puzzle: PuzzleType;
  scramble: string;
  settings: Settings;
  stats: SessionStats;
  lastSolve: Solve | null;
  modalOpen: boolean;
  onPhaseChange: (phase: TimerPhase) => void;
  onCompleteSolve: (payload: {
    time: number;
    penalty: Penalty;
    splits?: number[];
    inspectionTime?: number;
  }) => void;
  onToggleLastPenalty: (penalty: '+2' | 'DNF') => void;
  onDeleteLastSolve: () => void;
  onOpenSolveDetail: (solve: Solve) => void;
  onExpandPreview: () => void;
  onToggleInputMode: () => void;
}

export function TimerStage({
  puzzle,
  scramble,
  settings,
  stats,
  lastSolve,
  modalOpen,
  onPhaseChange,
  onCompleteSolve,
  onToggleLastPenalty,
  onDeleteLastSolve,
  onOpenSolveDetail,
  onExpandPreview,
  onToggleInputMode,
}: TimerStageProps) {
  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [liveSplits, setLiveSplits] = useState<number[]>([]);
  const [inspectionLabel, setInspectionLabel] = useState<string>('15');
  const [inspectionPenalty, setInspectionPenalty] = useState<Penalty>('OK');
  const [manualInput, setManualInput] = useState('');

  // High-precision mutable refs (zero React re-renders during active solve!)
  const phaseRef = useRef<TimerPhase>('idle');
  const displayRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(0);
  const stopTimestampRef = useRef<number>(0);
  const holdTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const spaceDownRef = useRef<boolean>(false);
  const inspectionStartRef = useRef<number>(0);
  const inspectionPenaltyRef = useRef<Penalty>('OK');
  const inspectionCuesFiredRef = useRef<{ c8: boolean; c12: boolean; c15: boolean }>({
    c8: false,
    c12: false,
    c15: false,
  });
  const splitsRef = useRef<number[]>([]);
  const lastSplitTapRef = useRef<number>(0);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onCompleteRef = useRef(onCompleteSolve);
  onCompleteRef.current = onCompleteSolve;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const setPhaseSync = useCallback(
    (next: TimerPhase) => {
      phaseRef.current = next;
      setPhase(next);
      onPhaseChange(next);
    },
    [onPhaseChange]
  );

  const clearTimers = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopInspection = useCallback(() => {
    clearTimers();
    inspectionStartRef.current = 0;
    inspectionPenaltyRef.current = 'OK';
    setInspectionPenalty('OK');
    setInspectionLabel('15');
    setPhaseSync('idle');
  }, [clearTimers, setPhaseSync]);

  // Running rAF loop (direct DOM mutation for silky 120fps)
  const startRunLoop = useCallback(() => {
    const tick = () => {
      if (phaseRef.current !== 'running') return;
      const elapsed = performance.now() - startTimeRef.current;
      const s = settingsRef.current;
      if (displayRef.current) {
        if (s.timerUpdateMode === 'hidden') {
          displayRef.current.textContent = 'Solving';
        } else if (s.timerUpdateMode === 'seconds') {
          displayRef.current.textContent = formatTime(elapsed, s.decimals, { secondsOnly: true });
        } else {
          displayRef.current.textContent = formatTime(elapsed, s.decimals);
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  // Inspection rAF loop
  const startInspectionLoop = useCallback(() => {
    inspectionStartRef.current = performance.now();
    inspectionPenaltyRef.current = 'OK';
    inspectionCuesFiredRef.current = { c8: false, c12: false, c15: false };
    setInspectionPenalty('OK');
    setInspectionLabel('15');
    setPhaseSync('inspecting');

    const tick = () => {
      if (
        phaseRef.current !== 'inspecting' &&
        phaseRef.current !== 'holding' &&
        phaseRef.current !== 'ready'
      ) {
        return;
      }
      const elapsedSec = (performance.now() - inspectionStartRef.current) / 1000;
      const s = settingsRef.current;
      const cues = inspectionCuesFiredRef.current;

      if (elapsedSec >= 8 && !cues.c8) {
        cues.c8 = true;
        if (s.inspectionVoice) soundEngine.speak('8 seconds');
        else if (s.soundEnabled) soundEngine.playInspectionCue(8);
      }
      if (elapsedSec >= 12 && !cues.c12) {
        cues.c12 = true;
        if (s.inspectionVoice) soundEngine.speak('12 seconds');
        else if (s.soundEnabled) soundEngine.playInspectionCue(12);
      }
      if (elapsedSec >= 15 && !cues.c15) {
        cues.c15 = true;
        if (s.soundEnabled) soundEngine.playInspectionCue(15);
      }

      let label: string;
      let pen: Penalty = 'OK';
      if (elapsedSec < 15) {
        label = String(Math.ceil(15 - elapsedSec));
      } else if (elapsedSec < 17) {
        label = '+2';
        pen = '+2';
      } else {
        label = 'DNF';
        pen = 'DNF';
      }

      inspectionPenaltyRef.current = pen;
      setInspectionPenalty(pen);
      setInspectionLabel(label);

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [setPhaseSync]);

  const startSolve = useCallback(() => {
    const usedInspection =
      inspectionStartRef.current > 0 ? Math.round(performance.now() - inspectionStartRef.current) : undefined;
    const inspPen = inspectionPenaltyRef.current;

    clearTimers();
    startTimeRef.current = performance.now();
    splitsRef.current = [];
    lastSplitTapRef.current = startTimeRef.current;
    setLiveSplits([]);
    setPhaseSync('running');

    if (settingsRef.current.soundEnabled) {
      soundEngine.playStart();
    }

    // Store inspection data on ref for completion
    inspectionStartRef.current = usedInspection ?? 0;
    inspectionPenaltyRef.current = inspPen;

    startRunLoop();
  }, [clearTimers, setPhaseSync, startRunLoop]);

  const stopSolveOrRecordSplit = useCallback(() => {
    const now = performance.now();
    const elapsed = Math.max(10, Math.round(now - startTimeRef.current));
    const s = settingsRef.current;

    // Multi-phase splits check
    if (s.phaseCount > 1 && splitsRef.current.length < s.phaseCount - 1) {
      // Prevent accidental double-bounce within 150ms
      if (now - lastSplitTapRef.current < 150) return;
      lastSplitTapRef.current = now;
      splitsRef.current = [...splitsRef.current, elapsed];
      setLiveSplits(splitsRef.current);
      if (s.soundEnabled) soundEngine.playSplit();
      return;
    }

    clearTimers();
    stopTimestampRef.current = now;
    setPhaseSync('stopped');

    const finalSplits =
      s.phaseCount > 1 ? [...splitsRef.current, elapsed] : undefined;
    const inspPen = inspectionPenaltyRef.current;
    const inspUsed = inspectionStartRef.current > 0 ? inspectionStartRef.current : undefined;

    if (displayRef.current) {
      displayRef.current.textContent = formatTime(
        inspPen === '+2' ? elapsed + 2000 : inspPen === 'DNF' ? Infinity : elapsed,
        s.decimals,
        { showPlus: inspPen === '+2' }
      );
    }

    if (s.soundEnabled) {
      soundEngine.playStop();
    }

    inspectionStartRef.current = 0;
    inspectionPenaltyRef.current = 'OK';
    setInspectionPenalty('OK');
    setLiveSplits([]);

    onCompleteRef.current({
      time: elapsed,
      penalty: inspPen,
      splits: finalSplits,
      inspectionTime: inspUsed,
    });
  }, [clearTimers, setPhaseSync]);

  const beginHold = useCallback(() => {
    const s = settingsRef.current;
    if (s.holdDelay <= 0) {
      setPhaseSync('ready');
      if (s.soundEnabled) soundEngine.playReady();
      return;
    }
    setPhaseSync('holding');
    holdTimeoutRef.current = window.setTimeout(() => {
      holdTimeoutRef.current = null;
      if (phaseRef.current === 'holding') {
        setPhaseSync('ready');
        if (settingsRef.current.soundEnabled) soundEngine.playReady();
      }
    }, s.holdDelay);
  }, [setPhaseSync]);

  const handlePressDown = useCallback(() => {
    const s = settingsRef.current;
    if (s.inputMode === 'manual' || modalOpenRef.current) return;

    const current = phaseRef.current;

    // 1. If running, ANY press stops (or marks split) immediately!
    if (current === 'running') {
      stopSolveOrRecordSplit();
      return;
    }

    // 2. Enforce stop cooldown so releasing/tapping doesn't bounce
    if (performance.now() - stopTimestampRef.current < s.stopCooldown) {
      return;
    }

    // 3. If inspecting, hold prepares timer to start
    if (current === 'inspecting') {
      beginHold();
      return;
    }

    // 4. If idle or stopped:
    if (current === 'idle' || current === 'stopped') {
      if (s.inspectionEnabled) {
        // Quick tap starts inspection on release (we mark holding briefly or start immediately on up)
        // Standard WCA behavior: pressing & releasing Space starts inspection; we'll start inspection immediately on press-up!
        setPhaseSync('holding');
      } else {
        beginHold();
      }
    }
  }, [beginHold, setPhaseSync, stopSolveOrRecordSplit]);

  const handlePressUp = useCallback(() => {
    const s = settingsRef.current;
    if (s.inputMode === 'manual') return;

    const current = phaseRef.current;

    if (current === 'stopped') {
      setPhaseSync('idle');
      return;
    }

    if (current === 'ready') {
      startSolve();
      return;
    }

    if (current === 'holding') {
      if (holdTimeoutRef.current !== null) {
        window.clearTimeout(holdTimeoutRef.current);
        holdTimeoutRef.current = null;
      }
      if (s.inspectionEnabled && inspectionStartRef.current === 0) {
        // User tapped to begin 15s WCA inspection
        startInspectionLoop();
      } else if (inspectionStartRef.current > 0) {
        // Released early during inspection — return to inspecting!
        setPhaseSync('inspecting');
      } else {
        setPhaseSync('idle');
      }
    }
  }, [setPhaseSync, startInspectionLoop, startSolve]);

  // Global Keyboard handler for Spacebar / Stop / Escape
  useEffect(() => {
    const isTypingInInput = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpenRef.current || settingsRef.current.inputMode === 'manual') return;
      if (isTypingInInput(e.target)) return;

      if (e.key === 'Escape') {
        if (phaseRef.current === 'running') {
          e.preventDefault();
          clearTimers();
          stopTimestampRef.current = performance.now();
          inspectionStartRef.current = 0;
          inspectionPenaltyRef.current = 'OK';
          setInspectionPenalty('OK');
          setLiveSplits([]);
          setPhaseSync('idle');
          return;
        }
        if (
          phaseRef.current === 'inspecting' ||
          phaseRef.current === 'holding' ||
          phaseRef.current === 'ready'
        ) {
          e.preventDefault();
          stopInspection();
          return;
        }
      }

      // When running, almost any non-modifier key stops the timer (WCA/csTimer standard!)
      if (phaseRef.current === 'running') {
        if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
        e.preventDefault();
        if (!e.repeat) {
          stopSolveOrRecordSplit();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat || spaceDownRef.current) return;
        spaceDownRef.current = true;
        handlePressDown();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
        if (!modalOpenRef.current && settingsRef.current.inputMode !== 'manual') {
          e.preventDefault();
          handlePressUp();
        }
      } else if (phaseRef.current === 'stopped') {
        setPhaseSync('idle');
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [clearTimers, handlePressDown, handlePressUp, setPhaseSync, stopInspection, stopSolveOrRecordSplit]);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Sync displayed time when idle and lastSolve changes (e.g., penalty toggled or solve deleted)
  const staticDisplayText = (() => {
    if (phase === 'inspecting') return inspectionLabel;
    if (phase === 'holding' && settings.inspectionEnabled && inspectionStartRef.current > 0) {
      return inspectionLabel;
    }
    if (phase === 'ready' && inspectionStartRef.current > 0) {
      return inspectionLabel;
    }
    if (phase === 'holding' || phase === 'ready') {
      return formatTime(0, settings.decimals);
    }
    if (lastSolve) {
      return formatSolveTime(lastSolve, settings.decimals);
    }
    return formatTime(0, settings.decimals);
  })();

  // Determine timer color state
  const timerColor = (() => {
    if (phase === 'ready') return 'var(--ready)';
    if (phase === 'holding') return 'var(--holding)';
    if (phase === 'inspecting') {
      if (inspectionPenalty === 'DNF') return 'var(--danger)';
      if (inspectionPenalty === '+2') return 'var(--warn)';
      return 'var(--warn)';
    }
    if (phase === 'idle' && lastSolve?.penalty === 'DNF') return 'var(--danger)';
    return 'var(--text)';
  })();

  const isRunningOrFocus =
    settings.focusMode && (phase === 'running' || phase === 'ready');

  // Target pace delta for last solve
  const targetDelta =
    lastSolve &&
    lastSolve.penalty !== 'DNF' &&
    settings.targetTimeMs !== null
      ? getEffectiveTime(lastSolve) - settings.targetTimeMs
      : null;

  const isLastPB =
    lastSolve !== null &&
    stats.single.best !== null &&
    lastSolve.penalty !== 'DNF' &&
    getEffectiveTime(lastSolve) === stats.single.best &&
    stats.count > 1;

  // Manual entry preview
  const parsedManual = parseManualTime(manualInput);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedManual) return;
    onCompleteSolve({ time: parsedManual.time, penalty: parsedManual.penalty });
    setManualInput('');
  };

  // Timer font size classes
  const scaleClass =
    settings.timerScale === 'large'
      ? 'text-[4.75rem] sm:text-[7.5rem] md:text-[9.5rem]'
      : settings.timerScale === 'compact'
        ? 'text-[3.5rem] sm:text-[5rem] md:text-[6.25rem]'
        : 'text-[4.25rem] sm:text-[6.5rem] md:text-[8.25rem]';

  // Pointer handlers for touch / click-hold on canvas
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore taps on interactive buttons/links/inputs inside the stage
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, a, [data-interactive="true"]')) return;
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    handlePressDown();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    handlePressUp();
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    if (phaseRef.current === 'holding' || phaseRef.current === 'ready') {
      if (holdTimeoutRef.current !== null) {
        window.clearTimeout(holdTimeoutRef.current);
        holdTimeoutRef.current = null;
      }
      setPhaseSync(inspectionStartRef.current > 0 ? 'inspecting' : 'idle');
    }
  };

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className="relative flex-1 flex flex-col items-center justify-between w-full px-4 pb-5 pt-2 no-touch-select overflow-hidden"
    >
      {/* Subtle radial ambient glow behind timer */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            phase === 'ready'
              ? 'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.14), transparent 58%)'
              : phase === 'holding'
                ? 'radial-gradient(circle at 50% 45%, rgba(245,158,11,0.12), transparent 55%)'
                : phase === 'inspecting'
                  ? 'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.10), transparent 55%)'
                  : 'radial-gradient(circle at 50% 45%, var(--timer-glow), transparent 58%)',
        }}
      />

      {/* Center Timer Area */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-3xl">
        {/* Status pill above timer */}
        <div className="h-8 flex items-center justify-center mb-1">
          {phase === 'inspecting' && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider"
              style={{ backgroundColor: 'rgba(245,158,11,0.15)', color: 'var(--warn)' }}
            >
              <span>WCA Inspection</span>
              <span className="opacity-60">•</span>
              <span>Hold Space / Touch to Start</span>
              <button
                type="button"
                onClick={stopInspection}
                className="ml-1 underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Esc
              </button>
            </div>
          )}
          {phase === 'holding' && (
            <div className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--holding)' }}>
              {settings.inspectionEnabled && inspectionStartRef.current === 0
                ? 'Release to Start Inspection'
                : 'Keep Holding…'}
            </div>
          )}
          {phase === 'ready' && (
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ready)' }}>
              Release to Go!
            </div>
          )}
          {phase === 'running' && settings.phaseCount > 1 && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                Phase {liveSplits.length + 1}/{settings.phaseCount}:{' '}
                {settings.phaseLabels[liveSplits.length] ?? `Step ${liveSplits.length + 1}`}
              </span>
            </div>
          )}
          {(phase === 'idle' || phase === 'stopped') && isLastPB && settings.inputMode === 'timer' && (
            <div
              className="animate-pop-in inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide"
              style={{ backgroundColor: 'rgba(251,191,36,0.16)', color: '#fbbf24' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Personal Best Single!</span>
            </div>
          )}
          {(phase === 'idle' || phase === 'stopped') &&
            !isLastPB &&
            targetDelta !== null &&
            settings.inputMode === 'timer' && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono-timer font-semibold"
                style={{
                  backgroundColor:
                    targetDelta <= 0 ? 'rgba(16,185,129,0.14)' : 'rgba(244,63,94,0.14)',
                  color: targetDelta <= 0 ? 'var(--ready)' : 'var(--danger)',
                }}
              >
                <Target className="w-3 h-3" />
                <span>{formatDelta(targetDelta, settings.decimals)} vs goal</span>
              </div>
            )}
        </div>

        {/* Main Timer Display OR Manual Entry Box */}
        {settings.inputMode === 'manual' ? (
          <form onSubmit={handleManualSubmit} className="w-full max-w-md flex flex-col items-center gap-3">
            <input
              type="text"
              inputMode="decimal"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="12.34 or 1234"
              autoFocus
              className="w-full text-center font-mono-timer font-bold text-5xl sm:text-6xl py-4 px-5 rounded-2xl outline-none transition-all"
              style={{
                backgroundColor: 'var(--surface)',
                border: '2px solid var(--border-strong)',
                color: 'var(--text)',
              }}
            />
            <div className="flex items-center justify-between w-full px-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>
                {parsedManual ? (
                  <>
                    Will record:{' '}
                    <strong className="font-mono-timer" style={{ color: 'var(--accent)' }}>
                      {formatSolveTime(
                        { time: parsedManual.time, penalty: parsedManual.penalty },
                        settings.decimals
                      )}
                    </strong>
                  </>
                ) : (
                  'Type e.g. 1234 → 12.34, 12.34+ → +2, or dnf'
                )}
              </span>
              <button
                type="submit"
                disabled={!parsedManual}
                className="px-3.5 py-1.5 rounded-lg font-semibold transition-opacity disabled:opacity-35 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Add Solve
              </button>
            </div>
          </form>
        ) : (
          <div
            ref={displayRef}
            className={`font-mono-timer font-bold leading-none tracking-tight select-none transition-colors duration-100 ${scaleClass}`}
            style={{ color: timerColor }}
          >
            {phase === 'running' ? formatTime(0, settings.decimals) : staticDisplayText}
          </div>
        )}

        {/* Live Splits strip when running multi-phase */}
        {phase === 'running' && liveSplits.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {liveSplits.map((cumMs, idx) => {
              const segMs = idx === 0 ? cumMs : cumMs - liveSplits[idx - 1];
              return (
                <div
                  key={idx}
                  className="px-2.5 py-1 rounded-lg text-xs font-mono-timer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="opacity-65 mr-1.5">{settings.phaseLabels[idx] ?? `P${idx + 1}`}</span>
                  <strong style={{ color: 'var(--text)' }}>{formatTime(segMs, settings.decimals)}</strong>
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Post-Solve Action Bar & Helper Hint */}
        <div
          className={`chrome-transition mt-5 min-h-[40px] flex flex-col items-center gap-2.5 ${
            isRunningOrFocus || phase === 'running'
              ? 'opacity-0 pointer-events-none translate-y-2'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {lastSolve ? (
            <div
              data-interactive="true"
              className="inline-flex items-center gap-1 p-1 rounded-full shadow-sm"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                onClick={() => onToggleLastPenalty('+2')}
                title="Toggle +2 penalty (Alt+2)"
                className="px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: lastSolve.penalty === '+2' ? 'rgba(245,158,11,0.2)' : 'transparent',
                  color: lastSolve.penalty === '+2' ? 'var(--warn)' : 'var(--text-secondary)',
                }}
              >
                +2
              </button>
              <button
                type="button"
                onClick={() => onToggleLastPenalty('DNF')}
                title="Toggle DNF (Alt+D)"
                className="px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: lastSolve.penalty === 'DNF' ? 'rgba(244,63,94,0.2)' : 'transparent',
                  color: lastSolve.penalty === 'DNF' ? 'var(--danger)' : 'var(--text-secondary)',
                }}
              >
                DNF
              </button>
              <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--border)' }} />
              <button
                type="button"
                onClick={() => onOpenSolveDetail(lastSolve)}
                title="Inspect solve / Add comment"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors hover:opacity-100 opacity-80 cursor-pointer"
                style={{ color: lastSolve.comment ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lastSolve.comment ? 'Note' : 'Inspect'}</span>
              </button>
              <button
                type="button"
                onClick={onDeleteLastSolve}
                title="Delete last solve (Alt+Z)"
                className="p-1.5 rounded-full transition-colors hover:opacity-100 opacity-75 cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-center" style={{ color: 'var(--text-muted)' }}>
              {settings.inputMode === 'manual'
                ? 'Manual entry mode active — type your time and press Enter'
                : settings.inspectionEnabled
                  ? 'Tap Spacebar or screen to start 15s WCA inspection'
                  : 'Hold Spacebar or touch screen until green, release to start'}
            </p>
          )}

          {/* Last solve split breakdown preview */}
          {lastSolve?.splits && lastSolve.splits.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {lastSolve.splits.map((cum, i) => {
                const seg = i === 0 ? cum : cum - lastSolve.splits![i - 1];
                return (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-md text-[11px] font-mono-timer"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {settings.phaseLabels[i] ?? `P${i + 1}`}: {formatTime(seg, settings.decimals)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Dock: Quick Stats + 2D Scramble Preview + Mode Switch */}
      <div
        className={`chrome-transition relative z-10 w-full max-w-4xl flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 ${
          isRunningOrFocus || phase === 'running'
            ? 'opacity-0 pointer-events-none translate-y-3'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Quick WCA Stats Strip */}
        {settings.showQuickStats ? (
          <div
            data-interactive="true"
            className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3 px-4 py-2.5 rounded-2xl"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <QuickStatPill
              label="Ao5"
              value={formatTime(stats.ao5.current, settings.decimals)}
              sub={stats.ao5.best !== null ? `PB ${formatTime(stats.ao5.best, settings.decimals)}` : undefined}
            />
            <div className="w-px h-7" style={{ backgroundColor: 'var(--border)' }} />
            <QuickStatPill
              label="Ao12"
              value={formatTime(stats.ao12.current, settings.decimals)}
              sub={stats.ao12.best !== null ? `PB ${formatTime(stats.ao12.best, settings.decimals)}` : undefined}
            />
            <div className="w-px h-7 hidden md:block" style={{ backgroundColor: 'var(--border)' }} />
            <div className="hidden md:block">
              <QuickStatPill
                label="Best"
                value={formatTime(stats.single.best, settings.decimals)}
                sub={stats.mean !== null ? `μ ${formatTime(stats.mean, settings.decimals)}` : undefined}
              />
            </div>
            {stats.bpa5 !== null && (
              <>
                <div className="w-px h-7 hidden lg:block" style={{ backgroundColor: 'var(--border)' }} />
                <div className="hidden lg:block">
                  <QuickStatPill
                    label="BPA / WPA"
                    value={formatTime(stats.bpa5, settings.decimals)}
                    sub={`WPA ${formatTime(stats.wpa5, settings.decimals)}`}
                  />
                </div>
              </>
            )}
          </div>
        ) : (
          <div />
        )}

        {/* Right corner: Quick mode toggle + Interactive 2D Scramble Preview */}
        <div data-interactive="true" className="flex items-end gap-2.5">
          <button
            type="button"
            onClick={onToggleInputMode}
            title="Switch between Timer & Manual Typing (M)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            {settings.inputMode === 'manual' ? (
              <>
                <TimerIcon className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Timer</span>
              </>
            ) : (
              <>
                <Keyboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Manual</span>
              </>
            )}
          </button>

          {settings.showScramblePreview && (
            <button
              type="button"
              onClick={onExpandPreview}
              title="Click to inspect 2D scramble net"
              className="group relative rounded-2xl p-2 transition-all hover:scale-[1.03] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <ScramblePreview puzzle={puzzle} scramble={scramble} compact />
              <span
                className="absolute top-1.5 right-1.5 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
              >
                <Maximize2 className="w-3 h-3" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Cancel active solve hint in focus mode */}
      {phase === 'running' && (
        <div
          className="pointer-events-none absolute bottom-4 text-[11px] font-medium opacity-35 flex items-center gap-1.5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Press any key or tap to stop • Esc to discard</span>
        </div>
      )}
    </div>
  );
}

function QuickStatPill({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex flex-col min-w-[66px]">
      <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <span className="font-mono-timer text-sm sm:text-base font-bold leading-tight" style={{ color: 'var(--text)' }}>
        {value}
      </span>
      {sub && (
        <span className="font-mono-timer text-[10px] leading-tight" style={{ color: 'var(--text-secondary)' }}>
          {sub}
        </span>
      )}
    </div>
  );
}
