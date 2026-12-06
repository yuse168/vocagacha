// 効果音。いまは Web Audio で合成している。
// 音源ファイルに差し替えるときは、下の SOUND_FILES（このファイルのこの 1 か所）に足すだけ。
// 足す前に、その素材サイトのライセンス（商用・Web 利用・クレジット表記）を確かめ、README とサイトの「このサイトについて」にクレジットを書く。
let ctx = null;
let enabled = true;

export function setSound(on) {
  enabled = on;
}
export function soundOn() {
  return enabled;
}

function ac() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      preload(ctx); // 最初のタップで音源ファイルを読み始める
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/* すべての音をここに通す（画面の波形・イコライザーが音に合わせて動くように） */
let master = null;
let analyser = null;
function out(c) {
  if (!master) {
    master = c.createGain();
    analyser = c.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;
    master.connect(analyser);
    master.connect(c.destination);
  }
  return master;
}
/** 画面の波形用。まだ音が鳴っていなければ null */
export const getAnalyser = () => analyser;

function tone(c, { freq, start = 0, dur = 0.2, type = 'triangle', gain = 0.18, glideTo }) {
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(c));
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(c, { start = 0, dur = 0.25, gain = 0.25, from = 1800, to = 5200 }) {
  const t = c.currentTime + start;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out(c));
  src.start(t);
}

const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // 0 = C4

const synth = {
  /** 再生回数のランクの境目（step が大きいほど高い音） */
  tier(step = 0) {
    const c = ac();
    if (c) tone(c, { freq: N(24 + step * 2), dur: 0.14, type: 'square', gain: 0.06 });
  },
  /** 初めての曲（NEW）：短い高い 2 音 */
  fresh() {
    const c = ac();
    if (!c) return;
    tone(c, { freq: N(36), dur: 0.1, type: 'sine', gain: 0.08 });
    tone(c, { freq: N(43), start: 0.08, dur: 0.18, type: 'sine', gain: 0.08 });
  },
  /** GOD の金文字が落ちる一撃 */
  god_hit() {
    const c = ac();
    if (c) tone(c, { freq: 60, glideTo: 38, dur: 0.8, type: 'sawtooth', gain: 0.1 });
  },
  /** 開封の光（ファイルが無ければ鳴らさない） */
  burst() {},
  tap() {
    const c = ac();
    if (c) tone(c, { freq: 880, dur: 0.06, type: 'square', gain: 0.05 });
  },
  /** 帯を破っている途中：進み具合 p（0〜1）で音が上がる */
  tearTick(p) {
    const c = ac();
    if (c) tone(c, { freq: 300 + p * 900, dur: 0.05, type: 'square', gain: 0.035 });
  },
  /** 昇格：ひびが入って割れる */
  promote() {
    const c = ac();
    if (!c) return;
    noise(c, { dur: 0.12, gain: 0.3, from: 800, to: 3000 });
    tone(c, { freq: 220, glideTo: 880, start: 0.1, dur: 0.35, type: 'sawtooth', gain: 0.06 });
    noise(c, { start: 0.42, dur: 0.25, gain: 0.35, from: 2000, to: 8000 });
  },
  coin() {
    const c = ac();
    if (!c) return;
    tone(c, { freq: N(31), dur: 0.08, type: 'square', gain: 0.05 });
    tone(c, { freq: N(36), start: 0.07, dur: 0.2, type: 'square', gain: 0.05 });
  },
  unlock() {
    const c = ac();
    if (!c) return;
    for (const [s, at] of [[24, 0], [28, 0.08], [31, 0.16], [36, 0.24]]) tone(c, { freq: N(s), start: at, dur: 0.3, type: 'sine', gain: 0.1 });
  },
  tension() {
    const c = ac();
    if (c) tone(c, { freq: 180, glideTo: 420, dur: 0.55, type: 'sawtooth', gain: 0.04 });
  },
  tear() {
    const c = ac();
    if (c) noise(c, { dur: 0.32 });
  },
  flip() {
    const c = ac();
    if (c) noise(c, { dur: 0.08, gain: 0.12, from: 3000, to: 6000 });
  },
  reveal(rarity) {
    const c = ac();
    if (!c) return;
    const seq = {
      N: [[12, 0]],
      R: [[12, 0], [19, 0.09]],
      SR: [[12, 0], [16, 0.08], [19, 0.16], [24, 0.24]],
      HR: [[12, 0], [16, 0.08], [19, 0.16]],
      SSR: [[7, 0], [12, 0.07], [16, 0.14], [19, 0.21], [24, 0.28]],
      UR: [[7, 0], [12, 0.07], [16, 0.14], [19, 0.21], [24, 0.28], [28, 0.36]],
      LR: [[0, 0], [7, 0.06], [12, 0.12], [16, 0.18], [19, 0.24], [24, 0.3], [28, 0.36], [31, 0.42], [36, 0.5]],
      GOD: [[0, 0], [4, 0.08], [7, 0.16], [12, 0.24], [16, 0.32], [19, 0.4], [24, 0.48], [28, 0.56], [31, 0.64], [36, 0.72], [40, 0.8], [43, 0.88]],
    }[rarity];
    if (rarity === 'GOD') {
      // 最上位だけ：低い音の一撃のあとに鐘のような和音
      tone(c, { freq: 55, glideTo: 40, dur: 0.9, type: 'sawtooth', gain: 0.12 });
      noise(c, { dur: 0.5, gain: 0.3, from: 300, to: 1200 });
      for (const s of [12, 19, 24, 28, 31, 36]) tone(c, { freq: N(s + 12), start: 0.95, dur: 2.2, type: 'sine', gain: 0.06 });
    }
    for (const [s, at] of seq) tone(c, { freq: N(s + 12), start: at, dur: 0.28, gain: 0.12 });
    if (rank(rarity) >= rank('SSR')) {
      // 和音で余韻
      for (const s of [24, 28, 31]) tone(c, { freq: N(s), start: seq.at(-1)[1] + 0.12, dur: 1.2, type: 'sine', gain: 0.07 });
    }
    if (rank(rarity) >= rank('LR')) noise(c, { start: 0.5, dur: 0.9, gain: 0.08, from: 6000, to: 9000 });
  },
};

