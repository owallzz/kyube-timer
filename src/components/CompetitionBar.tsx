import { Check, Copy, ImageDown, RotateCcw, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import type { PuzzleType, Settings, Solve } from '../types';
import { formatSolveTime, formatTime, getEffectiveTime } from '../lib/format';
import { computeTrimmedAverage } from '../lib/stats';
import { getPuzzleMeta } from '../lib/scrambler';
import { downloadScorecardPNG } from '../lib/scorecard';

interface CompetitionBarProps {
  active: boolean;
  solves: Solve[]; // 0..5 solves in current round
  puzzle: PuzzleType;
  sessionName: string;
  settings: Settings;
  dimmed: boolean;
  onResetRound: () => void;
  onExitComp: () => void;
}

export function CompetitionBar({
  active,
  solves,
  puzzle,
  sessionName,
  settings,
  dimmed,
  onResetRound,
  onExitComp,
}: CompetitionBarProps) {
  const [copied, setCopied] = useState(false);

  if (!active) return null;

  const meta = getPuzzleMeta(puzzle);
  const count = solves.length;
  const isComplete = count >= 5;
  const roundSolves = solves.slice(0, 5);
  const effTimes = roundSolves.map(getEffectiveTime);

  const finalAo5 = isComplete ? computeTrimmedAverage(effTimes, 1) : null;
  const bpa = count === 4 ? computeTrimmedAverage([...effTimes, 0], 1) : null;
  const wpa = count === 4 ? computeTrimmedAverage([...effTimes, Infinity], 1) : null;

  // Identify trimmed indices once complete
  let bestIdx = -1;
  let worstIdx = -1;
  if (isComplete) {
    const indexed = effTimes.map((t, i) => ({ t, i })).sort((a, b) => a.t - b.t);
    bestIdx = indexed[0].i;
    worstIdx = indexed[4].i;
  }

  const handleCopyResult = () => {
    const formattedList = roundSolves
      .map((s, i) => {
        const t = formatSolveTime(s, settings.decimals);
        return i === bestIdx || i === worstIdx ? `(${t})` : t;
      })
      .join(', ');
    const text = `WCA Comp Round (${meta.name})\nAo5: ${formatTime(finalAo5, settings.decimals)} = ${formattedList}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadCard = () => {
    if (!isComplete) return;
    const valid = effTimes.filter(Number.isFinite);
    const bestSingle = valid.length > 0 ? Math.min(...valid) : null;
    downloadScorecardPNG(`kyube-comp-ao5-${meta.id}.png`, {
      badge: 'WCA Competition Round — Ao5',
      headline: formatTime(finalAo5, settings.decimals),
      subtitle: `${meta.name} Official 5-Solve Simulation`,
      sessionName,
      puzzleName: meta.name,
      dateLabel: new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
      accentHex: '#10b981',
      metrics: [
        { label: 'Best Single', value: formatTime(bestSingle, settings.decimals) },
        { label: 'Event', value: meta.shortName },
        { label: 'Format', value: 'WCA Ao5' },
      ],
      solvesList: roundSolves.map((s, idx) => ({
        index: idx + 1,
        time: formatSolveTime(s, settings.decimals),
        trimmed: idx === bestIdx || idx === worstIdx,
      })),
    });
  };

  return (
    <div
      className={`chrome-transition w-full max-w-3xl mx-auto px-4 pt-2 ${
        dimmed ? 'opacity-0 pointer-events-none -translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      <div
        className="rounded-2xl px-3.5 py-2.5 flex flex-col gap-2"
        style={{
          backgroundColor: 'var(--surface)',
          border: isComplete ? '1px solid color-mix(in srgb, var(--ready) 50%, transparent)' : '1px solid var(--border-strong)',
        }}
      >
        {/* Top strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text)' }}>
              WCA Comp Round
            </span>
            <span
              className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: isComplete ? 'color-mix(in srgb, var(--ready) 18%, transparent)' : 'var(--accent-soft)',
                color: isComplete ? 'var(--ready)' : 'var(--accent)',
              }}
            >
              {isComplete ? `Ao5: ${formatTime(finalAo5, settings.decimals)}` : `Solve ${count + 1} of 5`}
            </span>
            {count === 4 && (
              <span className="text-xs font-mono-timer hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                BPA <strong style={{ color: 'var(--ready)' }}>{formatTime(bpa, settings.decimals)}</strong> • WPA{' '}
                <strong style={{ color: 'var(--warn)' }}>{formatTime(wpa, settings.decimals)}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {isComplete && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">PNG</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyResult}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onResetRound}
              title="Start new 5-solve round"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: isComplete ? 'var(--accent)' : 'var(--bg-subtle)',
                color: isComplete ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isComplete ? 'Next Round' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={onExitComp}
              title="Exit WCA Comp Mode" aria-label="Exit WCA Comp Mode"
              className="p-1 rounded-lg cursor-pointer opacity-70 hover:opacity-100"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 5 Solve Slots */}
        <div className="grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((slot) => {
            const s = roundSolves[slot];
            const isCurrent = slot === count && !isComplete;
            const isTrimmed = slot === bestIdx || slot === worstIdx;
            return (
              <div
                key={slot}
                className="rounded-xl px-2 py-1.5 text-center transition-all"
                style={{
                  backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--border)',
                }}
              >
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  #{slot + 1}
                </div>
                <div
                  className={`font-mono-timer text-xs sm:text-sm font-bold mt-0.5 truncate ${
                    isTrimmed ? 'opacity-55' : ''
                  }`}
                  style={{
                    color: s
                      ? slot === bestIdx
                        ? 'var(--ready)'
                        : slot === worstIdx
                          ? 'var(--danger)'
                          : 'var(--text)'
                      : 'var(--text-muted)',
                  }}
                >
                  {s
                    ? isTrimmed
                      ? `(${formatSolveTime(s, settings.decimals)})`
                      : formatSolveTime(s, settings.decimals)
                    : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
