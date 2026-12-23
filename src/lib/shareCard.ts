// Pure Canvas PNG Share Card generator (Bento Glass style, zero external deps)

export interface ShareCardPayload {
  title: string;
  badge: string;
  headline: string;
  subtitle?: string;
  scramble?: string;
  playerName: string;
  stats: Array<{ label: string; value: string }>;
  trendMs?: number[];
}

function drawRoundedRect(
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

export async function renderShareCardBlob(payload: ShareCardPayload): Promise<Blob> {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể khởi tạo Canvas.');

  // Soft Bento Glass mesh background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#eef2ff');
  bgGrad.addColorStop(0.5, '#e0f2fe');
  bgGrad.addColorStop(1, '#ecfdf5');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Decorative glowing blobs
  const blobs = [
    { x: 180, y: 120, r: 260, color: 'rgba(99, 102, 241, 0.24)' },
    { x: 1020, y: 110, r: 240, color: 'rgba(14, 165, 233, 0.22)' },
    { x: 760, y: 540, r: 260, color: 'rgba(16, 185, 129, 0.20)' },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.r);
    g.addColorStop(0, b.color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Main Frosted Glass Card
  ctx.save();
  ctx.shadowColor = 'rgba(30, 41, 59, 0.12)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  drawRoundedRect(ctx, 56, 48, W - 112, H - 96, 34);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();
  ctx.restore();

  // Brand top-left
  const bx = 96;
  const by = 88;
  drawRoundedRect(ctx, bx, by, 44, 44, 12);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  const miniColors = ['#ef4444', '#3b82f6', '#facc15', '#22c55e'];
  miniColors.forEach((c, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    drawRoundedRect(ctx, bx + 9 + col * 14, by + 9 + row * 14, 11, 11, 3);
    ctx.fillStyle = c;
    ctx.fill();
  });

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 24px Inter, system-ui, sans-serif';
  ctx.fillText('RUBIKTRAINER', bx + 58, by + 23);
  ctx.fillStyle = '#64748b';
  ctx.font = '700 14px Inter, system-ui, sans-serif';
  ctx.fillText(payload.title, bx + 58, by + 44);

  // Badge top-right
  ctx.font = '800 16px Inter, system-ui, sans-serif';
  const badgeText = payload.badge.toUpperCase();
  const badgeW = ctx.measureText(badgeText).width + 36;
  drawRoundedRect(ctx, W - 96 - badgeW, by + 4, badgeW, 38, 19);
  ctx.fillStyle = '#4f46e5';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(badgeText, W - 96 - badgeW + 18, by + 29);

  // Big Headline Time
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 124px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(payload.headline, 96, 290);

  if (payload.subtitle) {
    ctx.fillStyle = '#4f46e5';
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.fillText(payload.subtitle, 98, 332);
  }

  // Optional Mini Trend Sparkline on the right
  if (payload.trendMs && payload.trendMs.length >= 2) {
    const sx = 760;
    const sy = 175;
    const sw = 340;
    const sh = 145;
    drawRoundedRect(ctx, sx, sy, sw, sh, 20);
    ctx.fillStyle = 'rgba(238, 242, 255, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.20)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '800 13px Inter, system-ui, sans-serif';
    ctx.fillText('XU HƯỚNG GẦN NHẤT', sx + 18, sy + 26);

    const pts = payload.trendMs.slice(-15);
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const range = Math.max(100, max - min);
    ctx.beginPath();
    pts.forEach((v, idx) => {
      const px = sx + 22 + (idx / Math.max(1, pts.length - 1)) * (sw - 44);
      const py = sy + sh - 22 - ((v - min) / range) * (sh - 66);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Stats Pills Row
  const statCount = Math.min(4, payload.stats.length);
  const gap = 16;
  const totalW = W - 192;
  const cardW = (totalW - gap * (statCount - 1)) / Math.max(1, statCount);
  payload.stats.slice(0, 4).forEach((st, idx) => {
    const cx = 96 + idx * (cardW + gap);
    const cy = 368;
    drawRoundedRect(ctx, cx, cy, cardW, 92, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '800 13px Inter, system-ui, sans-serif';
    ctx.fillText(st.label.toUpperCase(), cx + 20, cy + 32);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 30px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(st.value, cx + 20, cy + 72);
  });

  // Scramble + Footer
  if (payload.scramble) {
    drawRoundedRect(ctx, 96, 480, totalW, 54, 16);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`Scramble: ${payload.scramble}`, 116, 514);
  }

  ctx.fillStyle = '#475569';
  ctx.font = '700 15px Inter, system-ui, sans-serif';
  const dateStr = new Date().toLocaleDateString('vi-VN');
  ctx.fillText(`Cuber: ${payload.playerName}  •  ${dateStr}`, 96, 564);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Không thể xuất ảnh PNG.'));
    }, 'image/png');
  });
}

export async function downloadShareCard(payload: ShareCardPayload, filename: string) {
  const blob = await renderShareCardBlob(payload);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyShareCardToClipboard(payload: ShareCardPayload): Promise<boolean> {
  const blob = await renderShareCardBlob(payload);
  if (navigator.clipboard && 'ClipboardItem' in window) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
