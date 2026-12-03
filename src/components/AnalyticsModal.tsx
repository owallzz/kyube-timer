import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Calendar, Download, Flag, ImageDown, Target, TrendingUp, X } from 'lucide-react';
import type { Session, SessionStats, Settings, Solve } from '../types';
import { formatTime, getEffectiveTime } from '../lib/format';
import { buildHistogram, computeDailyActivity } from '../lib/stats';
import { getPuzzleMeta } from '../lib/scrambler';
import { downloadScorecardPNG } from '../lib/scorecard';

interface AnalyticsModalProps {
  open: boolean;
  session: Session;
  stats: SessionStats;
  settings: Settings;
  onClose: () => void;
  onExportCSV: () => void;
  onSelectSolve?: (solve: Solve) => void;
}

type RangeKey = '25' | '50' | '100' | 'all';

export function AnalyticsModal({
  open,
  session,
  stats,
  settings,
  onClose,
  onExportCSV,
  onSelectSolve,
}: AnalyticsModalProps) {
  const [range, setRange] = useState<RangeKey>('50');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const chartData = useMemo(() => {
    const total = session.solves.length;
    const limit = range === 'all' ? total : Number.parseInt(range, 10);
    const startIdx = Math.max(0, total - limit);

    const points: {
      solveIndex: number;
      time: number | null; // null if DNF
      ao5: number | null;
      ao12: number | null;
    }[] = [];

    for (let i = startIdx; i < total; i++) {
      const eff = getEffectiveTime(session.solves[i]);
      const ao5 = stats.rollingAo5[i];
      const ao12 = stats.rollingAo12[i];
      points.push({
        solveIndex: i,
        time: Number.isFinite(eff) ? eff : null,
        ao5: ao5 !== null && Number.isFinite(ao5) ? ao5 : null,
        ao12: ao12 !== null && Number.isFinite(ao12) ? ao12 : null,
      });
    }
    return points;
  }, [range, session.solves, stats.rollingAo5, stats.rollingAo12]);

  const histogram = useMemo(() => buildHistogram(session.solves, 9), [session.solves]);
  const activityDays = useMemo(() => computeDailyActivity(session.solves, 42), [session.solves]);

  const consistency = useMemo(() => {
    if (!stats.mean || !stats.stdDev || stats.mean <= 0) return null;
    const cv = (stats.stdDev / stats.mean) * 100;
    const grade = cv < 8 ? 'S' : cv < 12 ? 'A' : cv < 18 ? 'B' : 'C';
    return { cv: cv.toFixed(1), grade };
  }, [stats.mean, stats.stdDev]);

  // Average phase splits across solves that recorded splits
  const splitAverages = useMemo(() => {
    const withSplits = session.solves.filter(
      (s) => s.penalty !== 'DNF' && s.splits && s.splits.length > 1
    );
    if (withSplits.length === 0) return null;
    const maxLen = Math.max(...withSplits.map((s) => s.splits!.length));
    const sums = new Array<number>(maxLen).fill(0);
    const counts = new Array<number>(maxLen).fill(0);

    for (const s of withSplits) {
      const sp = s.splits!;
      for (let i = 0; i < sp.length; i++) {
        const seg = i === 0 ? sp[i] : sp[i] - sp[i - 1];
        sums[i] += seg;
        counts[i] += 1;
      }
    }

    const avgs = sums.map((sum, i) => (counts[i] > 0 ? Math.round(sum / counts[i]) : 0));
    const totalAvg = avgs.reduce((a, b) => a + b, 0);
    return {
      sampleCount: withSplits.length,
      phases: avgs.map((ms, i) => ({
        label: settings.phaseLabels[i] ?? `Phase ${i + 1}`,
        ms,
        pct: totalAvg > 0 ? (ms / totalAvg) * 100 : 0,
      })),
    };
  }, [session.solves, settings.phaseLabels]);

  // Target hit rate
  const targetHitRate = useMemo(() => {
    if (settings.targetTimeMs === null || stats.validCount === 0) return null;
    let hits = 0;
    for (const s of session.solves) {
      const t = getEffectiveTime(s);
      if (Number.isFinite(t) && t <= settings.targetTimeMs) hits++;
    }
    return Math.round((hits / stats.validCount) * 100);
  }, [session.solves, settings.targetTimeMs, stats.validCount]);

  if (!open) return null;

  // SVG Chart dimensions & scaling
  const W = 720;
  const H = 250;
  const padL = 54;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allYValues = chartData
    .flatMap((p) => [p.time, p.ao5, p.ao12])
    .filter((v): v is number => v !== null);
  if (settings.targetTimeMs !== null) allYValues.push(settings.targetTimeMs);

  const rawMinY = allYValues.length > 0 ? Math.min(...allYValues) : 0;
  const rawMaxY = allYValues.length > 0 ? Math.max(...allYValues) : 10000;
  const spanY = Math.max(rawMaxY - rawMinY, 1000);
  const minY = Math.max(0, rawMinY - spanY * 0.08);
  const maxY = rawMaxY + spanY * 0.08;

  const xOf = (i: number) =>
    chartData.length <= 1 ? padL + plotW / 2 : padL + (i / (chartData.length - 1)) * plotW;
  const yOf = (ms: number) => padT + (1 - (ms - minY) / (maxY - minY)) * plotH;

  const buildPath = (getter: (p: (typeof chartData)[number]) => number | null) => {
    let d = '';
    let drawing = false;
    chartData.forEach((p, idx) => {
      const val = getter(p);
      if (val === null) {
        drawing = false;
        return;
      }
      const x = xOf(idx).toFixed(1);
      const y = yOf(val).toFixed(1);
      d += drawing ? ` L ${x} ${y}` : ` M ${x} ${y}`;
      drawing = true;
    });
    return d;
  };

  const singlePath = buildPath((p) => p.time);
  const ao5Path = buildPath((p) => p.ao5);
  const ao12Path = buildPath((p) => p.ao12);

  // Translucent area fill beneath Ao5 curve (or single line if <5 solves)
  const areaFillPath = (() => {
    const validPts = chartData
      .map((p, idx) => ({ idx, val: p.ao5 ?? p.time }))
      .filter((x): x is { idx: number; val: number } => x.val !== null);
    if (validPts.length < 2) return '';
    const lineSegs = validPts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.idx).toFixed(1)} ${yOf(pt.val).toFixed(1)}`)
      .join(' ');
    const firstX = xOf(validPts[0].idx).toFixed(1);
    const lastX = xOf(validPts[validPts.length - 1].idx).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    return `${lineSegs} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  })();

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + (maxY - minY) * t);
  const hoveredPoint = hoveredIdx !== null ? chartData[hoveredIdx] : null;
  const maxHistCount = histogram.reduce((m, b) => Math.max(m, b.count), 1);

  const phaseColors = ['#8b5cf6', '#38bdf8', '#10b981', '#f59e0b'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="studio-modal animate-pop-in relative z-10 w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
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
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Analytics — {session.name}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {stats.validCount} valid solves • {stats.dnfCount} DNF • {stats.plus2Count} (+2)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const meta = getPuzzleMeta(session.puzzle);
                downloadScorecardPNG(`kyube-session-${meta.id}.png`, {
                  badge: `${meta.name} Session Report`,
                  headline: formatTime(stats.ao5.best ?? stats.single.best, settings.decimals),
                  subtitle:
                    stats.ao5.best !== null
                      ? `Personal Best Ao5 • ${stats.count} Solves`
                      : `Personal Best Single • ${stats.count} Solves`,
                  sessionName: session.name,
                  puzzleName: meta.name,
                  dateLabel: new Date().toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }),
                  metrics: [
                    { label: 'Best Single', value: formatTime(stats.single.best, settings.decimals) },
                    { label: 'Best Ao5', value: formatTime(stats.ao5.best, settings.decimals) },
                    { label: 'Best Ao12', value: formatTime(stats.ao12.best, settings.decimals) },
                    { label: 'Session Mean', value: formatTime(stats.mean, settings.decimals) },
                  ],
                });
              }}
              disabled={session.solves.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-35"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <ImageDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PNG Card</span>
            </button>
            <button
              type="button"
              onClick={onExportCSV}
              disabled={session.solves.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-35"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Top KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiCard label="Best Single" value={formatTime(stats.single.best, settings.decimals)} accent />
            <KpiCard
              label="Best Ao5"
              value={formatTime(stats.ao5.best, settings.decimals)}
              sub={`Current: ${formatTime(stats.ao5.current, settings.decimals)}`}
            />
            <KpiCard
              label="Best Ao12"
              value={formatTime(stats.ao12.best, settings.decimals)}
              sub={`Current: ${formatTime(stats.ao12.current, settings.decimals)}`}
            />
            <KpiCard
              label="Session Mean"
              value={formatTime(stats.mean, settings.decimals)}
              sub={
                stats.stdDev !== null
                  ? `σ ${formatTime(stats.stdDev, settings.decimals)} • Med ${formatTime(stats.median, settings.decimals)}`
                  : 'Need 2+ solves'
              }
            />
          </div>

          {/* Trend Chart Card */}
          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  Solve Progression
                </h3>
                <div className="hidden sm:flex items-center gap-3 ml-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-0.5 rounded-full bg-slate-400/70 inline-block" /> Single
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-0.5 rounded-full inline-block" style={{ backgroundColor: 'var(--accent)' }} /> Ao5
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-0.5 rounded-full bg-emerald-400 inline-block" /> Ao12
                  </span>
                </div>
              </div>

              <div
                className="inline-flex rounded-xl p-0.5 text-xs"
                style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
              >
                {(['25', '50', '100', 'all'] as RangeKey[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className="px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: range === r ? 'var(--accent-soft)' : 'transparent',
                      color: range === r ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {r === 'all' ? 'All' : `Last ${r}`}
                  </button>
                ))}
              </div>
            </div>

            {chartData.length < 2 ? (
              <div className="h-52 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Complete at least 2 solves to visualize your trend curve.
              </div>
            ) : (
              <div className="relative">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto overflow-visible select-none"
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <defs>
                    <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {areaFillPath && <path d={areaFillPath} fill="url(#chartAreaGrad)" />}
                  {/* Horizontal gridlines */}
                  {yTicks.map((val, i) => {
                    const y = yOf(val);
                    return (
                      <g key={i}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={W - padR}
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          fontSize="10"
                          className="font-mono-timer"
                          fill="var(--text-muted)"
                        >
                          {formatTime(val, 2)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Target Pace horizontal line */}
                  {settings.targetTimeMs !== null && (
                    <g>
                      <line
                        x1={padL}
                        y1={yOf(settings.targetTimeMs)}
                        x2={W - padR}
                        y2={yOf(settings.targetTimeMs)}
                        stroke="#fbbf24"
                        strokeWidth={1.3}
                        strokeDasharray="5 4"
                        opacity={0.7}
                      />
                      <text
                        x={W - padR}
                        y={yOf(settings.targetTimeMs) - 5}
                        textAnchor="end"
                        fontSize="9.5"
                        fill="#fbbf24"
                      >
                        Goal {formatTime(settings.targetTimeMs, settings.decimals)}
                      </text>
                    </g>
                  )}

                  {/* Single solves line */}
                  <path
                    d={singlePath}
                    fill="none"
                    stroke="var(--text-muted)"
                    strokeWidth={1.5}
                    opacity={0.55}
                    strokeLinejoin="round"
                  />

                  {/* Rolling Ao5 */}
                  <path
                    d={ao5Path}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2.3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {/* Rolling Ao12 */}
                  <path
                    d={ao12Path}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={2.3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {/* Interactive points */}
                  {chartData.map((p, idx) => {
                    const x = xOf(idx);
                    const isPB = p.solveIndex === stats.single.bestIndex;
                    return (
                      <g key={p.solveIndex}>
                        {p.time !== null && (
                          <circle
                            cx={x}
                            cy={yOf(p.time)}
                            r={hoveredIdx === idx ? 5 : isPB ? 4.5 : chartData.length <= 40 ? 2.5 : 1.5}
                            fill={isPB ? '#fbbf24' : hoveredIdx === idx ? 'var(--accent)' : 'var(--text-secondary)'}
                          />
                        )}
                        {/* Invisible clickable hover column */}
                        <rect
                          x={x - Math.max(4, plotW / chartData.length / 2)}
                          y={padT}
                          width={Math.max(8, plotW / chartData.length)}
                          height={plotH}
                          fill="transparent"
                          className={onSelectSolve ? 'cursor-pointer' : undefined}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onClick={() => {
                            const targetSolve = session.solves[p.solveIndex];
                            if (targetSolve && onSelectSolve) {
                              onClose();
                              onSelectSolve(targetSolve);
                            }
                          }}
                        />
                      </g>
                    );
                  })}

                  {/* Vertical hover guide */}
                  {hoveredIdx !== null && (
                    <line
                      x1={xOf(hoveredIdx)}
                      y1={padT}
                      x2={xOf(hoveredIdx)}
                      y2={padT + plotH}
                      stroke="var(--accent)"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      opacity={0.6}
                    />
                  )}
                </svg>

                {/* Hover Tooltip bar */}
                <div
                  className="mt-2 h-6 flex items-center justify-between text-xs px-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {hoveredPoint ? (
                    <div className="flex flex-wrap items-center gap-3 font-mono-timer">
                      <span style={{ color: 'var(--text-muted)' }}>Solve #{hoveredPoint.solveIndex + 1}</span>
                      <strong style={{ color: 'var(--text)' }}>
                        {hoveredPoint.time !== null ? formatTime(hoveredPoint.time, settings.decimals) : 'DNF'}
                      </strong>
                      {hoveredPoint.ao5 !== null && (
                        <span style={{ color: 'var(--accent)' }}>
                          Ao5: {formatTime(hoveredPoint.ao5, settings.decimals)}
                        </span>
                      )}
                      {hoveredPoint.ao12 !== null && (
                        <span className="text-emerald-400">
                          Ao12: {formatTime(hoveredPoint.ao12, settings.decimals)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Hover or click any point to inspect that solve
                    </span>
                  )}
                  {targetHitRate !== null && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                      <Target className="w-3 h-3" /> {targetHitRate}% sub-goal
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Lower 2-Column Grid: Histogram + Full WCA Records */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Distribution Histogram */}
            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>
                Time Distribution
              </h3>
              {histogram.length === 0 ? (
                <div className="h-36 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No valid solves yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {histogram.map((b, i) => {
                    const pct = Math.max(4, (b.count / maxHistCount) * 100);
                    return (
                      <div key={i} className="grid grid-cols-[4.5rem_1fr_2.25rem] items-center gap-2 text-xs">
                        <span className="font-mono-timer text-[11px] text-right" style={{ color: 'var(--text-secondary)' }}>
                          {b.label}+
                        </span>
                        <div
                          className="h-5 rounded-md overflow-hidden"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                        >
                          <div
                            className="h-full rounded-md transition-all duration-300"
                            style={{
                              width: `${b.count === 0 ? 0 : pct}%`,
                              backgroundColor: 'var(--accent)',
                              opacity: 0.82,
                            }}
                          />
                        </div>
                        <span className="font-mono-timer text-[11px] font-semibold" style={{ color: 'var(--text)' }}>
                          {b.count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Full WCA Table */}
            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>
                WCA Averages Breakdown
              </h3>
              <div className="space-y-2 text-xs">
                <div
                  className="grid grid-cols-3 font-bold uppercase text-[10px] tracking-wider pb-1.5"
                  style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}
                >
                  <span>Average</span>
                  <span className="text-right">Current</span>
                  <span className="text-right">Personal Best</span>
                </div>
                {[
                  ['Single', stats.single.current, stats.single.best],
                  ['Mo3', stats.mo3.current, stats.mo3.best],
                  ['Ao5', stats.ao5.current, stats.ao5.best],
                  ['Ao12', stats.ao12.current, stats.ao12.best],
                  ['Ao25', stats.ao25.current, stats.ao25.best],
                  ['Ao50', stats.ao50.current, stats.ao50.best],
                  ['Ao100', stats.ao100.current, stats.ao100.best],
                ].map(([label, curr, best]) => (
                  <div key={label as string} className="grid grid-cols-3 items-center py-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                    <span className="text-right font-mono-timer font-medium" style={{ color: 'var(--text)' }}>
                      {formatTime(curr as number | null, settings.decimals)}
                    </span>
                    <span className="text-right font-mono-timer font-bold" style={{ color: 'var(--accent)' }}>
                      {formatTime(best as number | null, settings.decimals)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 6-Week Practice Activity Heatmap & Consistency */}
          <div
            className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  6-Week Practice Volume
                </h3>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {consistency
                  ? `Consistency Grade ${consistency.grade} (CV ${consistency.cv}%)`
                  : 'Complete 2+ solves to calculate consistency grade'}
              </p>
            </div>

            <div className="grid grid-cols-14 gap-1.5">
              {activityDays.map((day) => {
                const intensity =
                  day.count === 0
                    ? 0.06
                    : day.count < 5
                      ? 0.3
                      : day.count < 15
                        ? 0.55
                        : day.count < 35
                          ? 0.8
                          : 1;
                return (
                  <div
                    key={day.dateKey}
                    title={`${day.label}: ${day.count} solve${day.count === 1 ? '' : 's'}`}
                    className="w-4 h-4 rounded-sm transition-transform hover:scale-125"
                    style={{
                      backgroundColor: day.count === 0 ? 'var(--bg-subtle)' : 'var(--accent)',
                      opacity: day.count === 0 ? 1 : intensity,
                      border: '1px solid var(--border)',
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Multi-phase split averages if present */}
          {splitAverages && (
            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Flag className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                    Average Phase Splits ({splitAverages.sampleCount} solves)
                  </h3>
                </div>
              </div>

              {/* Stacked bar */}
              <div className="h-4 rounded-full overflow-hidden flex mb-3">
                {splitAverages.phases.map((ph, i) => (
                  <div
                    key={i}
                    style={{
                      width: `${ph.pct}%`,
                      backgroundColor: phaseColors[i % phaseColors.length],
                    }}
                    title={`${ph.label}: ${formatTime(ph.ms, settings.decimals)} (${ph.pct.toFixed(1)}%)`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {splitAverages.phases.map((ph, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl flex items-center gap-2.5"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: phaseColors[i % phaseColors.length] }}
                    />
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {ph.label}
                      </div>
                      <div className="font-mono-timer text-sm font-bold" style={{ color: 'var(--text)' }}>
                        {formatTime(ph.ms, settings.decimals)}{' '}
                        <span className="text-[10px] font-normal opacity-65">({ph.pct.toFixed(0)}%)</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div
      className="rounded-2xl p-3.5"
      style={{
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--border)',
      }}
    >
      <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      <div
        className="font-mono-timer text-xl sm:text-2xl font-bold mt-1"
        style={{ color: accent ? 'var(--accent)' : 'var(--text)' }}
      >
        {value}
      </div>
      {sub && (
        <div className="text-[11px] font-mono-timer mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}
