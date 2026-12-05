import { describe, expect, test } from 'bun:test';
import type { Session, Solve } from '../../types';
import { ensureUniqueIds, parseImportedJSON, prepareImportedSessions } from '../storage';

const solve = (id: string, time = 10000): Solve => ({
  id,
  time,
  penalty: 'OK',
  scramble: "R U R'",
  puzzle: '333',
  timestamp: 1_700_000_000_000,
});

const session = (id: string, solveIds: string[] = []): Session => ({
  id,
  name: id,
  puzzle: '333',
  createdAt: 1,
  solves: solveIds.map((s) => solve(s)),
});

const allIds = (sessions: Session[]) => ({
  sessions: sessions.map((s) => s.id),
  solves: sessions.flatMap((s) => s.solves.map((x) => x.id)),
});

describe('session id uniqueness (import → delete blank screen regression)', () => {
  test('importing a backup of the default sessions does not duplicate ids', () => {
    // Fresh install defaults use fixed ids; any Kyube backup contains them too.
    const existing = [session('sess_333_main', ['sol_a']), session('sess_222'), session('sess_333_oh')];
    const backup = JSON.stringify({
      app: 'kyube-timer',
      sessions: [session('sess_333_main', ['sol_a', 'sol_b']), session('sess_222')],
    });
    const parsed = parseImportedJSON(backup)!;
    const imported = prepareImportedSessions(existing, parsed.sessions);
    const merged = [...existing, ...imported];

    const ids = allIds(merged);
    expect(new Set(ids.sessions).size).toBe(ids.sessions.length);
    expect(new Set(ids.solves).size).toBe(ids.solves.length);
    // Existing data keeps its ids; only the imported copies are renamed.
    expect(merged.slice(0, 3).map((s) => s.id)).toEqual(['sess_333_main', 'sess_222', 'sess_333_oh']);
    expect(existing[0].solves[0].id).toBe('sol_a');
    // Solves and names survive the renaming.
    expect(imported[0].name).toBe('sess_333_main');
    expect(imported[0].solves.map((s) => s.time)).toEqual([10000, 10000]);
  });

  test('deleting by id after an import removes only that session', () => {
    const existing = [session('sess_333_oh')];
    const imported = prepareImportedSessions(existing, [session('sess_333_oh')]);
    const merged = [...existing, ...imported];
    const afterDelete = merged.filter((s) => s.id !== imported[0].id);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe('sess_333_oh');
  });

  test('importing the same backup twice keeps every id unique', () => {
    const backup = [session('sess_x', ['s1', 's2'])];
    const once = [...[session('sess_333_main')], ...prepareImportedSessions([session('sess_333_main')], backup)];
    const twice = [...once, ...prepareImportedSessions(once, backup)];
    const ids = allIds(twice);
    expect(new Set(ids.sessions).size).toBe(3);
    expect(new Set(ids.solves).size).toBe(4);
  });

  test('repairs already-corrupted saved data and keeps the first occurrence', () => {
    const corrupted = [session('dup', ['s1']), session('dup', ['s1', 's2']), session('ok')];
    const repaired = ensureUniqueIds(corrupted);
    const ids = allIds(repaired);
    expect(repaired[0]).toBe(corrupted[0]);
    expect(repaired[2]).toBe(corrupted[2]);
    expect(new Set(ids.sessions).size).toBe(3);
    expect(new Set(ids.solves).size).toBe(3);
    expect(repaired[1].solves.map((s) => s.id)).toContain('s2');
  });

  test('returns the same array when ids are already unique', () => {
    const clean = [session('a', ['1']), session('b', ['2'])];
    expect(ensureUniqueIds(clean)).toBe(clean);
  });
});
