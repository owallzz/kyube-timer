import { useMemo, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Edit2,
  FolderPlus,
  MessageSquare,
  Search,
  Sparkles,
  Trash2,
  X,
  Check,
  BarChart3,
  Eraser,
  CheckSquare,
  Square,
  ArrowRightLeft,
} from 'lucide-react';
import type { Session, SessionStats, Settings, Solve } from '../types';
import { formatSolveTime, formatTime, getEffectiveTime } from '../lib/format';
import { getPuzzleMeta } from '../lib/scrambler';

export interface AverageInspectRequest {
  size: number;
  endIndex: number;
  label: string;
}

interface SidebarProps {
  sessions: Session[];
  activeSession: Session;
  stats: SessionStats;
  settings: Settings;
  dimmed: boolean;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectSession: (id: string) => void;
  onCreateSession: (name: string) => void;
  onRenameSession: (id: string, name: string) => void;
  onDeleteSession: (id: string) => void;
  onClearSession: (id: string) => void;
  onSelectSolve: (solve: Solve) => void;
  onQuickPenalty: (solveId: string, penalty: '+2' | 'DNF') => void;
  onQuickDeleteSolve: (solveId: string) => void;
  onBulkDeleteSolves: (solveIds: string[]) => void;
  onBulkMoveSolves: (solveIds: string[], targetSessionId: string) => void;
  onInspectAverage: (req: AverageInspectRequest) => void;
  onOpenAnalytics: () => void;
  onCopySummary: () => void;
}

