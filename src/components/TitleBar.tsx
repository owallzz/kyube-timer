import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';

/**
 * Custom window title bar for the Tauri desktop app (never rendered on the web).
 *
 * The native frame is set up in src-tauri/src/lib.rs:
 * - macOS: overlay title bar, so the native traffic lights sit on top of this bar.
 * - Windows / Linux: no native frame, so this bar draws minimize / maximize / close.
 *
 * Dragging and double-click-to-maximize are handled here rather than with
 * `data-tauri-drag-region`: Tauri's built-in script starts a native drag on the
 * first mousedown, and on Windows that move loop swallows the second click of a
 * double-click. Here a drag only starts once the pointer moves with the button held.
 */

export const TITLEBAR_HEIGHT = 36;
const DRAG_THRESHOLD_PX = 3;

type DesktopOs = 'macos' | 'windows' | 'linux';

function detectOs(): DesktopOs {
  const ua = navigator.userAgent;
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macos';
  if (/Windows/i.test(ua)) return 'windows';
  return 'linux';
}

type AppWindow = ReturnType<typeof import('@tauri-apps/api/window').getCurrentWindow>;

export function TitleBar() {
  const os = useMemo(detectOs, []);
  const [appWindow, setAppWindow] = useState<AppWindow | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [focused, setFocused] = useState(true);
  const pressAt = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      const win = getCurrentWindow();
      if (disposed) return;
      setAppWindow(win);
      const refresh = () => win.isMaximized().then(setMaximized).catch(() => {});
      refresh();
      unlisteners.push(await win.onResized(refresh));
      unlisteners.push(await win.onFocusChanged(({ payload }) => setFocused(payload)));
      if (disposed) unlisteners.forEach((u) => u());
    });
    return () => {
      disposed = true;
      unlisteners.forEach((u) => u());
    };
  }, []);

  const isMac = os === 'macos';

  const onMouseDown = (e: ReactMouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    if (e.detail === 2) {
      pressAt.current = null;
      void appWindow?.toggleMaximize();
      return;
    }
    pressAt.current = { x: e.clientX, y: e.clientY };
  };

  const onMouseMove = (e: ReactMouseEvent) => {
    const start = pressAt.current;
    if (!start) return;
    if ((e.buttons & 1) === 0) {
      pressAt.current = null;
      return;
    }
    if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) >= DRAG_THRESHOLD_PX) {
      pressAt.current = null;
      void appWindow?.startDragging();
    }
  };

  return (
    <div
      data-titlebar
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={() => (pressAt.current = null)}
      onMouseLeave={() => (pressAt.current = null)}
      className="relative flex items-center shrink-0 select-none z-[60]"
      style={{
        height: TITLEBAR_HEIGHT,
        backgroundColor: 'var(--bg-subtle)',
        borderBottom: '1px solid var(--border)',
        color: 'var(--text-secondary)',
        opacity: focused ? 1 : 0.72,
        transition: 'opacity 150ms ease',
      }}
    >
      {/* Title: centred on macOS (native feel), left-aligned next to the icon elsewhere */}
      <div
        className={`pointer-events-none flex items-center gap-2 text-xs font-semibold tracking-tight ${
          isMac ? 'absolute inset-0 justify-center' : 'pl-3'
        }`}
      >
        <img src="/icon.svg" alt="" className="w-4 h-4 rounded-[4px]" draggable={false} />
        <span>
          Kyube <span style={{ color: 'var(--accent)' }}>Timer</span>
        </span>
      </div>

      <div className="flex-1 h-full" />

      {!isMac && (
        <div className="flex h-full">
          <WindowButton label="Minimize" onClick={() => appWindow?.minimize()}>
            <Minus className="w-4 h-4" strokeWidth={1.5} />
          </WindowButton>
          <WindowButton
            label={maximized ? 'Restore' : 'Maximize'}
            onClick={() => appWindow?.toggleMaximize()}
          >
            {maximized ? (
              <Copy className="w-3.5 h-3.5 -scale-x-100" strokeWidth={1.5} />
            ) : (
              <Square className="w-3 h-3" strokeWidth={1.75} />
            )}
          </WindowButton>
          <WindowButton label="Close" danger onClick={() => appWindow?.close()}>
            <X className="w-4 h-4" strokeWidth={1.5} />
          </WindowButton>
        </div>
      )}
    </div>
  );
}

function WindowButton({
  label,
  danger,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`titlebar-btn${danger ? ' titlebar-btn-close' : ''} inline-flex items-center justify-center w-[46px] h-full cursor-default`}
    >
      {children}
    </button>
  );
}
