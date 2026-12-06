// イベント達成後に、追加待ちの曲（data/event_pool.json）を本編の候補 data/candidates6.json にする。
// 自動ではつながない（人が確かめてから公開する）。手順は README の「イベントの曲を公開する」。
// 使い方：node scripts/release_event.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = new URL('../data/candidates6.json', import.meta.url);
if (existsSync(OUT)) {
  console.error('data/candidates6.json がもうあります。二重に足さないよう、止めました。');
  process.exit(1);
}
const pool = JSON.parse(readFileSync(new URL('../data/event_pool.json', import.meta.url), 'utf8'));
const cands = pool.songs.map((s) => ({
  id: s.id, title: s.title, producer: s.producer, channel: s.channel, year: s.year, found: `event-${s.from}`,
  ...(s.vocals?.length && s.vocalSource === 'vocadb' ? { vocadbVocals: s.vocals } : {}),
}));
writeFileSync(OUT, JSON.stringify(cands, null, 1) + '\n');
console.log(`data/candidates6.json：${cands.length} 曲。次は README の手順 2 から（rarity.js の N を 5 万回に → data:fetch → build → push）。`);
