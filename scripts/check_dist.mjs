// 公開の前に dist を検査する。1 件でも見つかれば exit 1（npm run deploy:cf はそこで止まり、deploy しない）。
// 1) YOUTUBE_API_KEY（環境変数）の値、AIza[0-9A-Za-z_-]{20,} の形の文字列
// 2) event_pool.json・candidates*.json などに当たるファイル、event_pool にだけあって songs.json に無い曲の videoId
// キーの値は出力しない。キーが環境変数に無いときも、検査できないので止める。
// 使い方：npm run build:cf のあとに node scripts/check_dist.mjs（deploy:cf が自動で通す）
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const key = process.env.YOUTUBE_API_KEY || '';
const pool = JSON.parse(readFileSync(join(root, 'data/event_pool.json'), 'utf8'));
const live = JSON.parse(readFileSync(join(root, 'public/songs.json'), 'utf8'));
const liveIds = new Set(live.rows.map((r) => r[live.cols.indexOf('id')]));
const onlyPool = pool.songs.map((s) => s.id).filter((id) => !liveIds.has(id));
// 中身の確認に使う videoId：event_pool にだけある曲から、散らばった位置の 8 件
const probe = [...new Set([0, 1, 400, 999, 1500, 2000, 2500, onlyPool.length - 1].map((i) => onlyPool[i]).filter(Boolean))];

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
};
walk(join(root, 'dist'));

let keyHits = 0;
let aizaHits = 0;
const poolHits = [];
for (const f of files) {
  const rel = relative(root, f);
  if (/event_pool|candidates\d*\.json|harvest|vocadb_raw/i.test(rel)) poolHits.push(`ファイル ${rel}`);
  const t = readFileSync(f, 'latin1');
  if (key && t.includes(key)) keyHits++;
  aizaHits += (t.match(/AIza[0-9A-Za-z_-]{20,}/g) || []).length;
  for (const id of probe) if (t.includes(id)) poolHits.push(`追加待ちの曲 ${id}（${rel}）`);
}

console.log(`dist ${files.length} ファイルを検査（event_pool だけの曲 ${onlyPool.length} 曲から videoId ${probe.length} 件）`);
console.log(`キーの値：${key ? `${keyHits} 件` : '環境変数 YOUTUBE_API_KEY が無い'}／AIza の形：${aizaHits} 件／追加待ちの曲・ファイル：${poolHits.length} 件`);
if (!key || keyHits || aizaHits || poolHits.length || probe.length < 8 || !files.length) {
  if (poolHits.length) console.error(poolHits.slice(0, 10).join('\n'));
  console.error('NG：deploy しない');
  process.exit(1);
}
console.log('OK：0 件');
