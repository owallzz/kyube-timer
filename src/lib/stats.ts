import type { AverageStat, PBEvent, SessionStats, Solve } from '../types';
import { formatTime, getEffectiveTime } from './format';

/**
 * Computes a WCA-compliant trimmed average over a slice of effective times.
 * - For N === 3 (Mo3): no trim; any DNF => DNF (Infinity)
 * - For N >= 5: trim ceil(N * 0.05) from each end (which is 1 for Ao5/Ao12, 2 for Ao25, 3 for Ao50, 5 for Ao100)
 * - If DNF count > trimCount => DNF (Infinity)
 */
export function computeTrimmedAverage(times: number[], trimEachEnd?: number): number {
  const n = times.length;
  if (n === 0) return Number.NaN;

  const trim = trimEachEnd !== undefined ? trimEachEnd : n <= 3 ? 0 : Math.ceil(n * 0.05);
  let dnfCount = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(times[i])) dnfCount++;
  }
  if (dnfCount > trim) return Number.POSITIVE_INFINITY;

  const sorted = [...times].sort((a, b) => a - b);
  const kept = sorted.slice(trim, n - trim);
  if (kept.length === 0) return Number.POSITIVE_INFINITY;

  let sum = 0;
  for (let i = 0; i < kept.length; i++) {
    if (!Number.isFinite(kept[i])) return Number.POSITIVE_INFINITY;
    sum += kept[i];
  }
  return Math.round(sum / kept.length);
}

function computeRollingAverage(
  effectiveTimes: number[],
  windowSize: number,
  trimEachEnd?: number
): { stat: AverageStat; series: (number | null)[] } {
  const n = effectiveTimes.length;
  const series: (number | null)[] = new Array(n).fill(null);

  if (n < windowSize) {
    return {
      stat: { current: null, best: null, bestIndex: -1 },
      series,
    };
  }

  let best: number | null = null;
  let bestIndex = -1;

  for (let i = windowSize - 1; i < n; i++) {
    const slice = effectiveTimes.slice(i - windowSize + 1, i + 1);
    const avg = computeTrimmedAverage(slice, trimEachEnd);
    series[i] = avg;

    if (best === null) {
      best = avg;
      bestIndex = i;
    } else if (Number.isFinite(avg) && (!Number.isFinite(best) || avg < best)) {
      best = avg;
      bestIndex = i;
    }
  }

  return {
    stat: {
      current: series[n - 1],
      best,
      bestIndex,
    },
    series,
  };
}

/**
 * Compute full session statistics from chronologically ordered solves (oldest -> newest).
 */
