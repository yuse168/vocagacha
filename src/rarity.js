// レア度は YouTube の再生数だけで決める。境目と確率は README の表と同じ。
// 8 段。2026-12-06 の 324 曲で、どの段にも曲が入るように境目を決めた（3 億回超の曲はまだ無いので、最上位は 1.5 億回〜）。
export const RARITIES = [
  { key: 'GOD', min: 150_000_000, weight: 0.4, label: '1.5億回〜' },
  { key: 'LR', min: 100_000_000, weight: 1.0, label: '1億回〜' },
  { key: 'UR', min: 30_000_000, weight: 3.6, label: '3,000万回〜' },
  { key: 'SSR', min: 10_000_000, weight: 8, label: '1,000万回〜' },
  { key: 'SR', min: 3_000_000, weight: 13, label: '300万回〜' },
  { key: 'HR', min: 1_000_000, weight: 18, label: '100万回〜' },
  { key: 'R', min: 300_000, weight: 26, label: '30万回〜' },
  { key: 'N', min: 100_000, weight: 30, label: '10万回〜' },
];

export const ORDER = ['N', 'R', 'HR', 'SR', 'SSR', 'UR', 'LR', 'GOD'];
export const rarityLabel = (k) => RARITIES.find((r) => r.key === k)?.label || '';
export const rank = (key) => ORDER.indexOf(key);
export const best = (list) => list.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a));

export function rarityOf(views) {
  for (const r of RARITIES) if (views >= r.min) return r.key;
  return null; // 10万回未満は収録しない
}

export function formatViews(n) {
  if (n >= 100_000_000) {
    const v = n / 100_000_000;
    return `${v >= 10 ? v.toFixed(1) : v.toFixed(2)}億回`;
  }
  if (n >= 10_000) return `${Math.floor(n / 10_000).toLocaleString('ja-JP')}万回`;
  return `${n.toLocaleString('ja-JP')}回`;
}

export function formatDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

/** レア度ごとの曲の山 */
export function makePools(songs) {
  const pools = Object.fromEntries(ORDER.map((k) => [k, []]));
  for (const s of songs) if (s.rarity) pools[s.rarity].push(s);
  return pools;
}

/** 曲のあるレア度だけで確率を按分する */
export function activeRates(pools) {
  const act = RARITIES.filter((r) => pools[r.key].length);
  const total = act.reduce((a, r) => a + r.weight, 0);
  return act.map((r) => ({ ...r, pct: (r.weight / total) * 100 }));
}

export function pickTier(pools, minRank = 0, rand = Math.random) {
  const act = RARITIES.filter((r) => pools[r.key].length);
  const cands = act.filter((r) => rank(r.key) >= minRank);
  const list = cands.length ? cands : act;
  const total = list.reduce((a, r) => a + r.weight, 0);
  let x = rand() * total;
  for (const r of list) {
    x -= r.weight;
    if (x < 0) return r.key;
  }
  return list[list.length - 1].key;
}

/** 同じレア度の中から 1 曲。ピックアップ P の曲は 3 倍出やすい */
export const PICKUP_BOOST = 3;
export function pickSong(pool, pickupP, rand = Math.random) {
  const w = pool.map((s) => (s.producer === pickupP ? PICKUP_BOOST : 1));
  let x = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    x -= w[i];
    if (x < 0) return pool[i];
  }
  return pool[pool.length - 1];
}
