import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bluetooth,
  Box,
  Download,
  Keyboard,
  ListOrdered,
  Palette,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Shuffle,
  Swords,
  Timer as TimerIcon,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { PuzzleType, Session, Settings, ThemeId } from '../types';
import { PUZZLES } from '../lib/scrambler';
import { THEMES } from '../lib/themes';
import { isTauri } from '../lib/platform';
import { checkForDesktopUpdate } from '../lib/desktopUpdater';

interface CommandItem {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  sessions: Session[];
  settings: Settings;
  compMode: boolean;
  onClose: () => void;
  onSelectPuzzle: (puzzle: PuzzleType) => void;
  onSelectSession: (id: string) => void;
  onSelectTheme: (theme: ThemeId) => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onOpenAnalytics: () => void;
  onOpenRecords: () => void;
  onOpenTools: () => void;
  onOpenSettings: () => void;
  onOpenVirtualCube: () => void;
  onOpenSmartCube: () => void;
  onOpenBattle: () => void;
  onOpenQueue: () => void;
  onToggleCompMode: () => void;
  onNextScramble: () => void;
  onExportJSON: () => void;
}

export function CommandPalette({
  open,
  sessions,
  settings,
  compMode,
  onClose,
  onSelectPuzzle,
  onSelectSession,
  onSelectTheme,
  onUpdateSettings,
  onOpenAnalytics,
  onOpenRecords,
  onOpenTools,
  onOpenSettings,
  onOpenVirtualCube,
  onOpenSmartCube,
  onOpenBattle,
  onOpenQueue,
  onToggleCompMode,
  onNextScramble,
  onExportJSON,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'cmd-comp',
        label: compMode ? 'Exit WCA Competition Round' : 'Start WCA 5-Solve Comp Round',
        category: 'Modes',
        keywords: 'competition ao5 round official',
        icon: Trophy,
        action: onToggleCompMode,
      },
      {
        id: 'cmd-smart',
        label: 'Connect Bluetooth Smart Cube (GAN / GoCube / Giiker)',
        category: 'Modes',
        keywords: 'bluetooth smart cube gan gocube giiker auto cfop',
        icon: Bluetooth,
        action: onOpenSmartCube,
      },
      {
        id: 'cmd-battle',
        label: 'Start 1v1 Local Battle Arena',
        category: 'Modes',
        keywords: '1v1 versus race head to head multiplayer battle',
        icon: Swords,
        action: onOpenBattle,
      },
      {
        id: 'cmd-virtual',
        label: 'Open 3D Virtual Speedcube Simulator',
        category: 'Modes',
        keywords: 'keyboard cube 3d simulator virtual heise',
        icon: Box,
        action: onOpenVirtualCube,
      },
      {
        id: 'cmd-records',
        label: 'Open All-Time Personal Bests & Sub-X Milestones',
        category: 'Navigation',
        keywords: 'pbs trophies streak records global matrix',
        icon: Award,
        action: onOpenRecords,
      },
      {
        id: 'cmd-queue',
        label: 'Open Scramble Queue & Batch Generator',
        category: 'Actions',
        keywords: 'batch list weekly comp paste queue',
        icon: ListOrdered,
        action: onOpenQueue,
      },
      {
        id: 'cmd-insp',
        label: settings.inspectionEnabled ? 'Disable WCA 15s Inspection' : 'Enable WCA 15s Inspection',
        category: 'Timer',
        keywords: 'wca countdown voice',
        icon: TimerIcon,
        action: () => onUpdateSettings({ inspectionEnabled: !settings.inspectionEnabled }),
      },
      {
        id: 'cmd-manual',
        label: settings.inputMode === 'manual' ? 'Switch to Live Timer Mode' : 'Switch to Manual Typing Mode',
        category: 'Timer',
        keywords: 'stackmat type entry',
        icon: Keyboard,
        action: () =>
          onUpdateSettings({ inputMode: settings.inputMode === 'manual' ? 'timer' : 'manual' }),
      },
      {
        id: 'cmd-preview-3d',
        label: `Switch Scramble Preview to ${settings.previewMode === '3d' ? '2D Net' : 'Interactive 3D'}`,
        category: 'Display',
        keywords: 'cube visualizer 2d 3d',
        icon: Box,
        action: () =>
          onUpdateSettings({ previewMode: settings.previewMode === '3d' ? '2d' : '3d' }),
      },
      {
        id: 'cmd-twohand',
        label:
          settings.touchpadMode === 'two-hand'
            ? 'Switch to Full-Screen Touch Mode'
            : 'Enable Two-Hand Touchpad Mode (Tablet/Mobile)',
        category: 'Timer',
        keywords: 'stackmat touch two hand ipad',
        icon: TimerIcon,
        action: () =>
          onUpdateSettings({
            touchpadMode: settings.touchpadMode === 'two-hand' ? 'single' : 'two-hand',
          }),
      },
      {
        id: 'cmd-scramble',
        label: 'Generate New Scramble',
        category: 'Actions',
        keywords: 'next shuffle',
        icon: Shuffle,
        action: onNextScramble,
      },
      {
        id: 'cmd-analytics',
        label: 'Open Analytics & Charts',
        category: 'Navigation',
        keywords: 'graph histogram stats heatmap',
        icon: BarChart3,
        action: onOpenAnalytics,
      },
      {
        id: 'cmd-tools',
        label: 'Open Training Toolkit (57 OLL, 21 PLL, Metronome)',
        category: 'Navigation',
        keywords: 'algorithms drill trainer metronome bpm goal',
        icon: Wrench,
        action: onOpenTools,
      },
      {
        id: 'cmd-settings',
        label: 'Open Settings',
        category: 'Navigation',
        keywords: 'preferences options backup',
        icon: SettingsIcon,
        action: onOpenSettings,
      },
      {
        id: 'cmd-export',
        label: 'Export Full Backup (JSON)',
        category: 'Actions',
        keywords: 'download backup save',
        icon: Download,
        action: onExportJSON,
      },
    ];

    if (isTauri()) {
      base.push({
        id: 'cmd-check-update',
        label: 'Check for Updates',
        category: 'Actions',
        keywords: 'update upgrade new version release desktop',
        icon: RefreshCw,
        action: () => void checkForDesktopUpdate({ manual: true }),
      });
    }

    const puzzleItems: CommandItem[] = PUZZLES.map((p) => ({
      id: `puz-${p.id}`,
      label: `Puzzle: ${p.name}`,
      category: 'Puzzles',
      keywords: `${p.shortName} ${p.category}`,
      icon: Shuffle,
      action: () => onSelectPuzzle(p.id),
    }));

    const sessionItems: CommandItem[] = sessions.map((s) => ({
      id: `sess-${s.id}`,
      label: `Session: ${s.name} (${s.solves.length} solves)`,
      category: 'Sessions',
      icon: TimerIcon,
      action: () => onSelectSession(s.id),
    }));

    const themeItems: CommandItem[] = THEMES.map((t) => ({
      id: `theme-${t.id}`,
      label: `Theme: ${t.name}`,
      category: 'Themes',
      keywords: `${t.mode} ${t.description}`,
      icon: Palette,
      action: () => onSelectTheme(t.id),
    }));

    return [...base, ...sessionItems, ...puzzleItems, ...themeItems];
  }, [
    compMode,
    onExportJSON,
    onNextScramble,
    onOpenAnalytics,
    onOpenBattle,
    onOpenQueue,
    onOpenRecords,
    onOpenSettings,
    onOpenSmartCube,
    onOpenTools,
    onOpenVirtualCube,
    onSelectPuzzle,
    onSelectSession,
    onSelectTheme,
    onToggleCompMode,
    onUpdateSettings,
    sessions,
    settings.inputMode,
    settings.inspectionEnabled,
    settings.previewMode,
    settings.touchpadMode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.keywords?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 16);
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, onClose, open, selectedIndex]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[12vh] p-4">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-lg rounded-2xl overflow-hidden"
      >
        <div
          className="flex items-center gap-2.5 px-4 py-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, puzzle, session, or theme..."
            autoFocus
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text)' }}
          />
          <kbd
            className="font-mono-timer text-[10px] px-1.5 py-0.5 rounded-md"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-muted)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="font-medium truncate">{item.label}</span>
                  </div>
                  <span className="text-[10px] font-semibold opacity-60 shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
