import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Lock,
  Unlock,
  Check,
  X,
  Shuffle,
  Lightbulb,
  ListOrdered,
} from 'lucide-react';
import type { PuzzleType } from '../types';
import { PUZZLES, getPuzzleMeta } from '../lib/scrambler';
import { solveColorNeutralCross } from '../lib/crossSolver';

interface ScrambleBarProps {
  puzzle: PuzzleType;
  scramble: string;
  canGoPrev: boolean;
  locked: boolean;
  dimmed: boolean;
  showCrossHintButton: boolean;
  queueRemaining: number;
  activeStepIndex: number | null;
  onSelectStepIndex: (idx: number | null) => void;
  onOpenQueue: () => void;
  onSelectPuzzle: (puzzle: PuzzleType) => void;
  onPrevScramble: () => void;
  onNextScramble: () => void;
  onToggleLock: () => void;
  onCustomScramble: (scramble: string) => void;
  onCopyScramble: () => void;
}

const CATEGORIES = ['WCA Cubes', 'WCA Side Events', '3x3 Training'] as const;
const CROSS_ELIGIBLE: PuzzleType[] = ['333', '333oh', '333_2gen', '333_3gen'];

export function ScrambleBar({
  puzzle,
  scramble,
  canGoPrev,
  locked,
  dimmed,
  showCrossHintButton,
  queueRemaining,
  activeStepIndex,
  onSelectStepIndex,
  onOpenQueue,
  onSelectPuzzle,
  onPrevScramble,
  onNextScramble,
  onToggleLock,
  onCustomScramble,
  onCopyScramble,
}: ScrambleBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(scramble);
  const [copied, setCopied] = useState(false);
  const [crossOpen, setCrossOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const meta = getPuzzleMeta(puzzle);
  const canSolveCross = showCrossHintButton && CROSS_ELIGIBLE.includes(puzzle);

  useEffect(() => {
    setDraft(scramble);
    setCrossOpen(false);
  }, [scramble]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [pickerOpen]);

  // Compute full 6-face color-neutral optimal cross lazily only when user opens the hint drawer!
  const crossSolutions = useMemo(() => {
    if (!crossOpen || !canSolveCross) return null;
    return solveColorNeutralCross(scramble);
  }, [canSolveCross, crossOpen, scramble]);

  const handleCopy = () => {
    onCopyScramble();
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleSaveCustom = () => {
    const clean = draft.trim();
    if (clean) {
      onCustomScramble(clean);
    }
    setEditing(false);
  };

  const isMultiline = scramble.includes('\n');
  const tokens = useMemo(
    () => (isMultiline ? [] : scramble.split(/\s+/).filter(Boolean)),
    [isMultiline, scramble]
  );

  const isLong = scramble.length > 120;
  const isMedium = scramble.length > 65;

  return (
    <div
      className={`chrome-transition w-full max-w-4xl mx-auto px-4 pt-3 pb-2 ${
        dimmed ? 'opacity-0 pointer-events-none -translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-2.5">
        {/* Puzzle selector */}
        <div className="relative" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            className="tap-target inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--border)',
            }}
          >
            <span>{meta.name}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
          </button>

          {pickerOpen && (
            <div
              className="studio-modal animate-pop-in absolute left-1/2 -translate-x-1/2 mt-2 w-72 sm:w-80 max-h-[70vh] overflow-y-auto rounded-2xl p-2 z-50"
            >
              {CATEGORIES.map((cat) => (
                <div key={cat} className="mb-2 last:mb-0">
                  <div
                    className="px-2.5 py-1 text-xs font-bold uppercase tracking-widest"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {cat}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {PUZZLES.filter((p) => p.category === cat).map((p) => {
                      const active = p.id === puzzle;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onSelectPuzzle(p.id);
                            setPickerOpen(false);
                          }}
                          className="row-hover text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-between"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--text)',
                          }}
                        >
                          <span className="truncate">{p.shortName}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Scramble actions */}
        <div
          className="inline-flex items-center rounded-full p-0.5"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={onPrevScramble}
            disabled={!canGoPrev}
            title="Previous scramble (Alt+Left)" aria-label="Previous scramble (Alt+Left)"
            className="tap-target p-1.5 rounded-full transition-colors disabled:opacity-30 hover:opacity-100 opacity-75 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onNextScramble}
            title="New scramble (Alt+Right)"
            className="tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors hover:opacity-100 opacity-85 cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5 sm:hidden" />
          </button>
          <button
            type="button"
            onClick={onToggleLock}
            title={locked ? 'Unlock scramble' : 'Lock scramble (keep same scramble)'}
            aria-label={locked ? 'Unlock scramble' : 'Lock scramble'}
            aria-pressed={locked}
            className="tap-target p-1.5 rounded-full transition-colors cursor-pointer"
            style={{
              color: locked ? 'var(--warn)' : 'var(--text-secondary)',
            }}
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            title="Enter custom scramble" aria-label="Enter custom scramble"
            className="tap-target p-1.5 rounded-full transition-colors cursor-pointer"
            style={{ color: editing ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy scramble"
            aria-label={copied ? "Scramble copied" : "Copy scramble"}
            className="tap-target p-1.5 rounded-full transition-colors cursor-pointer"
            style={{ color: copied ? 'var(--ready)' : 'var(--text-secondary)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenQueue}
            title="Scramble Queue & Batch Generator (Q)"
            aria-label={queueRemaining > 0 ? `Scramble queue, ${queueRemaining} left` : "Scramble queue"}
            className="tap-target inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: queueRemaining > 0 ? 'var(--accent-soft)' : 'transparent',
              color: queueRemaining > 0 ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            {queueRemaining > 0 && <span className="font-mono-timer">{queueRemaining}</span>}
          </button>
        </div>

        {/* Optimal Cross Hint button (3x3 only) */}
        {canSolveCross && (
          <button
            type="button"
            onClick={() => setCrossOpen((o) => !o)}
            title="Compute optimal 3x3 White & Yellow cross solutions"
            className="tap-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: crossOpen ? 'color-mix(in srgb, var(--gold) 18%, transparent)' : 'var(--surface)',
              color: crossOpen ? 'var(--gold)' : 'var(--text-secondary)',
              border: '1px solid var(--border)',
            }}
          >
            <Lightbulb className="w-3 h-3" />
            <span className="hidden sm:inline">Cross Hint</span>
          </button>
        )}

        {activeStepIndex !== null && (
          <button
            type="button"
            onClick={() => onSelectStepIndex(null)}
            className="tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <span>
              Step {activeStepIndex + 1}/{tokens.length}
            </span>
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Scramble text display or custom input */}
      {editing ? (
        <div className="flex items-center gap-2 max-w-2xl mx-auto">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveCustom();
              if (e.key === 'Escape') setEditing(false);
            }}
            autoFocus
            placeholder="Enter custom scramble moves..."
            className="flex-1 px-3.5 py-2 rounded-xl text-sm font-mono-timer outline-none"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--accent)',
              color: 'var(--text)',
            }}
          />
          <button aria-label="Save custom scramble"
            type="button"
            onClick={handleSaveCustom}
            className="tap-target p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Check className="w-4 h-4" />
          </button>
          <button aria-label="Cancel editing"
            type="button"
            onClick={() => setEditing(false)}
            className="tap-target p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : isMultiline ? (
        <div
          className="font-mono-timer text-center tracking-wide leading-relaxed select-text mx-auto text-xs sm:text-sm whitespace-pre-wrap max-w-xl"
          style={{ color: 'var(--text)' }}
        >
          {scramble}
        </div>
      ) : (
        <div
          className={`font-mono-timer text-center leading-relaxed mx-auto flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 ${
            isLong
              ? 'text-sm sm:text-base max-w-3xl'
              : isMedium
                ? 'text-base sm:text-lg max-w-3xl'
                : 'text-lg sm:text-2xl font-medium max-w-3xl'
          }`}
          title="Click any move to preview the cube state up to that move"
        >
          {tokens.map((tok, idx) => {
            const isSelected = activeStepIndex === idx;
            const isPast = activeStepIndex !== null && idx <= activeStepIndex;
            const isFuture = activeStepIndex !== null && idx > activeStepIndex;
            return (
              <button
                key={`${idx}-${tok}`}
                type="button"
                onClick={() => onSelectStepIndex(isSelected ? null : idx)}
                className="row-hover px-1.5 py-0.5 rounded-lg transition-all cursor-pointer"
                style={{
                  color: isSelected
                    ? 'var(--accent)'
                    : isPast
                      ? 'var(--text)'
                      : isFuture
                        ? 'var(--text-muted)'
                        : 'var(--text)',
                  backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                  opacity: isFuture ? 0.38 : 1,
                }}
              >
                {tok}
              </button>
            );
          })}
        </div>
      )}

      {/* Full 6-Face Color-Neutral Optimal Cross Drawer */}
      {crossOpen && crossSolutions && crossSolutions.length > 0 && (
        <div
          className="studio-card animate-pop-in mt-2.5 max-w-2xl mx-auto rounded-2xl px-4 py-3 text-xs space-y-2"
          style={{ borderColor: 'color-mix(in srgb, var(--gold) 35%, transparent)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold uppercase text-xs tracking-wider" style={{ color: 'var(--gold)' }}>
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Color-Neutral Optimal Cross (Hold Cross on Bottom)</span>
            </div>
            <button aria-label="Close cross hints"
              type="button"
              onClick={() => setCrossOpen(false)}
              className="tap-target p-1 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {crossSolutions.map((sol, idx) => {
              const isShortest = sol.moveCount === crossSolutions[0].moveCount;
              return (
                <div
                  key={sol.face}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl"
                  style={{
                    backgroundColor: idx === 0 ? 'color-mix(in srgb, var(--ready) 12%, transparent)' : 'var(--bg-subtle)',
                    border: idx === 0 ? '1px solid color-mix(in srgb, var(--ready) 35%, transparent)' : '1px solid var(--border)',
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/30 shrink-0"
                    style={{ backgroundColor: sol.colorHex }}
                  />
                  <span className="font-semibold shrink-0 w-16 truncate" style={{ color: 'var(--text-secondary)' }}>
                    {sol.face.split(' ')[0]} [{sol.moveCount}]
                  </span>
                  <code
                    className="font-mono-timer font-bold select-text truncate"
                    style={{ color: isShortest ? 'var(--ready)' : 'var(--text)' }}
                  >
                    {[sol.rotation, ...sol.moves].filter(Boolean).join(' ') || 'Solved!'}
                  </code>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
