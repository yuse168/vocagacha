// ボーカルの修正提案を受け取る（Cloudflare Pages Functions + KV）。
// 個人情報は集めない：保存するのは 曲 ID・選んだボーカル・自由記入（80 字まで）・時刻 だけ。
// IP は回数制限のためにハッシュにして 1 時間だけ KV に置く（生の IP は保存しない）。
// バインディング：KV 名前空間 SUGGEST（wrangler.toml）、変数 SALT（任意の文字列、secret）。
const LIMIT_PER_HOUR = 10;
const VOICES = new Set([
  '初音ミク', '鏡音リン', '鏡音レン', '巡音ルカ', 'GUMI', 'IA', '可不', '重音テト', '結月ゆかり', 'KAITO', 'MEIKO',
  'v flower', '星界', '裏命', '歌愛ユキ', '音街ウナ', 'ONE', '小春六花', '知声', '足立レイ', '花隈千冬', '夏色花梨',
  '東北きりたん', '紲星あかり', 'ずんだもん', '雨衣', 'Fukase', 'その他',
]);

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

export async function onRequestPost({ request, env }) {
  if (!env.SUGGEST) return json({ ok: false, error: 'not-configured' }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad-json' }, 400);
  }
  const id = String(body.id || '');
  const vocals = Array.isArray(body.vocals) ? body.vocals.map(String).filter((v) => VOICES.has(v)).slice(0, 5) : [];
  const note = String(body.note || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
  if (!/^[A-Za-z0-9_-]{11}$/.test(id) || (!vocals.length && !note)) return json({ ok: false, error: 'invalid' }, 400);

  // IP ごとの回数制限（1 時間に 10 件）
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const hour = Math.floor(Date.now() / 3600e3);
  const key = `rl:${await sha(`${env.SALT || 'vocagacha'}:${ip}`)}:${hour}`;
  const n = Number((await env.SUGGEST.get(key)) || 0);
  if (n >= LIMIT_PER_HOUR) return json({ ok: false, error: 'too-many' }, 429);
  await env.SUGGEST.put(key, String(n + 1), { expirationTtl: 3700 });

  const at = new Date().toISOString();
  const rec = { id, vocals, note, at };
  await env.SUGGEST.put(`s:${id}:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify(rec));
  return json({ ok: true });
}