function rank(k) {
  return ['N', 'R', 'HR', 'SR', 'SSR', 'UR', 'LR', 'GOD'].indexOf(k);
}

/* ---------- 音源ファイルの差し替え口 ----------
 * キー：tap / tearTick / tear / flip / tension / promote / coin / unlock / reveal_N 〜 reveal_GOD
 * 値：{ src: 'sfx/xxx.mp3'（public/ からの相対）, credit: 'サイト名「素材名」', volume: 0〜1 }
 * ここが空のあいだは、すべて合成音。ファイルがあるキーだけファイルで鳴らす。
 */
// 音ズ素材（Audiostock）から scripts/make_sounds.py で作った短い MP3。どの素材から作ったかは data/sound_sources.json
const AS = 'Audiostock';
export const SOUND_FILES = {
  tap: { src: 'sound/tap.mp3', credit: AS, volume: 0.7 },
  tearTick: { src: 'sound/tearTick.mp3', credit: AS, volume: 0.5 },
  tear: { src: 'sound/tear.mp3', credit: AS, volume: 0.9 },
  flip: { src: 'sound/flip.mp3', credit: AS, volume: 0.7 },
  tension: { src: 'sound/tension.mp3', credit: AS, volume: 0.8 },
  promote: { src: 'sound/promote.mp3', credit: AS, volume: 0.9 },
  reveal_N: { src: 'sound/reveal_N.mp3', credit: AS, volume: 0.7 },
  reveal_R: { src: 'sound/reveal_R.mp3', credit: AS, volume: 0.75 },
  reveal_HR: { src: 'sound/reveal_HR.mp3', credit: AS, volume: 0.8 },
  reveal_SR: { src: 'sound/reveal_SR.mp3', credit: AS, volume: 0.85 },
  reveal_SSR: { src: 'sound/reveal_SSR.mp3', credit: AS, volume: 0.9 },
  reveal_UR: { src: 'sound/reveal_UR.mp3', credit: AS, volume: 0.95 },
  reveal_LR: { src: 'sound/reveal_LR.mp3', credit: AS, volume: 1 },
  reveal_GOD: { src: 'sound/reveal_GOD.mp3', credit: AS, volume: 1 },
  god_hit: { src: 'sound/god_hit.mp3', credit: AS, volume: 1 },
  fresh: { src: 'sound/fresh.mp3', credit: AS, volume: 0.7 },
  coin: { src: 'sound/coin.mp3', credit: AS, volume: 0.75 },
  unlock: { src: 'sound/unlock.mp3', credit: AS, volume: 0.95 },
  burst: { src: 'sound/burst.mp3', credit: AS, volume: 0.45 }, // 当たりの音と同時に鳴るので小さめ
  tier: { src: 'sound/tier.mp3', credit: AS, volume: 0.8 }, // 境目を越えるたびに、少しずつ高く鳴らす
};

export const soundCredits = () => [...new Set(Object.values(SOUND_FILES).map((f) => f.credit).filter(Boolean))];

const buffers = new Map();
const playing = { tension: null };
let preloaded = false;
function preload(c) {
  if (preloaded) return;
  preloaded = true;
  for (const [key, f] of Object.entries(SOUND_FILES)) {
    fetch(`${import.meta.env.BASE_URL}${f.src}`)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .then((buf) => buffers.set(key, buf))
      .catch(() => {});
  }
}
function playFile(key, rate = 1) {
  const c = ac();
  if (!c) return true; // 音を切っているときは何も鳴らさない
  preload(c);
  const buf = buffers.get(key);
  if (!buf) return false; // まだ読めていなければ合成音で代わりに鳴らす
  // 帯をなぞる音は、速くなぞっても 70ms に 1 回まで
  if (key === 'tearTick') {
    const now = performance.now(); // AudioContext の時計は止まっていることがあるので、ページの時計で測る
    if (now - (playing.lastTick || 0) < 70) return true;
    playing.lastTick = now;
  }
  // 当たりの音が鳴ったら、溜めの音はすっと消す（重ならないように）
  if (key.startsWith('reveal_') && playing.tension) {
    const { g: tg } = playing.tension;
    tg.gain.setTargetAtTime(0, c.currentTime, 0.04);
    playing.tension = null;
  }
  const src = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = SOUND_FILES[key].volume ?? 0.8;
  src.buffer = buf;
  src.playbackRate.value = rate;
  src.connect(g).connect(out(c));
  src.start();
  if (key === 'tension') playing.tension = { src, g };
  return true;
}

export const sfx = Object.fromEntries(
  Object.entries(synth).map(([name, fn]) => [
    name,
    (...args) => {
      const key = name === 'reveal' ? `reveal_${args[0]}` : name;
      if (SOUND_FILES[key] && playFile(key, name === 'tier' ? 1 + 0.07 * (args[0] || 0) : 1)) return;
      fn(...args);
    },
  ])
);
