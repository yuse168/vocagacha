// src/data/songs.json（全部の項目）から、画面が読む軽い public/songs.json を作る。
// rarity.js の N の下限未満は入れない。項目は列の配列にして小さく（曲 1 つあたり約 100 バイト）。
// 使い方：node scripts/build_data.mjs（npm run build の前に自動で走る）
import { readFileSync, writeFileSync } from 'node:fs';
import { RARITIES } from '../src/rarity.js';

// 入れる下限は、rarity.js のいちばん下の段（N）の下限と同じ（いまは 10 万回。イベントの曲を公開するとき 5 万回に）
const MIN = Math.min(...RARITIES.map((r) => r.min));

const src = JSON.parse(readFileSync(new URL('../src/data/songs.json', import.meta.url), 'utf8'));
const cols = ['id', 'title', 'producer', 'views', 'vocals', 'channel', 'check'];
const rows = src.songs
  .filter((s) => s.views >= MIN)
  .map((s) => [s.id, s.title.trim(), s.producer.trim(), s.views, (s.vocals || []).join('|'), s.channel || '', s.vocalCheck || s.vocalSource === 'none' ? 1 : 0]);
const out = { source: src.source, fetchedAt: src.fetchedAt, cols, rows };
const json = JSON.stringify(out);
writeFileSync(new URL('../public/songs.json', import.meta.url), json + '\n');
console.log(`public/songs.json: ${rows.length} 曲・${Math.round(Buffer.byteLength(json) / 1024)}KB`);
