import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Copy,
  Play,
  Search,
  Square,
  Target,
  Wrench,
  X,
} from 'lucide-react';
import type { SessionStats, Settings } from '../types';
import { CFOP_ALGORITHMS, type AlgEntry } from '../lib/algorithms';
import { WCA_COLORS, simulateCubeScramble } from '../lib/cubeState';
import { soundEngine } from '../lib/audio';
import { formatTime } from '../lib/format';

interface ToolsModalProps {
  open: boolean;
  settings: Settings;
  stats: SessionStats;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onPracticeAlgorithm: (alg: AlgEntry) => void;
}

type ToolTab = 'algs' | 'metronome' | 'goal';

/** Top-layer (U face + surrounding upper ring) SVG diagram for OLL/PLL recognition */
function TopLayerDiagram({ setup, mode }: { setup: string; mode: 'PLL' | 'OLL' }) {
  const cube = useMemo(() => simulateCubeScramble(3, setup), [setup]);
  const u = cube.faces[0]; // 3x3
  const f = cube.faces[2][0]; // top row of F (left->right)
  const r = cube.faces[1][0]; // top row of R (front->back)
  const b = cube.faces[5][0]; // top row of B (right->left)
  const l = cube.faces[4][0]; // top row of L (back->front)

  const cell = 18;
  const ox = 14;
  const oy = 14;
  const ring = 6;

  // For OLL mode, highlight U-color (white=0) in yellow-gold & dim other stickers
  const colorOf = (faceId: 0 | 1 | 2 | 3 | 4 | 5) => {
    if (mode === 'OLL') {
      return faceId === 0 ? '#facc15' : '#2c3344';
    }
    // PLL mode: yellow top, vibrant side colors
    return faceId === 0 ? '#facc15' : WCA_COLORS[faceId];
  };

  return (
    <svg viewBox="0 0 82 82" className="w-16 h-16 shrink-0 select-none">
      {/* Back top row (reversed left-to-right because B col 0 is adjacent to R) */}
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
      {/* Front top row */}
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
      {/* Left top row (L col 0 is adjacent to B, col 2 adjacent to F) */}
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
      {/* Right top row (R col 0 is adjacent to F, col 2 adjacent to B -> reversed for row 0..2) */}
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

      {/* 3x3 U face */}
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
  settings,
  stats,
  onClose,
  onUpdateSettings,
  onPracticeAlgorithm,
}: ToolsModalProps) {
  const [tab, setTab] = useState<ToolTab>('algs');
  const [algGroup, setAlgGroup] = useState<'PLL' | '2-Look OLL' | 'F2L Essentials'>('PLL');
  const [algQuery, setAlgQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Metronome state
  const [bpm, setBpm] = useState(120);
  const [accentEvery, setAccentEvery] = useState(4);
  const [metroRunning, setMetroRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState(0);
  const tapTimesRef = useRef<number[]>([]);

  // Goal input
  const [goalInput, setGoalInput] = useState(
    settings.targetTimeMs !== null ? (settings.targetTimeMs / 1000).toString() : ''
  );

  useEffect(() => {
    setGoalInput(settings.targetTimeMs !== null ? (settings.targetTimeMs / 1000).toString() : '');
  }, [settings.targetTimeMs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (metroRunning) {
      soundEngine.startMetronome(bpm, accentEvery, (beat) => {
        setActiveBeat(beat);
      });
    } else {
      soundEngine.stopMetronome();
    }
    return () => {
      // Keep metronome running even if modal closes! Only stop on explicit Stop button
    };
  }, [bpm, accentEvery, metroRunning]);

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
      setBpm(nextBpm);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="animate-pop-in relative z-10 w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--surface-elevated)',
          border: '1px solid var(--border-strong)',
        }}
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
                CFOP algorithms, F2L lookahead metronome & target pace
              </p>
            </div>
          </div>

          <button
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
          className="px-5 pt-3 pb-2 flex items-center gap-1.5 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          {(
            [
              ['algs', 'CFOP Algorithms', BookOpen],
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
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
                  className="inline-flex rounded-xl p-0.5 text-xs"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  {(['PLL', '2-Look OLL', 'F2L Essentials'] as const).map((g) => (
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
                      {g}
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
                    placeholder="Search algorithm..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredAlgs.map((entry) => (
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
                      mode={entry.group === '2-Look OLL' ? 'OLL' : 'PLL'}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>
                          {entry.name}
                        </h4>
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0"
                          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                        >
                          {entry.subGroup}
                        </span>
                      </div>
                      <p
                        className="font-mono-timer text-xs mt-1 leading-relaxed select-text"
                        style={{ color: 'var(--accent)' }}
                      >
                        {entry.alg}
                      </p>
                      {entry.notes && (
                        <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                          {entry.notes}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onPracticeAlgorithm(entry);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Play className="w-3 h-3" />
                          <span>Load Setup</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(entry.alg);
                            setCopiedId(entry.id);
                            setTimeout(() => setCopiedId(null), 1300);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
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
                ))}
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
                  {bpm}
                  <span className="text-base font-medium ml-1.5" style={{ color: 'var(--text-muted)' }}>
                    BPM
                  </span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {(bpm / 60).toFixed(2)} turns per second (TPS)
                </p>
              </div>

              {/* Beat indicator dots */}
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

              {/* BPM slider */}
              <div className="space-y-2">
                <input
                  type="range"
                  min={40}
                  max={240}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full accent-violet-500 cursor-pointer"
                />
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {[60, 90, 120, 150, 180, 210].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBpm(preset)}
                      className="px-2.5 py-1 rounded-lg text-xs font-mono-timer font-semibold cursor-pointer"
                      style={{
                        backgroundColor: bpm === preset ? 'var(--accent-soft)' : 'var(--surface)',
                        color: bpm === preset ? 'var(--accent)' : 'var(--text-secondary)',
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
                  onClick={() => setMetroRunning((r) => !r)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold cursor-pointer"
                  style={{
                    backgroundColor: metroRunning ? 'rgba(244,63,94,0.18)' : 'var(--accent)',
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
                  className="accent-violet-500"
                />
                <span>Accent every 4th beat (keeps rhythm while continuing in background)</span>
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
