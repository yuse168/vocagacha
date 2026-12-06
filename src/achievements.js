// 実績・称号・カードの枠。状態から毎回計算し、新しく達成したものだけ返す。
import { S, save } from './store.js';
import { ORDER } from './rarity.js';

export const FRAMES = [
  { key: 'plain', name: '墨', need: null },
  { key: 'red', name: '朱', need: 'streak7', hint: '7 日連続で遊ぶ' },
  { key: 'gold', name: '金', need: 'pcomp1', hint: 'P を 1 人コンプする' },
  { key: 'ink', name: '銀', need: 'pulls300', hint: '合計 300 枚引く' },
  { key: 'holo', name: '虹', need: 'tier-LR', hint: 'LR をすべて集める' },
];

export function achievementList(songs) {
  const n = songs.length;
  const own = songs.filter((s) => S.owned[s.id]).length;
  const byP = {};
  for (const s of songs) (byP[s.producer] ||= []).push(s);
  const pcomps = Object.entries(byP).filter(([, l]) => l.length >= 2 && l.every((s) => S.owned[s.id]));

  const list = [
    { id: 'first', name: '初めての 1 枚', title: 'はじめまして', done: S.pulls >= 1 },
    { id: 'pulls100', name: '合計 100 枚', title: '常連', done: S.pulls >= 100 },
    { id: 'pulls300', name: '合計 300 枚', title: 'ガチャの住人', done: S.pulls >= 300 },
    { id: 'streak3', name: '3 日連続', title: '三日坊主じゃない', done: S.login.streak >= 3 },
    { id: 'streak7', name: '7 日連続', title: '毎日ボカロ', done: S.login.streak >= 7 },
    { id: 'unlockTen', name: '10連を解放', title: 'まとめ引き', done: S.unlocked.includes('ten') },
    { id: 'packs3', name: 'ボーカル別パックを 3 つ解放', title: '歌声めぐり', done: S.unlocked.filter((x) => x.startsWith('v:')).length >= 3 },
    { id: 'list1', name: 'マイリストに曲を入れる', title: '好きな曲がある', done: (S.mylist || []).length >= 1 },
    { id: 'oshi5', name: '推しレベル 5', title: '育て中', done: Object.values(S.oshiLv || {}).some((v) => v >= 5) },
    { id: 'oshiMax', name: '推しレベル MAX', title: '最推し', done: Object.values(S.oshiLv || {}).some((v) => v >= 10) },
    { id: 'firstUR', name: 'UR 以上を引く', title: '3,000 万回の重み', done: songs.some((s) => ['UR', 'LR', 'GOD'].includes(s.rarity) && S.owned[s.id]) },
    { id: 'firstLR', name: 'LR 以上を引く', title: '1 億回の重み', done: songs.some((s) => ['LR', 'GOD'].includes(s.rarity) && S.owned[s.id]) },
    { id: 'firstGOD', name: 'GOD を引く', title: '神曲', done: songs.some((s) => s.rarity === 'GOD' && S.owned[s.id]) },
    { id: 'z25', name: '図鑑 25%', title: '収集家見習い', done: own / n >= 0.25 },
    { id: 'z50', name: '図鑑 50%', title: '収集家', done: own / n >= 0.5 },
    { id: 'z100', name: '図鑑コンプ', title: 'ボカロ全集', done: own === n },
    { id: 'pcomp1', name: 'P を 1 人コンプ', title: '推し活', done: pcomps.length >= 1 },
  ];
  for (const k of ORDER) {
    const pool = songs.filter((s) => s.rarity === k);
    if (!pool.length) continue;
    list.push({ id: `tier-${k}`, name: `${k} をすべて`, title: `${k} マスター`, badge: k, done: pool.every((s) => S.owned[s.id]) });
  }
  for (const [p, l] of Object.entries(byP)) {
    if (l.length < 2) continue;
    list.push({ id: `p:${p}`, name: `${p} コンプ（${l.length} 曲）`, title: `${p} コンプ`, producer: p, done: l.every((s) => S.owned[s.id]) });
  }
  return list;
}

/** 新しく達成した実績を記録して返す */
export function checkAchievements(songs) {
  const got = [];
  for (const a of achievementList(songs)) {
    if (a.done && !S.earned.includes(a.id)) {
      S.earned.push(a.id);
      got.push(a);
    }
  }
  if (got.length) save();
  return got;
}

export const frameUnlocked = (f) => !f.need || S.earned.includes(f.need);
