#!/usr/bin/env bun
/**
 * Puts platform-grouped download links at the top of a GitHub Release's notes.
 *
 *   bun scripts/release-notes.ts <tag> [--repo owner/name] [--dry-run]
 *
 * Works on draft releases too. Links use the final
 * `/releases/download/<tag>/<asset>` form, so they work as soon as the release is
 * published (a draft's own asset URLs point at a temporary "untagged-…" tag).
 * Running it again replaces the block between the markers. Needs the `gh` CLI
 * to be signed in, or GH_TOKEN to be set (as in GitHub Actions).
 */

const START = '<!-- downloads:start -->';
const END = '<!-- downloads:end -->';

interface Asset {
  name: string;
  size: number;
}
interface Release {
  id: number;
  tag_name: string;
  body: string | null;
  draft: boolean;
  assets: Asset[];
}

interface Kind {
  test: (name: string) => boolean;
  label: string;
}
interface Platform {
  title: string;
  kinds: Kind[];
}

// Order here is the order shown in the notes (recommended download first).
const PLATFORMS: Platform[] = [
  {
    title: '🍎 macOS',
    kinds: [
      { test: (n) => n.endsWith('.dmg'), label: 'Disk image (.dmg), Apple Silicon + Intel' },
      { test: (n) => n.endsWith('.app.tar.gz'), label: 'App bundle archive (.app.tar.gz)' },
    ],
  },
  {
    title: '🪟 Windows',
    kinds: [
      { test: (n) => /-setup\.exe$/i.test(n), label: 'Installer (.exe), x64' },
      { test: (n) => n.endsWith('.msi'), label: 'MSI package (.msi), x64' },
    ],
  },
  {
    title: '🐧 Linux',
    kinds: [
      { test: (n) => n.endsWith('.AppImage'), label: 'AppImage (.AppImage), x64' },
      { test: (n) => n.endsWith('.deb'), label: 'Debian / Ubuntu (.deb), x64' },
      { test: (n) => n.endsWith('.rpm'), label: 'Fedora / RHEL (.rpm), x64' },
    ],
  },
];

function parseArgs(argv: string[]) {
  const args = { tag: '', repo: process.env.GITHUB_REPOSITORY ?? '', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--repo') args.repo = argv[++i] ?? '';
    else if (a === '--dry-run') args.dryRun = true;
    else if (!args.tag) args.tag = a;
  }
  if (!args.tag) {
    console.error('usage: bun scripts/release-notes.ts <tag> [--repo owner/name] [--dry-run]');
    process.exit(2);
  }
  return args;
}

async function gh(args: string[], input?: string): Promise<string> {
  const proc = Bun.spawn(['gh', ...args], {
    stdin: input === undefined ? 'ignore' : new TextEncoder().encode(input),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`gh ${args.join(' ')} failed (${code}): ${err.trim()}`);
  return out;
}

async function findRelease(repo: string, tag: string): Promise<Release> {
  // The by-tag endpoint skips drafts, so search the list (it includes drafts when
  // authenticated). A draft may report its tag as "untagged-…", so fall back to
  // a draft whose name ends with the tag (the workflow names releases "Kyube Timer <tag>").
  const t = JSON.stringify(tag);
  const out = await gh([
    'api',
    '--paginate',
    `repos/${repo}/releases?per_page=100`,
    '--jq',
    `.[] | select(.tag_name == ${t} or (.draft and ((.name // "") | endswith(" " + ${t}))))`,
  ]);
  const first = out.trim().split('\n')[0];
  if (!first) throw new Error(`No release with tag ${tag} in ${repo}`);
  return JSON.parse(first) as Release;
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function buildDownloadsBlock(repo: string, tag: string, assets: Asset[]): string {
  const base = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/`;
  const files = assets.filter((a) => !a.name.endsWith('.sig') && a.name !== 'latest.json');
  const used = new Set<string>();
  const lines: string[] = [START, '## Downloads', ''];

  for (const platform of PLATFORMS) {
    const rows: string[] = [];
    for (const kind of platform.kinds) {
      for (const a of files.filter((f) => kind.test(f.name))) {
        used.add(a.name);
        rows.push(`- [${kind.label}](${base}${encodeURIComponent(a.name)}) · ${formatSize(a.size)}`);
      }
    }
    if (rows.length) lines.push(`### ${platform.title}`, ...rows, '');
  }

  const other = files.filter((f) => !used.has(f.name));
  if (other.length) {
    lines.push('### Other files');
    for (const a of other) lines.push(`- [${a.name}](${base}${encodeURIComponent(a.name)}) · ${formatSize(a.size)}`);
    lines.push('');
  }

  lines.push(END);
  return lines.join('\n');
}

export function mergeBody(existing: string, block: string): string {
  const s = existing.indexOf(START);
  const e = existing.indexOf(END);
  if (s !== -1 && e > s) {
    return (existing.slice(0, s) + block + existing.slice(e + END.length)).trim() + '\n';
  }
  return `${block}\n\n${existing.trim()}\n`;
}

if (import.meta.main) {
  const { tag, repo, dryRun } = parseArgs(process.argv.slice(2));
  if (!repo) {
    console.error('Pass --repo owner/name (or set GITHUB_REPOSITORY).');
    process.exit(2);
  }
  const rel = await findRelease(repo, tag);
  if (!rel.assets.length) throw new Error(`Release ${tag} has no assets yet`);
  const body = mergeBody(rel.body ?? '', buildDownloadsBlock(repo, tag, rel.assets));
  if (dryRun) {
    console.log(body);
  } else {
    await gh(
      ['api', '-X', 'PATCH', `repos/${repo}/releases/${rel.id}`, '--input', '-'],
      JSON.stringify({ body })
    );
    console.log(`Updated notes of ${rel.draft ? 'draft ' : ''}release ${tag} (${rel.assets.length} assets).`);
  }
}
