// VocaDB の公開 API（https://vocadb.net/api）から、公式（Original）の YouTube 動画がある曲を年ごとに集め、
// YouTube Data API の videos.list（50 本で 1 単位。search は使わない）で再生数・チャンネル・長さを確かめて、新しく入れる曲を選ぶ。
// 使い方：YOUTUBE_API_KEY を環境変数に入れて node scripts/harvest_vocadb.mjs [目標=1100] [P の上限=12]
// 出力：data/candidates5.json（fetch_stats.mjs が読む）。VocaDB の生データは data/vocadb_raw.json（git には入れない）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readVocals } from './vocals.mjs';

const GOAL = Number(process.argv[2] || 1100);
const CAP = Number(process.argv[3] || 12);
// イベント用（追加待ちの曲）：MIN_VIEWS=50000 OUT=event_pool_vocadb.json のように変える
const MIN_VIEWS = Number(process.env.MIN_VIEWS || 100_000);
const OUT = process.env.OUT || 'candidates5.json';
const key = process.env.YOUTUBE_API_KEY;
if (!key) {
  console.error('YOUTUBE_API_KEY が環境変数にありません。');
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { 'User-Agent': 'vocagacha-data/1.0 (non-commercial fan site; contact via github.com/yuse168/vocagacha)' };

// 1) VocaDB：年ごとに評価の高い順。古い年（〜2018）は多めに取って、新しい曲に偏らないように
const RAW = new URL('../data/vocadb_raw.json', import.meta.url);
let raw = existsSync(RAW) ? JSON.parse(readFileSync(RAW, 'utf8')) : null;
if (!raw) {
  raw = [];
  for (let y = 2007; y <= 2026; y++) {
    const want = Number(process.env.VOCADB_PER_YEAR || 0) || (y <= 2018 ? 600 : 350);
    for (let start = 0; start < want; start += 50) {
      const u = new URL('https://vocadb.net/api/songs');
      Object.entries({
        songTypes: 'Original', onlyWithPvs: 'true', pvServices: 'Youtube', sort: 'RatingScore', maxResults: 50, start,
        fields: 'PVs,Artists', lang: 'Japanese', afterDate: `${y}-01-01`, beforeDate: `${y + 1}-01-01`,
      }).forEach(([k, v]) => u.searchParams.set(k, v));
      const r = await fetch(u, { headers: UA });
      if (!r.ok) {
        console.error('VocaDB', r.status, y, start);
        await sleep(3000);
        continue;
      }
      const j = await r.json();
      for (const s of j.items) {
        const pvs = (s.pvs || []).filter((p) => p.service === 'Youtube' && p.pvType === 'Original' && !/- Topic$/.test(p.author || ''));
        if (!pvs.length) continue;
        raw.push({
          vdb: s.id,
          name: s.name,
          year: y,
          producers: (s.artists || []).filter((a) => /Producer/.test(a.categories)).map((a) => a.name),
          vocalists: (s.artists || []).filter((a) => /Vocalist/.test(a.categories)).map((a) => a.name),
          // 歌声の種類（Vocaloid・UTAU・CeVIO・SynthesizerV など合成音声か、OtherVocalist などの人か）
          vocalistTypes: (s.artists || []).filter((a) => /Vocalist/.test(a.categories)).map((a) => a.artist?.artistType || 'Unknown'),
          pvs: pvs.map((p) => p.pvId),
        });
      }
      if (j.items.length < 50) break;
      await sleep(800); // VocaDB に負担をかけない
    }
    console.log(`VocaDB ${y}: 累計 ${raw.length} 曲`);
  }
  writeFileSync(RAW, JSON.stringify(raw));
}

// 2) YouTube：候補の動画をまとめて確かめる
let units = 0;
const ids = [...new Set(raw.flatMap((s) => s.pvs))];
const info = new Map();
for (let i = 0; i < ids.length; i += 50) {
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'snippet,statistics,contentDetails,status');
  url.searchParams.set('id', ids.slice(i, i + 50).join(','));
  url.searchParams.set('key', key);
  const res = await fetch(url);
  units++;
  if (!res.ok) {
    const body = (await res.text()).split(key).join('***');
    if (/quota/i.test(body)) {
      console.error(`クォータの上限に達しました（${units} 単位）。明日、同じコマンドで続きから（VocaDB の分は保存済み）。`);
      process.exit(2);
    }
    throw new Error(body.slice(0, 300));
  }
  for (const v of (await res.json()).items || []) info.set(v.id, v);
}
console.log(`YouTube 動画 ${info.size} 本を確認（${units} 単位）`);

