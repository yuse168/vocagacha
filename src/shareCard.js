// 共有カード（X・LINE の og:image、1200×630）と投稿文。
// サムネイルは i.ytimg.com（YouTube 公式）から読み、切り抜き・色の加工はせず、縮小して並べるだけ。
// i.ytimg.com は Access-Control-Allow-Origin: * なので、canvas に描いても書き出せる。
import { formatViews, rank } from './rarity.js';

export const CARD_W = 1200;
export const CARD_H = 630;
const BG = '#05060d';
const FACE = '#0b1020';
const INK = '#eaf7ff';
const SUB = '#9fb3c8';
const CYAN = '#39f3ff';
const MAG = '#ff2fa8';
const TIER = { N: '#6b7a90', R: '#3d8bff', HR: '#7a6bff', SR: '#1fe0a8', SSR: '#39f3ff', UR: '#ff2fa8', LR: '#c25bff', GOD: '#ffffff' };
const JP = '"M PLUS 1", "Hiragino Sans", "Yu Gothic UI", sans-serif';
const EN = 'Orbitron, "M PLUS 1", sans-serif';

const ORDERED = (list) => list.slice().sort((a, b) => rank(b.rarity) - rank(a.rarity) || b.views - a.views);
const bestOf = (list) => ORDERED(list)[0];

// 10 連の合計：「12億3,456万回」
export function formatTotal(v) {
  if (v >= 1e8) {
    const oku = Math.floor(v / 1e8);
    const man = Math.floor((v % 1e8) / 1e4);
    return `${oku.toLocaleString('ja-JP')}億${man ? man.toLocaleString('ja-JP') + '万' : ''}回`;
  }
  if (v >= 1e4) return `${Math.floor(v / 1e4).toLocaleString('ja-JP')}万回`;
  return `${v.toLocaleString('ja-JP')}回`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// 幅に収める（少しずつ小さく → それでも長ければ「…」）
function fit(ctx, text, max, size, weight, family, min = Math.round(size * 0.72)) {
  let s = size;
  for (; s >= min; s -= 2) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= max) return text;
  }
  ctx.font = `${weight} ${min}px ${family}`;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
const tierFill = (ctx, k, x, y, w, h = 0) => {
  if (k !== 'LR' && k !== 'GOD') return TIER[k];
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  [CYAN, '#7a6bff', MAG, '#ffe14d'].forEach((c, i) => g.addColorStop(i / 3, c));
  return g;
};

