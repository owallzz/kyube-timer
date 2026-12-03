import { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Clock, Copy, Flag, ImageDown, Lightbulb, MessageSquare, Trash2, X } from 'lucide-react';
import type { Penalty, Settings, Solve } from '../types';
import { formatSolveTime, formatTime } from '../lib/format';
import { getPuzzleMeta } from '../lib/scrambler';
import { solveOptimalCross } from '../lib/crossSolver';
import { downloadScorecardPNG } from '../lib/scorecard';
import { ScramblePreview } from './ScramblePreview';

interface SolveDetailModalProps {
  solve: Solve | null;
  solveNumber: number;
  settings: Settings;
  onClose: () => void;
  onUpdatePenalty: (solveId: string, penalty: Penalty) => void;
  onUpdateComment: (solveId: string, comment: string) => void;
  onDelete: (solveId: string) => void;
  onUseScramble: (scramble: string) => void;
}

export function SolveDetailModal({
  solve,
  solveNumber,
  settings,
  onClose,
  onUpdatePenalty,
  onUpdateComment,
  onDelete,
  onUseScramble,
}: SolveDetailModalProps) {
  const [comment, setComment] = useState(solve?.comment ?? '');
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(settings.previewMode);

  useEffect(() => {
    setComment(solve?.comment ?? '');
    setViewMode(settings.previewMode);
  }, [settings.previewMode, solve]);

  const crossHint = useMemo(() => {
    if (!solve) return null;
    if (solve.puzzle !== '333' && solve.puzzle !== '333oh') return null;
    return solveOptimalCross(solve.scramble);
  }, [solve]);

  useEffect(() => {
    if (!solve) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [solve, onClose]);

  if (!solve) return null;

  const meta = getPuzzleMeta(solve.puzzle);

  const handleCopy = () => {
    const text = `${formatSolveTime(solve, settings.decimals)} (${meta.shortName}) — ${solve.scramble}${
      solve.comment ? ` [${solve.comment}]` : ''
    }`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div
        className="animate-pop-in relative z-10 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--surface-elevated)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Solve #{solveNumber} • {meta.name}
            </span>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span
                className="font-mono-timer text-3xl font-bold"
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
              {solve.penalty === '+2' && (
                <span className="text-xs font-mono-timer" style={{ color: 'var(--text-muted)' }}>
                  ({formatTime(solve.time, settings.decimals)} + 2.00)
                </span>
              )}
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

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Penalty segmented control */}
          <div className="grid grid-cols-3 gap-2">
            {(['OK', '+2', 'DNF'] as Penalty[]).map((pen) => {
              const active = solve.penalty === pen;
              return (
                <button
                  key={pen}
                  type="button"
                  onClick={() => onUpdatePenalty(solve.id, pen)}
                  className="py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? pen === 'DNF'
                        ? 'rgba(244,63,94,0.22)'
                        : pen === '+2'
                          ? 'rgba(245,158,11,0.22)'
                          : 'var(--accent-soft)'
                      : 'var(--surface)',
                    color: active
                      ? pen === 'DNF'
                        ? 'var(--danger)'
                        : pen === '+2'
                          ? 'var(--warn)'
                          : 'var(--accent)'
                      : 'var(--text-secondary)',
                    border: active ? '1px solid currentColor' : '1px solid var(--border)',
                  }}
                >
                  {pen === 'OK' ? 'No Penalty' : pen}
                </button>
              );
            })}
          </div>

          {/* Scramble + 2D Visual */}
          <div
            className="rounded-xl p-3.5 space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Scramble
              </span>
              <div className="flex items-center gap-2.5">
                {meta.previewKind === 'cube' && (
                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
                    className="text-[11px] font-semibold cursor-pointer px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {viewMode === '3d' ? 'Switch to 2D' : 'Switch to 3D'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onUseScramble(solve.scramble);
                    onClose();
                  }}
                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Retry this scramble
                </button>
              </div>
            </div>
            <p className="font-mono-timer text-sm leading-relaxed select-text" style={{ color: 'var(--text)' }}>
              {solve.scramble}
            </p>
            <div className="h-44 flex items-center justify-center pt-1">
              <ScramblePreview
                puzzle={solve.puzzle}
                scramble={solve.scramble}
                mode={viewMode}
                interactive3D
              />
            </div>

            {crossHint && (crossHint.whiteCross || crossHint.yellowCross) && (
              <div
                className="pt-2.5 text-[11px] space-y-1"
                style={{ borderTop: '1px solid var(--border)', color: 'var(--text-secondary)' }}
              >
                <div className="flex items-center gap-1 font-bold uppercase text-[10px]" style={{ color: '#fbbf24' }}>
                  <Lightbulb className="w-3 h-3" /> Optimal Cross Solutions
                </div>
                {crossHint.whiteCross && (
                  <div>
                    White (U) [{crossHint.whiteCross.moveCount}]:{' '}
                    <code className="font-mono-timer font-semibold" style={{ color: 'var(--text)' }}>
                      {crossHint.whiteCross.moves.join(' ') || 'Solved'}
                    </code>
                  </div>
                )}
                {crossHint.yellowCross && (
                  <div>
                    Yellow (D) [{crossHint.yellowCross.moveCount}]:{' '}
                    <code className="font-mono-timer font-semibold" style={{ color: 'var(--text)' }}>
                      {crossHint.yellowCross.moves.join(' ') || 'Solved'}
                    </code>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Phase splits if recorded */}
          {solve.splits && solve.splits.length > 1 && (
            <div
              className="rounded-xl p-3.5"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <div
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-2.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Phase Breakdown</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {solve.splits.map((cum, idx) => {
                  const seg = idx === 0 ? cum : cum - solve.splits![idx - 1];
                  const pct = solve.time > 0 ? Math.round((seg / solve.time) * 100) : 0;
                  return (
                    <div
                      key={idx}
                      className="rounded-lg p-2"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {settings.phaseLabels[idx] ?? `Phase ${idx + 1}`}
                      </div>
                      <div className="font-mono-timer text-sm font-bold" style={{ color: 'var(--text)' }}>
                        {formatTime(seg, settings.decimals)}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--accent)' }}>
                        {pct}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Comment / Note */}
          <div>
            <label
              className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Notes (e.g., PLL skip, X-cross, lockup)</span>
            </label>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              onBlur={() => onUpdateComment(solve.id, comment)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onUpdateComment(solve.id, comment);
                  onClose();
                }
              }}
              placeholder="Add a note about this solve..."
              className="w-full px-3 py-2 rounded-xl text-sm outline-none"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text)',
              }}
            />
          </div>

          {/* Metadata row */}
          <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(solve.timestamp).toLocaleString()}
            </span>
            {solve.inspectionTime !== undefined && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Inspection: {(solve.inspectionTime / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 flex items-center justify-between gap-2"
          style={{ borderTop: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => {
              onDelete(solve.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--danger)', backgroundColor: 'rgba(244,63,94,0.12)' }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadScorecardPNG(`kyube-solve-${solveNumber}.png`, {
                  badge: `${meta.name} Single`,
                  headline: formatSolveTime(solve, settings.decimals),
                  subtitle: solve.comment ? `“${solve.comment}”` : `Solve #${solveNumber}`,
                  sessionName: meta.name,
                  puzzleName: meta.name,
                  dateLabel: new Date(solve.timestamp).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }),
                  metrics: [
                    { label: 'Raw Time', value: formatTime(solve.time, settings.decimals) },
                    { label: 'Penalty', value: solve.penalty },
                    { label: 'Event', value: meta.shortName },
                  ],
                  footerNote: `Scramble: ${solve.scramble.slice(0, 72)}`,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text)',
              }}
            >
              <ImageDown className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>PNG Card</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Result'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
