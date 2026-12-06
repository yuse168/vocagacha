// YouTube Data API v3（videos.list part=snippet,statistics）で再生数を取り直し、src/data/songs.json を作る。
// 使い方：YOUTUBE_API_KEY を環境変数に入れて  node scripts/fetch_stats.mjs
// 入力：data/sample_songs.json（id・title・producer）。HTML のスクレイピングはしない。
// 1 回の実行で消費するクォータは 50 曲あたり 1 単位。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readVocals } from './vocals.mjs';

const key = process.env.YOUTUBE_API_KEY;
if (!key) {
  console.error('YOUTUBE_API_KEY が環境変数にありません。');
  process.exit(1);
}

// 見本の 60 曲と、oEmbed で確かめた候補（data/candidates.json）をまとめて取る
const read = (f) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  } catch {
    return [];
  }
};
const list = [...read('sample_songs.json'), ...read('candidates.json'), ...read('candidates2.json'), ...read('candidates3.json'), ...read('candidates4.json'), ...read('candidates5.json'), ...read('candidates6.json')]; // candidates6 はイベント達成後にできる
const manual = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../data/vocals_manual.json', import.meta.url), 'utf8'));
  } catch {
    return {};
  }
})();
const byId = new Map(list.map((s) => [s.id, s]));
const ids = [...byId.keys()];
const out = [];
const dropped = [];

for (let i = 0; i < ids.length; i += 50) {
  const chunk = ids.slice(i, i + 50);
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'snippet,statistics,status');
  url.searchParams.set('id', chunk.join(','));
  url.searchParams.set('key', key);
  const res = await fetch(url);
  if (!res.ok) {
    // 念のため、エラー本文にキーが含まれていても伏せる
    console.error(`API エラー ${res.status}: ${(await res.text()).split(key).join('***').slice(0, 500)}`);
    process.exit(1);
  }
  const json = await res.json();
  const got = new Set();
  for (const v of json.items || []) {
    got.add(v.id);
    const src = byId.get(v.id);
    if (!v.status?.embeddable) {
      dropped.push(`${v.id} 埋め込み不可`);
      continue;
    }
    let voc = readVocals(v.snippet.title, v.snippet.description);
    if (!voc.vocals.length && manual[v.id]) voc = { vocals: manual[v.id].vocals, source: 'manual', hint: '' };
    // VocaDB（公開データベース）の歌声のクレジット。動画にクレジットが無いときだけ使う
    if (!voc.vocals.length && src.vocadbVocals?.length) voc = { vocals: src.vocadbVocals, source: 'vocadb', hint: '' };
    out.push({
      id: v.id,
      title: src.title,
      producer: src.producer,
      channel: v.snippet.channelTitle,
      views: Number(v.statistics.viewCount || 0),
      vocals: voc.vocals, // 空なら画面では「その他」
      // 取得元：youtube-title／youtube-description（API の snippet）、manual（data/vocals_manual.json）、none
      vocalSource: !voc.source ? 'none' : ['manual', 'vocadb'].includes(voc.source) ? voc.source : `youtube-${voc.source}`,
      vocalHint: voc.hint.slice(0, 40),
      // タイトルのクレジットで決まらなかった曲は「不確か」。画面の「ボーカルが違う？」で提案を集める対象
      // VocaDB の歌声クレジットも、動画で確かめていないので「不確か」に入れる
      vocalCheck: voc.source !== 'title' && voc.source !== 'manual',
    });
  }
  for (const id of chunk) if (!got.has(id)) dropped.push(`${id} 非公開・削除`);
}

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
// 日本時間の日付で記録する（画面は「○年○月○日時点」と出す）
const fetchedAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
writeFileSync(
  new URL('../src/data/songs.json', import.meta.url),
  JSON.stringify({ source: 'youtube-data-api', fetchedAt, songs: out }, null, 1) + '\n'
);
console.log(`songs.json: ${out.length} 曲（${fetchedAt} 取得）`);
if (dropped.length) console.log('除外：\n' + dropped.join('\n'));