function loadImg(src) {
  return new Promise((res) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}
// サムネの黒帯（上下・左右）を見つけ、絵の部分だけを返す。
// 4:3 の hqdefault だけでなく、maxres や mq でも動画そのものに黒帯が入っていることがあるので、画素で調べる
function contentRect(im) {
  const W = 160;
  const H = Math.max(1, Math.round((im.naturalHeight / im.naturalWidth) * W));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const lum = (x, y) => {
    const i = (y * W + x) * 4;
    return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  };
  // 行（列）のいちばん明るい画素が暗ければ、黒帯とみなす。端の 1 画素は圧縮のにじみで明るいことがあるので外す
  const darkRow = (y) => {
    let m = 0;
    for (let x = 2; x < W - 2; x++) m = Math.max(m, lum(x, y));
    return m < 40;
  };
  const darkCol = (x, y0, y1) => {
    let m = 0;
    for (let y = y0; y < y1; y++) m = Math.max(m, lum(x, y));
    return m < 40;
  };
  let top = 0;
  while (top < H / 3 && darkRow(top)) top++;
  let bot = H;
  while (bot > (H * 2) / 3 && darkRow(bot - 1)) bot--;
  let left = 0;
  while (left < W / 3 && darkCol(left, top, bot)) left++;
  let right = W;
  while (right > (W * 2) / 3 && darkCol(right - 1, top, bot)) right--;
  // 真っ暗な絵（夜の場面など）で全部を帯と取り違えないよう、残りが小さすぎたら帯なしとする
  if (bot - top < H * 0.4 || right - left < W * 0.4) return { sx: 0, sy: 0, sw: im.naturalWidth, sh: im.naturalHeight };
  const k = im.naturalWidth / W;
  // にじみの 1 画素ぶん内側を使う
  return { sx: (left + (left ? 1 : 0)) * k, sy: (top + (top ? 1 : 0)) * k, sw: (right - left - (left ? 1 : 0) - (right < W ? 1 : 0)) * k, sh: (bot - top - (top ? 1 : 0) - (bot < H ? 1 : 0)) * k };
}
const withRect = (im) => (im ? { im, ...contentRect(im) } : null);
// 大きいサムネ：maxres（1280×720）が無い動画は 120×90 の代わりが返るので、hq（480×360）に戻す
async function thumbBig(id) {
  const m = await loadImg(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`);
  if (m && m.naturalWidth >= 640) return withRect(m);
  return withRect(await loadImg(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`));
}
const thumbSmall = async (id) => withRect(await loadImg(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`)); // 320×180
// 枠いっぱいに使う（cover：絵の部分の中央を、枠の比率で切り抜く）
function drawThumb(ctx, t, x, y, w, h) {
  ctx.fillStyle = FACE;
  ctx.fillRect(x, y, w, h);
  if (!t) return;
  let { sx, sy, sw, sh } = t;
  const want = w / h;
  if (sw / sh > want) {
    const nw = sh * want;
    sx += (sw - nw) / 2;
    sw = nw;
  } else {
    const nh = sw / want;
    sy += (sh - nh) / 2;
    sh = nh;
  }
  ctx.drawImage(t.im, sx, sy, sw, sh, x, y, w, h);
}

function head(ctx, right) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // 上の細い線（シアン → マゼンタ）
  const g = ctx.createLinearGradient(0, 0, CARD_W, 0);
  g.addColorStop(0, CYAN);
  g.addColorStop(1, MAG);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, 6);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = `800 30px ${JP}`;
  ctx.fillText('ボカロ曲ガチャ', 40, 44);
  if (right) {
    ctx.textAlign = 'right';
    ctx.fillStyle = SUB;
    ctx.font = `700 22px ${JP}`;
    ctx.fillText(right, CARD_W - 40, 44);
    ctx.textAlign = 'left';
  }
}
function foot(ctx, asOf) {
  ctx.fillStyle = SUB;
  ctx.font = `500 18px ${JP}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`YouTube 再生回数（${asOf}時点）・非公式ファンサイト・サムネイルは YouTube`, 40, CARD_H - 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = CYAN;
  ctx.font = `800 22px ${JP}`;
  ctx.fillText('#ボカロ曲ガチャ', CARD_W - 40, CARD_H - 26);
  ctx.textAlign = 'left';
}
// 「自分も回す」の札
function cta(ctx, x, y, w, h = 60) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = CYAN;
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgb(5 6 13 / 0.85)';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(fit(ctx, 'あなたも回す ▶ vocagacha.pages.dev', w - 32, 26, 800, JP, 20), x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

/* ---------- 当たりの演出（UR 以上だけ） ---------- */
const HIT = new Set(['UR', 'LR', 'GOD']);
// 曲ごとに同じ粒の並びになるよう、動画 ID から乱数を作る
function seeded(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const GLOW = { UR: MAG, LR: '#c25bff', GOD: '#ffe14d' };
// 放射状の光：中心から光の筋と、ぼんやりした光
function rays(ctx, k, cx, cy, r) {
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  halo.addColorStop(0, k === 'GOD' ? 'rgb(255 245 200 / 0.55)' : k === 'LR' ? 'rgb(194 91 255 / 0.45)' : 'rgb(255 47 168 / 0.4)');
  halo.addColorStop(0.45, k === 'GOD' ? 'rgb(57 243 255 / 0.16)' : 'rgb(57 243 255 / 0.1)');
  halo.addColorStop(1, 'rgb(5 6 13 / 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const n = k === 'GOD' ? 28 : k === 'LR' ? 22 : 16;
  ctx.translate(cx, cy);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const g = ctx.createLinearGradient(0, 0, Math.cos(a) * r, Math.sin(a) * r);
    const col = k === 'GOD' ? (i % 2 ? '255 225 77' : '255 255 255') : k === 'LR' ? (i % 3 === 0 ? '57 243 255' : i % 3 === 1 ? '194 91 255' : '255 47 168') : '255 47 168';
    g.addColorStop(0, `rgb(${col} / ${k === 'UR' ? 0.22 : 0.32})`);
    g.addColorStop(1, `rgb(${col} / 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a - Math.PI / n / 2.4, a + Math.PI / n / 2.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
// 粒（4 方向に光る星と小さな点）
function sparkles(ctx, k, seed, box, count) {
  const rnd = seeded(seed);
  const cols = k === 'GOD' ? ['#ffffff', '#ffe14d', CYAN] : k === 'LR' ? [CYAN, '#c25bff', MAG, '#ffffff'] : [MAG, '#ffffff', '#ff8fd1'];
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = box.x + rnd() * box.w;
    const y = box.y + rnd() * box.h;
    const s = 3 + rnd() * (k === 'GOD' ? 13 : 10);
    const c = cols[Math.floor(rnd() * cols.length)];
    ctx.fillStyle = c;
    ctx.shadowColor = c;
    ctx.shadowBlur = 12;
    ctx.globalAlpha = 0.55 + rnd() * 0.45;
    if (rnd() < 0.55) {
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y);
      ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y);
      ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, s / 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
// レア度の文字：UR 以上はグラデーション＋光彩＋白い縁
function rarityText(ctx, k, x, y, size) {
  ctx.save();
  ctx.font = `900 ${size}px ${EN}`;
  const w = ctx.measureText(k).width;
  if (HIT.has(k)) {
    let g;
    if (k === 'GOD') {
      g = ctx.createLinearGradient(x, y - size / 2, x, y + size / 2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#ffe14d');
      g.addColorStop(1, '#ffffff');
    } else if (k === 'LR') {
      g = ctx.createLinearGradient(x, 0, x + w, 0);
      [CYAN, '#7a6bff', MAG, '#ffe14d'].forEach((c, i) => g.addColorStop(i / 3, c));
    } else {
      g = ctx.createLinearGradient(x, y - size / 2, x, y + size / 2);
      g.addColorStop(0, '#ffd0ec');
      g.addColorStop(1, MAG);
    }
    // 光彩を 2 回重ねる（外側に広く、内側に強く）
    ctx.shadowColor = GLOW[k];
    ctx.shadowBlur = 48;
    ctx.fillStyle = g;
    ctx.fillText(k, x, y);
    ctx.shadowColor = k === 'GOD' ? CYAN : '#ffffff';
    ctx.shadowBlur = 16;
    ctx.fillText(k, x, y);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgb(255 255 255 / 0.85)';
    ctx.strokeText(k, x, y);
  } else {
    ctx.fillStyle = TIER[k];
    ctx.fillText(k, x, y);
  }
  ctx.restore();
  return w;
}
// サムネの枠：UR 以上は光る
function frame(ctx, k, x, y, w, h, pad, r) {
  ctx.save();
  if (HIT.has(k)) {
    ctx.shadowColor = GLOW[k];
    ctx.shadowBlur = 36;
  }
  ctx.fillStyle = tierFill(ctx, k, x - pad, y - pad, w + pad * 2, h + pad * 2);
  rr(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, r);
  ctx.fill();
  ctx.restore();
}
const chipInk = (k) => (k === 'N' || k === 'R' || k === 'HR' ? '#ffffff' : BG);

async function drawSingle(ctx, s, asOf) {
  const hit = HIT.has(s.rarity);
  head(ctx, s.rarity === 'GOD' ? '神引き！' : hit ? '大当たり！' : '1曲引いた結果');
  const t = await thumbBig(s.id);
  const tx = 40, ty = 84, tw = 640, th = 360;
  const rx = 716, rw = CARD_W - 40 - rx;
  if (hit) {
    rays(ctx, s.rarity, rx + 150, 190, 560);
    sparkles(ctx, s.rarity, s.id, { x: 690, y: 70, w: 480, h: 420 }, s.rarity === 'GOD' ? 38 : 26);
  }
  frame(ctx, s.rarity, tx, ty, tw, th, hit ? 8 : 6, 10);
  drawThumb(ctx, t, tx, ty, tw, th);
  // 右：再生回数ランクと再生回数
  ctx.fillStyle = SUB;
  ctx.font = `700 22px ${JP}`;
  ctx.fillText('再生回数ランク', rx, 104);
  rarityText(ctx, s.rarity, rx - 4, 194, s.rarity === 'GOD' ? 128 : 132);
  ctx.fillStyle = SUB;
  ctx.font = `700 22px ${JP}`;
  ctx.fillText('YouTube 再生回数', rx, 272);
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, formatViews(s.views), rw, 68, 800, JP), rx, 318);
  // ボタンは数字から 40px 以上離す（数字の下端 ≈ 352）
  cta(ctx, rx, 396, rw, 56);
  // 下：曲名と作曲者
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, s.title, CARD_W - 80, 56, 800, JP, 36), 40, 498);
  ctx.fillStyle = SUB;
  ctx.fillText(fit(ctx, s.producer, CARD_W - 80, 32, 700, JP, 24), 40, 550);
  foot(ctx, asOf);
}

async function drawTen(ctx, list, asOf) {
  const sum = list.reduce((a, s) => a + s.views, 0);
  const sorted = ORDERED(list);
  const b = sorted[0];
  const hit = HIT.has(b.rarity);
  head(ctx, b.rarity === 'GOD' ? '10連で神引き！' : hit ? '10連で大当たり！' : '10連の結果');
  const thumbs = await Promise.all([thumbBig(b.id), ...sorted.slice(1).map((s) => thumbSmall(s.id))]);
  // 左：いちばん上の曲を大きく
  const lx = 40, lw = 500, lh = 281, ly = 116;
  if (hit) {
    rays(ctx, b.rarity, lx + lw / 2, ly + lh / 2, 520);
    sparkles(ctx, b.rarity, b.id, { x: 10, y: 64, w: 560, h: 400 }, b.rarity === 'GOD' ? 30 : 22);
  }
  ctx.fillStyle = SUB;
  ctx.font = `700 22px ${JP}`;
  ctx.fillText('いちばん上', lx, 92);
  frame(ctx, b.rarity, lx, ly, lw, lh, hit ? 8 : 6, 10);
  drawThumb(ctx, thumbs[0], lx, ly, lw, lh);
  // サムネの左上にレア度（UR 以上は光る文字を札の上に）
  ctx.save();
  ctx.font = `900 60px ${EN}`;
  ctx.fillStyle = 'rgb(5 6 13 / 0.78)';
  rr(ctx, lx + 10, ly + 10, ctx.measureText(b.rarity).width + 28, 78, 10);
  ctx.fill();
  ctx.restore();
  rarityText(ctx, b.rarity, lx + 22, ly + 50, 60);
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, b.title, lw, 40, 800, JP, 26), lx, 436);
  ctx.fillStyle = SUB;
  ctx.fillText(fit(ctx, b.producer, lw, 24, 700, JP, 18), lx, 474);
  // 左下：レア度の内訳
  // 全部の札が幅に収まる大きさを先に決める（8 段ぜんぶ出ても 1 行に入る）
  const chips = ['GOD', 'LR', 'UR', 'SSR', 'SR', 'HR', 'R', 'N'].map((k) => [k, list.filter((s) => s.rarity === k).length]).filter(([, n]) => n);
  let fs = 22;
  const total = () => chips.reduce((a, [k, n]) => ((ctx.font = `900 ${fs}px ${EN}`), a + ctx.measureText(`${k}×${n}`).width + 14 + 6), -6);
  while (fs > 14 && total() > lw) fs--;
  let cx = lx;
  for (const [k, n] of chips) {
    ctx.font = `900 ${fs}px ${EN}`;
    const label = `${k}×${n}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = tierFill(ctx, k, cx, 0, w);
    rr(ctx, cx, 510, w, 38, 8);
    ctx.fill();
    ctx.fillStyle = chipInk(k);
    ctx.fillText(label, cx + 7, 530);
    cx += w + 6;
  }
  // 右：合計再生回数と、残り 9 曲（3×3）
  const rx = 580, rw = CARD_W - 40 - rx;
  ctx.fillStyle = SUB;
  ctx.font = `700 22px ${JP}`;
  ctx.fillText('10曲の合計再生回数', rx, 92);
  ctx.fillStyle = CYAN;
  ctx.fillText(fit(ctx, formatTotal(sum), rw, 56, 800, JP), rx, 138);
  const cw = 184, ch = 103, gap = 14, y0 = 182;
  sorted.slice(1).forEach((s, i) => {
    const x = rx + (i % 3) * (cw + gap);
    const y = y0 + Math.floor(i / 3) * (ch + gap);
    frame(ctx, s.rarity, x, y, cw, ch, 3, 6);
    drawThumb(ctx, thumbs[i + 1], x, y, cw, ch);
    ctx.font = `900 20px ${EN}`;
    const w = ctx.measureText(s.rarity).width + 12;
    ctx.fillStyle = tierFill(ctx, s.rarity, x, y, w);
    ctx.fillRect(x, y, w, 28);
    ctx.fillStyle = chipInk(s.rarity);
    ctx.fillText(s.rarity, x + 6, y + 15);
  });
  cta(ctx, rx, 532, rw, 52);
  foot(ctx, asOf);
}

/** 共有カード（1200×630）を描いた canvas を返す。list は { id, title, producer, views, rarity } の配列（1 曲か 10 曲） */
export async function drawShareCard(list, { asOf }) {
  try {
    await document.fonts.load(`800 30px "M PLUS 1"`);
    await document.fonts.load(`900 30px Orbitron`);
    await document.fonts.ready;
  } catch {}
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const ctx = c.getContext('2d');
  if (list.length === 1) await drawSingle(ctx, list[0], asOf);
  else await drawTen(ctx, list, asOf);
  return c;
}

/* ---------- 投稿文 ---------- */
// X は全角 1 文字 = 2、URL は 23 として 280 まで。曲名が長いときは切る
export function xLength(text) {
  let n = 0;
  for (const part of text.split(/(https?:\/\/\S+)/)) {
    if (/^https?:\/\//.test(part)) n += 23;
    else for (const ch of part) n += /[\u0000-ჿ -‍‐-‟′-‷]/.test(ch) ? 1 : 2;
  }
  return n;
}
const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);
const HIGH = new Set(['UR', 'LR', 'GOD']);

/** 投稿文の案を返す（1 行目で何が当たったか分かる）。url は結果ページ */
export function shareTexts(list, { url, tenBest = 0 }) {
  const tag = '#ボカロ曲ガチャ';
  const b = bestOf(list);
  const song = `${cut(b.title, 28)} / ${cut(b.producer, 16)}`;
  const out = [];
  if (list.length === 1) {
    const v = formatViews(b.views);
    if (b.rarity === 'GOD') out.push(`神引き！【GOD】${song}\nYouTube ${v}の頂点クラスが出た。\nあなたは何が出る？\n${tag}\n${url}`);
    else if (HIGH.has(b.rarity)) out.push(`【${b.rarity}】${song} 引いた！\nYouTube ${v}。この曲が出るの強すぎる\nあなたも 1 回どう？\n${tag}\n${url}`);
    else out.push(`【${b.rarity}】${song} が出た\nYouTube ${v}。知らなかった名曲に会えるガチャ\nあなたは何が出る？\n${tag}\n${url}`);
    out.push(`1曲ガチャで【${b.rarity}】${song}\n再生回数 ${v}。次はあなたの番\n${tag}\n${url}`);
  } else {
    const sum = list.reduce((a, s) => a + s.views, 0);
    const counts = ['GOD', 'LR', 'UR', 'SSR', 'SR', 'HR', 'R', 'N']
      .map((k) => [k, list.filter((s) => s.rarity === k).length])
      .filter(([, n]) => n)
      .map(([k, n]) => `${k}×${n}`)
      .join(' ');
    const isBest = sum >= tenBest && tenBest > 0;
    out.push(`10連で【${b.rarity}】${song}！\n合計 ${formatTotal(sum)}${isBest ? '（自己ベスト）' : ''}\n${counts}\nこの合計、超えられる？\n${tag}\n${url}`);
    out.push(`ボカロ10連の合計再生回数 ${formatTotal(sum)}\nいちばん上は【${b.rarity}】${song}\n${counts}\nあなたの10連は何回？\n${tag}\n${url}`);
  }
  return out.map((t) => ({ text: t, length: xLength(t) }));
}