function MiniSparkline({ solves }: { solves: Solve[] }) {
  const pts = useMemo(() => {
    const valid = solves
      .slice(-24)
      .map(getEffectiveTime)
      .filter(Number.isFinite);
    if (valid.length < 3) return null;

    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const span = Math.max(max - min, 500);
    const W = 220;
    const H = 30;

    const coords = valid.map((v, i) => {
      const x = (i / (valid.length - 1)) * W;
      const y = H - 3 - ((v - min) / span) * (H - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const line = `M ${coords.join(' L ')}`;
    const area = `${line} L ${W},${H} L 0,${H} Z`;
    const lastCoord = coords[coords.length - 1].split(',');
    return { line, area, lx: Number(lastCoord[0]), ly: Number(lastCoord[1]) };
  }, [solves]);

  if (!pts) return null;

  return (
    <div className="mt-2.5 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
        <span className="font-semibold uppercase tracking-wider">Recent Trend</span>
        <span className="font-mono-timer">Last {Math.min(24, solves.length)}</span>
      </div>
      <svg viewBox="0 0 220 30" className="w-full h-7 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={pts.area} fill="url(#sparkFill)" />
        <path
          d={pts.line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={pts.lx} cy={pts.ly} r="2.8" fill="var(--accent)" />
      </svg>
    </div>
  );
}

export function Sidebar({
  sessions,
  activeSession,
  stats,
  settings,
  dimmed,
  collapsed,
  mobileOpen,
  onCloseMobile,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onDeleteSession,
  onClearSession,
  onSelectSolve,
  onQuickPenalty,
  onQuickDeleteSolve,
  onBulkDeleteSolves,
  onBulkMoveSolves,
  onInspectAverage,
  onOpenAnalytics,
  onCopySummary,
}: SidebarProps) {
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [creatingName, setCreatingName] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeSession.name);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setMoveMenuOpen(false);
  };

  const puzzleMeta = getPuzzleMeta(activeSession.puzzle);
  const lastIdx = activeSession.solves.length - 1;

  const displayedSolves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeSession.solves.map((solve, idx) => ({
      solve,
      index: idx,
      ao5: stats.rollingAo5[idx],
      isPB:
        stats.single.best !== null &&
        solve.penalty !== 'DNF' &&
        getEffectiveTime(solve) === stats.single.best &&
        idx === stats.single.bestIndex,
    }));

    const filtered = q
      ? list.filter((item) => {
          const timeStr = formatSolveTime(item.solve, settings.decimals).toLowerCase();
          return (
            timeStr.includes(q) ||
            (item.solve.comment?.toLowerCase().includes(q) ?? false) ||
            item.solve.penalty.toLowerCase().includes(q) ||
            `#${item.index + 1}`.includes(q)
          );
        })
      : list;

    return filtered.reverse();
  }, [activeSession.solves, searchQuery, settings.decimals, stats]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = (creatingName ?? '').trim();
    if (name) {
      onCreateSession(name);
    }
    setCreatingName(null);
    setSessionMenuOpen(false);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = renameDraft.trim();
    if (name) {
      onRenameSession(activeSession.id, name);
    }
    setRenaming(false);
  };

  const statRows: {
    label: string;
    size: number;
    current: number | null;
    best: number | null;
    bestIndex: number;
  }[] = [
    { label: 'Single', size: 1, current: stats.single.current, best: stats.single.best, bestIndex: stats.single.bestIndex },
    { label: 'Mo3', size: 3, current: stats.mo3.current, best: stats.mo3.best, bestIndex: stats.mo3.bestIndex },
    { label: 'Ao5', size: 5, current: stats.ao5.current, best: stats.ao5.best, bestIndex: stats.ao5.bestIndex },
    { label: 'Ao12', size: 12, current: stats.ao12.current, best: stats.ao12.best, bestIndex: stats.ao12.bestIndex },
    { label: 'Ao50', size: 50, current: stats.ao50.current, best: stats.ao50.best, bestIndex: stats.ao50.bestIndex },
    { label: 'Ao100', size: 100, current: stats.ao100.current, best: stats.ao100.best, bestIndex: stats.ao100.bestIndex },
  ];

  const handleCellClick = (row: (typeof statRows)[number], isBest: boolean) => {
    const idx = isBest ? row.bestIndex : lastIdx;
    if (idx < 0 || idx >= activeSession.solves.length) return;
    if (row.size === 1) {
      onSelectSolve(activeSession.solves[idx]);
      return;
    }
    if (idx >= row.size - 1) {
      onInspectAverage({
        size: row.size,
        endIndex: idx,
        label: `${isBest ? 'Best' : 'Current'} ${row.label}`,
      });
    }
  };

  const content = (
    <aside
      className="flex flex-col h-full w-80 max-w-[88vw] shrink-0 overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderRight: '1px solid var(--border)',
      }}
    >
      {/* Session Selector Header */}
      <div className="p-3.5 pb-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between gap-2">
          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="flex-1 flex items-center gap-1.5">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                autoFocus
                onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)}
                className="flex-1 px-2.5 py-1 rounded-lg text-sm font-semibold outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--accent)',
                  color: 'var(--text)',
                }}
              />
              <button aria-label="Save session name"
                type="submit"
                className="tap-target p-1.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button aria-label="Cancel rename"
                type="button"
                onClick={() => setRenaming(false)}
                className="tap-target p-1.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--surface)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="relative flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setSessionMenuOpen((o) => !o)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                    {activeSession.name}
                  </div>
                  <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span>{puzzleMeta.shortName}</span>
                    <span>•</span>
                    <span>
                      {stats.validCount}/{stats.count} solves
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${sessionMenuOpen ? 'rotate-180' : ''}`}
                  style={{ color: 'var(--text-secondary)' }}
                />
              </button>

              {sessionMenuOpen && (
                <div
                  className="animate-pop-in absolute left-0 right-0 mt-1.5 rounded-2xl p-1.5 shadow-2xl z-40"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <div className="max-h-52 overflow-y-auto space-y-0.5">
                    {sessions.map((s) => {
                      const active = s.id === activeSession.id;
                      const pm = getPuzzleMeta(s.puzzle);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            onSelectSession(s.id);
                            setSessionMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--text)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{s.name}</div>
                            <div className="text-xs opacity-70">
                              {pm.shortName} • {s.solves.length} solves
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="my-1.5 h-px" style={{ backgroundColor: 'var(--border)' }} />

                  {creatingName !== null ? (
                    <form onSubmit={handleCreateSubmit} className="flex items-center gap-1 p-1">
                      <input
                        type="text"
                        value={creatingName}
                        onChange={(e) => setCreatingName(e.target.value)}
                        placeholder="Session name..."
                        autoFocus
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg)',
                          border: '1px solid var(--accent)',
                          color: 'var(--text)',
                        }}
                      />
                      <button aria-label="Save"
                        type="submit"
                        className="tap-target p-1.5 rounded-lg cursor-pointer"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCreatingName('')}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors hover:opacity-100 opacity-85"
                      style={{ color: 'var(--accent)' }}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>New Session</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mobile close button */}
          <button aria-label="Close session drawer"
            type="button"
            onClick={onCloseMobile}
            className="tap-target lg:hidden p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Session quick actions */}
        <div className="flex items-center justify-between gap-1 mt-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setRenameDraft(activeSession.name);
                setRenaming(true);
              }}
              title="Rename session" aria-label="Rename session"
              className="tap-target p-1.5 rounded-lg text-xs transition-colors hover:opacity-100 opacity-70 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCopySummary}
              disabled={activeSession.solves.length === 0}
              title="Copy shareable session summary" aria-label="Copy shareable session summary"
              className="tap-target p-1.5 rounded-lg text-xs transition-colors hover:opacity-100 opacity-70 disabled:opacity-25 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  activeSession.solves.length > 0 &&
                  window.confirm(`Clear all ${activeSession.solves.length} solves in "${activeSession.name}"?`)
                ) {
                  onClearSession(activeSession.id);
                }
              }}
              disabled={activeSession.solves.length === 0}
              title="Clear all solves in session" aria-label="Clear all solves in session"
              className="tap-target p-1.5 rounded-lg text-xs transition-colors hover:opacity-100 opacity-70 disabled:opacity-25 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
            {sessions.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete session "${activeSession.name}"?`)) {
                    onDeleteSession(activeSession.id);
                  }
                }}
                title="Delete session" aria-label="Delete session"
                className="tap-target p-1.5 rounded-lg text-xs transition-colors hover:opacity-100 opacity-70 cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenAnalytics();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Charts</span>
          </button>
        </div>
      </div>

      {/* WCA Statistics Table + Live Sparkline */}
      <div className="p-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <div
          className="rounded-xl p-2.5"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
          }}
        >
          <div
            className="grid grid-cols-3 text-xs font-bold uppercase tracking-wider pb-1.5 mb-1"
            style={{
              color: 'var(--text-muted)',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <span>Metric</span>
            <span className="text-right">Current</span>
            <span className="text-right">Best</span>
          </div>

          <div className="space-y-0.5">
            {statRows.map((row) => (
              <div key={row.label} className="grid grid-cols-3 items-center text-xs">
                <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {row.label}
                </span>
                <button
                  type="button"
                  disabled={row.current === null}
                  onClick={() => handleCellClick(row, false)}
                  title={row.current !== null ? `Inspect current ${row.label}` : undefined}
                  className="text-right font-mono-timer font-semibold py-0.5 rounded-md hover:underline disabled:no-underline cursor-pointer disabled:cursor-default"
                  style={{ color: row.current !== null ? 'var(--text)' : 'var(--text-muted)' }}
                >
                  {formatTime(row.current, settings.decimals)}
                </button>
                <button
                  type="button"
                  disabled={row.best === null}
                  onClick={() => handleCellClick(row, true)}
                  title={row.best !== null ? `Inspect PB ${row.label}` : undefined}
                  className="text-right font-mono-timer font-semibold py-0.5 rounded-md hover:underline disabled:no-underline cursor-pointer disabled:cursor-default"
                  style={{
                    color: row.best !== null && Number.isFinite(row.best) ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {formatTime(row.best, settings.decimals)}
                </button>
              </div>
            ))}
          </div>

          <div
            className="mt-2 pt-2 flex items-center justify-between text-xs"
            style={{ borderTop: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            <span>
              Mean:{' '}
              <strong className="font-mono-timer" style={{ color: 'var(--text)' }}>
                {formatTime(stats.mean, settings.decimals)}
              </strong>
            </span>
            <span>
              σ:{' '}
              <strong className="font-mono-timer" style={{ color: 'var(--text)' }}>
                {formatTime(stats.stdDev, settings.decimals)}
              </strong>
            </span>
          </div>

          <MiniSparkline solves={activeSession.solves} />
        </div>
      </div>

      {/* Solve List Header + Multi-Select & Search */}
      <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {selectMode ? `${selectedIds.size} Selected` : `Solves (${activeSession.solves.length})`}
        </span>
        <div className="flex items-center gap-1">
          {activeSession.solves.length > 0 && (
            <button
              type="button"
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              className="tap-target p-1 rounded-md cursor-pointer transition-colors"
              style={{ color: selectMode ? 'var(--accent)' : 'var(--text-muted)' }}
              title={selectMode ? 'Exit bulk select' : 'Bulk select solves (move / delete)'} aria-label={selectMode ? 'Exit bulk select' : 'Bulk select solves (move / delete)'}
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch((s) => !s);
              if (showSearch) setSearchQuery('');
            }}
            className="tap-target p-1 rounded-md cursor-pointer transition-colors"
            style={{ color: showSearch ? 'var(--accent)' : 'var(--text-muted)' }}
            title="Filter solves" aria-label="Filter solves"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectMode && (
        <div
          className="mx-3 mb-2 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-1 text-xs relative"
          style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border-strong)' }}
        >
          <button
            type="button"
            onClick={() => {
              if (selectedIds.size === displayedSolves.length) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(displayedSolves.map((d) => d.solve.id)));
              }
            }}
            className="font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            {selectedIds.size === displayedSolves.length ? 'None' : 'All'}
          </button>

          <div className="flex items-center gap-1">
            {sessions.length > 1 && (
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setMoveMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-semibold cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
              >
                <ArrowRightLeft className="w-3 h-3" />
                Move
              </button>
            )}
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onBulkDeleteSolves(Array.from(selectedIds));
                exitSelectMode();
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-semibold cursor-pointer disabled:opacity-35"
              style={{ backgroundColor: 'color-mix(in srgb, var(--danger) 16%, transparent)', color: 'var(--danger)' }}
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>

          {moveMenuOpen && selectedIds.size > 0 && (
            <div
              className="studio-modal animate-pop-in absolute left-0 right-0 top-full mt-1 rounded-xl p-1.5 z-40 space-y-0.5"
            >
              <div className="px-2 py-0.5 text-xs font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Move {selectedIds.size} solve(s) to:
              </div>
              {sessions
                .filter((s) => s.id !== activeSession.id)
                .map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => {
                      onBulkMoveSolves(Array.from(selectedIds), target.id);
                      exitSelectMode();
                    }}
                    className="row-hover w-full text-left px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--text)' }}
                  >
                    {target.name}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {showSearch && (
        <div className="px-3 pb-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by time, note, DNF, +2..."
            autoFocus
            className="w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text)',
            }}
          />
        </div>
      )}

      {/* Scrollable Solve History */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {displayedSolves.length === 0 ? (
          <div className="h-40 flex flex-col items-center justify-center text-center px-6">
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {activeSession.solves.length === 0 ? 'No solves yet' : 'No matching solves'}
            </p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              {activeSession.solves.length === 0
                ? 'Hold Spacebar or tap the timer to start your first solve.'
                : 'Try a different filter query.'}
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {displayedSolves.map(({ solve, index, ao5, isPB }) => {
              const eff = getEffectiveTime(solve);
              const paceColor =
                solve.penalty === 'DNF'
                  ? 'var(--danger)'
                  : stats.mean !== null && Number.isFinite(eff)
                    ? eff <= stats.mean * 0.94
                      ? 'var(--ready)'
                      : eff >= stats.mean * 1.12
                        ? 'var(--warn)'
                        : 'var(--text-muted)'
                    : 'var(--text-muted)';

              const isChecked = selectedIds.has(solve.id);

              return (
                <div
                  key={solve.id}
                  onClick={() => (selectMode ? toggleSelectId(solve.id) : onSelectSolve(solve))}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (selectMode) toggleSelectId(solve.id);
                      else onSelectSolve(solve);
                    }
                  }}
                  className="row-hover group relative w-full grid grid-cols-[2.5rem_1fr_3.6rem] items-center px-2.5 py-1.5 rounded-xl text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isChecked
                      ? 'var(--accent-soft)'
                      : isPB
                        ? 'var(--accent-soft)'
                        : undefined,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    {selectMode ? (
                      isChecked ? (
                        <CheckSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      ) : (
                        <Square className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      )
                    ) : (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 opacity-75"
                        style={{ backgroundColor: paceColor }}
                      />
                    )}
                    <span className="font-mono-timer text-xs" style={{ color: 'var(--text-muted)' }}>
                      {index + 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="font-mono-timer text-sm font-semibold truncate"
                      style={{
                        color:
                          solve.penalty === 'DNF'
                            ? 'var(--danger)'
                            : solve.penalty === '+2'
                              ? 'var(--warn)'
                              : 'var(--text)',
                      }}
                    >
                      {formatSolveTime(solve, settings.decimals)}
                    </span>
                    {isPB && <Sparkles className="w-3 h-3 shrink-0" style={{ color: 'var(--gold)' }} />}
                    {solve.comment && (
                      <MessageSquare
                        className="w-3 h-3 shrink-0 opacity-75"
                        style={{ color: 'var(--accent)' }}
                      />
                    )}
                  </div>

                  {/* Ao5 shown normally; inline quick +2 / DNF / Delete actions fade in on hover */}
                  <span
                    className="text-right font-mono-timer text-xs group-hover:opacity-0 transition-opacity"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {ao5 !== null ? formatTime(ao5, settings.decimals) : '—'}
                  </span>

                  <div
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity px-1 py-0.5 rounded-lg"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      border: '1px solid var(--border)',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onQuickPenalty(solve.id, '+2')}
                      title="Toggle +2"
                      className="px-1.5 py-0.5 rounded text-xs font-bold cursor-pointer"
                      style={{
                        color: solve.penalty === '+2' ? 'var(--warn)' : 'var(--text-secondary)',
                      }}
                    >
                      +2
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickPenalty(solve.id, 'DNF')}
                      title="Toggle DNF"
                      className="px-1.5 py-0.5 rounded text-xs font-bold cursor-pointer"
                      style={{
                        color: solve.penalty === 'DNF' ? 'var(--danger)' : 'var(--text-secondary)',
                      }}
                    >
                      DNF
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickDeleteSolve(solve.id)}
                      title="Delete solve" aria-label="Delete solve"
                      className="p-0.5 rounded cursor-pointer opacity-75 hover:opacity-100"
                      style={{ color: 'var(--danger)' }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent collapsible sidebar */}
      {!collapsed && (
        <div
          className={`hidden lg:flex h-full chrome-transition ${
            dimmed ? 'opacity-0 pointer-events-none -translate-x-3' : 'opacity-100 translate-x-0'
          }`}
        >
          {content}
        </div>
      )}

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full animate-pop-in">{content}</div>
        </div>
      )}
    </>
  );
}
