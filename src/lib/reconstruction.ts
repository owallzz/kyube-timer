// SpeedCubeDB / alg.cubing.net compatible 3x3 Solve Reconstruction Parser & Telemetry Engine

export interface ReconStep {
  moves: string[];
  comment: string;
  /** Half-Turn Metric move count (excluding rotations x/y/z) */
  htm: number;
  /** Execution Turn Metric (including rotations) */
  etm: number;
}

export interface ParsedReconstruction {
  steps: ReconStep[];
  allMoves: string[];
  totalHTM: number;
  totalETM: number;
  tps: number | null;
  etps: number | null;
}

const ROTATION_RE = /^[xyz][2']?$/;
const VALID_MOVE_RE = /^(\d*[UDRLFBudrlfb]w?|[MESmes]|[xyz])[2']?$/;

export function parseReconstruction(raw: string, solveTimeMs?: number): ParsedReconstruction {
  const lines = raw.split(/\r?\n/);
  const steps: ReconStep[] = [];
  const allMoves: string[] = [];
  let totalHTM = 0;
  let totalETM = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const commentIdx = trimmed.indexOf('//');
    const movePart = commentIdx >= 0 ? trimmed.slice(0, commentIdx).trim() : trimmed;
    const comment = commentIdx >= 0 ? trimmed.slice(commentIdx + 2).trim() : '';

    const tokens = movePart
      .replace(/[()]/g, ' ')
      .split(/\s+/)
      .filter((t) => VALID_MOVE_RE.test(t));

    if (tokens.length === 0 && !comment) continue;

    let htm = 0;
    let etm = 0;
    for (const tok of tokens) {
      allMoves.push(tok);
      etm += 1;
      if (!ROTATION_RE.test(tok)) {
        htm += 1;
      }
    }

    totalHTM += htm;
    totalETM += etm;
    steps.push({ moves: tokens, comment, htm, etm });
  }

  const seconds = solveTimeMs && solveTimeMs > 0 ? solveTimeMs / 1000 : 0;
  const tps = seconds > 0 && totalHTM > 0 ? Number((totalHTM / seconds).toFixed(2)) : null;
  const etps = seconds > 0 && totalETM > 0 ? Number((totalETM / seconds).toFixed(2)) : null;

  return {
    steps,
    allMoves,
    totalHTM,
    totalETM,
    tps,
    etps,
  };
}

export function formatReconstructionShareText(opts: {
  timeStr: string;
  puzzleName: string;
  scramble: string;
  reconstruction: string;
  parsed: ParsedReconstruction;
}): string {
  const lines = [
    `**${opts.timeStr}** (${opts.puzzleName}) — Reconstructed in Kyube Timer`,
    `Scramble: \`${opts.scramble}\``,
    '',
    '```',
    ...opts.parsed.steps.map((s) => {
      const mStr = s.moves.join(' ');
      return s.comment ? `${mStr.padEnd(26)} // ${s.comment}` : mStr;
    }),
    '```',
    `Moves: **${opts.parsed.totalHTM} HTM**${opts.parsed.tps ? ` • **${opts.parsed.tps} TPS**` : ''}`,
  ];
  return lines.join('\n');
}
