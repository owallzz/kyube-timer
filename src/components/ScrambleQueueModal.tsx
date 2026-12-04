import { useEffect, useState } from 'react';
import { Check, Copy, ListOrdered, Play, Shuffle, Trash2, X } from 'lucide-react';
import type { PuzzleType } from '../types';
import { generateScramble, getPuzzleMeta } from '../lib/scrambler';

interface ScrambleQueueModalProps {
  open: boolean;
  puzzle: PuzzleType;
  queue: string[];
  onClose: () => void;
  onLoadQueue: (scrambles: string[]) => void;
  onClearQueue: () => void;
}

export function ScrambleQueueModal({
  open,
  puzzle,
  queue,
  onClose,
  onLoadQueue,
  onClearQueue,
}: ScrambleQueueModalProps) {
  const [tab, setTab] = useState<'paste' | 'batch'>('batch');
  const [pasteText, setPasteText] = useState('');
  const [batchCount, setBatchCount] = useState(5);
  const [generated, setGenerated] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const meta = getPuzzleMeta(puzzle);

  useEffect(() => {
    if (open) {
      setGenerated(Array.from({ length: batchCount }, () => generateScramble(puzzle)));
    }
  }, [batchCount, open, puzzle]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const parsePasted = (): string[] =>
    pasteText
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*\d+[.)\]:\-]\s*/, '').trim())
      .filter((line) => line.length >= 2);

  const handleCopyBatch = () => {
    const text = [
      `Kyube Timer — ${meta.name} Scrambles (${generated.length})`,
      ...generated.map((s, i) => `${i + 1}. ${s.replace(/\n/g, ' | ')}`),
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div className="studio-modal animate-pop-in relative z-10 w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl overflow-hidden">
        <div
          className="px-5 py-4 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Scramble Queue & Batch Generator
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Generate competition sheets or queue custom scrambles (e.g. Weekly Comp)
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

        {/* Active queue banner */}
        {queue.length > 0 && (
          <div
            className="px-5 py-2.5 flex items-center justify-between text-xs shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <span className="font-semibold">
              Active Queue: {queue.length} scramble{queue.length === 1 ? '' : 's'} remaining
            </span>
            <button
              type="button"
              onClick={onClearQueue}
              className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Queue
            </button>
          </div>
        )}

        {/* Tabs */}
        <div
          className="px-5 py-2.5 flex items-center gap-1.5 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          {(
            [
              ['batch', `Generate ${meta.shortName} Batch`],
              ['paste', 'Paste Custom Queue'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: tab === id ? 'var(--accent-soft)' : 'transparent',
                color: tab === id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'batch' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[5, 12, 25, 50].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBatchCount(n)}
                      className="px-3 py-1.5 rounded-xl text-xs font-mono-timer font-bold cursor-pointer"
                      style={{
                        backgroundColor: batchCount === n ? 'var(--accent-soft)' : 'var(--surface)',
                        color: batchCount === n ? 'var(--accent)' : 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setGenerated(Array.from({ length: batchCount }, () => generateScramble(puzzle)))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBatch}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy List'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadQueue(generated);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    Load to Queue
                  </button>
                </div>
              </div>

              <div
                className="rounded-2xl p-3 space-y-1.5 max-h-80 overflow-y-auto"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                {generated.map((scr, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-mono-timer"
                    style={{ backgroundColor: i % 2 === 0 ? 'transparent' : 'var(--bg-subtle)' }}
                  >
                    <span className="w-6 shrink-0 font-bold" style={{ color: 'var(--text-muted)' }}>
                      {i + 1}.
                    </span>
                    <span className="select-text leading-relaxed" style={{ color: 'var(--text)' }}>
                      {scr}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Paste one scramble per line (leading numbers like <code className="font-mono-timer">1.</code> or{' '}
                <code className="font-mono-timer">1)</code> are stripped automatically).
              </p>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={8}
                placeholder={`1. R U2 F' D L2 B2 U' R2 F2 D' R' F U2\n2. F2 L' D2 R2 B2 L' U2 R U' B' D2 R F\n3. ...`}
                className="w-full p-3.5 rounded-2xl font-mono-timer text-xs leading-relaxed outline-none resize-y"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text)',
                }}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Detected <strong style={{ color: 'var(--text)' }}>{parsePasted().length}</strong> scramble(s)
                </span>
                <button
                  type="button"
                  disabled={parsePasted().length === 0}
                  onClick={() => {
                    const list = parsePasted();
                    if (list.length > 0) {
                      onLoadQueue(list);
                      onClose();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Scramble Queue
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