export function calculateSessionStats(solves: Solve[]): SessionStats {
  const n = solves.length;
  const effectiveTimes = solves.map(getEffectiveTime);

  let validCount = 0;
  let dnfCount = 0;
  let plus2Count = 0;
  let bestSingle: number | null = null;
  let bestSingleIdx = -1;
  let worstSingle: number | null = null;
  const validTimes: number[] = [];

  for (let i = 0; i < n; i++) {
    const s = solves[i];
    const t = effectiveTimes[i];
    if (s.penalty === '+2') plus2Count++;
    if (!Number.isFinite(t)) {
      dnfCount++;
    } else {
      validCount++;
      validTimes.push(t);
      if (bestSingle === null || t < bestSingle) {
        bestSingle = t;
        bestSingleIdx = i;
      }
      if (worstSingle === null || t > worstSingle) {
        worstSingle = t;
      }
    }
  }

  let mean: number | null = null;
  let median: number | null = null;
  let stdDev: number | null = null;

  if (validTimes.length > 0) {
    const sum = validTimes.reduce((a, b) => a + b, 0);
    mean = Math.round(sum / validTimes.length);

    const sortedValid = [...validTimes].sort((a, b) => a - b);
    const mid = Math.floor(sortedValid.length / 2);
    median =
      sortedValid.length % 2 === 0
        ? Math.round((sortedValid[mid - 1] + sortedValid[mid]) / 2)
        : sortedValid[mid];

    if (validTimes.length >= 2) {
      const variance =
        validTimes.reduce((acc, v) => acc + (v - mean!) ** 2, 0) / validTimes.length;
      stdDev = Math.round(Math.sqrt(variance));
    }
  }

  const mo3Res = computeRollingAverage(effectiveTimes, 3, 0);
  const ao5Res = computeRollingAverage(effectiveTimes, 5, 1);
  const ao12Res = computeRollingAverage(effectiveTimes, 12, 1);
  const ao25Res = computeRollingAverage(effectiveTimes, 25);
  const ao50Res = computeRollingAverage(effectiveTimes, 50);
  const ao100Res = computeRollingAverage(effectiveTimes, 100);

  // Best Possible Ao5 (BPA) & Worst Possible Ao5 (WPA) based on last 4 solves
  let bpa5: number | null = null;
  let wpa5: number | null = null;
  if (n >= 4) {
    const last4 = effectiveTimes.slice(n - 4);
    bpa5 = computeTrimmedAverage([...last4, 0], 1);
    wpa5 = computeTrimmedAverage([...last4, Number.POSITIVE_INFINITY], 1);
  }

  return {
    count: n,
    validCount,
    dnfCount,
    plus2Count,
    single: {
      current: n > 0 ? effectiveTimes[n - 1] : null,
      best: bestSingle,
      bestIndex: bestSingleIdx,
      worst: worstSingle,
    },
    mo3: mo3Res.stat,
    ao5: ao5Res.stat,
    ao12: ao12Res.stat,
    ao25: ao25Res.stat,
    ao50: ao50Res.stat,
    ao100: ao100Res.stat,
    mean,
    median,
    stdDev,
    bpa5,
    wpa5,
    rollingAo5: ao5Res.series,
    rollingAo12: ao12Res.series,
  };
}

/**
 * Detect whether the newest solve set any new Personal Bests.
 */
export function detectNewPBs(
  prevStats: SessionStats,
  nextStats: SessionStats,
  decimals: 2 | 3 = 2
): PBEvent | null {
  if (nextStats.count <= 1) return null;
  const types: string[] = [];

  const isBetter = (nextVal: number | null, prevVal: number | null) =>
    nextVal !== null &&
    Number.isFinite(nextVal) &&
    (prevVal === null || !Number.isFinite(prevVal) || nextVal < prevVal);

  if (
    nextStats.single.current !== null &&
    Number.isFinite(nextStats.single.current) &&
    isBetter(nextStats.single.best, prevStats.single.best)
  ) {
    types.push('Single');
  }

  if (nextStats.count >= 5 && isBetter(nextStats.ao5.best, prevStats.ao5.best)) {
    types.push('Ao5');
  }

  if (nextStats.count >= 12 && isBetter(nextStats.ao12.best, prevStats.ao12.best)) {
    types.push('Ao12');
  }

  if (nextStats.count >= 50 && isBetter(nextStats.ao50.best, prevStats.ao50.best)) {
    types.push('Ao50');
  }

  if (nextStats.count >= 100 && isBetter(nextStats.ao100.best, prevStats.ao100.best)) {
    types.push('Ao100');
  }

  if (types.length === 0) return null;

  const primaryVal =
    types[0] === 'Single'
      ? nextStats.single.best
      : types[0] === 'Ao5'
        ? nextStats.ao5.best
        : types[0] === 'Ao12'
          ? nextStats.ao12.best
          : types[0] === 'Ao50'
            ? nextStats.ao50.best
            : nextStats.ao100.best;

  return {
    types,
    timeLabel: formatTime(primaryVal, decimals),
  };
}

export interface HistogramBucket {
  label: string;
  minMs: number;
  maxMs: number;
  count: number;
}

/**
 * Build smart time distribution histogram buckets for valid solves.
 */
