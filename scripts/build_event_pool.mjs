// イベント（みんなで 10,000 回→3,000 曲追加）の「追加待ちの曲」を data/event_pool.json にまとめる。
// サイトのファイル（public/songs.json）には入れない。達成したら scripts/release_event.mjs で本編に足す（README 参照）。
// 入力：data/event_pool_vocadb.json（harvest_vocadb.mjs、MIN_VIEWS=50000）・data/event_pool_channels.json（pick_harvest.mjs）・data/harvest.json（ボーカル）
// 使い方：node scripts/build_event_pool.mjs [曲数=3000]
import { readFileSync, writeFileSync } from 'node:fs';
import { readVocals } from './vocals.mjs';

const N = Number(process.argv[2] || 3000);
const read = (f) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  } catch {
    return [];
  }
};
const harvest = new Map((read('harvest.json').items || []).map((s) => [s.id, s]));
const all = [
  ...read('event_pool_vocadb.json').map((s) => {
    const t = readVocals(s.oembedTitle || '', '');
    const vocals = t.vocals.length ? t.vocals : s.vocadbVocals || [];
    return {
      id: s.id, title: s.title.trim(), producer: s.producer.trim(), channel: s.channel, views: s.views, year: s.year,
      vocals, vocalSource: t.vocals.length ? 'youtube-title' : vocals.length ? 'vocadb' : 'none', vocalCheck: !t.vocals.length, from: 'vocadb',
    };
  }),
  ...read('event_pool_channels.json').map((s) => {
    const h = harvest.get(s.id) || {};
    return {
      id: s.id, title: s.title.trim(), producer: s.producer.trim(), channel: s.channel, views: s.views ?? h.views, year: s.year ?? h.year,
      vocals: h.vocals || [], vocalSource: h.vocalSource ? `youtube-${h.vocalSource}` : 'none', vocalCheck: h.vocalSource !== 'title', from: 'channel',
      ...(s.titleCheck ? { titleCheck: true } : {}),
    };
  }),
];
// 重なりを除く
const seen = new Set();
// 製品の紹介・デモ動画は曲ではないので外す
const NOT_SONG = /walkthrough|new features|demo song|デモソング|製品紹介|紹介動画|サンプル|sample voice|ボイスサンプル/i;
const uniq = all.filter((s) => !seen.has(s.id) && seen.add(s.id) && s.views >= 50_000 && !NOT_SONG.test(s.title));
// 年ごとに順番に 1 曲ずつ取って N 曲に（新しい年の曲に偏らないように）
const byYear = new Map();
for (const s of uniq) (byYear.get(s.year) || byYear.set(s.year, []).get(s.year)).push(s);
for (const l of byYear.values()) l.sort((a, b) => b.views - a.views);
const years = [...byYear.keys()].sort();
const out = [];
for (let i = 0; out.length < N; i++) {
  let any = false;
  for (const y of years) {
    const l = byYear.get(y);
    if (i < l.length) {
      any = true;
      out.push(l[i]);
      if (out.length >= N) break;
    }
  }
  if (!any) break;
}
const fetchedAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
writeFileSync(
  new URL('../data/event_pool.json', import.meta.url),
  JSON.stringify({ event: 'songs3000', note: '追加待ちの曲。イベント達成まで公開しない（サイトは読み込まない）。', minViews: 50_000, fetchedAt, songs: out }, null, 1) + '\n'
);
const T = [['GOD', 1.5e8], ['LR', 1e8], ['UR', 3e7], ['SSR', 1e7], ['SR', 3e6], ['HR', 1e6], ['R', 3e5], ['N', 1e5], ['N（5万〜10万）', 5e4]];
const c = {};
for (const s of out) {
  const t = T.find(([, m]) => s.views >= m)[0];
  c[t] = (c[t] || 0) + 1;
}
const ey = {};
for (const s of out) {
  const b = s.year <= 2010 ? '2007-10' : s.year <= 2014 ? '2011-14' : s.year <= 2018 ? '2015-18' : s.year <= 2022 ? '2019-22' : '2023-26';
  ey[b] = (ey[b] || 0) + 1;
}
const vc = {};
for (const s of out) for (const v of s.vocals) vc[v] = (vc[v] || 0) + 1;
console.log(`event_pool.json: ${out.length} 曲（候補 ${uniq.length}）・P ${new Set(out.map((s) => s.producer)).size} 人`);
console.log('ランク', JSON.stringify(c));
console.log('年代', JSON.stringify(ey));
console.log('ボーカル', Object.entries(vc).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${k}:${v}`).join(' '));
console.log('不確かなボーカル', out.filter((s) => s.vocalCheck).length, '曲名要確認', out.filter((s) => s.titleCheck).length);
