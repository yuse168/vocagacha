// 結果カードを PNG にする。サムネイルは入れない（YouTube の画像を加工・再配布しないため）。
import { formatViews, rank } from './rarity.js';

const INK = '#1E1F24';
const PAPER = '#F2EEE4';
const RED = '#E0412F';
const COLORS = { N: '#8A8780', R: '#2F6FB5', SR: '#2E8B57', SSR: '#C9971A', UR: '#B23A8C' };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, max, size, weight, family) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= max) break;
    s -= 2;
  } while (s > Math.round(size * 0.8));
  if (ctx.measureText(text).width > max) {
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  }
  return text;
}

const HEAD = '"Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
const BODY = '"Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic UI", sans-serif';
const NUM = 'Manrope, "Zen Kaku Gothic New", sans-serif';

export async function drawResult(list, { asOf, siteName, sample = false }) {
  try {
    await document.fonts.ready;
  } catch {}
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // 上の帯
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, 140);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 140, W, 16);
  ctx.fillStyle = PAPER;
  ctx.font = `400 64px ${HEAD}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(siteName, 64, 72);

  const best = list.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a));

  if (list.length === 1) {
    const s = best;
    const col = COLORS[s.rarity];
    // ジャケット枠
    ctx.lineWidth = 8;
    ctx.strokeStyle = INK;
    rr(ctx, 96, 236, W - 192, 900, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.stroke();
    // 帯
    ctx.fillStyle = col;
    ctx.fillRect(100, 300, W - 200, 180);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `400 120px ${HEAD}`;
    ctx.fillText(s.rarity, 148, 392);
    ctx.textAlign = 'right';
    ctx.font = `800 72px ${NUM}`;
    ctx.fillText(formatViews(s.views), W - 148, 392);
    ctx.textAlign = 'left';
    // 曲名・P
    ctx.fillStyle = INK;
    ctx.fillText(fitText(ctx, s.title, W - 296, 96, 400, HEAD), 148, 640);
    ctx.font = `500 56px ${BODY}`;
    ctx.fillText(fitText(ctx, s.producer, W - 296, 56, 500, BODY), 148, 760);
    ctx.fillStyle = '#5C5A55';
    ctx.font = `500 36px ${BODY}`;
    ctx.fillText(`YouTube 再生数・${asOf}時点${sample ? '（推定を含む見本）' : ''}`, 148, 1040);
    // 円盤
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W - 240, 920, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - 240, 920, 18, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  } else {
    ctx.fillStyle = INK;
    ctx.font = `400 64px ${HEAD}`;
    ctx.fillText('10連の結果', 64, 236);
    const rowH = 92;
    list
      .map((s, i) => ({ s, i }))
      .sort((a, b) => rank(b.s.rarity) - rank(a.s.rarity) || b.s.views - a.s.views)
      .forEach(({ s }, n) => {
        const y = 300 + n * rowH;
        ctx.fillStyle = COLORS[s.rarity];
        rr(ctx, 64, y, 150, 68, 12);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = `400 40px ${HEAD}`;
        ctx.fillText(s.rarity, 139, y + 36);
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        ctx.fillText(fitText(ctx, `${s.title} / ${s.producer}`, 580, 38, 700, BODY), 240, y + 36);
        ctx.textAlign = 'right';
        ctx.font = `800 36px ${NUM}`;
        ctx.fillText(formatViews(s.views), W - 64, y + 36);
        ctx.textAlign = 'left';
      });
    ctx.fillStyle = '#5C5A55';
    ctx.font = `500 32px ${BODY}`;
    ctx.fillText(`YouTube 再生数・${asOf}時点${sample ? '（推定を含む見本）' : ''}`, 64, 1250);
  }

  ctx.fillStyle = '#5C5A55';
  ctx.font = `500 26px ${BODY}`;
  ctx.fillText('非公式ファンサイト。曲・MV の権利は各作者・権利者にあります。', 64, 1306);
  return c;
}

export async function saveResultImage(list, opts) {
  const canvas = await drawResult(list, opts);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) return;
  const file = new File([blob], 'vocaloid-gacha.png', { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vocaloid-gacha.png';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
