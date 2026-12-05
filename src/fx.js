// 画面の演出：紙吹雪・振動・図鑑へ飛ぶカード・キラ加工の光
import { S } from './store.js';

export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? Math.min(ms, 60) : ms));

/** 振動（対応端末だけ。iPhone の Safari は未対応で何も起きない） */
export function buzz(pattern) {
  if (!S.haptics || reduceMotion) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
export const BUZZ = {
  tick: 8,
  tear: [20, 30, 20],
  N: 15,
  R: 30,
  SR: [40, 40, 60],
  HR: 30,
  SSR: [50, 40, 70],
  UR: [60, 40, 60, 40, 120],
  LR: [80, 50, 80, 50, 80, 50, 220],
  GOD: [300, 80, 60, 40, 60, 40, 60, 40, 400],
  promote: [30, 30, 30, 30, 90],
};

const COLORS = {
  SR: ['#2b8452', '#f2eee4', '#9fd4b4'],
  SSR: ['#b8860b', '#f6d36b', '#fff4cc'],
  UR: ['#c22d4f', '#f6d36b', '#ffffff', '#ff8fa8'],
  LR: ['#d9467a', '#e48a2c', '#3c9a5f', '#2f78c4', '#8b4bc7', '#ffffff'],
  GOD: ['#f2c230', '#fff4cc', '#1e1f24', '#d9467a', '#2f78c4', '#ffffff'],
};

/** 紙吹雪（長方形の紙片。重力と空気抵抗だけ） */
export function confetti(rarity, { x = 0.5, y = 0.42, count } = {}) {
  if (reduceMotion || !COLORS[rarity]) return;
  const n = count ?? { SR: 40, SSR: 80, UR: 130, LR: 190, GOD: 280 }[rarity];
  const cv = document.createElement('canvas');
  cv.className = 'confetti';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  document.body.append(cv);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cols = COLORS[rarity];
  const ps = Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 6 + Math.random() * 10;
    return {
      x: innerWidth * x,
      y: innerHeight * y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 6,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      c: cols[(Math.random() * cols.length) | 0],
    };
  });
  const t0 = performance.now();
  (function frame(t) {
    const life = (t - t0) / 1000;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.35;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - life / 2.4);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.r * 2)) * p.h + 1);
      ctx.restore();
    }
    if (life < 2.4) requestAnimationFrame(frame);
    else cv.remove();
  })(t0);
}

/** 要素の写しを、目標（図鑑タブ）へ飛ばす */
export async function flyTo(fromEl, toEl, label = 'NEW') {
  if (!fromEl || !toEl || reduceMotion) return;
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'fly';
  el.textContent = label;
  el.style.left = `${a.left + a.width / 2 - 28}px`;
  el.style.top = `${a.top + a.height / 2 - 18}px`;
  document.body.append(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = el.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.2 - 80}px) scale(1.15)`, opacity: 1, offset: 0.4 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0.2 },
    ],
    { duration: 700, easing: 'cubic-bezier(.4,.0,.6,1)' }
  );
  await anim.finished.catch(() => {});
  el.remove();
  toEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 260 });
}

/** キラ加工：指の位置か端末の傾きで、光の位置（--mx, --my）を動かす */
let tiltOn = false;
export function holo(card) {
  if (!card) return;
  const set = (x, y) => {
    card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    card.style.setProperty('--rx', `${((y - 0.5) * -10).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((x - 0.5) * 12).toFixed(2)}deg`);
  };
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  card.addEventListener('pointerleave', () => set(0.5, 0.5));
  const onTilt = (e) => {
    if (!card.isConnected) return window.removeEventListener('deviceorientation', onTilt);
    if (e.gamma == null) return;
    set(Math.min(1, Math.max(0, 0.5 + e.gamma / 60)), Math.min(1, Math.max(0, 0.5 + (e.beta - 45) / 60)));
  };
  window.addEventListener('deviceorientation', onTilt);
  // iPhone は傾きの許可が要る。カードを触ったときに 1 回だけ聞く
  card.addEventListener(
    'click',
    async () => {
      if (tiltOn || typeof DeviceOrientationEvent?.requestPermission !== 'function') return;
      tiltOn = true;
      try {
        await DeviceOrientationEvent.requestPermission();
      } catch {}
    },
    { once: true }
  );
  set(0.5, 0.5);
}
