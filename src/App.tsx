import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bluetooth,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Command,
  Copy,
  Download,
  History,
  Keyboard,
  Orbit,
  PanelLeft,
  Pause,
  Play,
  Settings as SettingsIcon,
  SkipBack,
  SkipForward,
  Swords,
  Timer as TimerIcon,
  Trophy,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type { Penalty, PuzzleType, Session, Settings, Solve, TimerPhase, ToastMessage } from './types';
import {
  createId,
  exportBackupJSON,
  exportSessionCSV,
  loadActiveSessionId,
  loadSessions,
  loadSettings,
  parseImportedJSON,
  prepareImportedSessions,
  ensureUniqueIds,
  saveActiveSessionId,
  saveSessions,
  saveSettings,
  triggerFileDownload,
} from './lib/storage';
import { calculateSessionStats, detectNewPBs, extractAverageWindow } from './lib/stats';
import { generateScramble, getPuzzleMeta } from './lib/scrambler';
import { formatSessionSummaryText } from './lib/format';
import { applyThemeToDocument } from './lib/themes';
import { soundEngine } from './lib/audio';
import type { AlgEntry } from './lib/algorithms';
import { useWakeLock } from './hooks/useWakeLock';
import { usePwaInstall } from './hooks/usePwaInstall';
import { Sidebar, type AverageInspectRequest } from './components/Sidebar';
import { ScrambleBar } from './components/ScrambleBar';
import { TimerStage } from './components/TimerStage';
import { ScramblePreview } from './components/ScramblePreview';
import { SolveDetailModal } from './components/SolveDetailModal';
import { AverageDetailModal } from './components/AverageDetailModal';
import { CompetitionBar } from './components/CompetitionBar';
import { CommandPalette } from './components/CommandPalette';
import { ConfettiOverlay } from './components/ConfettiOverlay';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ToastContainer } from './components/Toast';
import {
  startDesktopUpdater,
  type UpdateReadyDetail,
  type UpdateStatusDetail,
} from './lib/desktopUpdater';

