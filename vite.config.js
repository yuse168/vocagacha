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
        name: 'site-url',
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
      },
    ],
  };
});
