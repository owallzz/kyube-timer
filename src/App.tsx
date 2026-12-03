import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  History,
  Keyboard,
  Settings as SettingsIcon,
  Timer as TimerIcon,
  WifiOff,
  Wrench,
  X,
  Copy,
  Check,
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
  saveActiveSessionId,
  saveSessions,
  saveSettings,
  triggerFileDownload,
} from './lib/storage';
import { calculateSessionStats, detectNewPBs } from './lib/stats';
import { generateScramble, getPuzzleMeta } from './lib/scrambler';
import { formatSessionSummaryText } from './lib/format';
import { applyThemeToDocument } from './lib/themes';
import { soundEngine } from './lib/audio';
import type { AlgEntry } from './lib/algorithms';
import { useWakeLock } from './hooks/useWakeLock';
import { usePwaInstall } from './hooks/usePwaInstall';
import { Sidebar } from './components/Sidebar';
import { ScrambleBar } from './components/ScrambleBar';
import { TimerStage } from './components/TimerStage';
import { ScramblePreview } from './components/ScramblePreview';
import { SolveDetailModal } from './components/SolveDetailModal';
import { AnalyticsModal } from './components/AnalyticsModal';
import { SettingsModal } from './components/SettingsModal';
import { ToolsModal } from './components/ToolsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ToastContainer } from './components/Toast';