// Lazy-loaded feature studios for lightning-fast initial PWA cold start (still 100% Workbox precached offline!)
const AnalyticsModal = lazy(() =>
  import('./components/AnalyticsModal').then((m) => ({ default: m.AnalyticsModal }))
);
const RecordsModal = lazy(() =>
  import('./components/RecordsModal').then((m) => ({ default: m.RecordsModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const ToolsModal = lazy(() =>
  import('./components/ToolsModal').then((m) => ({ default: m.ToolsModal }))
);
const VirtualCubeModal = lazy(() =>
  import('./components/VirtualCubeModal').then((m) => ({ default: m.VirtualCubeModal }))
);
const SmartCubeModal = lazy(() =>
  import('./components/SmartCubeModal').then((m) => ({ default: m.SmartCubeModal }))
);
const BattleModal = lazy(() =>
  import('./components/BattleModal').then((m) => ({ default: m.BattleModal }))
);
const ScrambleQueueModal = lazy(() =>
  import('./components/ScrambleQueueModal').then((m) => ({ default: m.ScrambleQueueModal }))
);

export function App() {
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string>(() =>
    loadActiveSessionId(loadSessions())
  );
  const [settings, setSettings] = useState<Settings>(() => loadSettings());

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  // Scramble state with history stack & partial move step inspector
  const [scrambleHistory, setScrambleHistory] = useState<string[]>(() => [
    generateScramble(activeSession.puzzle),
  ]);
  const [scrambleIdx, setScrambleIdx] = useState(0);
  const [scrambleLocked, setScrambleLocked] = useState(false);
  const [scrambleQueue, setScrambleQueue] = useState<string[]>([]);
  const [activeStepIndex, setActiveStepIndex] = useState<number | null>(null);

  // WCA Competition 5-Solve Round state
  const [compMode, setCompMode] = useState(false);
  const [compSolveIds, setCompSolveIds] = useState<string[]>([]);

  // Background Metronome state (lifted so header shows live indicator!)
  const [metroRunning, setMetroRunning] = useState(false);
  const [metroBpm, setMetroBpm] = useState(120);

  // Lightbox Scramble Playback state
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewSpeed, setPreviewSpeed] = useState<0.5 | 1 | 2>(1);
  const [previewAutoOrbit, setPreviewAutoOrbit] = useState(false);
  const [previewCopied, setPreviewCopied] = useState(false);

  // UI & Modal state
  const [timerPhase, setTimerPhase] = useState<TimerPhase>('idle');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [selectedSolveId, setSelectedSolveId] = useState<string | null>(null);
  const [avgInspectReq, setAvgInspectReq] = useState<AverageInspectRequest | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [virtualCubeOpen, setVirtualCubeOpen] = useState(false);
  const [smartCubeOpen, setSmartCubeOpen] = useState(false);
  const [battleOpen, setBattleOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [confettiCount, setConfettiCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { canInstall, isOnline, promptInstall } = usePwaInstall();
  useWakeLock(settings.wakeLock);

  const currentScramble = scrambleHistory[scrambleIdx] ?? '';
  const scrambleTokens = useMemo(
    () => (currentScramble.includes('\n') ? [] : currentScramble.split(/\s+/).filter(Boolean)),
    [currentScramble]
  );

  // Partial scramble string when user clicks a specific move token on ScrambleBar
  const previewScramble = useMemo(() => {
    if (activeStepIndex === null || scrambleTokens.length === 0) return currentScramble;
    return scrambleTokens.slice(0, activeStepIndex + 1).join(' ');
  }, [activeStepIndex, currentScramble, scrambleTokens]);

  // Lightbox scrubbed scramble
  const lightboxScramble = useMemo(() => {
    if (previewStep === null || scrambleTokens.length === 0) return currentScramble;
    return scrambleTokens.slice(0, previewStep).join(' ');
  }, [currentScramble, previewStep, scrambleTokens]);

  const stats = useMemo(() => calculateSessionStats(activeSession.solves), [activeSession.solves]);

  // Historical session average segment time per phase for LiveSplit live pace deltas
  const avgSplitSegments = useMemo(() => {
    const withSplits = activeSession.solves.filter(
      (s) => s.penalty !== 'DNF' && s.splits && s.splits.length > 1
    );
    if (withSplits.length === 0) return [];
    const maxPhases = Math.max(...withSplits.map((s) => s.splits!.length));
    const sums = new Array<number>(maxPhases).fill(0);
    const counts = new Array<number>(maxPhases).fill(0);
    for (const s of withSplits) {
      const sp = s.splits!;
      for (let i = 0; i < sp.length; i++) {
        sums[i] += i === 0 ? sp[i] : sp[i] - sp[i - 1];
        counts[i] += 1;
      }
    }
    return sums.map((sum, i) => (counts[i] > 0 ? Math.round(sum / counts[i]) : 0));
  }, [activeSession.solves]);
  const lastSolve =
    activeSession.solves.length > 0
      ? activeSession.solves[activeSession.solves.length - 1]
      : null;

  const compSolves = useMemo(() => {
    const map = new Map(activeSession.solves.map((s) => [s.id, s]));
    return compSolveIds.map((id) => map.get(id)).filter((s): s is Solve => Boolean(s));
  }, [activeSession.solves, compSolveIds]);

  const selectedSolveInfo = useMemo(() => {
    if (!selectedSolveId) return null;
    const idx = activeSession.solves.findIndex((s) => s.id === selectedSolveId);
    if (idx === -1) return null;
    return { solve: activeSession.solves[idx], number: idx + 1 };
  }, [activeSession.solves, selectedSolveId]);

  const averageDetail = useMemo(() => {
    if (!avgInspectReq) return null;
    return extractAverageWindow(
      activeSession.solves,
      avgInspectReq.size,
      avgInspectReq.endIndex,
      avgInspectReq.label,
      settings.decimals
    );
  }, [activeSession.solves, avgInspectReq, settings.decimals]);

  const anyModalOpen =
    Boolean(selectedSolveInfo) ||
    Boolean(averageDetail) ||
    analyticsOpen ||
    recordsOpen ||
    settingsOpen ||
    toolsOpen ||
    virtualCubeOpen ||
    smartCubeOpen ||
    battleOpen ||
    queueOpen ||
    commandPaletteOpen ||
    shortcutsOpen ||
    previewExpanded;

  const focusDimmed =
    settings.focusMode && (timerPhase === 'running' || timerPhase === 'ready');

  // Persist changes
  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  // Handle PWA OS Jump-List Shortcut deep links (/?mode=comp|battle|tools|virtual|smart)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (!mode) return;
    if (mode === 'comp') setCompMode(true);
    else if (mode === 'battle') setBattleOpen(true);
    else if (mode === 'tools') setToolsOpen(true);
    else if (mode === 'virtual') setVirtualCubeOpen(true);
    else if (mode === 'smart') setSmartCubeOpen(true);
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  useEffect(() => {
    saveActiveSessionId(activeSession.id);
  }, [activeSession.id]);

  useEffect(() => {
    saveSettings(settings);
    applyThemeToDocument(settings.theme);
  }, [settings]);

  // Reset move-step inspector when scramble changes
  useEffect(() => {
    setActiveStepIndex(null);
    setPreviewStep(null);
    setPreviewPlaying(false);
  }, [currentScramble]);

  // Animated move-by-move playback inside expanded scramble lightbox
  useEffect(() => {
    if (!previewExpanded || !previewPlaying || scrambleTokens.length === 0) return;
    const tickMs = previewSpeed === 0.5 ? 740 : previewSpeed === 2 ? 270 : 450;
    const id = window.setInterval(() => {
      setPreviewStep((prev) => {
        const cur = prev === null ? 0 : prev;
        if (cur >= scrambleTokens.length) {
          setPreviewPlaying(false);
          return scrambleTokens.length;
        }
        return cur + 1;
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [previewExpanded, previewPlaying, previewSpeed, scrambleTokens.length]);

  // Lightbox keyboard controls (Esc close, Space play/pause, Left/Right step)
  useEffect(() => {
    if (!previewExpanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewExpanded(false);
        setPreviewPlaying(false);
      } else if (e.code === 'Space' && scrambleTokens.length > 0) {
        e.preventDefault();
        setPreviewStep((cur) =>
          (cur ?? scrambleTokens.length) >= scrambleTokens.length ? 0 : cur
        );
        setPreviewPlaying((p) => !p);
      } else if (e.key === 'ArrowRight' && scrambleTokens.length > 0) {
        e.preventDefault();
        setPreviewPlaying(false);
        setPreviewStep((s) => Math.min(scrambleTokens.length, (s ?? scrambleTokens.length) + 1));
      } else if (e.key === 'ArrowLeft' && scrambleTokens.length > 0) {
        e.preventDefault();
        setPreviewPlaying(false);
        setPreviewStep((s) => Math.max(0, (s ?? scrambleTokens.length) - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewExpanded, scrambleTokens.length]);

  // Toast helper
  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>, durationMs = 3600) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  // PWA Service Worker + desktop auto-updater notifications
  useEffect(() => {
    const onOfflineReady = () => {
      pushToast({
        title: 'Ready for offline use',
        description: 'Kyube Timer is cached locally on this device.',
        variant: 'success',
      });
    };
    const onUpdateReady = (e: Event) => {
      const detail = (e as CustomEvent<UpdateReadyDetail>).detail;
      const desktop = Boolean(detail?.title);
      pushToast(
        {
          title: detail?.title ?? 'Update available',
          description: detail?.description ?? 'A newer version of Kyube Timer is ready.',
          actionLabel: detail?.actionLabel ?? 'Reload',
          onAction: () => detail?.reload?.(),
        },
        // Desktop updates restart the app, so give the user time to finish a solve first.
        desktop ? 30000 : 12000
      );
    };
    const onUpdateStatus = (e: Event) => {
      const detail = (e as CustomEvent<UpdateStatusDetail>).detail;
      if (detail) pushToast(detail, detail.variant === 'warning' ? 8000 : 3600);
    };

    window.addEventListener('kyube:offline-ready', onOfflineReady);
    window.addEventListener('kyube:update-ready', onUpdateReady);
    window.addEventListener('kyube:update-status', onUpdateStatus);
    startDesktopUpdater();
    return () => {
      window.removeEventListener('kyube:offline-ready', onOfflineReady);
      window.removeEventListener('kyube:update-ready', onUpdateReady);
      window.removeEventListener('kyube:update-status', onUpdateStatus);
    };
  }, [pushToast]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSetMetronome = useCallback((running: boolean, bpm: number) => {
    setMetroRunning(running);
    setMetroBpm(bpm);
    if (!running) {
      soundEngine.stopMetronome();
    }
  }, []);

  // Scramble controls (automatically pulls from Scramble Queue if active!)
  const pushNewScramble = useCallback(
    (puzzleOverride?: PuzzleType) => {
      if (!puzzleOverride && scrambleQueue.length > 0) {
        const [nextFromQueue, ...rest] = scrambleQueue;
        setScrambleQueue(rest);
        setScrambleHistory((prev) => [
          ...prev.slice(Math.max(0, prev.length - 25), scrambleIdx + 1),
          nextFromQueue,
        ]);
        setScrambleIdx((prev) => Math.min(prev + 1, 25));
        return;
      }
      const targetPuzzle = puzzleOverride ?? activeSession.puzzle;
      const next = generateScramble(targetPuzzle);
      setScrambleHistory((prev) => [...prev.slice(Math.max(0, prev.length - 25), scrambleIdx + 1), next]);
      setScrambleIdx((prev) => Math.min(prev + 1, 25));
    },
    [activeSession.puzzle, scrambleIdx, scrambleQueue]
  );

  const handleLoadScrambleQueue = useCallback(
    (list: string[]) => {
      if (list.length === 0) return;
      const [first, ...rest] = list;
      setScrambleQueue(rest);
      setScrambleLocked(false);
      setScrambleHistory((prev) => [...prev.slice(0, scrambleIdx + 1), first]);
      setScrambleIdx((i) => i + 1);
      pushToast({
        title: `Queued ${list.length} scramble${list.length === 1 ? '' : 's'}`,
        description: 'Advances automatically after each solve.',
      });
    },
    [pushToast, scrambleIdx]
  );

  const handleNextScramble = useCallback(() => {
    if (scrambleIdx < scrambleHistory.length - 1) {
      setScrambleIdx((i) => i + 1);
    } else {
      pushNewScramble();
    }
  }, [pushNewScramble, scrambleHistory.length, scrambleIdx]);

  const handlePrevScramble = useCallback(() => {
    setScrambleIdx((i) => Math.max(0, i - 1));
  }, []);

  const handleCustomScramble = useCallback(
    (custom: string) => {
      setScrambleHistory((prev) => [...prev.slice(0, scrambleIdx + 1), custom]);
      setScrambleIdx((i) => i + 1);
    },
    [scrambleIdx]
  );

  // Session controls
  const handleSelectSession = useCallback(
    (id: string) => {
      const target = sessions.find((s) => s.id === id);
      if (!target) return;
      setActiveSessionId(id);
      setSelectedSolveId(null);
      setAvgInspectReq(null);
      setCompSolveIds([]);
      setScrambleLocked(false);
      const fresh = generateScramble(target.puzzle);
      setScrambleHistory([fresh]);
      setScrambleIdx(0);
    },
    [sessions]
  );

  const handleSelectPuzzle = useCallback(
    (puzzle: PuzzleType) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? { ...s, puzzle } : s))
      );
      setCompSolveIds([]);
      setScrambleLocked(false);
      const fresh = generateScramble(puzzle);
      setScrambleHistory([fresh]);
      setScrambleIdx(0);
    },
    [activeSession.id]
  );

  const handleCreateSession = useCallback(
    (name: string) => {
      const newSess: Session = {
        id: createId('sess'),
        name,
        puzzle: activeSession.puzzle,
        createdAt: Date.now(),
        solves: [],
      };
      setSessions((prev) => [...prev, newSess]);
      setActiveSessionId(newSess.id);
      setCompSolveIds([]);
      const fresh = generateScramble(newSess.puzzle);
      setScrambleHistory([fresh]);
      setScrambleIdx(0);
      pushToast({ title: `Created session "${name}"` });
    },
    [activeSession.puzzle, pushToast]
  );

  const handleRenameSession = useCallback((id: string, name: string) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      if (sessions.length <= 1) return;
      const idx = sessions.findIndex((s) => s.id === id);
      if (idx === -1) return;
      // Remove exactly one session, never all sessions sharing an id, and never the last one.
      setSessions((prev) => {
        const i = prev.findIndex((s) => s.id === id);
        if (prev.length <= 1 || i === -1) return prev;
        return prev.filter((_, j) => j !== i);
      });
      if (id === activeSession.id) {
        const fallback = sessions[idx + 1] ?? sessions[idx - 1];
        if (fallback) setActiveSessionId(fallback.id);
      }
    },
    [sessions, activeSession.id]
  );

  const handleClearSession = useCallback(
    (id: string) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === id ? { ...s, solves: [] } : s))
      );
      setSelectedSolveId(null);
      setAvgInspectReq(null);
      setCompSolveIds([]);
      pushToast({ title: 'Session cleared' });
    },
    [pushToast]
  );

  // Toggle WCA Comp Mode
  const handleToggleCompMode = useCallback(() => {
    setCompMode((prev) => {
      const next = !prev;
      if (next) {
        setCompSolveIds([]);
        if (!settings.inspectionEnabled) {
          updateSettings({ inspectionEnabled: true });
        }
        pushToast({
          title: 'WCA Competition Round Started',
          description: '5 official solves with 15s WCA inspection enabled.',
        });
      }
      return next;
    });
  }, [pushToast, settings.inspectionEnabled, updateSettings]);

  // Solve lifecycle
  const handleCompleteSolve = useCallback(
    (payload: {
      time: number;
      penalty: Penalty;
      splits?: number[];
      inspectionTime?: number;
      scrambleOverride?: string;
      comment?: string;
      reconstruction?: string;
    }) => {
      const newSolve: Solve = {
        id: createId('sol'),
        time: payload.time,
        penalty: payload.penalty,
        scramble: payload.scrambleOverride ?? currentScramble,
        puzzle: activeSession.puzzle,
        timestamp: Date.now(),
        splits: payload.splits,
        inspectionTime: payload.inspectionTime,
        comment: payload.comment,
        reconstruction: payload.reconstruction,
      };

      const prevStats = calculateSessionStats(activeSession.solves);
      const nextSolves = [...activeSession.solves, newSolve];
      const nextStats = calculateSessionStats(nextSolves);

      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? { ...s, solves: nextSolves } : s))
      );

      // Track WCA Comp round slot if active
      if (compMode && !payload.scrambleOverride) {
        setCompSolveIds((prev) => (prev.length >= 5 ? [newSolve.id] : [...prev, newSolve.id]));
      }

      // PB celebration!
      const pb = detectNewPBs(prevStats, nextStats, settings.decimals);
      if (pb) {
        if (settings.soundEnabled) soundEngine.playPBChime();
        if (settings.pbConfetti) setConfettiCount((c) => c + 1);
        pushToast(
          {
            title: `New PB ${pb.types.join(' & ')}!`,
            description: `${pb.timeLabel} in ${activeSession.name}`,
            variant: 'pb',
          },
          4500
        );
      }

      if (!scrambleLocked && !payload.scrambleOverride) {
        if (scrambleQueue.length > 0) {
          const [nextFromQueue, ...rest] = scrambleQueue;
          setScrambleQueue(rest);
          setScrambleHistory((prev) => [...prev.slice(-24), nextFromQueue]);
          setScrambleIdx((prev) => Math.min(prev + 1, 24));
        } else {
          const nextScr = generateScramble(activeSession.puzzle);
          setScrambleHistory((prev) => [...prev.slice(-24), nextScr]);
          setScrambleIdx((prev) => Math.min(prev + 1, 24));
        }
      }
    },
    [
      activeSession.id,
      activeSession.name,
      activeSession.puzzle,
      activeSession.solves,
      compMode,
      currentScramble,
      pushToast,
      scrambleLocked,
      scrambleQueue,
      settings.decimals,
      settings.pbConfetti,
      settings.soundEnabled,
    ]
  );

  const handleUpdateSolvePenalty = useCallback(
    (solveId: string, penalty: Penalty) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                solves: s.solves.map((sol) =>
                  sol.id === solveId ? { ...sol, penalty } : sol
                ),
              }
            : s
        )
      );
    },
    [activeSession.id]
  );

  const handleQuickTogglePenalty = useCallback(
    (solveId: string, target: '+2' | 'DNF') => {
      const existing = activeSession.solves.find((s) => s.id === solveId);
      if (!existing) return;
      const next: Penalty = existing.penalty === target ? 'OK' : target;
      handleUpdateSolvePenalty(solveId, next);
    },
    [activeSession.solves, handleUpdateSolvePenalty]
  );

  const handleToggleLastPenalty = useCallback(
    (target: '+2' | 'DNF') => {
      if (!lastSolve) return;
      handleQuickTogglePenalty(lastSolve.id, target);
    },
    [handleQuickTogglePenalty, lastSolve]
  );

  const handleUpdateSolveComment = useCallback(
    (solveId: string, comment: string) => {
      const cleaned = comment.trim() || undefined;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                solves: s.solves.map((sol) =>
                  sol.id === solveId ? { ...sol, comment: cleaned } : sol
                ),
              }
            : s
        )
      );
    },
    [activeSession.id]
  );

  const handleUpdateSolveReconstruction = useCallback(
    (solveId: string, reconstruction: string) => {
      const cleaned = reconstruction.trim() ? reconstruction : undefined;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                solves: s.solves.map((sol) =>
                  sol.id === solveId ? { ...sol, reconstruction: cleaned } : sol
                ),
              }
            : s
        )
      );
    },
    [activeSession.id]
  );

  const handleDeleteSolve = useCallback(
    (solveId: string) => {
      const idx = activeSession.solves.findIndex((s) => s.id === solveId);
      if (idx === -1) return;
      const removed = activeSession.solves[idx];
      const sessionId = activeSession.id;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? { ...s, solves: s.solves.filter((sol) => sol.id !== solveId) }
            : s
        )
      );

      pushToast(
        {
          title: 'Solve deleted',
          actionLabel: 'Undo',
          onAction: () => {
            setSessions((prev) =>
              prev.map((s) => {
                if (s.id !== sessionId) return s;
                const copy = [...s.solves];
                copy.splice(Math.min(idx, copy.length), 0, removed);
                return { ...s, solves: copy };
              })
            );
          },
        },
        5000
      );
    },
    [activeSession.id, activeSession.solves, pushToast]
  );

  const handleDeleteLastSolve = useCallback(() => {
    if (!lastSolve) return;
    handleDeleteSolve(lastSolve.id);
  }, [handleDeleteSolve, lastSolve]);

  const handleBulkDeleteSolves = useCallback(
    (solveIds: string[]) => {
      if (solveIds.length === 0) return;
      const idSet = new Set(solveIds);
      const sessionId = activeSession.id;
      const snapshot = activeSession.solves;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? { ...s, solves: s.solves.filter((sol) => !idSet.has(sol.id)) }
            : s
        )
      );

      pushToast(
        {
          title: `Deleted ${solveIds.length} solve${solveIds.length === 1 ? '' : 's'}`,
          actionLabel: 'Undo',
          onAction: () => {
            setSessions((prev) =>
              prev.map((s) => (s.id === sessionId ? { ...s, solves: snapshot } : s))
            );
          },
        },
        6000
      );
    },
    [activeSession.id, activeSession.solves, pushToast]
  );

  const handleBulkMoveSolves = useCallback(
    (solveIds: string[], targetSessionId: string) => {
      if (solveIds.length === 0 || targetSessionId === activeSession.id) return;
      const idSet = new Set(solveIds);
      const toMove = activeSession.solves.filter((s) => idSet.has(s.id));
      const targetName = sessions.find((s) => s.id === targetSessionId)?.name ?? 'Session';

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === activeSession.id) {
            return { ...s, solves: s.solves.filter((sol) => !idSet.has(sol.id)) };
          }
          if (s.id === targetSessionId) {
            return { ...s, solves: [...s.solves, ...toMove] };
          }
          return s;
        })
      );

      pushToast({
        title: `Moved ${toMove.length} solve${toMove.length === 1 ? '' : 's'}`,
        description: `Transferred to "${targetName}"`,
      });
    },
    [activeSession.id, activeSession.solves, pushToast, sessions]
  );

  const handleCopySummary = useCallback(() => {
    const text = formatSessionSummaryText(
      activeSession,
      stats.ao5.current,
      stats.ao12.current,
      stats.single.best,
      settings.decimals
    );
    navigator.clipboard?.writeText(text);
    pushToast({ title: 'Session summary copied to clipboard' });
  }, [activeSession, pushToast, settings.decimals, stats]);

  const handleExportJSON = useCallback(() => {
    const json = exportBackupJSON(sessions, settings);
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`kyube-timer-backup-${date}.json`, json, 'application/json');
    pushToast({ title: 'Backup exported as JSON' });
  }, [pushToast, sessions, settings]);

  const handleExportCSV = useCallback(() => {
    const csv = exportSessionCSV(activeSession, settings.decimals);
    const slug = activeSession.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(`kyube-${slug}.csv`, csv, 'text/csv');
    pushToast({ title: `Exported "${activeSession.name}" as CSV` });
  }, [activeSession, pushToast, settings.decimals]);

  const handleImportJSON = useCallback(
    (raw: string) => {
      const parsed = parseImportedJSON(raw);
      if (!parsed) {
        pushToast({
          title: 'Import failed',
          description: 'File is not a valid Kyube Timer or csTimer export.',
          variant: 'warning',
        });
        return;
      }

      // Imported ids may already exist here (the default sessions have fixed ids,
      // and re-importing a backup repeats them), so give collisions fresh ids.
      const imported = prepareImportedSessions(sessions, parsed.sessions);
      setSessions((prev) => ensureUniqueIds([...prev, ...imported]));
      setActiveSessionId(imported[0].id);
      if (parsed.settings) {
        setSettings((prev) => ({ ...prev, ...parsed.settings }));
      }
      const totalImported = parsed.sessions.reduce((sum, s) => sum + s.solves.length, 0);
      pushToast({
        title: `Imported ${parsed.sessions.length} session(s)`,
        description: `${totalImported} solves loaded from ${parsed.source === 'cstimer' ? 'csTimer' : 'Kyube Timer'}`,
        variant: 'success',
      });
    },
    [pushToast, sessions]
  );

  const handlePracticeAlgorithm = useCallback(
    (alg: AlgEntry) => {
      if (activeSession.puzzle !== '333') {
        handleSelectPuzzle('333');
      }
      handleCustomScramble(alg.setup);
      setScrambleLocked(true);
      pushToast({
        title: `Loaded ${alg.name} setup`,
        description: `Scramble locked — Alg: ${alg.alg}`,
      });
    },
    [activeSession.puzzle, handleCustomScramble, handleSelectPuzzle, pushToast]
  );

  // Global App Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K opens Command Palette anywhere (except while actively solving)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (timerPhase === 'running') return;
        e.preventDefault();
        setCommandPaletteOpen((o) => !o);
        return;
      }

      if (timerPhase === 'running' || timerPhase === 'holding' || timerPhase === 'ready') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.altKey) {
        if (e.key === '2') {
          e.preventDefault();
          handleToggleLastPenalty('+2');
        } else if (e.key.toLowerCase() === 'd') {
          e.preventDefault();
          handleToggleLastPenalty('DNF');
        } else if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          handleDeleteLastSolve();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNextScramble();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrevScramble();
        }
        return;
      }

      if (anyModalOpen || e.ctrlKey || e.metaKey) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === '[') {
        e.preventDefault();
        updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed });
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        updateSettings({ inputMode: settings.inputMode === 'manual' ? 'timer' : 'manual' });
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAnalyticsOpen(true);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setToolsOpen(true);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleToggleCompMode();
      } else if (e.key.toLowerCase() === 'v') {
        e.preventDefault();
        setVirtualCubeOpen(true);
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setSmartCubeOpen(true);
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setBattleOpen(true);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRecordsOpen(true);
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setQueueOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyModalOpen,
    handleDeleteLastSolve,
    handleNextScramble,
    handlePrevScramble,
    handleToggleCompMode,
    handleToggleLastPenalty,
    settings.inputMode,
    settings.sidebarCollapsed,
    timerPhase,
    updateSettings,
  ]);

  const puzzleMeta = getPuzzleMeta(activeSession.puzzle);
  const canUse3D = puzzleMeta.previewKind === 'cube';

  return (
    <div className="h-full w-full flex overflow-hidden" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {/* Left Sidebar (Desktop collapsible + Mobile drawer) */}
      <Sidebar
        sessions={sessions}
        activeSession={activeSession}
        stats={stats}
        settings={settings}
        dimmed={focusDimmed}
        collapsed={settings.sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectSession={handleSelectSession}
        onCreateSession={handleCreateSession}
        onRenameSession={handleRenameSession}
        onDeleteSession={handleDeleteSession}
        onClearSession={handleClearSession}
        onSelectSolve={(solve) => {
          setSelectedSolveId(solve.id);
          setMobileSidebarOpen(false);
        }}
        onQuickPenalty={handleQuickTogglePenalty}
        onQuickDeleteSolve={handleDeleteSolve}
        onBulkDeleteSolves={handleBulkDeleteSolves}
        onBulkMoveSolves={handleBulkMoveSolves}
        onInspectAverage={(req) => {
          setAvgInspectReq(req);
          setMobileSidebarOpen(false);
        }}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onCopySummary={handleCopySummary}
      />

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Studio App Bar */}
        <header
          className={`chrome-transition @container h-14 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 ${
            focusDimmed ? 'opacity-0 pointer-events-none -translate-y-2' : 'opacity-100 translate-y-0'
          }`}
          style={{
            borderBottom: '1px solid var(--border)',
            backgroundColor: 'var(--bg-subtle)',
          }}
        >
          {/* Left: Sidebar toggle + Brand + Collapsed Session Pill */}
          <div className="flex items-center gap-2 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
              title="Toggle sidebar ([)"
              className="hidden lg:inline-flex shrink-0 p-2 rounded-xl transition-colors cursor-pointer row-hover"
              style={{
                backgroundColor: settings.sidebarCollapsed ? 'var(--accent-soft)' : 'transparent',
                border: '1px solid var(--border)',
                color: settings.sidebarCollapsed ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            >
              <History className="w-4 h-4" />
              <span className="font-mono-timer">{activeSession.solves.length}</span>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg shadow-xs" />
              <span className="font-bold tracking-tight text-sm sm:text-base hidden sm:inline">
                Kyube
                <span style={{ color: 'var(--accent)' }}>Timer</span>
              </span>
            </div>

            {settings.sidebarCollapsed && (
              <button
                type="button"
                onClick={() => updateSettings({ sidebarCollapsed: false })}
                className="hidden @min-[1220px]:inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="truncate max-w-[120px]">{activeSession.name}</span>
                <span className="font-mono-timer opacity-60">({activeSession.solves.length})</span>
              </button>
            )}

            {!isOnline && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: 'rgba(245,158,11,0.16)', color: 'var(--warn)' }}
              >
                <WifiOff className="w-3 h-3" />
                Offline
              </span>
            )}

            {metroRunning && (
              <button
                type="button"
                onClick={() => handleSetMetronome(false, metroBpm)}
                title="Click to stop metronome"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono-timer font-bold cursor-pointer"
                style={{ backgroundColor: 'rgba(16,185,129,0.16)', color: 'var(--ready)' }}
              >
                <Activity className="w-3 h-3 animate-pulse" />
                <span>{metroBpm} BPM</span>
                <X className="w-3 h-3 opacity-75" />
              </button>
            )}
          </div>

          {/* Center: Cohesive Segmented Mode Capsule */}
          <div
            className="hidden @min-[620px]:inline-flex shrink-0 items-center p-0.5 rounded-xl"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <button
              type="button"
              onClick={() => updateSettings({ inspectionEnabled: !settings.inspectionEnabled })}
              title="Toggle WCA 15s Inspection"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: settings.inspectionEnabled ? 'rgba(245,158,11,0.18)' : 'transparent',
                color: settings.inspectionEnabled ? 'var(--warn)' : 'var(--text-secondary)',
              }}
            >
              <TimerIcon className="w-3.5 h-3.5" />
              <span className="hidden @min-[940px]:inline">15s WCA</span>
            </button>
            <button
              type="button"
              onClick={handleToggleCompMode}
              title="WCA 5-Solve Competition Round (C)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: compMode ? 'rgba(16,185,129,0.18)' : 'transparent',
                color: compMode ? 'var(--ready)' : 'var(--text-secondary)',
              }}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span className="hidden @min-[940px]:inline">Comp</span>
            </button>
            <button
              type="button"
              onClick={() => setVirtualCubeOpen(true)}
              title="3D Virtual Speedcube Simulator (V)"
              className="row-hover inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden @min-[940px]:inline">Virtual</span>
            </button>
            <button
              type="button"
              onClick={() => setBattleOpen(true)}
              title="1v1 Local Battle Arena (B)"
              className="row-hover inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Swords className="w-3.5 h-3.5" />
              <span className="hidden @min-[940px]:inline">1v1</span>
            </button>
            <button
              type="button"
              onClick={() => setSmartCubeOpen(true)}
              title="Bluetooth Smart Cube Studio (G)"
              className="row-hover inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span className="hidden @min-[940px]:inline">Smart</span>
            </button>
          </div>

          {/* Right: Quick Search + Primary Utility Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Mobile compact WCA 15s + Comp toggles */}
            <button
              type="button"
              onClick={() => updateSettings({ inspectionEnabled: !settings.inspectionEnabled })}
              title="Toggle WCA 15s Inspection"
              className="@min-[620px]:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: settings.inspectionEnabled ? 'rgba(245,158,11,0.18)' : 'var(--surface)',
                color: settings.inspectionEnabled ? 'var(--warn)' : 'var(--text-secondary)',
                border: '1px solid var(--border)',
              }}
            >
              <TimerIcon className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">15s</span>
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="Command Palette (Ctrl+K)"
              className="inline-flex items-center gap-2 px-2 @min-[1100px]:px-2.5 py-1.5 rounded-xl text-xs cursor-pointer row-hover"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              <Command className="w-3.5 h-3.5 @min-[1100px]:w-3 @min-[1100px]:h-3" />
              <span className="hidden @min-[1100px]:inline">Actions</span>
              <kbd
                className="hidden @min-[1100px]:inline font-mono-timer text-[10px] px-1.5 py-0.5 rounded"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                Ctrl+K
              </kbd>
            </button>

            <div
              className="inline-flex items-center p-0.5 rounded-xl"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                onClick={() => setRecordsOpen(true)}
                title="All-Time Personal Bests & Milestones (R)"
                className="row-hover inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Award className="w-3.5 h-3.5" />
                <span className="hidden @min-[1100px]:inline">Records</span>
              </button>

              <button
                type="button"
                onClick={() => setAnalyticsOpen(true)}
                title="Analytics & Charts (A)"
                className="row-hover inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden @min-[740px]:inline">Analytics</span>
              </button>

              <button
                type="button"
                onClick={() => setToolsOpen(true)}
                title="Algorithms, Drill Trainer & Metronome (T)"
                className="row-hover inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span className="hidden @min-[740px]:inline">Tools</span>
              </button>

              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                title="Keyboard Shortcuts (?)"
                className="row-hover hidden sm:inline-flex p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Settings (S)"
                className="row-hover p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <SettingsIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                title="Install Kyube Timer as offline app"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden @min-[1100px]:inline">Install</span>
              </button>
            )}
          </div>
        </header>

        {/* WCA 5-Solve Competition Round Bar */}
        <CompetitionBar
          active={compMode}
          solves={compSolves}
          puzzle={activeSession.puzzle}
          sessionName={activeSession.name}
          settings={settings}
          dimmed={focusDimmed}
          onResetRound={() => {
            setCompSolveIds([]);
            handleNextScramble();
          }}
          onExitComp={() => {
            setCompMode(false);
            setCompSolveIds([]);
          }}
        />

        {/* Scramble Bar with clickable move step, Queue & Optimal Cross Hint */}
        <ScrambleBar
          puzzle={activeSession.puzzle}
          scramble={currentScramble}
          canGoPrev={scrambleIdx > 0}
          locked={scrambleLocked}
          dimmed={focusDimmed}
          showCrossHintButton={settings.showCrossHint}
          queueRemaining={scrambleQueue.length}
          activeStepIndex={activeStepIndex}
          onSelectStepIndex={setActiveStepIndex}
          onOpenQueue={() => setQueueOpen(true)}
          onSelectPuzzle={handleSelectPuzzle}
          onPrevScramble={handlePrevScramble}
          onNextScramble={handleNextScramble}
          onToggleLock={() => setScrambleLocked((l) => !l)}
          onCustomScramble={handleCustomScramble}
          onCopyScramble={() => {
            navigator.clipboard?.writeText(currentScramble);
            pushToast({ title: 'Scramble copied' });
          }}
        />

        {/* Core Precision Timer Stage */}
        <TimerStage
          puzzle={activeSession.puzzle}
          scramble={currentScramble}
          previewScramble={previewScramble}
          settings={settings}
          stats={stats}
          avgSplitSegments={avgSplitSegments}
          lastSolve={lastSolve}
          modalOpen={anyModalOpen}
          onPhaseChange={setTimerPhase}
          onCompleteSolve={handleCompleteSolve}
          onToggleLastPenalty={handleToggleLastPenalty}
          onDeleteLastSolve={handleDeleteLastSolve}
          onOpenSolveDetail={(sol) => setSelectedSolveId(sol.id)}
          onInspectAverage={(kind) => {
            const size = kind === 'ao5' ? 5 : 12;
            const endIndex = activeSession.solves.length - 1;
            if (endIndex >= size - 1) {
              setAvgInspectReq({
                size,
                endIndex,
                label: `Current ${kind === 'ao5' ? 'Ao5' : 'Ao12'}`,
              });
            }
          }}
          onExpandPreview={() => {
            setPreviewStep(scrambleTokens.length);
            setPreviewPlaying(false);
            setPreviewExpanded(true);
          }}
          onTogglePreviewMode={() =>
            updateSettings({ previewMode: settings.previewMode === '3d' ? '2d' : '3d' })
          }
          onToggleInputMode={() => {
            const next =
              settings.inputMode === 'timer'
                ? 'manual'
                : settings.inputMode === 'manual'
                  ? 'stackmat'
                  : 'timer';
            updateSettings({ inputMode: next });
          }}
        />
      </div>

      {/* Expanded Interactive 3D / 2D Scramble Preview Lightbox + Move Scrubber */}
      {previewExpanded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => {
              setPreviewExpanded(false);
              setPreviewPlaying(false);
            }}
          />
          <div
            className="studio-modal animate-pop-in relative z-10 w-full max-w-xl rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  {puzzleMeta.name} — Interactive Scramble Inspector
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {settings.previewMode === '3d' && canUse3D
                    ? 'Drag cube to rotate in 3D • Double-click to reset angle'
                    : 'Standard WCA orientation: White Top (U), Green Front (F)'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {canUse3D && settings.previewMode === '3d' && (
                  <button
                    type="button"
                    onClick={() => setPreviewAutoOrbit((o) => !o)}
                    title="Toggle 3D Auto-Orbit Turntable"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: previewAutoOrbit ? 'var(--accent-soft)' : 'var(--surface)',
                      color: previewAutoOrbit ? 'var(--accent)' : 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <Orbit className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Orbit</span>
                  </button>
                )}
                {canUse3D && (
                  <div
                    className="inline-flex rounded-xl p-0.5 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    {(['3d', '2d'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateSettings({ previewMode: m })}
                        className="px-2.5 py-1 rounded-lg uppercase cursor-pointer"
                        style={{
                          backgroundColor: settings.previewMode === m ? 'var(--accent-soft)' : 'transparent',
                          color: settings.previewMode === m ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewExpanded(false);
                    setPreviewPlaying(false);
                  }}
                  className="p-2 rounded-xl cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="h-72 rounded-2xl p-4 flex items-center justify-center"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <ScramblePreview
                puzzle={activeSession.puzzle}
                scramble={lightboxScramble}
                mode={settings.previewMode}
                colorScheme={settings.colorScheme}
                autoOrbit3D={previewAutoOrbit}
                animateDurationMs={previewSpeed === 0.5 ? 420 : previewSpeed === 2 ? 175 : 280}
                interactive3D
              />
            </div>

            {/* Interactive Move-by-Move Scrubber */}
            {scrambleTokens.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewPlaying(false);
                        setPreviewStep(0);
                      }}
                      title="Reset to solved"
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewPlaying(false);
                        setPreviewStep((s) => Math.max(0, (s ?? scrambleTokens.length) - 1));
                      }}
                      title="Previous move"
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if ((previewStep ?? scrambleTokens.length) >= scrambleTokens.length) {
                          setPreviewStep(0);
                        }
                        setPreviewPlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{previewPlaying ? 'Pause' : 'Step Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewPlaying(false);
                        setPreviewStep((s) =>
                          Math.min(scrambleTokens.length, (s ?? scrambleTokens.length) + 1)
                        );
                      }}
                      title="Next move"
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewPlaying(false);
                        setPreviewStep(scrambleTokens.length);
                      }}
                      title="Jump to final scrambled state"
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className="inline-flex rounded-lg p-0.5"
                      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                    >
                      {([0.5, 1, 2] as const).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setPreviewSpeed(sp)}
                          className="px-2 py-0.5 rounded font-mono-timer text-[11px] font-bold cursor-pointer"
                          style={{
                            backgroundColor: previewSpeed === sp ? 'var(--accent-soft)' : 'transparent',
                            color: previewSpeed === sp ? 'var(--accent)' : 'var(--text-muted)',
                          }}
                        >
                          {sp}x
                        </button>
                      ))}
                    </div>
                    <span className="font-mono-timer text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Move {previewStep ?? scrambleTokens.length} / {scrambleTokens.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 font-mono-timer text-xs">
                  {scrambleTokens.map((tok, idx) => {
                    const currentCount = previewStep ?? scrambleTokens.length;
                    const active = idx === currentCount - 1;
                    const applied = idx < currentCount;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setPreviewPlaying(false);
                          setPreviewStep(idx + 1);
                        }}
                        className="px-1.5 py-0.5 rounded-md cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                          color: active
                            ? 'var(--accent)'
                            : applied
                              ? 'var(--text)'
                              : 'var(--text-muted)',
                          opacity: applied ? 1 : 0.4,
                        }}
                      >
                        {tok}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentScramble);
                  setPreviewCopied(true);
                  setTimeout(() => setPreviewCopied(false), 1400);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
              >
                {previewCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{previewCopied ? 'Copied' : 'Copy Scramble'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <SolveDetailModal
        solve={selectedSolveInfo?.solve ?? null}
        solveNumber={selectedSolveInfo?.number ?? 0}
        settings={settings}
        onClose={() => setSelectedSolveId(null)}
        onUpdatePenalty={handleUpdateSolvePenalty}
        onUpdateComment={handleUpdateSolveComment}
        onUpdateReconstruction={handleUpdateSolveReconstruction}
        onDelete={handleDeleteSolve}
        onUseScramble={(scr) => {
          handleCustomScramble(scr);
          pushToast({ title: 'Loaded scramble onto timer' });
        }}
      />

      <AverageDetailModal
        detail={averageDetail}
        session={activeSession}
        settings={settings}
        onClose={() => setAvgInspectReq(null)}
        onSelectSolve={(sol) => setSelectedSolveId(sol.id)}
      />

      <Suspense fallback={null}>
        {analyticsOpen && (
          <AnalyticsModal
            open={analyticsOpen}
            session={activeSession}
            stats={stats}
            settings={settings}
            onClose={() => setAnalyticsOpen(false)}
            onExportCSV={handleExportCSV}
            onSelectSolve={(sol) => setSelectedSolveId(sol.id)}
          />
        )}

        {recordsOpen && (
          <RecordsModal
            open={recordsOpen}
            sessions={sessions}
            settings={settings}
            onClose={() => setRecordsOpen(false)}
          />
        )}

        {toolsOpen && (
          <ToolsModal
            open={toolsOpen}
            currentScramble={currentScramble}
            settings={settings}
            stats={stats}
            metroRunning={metroRunning}
            metroBpm={metroBpm}
            onSetMetronome={handleSetMetronome}
            onClose={() => setToolsOpen(false)}
            onUpdateSettings={updateSettings}
            onPracticeAlgorithm={handlePracticeAlgorithm}
          />
        )}

        {virtualCubeOpen && (
          <VirtualCubeModal
            open={virtualCubeOpen}
            settings={settings}
            onClose={() => setVirtualCubeOpen(false)}
            onSaveSolve={(timeMs, scr, moves) => {
              handleCompleteSolve({
                time: timeMs,
                penalty: 'OK',
                scrambleOverride: scr,
                comment: `Virtual 3D (${moves} HTM)`,
              });
              pushToast({ title: 'Virtual 3D solve saved to session!' });
            }}
          />
        )}

        {smartCubeOpen && (
          <SmartCubeModal
            open={smartCubeOpen}
            settings={settings}
            onClose={() => setSmartCubeOpen(false)}
            onSaveSmartSolve={(payload) => {
              handleCompleteSolve({
                time: payload.time,
                penalty: 'OK',
                splits: payload.splits,
                scrambleOverride: payload.scramble,
                reconstruction: payload.reconstruction,
                comment: payload.comment,
              });
              pushToast({ title: 'Smart Cube solve + reconstruction saved!' });
            }}
          />
        )}

        {battleOpen && (
          <BattleModal
            open={battleOpen}
            puzzle={activeSession.puzzle}
            settings={settings}
            onClose={() => setBattleOpen(false)}
            onCelebrateWinner={() => {
              if (settings.pbConfetti) setConfettiCount((c) => c + 1);
            }}
          />
        )}

        {queueOpen && (
          <ScrambleQueueModal
            open={queueOpen}
            puzzle={activeSession.puzzle}
            queue={scrambleQueue}
            onClose={() => setQueueOpen(false)}
            onLoadQueue={handleLoadScrambleQueue}
            onClearQueue={() => {
              setScrambleQueue([]);
              pushToast({ title: 'Scramble queue cleared' });
            }}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            onClose={() => setSettingsOpen(false)}
            onUpdateSettings={updateSettings}
            onExportJSON={handleExportJSON}
            onExportCSV={handleExportCSV}
            onImportJSON={handleImportJSON}
          />
        )}
      </Suspense>

      <CommandPalette
        open={commandPaletteOpen}
        sessions={sessions}
        settings={settings}
        compMode={compMode}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectPuzzle={handleSelectPuzzle}
        onSelectSession={handleSelectSession}
        onSelectTheme={(theme) => updateSettings({ theme })}
        onUpdateSettings={updateSettings}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onOpenRecords={() => setRecordsOpen(true)}
        onOpenTools={() => setToolsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenVirtualCube={() => setVirtualCubeOpen(true)}
        onOpenSmartCube={() => setSmartCubeOpen(true)}
        onOpenBattle={() => setBattleOpen(true)}
        onOpenQueue={() => setQueueOpen(true)}
        onToggleCompMode={handleToggleCompMode}
        onNextScramble={handleNextScramble}
        onExportJSON={handleExportJSON}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ConfettiOverlay trigger={confettiCount} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
export default App;