export function buildHistogram(solves: Solve[], maxBuckets = 10): HistogramBucket[] {
  const valid = solves.map(getEffectiveTime).filter(Number.isFinite);
  if (valid.length === 0) return [];

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const span = Math.max(max - min, 1000);

  // Pick a clean human step size in ms
  const rawStep = span / Math.min(maxBuckets, Math.max(4, Math.ceil(Math.sqrt(valid.length))));
  const niceSteps = [250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000];
  const step = niceSteps.find((s) => s >= rawStep) ?? Math.ceil(rawStep / 10000) * 10000;

  const start = Math.floor(min / step) * step;
  const end = Math.ceil((max + 1) / step) * step;

  const buckets: HistogramBucket[] = [];
  for (let lo = start; lo < end; lo += step) {
    buckets.push({
      label: formatTime(lo, step < 1000 ? 2 : 2).replace(/\.00$/, 's'),
      minMs: lo,
      maxMs: lo + step,
      count: 0,
    });
  }

  for (const t of valid) {
    const idx = Math.min(buckets.length - 1, Math.max(0, Math.floor((t - start) / step)));
    if (buckets[idx]) buckets[idx].count++;
  }

  return buckets;
}

export interface AverageWindowEntry {
  solve: Solve;
  solveNumber: number; // 1-based index in session
  effectiveMs: number;
  trimmed: 'best' | 'worst' | null;
}

export interface AverageWindowDetail {
  label: string;
  size: number;
  averageMs: number;
  entries: AverageWindowEntry[];
  wcaFormatted: string;
}

/**
 * Extracts exact solve entries and WCA trimmed brackets for any Mo3 / AoN window ending at endIndex.
 */
export function extractAverageWindow(
  solves: Solve[],
  size: number,
  endIndex: number,
  label: string,
  decimals: 2 | 3 = 2
): AverageWindowDetail | null {
  if (endIndex < size - 1 || endIndex >= solves.length) return null;
  const startIndex = endIndex - size + 1;
  const slice = solves.slice(startIndex, endIndex + 1);
  const trim = size <= 3 ? 0 : Math.ceil(size * 0.05);

  const indexed = slice.map((solve, offset) => ({
    offset,
    solve,
    solveNumber: startIndex + offset + 1,
    effectiveMs: getEffectiveTime(solve),
  }));

  const sorted = [...indexed].sort((a, b) => a.effectiveMs - b.effectiveMs);
  const bestOffsets = new Set(sorted.slice(0, trim).map((x) => x.offset));
  const worstOffsets = new Set(sorted.slice(size - trim).map((x) => x.offset));

  const entries: AverageWindowEntry[] = indexed.map((item) => ({
    solve: item.solve,
    solveNumber: item.solveNumber,
    effectiveMs: item.effectiveMs,
    trimmed: bestOffsets.has(item.offset)
      ? 'best'
      : worstOffsets.has(item.offset)
        ? 'worst'
        : null,
  }));

  const averageMs = computeTrimmedAverage(
    indexed.map((x) => x.effectiveMs),
    trim
  );

  const listStr = entries
    .map((e) => {
      const t =
        e.solve.penalty === 'DNF'
          ? 'DNF'
          : formatTime(e.effectiveMs, decimals, { showPlus: e.solve.penalty === '+2' });
      return e.trimmed ? `(${t})` : t;
    })
    .join(', ');

  const wcaFormatted = `${label}: ${formatTime(averageMs, decimals)} = ${listStr}`;

  return {
    label,
    size,
    averageMs,
    entries,
    wcaFormatted,
  };
}

export interface ActivityDay {
  dateKey: string; // YYYY-MM-DD
  label: string;
  count: number;
}

/** Builds daily solve counts for the past N days (oldest -> today) for an activity heatmap */
export function computeDailyActivity(solves: Solve[], days = 42): ActivityDay[] {
  const counts = new Map<string, number>();
  for (const s of solves) {
    const d = new Date(s.timestamp);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const out: ActivityDay[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    out.push({
      dateKey: key,
      label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }),
      count: counts.get(key) ?? 0,
    });
  }
  return out;
}

