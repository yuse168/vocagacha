// 共有カードの画像：GET /og/<code>.jpg（X・LINE の og:image）。
// 画像の中身は変わらないので Cloudflare の Cache API に置くが、消した共有がキャッシュから出ないよう、毎回 D1 に「あるか」だけ聞く（軽い 1 行）
import { CODE } from '../../server/share_lib.js';

export async function onRequestGet({ params, env, request, waitUntil }) {
  const code = String(params.name || '').replace(/\.jpg$/, '');
  if (!CODE.test(code) || !env.DB) return new Response('not found', { status: 404 });
  const meta = await env.DB.prepare('SELECT bytes FROM share WHERE code = ?').bind(code).first();
  if (!meta) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const cache = caches.default;
  const key = new Request(new URL(`/og/${code}.jpg`, request.url).href);
  const hit = await cache.match(key);
  if (hit) return hit;
  const row = await env.DB.prepare('SELECT img FROM share WHERE code = ?').bind(code).first();
  if (!row) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const res = new Response(new Uint8Array(row.img), {
    headers: {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=86400', // 端末・X・LINE には 1 日
      'x-content-type-options': 'nosniff',
    },
  });
  waitUntil(cache.put(key, res.clone()));
  return res;
}

// HEAD で先に確かめに来る取得ボットがあるので、同じ見出し（中身なし）を返す。無いとサイトの index.html が返ってしまう
export async function onRequestHead(ctx) {
  const res = await onRequestGet(ctx);
  return new Response(null, { status: res.status, headers: res.headers });
}
