// 公式チャンネルの投稿一覧から、まだ入っていない公式 MV の候補を集める（YouTube Data API。search は使わない）。
// 使い方：YOUTUBE_API_KEY を環境変数に入れて node scripts/harvest_channels.mjs
// 1) 今入っている曲の動画から、チャンネル ID と P 名の対応を作る（videos.list：50 本で 1 単位）
// 2) 各チャンネルの「アップロード」再生リストを全部たどる（playlistItems.list：50 本で 1 単位）
// 3) 動画の詳細（再生数・長さ・タイトル・説明文）を videos.list でまとめて取る
// 4) 歌ってみた・ライブ・Shorts・告知・カラオケなどを外し、ボーカルのクレジットがある 10 万回以上の曲だけ残す
// 出力：data/harvest.json（候補と、外した理由の数）。ここではまだ採用しない（pick_harvest.mjs で選ぶ）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readVocals } from './vocals.mjs';

const key = process.env.YOUTUBE_API_KEY;
if (!key) {
  console.error('YOUTUBE_API_KEY が環境変数にありません。');
  process.exit(1);
}
let units = 0;
async function api(path, params) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('key', key);
  for (let t = 0; t < 3; t++) {
    const res = await fetch(url);
    units += 1;
    if (res.ok) return res.json();
    const body = (await res.text()).split(key).join('***');
    if (res.status === 403 && /quota/i.test(body)) throw new Error('クォータの上限に達しました。明日続けてください。');
    if (res.status === 404) return { items: [] };
    if (t === 2) throw new Error(`API ${res.status}: ${body.slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 1000 * (t + 1)));
  }
}
const read = (f) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  } catch {
    return [];
  }
};

const existing = [
  ...read('sample_songs.json'), ...read('candidates.json'), ...read('candidates2.json'), ...read('candidates3.json'),
  ...read('cand_2007_2010.json'), ...read('cand_2011_2014.json'), ...read('cand_2015_2018.json'), ...read('cand_2019_2022.json'), ...read('cand_2023_2026.json'),
];
const haveIds = new Set(existing.map((s) => s.id));
// イベント用：MIN_VIEWS=50000 で下限を変える。REUSE_RAW=1 なら、前に取った data/harvest_raw.json を使い API を呼ばない
const MIN_VIEWS = Number(process.env.MIN_VIEWS || 100_000);
const RAWF = new URL('../data/harvest_raw.json', import.meta.url);
const reuse = process.env.REUSE_RAW === '1' && existsSync(RAWF);
const cached = reuse ? JSON.parse(readFileSync(RAWF, 'utf8')) : null;

// 1) チャンネル → P 名
const chan = new Map(); // channelId → { title, producers: Map(name→count) }
if (cached) for (const [k, title, prods] of cached.chan) chan.set(k, { title, producers: new Map(prods) });
for (let i = 0; !cached && i < existing.length; i += 50) {
  const ids = existing.slice(i, i + 50).map((s) => s.id);
  const j = await api('videos', { part: 'snippet', id: ids.join(','), maxResults: 50 });
  for (const v of j.items || []) {
    const s = existing.find((x) => x.id === v.id);
    const c = chan.get(v.snippet.channelId) || { title: v.snippet.channelTitle, producers: new Map() };
    c.producers.set(s.producer, (c.producers.get(s.producer) || 0) + 1);
    chan.set(v.snippet.channelId, c);
  }
}
console.log(`チャンネル ${chan.size} 個（${units} 単位）`);

// 2) アップロード一覧
const uploads = cached ? cached.uploads : []; // { id, channelId }
for (const [cid] of cached ? [] : chan) {
  let token = '';
  let pages = 0;
  do {
    const j = await api('playlistItems', { part: 'contentDetails', playlistId: `UU${cid.slice(2)}`, maxResults: 50, ...(token ? { pageToken: token } : {}) });
    for (const it of j.items || []) uploads.push({ id: it.contentDetails.videoId, channelId: cid });
    token = j.nextPageToken || '';
    pages++;
  } while (token && pages < 40); // 1 チャンネル 2,000 本まで
}
console.log(`投稿 ${uploads.length} 本（${units} 単位）`);

// 3) 詳細
const fresh = uploads.filter((u) => !haveIds.has(u.id));
const vids = cached ? cached.vids : [];
for (let i = 0; !cached && i < fresh.length; i += 50) {
  const part = fresh.slice(i, i + 50);
  const j = await api('videos', { part: 'snippet,statistics,contentDetails,status', id: part.map((u) => u.id).join(','), maxResults: 50 });
  for (const v of j.items || []) vids.push(v);
}
console.log(`詳細 ${vids.length} 本（${units} 単位）`);

const upOwner = new Map(uploads.map((u) => [u.id, u.channelId]));
if (!cached) writeFileSync(RAWF, JSON.stringify({ chan: [...chan].map(([k, v]) => [k, v.title, [...v.producers]]), uploads, vids }));
// 4) 絞り込み
const NG = /歌ってみた|歌わせて|cover|カバー|ライブ|live\b|生放送|配信|shorts?\b|#shorts|teaser|ティザー|告知|予告|trailer|xfd|クロスフェード|crossfade|試聴|digest|ダイジェスト|off ?vocal|instrumental|inst\.|karaoke|カラオケ|本人歌唱|self ?cover|歌いました|sung by|メドレー|medley|remix|リミックス|弾いてみた|叩いてみた|踊ってみた|piano ver|acoustic|アコースティック|english ver|英語版|lyric video|リリックビデオ|making|メイキング|interview|インタビュー|コメント|トーク|talk|お知らせ|発売|アルバム|album|ep\b|full ?album|作業用|耐久|loop|ループ|\b1 ?hour|chorus ver|合唱/i;
const reasons = {};
const out = [];
const iso = (d) => {
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || [];
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
};
for (const v of vids) {
  const t = v.snippet.title;
  const sec = iso(v.contentDetails.duration);
  const views = Number(v.statistics.viewCount || 0);
  let why = null;
  if (!v.status.embeddable) why = '埋め込み不可';
  else if (views < MIN_VIEWS) why = `${MIN_VIEWS / 10000}万回未満`;
  else if (sec < 90) why = '短い（Shorts・告知）';
  else if (sec > 600) why = '長い（ライブ・まとめ）';
  else if (NG.test(t)) why = 'タイトルが歌ってみた・ライブ・告知など';
  const voc = readVocals(t, v.snippet.description);
  if (!why && !voc.vocals.length) why = 'ボーカルのクレジットなし';
  if (why) {
    reasons[why] = (reasons[why] || 0) + 1;
    continue;
  }
  const c = chan.get(v.snippet.channelId) || chan.get(upOwner.get(v.id));
  if (!c) {
    reasons['チャンネル不明'] = (reasons['チャンネル不明'] || 0) + 1;
    continue;
  }
  const producer = [...c.producers.entries()].sort((a, b) => b[1] - a[1])[0][0];
  out.push({
    id: v.id,
    rawTitle: t,
    producer,
    channel: v.snippet.channelTitle,
    channelId: v.snippet.channelId,
    views,
    year: Number(v.snippet.publishedAt.slice(0, 4)),
    sec,
    vocals: voc.vocals,
    vocalSource: voc.source,
  });
}
writeFileSync(new URL('../data/harvest.json', import.meta.url), JSON.stringify({ units, reasons, items: out }, null, 1) + '\n');
console.log(`候補 ${out.length} 本・使った単位 ${units}`);
console.log('外した理由', reasons);
