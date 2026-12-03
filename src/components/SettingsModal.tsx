import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Flag,
  Palette,
  Settings as SettingsIcon,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import type { ColorSchemeId, Settings } from '../types';
import { THEMES } from '../lib/themes';
import { COLOR_SCHEMES } from '../lib/cubeState';

interface SettingsModalProps {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onExportJSON: () => void;
  onExportCSV: () => void;
  onImportJSON: (raw: string) => void;
}

type SettingsSection = 'timer' | 'appearance' | 'splits' | 'data';

export function SettingsModal({
  open,
  settings,
  onClose,
  onUpdateSettings,
  onExportJSON,
  onExportCSV,
  onImportJSON,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>('timer');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJSON(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <SettingsIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Settings
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Customize timing behavior, WCA inspection, themes & backups
              </p>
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

        {/* Navigation Tabs */}
        <div
          className="px-5 py-2.5 flex items-center gap-1.5 overflow-x-auto shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          {(
            [
              ['timer', 'Timer & WCA', Sliders],
              ['appearance', 'Themes & Display', Palette],
              ['splits', 'Phase Splits', Flag],
              ['data', 'Data & Import', Database],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {section === 'timer' && (
            <div className="space-y-4">
              <ToggleRow
                title="WCA 15s Inspection"
                description="Tap Space/screen to start a 15-second countdown with automatic +2 (15–17s) and DNF (≥17s)."
                checked={settings.inspectionEnabled}
                onChange={(v) => onUpdateSettings({ inspectionEnabled: v })}
              />
              {settings.inspectionEnabled && (
                <ToggleRow
                  title="Spoken Inspection Alerts"
                  description='Speak "8 seconds" and "12 seconds" during inspection using Web Speech.'
                  checked={settings.inspectionVoice}
                  onChange={(v) => onUpdateSettings({ inspectionVoice: v })}
                />
              )}
              <ToggleRow
                title="Audio Cues & PB Chime"
                description="Subtle tactile tones on timer ready, start/stop, splits, and new Personal Bests."
                checked={settings.soundEnabled}
                onChange={(v) => onUpdateSettings({ soundEnabled: v })}
              />
              <ToggleRow
                title="Keep Screen Awake"
                description="Prevent device display from dimming or sleeping during active sessions."
                checked={settings.wakeLock}
                onChange={(v) => onUpdateSettings({ wakeLock: v })}
              />
              <ToggleRow
                title="Two-Hand Stackmat Touchpad Mode"
                description="Show dedicated left and right touch hand-pads on screen (great for tablets & phones)."
                checked={settings.touchpadMode === 'two-hand'}
                onChange={(v) => onUpdateSettings({ touchpadMode: v ? 'two-hand' : 'single' })}
              />
              <ToggleRow
                title="Optimal 3x3 Cross Hint"
                description="Show an on-demand Optimal White & Yellow Cross solver button on 3x3 scrambles."
                checked={settings.showCrossHint}
                onChange={(v) => onUpdateSettings({ showCrossHint: v })}
              />

              {/* Input Source: Timer / Manual / Stackmat Audio */}
              <div
                className="rounded-2xl p-3.5 space-y-2.5"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                    Timer Input Source
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Use built-in Spacebar/Touch timer, Manual typing, or plug in a physical Stackmat G3/G4/G5 via 3.5mm audio input.
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['timer', 'Space / Touch'],
                      ['manual', 'Manual Entry'],
                      ['stackmat', 'Stackmat Audio'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateSettings({ inputMode: mode })}
                      className="py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.inputMode === mode ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color:
                          settings.inputMode === mode ? 'var(--accent)' : 'var(--text-secondary)',
                        border:
                          settings.inputMode === mode
                            ? '1px solid var(--accent)'
                            : '1px solid var(--border)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hold Delay */}
              <div
                className="rounded-2xl p-3.5 space-y-2.5"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                    Stackmat Hold Delay
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    How long to hold Spacebar or touch before the timer arms (green).
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[0, 150, 300, 550, 1000].map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => onUpdateSettings({ holdDelay: ms })}
                      className="py-1.5 rounded-xl text-xs font-mono-timer font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.holdDelay === ms ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color: settings.holdDelay === ms ? 'var(--accent)' : 'var(--text-secondary)',
                        border:
                          settings.holdDelay === ms
                            ? '1px solid var(--accent)'
                            : '1px solid var(--border)',
                      }}
                    >
                      {ms === 0 ? '0ms' : `${ms / 1000}s`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Timer Precision & Update Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-2xl p-3.5 space-y-2.5"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                    Decimal Precision
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([2, 3] as const).map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => onUpdateSettings({ decimals: dec })}
                        className="py-1.5 rounded-xl text-xs font-mono-timer font-semibold cursor-pointer"
                        style={{
                          backgroundColor:
                            settings.decimals === dec ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                          color:
                            settings.decimals === dec ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {dec === 2 ? '0.00 (WCA)' : '0.000 (ms)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-3.5 space-y-2.5"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                    While Solving Display
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['live', 'Live'],
                        ['seconds', 'Sec'],
                        ['hidden', 'Hide'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateSettings({ timerUpdateMode: mode })}
                        className="py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor:
                            settings.timerUpdateMode === mode
                              ? 'var(--accent-soft)'
                              : 'var(--bg-subtle)',
                          color:
                            settings.timerUpdateMode === mode
                              ? 'var(--accent)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'appearance' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
                  Color Theme
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {THEMES.map((t) => {
                    const active = settings.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdateSettings({ theme: t.id })}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl text-left transition-all cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex -space-x-1.5 shrink-0">
                            {t.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-5 h-5 rounded-full border border-white/20 shadow-xs"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>
                              {t.name}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {t.description}
                            </div>
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cube Sticker Color Scheme */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
                  Cube Sticker Color Scheme
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(COLOR_SCHEMES) as ColorSchemeId[]).map((id) => {
                    const scheme = COLOR_SCHEMES[id];
                    const active = settings.colorScheme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateSettings({ colorScheme: id })}
                        className="flex items-center justify-between gap-2 p-3 rounded-2xl text-left cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                            {scheme.name}
                          </div>
                          <div className="flex items-center gap-1 mt-1.5">
                            {([0, 2, 1, 5, 4, 3] as const).map((fid) => (
                              <span
                                key={fid}
                                className="w-3.5 h-3.5 rounded-sm border border-black/25"
                                style={{ backgroundColor: scheme.colors[fid] }}
                              />
                            ))}
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <ToggleRow
                title="Focus Mode While Solving"
                description="Smoothly fade out sidebar, scramble, and chrome when armed and running."
                checked={settings.focusMode}
                onChange={(v) => onUpdateSettings({ focusMode: v })}
              />
              <ToggleRow
                title="Show Scramble Preview"
                description="Display the interactive 3D cube or 2D puzzle net in the bottom-right corner."
                checked={settings.showScramblePreview}
                onChange={(v) => onUpdateSettings({ showScramblePreview: v })}
              />
              <ToggleRow
                title="Interactive 3D Cube Preview"
                description="Render 2x2–7x7 scrambles as a live perspective 3D cube instead of flat 2D net."
                checked={settings.previewMode === '3d'}
                onChange={(v) => onUpdateSettings({ previewMode: v ? '3d' : '2d' })}
              />
              <ToggleRow
                title="PB Confetti Celebration"
                description="Trigger a crisp celebratory particle burst when setting a new Personal Best."
                checked={settings.pbConfetti}
                onChange={(v) => onUpdateSettings({ pbConfetti: v })}
              />
              <ToggleRow
                title="Show Quick Stats Bar"
                description="Display live Ao5, Ao12, Best, and BPA/WPA pills below the timer."
                checked={settings.showQuickStats}
                onChange={(v) => onUpdateSettings({ showQuickStats: v })}
              />

              <div
                className="rounded-2xl p-3.5 space-y-2.5"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                  Timer Digit Size
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['compact', 'normal', 'large'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateSettings({ timerScale: sz })}
                      className="py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.timerScale === sz ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color: settings.timerScale === sz ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'splits' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl p-4 space-y-3"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div>
                  <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                    Multi-Phase Split Timing
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Tap Spacebar or screen mid-solve to split into phases (e.g., CFOP or Roux). Set to 1 for standard timing.
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => onUpdateSettings({ phaseCount: count })}
                      className="py-2 rounded-xl text-xs font-bold cursor-pointer"
                      style={{
                        backgroundColor:
                          settings.phaseCount === count ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        color:
                          settings.phaseCount === count ? 'var(--accent)' : 'var(--text-secondary)',
                        border:
                          settings.phaseCount === count
                            ? '1px solid var(--accent)'
                            : '1px solid var(--border)',
                      }}
                    >
                      {count === 1 ? 'Off (1)' : `${count} Phases`}
                    </button>
                  ))}
                </div>

                {settings.phaseCount > 1 && (
                  <>
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Presets:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            phaseCount: 4,
                            phaseLabels: ['Cross', 'F2L', 'OLL', 'PLL'],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                      >
                        CFOP (4)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            phaseCount: 4,
                            phaseLabels: ['FB', 'SB', 'CMLL', 'LSE'],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                      >
                        Roux (4)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            phaseCount: 2,
                            phaseLabels: ['Memo', 'Exec'],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text)' }}
                      >
                        BLD Memo/Exec (2)
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {Array.from({ length: settings.phaseCount }, (_, i) => (
                        <div key={i}>
                          <label className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                            Phase {i + 1}
                          </label>
                          <input
                            type="text"
                            value={settings.phaseLabels[i] ?? `Phase ${i + 1}`}
                            onChange={(e) => {
                              const next = [...settings.phaseLabels];
                              next[i] = e.target.value;
                              onUpdateSettings({ phaseLabels: next });
                            }}
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg text-xs outline-none"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              border: '1px solid var(--border)',
                              color: 'var(--text)',
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'data' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl p-4 space-y-3"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  Export & Backup
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  All solves are saved locally on this device for 100% offline use. Download backups anytime.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportJSON}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Backup (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportCSV}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-strong)',
                      color: 'var(--text)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Active Session (CSV)</span>
                  </button>
                </div>
              </div>

              <div
                className="rounded-2xl p-4 space-y-3"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  Import from Kyube Timer or csTimer
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Select a Kyube Timer `.json` backup or a csTimer exported `.txt`/`.json` file. Imported sessions are safely appended alongside existing data.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.txt,application/json,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Backup File…</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label
      className="flex items-center justify-between gap-4 p-3.5 rounded-2xl cursor-pointer"
      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <div>
        <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
          {title}
        </div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {description}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <span
          className="block w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
          style={{
            transform: checked ? 'translateX(20px)' : 'translateX(0px)',
          }}
        />
      </button>
    </label>
  );
}
