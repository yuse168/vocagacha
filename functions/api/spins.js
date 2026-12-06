// イベントメーター「みんなで 10,000 回まわしたら 3,000 曲追加！」（Cloudflare Pages Functions + D1）
// GET  /api/spins → { total, goal, done }
// POST /api/spins  { results: ["動画ID", ...] }（1〜10 個。単発は 1、10 連は 10）→ { ok, added, total, goal, done }
// 個人情報は集めない。IP は回数制限のためにハッシュにして、1 分ごとの数だけ D1 に置く（古い行は消す）。
// バインディング：D1 の DB（wrangler.toml）、変数 SALT（任意、secret）。
const EVENT = 'songs3000';
const PER_MINUTE = 40; // 1 分あたりに数える回数の上限（10 連を 4 回ぶん）
const ID = /^[A-Za-z0-9_-]{11}$/;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
async function state(db) {
  const r = await db.prepare('SELECT total, goal FROM event_total WHERE id = ?').bind(EVENT).first();
  const total = r?.total ?? 0;
  const goal = r?.goal ?? 10000;
  return { total, goal, done: total >= goal };
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ ok: false, error: 'not-configured' }, 503);
  return json({ ok: true, ...(await state(env.DB)) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'not-configured' }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad-json' }, 400);
  }
  // ガチャの結果（動画 ID）と一緒に送る。数えるのは最大 10 回
  const results = Array.isArray(body.results) ? body.results.map(String).filter((x) => ID.test(x)) : [];
  if (!results.length || results.length > 10 || results.length !== (body.results || []).length) return json({ ok: false, error: 'invalid' }, 400);

  const ip = await sha(`${env.SALT || 'vocagacha'}:${request.headers.get('cf-connecting-ip') || 'unknown'}`);
  const minute = Math.floor(Date.now() / 60000);
  // この 1 分に、あと何回数えてよいか（足し算は 1 文で行う）
  const row = await env.DB
    .prepare('INSERT INTO event_rate (ip, minute, n) VALUES (?, ?, ?) ON CONFLICT(ip, minute) DO UPDATE SET n = n + excluded.n RETURNING n')
    .bind(ip, minute, results.length)
    .first();
  const over = Math.max(0, (row?.n ?? results.length) - PER_MINUTE);
  const added = Math.max(0, results.length - over);
  if (added > 0) await env.DB.prepare('UPDATE event_total SET total = total + ? WHERE id = ?').bind(added, EVENT).run();
  // 古い回数制限の行を、ときどき消す
  if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM event_rate WHERE minute < ?').bind(minute - 10).run();
  const s = await state(env.DB);
  return json({ ok: true, added, limited: added < results.length, ...s }, added ? 200 : 429);
}
