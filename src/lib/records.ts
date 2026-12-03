import type { PuzzleType, Session, Solve } from '../types';
import { getEffectiveTime } from './format';
import { calculateSessionStats } from './stats';

export interface PuzzleRecordSummary {
  puzzle: PuzzleType;
  totalSolves: number;
  validSolves: number;
  bestSingle: number | null;
  bestMo3: number | null;
  bestAo5: number | null;
  bestAo12: number | null;
  bestAo50: number | null;
  bestAo100: number | null;
  mean: number | null;
}

export interface MilestoneBadge {
  id: string;
  label: string;
  thresholdMs: number;
  achieved: boolean;
  achievedBy: 'single' | 'ao5' | null;
  bestSingleMs: number | null;
}

export interface LifetimeSummary {
  totalSolves: number;
  totalSolveTimeMs: number;
  currentStreakDays: number;
  longestStreakDays: number;
  activeDaysCount: number;
  favoritePuzzle: PuzzleType | null;
  recordsByPuzzle: PuzzleRecordSummary[];
  milestones333: MilestoneBadge[];
}

const SUB_THRESHOLDS_333 = [60, 45, 30, 25, 20, 15, 12, 10, 8, 6];

function toDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeLifetimeSummary(sessions: Session[]): LifetimeSummary {
  const allSolves: Solve[] = [];
  const byPuzzle = new Map<PuzzleType, Solve[]>();

  for (const sess of sessions) {
    for (const s of sess.solves) {
      allSolves.push(s);
      const list = byPuzzle.get(s.puzzle) ?? [];
      list.push(s);
      byPuzzle.set(s.puzzle, list);
    }
  }

  // Sort globally by timestamp for accurate rolling records per puzzle
  let totalSolveTimeMs = 0;
  const dayKeys = new Set<string>();
  for (const s of allSolves) {
    if (s.penalty !== 'DNF') totalSolveTimeMs += s.time;
    dayKeys.add(toDateKey(s.timestamp));
  }

  // Calculate current and longest daily streak
  const sortedDays = Array.from(dayKeys).sort();
  let longestStreakDays = 0;
  let run = 0;
  let prevDayMs: number | null = null;

  for (const key of sortedDays) {
    const [y, m, d] = key.split('-').map(Number);
    const dayMs = new Date(y, m - 1, d).getTime();
    if (prevDayMs !== null && Math.round((dayMs - prevDayMs) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
    prevDayMs = dayMs;
  }

  let currentStreakDays = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today.getTime());
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  const yestKey = toDateKey(yest.getTime());

  if (dayKeys.has(todayKey) || dayKeys.has(yestKey)) {
    const cursor = new Date(dayKeys.has(todayKey) ? today : yest);
    while (dayKeys.has(toDateKey(cursor.getTime()))) {
      currentStreakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // Per-puzzle records
  const recordsByPuzzle: PuzzleRecordSummary[] = [];
  let favoritePuzzle: PuzzleType | null = null;
  let maxPuzzleCount = 0;

  for (const [puzzle, solves] of byPuzzle.entries()) {
    solves.sort((a, b) => a.timestamp - b.timestamp);
    const st = calculateSessionStats(solves);
    if (solves.length > maxPuzzleCount) {
      maxPuzzleCount = solves.length;
      favoritePuzzle = puzzle;
    }
    recordsByPuzzle.push({
      puzzle,
      totalSolves: st.count,
      validSolves: st.validCount,
      bestSingle: st.single.best,
      bestMo3: st.mo3.best,
      bestAo5: st.ao5.best,
      bestAo12: st.ao12.best,
      bestAo50: st.ao50.best,
      bestAo100: st.ao100.best,
      mean: st.mean,
    });
  }

  recordsByPuzzle.sort((a, b) => b.totalSolves - a.totalSolves);

  // 3x3 Sub-X Milestones (based on 333 + 333oh or pure 333)
  const solves333 = (byPuzzle.get('333') ?? []).slice().sort((a, b) => a.timestamp - b.timestamp);
  const st333 = calculateSessionStats(solves333);
  const best333Single = st333.single.best;
  const best333Ao5 = st333.ao5.best;

  const milestones333: MilestoneBadge[] = SUB_THRESHOLDS_333.map((sec) => {
    const thresholdMs = sec * 1000;
    const hitAo5 = best333Ao5 !== null && Number.isFinite(best333Ao5) && best333Ao5 < thresholdMs;
    const hitSingle =
      best333Single !== null && Number.isFinite(best333Single) && best333Single < thresholdMs;
    return {
      id: `sub-${sec}`,
      label: `Sub-${sec}`,
      thresholdMs,
      achieved: hitAo5 || hitSingle,
      achievedBy: hitAo5 ? 'ao5' : hitSingle ? 'single' : null,
      bestSingleMs:
        solves333.length > 0
          ? Math.min(...solves333.map(getEffectiveTime).filter(Number.isFinite), Infinity)
          : null,
    };
  });

  return {
    totalSolves: allSolves.length,
    totalSolveTimeMs,
    currentStreakDays,
    longestStreakDays,
    activeDaysCount: dayKeys.size,
    favoritePuzzle,
    recordsByPuzzle,
    milestones333,
  };
}
