import type { AlgMasteryRecord, Penalty, PuzzleType, Session, Settings, Solve } from '../types';
import { formatSolveTime } from './format';

const STORAGE_KEYS = {
  SESSIONS: 'kyube_timer_sessions_v1',
  ACTIVE_SESSION: 'kyube_timer_active_session_v1',
  SETTINGS: 'kyube_timer_settings_v1',
  ALG_MASTERY: 'kyube_timer_alg_mastery_v1',
} as const;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'obsidian',
  holdDelay: 300,
  stopCooldown: 350,
  decimals: 2,
  inspectionEnabled: false,
  inspectionVoice: true,
  soundEnabled: true,
  focusMode: true,
  timerUpdateMode: 'live',
  inputMode: 'timer',
  showScramblePreview: true,
  previewMode: '3d',
  colorScheme: 'wca',
  touchpadMode: 'single',
  pbConfetti: true,
  showCrossHint: true,
  sidebarCollapsed: false,
  showQuickStats: true,
  phaseCount: 1,
  phaseLabels: ['Cross', 'F2L', 'OLL', 'PLL'],
  targetTimeMs: null,
  wakeLock: true,
  confirmDelete: false,
  timerScale: 'normal',
};

export function loadAlgMastery(): Record<string, AlgMasteryRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ALG_MASTERY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAlgMastery(map: Record<string, AlgMasteryRecord>) {
  try {
    localStorage.setItem(STORAGE_KEYS.ALG_MASTERY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function freshId(prefix: string, taken: Set<string>): string {
  let id = createId(prefix);
  while (taken.has(id)) id = createId(prefix);
  return id;
}

/**
 * Gives every session and every solve a unique id. The first occurrence of an id
 * keeps it; later duplicates get a fresh id. Returns the same array when nothing
 * needed changing.
 *
 * Duplicate ids come from importing a Kyube backup whose sessions already exist
 * here. The default sessions have fixed ids, so this happens with almost any
 * backup. With duplicate ids, deleting one session deleted every copy of it, and
 * deleting the last pair left no sessions at all, which blanked the app.
 */
export function ensureUniqueIds(sessions: Session[], taken: Set<string> = new Set()): Session[] {
  const solveIds = new Set<string>();
  let changed = false;
  const result = sessions.map((session) => {
    let sessionChanged = false;
    let id = session.id;
    if (!id || taken.has(id)) {
      id = freshId('sess', taken);
      sessionChanged = true;
    }
    taken.add(id);

    const solves = session.solves.map((solve) => {
      if (solve.id && !solveIds.has(solve.id)) {
        solveIds.add(solve.id);
        return solve;
      }
      sessionChanged = true;
      const solveId = freshId('sol', solveIds);
      solveIds.add(solveId);
      return { ...solve, id: solveId };
    });

    if (!sessionChanged) return session;
    changed = true;
    return { ...session, id, solves };
  });
  return changed ? result : sessions;
}

/**
 * Prepares imported sessions for appending to `existing`: any session or solve
 * id that is already in use (or repeated within the import) gets a fresh one.
 */
export function prepareImportedSessions(existing: Session[], imported: Session[]): Session[] {
  return ensureUniqueIds([...existing, ...imported]).slice(existing.length);
}

export function createDefaultSessions(): Session[] {
  const now = Date.now();
  return [
    {
      id: 'sess_333_main',
      name: '3x3 Main',
      puzzle: '333',
      createdAt: now,
      solves: [],
    },
    {
      id: 'sess_222',
      name: '2x2 Practice',
      puzzle: '222',
      createdAt: now + 1,
      solves: [],
    },
    {
      id: 'sess_333_oh',
      name: '3x3 One-Handed',
      puzzle: '333oh',
      createdAt: now + 2,
      solves: [],
    },
  ];
}

export function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (!raw) return createDefaultSessions();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultSessions();
    // Repairs data saved by older versions that allowed duplicate ids on import.
    return ensureUniqueIds(parsed);
  } catch {
    return createDefaultSessions();
  }
}

export function saveSessions(sessions: Session[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
  } catch {
    // quota exceeded or private browsing
  }
}

export function loadActiveSessionId(sessions: Session[]): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
    if (saved && sessions.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore
  }
  return sessions[0]?.id ?? 'sess_333_main';
}

