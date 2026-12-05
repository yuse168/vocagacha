// data/sample_songs.json（手入力の見本）→ src/data/songs.json
// 使い方：node scripts/build_sample.mjs [取得日 YYYY-MM-DD]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const date = process.argv[2] || new Date().toISOString().slice(0, 10);
const raw = JSON.parse(readFileSync(new URL('../data/sample_songs.json', import.meta.url), 'utf8'));
const seen = new Set();
const songs = [];
for (const s of raw) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(s.id) || seen.has(s.id)) continue;
  seen.add(s.id);
  songs.push({ id: s.id, title: s.title, producer: s.producer, channel: s.channel, views: Math.round(s.views) });
}
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../src/data/songs.json', import.meta.url),
  JSON.stringify(
    {
      source: 'sample',
      fetchedAt: date,
      note: '見本データ。再生数は公開情報をもとに手入力した概数で、YouTube Data API では未確認。',
      songs,
    },
    null,
    1
  ) + '\n'
);
console.log(`songs.json: ${songs.length} 曲（${date}・見本）`);
