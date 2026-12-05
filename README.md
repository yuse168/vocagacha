# ボカロ曲ガチャ（仮）

YouTube に公式で上がっているボカロ曲の MV を、YouTube の再生数でレア度分けして引く非公式ファンサイト。静的サイト（Vite）。Cloudflare Pages に出せる形（ビルドコマンド `npm run build`、出力 `dist`）。**まだ公開していない。**

## 動かす

```
npm install
npm run dev      # http://localhost:5173/ （スマホ幅で確認）
npm run build
```

開発時だけ、ブラウザーのコンソールで `__dev.force('UR')`（そのレア度の演出）、`__dev.refill()`（今日のパックを戻す）、`__dev.give(100)`（かけら）が使える。本番のビルドには入らない。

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
  - `npm run data:sample -- 2026-12-05`：見本（手入力の概数）から作る（API が使えないときの予備）。画面に「見本データ：再生数は推定を含む」と出る。
  - いまの公開データは `data:fetch` で取ったもの（2026-12-06）。キーは Windows のユーザー環境変数から渡し、ファイル・ログ・ビルドには入れない。
  - `YOUTUBE_API_KEY=... npm run data:fetch`：YouTube Data API v3 の `videos.list`（statistics）で再生数を取り直す。埋め込み不可・削除済みは外す。取得日時が画面に出る。
- `data/candidates.json`：oEmbed で確かめた追加候補（再生数なし）。`npm run data:fetch` で見本と合わせて再生数を取る。

## 収録の基準

入れるのは、次のチャンネルにある**合成音声版の公式 MV** だけ。動画 ID はすべて YouTube 公式 oEmbed で、チャンネル名（author_name）を確かめる。

1. ボカロ P 本人の公式チャンネル。
2. ボカロ P のプロジェクトや公式レーベルが運営するチャンネル（例：IA PROJECT、KEMU VOXX、TOY'S FACTORY）。
3. 合成音声の権利者の公式チャンネル（例：クリプトン・フューチャー・メディアの「Hatsune Miku」）。

入れないもの：転載、歌ってみた・カバー、ファン MV、切り抜き、耐久動画、自動生成の Topic チャンネル、Shorts、ライブ映像、本人歌唱版（合成音声版が別にある場合はそちらを入れる）。同じ曲が複数あるときは 1 本にする。1 人の P は最大 8 曲。

そのまま入れる境目の例：作り直し版（「まにまに 2025 Edit」など）、亡くなった P の公式レーベルのチャンネル（椎名もた／U/M/A/A）、P 本人のサブチャンネル（傘村トータ）。

運営者がはっきりしないチャンネルは入れない（2026-12-05 時点では、crownrecord、ifcat110、「M＆K」、ZERO などを除外）。
- YouTube のページをスクレイピングしない。音源・映像・サムネイルを保存しない（サムネイルは `i.ytimg.com` の URL を表示するだけ、再生は youtube-nocookie の公式埋め込み）。

## レア度（`src/rarity.js`）

| レア度 | 再生数 | 出る確率 |
|---|---|---|
| UR | 1 億回〜 | 1.5% |
| SSR | 5,000 万回〜 | 5.5% |
| SR | 1,000 万回〜 | 15% |
| R | 100 万回〜 | 32% |
| N | 10 万回〜 | 46% |

10 連の 10 枚目は SR 以上。確率はレア度ごとに決め、その中の曲は均等（今日のピックアップ P の曲だけ 3 倍）。曲のないレア度は抜いて按分する。50 回続けて SSR 以上が出なければ、次は SSR 以上（天井）。

いまのデータ（YouTube Data API・2026-12-06 取得、340 曲中 324 曲を収録）：UR 10・SSR 28・SR 58・R 117・N 111 曲。10 万回未満の 16 曲は入らない。境目は変えていない。

## 遊びの流れ：引く → かけら → 解放（`src/game.js`、端末の localStorage だけ）

- 回数の制限はない。最初は単発だけ。1 枚引くたびにかけら +2、ダブりはさらに上乗せ（N 2・R 4・SR 10・SSR 25・UR 60）。
- かけらで順に解放する。下のゲージがいつも「次の解放」を見せる。
  | 順 | 解放 | かけら |
  |---|---|---|
  | 1 | 10 連（いつでも引ける） | 100 |
  | 2〜 | ボーカル別パック（曲数の多い順：初音ミク・v flower・重音テト・GUMI・鏡音リン・レン・IA・歌愛ユキ） | 150 から 60 ずつ増える（〜510） |
  - 最初の 10 連は、ログインボーナス 20 と単発 40 回前後で届く（手で遊んで 5〜7 分くらい）。
  - ボーカル別パックは、その歌声の曲が 8 曲以上あるボーカルだけ。巡音ルカ（5）・可不（6）・結月ゆかり（1）などは曲が増えたら入る。
- ログインボーナスはかけらだけ（連続 1〜7 日目：20・20・40・20・20・40・100）。
- かけらで未入手の曲と交換もできる（N 15・R 40・SR 100・SSR 250・UR 600）。解放とどちらに使うかは遊ぶ人が決める。
- 天井（50 回で SSR 以上）・ピックアップ P（3 倍）はどのパックでも同じ。実績に「10連を解放」「ボーカル別パックを 3 つ解放」を足した。
- 課金・広告・個人情報の入力はない。ブラウザーのデータを消すと記録も消える。前の版で 30 枚以上引いていた人は、10 連を解放済みにする。

## ボーカル（`scripts/vocals.mjs`）

- `data:fetch` のとき、YouTube Data API の snippet（動画タイトル・説明文）のクレジットから読む。タイトルにあればタイトルだけを使う。説明文は「Vocal / feat. / 歌」の行と冒頭 6 行だけを読み、プロセカなどのキャラクター一覧の行は読まない。
- 取れない曲は、曲名と P から確かめられたものだけ `data/vocals_manual.json` に根拠つきで書く（いまは 3 曲）。それ以外は「その他」。
- 各曲の `vocalSource` に取得元（youtube-title / youtube-description / manual / none）を残す。2026-12-06：タイトル 305・説明文 11・手入力 3・その他 5。
- ボーカル名は文字だけで表示する。キャラクターの画像は使わない。

## 図鑑

その端末の `localStorage` にだけ保存。サーバーは持たない。