export function saveActiveSessionId(id: string) {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, id);
  } catch {
    // ignore
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      phaseLabels:
        Array.isArray(parsed.phaseLabels) && parsed.phaseLabels.length >= 2
          ? parsed.phaseLabels
          : DEFAULT_SETTINGS.phaseLabels,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function exportBackupJSON(sessions: Session[], settings: Settings): string {
  return JSON.stringify(
    {
      app: 'kyube-timer',
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions,
      settings,
    },
    null,
    2
  );
}

export function exportSessionCSV(session: Session, decimals: 2 | 3 = 2): string {
  const header = 'No.,Time,RawMs,Penalty,Scramble,Date,Comment';
  const rows = session.solves.map((s, idx) => {
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    return [
      idx + 1,
      escape(formatSolveTime(s, decimals)),
      s.time,
      s.penalty,
      escape(s.scramble.replace(/\n/g, ' | ')),
      escape(new Date(s.timestamp).toISOString()),
      escape(s.comment ?? ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function mapCsTimerScrambleType(scrType?: string): PuzzleType {
  if (!scrType) return '333';
  const s = scrType.toLowerCase();
  if (s.includes('222')) return '222';
  if (s.includes('444')) return '444';
  if (s.includes('555')) return '555';
  if (s.includes('666')) return '666';
  if (s.includes('777')) return '777';
  if (s.includes('pyra')) return 'pyram';
  if (s.includes('mgm') || s.includes('minx')) return 'minx';
  if (s.includes('skb') || s.includes('skewb')) return 'skewb';
  if (s.includes('sq1') || s.includes('sqrs')) return 'sq1';
  if (s.includes('clk') || s.includes('clkwca')) return 'clock';
  if (s.includes('333oh')) return '333oh';
  if (s.includes('333ni') || s.includes('bld')) return '333bld';
  return '333';
}

/**
 * Import either a Kyube Timer JSON backup OR a csTimer JSON export!
 */
export function parseImportedJSON(raw: string): {
  sessions: Session[];
  settings?: Partial<Settings>;
  source: 'kyube' | 'cstimer';
} | null {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;

    // 1. Native Kyube Timer backup
    if (data.app === 'kyube-timer' && Array.isArray(data.sessions)) {
      const validSessions: Session[] = data.sessions
        .filter((s: unknown) => s && typeof s === 'object' && Array.isArray((s as Session).solves))
        .map((s: Session) => ({
          id: s.id || createId('sess'),
          name: s.name || 'Imported Session',
          puzzle: s.puzzle || '333',
          createdAt: s.createdAt || Date.now(),
          solves: s.solves.map((sol: Solve) => ({
            id: sol.id || createId('sol'),
            time: Number(sol.time) || 0,
            penalty: sol.penalty === '+2' || sol.penalty === 'DNF' ? sol.penalty : 'OK',
            scramble: String(sol.scramble || ''),
            puzzle: sol.puzzle || s.puzzle || '333',
            timestamp: Number(sol.timestamp) || Date.now(),
            comment: sol.comment || undefined,
            splits: Array.isArray(sol.splits) ? sol.splits : undefined,
          })),
        }));
      if (validSessions.length > 0) {
        return { sessions: validSessions, settings: data.settings, source: 'kyube' };
      }
    }

    // 2. csTimer export format: { session1: [[[penalty, time], scramble, comment, timestamp], ...], properties: { sessionData: "..." } }
    const sessionKeys = Object.keys(data).filter((k) => /^session\d+$/.test(k));
    if (sessionKeys.length > 0) {
      let metaMap: Record<string, { name?: string; opt?: { scrType?: string } }> = {};
      try {
        if (data.properties?.sessionData) {
          metaMap =
            typeof data.properties.sessionData === 'string'
              ? JSON.parse(data.properties.sessionData)
              : data.properties.sessionData;
        }
      } catch {
        // ignore metadata parse error
      }

      const imported: Session[] = [];
      for (const key of sessionKeys) {
        const idx = key.replace('session', '');
        const rawList = data[key];
        if (!Array.isArray(rawList) || rawList.length === 0) continue;

        const meta = metaMap[idx];
        const puzzle = mapCsTimerScrambleType(meta?.opt?.scrType);
        const name = meta?.name ? String(meta.name) : `csTimer Session ${idx}`;

        const solves: Solve[] = [];
        for (const entry of rawList) {
          if (!Array.isArray(entry) || !Array.isArray(entry[0])) continue;
          const [penCode, rawTime] = entry[0];
          const penalty: Penalty = penCode === -1 ? 'DNF' : penCode === 2000 ? '+2' : 'OK';
          const scramble = typeof entry[1] === 'string' ? entry[1] : '';
          const comment = typeof entry[2] === 'string' && entry[2].trim() ? entry[2].trim() : undefined;
          const tsSec = Number(entry[3]);
          const timestamp = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();

          solves.push({
            id: createId('sol'),
            time: Math.max(0, Math.round(Number(rawTime) || 0)),
            penalty,
            scramble,
            puzzle,
            timestamp,
            comment,
          });
        }

        if (solves.length > 0) {
          imported.push({
            id: createId('sess'),
            name,
            puzzle,
            createdAt: Date.now(),
            solves,
          });
        }
      }

      if (imported.length > 0) {
        return { sessions: imported, source: 'cstimer' };
      }
    }

    return null;
  } catch {
    return null;
  }
}
