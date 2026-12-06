// data/harvest.json（公式チャンネルの候補）と cand_*.json（手で集めた候補）から、新しく入れる曲を選んで data/candidates4.json に書く。
// - 曲名は動画タイトルから取り出す（【】や feat.・P 名を外す）。うまく取れないものは titleCheck を付ける。
// - P は、P が 1 人だけのチャンネルならその P、何人もいるチャンネル（初音ミク公式・レーベルなど）はタイトルに書かれた P 名から。分からなければ入れない。
// - 同じ曲（曲名を正規化して P ごと）は 1 本。今の曲とも重ねない。作り直し版（2020ver. など）も同じ曲として扱う。
// - 1 人の P は今の曲と合わせて最大 8 曲。P の中では再生回数の幅が広くなるように選ぶ。
// 使い方：node scripts/pick_harvest.mjs [目標数=1100]
import { readFileSync, writeFileSync } from 'node:fs';
import { VOICES } from './vocals.mjs';

const GOAL = Number(process.argv[2] || 1100);
const CAP = Number(process.argv[3] || 8);
const NG_TITLE = /live ?ver|ライブ|\blive\b|生歌|teaser|trailer|short ver|tv ?size|game ?size|off ?vocal|instrumental|karaoke|カラオケ/i;
const read = (f) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  } catch {
    return [];
  }
};
const existing = [...read('sample_songs.json'), ...read('candidates.json'), ...read('candidates2.json'), ...read('candidates3.json')];
const songsNow = JSON.parse(readFileSync(new URL('../src/data/songs.json', import.meta.url), 'utf8')).songs;
const inPool = new Set(songsNow.filter((s) => s.views >= 100_000).map((s) => s.id));
const hand = ['cand_2007_2010.json', 'cand_2011_2014.json', 'cand_2015_2018.json', 'cand_2019_2022.json', 'cand_2023_2026.json'].flatMap(read);
const harvest = read('harvest.json').items || [];

