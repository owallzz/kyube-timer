import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Copy,
  EyeOff,
  Flame,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  Square,
  Target,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { AlgMasteryRecord, SessionStats, Settings } from '../types';
import { CFOP_ALGORITHMS, type AlgEntry } from '../lib/algorithms';
import { WCA_COLORS, simulateCubeScramble } from '../lib/cubeState';
import { computeBldMemo } from '../lib/bldMemo';
import { generateScramble } from '../lib/scrambler';
import { loadAlgMastery, saveAlgMastery } from '../lib/storage';
import { soundEngine } from '../lib/audio';
import { formatTime } from '../lib/format';

interface ToolsModalProps {
  open: boolean;
  currentScramble: string;
  settings: Settings;
  stats: SessionStats;
  metroRunning: boolean;
  metroBpm: number;
  onSetMetronome: (running: boolean, bpm: number) => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onPracticeAlgorithm: (alg: AlgEntry) => void;
}

type ToolTab = 'algs' | 'drill' | 'bld' | 'metronome' | 'goal';
type AlgGroupFilter = 'PLL' | 'OLL' | '2-Look OLL' | 'F2L Essentials';

const AUFS = ['', 'U', "U'", 'U2'] as const;

function TopLayerDiagram({ setup, mode }: { setup: string; mode: 'PLL' | 'OLL' }) {
  const cube = useMemo(() => simulateCubeScramble(3, setup), [setup]);
  const u = cube.faces[0];
  const f = cube.faces[2][0];
  const r = cube.faces[1][0];
  const b = cube.faces[5][0];
  const l = cube.faces[4][0];

  const cell = 18;
  const ox = 14;
  const oy = 14;
  const ring = 6;

  const topCenter = u[1][1];

  const colorOf = (faceId: 0 | 1 | 2 | 3 | 4 | 5) => {
    if (mode === 'OLL') {
      return faceId === topCenter ? '#facc15' : '#2c3344';
    }
    return faceId === topCenter ? '#facc15' : WCA_COLORS[faceId];
  };

  return (
    <svg viewBox="0 0 82 82" className="w-16 h-16 shrink-0 select-none">
      {[0, 1, 2].map((c) => (
        <rect
          key={`b-${c}`}
          x={ox + c * cell + 1.5}
          y={oy - ring - 2}
          width={cell - 3}
          height={ring}
          rx={2}
          fill={colorOf(b[2 - c])}
        />
      ))}
      {[0, 1, 2].map((c) => (
        <rect
          key={`f-${c}`}
          x={ox + c * cell + 1.5}
          y={oy + 3 * cell + 2}
          width={cell - 3}
          height={ring}
          rx={2}
          fill={colorOf(f[c])}
        />
      ))}
      {[0, 1, 2].map((row) => (
        <rect
          key={`l-${row}`}
          x={ox - ring - 2}
          y={oy + row * cell + 1.5}
          width={ring}
          height={cell - 3}
          rx={2}
          fill={colorOf(l[row])}
        />
      ))}
      {[0, 1, 2].map((row) => (
        <rect
          key={`r-${row}`}
          x={ox + 3 * cell + 2}
          y={oy + row * cell + 1.5}
          width={ring}
          height={cell - 3}
          rx={2}
          fill={colorOf(r[2 - row])}
        />
      ))}
      {u.map((row, ri) =>
        row.map((val, ci) => (
          <rect
            key={`${ri}-${ci}`}
            x={ox + ci * cell + 1}
            y={oy + ri * cell + 1}
            width={cell - 2}
            height={cell - 2}
            rx={3}
            fill={colorOf(val)}
            stroke="#0b0d12"
            strokeWidth={1}
          />
        ))
      )}
    </svg>
  );
}

