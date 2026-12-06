// 結果・プロフィールを PNG にする。サムネイルは入れない（YouTube の画像を加工・再配布しないため）。
import { formatViews, rank } from './rarity.js';

const INK = '#1E1F24';
const PAPER = '#F2EEE4';
const RED = '#D03A27';
const SUB = '#5C5A55';
const COLORS = { N: '#7D7A73', R: '#2F6FB5', HR: '#6F4FB0', SR: '#2B8452', SSR: '#B8860B', UR: '#C22D4F', LR: '#B23A8C', GOD: '#1E1F24' };
const HEAD = '"Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
const BODY = '"Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic UI", sans-serif';
const NUM = 'Manrope, "Zen Kaku Gothic New", sans-serif';
const W = 1080;
const H = 1350;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, text, max, size, weight, family) {
  let s = size;
  const min = Math.round(size * 0.8);
  do {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= max) return text;
    s -= 2;
  } while (s > min);
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

function holoFill(ctx, x, y, w) {
  const g = ctx.createLinearGradient(x, y, x + w, y);
  ['#d9467a', '#e48a2c', '#3c9a5f', '#2f78c4', '#8b4bc7'].forEach((c, i) => g.addColorStop(i / 4, c));
  return g;
}
const tierFill = (ctx, k, x, y, w) => (k === 'LR' ? holoFill(ctx, x, y, w) : COLORS[k]);

async function base(siteName) {
  try {
    await document.fonts.ready;
  } catch {}
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, 140);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 140, W, 16);
  ctx.fillStyle = PAPER;
  ctx.font = `400 64px ${HEAD}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(siteName, 64, 72);
  return { c, ctx };
}

function footer(ctx, { asOf, sample, owned, total, title }) {
  // 図鑑のコンプ率
  const y = 1150;
  ctx.fillStyle = INK;
  ctx.font = `700 34px ${BODY}`;
  ctx.fillText(`図鑑 ${owned} / ${total}`, 64, y);
  ctx.textAlign = 'right';
  ctx.font = `800 40px ${NUM}`;
  ctx.fillText(`${Math.floor((owned / total) * 100)}%`, W - 64, y);
  ctx.textAlign = 'left';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  rr(ctx, 64, y + 32, W - 128, 26, 13);
  ctx.stroke();
  ctx.fillStyle = RED;
  rr(ctx, 68, y + 36, Math.max(18, (W - 136) * (owned / total)), 18, 9);
  ctx.fill();
  if (title) {
    ctx.fillStyle = SUB;
    ctx.font = `700 28px ${BODY}`;
    ctx.fillText(`称号「${title}」`, 64, y - 52);
  }
  ctx.fillStyle = SUB;
  ctx.font = `500 26px ${BODY}`;
  ctx.fillText(`YouTube 再生数・${asOf}時点${sample ? '（推定を含む見本）' : ''}`, 64, 1268);
  ctx.fillText('非公式ファンサイト。曲・MV の権利は各作者・権利者にあります。', 64, 1310);
}

function bigCard(ctx, s, top = 236, height = 760) {
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  rr(ctx, 96, top, W - 192, height, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = tierFill(ctx, s.rarity, 100, 0, W - 200);
  ctx.fillRect(100, top + 64, W - 200, 170);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `400 116px ${HEAD}`;
  ctx.fillText(s.rarity, 148, top + 152);
  ctx.textAlign = 'right';
  ctx.font = `800 70px ${NUM}`;
  ctx.fillText(formatViews(s.views), W - 148, top + 152);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, s.title, W - 296, 92, 400, HEAD), 148, top + 380);
  ctx.fillText(fit(ctx, s.producer, W - 296, 54, 500, BODY), 148, top + 490);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(W - 240, top + height - 150, 90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W - 240, top + height - 150, 18, 0, Math.PI * 2);
  ctx.fillStyle = tierFill(ctx, s.rarity, W - 260, 0, 40);
  ctx.fill();
}

export async function drawResult(list, opts) {
  const { c, ctx } = await base(opts.siteName);
  const best = list.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a));
  if (list.length === 1) {
    bigCard(ctx, best);
  } else {
    ctx.fillStyle = INK;
    ctx.font = `400 60px ${HEAD}`;
    ctx.fillText('10連の結果', 64, 226);
    // 合計再生回数（競えるように大きく）
    const sum = list.reduce((a, s) => a + s.views, 0);
    const oku = Math.floor(sum / 1e8);
    const man = Math.floor((sum % 1e8) / 1e4);
    const total = oku ? `${oku}億${man ? man.toLocaleString('ja-JP') + '万' : ''}回` : `${man.toLocaleString('ja-JP')}万回`;
    ctx.textAlign = 'right';
    ctx.fillStyle = RED;
    ctx.font = `700 26px ${BODY}`;
    ctx.fillText(sum >= (opts.tenBest || 0) ? '合計再生回数（自己ベスト）' : '合計再生回数', W - 64, 196);
    ctx.fillStyle = INK;
    ctx.font = `800 54px ${NUM}`;
    ctx.fillText(total, W - 64, 244);
    ctx.textAlign = 'left';
    list
      .slice()
      .sort((a, b) => rank(b.rarity) - rank(a.rarity) || b.views - a.views)
      .forEach((s, n) => {
        const y = 292 + n * 78;
        ctx.fillStyle = tierFill(ctx, s.rarity, 64, 0, 150);
        rr(ctx, 64, y, 150, 60, 12);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = `400 36px ${HEAD}`;
        ctx.fillText(s.rarity, 139, y + 32);
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        ctx.fillText(fit(ctx, `${s.title} / ${s.producer}`, 590, 36, 700, BODY), 236, y + 32);
        ctx.textAlign = 'right';
        ctx.font = `800 34px ${NUM}`;
        ctx.fillText(formatViews(s.views), W - 64, y + 32);
        ctx.textAlign = 'left';
      });
  }
  footer(ctx, opts);
  return c;
}

export async function drawProfile(p, opts) {
  const { c, ctx } = await base(opts.siteName);
  ctx.fillStyle = INK;
  ctx.font = `400 52px ${HEAD}`;
  ctx.fillText(p.fav ? '推しカード' : 'プロフィール', 64, 222);
  if (p.fav) bigCard(ctx, p.fav, 268, 700);
  else {
    ctx.font = `700 40px ${BODY}`;
    ctx.fillText(`引いた枚数 ${p.pulls}`, 64, 420);
  }
  ctx.fillStyle = SUB;
  ctx.font = `700 30px ${BODY}`;
  ctx.fillText(`引いた枚数 ${p.pulls}・連続 ${p.streak} 日`, 64, 1040);
  footer(ctx, opts);
  return c;
}

async function saveCanvas(canvas) {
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

export const saveResultImage = async (list, opts) => saveCanvas(await drawResult(list, opts));
export const saveProfileImage = async (p, opts) => saveCanvas(await drawProfile(p, opts));
