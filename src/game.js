// 1 日のパック・ログインボーナス・天井・かけら・ピックアップ。すべて端末の中だけで計算する。
import { S, save } from './store.js';
import { makePools, pickTier, pickSong, rank, ORDER } from './rarity.js';

export const DAILY = { single: 5, ten: 1 };
export const PITY = 50; // この回数 SSR 以上が出なければ、次は SSR 以上
export const SHARD_GAIN = { N: 1, R: 3, SR: 8, SSR: 20, UR: 50 }; // ダブり 1 枚で増えるかけら
export const SHARD_COST = { N: 15, R: 40, SR: 100, SSR: 250, UR: 600 }; // 交換に要るかけら
export const LOGIN_SHARDS = 10;

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};

export function msToReset() {
  const n = new Date();
  const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  return t - n;
}

/** 日付が変わっていたら、パックを回復し、ログインボーナスを渡す。その日初めてなら内容を返す */
export function checkIn() {
  const today = dayKey();
  if (S.daily.date === today) return null;
  S.daily = { date: today, ...DAILY };
  S.login.streak = S.login.last === yesterday() ? S.login.streak + 1 : 1;
  S.login.last = today;
  S.login.days += 1;
  const reward = { streak: S.login.streak, shards: LOGIN_SHARDS, single: 0, ten: 0 };
  if (S.login.streak % 7 === 0) reward.ten = 1;
  else if (S.login.streak % 3 === 0) reward.single = 2;
  S.shards += reward.shards;
  S.bonus.single += reward.single;
  S.bonus.ten += reward.ten;
  save();
  return reward;
}

export const left = (kind) => S.daily[kind] + S.bonus[kind];

function consume(kind) {
  if (S.daily[kind] > 0) S.daily[kind] -= 1;
  else if (S.bonus[kind] > 0) S.bonus[kind] -= 1;
  else return false;
  return true;
}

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

export function createGame(songs) {
  const pools = makePools(songs);
  const pickup = pickupOf(songs);

  function one(minRank = 0) {
    let min = minRank;
    const pityHit = S.pity >= PITY - 1;
    if (pityHit) min = Math.max(min, rank('SSR'));
    const tier = pickTier(pools, min);
    const song = pickSong(pools[tier], pickup);
    S.pity = rank(tier) >= rank('SSR') ? 0 : S.pity + 1;
    return { song, pityHit };
  }

  function record(song) {
    const dup = Boolean(S.owned[song.id]);
    S.owned[song.id] = (S.owned[song.id] || 0) + 1;
    S.pulls += 1;
    let shards = 0;
    if (dup) {
      shards = SHARD_GAIN[song.rarity];
      S.shards += shards;
    } else if (!S.newIds.includes(song.id)) S.newIds.push(song.id);
    return { song, fresh: !dup, shards };
  }

  return {
    pools,
    pickup,
    /** kind: 'single' | 'ten'。残りが無ければ null */
    draw(kind) {
      if (!consume(kind)) return null;
      const n = kind === 'ten' ? 10 : 1;
      const out = [];
      for (let i = 0; i < n; i++) {
        const last = kind === 'ten' && i === n - 1;
        const { song, pityHit } = one(last ? rank('SR') : 0);
        out.push({ ...record(song), pityHit });
      }
      save();
      return out;
    },
    exchangeCost: (song) => SHARD_COST[song.rarity],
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

export { ORDER };