// 3) 選ぶ
const read = (f) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  } catch {
    return [];
  }
};
const now = JSON.parse(readFileSync(new URL('../src/data/songs.json', import.meta.url), 'utf8')).songs;
const allCand = ['sample_songs.json', 'candidates.json', 'candidates2.json', 'candidates3.json', 'candidates4.json'].flatMap(read);
const pN = (p) => String(p).normalize('NFKC').toLowerCase().replace(/\s|p$/g, '');
const tN = (t) =>
  String(t).normalize('NFKC').toLowerCase().replace(/[\(（\[【].*?[\)）\]】]/g, '').replace(/[\s\-_・~〜!！?？.,、。'"’”「」『』/／|｜&＆:：♪☆★*＊]/g, '');
const haveIds = new Set([...now.map((s) => s.id), ...allCand.map((s) => s.id)]);
const seen = new Set(now.map((s) => `${tN(s.title)}|${pN(s.producer)}`));
const count = {};
for (const s of now.filter((x) => x.views >= 100_000)) count[pN(s.producer)] = (count[pN(s.producer)] || 0) + 1;

const NG = /歌ってみた|cover|カバー|ライブ|\blive\b|live ?ver|short ver|shorts|teaser|予告|告知|trailer|xfd|クロスフェード|off ?vocal|instrumental|karaoke|カラオケ|本人歌唱|self ?cover|remix|リミックス|メドレー|medley|full ?album|作業用|耐久|CV[：:]|（CV/i;
const sec = (d) => {
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || [];
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
};
const reasons = {};
const skip = (w) => (reasons[w] = (reasons[w] || 0) + 1);
// VocaDB の P 名を、こちらの表記にそろえる（両方にある動画から対応を作る。例：ナブナ → n-buna）
const ourById = new Map([...allCand, ...now].map((s) => [s.id, s.producer]));
const pMap = new Map();
for (const s of raw) {
  const ours = s.pvs.map((id) => ourById.get(id)).find(Boolean);
  if (ours && s.producers[0] && !pMap.has(s.producers[0])) pMap.set(s.producers[0], ours);
}
const byYear = new Map();
for (const s of raw) {
  const producer = pMap.get(s.producers[0]) || s.producers[0];
  if (!producer) {
    skip('P が書かれていない');
    continue;
  }
  if (s.producers.length > 2) {
    skip('P が 3 人以上（合作）');
    continue;
  }
  // 公式の動画が複数あれば、再生数のいちばん多いもの
  const vids = s.pvs.map((id) => info.get(id)).filter(Boolean).sort((a, b) => Number(b.statistics.viewCount || 0) - Number(a.statistics.viewCount || 0));
  const v = vids[0];
  if (!v) {
    skip('動画が見つからない（削除・非公開）');
    continue;
  }
  const views = Number(v.statistics.viewCount || 0);
  const t = v.snippet.title;
  if (/- Topic$/.test(v.snippet.channelTitle)) skip('自動生成の Topic');
  else if (!v.status.embeddable) skip('埋め込み不可');
  else if (views < MIN_VIEWS) skip(`${MIN_VIEWS / 10000}万回未満`);
  else if (sec(v.contentDetails.duration) < 90 || sec(v.contentDetails.duration) > 600) skip('短い・長い');
  else if (NG.test(t)) skip('タイトルが歌ってみた・ライブなど');
  else {
    // 人の歌い手が 1 人でも入っている曲は入れない（合成音声の曲だけ）
    // 歌声がすべて合成音声の種類のときだけ（P 本人の声などが入る曲も外す）
    const SYNTH_TYPE = /^(Vocaloid|UTAU|CeVIO|SynthesizerV|OtherVoiceSynthesizer|Voiceroid|NEUTRINO|VoiSona|NewType|ACEVirtualSinger|AIVOICE|VOICEVOX|Voicepeak)$/i;
    if (!s.vocalistTypes?.length || !s.vocalistTypes.every((t) => SYNTH_TYPE.test(t))) {
      skip('人の歌い手が入っている・歌声の種類が不明');
      continue;
    }
    // VocaDB の表記ゆれを、こちらのボーカル名にそろえる
    const ALIAS = [[/^グミ|megpoid/i, 'GUMI'], [/フラワ|^flower/i, 'v flower'], [/^イア$/, 'IA'], [/^メイコ$/, 'MEIKO'], [/^カイト$/, 'KAITO'], [/^ミク/, '初音ミク'], [/^リン$/, '鏡音リン'], [/^レン$/, '鏡音レン'], [/^ルカ$/, '巡音ルカ'], [/^テト/, '重音テト'], [/^ゆかり|結月ゆかり/, '結月ゆかり'], [/^ウナ|音街ウナ/, '音街ウナ']];
    const names = s.vocalists.map((n) => ALIAS.find(([re]) => re.test(n))?.[1] || n);
    const voc = readVocals(names.join(' / '), '');
    const vocTitle = readVocals(t, '');
    const vocals = voc.vocals.length ? voc.vocals : vocTitle.vocals;
    if (!s.vocalists.length) {
      skip('VocaDB に歌声の記録がない');
      continue;
    }
    if (!byYear.has(s.year)) byYear.set(s.year, []);
    byYear.get(s.year).push({
      id: v.id,
      title: s.name,
      producer,
      channel: v.snippet.channelTitle,
      oembedTitle: t,
      year: s.year,
      found: 'vocadb',
      vocadbId: s.vdb,
      vocadbVocals: vocals,
      ...(vocals.length ? {} : { vocalCheck: true }),
      views,
    });
    continue;
  }
}

// 年ごとに順番に 1 曲ずつ取り、古い年と新しい年が同じくらい入るように
const picked = [];
const add = (s) => {
  if (haveIds.has(s.id)) return skip('既にある動画');
  const k = `${tN(s.title)}|${pN(s.producer)}`;
  if (seen.has(k)) return skip('同じ曲が既にある');
  if ((count[pN(s.producer)] || 0) >= CAP) return skip(`P の上限 ${CAP} 曲`);
  seen.add(k);
  haveIds.add(s.id);
  count[pN(s.producer)] = (count[pN(s.producer)] || 0) + 1;
  picked.push(s); // views も残す（イベント用のデータで使う）
};
const years = [...byYear.keys()].sort();
const idx = Object.fromEntries(years.map((y) => [y, 0]));
while (picked.length < GOAL) {
  let any = false;
  for (const y of years) {
    const list = byYear.get(y);
    while (idx[y] < list.length) {
      const before = picked.length;
      add(list[idx[y]++]);
      if (picked.length > before) break;
    }
    if (idx[y] < list.length) any = true;
    if (picked.length >= GOAL) break;
  }
  if (!any) break;
}
writeFileSync(new URL(`../data/${OUT}`, import.meta.url), JSON.stringify(picked, null, 1) + '\n');
const ey = {};
for (const s of picked) ey[s.year] = (ey[s.year] || 0) + 1;
console.log(`選んだ ${picked.length} 曲・P ${new Set(picked.map((s) => s.producer)).size} 人・YouTube ${units} 単位`);
console.log('年', JSON.stringify(ey));
console.log('外した', reasons);
