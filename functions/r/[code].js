// 共有ページ：GET /r/<code>。結果（カード画像と曲の一覧）を見せ、すぐ「自分も回す」へ進めるようにする。
// X・LINE は、このページの og:image（/og/<code>.jpg）と og:title・og:description を読む。
// 文字はサーバーで曲のデータから作る（送られてきた文字は使わない）。
import { CODE, ORDER, esc, songMap, songsFetchedAt, formatViews, formatTotal } from '../../server/share_lib.js';

const SITE = 'ボカロ曲ガチャ';
const DESC_TAIL = '公式 MV の YouTube 再生回数でレア度が決まるボカロ曲ガチャ（非公式）';
const TIER = { N: '#6b7a90', R: '#3d8bff', HR: '#7a6bff', SR: '#1fe0a8', SSR: '#39f3ff', UR: '#ff2fa8', LR: '#c25bff', GOD: '#ffffff' };
const rank = (k) => ORDER.indexOf(k);

function page({ title, desc, image, url, body }) {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}｜${SITE}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="theme-color" content="#05060d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@900&family=M+PLUS+1:wght@500;700;800&display=swap" rel="stylesheet">
<style>
:root { --bg: #05060d; --face: #0b1020; --line: rgb(57 243 255 / 0.22); --ink: #eaf7ff; --sub: #9fb3c8; --cyan: #39f3ff; --mag: #ff2fa8; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: "M PLUS 1", "Hiragino Sans", "Yu Gothic UI", sans-serif; line-height: 1.6; }
main { max-width: 720px; margin: 0 auto; padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 32px max(16px, env(safe-area-inset-left)); display: grid; gap: 16px; }
.brand { font-weight: 800; font-size: 18px; color: var(--ink); text-decoration: none; }
.card { width: 100%; height: auto; display: block; border-radius: 12px; border: 1px solid var(--line); aspect-ratio: 1200 / 630; background: var(--face); }
h1 { margin: 0; font-size: 22px; line-height: 1.35; font-weight: 800; text-wrap: balance; }
.sum { margin: 0; color: var(--sub); font-size: 14px; }
.sum b { color: var(--cyan); font-size: 18px; }
.go { display: flex; align-items: center; justify-content: center; min-height: 56px; border-radius: 14px; background: var(--cyan); color: #04121a; font-weight: 800; font-size: 18px; text-decoration: none; box-shadow: 0 0 18px rgb(57 243 255 / 0.45); }
.go:focus-visible, a:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.go small { font-weight: 700; font-size: 13px; margin-left: 8px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
li { display: grid; grid-template-columns: 56px 1fr auto; gap: 12px; align-items: center; background: var(--face); border: 1px solid var(--line); border-radius: 12px; padding: 8px 12px; min-height: 56px; }
.rar { font-family: Orbitron, sans-serif; font-weight: 900; font-size: 15px; text-align: center; border-radius: 6px; padding: 4px 0; color: #05060d; }
.rar.dark { color: #fff; }
.t { min-width: 0; }
.t b { display: block; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.t > span { display: block; font-size: 12px; color: var(--sub); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.yt { color: var(--cyan); font-size: 13px; font-weight: 700; text-decoration: none; white-space: nowrap; padding: 8px 0; }
.v { font-variant-numeric: tabular-nums; }
.note { color: var(--sub); font-size: 12px; margin: 0; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

export async function onRequestGet({ params, env, request }) {
  const origin = new URL(request.url).origin;
  const code = String(params.code || '');
  const notFound = () =>
    new Response(
      page({
        title: '共有が見つかりません',
        desc: DESC_TAIL,
        image: `${origin}/ogp.png`,
        url: `${origin}/`,
        body: `<a class="brand" href="/">${SITE}</a><h1>この共有は見つかりません</h1><p class="note">共有は 90 日で消えます。</p><a class="go" href="/">自分も回す</a>`,
      }),
      { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
    );
  if (!CODE.test(code) || !env.DB) return notFound();
  const row = await env.DB.prepare('SELECT ids FROM share WHERE code = ?').bind(code).first();
  if (!row) return notFound();
  const songs = await songMap(env, request.url);
  const list = row.ids.split(',').map((id) => songs.get(id)).filter(Boolean);
  if (!list.length) return notFound();
  const sorted = list.slice().sort((a, b) => rank(b.rarity) - rank(a.rarity) || b.views - a.views);
  const b = sorted[0];
  const ten = list.length > 1;
  const sum = list.reduce((a, s) => a + s.views, 0);
  const counts = [...ORDER].reverse().map((k) => [k, list.filter((s) => s.rarity === k).length]).filter(([, n]) => n).map(([k, n]) => `${k}×${n}`).join(' ');
  const title = ten ? `10連で【${b.rarity}】${b.title} / ${b.producer}・合計 ${formatTotal(sum)}` : `【${b.rarity}】${b.title} / ${b.producer}`;
  const desc = ten ? `${counts}。あなたの10連は何回？ ${DESC_TAIL}` : `YouTube ${formatViews(b.views)}の曲を引いた。あなたも 1 曲引いてみる？ ${DESC_TAIL}`;
  // 「2026-12-06」→「2026年12月6日」（サイトと同じ書き方）
  const at = songsFetchedAt().replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}年${Number(m)}月${Number(d)}日`);
  const body = `
<a class="brand" href="/">${SITE}</a>
<img class="card" src="/og/${code}.jpg" width="1200" height="630" alt="${esc(title)} の結果カード">
<h1>${esc(title)}</h1>
${ten ? `<p class="sum">10曲の合計再生回数 <b class="v">${formatTotal(sum)}</b>　${esc(counts)}</p>` : ''}
<a class="go" href="/">自分も回す<small>無料・登録なし</small></a>
<ol>
${sorted
  .map(
    (s) => `<li><span class="rar${['N', 'R', 'HR'].includes(s.rarity) ? ' dark' : ''}" style="background:${s.rarity === 'LR' || s.rarity === 'GOD' ? 'linear-gradient(100deg,#39f3ff,#7a6bff,#ff2fa8,#ffe14d)' : TIER[s.rarity]}">${s.rarity}</span><span class="t"><b>${esc(s.title)}</b><span>${esc(s.producer)}・<span class="v">${formatViews(s.views)}</span></span></span><a class="yt" href="https://www.youtube.com/watch?v=${s.id}" target="_blank" rel="noopener">YouTube で聴く</a></li>`
  )
  .join('\n')}
</ol>
<a class="go" href="/">自分も回す</a>
<p class="note">YouTube 再生回数${at ? `（${esc(at)}時点）` : ''}。非公式ファンサイトです。曲・MV・サムネイルの権利は各作者・権利者にあります。共有は 90 日で消えます。</p>`;
  return new Response(page({ title, desc, image: `${origin}/og/${code}.jpg`, url: `${origin}/r/${code}`, body }), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
  });
}

// HEAD で先に確かめに来る取得ボット向け（無い共有は 404 のまま）
export async function onRequestHead(ctx) {
  const res = await onRequestGet(ctx);
  return new Response(null, { status: res.status, headers: res.headers });
}
