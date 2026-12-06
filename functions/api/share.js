// 結果を共有する：ブラウザーで描いた共有カード（JPEG）と結果の動画 ID を受け取り、D1 に置いて /r/<code> を返す。
// POST /api/share  multipart/form-data { ids: "ID,ID,…"（1 曲か 10 曲）, image: JPEG 1200×630・300KB まで } → { ok, code, url }
// 検査：ID が収録曲か・数が 1 か 10 か・JPEG か・寸法・大きさ・IP ごとの回数（1 時間に 20 回）。
// 90 日たったものは、ここで少しずつ消す。手で消すのは scripts/share_admin.mjs。
import { ID, KEEP_DAYS, MAX_BYTES, CARD_W, CARD_H, sha, songMap, jpegSize } from '../../server/share_lib.js';

const PER_HOUR = 20;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(10));
  return [...r].map((x) => abc[x % abc.length]).join('');
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'not-configured' }, 503);
  // 大きすぎる送信は、読む前に断る
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BYTES + 8 * 1024) return json({ ok: false, error: 'too-large' }, 413);
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: 'bad-form' }, 400);
  }
  const ids = String(form.get('ids') || '').split(',').filter(Boolean);
  if (!(ids.length === 1 || ids.length === 10) || !ids.every((x) => ID.test(x))) return json({ ok: false, error: 'invalid-ids' }, 400);
  const songs = await songMap(env, request.url);
  if (!ids.every((x) => songs.has(x))) return json({ ok: false, error: 'unknown-song' }, 400);

  const file = form.get('image');
  if (!file || typeof file === 'string') return json({ ok: false, error: 'no-image' }, 400);
  if (file.size > MAX_BYTES) return json({ ok: false, error: 'too-large' }, 413);
  const u8 = new Uint8Array(await file.arrayBuffer());
  const size = jpegSize(u8);
  if (!size) return json({ ok: false, error: 'not-jpeg' }, 400);
  if (size.w !== CARD_W || size.h !== CARD_H) return json({ ok: false, error: 'bad-size' }, 400);

  // 回数制限（IP はハッシュにして、1 時間ごとの数だけ置く）
  const ip = await sha(`${env.SALT || 'vocagacha'}:${request.headers.get('cf-connecting-ip') || 'unknown'}`);
  const hour = Math.floor(Date.now() / 3600e3);
  const row = await env.DB
    .prepare('INSERT INTO share_rate (ip, hour, n) VALUES (?, ?, 1) ON CONFLICT(ip, hour) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(ip, hour)
    .first();
  if ((row?.n ?? 1) > PER_HOUR) return json({ ok: false, error: 'too-many' }, 429);

  const now = Math.floor(Date.now() / 1000);
  let code = newCode();
  for (let i = 0; i < 3; i++) {
    try {
      await env.DB.prepare('INSERT INTO share (code, ids, img, bytes, created, ip) VALUES (?, ?, ?, ?, ?, ?)').bind(code, ids.join(','), u8, u8.length, now, ip).run();
      break;
    } catch (e) {
      if (i === 2) return json({ ok: false, error: 'store-failed' }, 500);
      code = newCode();
    }
  }
  // 古いものを少しずつ消す（90 日を過ぎた共有と、2 時間より前の回数制限の行）
  if (Math.random() < 0.1) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM share WHERE code IN (SELECT code FROM share WHERE created < ? LIMIT 50)').bind(now - KEEP_DAYS * 86400),
      env.DB.prepare('DELETE FROM share_rate WHERE hour < ?').bind(hour - 2),
    ]);
  }
  return json({ ok: true, code, url: new URL(`/r/${code}`, request.url).href });
}
