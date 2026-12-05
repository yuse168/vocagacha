// 図鑑と設定は、その人のブラウザーにだけ保存する（登録なし）。読めなくても遊べる。
const KEY = 'vocagacha:v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { owned: {}, pulls: 0, sound: true };
}

const state = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
}

export const store = {
  get pulls() {
    return state.pulls;
  },
  get sound() {
    return state.sound !== false;
  },
  set sound(v) {
    state.sound = v;
    save();
  },
  has: (id) => Boolean(state.owned[id]),
  count: (id) => state.owned[id] || 0,
  ownedCount: (songs) => songs.filter((s) => state.owned[s.id]).length,
  /** 引いた曲を記録し、初めての曲かどうかを返す */
  add(songs) {
    const fresh = songs.map((s) => !state.owned[s.id]);
    const seen = new Set();
    songs.forEach((s, i) => {
      if (seen.has(s.id)) fresh[i] = false;
      seen.add(s.id);
      state.owned[s.id] = (state.owned[s.id] || 0) + 1;
    });
    state.pulls += songs.length;
    save();
    return fresh;
  },
};
