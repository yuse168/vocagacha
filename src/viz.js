// 波形・イコライザー（Canvas）。効果音が鳴っているときはその音で揺れ、静かなときはゆっくり息をする。
import { getAnalyser } from './sound.js';
import { reduceMotion } from './fx.js';

const CYAN = '57, 243, 255';
const MAGENTA = '255, 47, 168';
let kick = 0; // 開封などで一瞬だけ大きく揺らす

/** 開封の瞬間などに呼ぶ（0〜1） */
export function pulse(v = 1) {
  kick = Math.max(kick, v);
}

function fit(cv) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

const freq = new Uint8Array(128);
const wave = new Uint8Array(256);
function sample(t) {
  const an = getAnalyser();
  let live = false;
  if (an) {
    an.getByteFrequencyData(freq);
    an.getByteTimeDomainData(wave);
    live = freq.some((v) => v > 8);
  }
  return live;
}

/** イコライザーの棒（ホームの上、開封の画面の下） */
export function equalizer(cv, { bars = 28 } = {}) {
  let raf = 0;
  const draw = (now) => {
    if (!cv.isConnected) return cancelAnimationFrame(raf);
    const t = now / 1000;
    const { ctx, w, h } = fit(cv);
    const live = sample(t);
    kick *= 0.94;
    ctx.clearRect(0, 0, w, h);
    const gap = 3;
    const bw = (w - gap * (bars - 1)) / bars;
    for (let i = 0; i < bars; i++) {
      const fi = Math.min(127, Math.floor((i / bars) ** 1.4 * 90) + 2);
      const idle = 0.12 + 0.1 * Math.sin(t * 1.6 + i * 0.55) + 0.06 * Math.sin(t * 3.1 + i * 1.3);
      const v = live ? freq[fi] / 255 : idle;
      const lv = Math.min(1, v + kick * (0.6 + 0.4 * Math.sin(i * 0.9 + t * 9)));
      const bh = Math.max(2, lv * h);
      const x = i * (bw + gap);
      const g = ctx.createLinearGradient(0, h, 0, h - bh);
      g.addColorStop(0, `rgba(${CYAN}, 0.9)`);
      g.addColorStop(1, `rgba(${MAGENTA}, 0.95)`);
      ctx.fillStyle = g;
      // 棒を小さな四角の積み重ね（LED）で描く
      const seg = 4;
      for (let y = 0; y < bh; y += seg + 2) ctx.fillRect(x, h - y - seg, bw, seg);
    }
    if (!reduceMotion) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}

/** 横に流れる波形（開封の画面・パックの上） */
export function waveform(cv, { color = CYAN, width = 2 } = {}) {
  let raf = 0;
  const draw = (now) => {
    if (!cv.isConnected) return cancelAnimationFrame(raf);
    const t = now / 1000;
    const { ctx, w, h } = fit(cv);
    const live = sample(t);
    kick *= 0.96;
    ctx.clearRect(0, 0, w, h);
    for (const [col, off, a] of [[MAGENTA, 0.6, 0.55], [color, 0, 1]]) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const p = x / w;
        let y;
        if (live) {
          y = (wave[Math.floor(p * 255)] - 128) / 128;
        } else {
          y = 0.18 * Math.sin(p * 18 + t * 3 + off) * Math.sin(p * 3.1 + t * 0.7);
        }
        y += kick * Math.sin(p * 40 - t * 30 + off) * Math.exp(-((p - ((t * 0.8) % 1)) ** 2) * 30);
        const yy = h / 2 + y * h * 0.42;
        x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = `rgba(${col}, ${a})`;
      ctx.lineWidth = width;
      ctx.shadowColor = `rgba(${col}, 0.9)`;
      ctx.shadowBlur = 8;
      ctx.stroke();
    }
    if (!reduceMotion) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}
