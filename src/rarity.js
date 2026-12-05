// レア度は YouTube の再生数だけで決める。境目は公開前にゆせさんと確定する（README 参照）。
export const RARITIES = [
  { key: 'UR', min: 100_000_000, weight: 1.5, label: '1億回〜' },
  { key: 'SSR', min: 50_000_000, weight: 5.5, label: '5,000万回〜' },
  { key: 'SR', min: 10_000_000, weight: 15, label: '1,000万回〜' },
  { key: 'R', min: 1_000_000, weight: 32, label: '100万回〜' },
  { key: 'N', min: 100_000, weight: 46, label: '10万回〜' },
];

export const ORDER = ['N', 'R', 'SR', 'SSR', 'UR'];
export const rank = (key) => ORDER.indexOf(key);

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

/** 曲を引く。重みでレア度を決め、その中から均等に 1 曲。空のレア度は下へずらす。 */
export function makeDrawer(songs, rand = Math.random) {
  const pools = Object.fromEntries(ORDER.map((k) => [k, []]));
  for (const s of songs) if (s.rarity) pools[s.rarity].push(s);
  const active = RARITIES.filter((r) => pools[r.key].length);

  const pickTier = (minRank = 0) => {
    const cands = active.filter((r) => rank(r.key) >= minRank);
    const list = cands.length ? cands : active;
    const total = list.reduce((a, r) => a + r.weight, 0);
    let x = rand() * total;
    for (const r of list) {
      x -= r.weight;
      if (x < 0) return r.key;
    }
    return list[list.length - 1].key;
  };
  const pickSong = (tier) => {
    const p = pools[tier];
    return p[Math.floor(rand() * p.length)];
  };

  return {
    pools,
    one: () => pickSong(pickTier()),
    ten: () => {
      const out = [];
      for (let i = 0; i < 9; i++) out.push(pickSong(pickTier()));
      out.push(pickSong(pickTier(rank('SR')))); // 10 枚目は SR 以上
      return out;
    },
    rates: () => {
      const total = active.reduce((a, r) => a + r.weight, 0);
      return active.map((r) => ({ key: r.key, pct: (r.weight / total) * 100 }));
    },
  };
}
