// 遊んだ記録は、その人のブラウザー（localStorage）にだけ保存する。登録・サーバーなし。
// 読めない・書けない環境でも、その場の記録で遊べるようにする。
const KEY = 'vocagacha:v2';
const OLD = 'vocagacha:v1';

const fresh = () => ({
  owned: {}, // 曲 ID → 引いた回数
  pulls: 0,
  sound: true,
  haptics: true,
  shards: 0, // かけら
  pity: 0, // SSR 以上が出ていない連続回数
  mylist: [], // マイリスト [{ id, at }]
  oshiLv: {}, // 推しレベル（曲 ID → 1〜10）。マイリストから外しても残る
  unlocked: [], // かけらで解放したもの（'ten'、'v:初音ミク' など）
  pack: 'all', // いま選んでいるパック
  login: { last: '', streak: 0, days: 0 },
  fav: null, // 推しカード
  title: null, // 表示する称号（実績 ID）
  frame: 'plain',
  earned: [], // 達成した実績 ID
  tutorial: false,
  newIds: [], // 図鑑でまだ見ていない新しい曲
});

function load() {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
    const old = localStorage.getItem(OLD);
    if (old) {
      const o = JSON.parse(old);
      return { ...base, owned: o.owned || {}, pulls: o.pulls || 0, sound: o.sound !== false, tutorial: true };
    }
  } catch {}
  return base;
}

export const S = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {}
}

export const owns = (id) => Boolean(S.owned[id]);
export const ownedCount = (songs) => songs.filter((s) => S.owned[s.id]).length;
