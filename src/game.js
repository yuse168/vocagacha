// 引く → かけらが貯まる → 機能を解放する、の流れ。回数の制限はない。すべて端末の中だけで計算する。
import { S, save } from './store.js';
import { makePools, pickTier, pickSong, rank } from './rarity.js';

// 推しレベル：再生回数ランクとは別の、自分だけの評価。どの曲でも Lv10 まで育てられる。
// Lv→Lv+1 のかけら：20, 29, 42, 61, 88, 128, 185, 269, 390（計 1,212。1 日 300 前後たまるので、数日で 1 曲が最大）
export const OSHI_MAX = 10;
export const oshiCost = (lv) => Math.round(20 * 1.45 ** (lv - 1));

export const PITY = 60; // この回数 UR 以上が出なければ、次は UR 以上
export const PITY_TIER = 'UR';
export const TEN_TIER = 'SR'; // 10 連の 10 枚目はこの段以上
export const BASE_SHARDS = 2; // 1 枚引くたびに必ず増えるかけら
export const DUP_SHARDS = { N: 1, R: 2, HR: 3, SR: 5, SSR: 10, UR: 25, LR: 60, GOD: 150 }; // ダブったときの上乗せ
export const SHARD_COST = { N: 10, R: 20, HR: 40, SR: 70, SSR: 120, UR: 250, LR: 500, GOD: 1000 }; // 未入手の曲との交換
export const LOGIN_GIFT = [20, 20, 40, 20, 20, 40, 100]; // 連続ログイン 1〜7 日目のかけら（8 日目からはまた 1 日目）

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};

/** その日初めて開いたときだけ、ログインボーナス（かけら）を渡して内容を返す */
export function checkIn() {
  const today = dayKey();
  if (S.login.last === today) return null;
  S.login.streak = S.login.last === yesterday() ? S.login.streak + 1 : 1;
  S.login.last = today;
  S.login.days += 1;
  const day = ((S.login.streak - 1) % 7) + 1;
  const shards = LOGIN_GIFT[day - 1];
  S.shards += shards;
  save();
  return { streak: S.login.streak, day, shards };
}

/** パック：全曲と、曲数の多いボーカル別。鏡音リン・レンはひとつにまとめる */
export function makePacks(songs, minSongs = 8) {
  const count = {};
  for (const s of songs) for (const v of s.vocals || []) count[v] = (count[v] || 0) + 1;
  const groups = [];
  const used = new Set();
  const rinlen = songs.filter((s) => s.vocals?.some((v) => v === '鏡音リン' || v === '鏡音レン'));
  // 解放の順番は、前からあるパックを固定（曲が増えても順番が入れ替わらないように）、新しく 8 曲を超えたボーカルは後ろへ曲数順
  // 2026-12-06：最初の 7 つ、そのあと 202 曲追加で増えた 4 つ。ここに無いボーカルは後ろに曲数順（次に増えたら、ここへ書き足す）
  const FIXED = ['初音ミク', 'v flower', '重音テト', 'GUMI', '鏡音リン', 'IA', '歌愛ユキ', 'MEIKO', '巡音ルカ', '可不', 'KAITO', '音街ウナ', '結月ゆかり', '裏命', '星界'];
  const ordered = Object.entries(count).sort((a, b) => {
    const ia = FIXED.indexOf(a[0] === '鏡音レン' ? '鏡音リン' : a[0]);
    const ib = FIXED.indexOf(b[0] === '鏡音レン' ? '鏡音リン' : b[0]);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return b[1] - a[1];
  });
  for (const [v] of ordered) {
    if (used.has(v)) continue;
    if (v === '鏡音リン' || v === '鏡音レン') {
      used.add('鏡音リン').add('鏡音レン');
      if (rinlen.length >= minSongs) groups.push({ key: 'v:鏡音リン・レン', label: '鏡音リン・レン', songs: rinlen });
      continue;
    }
    used.add(v);
    const list = songs.filter((s) => s.vocals?.includes(v));
    if (list.length >= minSongs) groups.push({ key: `v:${v}`, label: v, songs: list });
  }
  return [{ key: 'all', label: '全曲', songs }, ...groups];
}

/** 解放の順番と必要なかけら。最初は 10 連、そのあとボーカル別パックを曲数の多い順に */
export function makeUnlocks(packs) {
  return [
    { id: 'ten', name: '10連', cost: 100, note: '10 枚まとめて引ける。10 枚目は SR 以上' },
    ...packs
      .filter((p) => p.key !== 'all')
      .map((p, i) => ({ id: p.key, name: `${p.label}パック`, cost: 150 + i * 60, note: `${p.label}の歌声の曲だけが出る（${p.songs.length} 曲）`, pack: p })),
  ];
}

export const isUnlocked = (id) => id === 'all' || S.unlocked.includes(id);

/** 日替わりのピックアップ P（2 曲以上ある P から、日付で決まる） */
export function pickupOf(songs, date = dayKey()) {
  const count = {};
  for (const s of songs) count[s.producer] = (count[s.producer] || 0) + 1;
  const ps = Object.keys(count)
    .filter((p) => count[p] >= 2)
    .sort();
  if (!ps.length) return null;
  let h = 2166136261;
  for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ps[(h >>> 0) % ps.length];
}

export function createGame(songs, packs) {
  const pickup = pickupOf(songs);
  const poolCache = new Map();
  const poolsOf = (pack) => {
    if (!poolCache.has(pack.key)) poolCache.set(pack.key, makePools(pack.songs));
    return poolCache.get(pack.key);
  };

  function one(pools, minRank = 0) {
    let min = minRank;
    const pityHit = S.pity >= PITY - 1;
    if (pityHit) min = Math.max(min, rank(PITY_TIER));
    const tier = pickTier(pools, min);
    const song = pickSong(pools[tier], pickup);
    S.pity = rank(tier) >= rank(PITY_TIER) ? 0 : S.pity + 1;
    return { song, pityHit };
  }

  function record(song) {
    const dup = Boolean(S.owned[song.id]);
    S.owned[song.id] = (S.owned[song.id] || 0) + 1;
    S.pulls += 1;
    const shards = BASE_SHARDS + (dup ? DUP_SHARDS[song.rarity] : 0);
    S.shards += shards;
    if (!dup && !S.newIds.includes(song.id)) S.newIds.push(song.id);
    return { song, fresh: !dup, shards };
  }

  return {
    pickup,
    poolsOf,
    /** kind: 'single' | 'ten'。10 連が未解放なら null */
    draw(kind, pack) {
      if (kind === 'ten' && !isUnlocked('ten')) return null;
      if (!isUnlocked(pack.key)) return null;
      const pools = poolsOf(pack);
      const n = kind === 'ten' ? 10 : 1;
      const out = [];
      for (let i = 0; i < n; i++) {
        const last = kind === 'ten' && i === n - 1;
        const { song, pityHit } = one(pools, last ? rank(TEN_TIER) : 0);
        out.push({ ...record(song), pityHit });
      }
      save();
      return out;
    },
    unlock(u) {
      if (isUnlocked(u.id) || S.shards < u.cost) return false;
      S.shards -= u.cost;
      S.unlocked.push(u.id);
      save();
      return true;
    },
    exchange(song) {
      const cost = SHARD_COST[song.rarity];
      if (S.owned[song.id] || S.shards < cost) return false;
      S.shards -= cost;
      S.owned[song.id] = 1;
      if (!S.newIds.includes(song.id)) S.newIds.push(song.id);
      save();
      return true;
    },
  };
}