export function App() {
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string>(() =>
    loadActiveSessionId(loadSessions())
  );
  const [settings, setSettings] = useState<Settings>(() => loadSettings());

  // Scramble state with history stack
  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  const [scrambleHistory, setScrambleHistory] = useState<string[]>(() => [
    generateScramble(activeSession.puzzle),
  ]);
  const [scrambleIdx, setScrambleIdx] = useState(0);
  const [scrambleLocked, setScrambleLocked] = useState(false);

  // UI state
  const [timerPhase, setTimerPhase] = useState<TimerPhase>('idle');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [selectedSolveId, setSelectedSolveId] = useState<string | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [previewCopied, setPreviewCopied] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { canInstall, isOnline, promptInstall } = usePwaInstall();
  useWakeLock(settings.wakeLock);

  const currentScramble = scrambleHistory[scrambleIdx] ?? '';
  const stats = useMemo(() => calculateSessionStats(activeSession.solves), [activeSession.solves]);
  const lastSolve =
    activeSession.solves.length > 0
      ? activeSession.solves[activeSession.solves.length - 1]
      : null;

  const selectedSolveInfo = useMemo(() => {
    if (!selectedSolveId) return null;
    const idx = activeSession.solves.findIndex((s) => s.id === selectedSolveId);
    if (idx === -1) return null;
    return { solve: activeSession.solves[idx], number: idx + 1 };
  }, [activeSession.solves, selectedSolveId]);

  const anyModalOpen =
    Boolean(selectedSolveInfo) ||
    analyticsOpen ||
    settingsOpen ||
    toolsOpen ||
    shortcutsOpen ||
    previewExpanded;

  const focusDimmed =
    settings.focusMode && (timerPhase === 'running' || timerPhase === 'ready');

  // Persist changes
  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeSession.id);
  }, [activeSession.id]);

  useEffect(() => {
    saveSettings(settings);
    applyThemeToDocument(settings.theme);
  }, [settings]);

  // Toast helper
  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>, durationMs = 3600) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Scramble controls
  const pushNewScramble = useCallback(
    (puzzleOverride?: PuzzleType) => {
      const targetPuzzle = puzzleOverride ?? activeSession.puzzle;
      const next = generateScramble(targetPuzzle);
      setScrambleHistory((prev) => [...prev.slice(Math.max(0, prev.length - 25), scrambleIdx + 1), next]);
      setScrambleIdx((prev) => Math.min(prev + 1, 25));
    },
    [activeSession.puzzle, scrambleIdx]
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

  const handleCustomScramble = useCallback((custom: string) => {
    setScrambleHistory((prev) => [...prev.slice(0, scrambleIdx + 1), custom]);
    setScrambleIdx((i) => i + 1);
  }, [scrambleIdx]);

  // Session controls
  const handleSelectSession = useCallback(
    (id: string) => {
      const target = sessions.find((s) => s.id === id);
      if (!target) return;
      setActiveSessionId(id);
      setSelectedSolveId(null);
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
      setSessions((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((s) => s.id !== id);
        if (id === activeSession.id) {
          setActiveSessionId(next[0].id);
        }
        return next;
      });
    },
    [activeSession.id]
  );

  const handleClearSession = useCallback(
    (id: string) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === id ? { ...s, solves: [] } : s))
      );
      setSelectedSolveId(null);
      pushToast({ title: 'Session cleared' });
    },
    [pushToast]
  );

  // Solve lifecycle
  const handleCompleteSolve = useCallback(
    (payload: { time: number; penalty: Penalty; splits?: number[]; inspectionTime?: number }) => {
      const newSolve: Solve = {
        id: createId('sol'),
        time: payload.time,
        penalty: payload.penalty,
        scramble: currentScramble,
        puzzle: activeSession.puzzle,
        timestamp: Date.now(),
        splits: payload.splits,
        inspectionTime: payload.inspectionTime,
      };

      const prevStats = calculateSessionStats(activeSession.solves);
      const nextSolves = [...activeSession.solves, newSolve];
      const nextStats = calculateSessionStats(nextSolves);

      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? { ...s, solves: nextSolves } : s))
      );

      // PB celebration!
      const pb = detectNewPBs(prevStats, nextStats, settings.decimals);
      if (pb) {
        if (settings.soundEnabled) soundEngine.playPBChime();
        pushToast(
          {
            title: `New PB ${pb.types.join(' & ')}!`,
            description: `${pb.timeLabel} in ${activeSession.name}`,
            variant: 'pb',
          },
          4500
        );
      }

      if (!scrambleLocked) {
        const nextScr = generateScramble(activeSession.puzzle);
        setScrambleHistory((prev) => [...prev.slice(-24), nextScr]);
        setScrambleIdx((prev) => Math.min(prev + 1, 24));
      }
    },
    [
      activeSession.id,
      activeSession.name,
      activeSession.puzzle,
      activeSession.solves,
      currentScramble,
      pushToast,
      scrambleLocked,
      settings.decimals,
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

  const handleToggleLastPenalty = useCallback(
    (target: '+2' | 'DNF') => {
      if (!lastSolve) return;
      const next: Penalty = lastSolve.penalty === target ? 'OK' : target;
      handleUpdateSolvePenalty(lastSolve.id, next);
    },
    [handleUpdateSolvePenalty, lastSolve]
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

      setSessions((prev) => [...prev, ...parsed.sessions]);
      setActiveSessionId(parsed.sessions[0].id);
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
    [pushToast]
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

  // Global App Keyboard Shortcuts (when not solving & not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyModalOpen,
    handleDeleteLastSolve,
    handleNextScramble,
    handlePrevScramble,
    handleToggleLastPenalty,
    settings.inputMode,
    timerPhase,
    updateSettings,
  ]);

  return (
    <div className="h-full w-full flex overflow-hidden" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {/* Left Sidebar (Desktop persistent + Mobile drawer) */}
      <Sidebar
        sessions={sessions}
        activeSession={activeSession}
        stats={stats}
        settings={settings}
        dimmed={focusDimmed}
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
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onCopySummary={handleCopySummary}
      />

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top App Bar */}
        <header
          className={`chrome-transition h-14 px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 ${
            focusDimmed ? 'opacity-0 pointer-events-none -translate-y-2' : 'opacity-100 translate-y-0'
          }`}
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          {/* Left: Mobile drawer + Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            >
              <History className="w-4 h-4" />
              <span className="font-mono-timer">{activeSession.solves.length}</span>
            </button>

            <div className="flex items-center gap-2">
              <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg shadow-xs" />
              <span className="font-bold tracking-tight text-sm sm:text-base hidden xs:inline">
                Kyube
                <span style={{ color: 'var(--accent)' }}>Timer</span>
              </span>
            </div>

            {!isOnline && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: 'rgba(245,158,11,0.16)', color: 'var(--warn)' }}
              >
                <WifiOff className="w-3 h-3" />
                Offline
              </span>
            )}
          </div>

          {/* Right: Quick Action Controls */}
          <div className="flex items-center gap-1.5">
            {/* WCA Inspection Quick Toggle */}
            <button
              type="button"
              onClick={() => updateSettings({ inspectionEnabled: !settings.inspectionEnabled })}
              title="Toggle WCA 15s Inspection"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: settings.inspectionEnabled
                  ? 'rgba(245,158,11,0.18)'
                  : 'var(--surface)',
                color: settings.inspectionEnabled ? 'var(--warn)' : 'var(--text-secondary)',
                border: settings.inspectionEnabled
                  ? '1px solid rgba(245,158,11,0.4)'
                  : '1px solid var(--border)',
              }}
            >
              <TimerIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">WCA 15s</span>
            </button>

            <button
              type="button"
              onClick={() => setAnalyticsOpen(true)}
              title="Analytics & Charts (A)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => setToolsOpen(true)}
              title="Algorithms, Metronome & Goal (T)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tools</span>
            </button>

            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                title="Install Kyube Timer as offline app"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard Shortcuts (?)"
              className="hidden sm:inline-flex p-2 rounded-xl transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Settings (S)"
              className="p-2 rounded-xl transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scramble Bar */}
        <ScrambleBar
          puzzle={activeSession.puzzle}
          scramble={currentScramble}
          canGoPrev={scrambleIdx > 0}
          locked={scrambleLocked}
          dimmed={focusDimmed}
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
          settings={settings}
          stats={stats}
          lastSolve={lastSolve}
          modalOpen={anyModalOpen}
          onPhaseChange={setTimerPhase}
          onCompleteSolve={handleCompleteSolve}
          onToggleLastPenalty={handleToggleLastPenalty}
          onDeleteLastSolve={handleDeleteLastSolve}
          onOpenSolveDetail={(sol) => setSelectedSolveId(sol.id)}
          onExpandPreview={() => setPreviewExpanded(true)}
          onToggleInputMode={() =>
            updateSettings({ inputMode: settings.inputMode === 'manual' ? 'timer' : 'manual' })
          }
        />
      </div>

      {/* Expanded 2D Scramble Preview Lightbox */}
      {previewExpanded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setPreviewExpanded(false)}
          />
          <div
            className="animate-pop-in relative z-10 w-full max-w-lg rounded-2xl p-5 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  {getPuzzleMeta(activeSession.puzzle).name} — Scramble State
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Standard WCA orientation: White Top (U), Green Front (F)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewExpanded(false)}
                className="p-2 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="h-64 rounded-2xl p-4 flex items-center justify-center"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <ScramblePreview puzzle={activeSession.puzzle} scramble={currentScramble} />
            </div>

            <div className="flex items-start justify-between gap-3">
              <p className="font-mono-timer text-xs leading-relaxed select-text" style={{ color: 'var(--text-secondary)' }}>
                {currentScramble}
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentScramble);
                  setPreviewCopied(true);
                  setTimeout(() => setPreviewCopied(false), 1400);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {previewCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{previewCopied ? 'Copied' : 'Copy'}</span>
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
        onDelete={handleDeleteSolve}
        onUseScramble={(scr) => {
          handleCustomScramble(scr);
          pushToast({ title: 'Loaded scramble onto timer' });
        }}
      />

      <AnalyticsModal
        open={analyticsOpen}
        session={activeSession}
        stats={stats}
        settings={settings}
        onClose={() => setAnalyticsOpen(false)}
        onExportCSV={handleExportCSV}
      />

      <ToolsModal
        open={toolsOpen}
        settings={settings}
        stats={stats}
        onClose={() => setToolsOpen(false)}
        onUpdateSettings={updateSettings}
        onPracticeAlgorithm={handlePracticeAlgorithm}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onExportJSON={handleExportJSON}
        onExportCSV={handleExportCSV}
        onImportJSON={handleImportJSON}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
export default App;
