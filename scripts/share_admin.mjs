// 共有（/r/<code>）の管理。本番の D1 を wrangler で操作する（画像の中身は出さない）。
// 使い方（CLOUDFLARE_ACCOUNT_ID を入れてから。README「いま：Cloudflare Pages」）：
//   node scripts/share_admin.mjs list [件数]        新しい順に code・曲数・大きさ・作った日時・IP のハッシュ
//   node scripts/share_admin.mjs delete <code>      その 1 件を消す（/r/ も /og/ も 404 になる）
//   node scripts/share_admin.mjs delete-ip <hash>   同じ IP のハッシュの共有をまとめて消す（いたずら対策）
//   node scripts/share_admin.mjs stats              件数と合計の大きさ（D1 の無料枠 5GB の目安）
import { execFileSync } from 'node:child_process';

const CODE = /^[A-Za-z0-9]{10}$/;
const HASH = /^[0-9a-f]{24}$/;
const sql = (q) => {
  const out = execFileSync('npx', ['wrangler@4', 'd1', 'execute', 'vocagacha', '--remote', '--json', '--command', q], { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 16 << 20 });
  return JSON.parse(out)[0];
};
// Windows の shell 経由でも 1 つの引数になるよう、SQL は二重引用符で囲む
const q = (s) => (process.platform === 'win32' ? `"${s}"` : s);

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'list') {
  const n = Math.min(200, Number(arg) || 30);
  const r = sql(q(`SELECT code, length(ids) - length(replace(ids, ',', '')) + 1 AS songs, bytes, datetime(created, 'unixepoch', '+9 hours') AS jst, ip FROM share ORDER BY created DESC LIMIT ${n}`));
  console.table(r.results);
} else if (cmd === 'delete' && CODE.test(arg || '')) {
  const r = sql(q(`DELETE FROM share WHERE code = '${arg}'`));
  console.log(`消した件数：${r.meta.changes}`);
} else if (cmd === 'delete-ip' && HASH.test(arg || '')) {
  const r = sql(q(`DELETE FROM share WHERE ip = '${arg}'`));
  console.log(`消した件数：${r.meta.changes}`);
} else if (cmd === 'stats') {
  const r = sql(q(`SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes, datetime(MIN(created), 'unixepoch', '+9 hours') AS oldest FROM share`));
  const x = r.results[0];
  console.log(`共有 ${x.n} 件・画像の合計 ${(x.bytes / 1024 / 1024).toFixed(1)}MB・いちばん古い ${x.oldest || '-'}（日本時間）`);
} else {
  console.log('使い方：list [件数] ／ delete <code（英数字 10 文字）> ／ delete-ip <IP のハッシュ（16 進 24 文字）> ／ stats');
  process.exit(1);
}
