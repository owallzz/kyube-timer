import type { Penalty, Session, Solve } from '../types';

/** Effective time in ms (Infinity for DNF, time + 2000 for +2) */
export function getEffectiveTime(solve: Pick<Solve, 'time' | 'penalty'>): number {
  if (solve.penalty === 'DNF') return Number.POSITIVE_INFINITY;
  return solve.penalty === '+2' ? solve.time + 2000 : solve.time;
}

/**
 * Format milliseconds to WCA-style time string.
 * Examples:
 * - 8432 (decimals=2) -> "8.43"
 * - 8432 (decimals=3) -> "8.432"
 * - 64219 (decimals=2) -> "1:04.21"
 * - Infinity -> "DNF"
 * - null -> "—"
 */
export function formatTime(
  ms: number | null | undefined,
  decimals: 2 | 3 = 2,
  options?: { showPlus?: boolean; secondsOnly?: boolean }
): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  if (!Number.isFinite(ms)) return 'DNF';

  const safeMs = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  const remSeconds = totalSeconds % 60;

  if (options?.secondsOnly) {
    if (hours > 0) {
      return `${hours}:${String(remMinutes).padStart(2, '0')}:${String(remSeconds).padStart(2, '0')}`;
    }
    if (minutes > 0) {
      return `${minutes}:${String(remSeconds).padStart(2, '0')}`;
    }
    return `${remSeconds}`;
  }

  const fracVal =
    decimals === 3
      ? String(safeMs % 1000).padStart(3, '0')
      : String(Math.floor((safeMs % 1000) / 10)).padStart(2, '0');

  let base: string;
  if (hours > 0) {
    base = `${hours}:${String(remMinutes).padStart(2, '0')}:${String(remSeconds).padStart(2, '0')}.${fracVal}`;
  } else if (minutes > 0) {
    base = `${minutes}:${String(remSeconds).padStart(2, '0')}.${fracVal}`;
  } else {
    base = `${remSeconds}.${fracVal}`;
  }

  return options?.showPlus ? `${base}+` : base;
}

export function formatSolveTime(solve: Pick<Solve, 'time' | 'penalty'>, decimals: 2 | 3 = 2): string {
  if (solve.penalty === 'DNF') return 'DNF';
  const eff = getEffectiveTime(solve);
  return formatTime(eff, decimals, { showPlus: solve.penalty === '+2' });
}

export function formatDelta(deltaMs: number, decimals: 2 | 3 = 2): string {
  const sign = deltaMs <= 0 ? '-' : '+';
  return `${sign}${formatTime(Math.abs(deltaMs), decimals)}`;
}

/**
 * Parses speedcuber manual time inputs:
 * - "12.34" -> 12340ms
 * - "1234" -> 12340ms (csTimer / Stackmat shorthand: last 2 digits are centiseconds)
 * - "10542" -> 65420ms (1:05.42)
 * - "1:05.42" -> 65420ms
 * - "12.34+" -> 12340ms with '+2' penalty
 * - "dnf" or "12.34 dnf" -> DNF
 */
export function parseManualTime(raw: string): { time: number; penalty: Penalty } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let penalty: Penalty = 'OK';
  let cleaned = trimmed;

  if (/dnf$/i.test(cleaned)) {
    penalty = 'DNF';
    cleaned = cleaned.replace(/dnf$/i, '').trim();
    if (!cleaned) return { time: 0, penalty: 'DNF' };
  } else if (cleaned.endsWith('+')) {
    penalty = '+2';
    cleaned = cleaned.slice(0, -1).trim();
  }

  // Format with colon: mm:ss.xx or hh:mm:ss.xx
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length > 3) return null;
    const secPart = Number.parseFloat(parts[parts.length - 1]);
    if (Number.isNaN(secPart) || secPart < 0) return null;
    let totalSec = secPart;
    if (parts.length === 2) {
      const mins = Number.parseInt(parts[0], 10);
      if (Number.isNaN(mins) || mins < 0) return null;
      totalSec += mins * 60;
    } else if (parts.length === 3) {
      const hrs = Number.parseInt(parts[0], 10);
      const mins = Number.parseInt(parts[1], 10);
      if (Number.isNaN(hrs) || Number.isNaN(mins) || hrs < 0 || mins < 0) return null;
      totalSec += hrs * 3600 + mins * 60;
    }
    return { time: Math.round(totalSec * 1000), penalty };
  }

  // Format with decimal point: ss.xx or ss.xxx
  if (cleaned.includes('.')) {
    const sec = Number.parseFloat(cleaned);
    if (Number.isNaN(sec) || sec < 0) return null;
    return { time: Math.round(sec * 1000), penalty };
  }

  // Pure integer shorthand (like csTimer): e.g. "845" -> 8.45s, "10542" -> 1:05.42
  if (/^\d+$/.test(cleaned)) {
    const num = Number.parseInt(cleaned, 10);
    if (num <= 0) return null;
    if (cleaned.length <= 4) {
      // Centiseconds -> ms
      return { time: num * 10, penalty };
    }
    // mmsscc format
    const cs = num % 100;
    const sec = Math.floor(num / 100) % 100;
    const min = Math.floor(num / 10000);
    const totalMs = (min * 60 + sec) * 1000 + cs * 10;
    return { time: totalMs, penalty };
  }

  return null;
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatSessionSummaryText(
  session: Session,
  ao5: number | null,
  ao12: number | null,
  bestSingle: number | null,
  decimals: 2 | 3 = 2
): string {
  const lines: string[] = [];
  lines.push(`Generated by Kyube Timer on ${new Date().toLocaleDateString()}`);
  lines.push(`Session: ${session.name} (${session.solves.length} solves)`);
  if (bestSingle !== null) lines.push(`Best Single: ${formatTime(bestSingle, decimals)}`);
  if (ao5 !== null) lines.push(`Current Ao5: ${formatTime(ao5, decimals)}`);
  if (ao12 !== null) lines.push(`Current Ao12: ${formatTime(ao12, decimals)}`);
  lines.push('');
  lines.push('Time List:');
  session.solves.forEach((s, idx) => {
    const commentStr = s.comment ? ` [${s.comment}]` : '';
    lines.push(`${idx + 1}. ${formatSolveTime(s, decimals)}   ${s.scramble}${commentStr}`);
  });
  return lines.join('\n');
}
