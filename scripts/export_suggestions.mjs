// 集まったボーカルの修正提案を、曲ごとにまとめて書き出す（自動では反映しない）。
// 使い方（wrangler login 済みで）: node scripts/export_suggestions.mjs
// 出力: data/suggestions/suggestions_YYYY-MM-DD.json と .csv
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const NS = 'SUGGEST'; // wrangler.toml の binding 名
const run = (args) => execFileSync('npx', ['wrangler@4', ...args], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });

const keys = JSON.parse(run(['kv', 'key', 'list', '--binding', NS, '--prefix', 's:', '--remote'])).map((k) => k.name);
const songs = JSON.parse(readFileSync(new URL('../src/data/songs.json', import.meta.url), 'utf8')).songs;
const byId = new Map(songs.map((s) => [s.id, s]));

const per = new Map();
for (const k of keys) {
  const rec = JSON.parse(run(['kv', 'key', 'get', `"${k}"`, '--binding', NS, '--remote', '--text']));
  if (!per.has(rec.id)) per.set(rec.id, []);
  per.get(rec.id).push(rec);
}

const out = [...per.entries()].map(([id, recs]) => {
  const tally = {};
  for (const r of recs) for (const v of r.vocals) tally[v] = (tally[v] || 0) + 1;
  const s = byId.get(id);
  return {
    id,
    title: s?.title || '(収録外)',
    producer: s?.producer || '',
    current: s?.vocals || [],
    vocalSource: s?.vocalSource || '',
    count: recs.length,
    tally,
    notes: recs.map((r) => r.note).filter(Boolean),
    first: recs.map((r) => r.at).sort()[0],
  };
}).sort((a, b) => b.count - a.count);

const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
mkdirSync(new URL('../data/suggestions/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../data/suggestions/suggestions_${day}.json`, import.meta.url), JSON.stringify(out, null, 1) + '\n');
const csv = [
  'id,title,producer,current,count,tally,notes',
  ...out.map((r) =>
    [r.id, r.title, r.producer, r.current.join('・'), r.count, Object.entries(r.tally).map(([k, v]) => `${k}:${v}`).join(' '), r.notes.join(' / ')]
      .map((x) => `"${String(x).replace(/"/g, '""')}"`)
      .join(',')
  ),
].join('\n');
writeFileSync(new URL(`../data/suggestions/suggestions_${day}.csv`, import.meta.url), '﻿' + csv + '\n');
console.log(`${keys.length} 件の提案・${out.length} 曲 → data/suggestions/suggestions_${day}.json / .csv`);
