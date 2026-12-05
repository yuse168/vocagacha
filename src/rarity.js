// レア度は YouTube の再生数だけで決める。境目と確率は README の表と同じ。
export const RARITIES = [
  { key: 'UR', min: 100_000_000, weight: 1.5, label: '1億回〜' },
  { key: 'SSR', min: 50_000_000, weight: 5.5, label: '5,000万回〜' },
  { key: 'SR', min: 10_000_000, weight: 15, label: '1,000万回〜' },
  { key: 'R', min: 1_000_000, weight: 32, label: '100万回〜' },
  { key: 'N', min: 100_000, weight: 46, label: '10万回〜' },
];

export const ORDER = ['N', 'R', 'SR', 'SSR', 'UR'];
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
