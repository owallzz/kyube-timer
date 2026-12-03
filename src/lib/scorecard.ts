// Generates crisp, high-DPI dark-studio PNG Scorecards for sharing PBs, Ao5/Ao12, or WCA Comp Rounds

export interface ScorecardData {
  badge: string;
  headline: string;
  subtitle: string;
  sessionName: string;
  puzzleName: string;
  dateLabel: string;
  accentHex?: string;
  metrics: { label: string; value: string }[];
  solvesList?: { index: number; time: string; trimmed?: boolean; scramble?: string }[];
  footerNote?: string;
}

export function renderScorecardToDataURL(data: ScorecardData): string {
  const width = 1080;
  const hasList = (data.solvesList?.length ?? 0) > 0;
  const height = hasList ? 720 : 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const accent = data.accentHex ?? '#8b5cf6';

  // Background deep gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#0f131f');
  bgGrad.addColorStop(0.55, '#0b0d14');
  bgGrad.addColorStop(1, '#08090e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle accent glow top-right
  const glow = ctx.createRadialGradient(width * 0.85, 90, 10, width * 0.85, 90, 420);
  glow.addColorStop(0, `${accent}36`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 2;
  roundRect(ctx, 24, 24, width - 48, height - 48, 28);
  ctx.stroke();

  // Top Header: Brand + Date
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.fillText('Kyube', 64, 82);
  const kyubeW = ctx.measureText('Kyube').width;
  ctx.fillStyle = accent;
  ctx.fillText('Timer', 64 + kyubeW, 82);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${data.puzzleName}  •  ${data.dateLabel}`, width - 64, 82);
  ctx.textAlign = 'left';

  // Badge pill
  ctx.font = '700 15px Inter, system-ui, sans-serif';
  const badgeText = data.badge.toUpperCase();
  const badgeW = ctx.measureText(badgeText).width + 32;
  ctx.fillStyle = `${accent}26`;
  roundRect(ctx, 64, 122, badgeW, 34, 17);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillText(badgeText, 80, 144);

  // Giant Headline Time
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 116px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(data.headline, 60, 272);

  // Subtitle
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText(data.subtitle, 64, 314);

  // Metrics strip
  const metricCount = Math.min(4, data.metrics.length);
  if (metricCount > 0) {
    const gap = 18;
    const boxW = (width - 128 - gap * (metricCount - 1)) / metricCount;
    const boxY = 352;
    const boxH = 104;

    data.metrics.slice(0, 4).forEach((m, i) => {
      const x = 64 + i * (boxW + gap);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      roundRect(ctx, x, boxY, boxW, boxH, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, boxY, boxW, boxH, 18);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '700 14px Inter, system-ui, sans-serif';
      ctx.fillText(m.label.toUpperCase(), x + 22, boxY + 34);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 32px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(m.value, x + 22, boxY + 78);
    });
  }

  // Optional solve list (e.g. Ao5 / Comp Round)
  if (hasList && data.solvesList) {
    const listY = 486;
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    roundRect(ctx, 64, listY, width - 128, 152, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 64, listY, width - 128, 152, 18);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.fillText('SOLVE BREAKDOWN', 88, listY + 30);

    const items = data.solvesList.slice(0, 5);
    const colW = (width - 176) / items.length;
    items.forEach((item, i) => {
      const x = 88 + i * colW;
      ctx.fillStyle = '#64748b';
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.fillText(`Solve ${item.index}`, x, listY + 68);

      ctx.fillStyle = item.trimmed ? '#94a3b8' : '#f8fafc';
      ctx.font = `${item.trimmed ? '500' : '700'} 30px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillText(item.trimmed ? `(${item.time})` : item.time, x, listY + 112);
    });
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    data.footerNote ?? `Session: ${data.sessionName}  •  Generated offline with Kyube Timer`,
    64,
    height - 46
  );

  return canvas.toDataURL('image/png');
}

export function downloadScorecardPNG(filename: string, data: ScorecardData) {
  const url = renderScorecardToDataURL(data);
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
