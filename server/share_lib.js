// 共有（/api/share・/r/・/og/）で使う共通の部品。functions/ の外に置くので、URL にはならない。
export const ID = /^[A-Za-z0-9_-]{11}$/;
export const CODE = /^[A-Za-z0-9]{10}$/;
export const KEEP_DAYS = 90;
export const MAX_BYTES = 300 * 1024;
export const CARD_W = 1200;
export const CARD_H = 630;

const RARITIES = [
  ['GOD', 150_000_000],
  ['LR', 100_000_000],
  ['UR', 30_000_000],
  ['SSR', 10_000_000],
  ['SR', 3_000_000],
  ['HR', 1_000_000],
  ['R', 300_000],
  ['N', 0],
];
export const ORDER = ['N', 'R', 'HR', 'SR', 'SSR', 'UR', 'LR', 'GOD'];
export const rarityOf = (v) => RARITIES.find(([, min]) => v >= min)[0];

export async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

// 曲のデータは、サイトと同じ public/songs.json を ASSETS から読む（Worker の中で少しのあいだ使い回す）
let cache = null;
export async function songMap(env, url) {
  if (cache && Date.now() - cache.at < 10 * 60e3) return cache.map;
  const res = await env.ASSETS.fetch(new URL('/songs.json', url));
  const d = await res.json();
  const ci = (k) => d.cols.indexOf(k);
  const map = new Map(
    d.rows.map((r) => {
      const views = r[ci('views')];
      return [r[ci('id')], { id: r[ci('id')], title: r[ci('title')], producer: r[ci('producer')], views, rarity: rarityOf(views) }];
    })
  );
  cache = { at: Date.now(), map, fetchedAt: d.fetchedAt };
  return map;
}
export const songsFetchedAt = () => cache?.fetchedAt || '';

// JPEG の幅と高さを、SOF の見出しから読む（画像を開かずに寸法を確かめる）
export function jpegSize(u8) {
  if (u8.length < 4 || u8[0] !== 0xff || u8[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < u8.length) {
    if (u8[i] !== 0xff) return null;
    const m = u8[i + 1];
    const len = (u8[i + 2] << 8) | u8[i + 3];
    // SOF0〜SOF15（DHT・JPG・DAC を除く）
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8] };
    }
    if (m === 0xda) return null; // 画素のデータまで来たのに寸法が無い
    i += 2 + len;
  }
  return null;
}

export function formatViews(n) {
  if (n >= 100_000_000) {
    const v = n / 100_000_000;
    return `${v >= 10 ? v.toFixed(1) : v.toFixed(2)}億回`;
  }
  if (n >= 10_000) return `${Math.floor(n / 10_000).toLocaleString('ja-JP')}万回`;
  return `${n.toLocaleString('ja-JP')}回`;
}
export function formatTotal(v) {
  if (v >= 1e8) {
    const oku = Math.floor(v / 1e8);
    const man = Math.floor((v % 1e8) / 1e4);
    return `${oku.toLocaleString('ja-JP')}億${man ? man.toLocaleString('ja-JP') + '万' : ''}回`;
  }
  if (v >= 1e4) return `${Math.floor(v / 1e4).toLocaleString('ja-JP')}万回`;
  return `${v.toLocaleString('ja-JP')}回`;
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
