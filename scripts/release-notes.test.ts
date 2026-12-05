import { describe, expect, test } from 'bun:test';
import { buildDownloadsBlock, mergeBody } from './release-notes';

const assets = [
  { name: 'Kyube.Timer_1.0.0_universal.dmg', size: 6_000_000 },
  { name: 'Kyube.Timer_universal.app.tar.gz', size: 5_000_000 },
  { name: 'Kyube.Timer_1.0.0_x64-setup.exe', size: 1_700_000 },
  { name: 'Kyube.Timer_1.0.0_x64_en-US.msi', size: 2_200_000 },
  { name: 'Kyube.Timer_1.0.0_amd64.AppImage', size: 80_000_000 },
  { name: 'Kyube.Timer_1.0.0_amd64.deb', size: 3_000_000 },
  { name: 'Kyube.Timer-1.0.0-1.x86_64.rpm', size: 3_000_000 },
  { name: 'Kyube.Timer_1.0.0_amd64.AppImage.sig', size: 400 },
];

describe('release notes downloads block', () => {
  const block = buildDownloadsBlock('owner/repo', 'v1.0.0-rc.1', assets);

  test('groups assets by platform in a fixed order', () => {
    const mac = block.indexOf('### 🍎 macOS');
    const win = block.indexOf('### 🪟 Windows');
    const linux = block.indexOf('### 🐧 Linux');
    expect(mac).toBeGreaterThan(-1);
    expect(win).toBeGreaterThan(mac);
    expect(linux).toBeGreaterThan(win);
    expect(block.indexOf('.dmg')).toBeLessThan(win);
    expect(block.indexOf('setup.exe')).toBeLessThan(linux);
    expect(block.indexOf('.rpm')).toBeGreaterThan(linux);
  });

  test('links use the final tag download URL and skip signatures', () => {
    expect(block).toContain(
      'https://github.com/owner/repo/releases/download/v1.0.0-rc.1/Kyube.Timer_1.0.0_x64-setup.exe'
    );
    expect(block).not.toContain('.sig');
    expect(block).not.toContain('Other files');
  });

  test('prepends once and replaces on re-run', () => {
    const first = mergeBody('Release body', block);
    expect(first.startsWith('<!-- downloads:start -->')).toBe(true);
    expect(first).toContain('Release body');
    const again = mergeBody(first, buildDownloadsBlock('owner/repo', 'v1.0.0-rc.1', assets.slice(0, 1)));
    expect(again.match(/downloads:start/g)?.length).toBe(1);
    expect(again).not.toContain('.msi');
    expect(again).toContain('Release body');
  });
});
