import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flag,
  Hand,
  Keyboard,
  Maximize2,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Target,
  Timer as TimerIcon,
  Trash2,
} from 'lucide-react';
import type { Penalty, PuzzleType, SessionStats, Settings, Solve, TimerPhase } from '../types';
import { formatDelta, formatSolveTime, formatTime, getEffectiveTime, parseManualTime } from '../lib/format';
import { getPuzzleMeta } from '../lib/scrambler';
import { soundEngine } from '../lib/audio';
import { stackmatDecoder, type StackmatPacket } from '../lib/stackmat';
import { ScramblePreview } from './ScramblePreview';

interface TimerStageProps {
  puzzle: PuzzleType;
  scramble: string;
  previewScramble: string;
  settings: Settings;
  stats: SessionStats;
  /** Session historical average segment time (ms) per phase for LiveSplit pace deltas */
  avgSplitSegments?: number[];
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
  onInspectAverage: (kind: 'ao5' | 'ao12') => void;
  onExpandPreview: () => void;
  onTogglePreviewMode: () => void;
  onToggleInputMode: () => void;
}

export function TimerStage({
  puzzle,
  previewScramble,
  settings,
  stats,
  avgSplitSegments = [],
  lastSolve,
  modalOpen,
  onPhaseChange,
  onCompleteSolve,
  onToggleLastPenalty,
  onDeleteLastSolve,
  onOpenSolveDetail,
  onInspectAverage,
  onExpandPreview,
  onTogglePreviewMode,
  onToggleInputMode,
}: TimerStageProps) {
  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [liveSplits, setLiveSplits] = useState<number[]>([]);
  const [inspectionLabel, setInspectionLabel] = useState<string>('15');
  const [inspectionPenalty, setInspectionPenalty] = useState<Penalty>('OK');
  const [manualInput, setManualInput] = useState('');
  const [leftPadDown, setLeftPadDown] = useState(false);
  const [rightPadDown, setRightPadDown] = useState(false);
  const [stackmatState, setStackmatState] = useState<{
    connected: boolean;
    error: string | null;
    packet: StackmatPacket | null;
  }>({ connected: false, error: null, packet: null });
  const stackmatWasRunningRef = useRef(false);

  // High-precision mutable refs (zero React re-renders during active solve!)
  const phaseRef = useRef<TimerPhase>('idle');
  const displayRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(0);
  const stopTimestampRef = useRef<number>(0);
  const holdTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const leftPadPtrRef = useRef<number | null>(null);
  const rightPadPtrRef = useRef<number | null>(null);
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

  // Cancel inspection cleanly if user disables it mid-countdown
  useEffect(() => {
    if (!settings.inspectionEnabled && phaseRef.current === 'inspecting') {
      stopInspection();
    }
  }, [settings.inspectionEnabled, stopInspection]);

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

    inspectionStartRef.current = usedInspection ?? 0;
    inspectionPenaltyRef.current = inspPen;

    startRunLoop();
  }, [clearTimers, setPhaseSync, startRunLoop]);

  const stopSolveOrRecordSplit = useCallback(() => {
    const now = performance.now();
    const elapsed = Math.max(10, Math.round(now - startTimeRef.current));
    const s = settingsRef.current;

    if (s.phaseCount > 1 && splitsRef.current.length < s.phaseCount - 1) {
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
    if (s.inputMode !== 'timer' || modalOpenRef.current) return;

    const current = phaseRef.current;

    if (current === 'running') {
      stopSolveOrRecordSplit();
      return;
    }

    if (performance.now() - stopTimestampRef.current < s.stopCooldown) {
      return;
    }

    if (current === 'inspecting') {
      beginHold();
      return;
    }

    if (current === 'idle' || current === 'stopped') {
      if (s.inspectionEnabled) {
        setPhaseSync('holding');
      } else {
        beginHold();
      }
    }
  }, [beginHold, setPhaseSync, stopSolveOrRecordSplit]);

  const handlePressUp = useCallback(() => {
    const s = settingsRef.current;
    if (s.inputMode !== 'timer') return;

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
        startInspectionLoop();
      } else if (inspectionStartRef.current > 0) {
        setPhaseSync('inspecting');
      } else {
        setPhaseSync('idle');
      }
    }
  }, [setPhaseSync, startInspectionLoop, startSolve]);

  // Global Keyboard handler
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

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Physical Stackmat G4/G5 Audio Decoder lifecycle
  useEffect(() => {
    if (settings.inputMode !== 'stackmat') {
      stackmatDecoder.stop();
      setStackmatState({ connected: false, error: null, packet: null });
      stackmatWasRunningRef.current = false;
      return;
    }

    let cancelled = false;
    stackmatDecoder
      .start((packet) => {
        if (cancelled) return;
        setStackmatState({ connected: true, error: null, packet });

        if (packet.running) {
          stackmatWasRunningRef.current = true;
          if (phaseRef.current !== 'running') setPhaseSync('running');
          if (displayRef.current) {
            displayRef.current.textContent = formatTime(packet.timeMs, settingsRef.current.decimals);
          }
        } else if (packet.ready) {
          if (phaseRef.current !== 'ready') setPhaseSync('ready');
        } else if (packet.leftHand || packet.rightHand) {
          if (phaseRef.current !== 'holding') setPhaseSync('holding');
        } else {
          if (stackmatWasRunningRef.current && packet.timeMs > 0) {
            stackmatWasRunningRef.current = false;
            setPhaseSync('idle');
            if (settingsRef.current.soundEnabled) soundEngine.playStop();
            onCompleteRef.current({ time: packet.timeMs, penalty: 'OK' });
          } else if (phaseRef.current !== 'idle') {
            setPhaseSync('idle');
          }
        }
      })
      .then(() => {
        if (!cancelled) {
          setStackmatState((s) => ({ ...s, connected: true, error: null }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStackmatState({
            connected: false,
            error: err instanceof Error ? err.message : 'Unable to access microphone for Stackmat input.',
            packet: null,
          });
        }
      });

    return () => {
      cancelled = true;
      stackmatDecoder.stop();
    };
  }, [setPhaseSync, settings.inputMode]);

  // Two-Hand Stackmat Pad handlers
  const handleTwoHandDown = (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (side === 'left') {
      leftPadPtrRef.current = e.pointerId;
      setLeftPadDown(true);
    } else {
      rightPadPtrRef.current = e.pointerId;
      setRightPadDown(true);
    }

    if (phaseRef.current === 'running') {
      stopSolveOrRecordSplit();
      return;
    }

    // Both hands down arms the timer!
    if (leftPadPtrRef.current !== null && rightPadPtrRef.current !== null) {
      handlePressDown();
    }
  };

  const handleTwoHandUp = (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (side === 'left' && leftPadPtrRef.current === e.pointerId) {
      leftPadPtrRef.current = null;
      setLeftPadDown(false);
    } else if (side === 'right' && rightPadPtrRef.current === e.pointerId) {
      rightPadPtrRef.current = null;
      setRightPadDown(false);
    }

    if (phaseRef.current === 'ready' || phaseRef.current === 'holding' || phaseRef.current === 'stopped') {
      handlePressUp();
    }
  };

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

  const timerColor = (() => {
    if (phase === 'ready') return 'var(--ready)';
    if (phase === 'holding') return 'var(--holding)';
    if (phase === 'inspecting') {
      if (inspectionPenalty === 'DNF') return 'var(--danger)';
      return 'var(--warn)';
    }
    if (phase === 'idle' && lastSolve?.penalty === 'DNF') return 'var(--danger)';
    return 'var(--text)';
  })();

  const isRunningOrFocus =
    settings.focusMode && (phase === 'running' || phase === 'ready');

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

  const parsedManual = parseManualTime(manualInput);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedManual) return;
    onCompleteSolve({ time: parsedManual.time, penalty: parsedManual.penalty });
    setManualInput('');
  };

  const scaleClass =
    settings.timerScale === 'large'
      ? 'text-[4.75rem] sm:text-[7.5rem] md:text-[9.5rem]'
      : settings.timerScale === 'compact'
        ? 'text-[3.5rem] sm:text-[5rem] md:text-[6.25rem]'
        : 'text-[4.25rem] sm:text-[6.5rem] md:text-[8.25rem]';

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (settings.touchpadMode === 'two-hand' && phaseRef.current !== 'running') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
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

  const puzzleMeta = getPuzzleMeta(puzzle);
  const canToggle3D = puzzleMeta.previewKind === 'cube';

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className="relative flex-1 flex flex-col items-center justify-between w-full px-4 pb-5 pt-2 no-touch-select overflow-hidden"
    >
      {/* Subtle precision engineering dot-grid canvas */}
      <div
        className={`pointer-events-none absolute inset-0 stage-grid-bg transition-opacity duration-500 ${
          phase === 'running' ? 'opacity-20' : 'opacity-100'
        }`}
      />

      {/* Dynamic ambient aura behind timer */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-300"
        style={{
          background:
            phase === 'ready'
              ? 'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--ready) 20%, transparent), transparent 56%)'
              : phase === 'holding'
                ? 'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--warn) 16%, transparent), transparent 54%)'
                : phase === 'inspecting'
                  ? 'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--gold) 12%, transparent), transparent 54%)'
                  : 'radial-gradient(circle at 50% 45%, var(--timer-glow), transparent 58%)',
        }}
      />

      {/* Subtle tactile arming halo ring */}
      <div
        className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[280px] h-[280px] sm:w-[420px] sm:h-[420px] rounded-full transition-all duration-300"
        style={{
          border:
            phase === 'ready'
              ? '1.5px solid var(--ready)'
              : phase === 'holding'
                ? '1.5px solid var(--holding)'
                : '1px solid transparent',
          opacity: phase === 'ready' ? 0.35 : phase === 'holding' ? 0.22 : 0,
          transform:
            phase === 'ready'
              ? 'scale(1.02)'
              : phase === 'holding'
                ? 'scale(0.95)'
                : 'scale(0.88)',
          boxShadow:
            phase === 'ready'
              ? '0 0 60px var(--ready-glow), inset 0 0 40px var(--ready-glow)'
              : phase === 'holding'
                ? '0 0 40px var(--holding-glow)'
                : 'none',
        }}
      />

      {/* Center Timer Area */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-3xl">
        {/* Status pill above timer */}
        <div className="h-8 flex items-center justify-center mb-1">
          {phase === 'inspecting' && (
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider"
              style={{ backgroundColor: 'color-mix(in srgb, var(--warn) 15%, transparent)', color: 'var(--warn)' }}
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
              style={{ backgroundColor: 'color-mix(in srgb, var(--gold) 16%, transparent)', color: 'var(--gold)' }}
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
                    targetDelta <= 0 ? 'color-mix(in srgb, var(--ready) 14%, transparent)' : 'color-mix(in srgb, var(--danger) 14%, transparent)',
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
          <div className="flex flex-col items-center">
            <div
              ref={displayRef}
              className={`font-mono-timer font-bold leading-none tracking-[-0.045em] select-none transition-all duration-150 ${scaleClass}`}
              style={{
                color: timerColor,
                textShadow:
                  phase === 'ready'
                    ? '0 0 36px var(--ready-glow)'
                    : phase === 'holding'
                      ? '0 0 28px var(--holding-glow)'
                      : 'none',
              }}
            >
              {phase === 'running' ? formatTime(0, settings.decimals) : staticDisplayText}
            </div>

            {/* Tactile Hold Progress Bar (visible while holding or ready) */}
            <div className="h-1.5 w-48 sm:w-64 mt-3 rounded-full overflow-hidden transition-opacity duration-150"
              style={{
                backgroundColor: 'var(--surface)',
                opacity:
                  (phase === 'holding' || phase === 'ready') &&
                  !(settings.inspectionEnabled && inspectionStartRef.current === 0)
                    ? 1
                    : 0,
              }}
            >
              <div
                key={phase === 'holding' ? 'arming' : phase}
                className="h-full w-full rounded-full motion-essential"
                style={{
                  transformOrigin: 'left center',
                  transform: phase === 'ready' || phase === 'holding' ? 'scaleX(1)' : 'scaleX(0)',
                  backgroundColor: phase === 'ready' ? 'var(--ready)' : 'var(--holding)',
                  animation:
                    phase === 'holding' && settings.holdDelay > 0
                      ? `hold-fill ${settings.holdDelay}ms linear forwards`
                      : undefined,
                }}
              />
            </div>
          </div>
        )}

        {/* Live Splits strip when running multi-phase (with LiveSplit pace deltas!) */}
        {phase === 'running' && liveSplits.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {liveSplits.map((cumMs, idx) => {
              const segMs = idx === 0 ? cumMs : cumMs - liveSplits[idx - 1];
              const refAvg = avgSplitSegments[idx];
              const delta = refAvg !== undefined && refAvg > 0 ? segMs - refAvg : null;
              return (
                <div
                  key={idx}
                  className="px-2.5 py-1 rounded-lg text-xs font-mono-timer flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="opacity-65">{settings.phaseLabels[idx] ?? `P${idx + 1}`}</span>
                  <strong style={{ color: 'var(--text)' }}>{formatTime(segMs, settings.decimals)}</strong>
                  {delta !== null && (
                    <span
                      className="text-xs font-bold"
                      style={{ color: delta <= 0 ? 'var(--ready)' : 'var(--danger)' }}
                    >
                      ({formatDelta(delta, 2)})
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Post-Solve Action Bar & Helper Hint */}
        <div
          className={`chrome-transition mt-3 min-h-[40px] flex flex-col items-center gap-2.5 ${
            isRunningOrFocus || phase === 'running'
              ? 'opacity-0 pointer-events-none translate-y-2'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {lastSolve ? (
            <div
              data-interactive="true"
              className="studio-card inline-flex items-center gap-1 p-1 rounded-full"
            >
              <button
                type="button"
                onClick={() => onToggleLastPenalty('+2')}
                title="Toggle +2 penalty (Alt+2)"
                className="px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: lastSolve.penalty === '+2' ? 'color-mix(in srgb, var(--warn) 20%, transparent)' : 'transparent',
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
                  backgroundColor: lastSolve.penalty === 'DNF' ? 'color-mix(in srgb, var(--danger) 20%, transparent)' : 'transparent',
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
                title="Delete last solve (Alt+Z)" aria-label="Delete last solve (Alt+Z)"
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
                : settings.inputMode === 'stackmat'
                  ? stackmatState.error
                    ? `Stackmat Error: ${stackmatState.error}`
                    : stackmatState.packet
                      ? `Stackmat G4/G5 Signal Locked • ${stackmatState.packet.ready ? 'Ready' : stackmatState.packet.running ? 'Running' : 'Idle'}`
                      : 'Listening on Microphone / Line-In for Stackmat G3/G4/G5 audio signal…'
                  : settings.touchpadMode === 'two-hand'
                    ? 'Place both hands on the Stackmat pads below (or hold Spacebar)'
                    : settings.inspectionEnabled
                      ? 'Tap Spacebar or screen to start 15s WCA inspection'
                      : 'Hold Spacebar or touch screen until green, release to start'}
            </p>
          )}

          {lastSolve?.splits && lastSolve.splits.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {lastSolve.splits.map((cum, i) => {
                const seg = i === 0 ? cum : cum - lastSolve.splits![i - 1];
                return (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-md text-xs font-mono-timer"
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

        {/* Two-Hand Stackmat Touchpads (when enabled) */}
        {settings.touchpadMode === 'two-hand' && settings.inputMode === 'timer' && (
          <div
            data-interactive="true"
            className="mt-6 w-full max-w-2xl grid grid-cols-2 gap-4 sm:gap-8"
          >
            {(['left', 'right'] as const).map((side) => {
              const down = side === 'left' ? leftPadDown : rightPadDown;
              return (
                <div
                  key={side}
                  onPointerDown={(e) => handleTwoHandDown(side, e)}
                  onPointerUp={(e) => handleTwoHandUp(side, e)}
                  onPointerCancel={(e) => handleTwoHandUp(side, e)}
                  className="h-24 sm:h-28 rounded-3xl flex flex-col items-center justify-center gap-1.5 transition-all select-none touch-none cursor-pointer"
                  style={{
                    backgroundColor: down
                      ? phase === 'ready'
                        ? 'color-mix(in srgb, var(--ready) 22%, transparent)'
                        : 'color-mix(in srgb, var(--warn) 18%, transparent)'
                      : 'var(--surface)',
                    border: down
                      ? `2px solid ${phase === 'ready' ? 'var(--ready)' : 'var(--holding)'}`
                      : '2px dashed var(--border-strong)',
                    transform: down ? 'scale(0.97)' : 'scale(1)',
                  }}
                >
                  <Hand
                    className={`w-6 h-6 ${side === 'left' ? '-scale-x-100' : ''}`}
                    style={{
                      color: down
                        ? phase === 'ready'
                          ? 'var(--ready)'
                          : 'var(--holding)'
                        : 'var(--text-muted)',
                    }}
                  />
                  <span
                    className="text-xs font-bold uppercase tracking-widest"
                    style={{ color: down ? 'var(--text)' : 'var(--text-muted)' }}
                  >
                    {side} pad
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Dock: Quick Stats + Interactive 3D/2D Scramble Preview + Mode Switch */}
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
            className="studio-card flex flex-wrap items-center justify-center sm:justify-start gap-2.5 sm:gap-3.5 px-4 py-2.5 rounded-2xl"
          >
            <QuickStatPill
              label="Ao5"
              value={formatTime(stats.ao5.current, settings.decimals)}
              sub={stats.ao5.best !== null ? `PB ${formatTime(stats.ao5.best, settings.decimals)}` : undefined}
              clickable={stats.ao5.current !== null}
              onClick={() => onInspectAverage('ao5')}
            />
            <div className="w-px h-7" style={{ backgroundColor: 'var(--border)' }} />
            <QuickStatPill
              label="Ao12"
              value={formatTime(stats.ao12.current, settings.decimals)}
              sub={stats.ao12.best !== null ? `PB ${formatTime(stats.ao12.best, settings.decimals)}` : undefined}
              clickable={stats.ao12.current !== null}
              onClick={() => onInspectAverage('ao12')}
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

        {/* Right corner: Quick mode toggle + Interactive 3D/2D Scramble Preview */}
        <div data-interactive="true" className="flex items-end gap-2.5">
          <button
            type="button"
            onClick={onToggleInputMode}
            title="Cycle Timer / Manual / Stackmat Input (M)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              color: settings.inputMode !== 'timer' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {settings.inputMode === 'manual' ? (
              <>
                <Keyboard className="w-3.5 h-3.5" />
                <span>Manual</span>
              </>
            ) : settings.inputMode === 'stackmat' ? (
              <>
                <Hand className="w-3.5 h-3.5" />
                <span>Stackmat</span>
              </>
            ) : (
              <>
                <TimerIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Timer</span>
              </>
            )}
          </button>

          {settings.showScramblePreview && (
            <div
              className="studio-card group relative rounded-2xl p-2 transition-all hover:scale-[1.02]"
            >
              <div onClick={onExpandPreview} className="cursor-pointer" title="Click to inspect & rotate scramble">
                <ScramblePreview
                  puzzle={puzzle}
                  scramble={previewScramble}
                  mode={settings.previewMode}
                  colorScheme={settings.colorScheme}
                  compact
                />
              </div>
              <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                {canToggle3D && (
                  <button
                    type="button"
                    onClick={onTogglePreviewMode}
                    title={`Switch to ${settings.previewMode === '3d' ? '2D Net' : '3D Cube'}`}
                    className="px-1.5 py-0.5 rounded-md text-xs font-bold uppercase opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg)',
                      border: '1px solid var(--border)',
                      color: 'var(--accent)',
                    }}
                  >
                    {settings.previewMode === '3d' ? '3D' : '2D'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExpandPreview}
                  title="Expand interactive scramble view" aria-label="Expand interactive scramble view"
                  className="p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cancel active solve hint in focus mode */}
      {phase === 'running' && (
        <div
          className="pointer-events-none absolute bottom-4 text-xs font-medium opacity-35 flex items-center gap-1.5"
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
  clickable,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  clickable?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <span className="font-mono-timer text-sm sm:text-base font-bold leading-tight" style={{ color: 'var(--text)' }}>
        {value}
      </span>
      {sub && (
        <span className="font-mono-timer text-xs leading-tight" style={{ color: 'var(--text-secondary)' }}>
          {sub}
        </span>
      )}
    </>
  );

  if (clickable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={`Inspect ${label} solves & export PNG card`}
        className="row-hover flex flex-col min-w-[68px] text-left rounded-lg px-2 py-0.5 -mx-1.5 -my-0.5 transition-colors cursor-pointer"
      >
        {inner}
      </button>
    );
  }

  return <div className="flex flex-col min-w-[66px]">{inner}</div>;
}
