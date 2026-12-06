import { defineConfig } from 'vite';

// 公開先の URL。既定は GitHub Pages。
//   npm run build               → https://yuse168.github.io/vocagacha/
//   npm run build:cf（deploy）  → https://vocagacha.pages.dev/
const URLS = {
  production: 'https://yuse168.github.io/vocagacha/',
  cloudflare: 'https://vocagacha.pages.dev/',
};

export default defineConfig(({ command, mode }) => {
  const siteUrl = URLS[mode] || URLS.production;
  return {
    base: command === 'build' ? new URL(siteUrl).pathname : '/',
    build: { target: 'es2022' }, // 曲のデータを await で読むため
    plugins: [
      {
        // 開発のときだけ：/api/spins の代わり（本番は functions/api/spins.js + D1）。?event で画面にメーターが出る
        name: 'dev-api-spins',
        apply: 'serve',
        configureServer(server) {
          const st = { total: 9940, goal: 10000 };
          server.middlewares.use('/api/spins', (req, res) => {
            const send = (o) => (res.setHeader('content-type', 'application/json'), res.end(JSON.stringify(o)));
            if (req.method !== 'POST') return send({ ok: true, ...st, done: st.total >= st.goal });
            let b = '';
            req.on('data', (c) => (b += c));
            req.on('end', () => {
              const n = Math.min(10, (JSON.parse(b || '{}').results || []).length);
              st.total += n;
              send({ ok: true, added: n, ...st, done: st.total >= st.goal });
            });
          });
        },
      },
      {
        name: 'site-url',
        // OGP・X カードは、どちらでビルドしても新しいアドレス（pages.dev）を指す（2026-12-07 から）
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', URLS.cloudflare),
      },
    ],
  };
});
