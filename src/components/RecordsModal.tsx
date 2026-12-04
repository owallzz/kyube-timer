import { useEffect, useMemo } from 'react';
import { Award, Clock, Flame, Hash, Medal, Sparkles, Trophy, X } from 'lucide-react';
import type { Session, Settings } from '../types';
import { computeLifetimeSummary } from '../lib/records';
import { formatTime } from '../lib/format';
import { getPuzzleMeta } from '../lib/scrambler';

interface RecordsModalProps {
  open: boolean;
  sessions: Session[];
  settings: Settings;
  onClose: () => void;
}

function formatTotalDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${totalSec % 60}s`;
  return `${totalSec}s`;
}

export function RecordsModal({ open, sessions, settings, onClose }: RecordsModalProps) {
  const summary = useMemo(() => computeLifetimeSummary(sessions), [sessions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div className="studio-modal animate-pop-in relative z-10 w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden">
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'color-mix(in srgb, var(--gold) 16%, transparent)', color: 'var(--gold)' }}
            >
              <Award className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                All-Time Personal Bests & Milestones
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Aggregated across all {sessions.length} sessions on this device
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
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Lifetime KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatBox
              icon={Hash}
              label="Lifetime Solves"
              value={summary.totalSolves.toLocaleString()}
              sub={`${summary.activeDaysCount} active day${summary.activeDaysCount === 1 ? '' : 's'}`}
            />
            <StatBox
              icon={Clock}
              label="Total Cube Time"
              value={formatTotalDuration(summary.totalSolveTimeMs)}
              sub={
                summary.favoritePuzzle
                  ? `Top: ${getPuzzleMeta(summary.favoritePuzzle).shortName}`
                  : 'No solves yet'
              }
            />
            <StatBox
              icon={Flame}
              label="Current Streak"
              value={`${summary.currentStreakDays}d`}
              sub={`Longest: ${summary.longestStreakDays}d`}
              highlight={summary.currentStreakDays > 0}
            />
            <StatBox
              icon={Trophy}
              label="Events Practiced"
              value={String(summary.recordsByPuzzle.length)}
              sub="Across all sessions"
            />
          </div>

          {/* 3x3 Sub-X Milestones Wall */}
          <div
            className="rounded-2xl p-4"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Medal className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  3x3x3 Sub-X Milestones
                </h3>
              </div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Gold = Ao5 unlocked • Accent = Single unlocked
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {summary.milestones333.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl p-3 flex flex-col items-center justify-center text-center transition-all"
                  style={{
                    backgroundColor:
                      m.achievedBy === 'ao5'
                        ? 'color-mix(in srgb, var(--gold) 14%, transparent)'
                        : m.achievedBy === 'single'
                          ? 'var(--accent-soft)'
                          : 'var(--bg-subtle)',
                    border:
                      m.achievedBy === 'ao5'
                        ? '1px solid color-mix(in srgb, var(--gold) 45%, transparent)'
                        : m.achievedBy === 'single'
                          ? '1px solid var(--accent)'
                          : '1px solid var(--border)',
                    opacity: m.achieved ? 1 : 0.45,
                  }}
                >
                  <div className="flex items-center gap-1">
                    {m.achieved && (
                      <Sparkles
                        className="w-3 h-3"
                        style={{ color: m.achievedBy === 'ao5' ? 'var(--gold)' : 'var(--accent)' }}
                      />
                    )}
                    <span className="font-mono-timer text-sm font-extrabold" style={{ color: 'var(--text)' }}>
                      {m.label}
                    </span>
                  </div>
                  <span className="text-xs font-semibold mt-0.5 uppercase" style={{ color: 'var(--text-muted)' }}>
                    {m.achievedBy === 'ao5'
                      ? 'Ao5 Mastered'
                      : m.achievedBy === 'single'
                        ? 'Single Unlocked'
                        : 'Locked'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* All-Time PB Matrix by Puzzle */}
          <div
            className="rounded-2xl p-4 overflow-x-auto"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>
              Global Records Matrix
            </h3>

            {summary.recordsByPuzzle.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Complete solves to populate your cross-session Personal Bests matrix.
              </div>
            ) : (
              <table className="w-full text-xs min-w-[560px]">
                <thead>
                  <tr
                    className="text-xs uppercase tracking-wider text-left"
                    style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}
                  >
                    <th className="pb-2 font-bold">Event</th>
                    <th className="pb-2 font-bold text-right">Solves</th>
                    <th className="pb-2 font-bold text-right">Single</th>
                    <th className="pb-2 font-bold text-right">Mo3</th>
                    <th className="pb-2 font-bold text-right">Ao5</th>
                    <th className="pb-2 font-bold text-right">Ao12</th>
                    <th className="pb-2 font-bold text-right">Ao50</th>
                    <th className="pb-2 font-bold text-right">Ao100</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {summary.recordsByPuzzle.map((rec) => {
                    const pm = getPuzzleMeta(rec.puzzle);
                    return (
                      <tr key={rec.puzzle} className="row-hover">
                        <td className="py-2.5 font-semibold" style={{ color: 'var(--text)' }}>
                          {pm.name}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer" style={{ color: 'var(--text-muted)' }}>
                          {rec.totalSolves}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer font-bold" style={{ color: 'var(--accent)' }}>
                          {formatTime(rec.bestSingle, settings.decimals)}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer" style={{ color: 'var(--text)' }}>
                          {formatTime(rec.bestMo3, settings.decimals)}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer font-bold" style={{ color: 'var(--ready)' }}>
                          {formatTime(rec.bestAo5, settings.decimals)}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer font-semibold" style={{ color: 'var(--text)' }}>
                          {formatTime(rec.bestAo12, settings.decimals)}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer" style={{ color: 'var(--text-secondary)' }}>
                          {formatTime(rec.bestAo50, settings.decimals)}
                        </td>
                        <td className="py-2.5 text-right font-mono-timer" style={{ color: 'var(--text-secondary)' }}>
                          {formatTime(rec.bestAo100, settings.decimals)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBox({
  icon: Icon,
  label,
  value,
  sub,
  highlight,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div
      className="rounded-2xl p-3.5"
      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        <Icon className="w-3.5 h-3.5" />
        <span>{label}</span>
      </div>
      <div
        className="font-mono-timer text-2xl font-bold mt-1"
        style={{ color: highlight ? 'var(--gold)' : 'var(--text)' }}
      >
        {value}
      </div>
      <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
        {sub}
      </div>
    </div>
  );
}
