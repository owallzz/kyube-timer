import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ['Space', 'Hold to arm timer, release to start; any key stops'],
  ['Esc', 'Cancel inspection / discard running solve / close modal'],
  ['Ctrl + K', 'Open Spotlight Command Palette'],
  ['Alt + 2', 'Toggle +2 penalty on last solve'],
  ['Alt + D', 'Toggle DNF penalty on last solve'],
  ['Alt + Z', 'Delete last solve (with Undo toast)'],
  ['Alt + →', 'Generate next scramble'],
  ['Alt + ←', 'Return to previous scramble'],
  ['C', 'Toggle WCA 5-Solve Competition Round'],
  ['B', 'Open 1v1 Local Battle Arena'],
  ['V', 'Open 3D Virtual Speedcube Simulator'],
  ['G', 'Open Bluetooth Smart Cube Studio'],
  ['R', 'Open All-Time PBs & Sub-X Milestones'],
  ['Q', 'Open Scramble Queue & Batch Generator'],
  ['[', 'Collapse / expand desktop sidebar'],
  ['M', 'Toggle between Timer and Manual time entry'],
  ['A', 'Open Analytics & Charts'],
  ['T', 'Open Training Toolkit (57 OLL, 21 PLL, Drill & Metronome)'],
  ['S', 'Open Settings'],
  ['?', 'Show this keyboard shortcuts guide'],
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-md rounded-2xl overflow-hidden"
      >
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              Keyboard Shortcuts
            </h2>
          </div>
          <button aria-label="Close"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2 max-h-[70vh] overflow-y-auto">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between gap-4 py-1.5 px-2 rounded-xl"
            >
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {desc}
              </span>
              <kbd
                className="font-mono-timer text-xs font-bold px-2 py-1 rounded-lg shrink-0"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text)',
                }}
              >
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
