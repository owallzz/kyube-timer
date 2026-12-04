import { Sparkles, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none">
      {toasts.map((t) => {
        const isPB = t.variant === 'pb';
        return (
          <div
            key={t.id}
            className="animate-pop-in pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-2xl"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              border: isPB ? '1px solid color-mix(in srgb, var(--gold) 50%, transparent)' : '1px solid var(--border-strong)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isPB && <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />}
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: 'var(--text)' }}>
                  {t.title}
                </div>
                {t.description && (
                  <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {t.description}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    onDismiss(t.id);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {t.actionLabel}
                </button>
              )}
              <button aria-label="Dismiss notification"
                type="button"
                onClick={() => onDismiss(t.id)}
                className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
