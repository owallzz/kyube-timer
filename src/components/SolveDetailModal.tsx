import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Film,
  Flag,
  ImageDown,
  Lightbulb,
  MessageSquare,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import type { Penalty, Settings, Solve } from '../types';
import { formatSolveTime, formatTime } from '../lib/format';
import { getPuzzleMeta } from '../lib/scrambler';
import { solveOptimalCross } from '../lib/crossSolver';
import { downloadScorecardPNG } from '../lib/scorecard';
import { formatReconstructionShareText, parseReconstruction } from '../lib/reconstruction';
import { ScramblePreview } from './ScramblePreview';

interface SolveDetailModalProps {
  solve: Solve | null;
  solveNumber: number;
  settings: Settings;
  onClose: () => void;
  onUpdatePenalty: (solveId: string, penalty: Penalty) => void;
  onUpdateComment: (solveId: string, comment: string) => void;
  onUpdateReconstruction: (solveId: string, recon: string) => void;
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
  onUpdateReconstruction,
  onDelete,
  onUseScramble,
}: SolveDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'details' | 'recon'>('details');
  const [comment, setComment] = useState(solve?.comment ?? '');
  const [reconDraft, setReconDraft] = useState(solve?.reconstruction ?? '');
  const [copied, setCopied] = useState(false);
  const [reconCopied, setReconCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(settings.previewMode);

  // 3D Replay state
  const [replayStep, setReplayStep] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<0.5 | 1 | 2>(1);

  useEffect(() => {
    setComment(solve?.comment ?? '');
    setReconDraft(solve?.reconstruction ?? '');
    setViewMode(settings.previewMode);
    setActiveTab('details');
    setReplayStep(0);
    setReplayPlaying(false);
  }, [settings.previewMode, solve?.id]);

  useEffect(() => {
    if (!solve) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [solve, onClose]);

  const parsedRecon = useMemo(
    () => parseReconstruction(reconDraft, solve?.time),
    [reconDraft, solve?.time]
  );

  // Replay timer loop
  useEffect(() => {
    if (!replayPlaying || parsedRecon.allMoves.length === 0) return;
    const intervalMs = Math.round(450 / replaySpeed);
    const id = window.setInterval(() => {
      setReplayStep((cur) => {
        if (cur >= parsedRecon.allMoves.length) {
          setReplayPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [parsedRecon.allMoves.length, replayPlaying, replaySpeed]);

  const crossHint = useMemo(() => {
    if (!solve) return null;
    if (solve.puzzle !== '333' && solve.puzzle !== '333oh') return null;
    return solveOptimalCross(solve.scramble);
  }, [solve]);

  if (!solve) return null;

  const meta = getPuzzleMeta(solve.puzzle);
  const canReplay = meta.previewKind === 'cube';

  const replayCombinedScramble =
    replayStep > 0
      ? `${solve.scramble} ${parsedRecon.allMoves.slice(0, replayStep).join(' ')}`
      : solve.scramble;

  const handleCopy = () => {
    const text = `${formatSolveTime(solve, settings.decimals)} (${meta.shortName}) — ${solve.scramble}${
      solve.comment ? ` [${solve.comment}]` : ''
    }`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyRecon = () => {
    const text = formatReconstructionShareText({
      timeStr: formatSolveTime(solve, settings.decimals),
      puzzleName: meta.name,
      scramble: solve.scramble,
      reconstruction: reconDraft,
      parsed: parsedRecon,
    });
    navigator.clipboard?.writeText(text);
    setReconCopied(true);
    setTimeout(() => setReconCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div className="studio-modal animate-pop-in relative z-10 w-full max-w-xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between shrink-0"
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
              {parsedRecon.tps !== null && (
                <span
                  className="text-xs font-mono-timer font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {parsedRecon.totalHTM} HTM • {parsedRecon.tps} TPS
                </span>
              )}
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

        {/* Tab switcher when puzzle supports cube reconstruction */}
        {canReplay && (
          <div
            className="px-5 py-2 flex items-center gap-1.5 shrink-0"
            style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: activeTab === 'details' ? 'var(--accent-soft)' : 'transparent',
                color: activeTab === 'details' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              Details & Scramble
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recon')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: activeTab === 'recon' ? 'var(--accent-soft)' : 'transparent',
                color: activeTab === 'recon' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Reconstruction & 3D Replay</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {activeTab === 'details' ? (
            <>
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
                            ? 'color-mix(in srgb, var(--danger) 22%, transparent)'
                            : pen === '+2'
                              ? 'color-mix(in srgb, var(--warn) 22%, transparent)'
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

              {/* Scramble + 3D/2D Visual */}
              <div
                className="rounded-xl p-3.5 space-y-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Scramble
                  </span>
                  <div className="flex items-center gap-2.5">
                    {meta.previewKind === 'cube' && (
                      <button
                        type="button"
                        onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
                        className="text-xs font-semibold cursor-pointer px-2 py-0.5 rounded-md"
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
                      className="text-xs font-semibold cursor-pointer hover:underline"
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
                    colorScheme={settings.colorScheme}
                    interactive3D
                  />
                </div>

                {crossHint && (crossHint.whiteCross || crossHint.yellowCross) && (
                  <div
                    className="pt-2.5 text-xs space-y-1"
                    style={{ borderTop: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <div className="flex items-center gap-1 font-bold uppercase text-xs" style={{ color: 'var(--gold)' }}>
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
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-2.5"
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
                          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                            {settings.phaseLabels[idx] ?? `Phase ${idx + 1}`}
                          </div>
                          <div className="font-mono-timer text-sm font-bold" style={{ color: 'var(--text)' }}>
                            {formatTime(seg, settings.decimals)}
                          </div>
                          <div className="text-xs" style={{ color: 'var(--accent)' }}>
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
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-1.5"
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
            </>
          ) : (
            /* Reconstruction & 3D Replay Tab */
            <div className="space-y-4">
              {/* Live 3D Replay Viewport */}
              <div
                className="rounded-2xl p-3 space-y-3"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="h-52 flex items-center justify-center">
                  <ScramblePreview
                    puzzle={solve.puzzle}
                    scramble={replayCombinedScramble}
                    mode="3d"
                    colorScheme={settings.colorScheme}
                    animateDurationMs={replaySpeed === 0.5 ? 400 : replaySpeed === 2 ? 165 : 260}
                    interactive3D
                  />
                </div>

                {/* Playback Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1" style={{ borderTop: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-1">
                    <button aria-label="Jump to start"
                      type="button"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayStep(0);
                      }}
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button aria-label="Previous move"
                      type="button"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayStep((s) => Math.max(0, s - 1));
                      }}
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={parsedRecon.allMoves.length === 0}
                      onClick={() => {
                        if (replayStep >= parsedRecon.allMoves.length) setReplayStep(0);
                        setReplayPlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-35"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      {replayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{replayPlaying ? 'Pause' : 'Replay'}</span>
                    </button>
                    <button aria-label="Next move"
                      type="button"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayStep((s) => Math.min(parsedRecon.allMoves.length, s + 1));
                      }}
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button aria-label="Jump to end"
                      type="button"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayStep(parsedRecon.allMoves.length);
                      }}
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <div className="inline-flex rounded-lg p-0.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      {([0.5, 1, 2] as const).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setReplaySpeed(sp)}
                          className="px-2 py-0.5 rounded font-mono-timer text-xs font-bold cursor-pointer"
                          style={{
                            backgroundColor: replaySpeed === sp ? 'var(--accent-soft)' : 'transparent',
                            color: replaySpeed === sp ? 'var(--accent)' : 'var(--text-muted)',
                          }}
                        >
                          {sp}x
                        </button>
                      ))}
                    </div>
                    <span className="font-mono-timer text-xs" style={{ color: 'var(--text-muted)' }}>
                      {replayStep}/{parsedRecon.allMoves.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* SpeedCubeDB-compatible Editor */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Solve Reconstruction (SpeedCubeDB syntax)
                  </label>
                  {parsedRecon.allMoves.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyRecon}
                      className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      {reconCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {reconCopied ? 'Copied Markdown!' : 'Copy Markdown'}
                    </button>
                  )}
                </div>
                <textarea
                  value={reconDraft}
                  onChange={(e) => {
                    setReconDraft(e.target.value);
                    onUpdateReconstruction(solve.id, e.target.value);
                  }}
                  rows={6}
                  placeholder={`z2 // inspection\nR' D F' D2 // cross\nU R U' R' // 1st pair\n...`}
                  className="w-full p-3 rounded-xl font-mono-timer text-xs leading-relaxed outline-none resize-y"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text)',
                  }}
                />
              </div>

              {/* Telemetry Summary */}
              {parsedRecon.totalHTM > 0 && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <div className="text-xs font-bold uppercase" style={{ color: 'var(--text-muted)' }}>HTM</div>
                    <div className="font-mono-timer text-base font-bold">{parsedRecon.totalHTM}</div>
                  </div>
                  <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <div className="text-xs font-bold uppercase" style={{ color: 'var(--text-muted)' }}>TPS (HTM)</div>
                    <div className="font-mono-timer text-base font-bold" style={{ color: 'var(--accent)' }}>
                      {parsedRecon.tps ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <div className="text-xs font-bold uppercase" style={{ color: 'var(--text-muted)' }}>ETM / Steps</div>
                    <div className="font-mono-timer text-base font-bold">
                      {parsedRecon.totalETM} / {parsedRecon.steps.length}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 flex items-center justify-between gap-2 shrink-0"
          style={{ borderTop: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => {
              onDelete(solve.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--danger)', backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)' }}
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
                    {
                      label: parsedRecon.tps ? 'TPS' : 'Event',
                      value: parsedRecon.tps ? `${parsedRecon.tps}` : meta.shortName,
                    },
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
