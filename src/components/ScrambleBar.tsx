import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { PuzzleType } from '../types';
import { PUZZLES, getPuzzleMeta } from '../lib/scrambler';

interface ScrambleBarProps {
  puzzle: PuzzleType;
  scramble: string;
  canGoPrev: boolean;
  locked: boolean;
  dimmed: boolean;
  onSelectPuzzle: (puzzle: PuzzleType) => void;
  onPrevScramble: () => void;
  onNextScramble: () => void;
  onToggleLock: () => void;
  onCustomScramble: (scramble: string) => void;
  onCopyScramble: () => void;
}

const CATEGORIES = ['WCA Cubes', 'WCA Side Events', '3x3 Training'] as const;

export function ScrambleBar({
  puzzle,
  scramble,
  canGoPrev,
  locked,
  dimmed,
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
  const pickerRef = useRef<HTMLDivElement>(null);

  const meta = getPuzzleMeta(puzzle);

  useEffect(() => {
    setDraft(scramble);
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

  // Adaptive font sizing based on scramble length
  const isLong = scramble.length > 120;
  const isMedium = scramble.length > 65;
  const isMultiline = scramble.includes('\n');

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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-colors cursor-pointer"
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
              className="animate-pop-in absolute left-1/2 -translate-x-1/2 mt-2 w-72 sm:w-80 max-h-[70vh] overflow-y-auto rounded-2xl p-2 shadow-2xl z-50"
              style={{
                backgroundColor: 'var(--surface-elevated)',
                border: '1px solid var(--border-strong)',
              }}
            >
              {CATEGORIES.map((cat) => (
                <div key={cat} className="mb-2 last:mb-0">
                  <div
                    className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest"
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
                          className="text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-between"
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
            title="Previous scramble (Alt+Left)"
            className="p-1.5 rounded-full transition-colors disabled:opacity-30 hover:opacity-100 opacity-75 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onNextScramble}
            title="New scramble (Alt+Right)"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors hover:opacity-100 opacity-85 cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5 sm:hidden" />
          </button>
          <button
            type="button"
            onClick={onToggleLock}
            title={locked ? 'Unlock scramble' : 'Lock scramble (keep same scramble)'}
            className="p-1.5 rounded-full transition-colors cursor-pointer"
            style={{
              color: locked ? 'var(--warn)' : 'var(--text-secondary)',
            }}
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            title="Enter custom scramble"
            className="p-1.5 rounded-full transition-colors cursor-pointer"
            style={{ color: editing ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy scramble"
            className="p-1.5 rounded-full transition-colors cursor-pointer"
            style={{ color: copied ? 'var(--ready)' : 'var(--text-secondary)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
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
          <button
            type="button"
            onClick={handleSaveCustom}
            className="p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div
          className={`font-mono-timer text-center tracking-wide leading-relaxed select-text mx-auto ${
            isMultiline
              ? 'text-xs sm:text-sm whitespace-pre-wrap max-w-xl'
              : isLong
                ? 'text-sm sm:text-base max-w-3xl'
                : isMedium
                  ? 'text-base sm:text-lg max-w-3xl'
                  : 'text-lg sm:text-2xl font-medium max-w-3xl'
          }`}
          style={{ color: 'var(--text)' }}
        >
          {scramble}
        </div>
      )}
    </div>
  );
}