const norm = (t) =>
  String(t)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\(（\[【].*?[\)）\]】]/g, '')
    .replace(/\b(20\d\d|19\d\d)\s*(ver\.?|version|edit|remix)?/g, '')
    .replace(/(ver\.?|version|edit|remaster(ed)?|full|short|mv|music video|official)/g, '')
    .replace(/[\s\-_・~〜!！?？.,、。'"’”「」『』/／|｜&＆:：♪☆★*＊]/g, '');

const voiceRe = new RegExp(VOICES.flatMap((v) => [...v.full, ...v.short]).map((r) => r.source).join('|'), 'i');
const BAD_CV = /CV[：:]|（CV|\(CV|cv\./i;

// P 名の一覧（既存＋候補）。長い名前から当てる
const allProducers = [...new Set([...existing, ...hand].map((s) => s.producer).concat(harvest.map((s) => s.producer)))].filter(Boolean).sort((a, b) => b.length - a.length);
const pNorm = (p) => p.normalize('NFKC').toLowerCase().replace(/\s/g, '');

// チャンネル → 既存の P の種類
const chanP = new Map();
for (const s of [...existing, ...hand]) {
  if (!s.channel) continue;
  const set = chanP.get(s.channel) || new Set();
  set.add(s.producer);
  chanP.set(s.channel, set);
}

function extractTitle(raw, producer) {
  let t = raw.normalize('NFKC');
  const q = t.match(/[『「](.+?)[』」]/);
  if (q && !voiceRe.test(q[1])) return { title: q[1].trim(), check: false };
  t = t.replace(/【[^】]*】|\[[^\]]*\]|〔[^〕]*〕/g, ' ');
  t = t.replace(/[\(（][^\)）]*(feat|ft\.|ver|official|mv|music|video|vocaloid|ボカロ|オリジナル|lyrics|歌詞|english|eng|romaji|cover)[^\)）]*[\)）]/gi, ' ');
  const segs = t.split(/\s+[\/／|｜]\s*|[\/／|｜]|\s+[-–—]\s+/).map((x) => x.trim()).filter(Boolean);
  const pn = pNorm(producer);
  const good = segs
    .map((x) => x.replace(/\s*(feat\.?|ft\.?|featuring)\s.*$/i, '').replace(/\b(MV|PV|Official( Video| Music Video)?|Music Video)\b/gi, '').trim())
    .filter((x) => x && pNorm(x) !== pn && !pNorm(x).startsWith(pn + 'feat') && !/^(feat|ft)/i.test(x) && !(voiceRe.test(x) && x.length <= 12) && !/オリジナル|original/i.test(x));
  let title = (good[0] || segs[0] || raw).trim();
  title = title
    .replace(/\s*(feat\.?|ft\.?|featuring)\s.*$/i, '')
    .replace(/\s+by\s+.*$/i, '')
    .replace(/^[\s"'“”]+|[\s"'“”]+$/g, '')
    .replace(/\s*[\(（][A-Za-z0-9 ,.'!?&-]+[\)）]\s*$/, '')
    .trim();
  const check = !good.length || title.length > 32 || /[a-z]/i.test(title) === false && /[ぁ-んァ-ヶ一-龠]/.test(title) === false;
  return { title, check };
}

// feat. の相手が合成音声でなければ（人の歌い手）入れない
const SYNTH = /ミク|miku|リン|rin\b|レン|len\b|ルカ|luka|gumi|ia\b|イア|kaito|meiko|メイコ|カイト|ゆかり|yukari|una\b|ウナ|lily|リリィ|rana|ラナ|kafu|可不|flower|テト|teto|星界|sekai|裏命|rime|coko|心華|ユキ|yuki|六花|rikka|知声|chis|きりたん|kiritan|ずんだもん|ずんだ|zunda|千冬|花梨|karin|あかり|akari|雨衣|ui\b|レイ|rei\b|fukase|がくぽ|gakupo|gackpo|キヨテル|kiyoteru|mayu|zola|dex|daina|eleanor|cyber|vocaloid|ボカロ|synth|sv\b|ai\s?きりたん|鳴花|双葉|ナースロボ|シテヤンヨ|v4|vocaloids|全員|みんな/i;
function featOk(raw) {
  const m = raw.normalize('NFKC').match(/(?:feat\.?|ft\.?|featuring)\s*([^\/／|｜\[\]【】()（）\-–—]+)/i);
  if (!m) return true;
  return SYNTH.test(m[1]);
}
const NG_LIVE = /from\s*「|hitori-escape|ライブ映像|live at|in concert|マジカルミライ 20\d\d ライブ/i;
function cleanTitle(t, producer) {
  const pn = producer.normalize('NFKC');
  let x = t.normalize('NFKC');
  x = x.replace(/\s*(?:feat\.?|ft\.?|featuring)\s*.*$/i, '');
  if (pn && x.toLowerCase().startsWith(pn.toLowerCase())) x = x.slice(pn.length);
  x = x.replace(new RegExp(`\\s*[\\/／\\-–—]\\s*${pn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'), '');
  x = x.replace(/^[\s"'“”‘’「『]+|[\s"'“”‘’」』]+$/g, '');
  x = x.replace(/\s+-\s*$/, '').trim();
  return x;
}

function producerOf(item) {
  const set = chanP.get(item.channel);
  if (set && set.size === 1) return [...set][0];
  const raw = item.rawTitle.normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const hit = allProducers.find((p) => p.length >= 2 && raw.includes(pNorm(p)));
  if (hit) return hit;
  return null; // 何人もいるチャンネルで P が書かれていない → 入れない
}

// 既存の曲（正規化した曲名＋P）
const seen = new Set();
const count = {};
for (const s of [...existing]) {
  seen.add(`${norm(s.title)}|${pNorm(s.producer)}`);
  if (inPool.has(s.id) || !songsNow.find((x) => x.id === s.id)) count[s.producer] = (count[s.producer] || 0) + 1;
}
const haveIds = new Set(existing.map((s) => s.id));

// イベント用（追加待ちの曲）：EVENT_EXTRA=event_pool_vocadb.json OUT=event_pool_channels.json
// いま入っている曲（src/data/songs.json）と、先に選んだ追加待ちの曲を、重なりと P の上限の数に入れる
const EVENT_EXTRA = process.env.EVENT_EXTRA ? read(process.env.EVENT_EXTRA) : null;
if (EVENT_EXTRA) {
  seen.clear();
  for (const k of Object.keys(count)) delete count[k];
  for (const s of [...songsNow.filter((x) => x.views >= 100_000), ...EVENT_EXTRA]) {
    seen.add(`${norm(s.title)}|${pNorm(s.producer)}`);
    count[s.producer] = (count[s.producer] || 0) + 1;
  }
  for (const s of [...songsNow, ...EVENT_EXTRA]) haveIds.add(s.id);
}

const picked = [];
const skipped = {};
const skip = (why) => (skipped[why] = (skipped[why] || 0) + 1);
function tryAdd(s) {
  if (haveIds.has(s.id)) return skip('既にある動画');
  const k = `${norm(s.title)}|${pNorm(s.producer)}`;
  if (!norm(s.title)) return skip('曲名が取れない');
  if (seen.has(k)) return skip('同じ曲が既にある');
  if ((count[s.producer] || 0) >= CAP) return skip(`P の上限 ${CAP} 曲`);
  seen.add(k);
  haveIds.add(s.id);
  count[s.producer] = (count[s.producer] || 0) + 1;
  picked.push(s);
}

// 1) 手で集めた候補を先に
for (const s of hand) {
  if (!featOk(s.oembedTitle || s.title) || NG_LIVE.test(s.oembedTitle || '')) {
    skip('人の歌い手・ライブ（手で集めた分）');
    continue;
  }
  tryAdd({ ...s, title: cleanTitle(s.title, s.producer), source: 'hand' });
}

// 2) 公式チャンネルの候補：P ごとに、再生回数の幅が広くなる順に並べてから、P を順番に 1 曲ずつ
const byP = new Map();
for (const it of harvest) {
  if (NG_TITLE.test(it.rawTitle)) {
    skip('ライブ・ショート版など');
    continue;
  }
  if (NG_LIVE.test(it.rawTitle)) {
    skip('ライブ・ショート版など');
    continue;
  }
  if (!featOk(it.rawTitle)) {
    skip('人の歌い手（feat.）');
    continue;
  }
  if (BAD_CV.test(it.rawTitle)) {
    skip('人の声の版（CV）');
    continue;
  }
  const producer = producerOf(it);
  if (!producer) {
    skip('P が分からない（共有チャンネル）');
    continue;
  }
  const ex = extractTitle(it.rawTitle, producer);
  const title = cleanTitle(ex.title, producer);
  const check = ex.check || !title;
  const s = { id: it.id, title, producer, channel: it.channel, oembedTitle: it.rawTitle, year: it.year, found: 'channel', ...(check ? { titleCheck: true } : {}) };
  if (!byP.has(producer)) byP.set(producer, []);
  byP.get(producer).push({ ...s, views: it.views });
}
for (const [p, list] of byP) {
  list.sort((a, b) => b.views - a.views);
  // 上・下・真ん中…と交互に取り、ヒット曲だけに寄らないように
  const order = [];
  let lo = 0;
  let hi = list.length - 1;
  let mid = Math.floor(list.length / 2);
  const used = new Set();
  const take = (i) => {
    if (i >= 0 && i < list.length && !used.has(i)) {
      used.add(i);
      order.push(list[i]);
    }
  };
  while (used.size < list.length) {
    take(lo++);
    take(mid++);
    take(hi--);
  }
  byP.set(p, order);
}
let round = 0;
while (picked.length < GOAL) {
  let any = false;
  for (const [, list] of byP) {
    if (round < list.length) {
      any = true;
      const { views, ...s } = list[round];
      tryAdd(EVENT_EXTRA ? { ...s, views } : s); // 追加待ちの曲は再生数も持っておく
      if (picked.length >= GOAL) break;
    }
  }
  if (!any) break;
  round++;
}

writeFileSync(new URL(`../data/${process.env.OUT || 'candidates4.json'}`, import.meta.url), JSON.stringify(picked, null, 1) + '\n');
const ps = new Set(picked.map((s) => s.producer));
console.log(`選んだ ${picked.length} 曲（手 ${picked.filter((s) => s.source === 'hand').length}・チャンネル ${picked.filter((s) => s.found === 'channel').length}）、P ${ps.size} 人、曲名要確認 ${picked.filter((s) => s.titleCheck).length}`);
console.log('外した', skipped);