export function ToolsModal({
  open,
  currentScramble,
  settings,
  stats,
  metroRunning,
  metroBpm,
  onSetMetronome,
  onClose,
  onUpdateSettings,
  onPracticeAlgorithm,
}: ToolsModalProps) {
  const [tab, setTab] = useState<ToolTab>('algs');
  const [bldScramble, setBldScramble] = useState(currentScramble);
  const bldMemo = useMemo(() => computeBldMemo(bldScramble), [bldScramble]);
  const [algGroup, setAlgGroup] = useState<AlgGroupFilter>('PLL');
  const [algQuery, setAlgQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mastery, setMastery] = useState<Record<string, AlgMasteryRecord>>(() => loadAlgMastery());

  // Live Algorithm Drill Trainer state
  const [drillSet, setDrillSet] = useState<'PLL' | '2-Look OLL' | 'OLL' | 'learning'>('PLL');
  const [drillCase, setDrillCase] = useState<AlgEntry | null>(null);
  const [drillAuf, setDrillAuf] = useState<string>('');
  const [drillReveal, setDrillReveal] = useState(false);
  const [drillPhase, setDrillPhase] = useState<'idle' | 'running'>('idle');
  const [drillMs, setDrillMs] = useState(0);
  const [drillSessionCount, setDrillSessionCount] = useState(0);
  const drillStartRef = useRef<number>(0);
  const drillRafRef = useRef<number | null>(null);

  // Metronome
  const [accentEvery, setAccentEvery] = useState(4);
  const [activeBeat, setActiveBeat] = useState(0);
  const tapTimesRef = useRef<number[]>([]);

  // Goal
  const [goalInput, setGoalInput] = useState(
    settings.targetTimeMs !== null ? (settings.targetTimeMs / 1000).toString() : ''
  );

  useEffect(() => {
    saveAlgMastery(mastery);
  }, [mastery]);

  useEffect(() => {
    setGoalInput(settings.targetTimeMs !== null ? (settings.targetTimeMs / 1000).toString() : '');
  }, [settings.targetTimeMs]);

  const drillPool = useMemo(() => {
    if (drillSet === 'learning') {
      const learning = CFOP_ALGORITHMS.filter(
        (a) => mastery[a.id]?.status === 'learning'
      );
      return learning.length > 0 ? learning : CFOP_ALGORITHMS.filter((a) => a.group === 'PLL');
    }
    return CFOP_ALGORITHMS.filter((a) => a.group === drillSet);
  }, [drillSet, mastery]);

  const pickNextDrillCase = useCallback(
    (avoidId?: string) => {
      if (drillPool.length === 0) return;
      // Weight toward unmastered / slower cases for smarter spaced repetition
      const weighted: AlgEntry[] = [];
      for (const entry of drillPool) {
        if (drillPool.length > 1 && entry.id === avoidId) continue;
        const rec = mastery[entry.id];
        const weight =
          rec?.status === 'mastered' ? 1 : rec?.status === 'learning' ? 4 : 2;
        for (let i = 0; i < weight; i++) weighted.push(entry);
      }
      const next = weighted[Math.floor(Math.random() * weighted.length)] ?? drillPool[0];
      const auf = AUFS[Math.floor(Math.random() * AUFS.length)];
      setDrillCase(next);
      setDrillAuf(auf);
      setDrillReveal(false);
    },
    [drillPool, mastery]
  );

  useEffect(() => {
    if (tab === 'drill' && (!drillCase || !drillPool.some((a) => a.id === drillCase.id))) {
      pickNextDrillCase();
    }
  }, [drillCase, drillPool, pickNextDrillCase, tab]);

  const toggleDrillTimer = useCallback(() => {
    if (!drillCase) return;
    if (drillPhase === 'idle') {
      drillStartRef.current = performance.now();
      setDrillPhase('running');
      if (settings.soundEnabled) soundEngine.playStart();
      const tick = () => {
        setDrillMs(Math.round(performance.now() - drillStartRef.current));
        drillRafRef.current = window.requestAnimationFrame(tick);
      };
      drillRafRef.current = window.requestAnimationFrame(tick);
    } else {
      if (drillRafRef.current !== null) {
        window.cancelAnimationFrame(drillRafRef.current);
        drillRafRef.current = null;
      }
      const elapsed = Math.max(50, Math.round(performance.now() - drillStartRef.current));
      setDrillMs(elapsed);
      setDrillPhase('idle');
      setDrillSessionCount((c) => c + 1);
      if (settings.soundEnabled) soundEngine.playStop();

      // Record drill time into mastery
      const caseId = drillCase.id;
      setMastery((prev) => {
        const cur = prev[caseId] ?? { status: 'learning', times: [] };
        const nextTimes = [...cur.times.slice(-19), elapsed];
        const nextStatus = cur.status === 'unseen' ? 'learning' : cur.status;
        return { ...prev, [caseId]: { status: nextStatus, times: nextTimes } };
      });
      pickNextDrillCase(caseId);
    }
  }, [drillCase, drillPhase, pickNextDrillCase, settings.soundEnabled]);

  useEffect(() => {
    if (!open) {
      if (drillRafRef.current !== null) {
        window.cancelAnimationFrame(drillRafRef.current);
        drillRafRef.current = null;
      }
      setDrillPhase('idle');
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (tab === 'drill' && e.code === 'Space') {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        if (!e.repeat) toggleDrillTimer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, tab, toggleDrillTimer]);

  // Sync metronome beat visualization
  useEffect(() => {
    if (metroRunning) {
      soundEngine.startMetronome(metroBpm, accentEvery, (beat) => {
        setActiveBeat(beat);
      });
    } else {
      soundEngine.stopMetronome();
    }
  }, [metroBpm, accentEvery, metroRunning]);

  const cycleMastery = (id: string) => {
    setMastery((prev) => {
      const cur = prev[id] ?? { status: 'unseen', times: [] };
      const order: AlgMasteryRecord['status'][] = ['unseen', 'learning', 'mastered'];
      const next = order[(order.indexOf(cur.status) + 1) % order.length];
      return { ...prev, [id]: { ...cur, status: next } };
    });
  };

  const filteredAlgs = useMemo(() => {
    const q = algQuery.trim().toLowerCase();
    return CFOP_ALGORITHMS.filter((a) => {
      if (a.group !== algGroup) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.subGroup.toLowerCase().includes(q) ||
        a.alg.toLowerCase().includes(q) ||
        (a.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [algGroup, algQuery]);

  const groupMasteryStats = useMemo(() => {
    const inGroup = CFOP_ALGORITHMS.filter((a) => a.group === algGroup);
    const mastered = inGroup.filter((a) => mastery[a.id]?.status === 'mastered').length;
    const learning = inGroup.filter((a) => mastery[a.id]?.status === 'learning').length;
    return { total: inGroup.length, mastered, learning };
  }, [algGroup, mastery]);

  if (!open) return null;

  const handleTapTempo = () => {
    const now = performance.now();
    const taps = tapTimesRef.current.filter((t) => now - t < 2500);
    taps.push(now);
    tapTimesRef.current = taps;
    if (taps.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < taps.length; i++) diffs.push(taps[i] - taps[i - 1]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const nextBpm = Math.max(40, Math.min(240, Math.round(60000 / avgMs)));
      onSetMetronome(metroRunning, nextBpm);
    }
  };

  const applyGoal = (secStr: string) => {
    setGoalInput(secStr);
    const val = Number.parseFloat(secStr);
    if (!secStr.trim() || Number.isNaN(val) || val <= 0) {
      onUpdateSettings({ targetTimeMs: null });
    } else {
      onUpdateSettings({ targetTimeMs: Math.round(val * 1000) });
    }
  };

  const drillSetupFull = drillCase
    ? [drillCase.setup, drillAuf].filter(Boolean).join(' ')
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Training Toolkit
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Full 57 OLL + 21 PLL library, Spaced-Repetition Drill Trainer, Metronome & Goal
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

        {/* Tab Bar */}
        <div
          className="px-5 pt-2.5 pb-2 flex items-center gap-1.5 overflow-x-auto shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          {(
            [
              ['algs', 'Algorithms (94)', BookOpen],
              ['drill', 'Drill Trainer', Zap],
              ['bld', '3BLD Speffz', EyeOff],
              ['metronome', 'Metronome', Activity],
              ['goal', 'Target Goal', Target],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {id === 'metronome' && metroRunning && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'algs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex flex-wrap rounded-xl p-0.5 text-xs"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  {(['PLL', 'OLL', '2-Look OLL', 'F2L Essentials'] as AlgGroupFilter[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setAlgGroup(g)}
                      className="px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: algGroup === g ? 'var(--accent-soft)' : 'transparent',
                        color: algGroup === g ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {g === 'OLL' ? 'Full OLL (57)' : g === 'PLL' ? 'PLL (21)' : g}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={algQuery}
                    onChange={(e) => setAlgQuery(e.target.value)}
                    placeholder="Search case, shape, or moves..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                </div>
              </div>

              {/* Group Mastery Progress Bar */}
              <div
                className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-3">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Mastered:{' '}
                    <strong className="font-mono-timer" style={{ color: 'var(--ready)' }}>
                      {groupMasteryStats.mastered}/{groupMasteryStats.total}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Learning:{' '}
                    <strong className="font-mono-timer" style={{ color: 'var(--warn)' }}>
                      {groupMasteryStats.learning}
                    </strong>
                  </span>
                </div>
                <div className="flex-1 max-w-xs h-2 rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                  <div
                    style={{
                      width: `${(groupMasteryStats.mastered / Math.max(1, groupMasteryStats.total)) * 100}%`,
                      backgroundColor: 'var(--ready)',
                    }}
                  />
                  <div
                    style={{
                      width: `${(groupMasteryStats.learning / Math.max(1, groupMasteryStats.total)) * 100}%`,
                      backgroundColor: 'var(--warn)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredAlgs.map((entry) => {
                  const rec = mastery[entry.id];
                  const status = rec?.status ?? 'unseen';
                  const avgMs =
                    rec && rec.times.length > 0
                      ? Math.round(rec.times.reduce((a, b) => a + b, 0) / rec.times.length)
                      : null;
                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl p-3.5 flex items-start gap-3"
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <TopLayerDiagram
                        setup={entry.setup}
                        mode={entry.group === 'OLL' || entry.group === '2-Look OLL' ? 'OLL' : 'PLL'}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>
                            {entry.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => cycleMastery(entry.id)}
                            title="Click to cycle mastery status"
                            className="text-xs font-bold uppercase px-2 py-0.5 rounded-full shrink-0 cursor-pointer"
                            style={{
                              backgroundColor:
                                status === 'mastered'
                                  ? 'color-mix(in srgb, var(--ready) 16%, transparent)'
                                  : status === 'learning'
                                    ? 'color-mix(in srgb, var(--warn) 16%, transparent)'
                                    : 'var(--bg-subtle)',
                              color:
                                status === 'mastered'
                                  ? 'var(--ready)'
                                  : status === 'learning'
                                    ? 'var(--warn)'
                                    : 'var(--text-muted)',
                            }}
                          >
                            {status}
                          </button>
                        </div>
                        <p
                          className="font-mono-timer text-xs mt-1 leading-relaxed select-text"
                          style={{ color: 'var(--accent)' }}
                        >
                          {entry.alg}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {entry.subGroup}
                            {entry.notes ? ` • ${entry.notes}` : ''}
                          </span>
                          {avgMs !== null && (
                            <span className="font-mono-timer text-xs font-semibold" style={{ color: 'var(--ready)' }}>
                              avg {formatTime(avgMs, 2)}s
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => {
                              onPracticeAlgorithm(entry);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            <Play className="w-3 h-3" />
                            <span>Practice</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(entry.alg);
                              setCopiedId(entry.id);
                              setTimeout(() => setCopiedId(null), 1300);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {copiedId === entry.id ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedId === entry.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'drill' && drillCase && (
            <div className="max-w-xl mx-auto py-2 space-y-5 text-center">
              {/* Subset picker */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {(
                  [
                    ['PLL', 'All 21 PLLs'],
                    ['2-Look OLL', '2-Look OLL'],
                    ['OLL', 'Full 57 OLL'],
                    ['learning', 'My Learning Cases'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDrillSet(id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: drillSet === id ? 'var(--accent-soft)' : 'var(--surface)',
                      color: drillSet === id ? 'var(--accent)' : 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Active Drill Card */}
              <div
                className="rounded-2xl p-6 space-y-4"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border-strong)' }}
              >
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                    Drilled this session: <strong style={{ color: 'var(--text)' }}>{drillSessionCount}</strong>
                  </span>
                  <span>Prioritizes Learning cases automatically</span>
                </div>

                <div className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                  Apply Setup Scramble (with random AUF)
                </div>

                <div
                  className="font-mono-timer text-lg sm:text-xl font-bold select-text leading-relaxed"
                  style={{ color: 'var(--text)' }}
                >
                  {drillSetupFull}
                </div>

                <div
                  onClick={toggleDrillTimer}
                  className="py-5 rounded-2xl cursor-pointer select-none transition-colors"
                  style={{
                    backgroundColor:
                      drillPhase === 'running' ? 'color-mix(in srgb, var(--ready) 12%, transparent)' : 'var(--bg-subtle)',
                    border:
                      drillPhase === 'running'
                        ? '1px solid var(--ready)'
                        : '1px solid var(--border)',
                  }}
                >
                  <div
                    className="font-mono-timer text-5xl font-bold"
                    style={{ color: drillPhase === 'running' ? 'var(--ready)' : 'var(--text)' }}
                  >
                    {formatTime(drillMs, settings.decimals)}
                  </div>
                  <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                    {drillPhase === 'running'
                      ? 'Press Space or Tap to stop & advance'
                      : 'Press Space or Tap to start recognition + execution timer'}
                  </div>
                </div>

                {/* Reveal Solution */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDrillReveal((r) => !r)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                  >
                    {drillReveal ? 'Hide Answer' : 'Reveal Case & Algorithm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => pickNextDrillCase(drillCase.id)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Skip Case
                  </button>
                </div>

                {drillReveal && (
                  <div
                    className="animate-pop-in rounded-xl p-3.5 flex items-center justify-center gap-4 text-left"
                    style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                  >
                    <TopLayerDiagram
                      setup={drillCase.setup}
                      mode={drillCase.group === 'PLL' ? 'PLL' : 'OLL'}
                    />
                    <div>
                      <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                        {drillCase.name}
                      </div>
                      <div className="font-mono-timer text-xs mt-1" style={{ color: 'var(--accent)' }}>
                        {drillCase.alg}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'bld' && (
            <div className="max-w-2xl mx-auto py-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                    3x3 Blindfolded Speffz Memo Trainer
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Buffers: <strong style={{ color: 'var(--text)' }}>UF (C)</strong> Edges •{' '}
                    <strong style={{ color: 'var(--text)' }}>UFR (C)</strong> Corners • Official Speffz lettering
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBldScramble(currentScramble)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  >
                    Use Current
                  </button>
                  <button
                    type="button"
                    onClick={() => setBldScramble(generateScramble('333bld'))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    New 3BLD Scramble
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={bldScramble}
                onChange={(e) => setBldScramble(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl font-mono-timer text-xs outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text)',
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl p-4 space-y-2" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Edge Letter Pairs ({bldMemo.edgeLetters.length})
                    </span>
                    {bldMemo.flippedEdgesCount > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--warn) 16%, transparent)', color: 'var(--warn)' }}>
                        {bldMemo.flippedEdgesCount} flipped
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {bldMemo.edgePairs.length === 0 ? (
                      <span className="text-xs" style={{ color: 'var(--ready)' }}>Edges Solved!</span>
                    ) : (
                      bldMemo.edgePairs.map((pair, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-lg font-mono-timer text-sm font-bold"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {pair}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl p-4 space-y-2" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Corner Letter Pairs ({bldMemo.cornerLetters.length})
                    </span>
                    {bldMemo.twistedCornersCount > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--warn) 16%, transparent)', color: 'var(--warn)' }}>
                        {bldMemo.twistedCornersCount} twisted
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {bldMemo.cornerPairs.length === 0 ? (
                      <span className="text-xs" style={{ color: 'var(--ready)' }}>Corners Solved!</span>
                    ) : (
                      bldMemo.cornerPairs.map((pair, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-lg font-mono-timer text-sm font-bold"
                          style={{ backgroundColor: 'color-mix(in srgb, var(--ready) 15%, transparent)', color: 'var(--ready)' }}
                        >
                          {pair}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div
                className="rounded-xl px-4 py-2.5 flex items-center justify-between text-xs"
                style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  Parity Status:{' '}
                  <strong style={{ color: bldMemo.hasParity ? 'var(--warn)' : 'var(--ready)' }}>
                    {bldMemo.hasParity ? 'PARITY (Odd Targets — Ra/Ja/Y swap)' : 'No Parity (Even Targets)'}
                  </strong>
                </span>
                <span className="font-mono-timer" style={{ color: 'var(--text-muted)' }}>
                  Total Targets: {bldMemo.edgeLetters.length + bldMemo.cornerLetters.length}
                </span>
              </div>
            </div>
          )}

          {tab === 'metronome' && (
            <div className="max-w-md mx-auto py-4 space-y-6 text-center">
              <div>
                <p className="text-xs uppercase font-bold tracking-widest" style={{ color: 'var(--text-muted)' }}>
                  F2L Lookahead Metronome
                </p>
                <div className="font-mono-timer text-6xl font-bold mt-2" style={{ color: 'var(--text)' }}>
                  {metroBpm}
                  <span className="text-base font-medium ml-1.5" style={{ color: 'var(--text-muted)' }}>
                    BPM
                  </span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {(metroBpm / 60).toFixed(2)} turns per second (TPS)
                </p>
              </div>

              <div className="flex items-center justify-center gap-3">
                {[0, 1, 2, 3].map((b) => {
                  const isLit = metroRunning && activeBeat % 4 === b;
                  return (
                    <div
                      key={b}
                      className="w-4 h-4 rounded-full transition-transform duration-100"
                      style={{
                        backgroundColor: isLit
                          ? b === 0 && accentEvery === 4
                            ? 'var(--ready)'
                            : 'var(--accent)'
                          : 'var(--surface)',
                        border: '1px solid var(--border-strong)',
                        transform: isLit ? 'scale(1.3)' : 'scale(1)',
                      }}
                    />
                  );
                })}
              </div>

              <div className="space-y-2">
                <input
                  type="range"
                  min={40}
                  max={240}
                  value={metroBpm}
                  onChange={(e) => onSetMetronome(metroRunning, Number(e.target.value))}
                  className="studio-slider w-full cursor-pointer"
                />
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {[60, 90, 120, 150, 180, 210].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSetMetronome(metroRunning, preset)}
                      className="px-2.5 py-1 rounded-lg text-xs font-mono-timer font-semibold cursor-pointer"
                      style={{
                        backgroundColor: metroBpm === preset ? 'var(--accent-soft)' : 'var(--surface)',
                        color: metroBpm === preset ? 'var(--accent)' : 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onSetMetronome(!metroRunning, metroBpm)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold cursor-pointer"
                  style={{
                    backgroundColor: metroRunning ? 'color-mix(in srgb, var(--danger) 18%, transparent)' : 'var(--accent)',
                    color: metroRunning ? 'var(--danger)' : 'var(--accent-fg)',
                  }}
                >
                  {metroRunning ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{metroRunning ? 'Stop Metronome' : 'Start Metronome'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="px-4 py-3 rounded-2xl text-sm font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text)',
                  }}
                >
                  Tap Tempo
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={accentEvery === 4}
                  onChange={(e) => setAccentEvery(e.target.checked ? 4 : 0)}
                 
                />
                <span>Accent every 4th beat (runs in background while solving)</span>
              </label>
            </div>
          )}

          {tab === 'goal' && (
            <div className="max-w-md mx-auto py-4 space-y-5">
              <div className="text-center">
                <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                  Target Solve Time
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Displays live delta after every solve and plots a goal threshold line on your analytics chart.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="600"
                  value={goalInput}
                  onChange={(e) => applyGoal(e.target.value)}
                  placeholder="e.g. 15.0"
                  className="flex-1 px-4 py-3 rounded-xl font-mono-timer text-lg font-bold outline-none"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text)',
                  }}
                />
                <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
                  seconds
                </span>
                {settings.targetTimeMs !== null && (
                  <button
                    type="button"
                    onClick={() => applyGoal('')}
                    className="px-3 py-3 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', color: 'var(--danger)' }}
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                {[8, 10, 12, 15, 20, 30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => applyGoal(String(sec))}
                    className="px-3 py-1.5 rounded-xl text-xs font-mono-timer font-semibold cursor-pointer"
                    style={{
                      backgroundColor:
                        settings.targetTimeMs === sec * 1000 ? 'var(--accent-soft)' : 'var(--surface)',
                      color:
                        settings.targetTimeMs === sec * 1000 ? 'var(--accent)' : 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    Sub-{sec}
                  </button>
                ))}
              </div>

              {settings.targetTimeMs !== null && stats.mean !== null && (
                <div
                  className="rounded-2xl p-4 text-center"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Current Session Mean vs Goal ({formatTime(settings.targetTimeMs, settings.decimals)})
                  </div>
                  <div
                    className="font-mono-timer text-2xl font-bold mt-1"
                    style={{
                      color: stats.mean <= settings.targetTimeMs ? 'var(--ready)' : 'var(--warn)',
                    }}
                  >
                    {formatTime(stats.mean, settings.decimals)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
