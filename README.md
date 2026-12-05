# ボカロ曲ガチャ（仮）

YouTube に公式で上がっているボカロ曲の MV を、YouTube の再生数でレア度分けして引く非公式ファンサイト。静的サイト（Vite）。Cloudflare Pages に出せる形（ビルドコマンド `npm run build`、出力 `dist`）。**まだ公開していない。**

## 動かす

```
npm install
npm run dev      # http://localhost:5173/ （スマホ幅で確認）
npm run build
```

開発時だけ、ブラウザーのコンソールで `__force('UR')` と打つと、そのレア度の演出を確認できる。

## 公開

API キーはサイトに入れない（データは取得済みの JSON を静的に置くだけ）。公開先の URL は `vite.config.js` の `URLS` にあり、`base` と og:url・og:image はそこから決まる。

### いま：GitHub Pages（https://yuse168.github.io/vocagacha/）

`main` に push すると `.github/workflows/pages.yml` がビルドして出す（リポジトリの Settings → Pages → Source は「GitHub Actions」）。

### あとで：Cloudflare Pages（https://vocagacha.pages.dev/）へ移す

```
npx wrangler@4 login     # ゆせさんがブラウザーで承認（期限切れのときも）
npm run deploy:cf        # --mode cloudflare でビルドし、vocagacha に出す（初回はプロジェクト作成を聞かれる）
```

移したら：`vite.config.js` の `production` を pages.dev にする（または build を build:cf に変える）→ X の共有先が新しい URL になる。GitHub Pages を止めるなら Settings → Pages で無効にし、`pages.yml` を消す。名前 vocagacha が取られていたら、`URLS.cloudflare` と `deploy:cf` の名前を合わせて直す。

## データ

- `data/sample_songs.json`：収録する曲（動画 ID・曲名・P 名・チャンネル名・再生数・根拠）。動画 ID は YouTube 公式 oEmbed でチャンネル名を確かめたもの。
- `src/data/songs.json`：画面が読むデータ。次のどちらかで作る。
  - `npm run data:sample -- 2026-12-05`：見本（手入力の概数）から作る。画面に「見本データ・手入力の概数」と出る。
  - `YOUTUBE_API_KEY=... npm run data:fetch`：YouTube Data API v3 の `videos.list`（statistics）で再生数を取り直す。埋め込み不可・削除済みは外す。取得日時が画面に出る。
- 収録の基準：ボカロ P 本人か公式レーベルのチャンネルにある公式 MV だけ。転載・歌ってみたは入れない。
- YouTube のページをスクレイピングしない。音源・映像・サムネイルを保存しない（サムネイルは `i.ytimg.com` の URL を表示するだけ、再生は youtube-nocookie の公式埋め込み）。

## レア度（`src/rarity.js`）

| レア度 | 再生数 | 出る確率 |
|---|---|---|
| UR | 1 億回〜 | 1.5% |
| SSR | 5,000 万回〜 | 5.5% |
| SR | 1,000 万回〜 | 15% |
| R | 100 万回〜 | 32% |
| N | 10 万回〜 | 46% |

10 連の 10 枚目は SR 以上。確率はレア度ごとに決め、その中の曲は均等。曲のないレア度は抜いて按分する。

## 図鑑

その端末の `localStorage` にだけ保存。サーバーは持たない。
