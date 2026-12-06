# ボカロ曲ガチャ（仮）

YouTube に公式で上がっているボカロ曲の MV を、YouTube の再生数でレア度分けして引く非公式ファンサイト。静的サイト（Vite）。Cloudflare Pages に出せる形（ビルドコマンド `npm run build`、出力 `dist`）。**まだ公開していない。**

## 動かす

```
npm install
npm run dev      # http://localhost:5173/ （スマホ幅で確認）
npm run build
```

開発時だけ、ブラウザーのコンソールで `__dev.force('UR')`（そのレア度の演出）、`__dev.give(100)`（かけら）が使える。本番のビルドには入らない。

## 公開

API キーはサイトに入れない（データは取得済みの JSON を静的に置くだけ）。公開先の URL は `vite.config.js` の `URLS` にあり、`base` と og:url・og:image はそこから決まる。

### いま：Cloudflare Pages（https://vocagacha.pages.dev/、2026-12-07 から）

ゆせさん個人の Cloudflare アカウント。KV（提案）と D1（イベントの合計）もここ。ログインのアカウントが 2 つあるので、wrangler のコマンドの前に `CLOUDFLARE_ACCOUNT_ID` を入れる（値は wrangler.toml の先頭のコメント。Pages の設定ファイルには `account_id` を書けない）。

```
npx wrangler@4 login     # ゆせさんがブラウザーで承認（期限切れのときも）
npm run deploy:cf        # --mode cloudflare でビルド → scripts/check_dist.mjs で検査 → vocagacha に出す
```

- `deploy:cf` は build のあと、deploy の前に `scripts/check_dist.mjs` を必ず通す。dist に YOUTUBE_API_KEY（環境変数）の値・`AIza…` の形の文字列・追加待ちの曲（event_pool.json などのファイル、event_pool にだけある曲の videoId 8 件）が 1 件でもあれば、または環境変数にキーが無くて検査できなければ、止まって deploy しない。キーの値は出力しない。キーがユーザーの環境変数にしか無く、いまのシェルに入っていないときは、PowerShell で先に `$env:YOUTUBE_API_KEY=[Environment]::GetEnvironmentVariable('YOUTUBE_API_KEY','User')` を実行する。
- OGP・X カードの URL は、どちらでビルドしても pages.dev（`vite.config.js` の site-url）。

### 前のアドレス：GitHub Pages（https://yuse168.github.io/vocagacha/）

`main` に push すると `.github/workflows/pages.yml` がビルドして出す。メーターの場所に「新しいアドレスに引っ越しました」と pages.dev への案内を出す（`src/main.js` の MOVED）。記録（localStorage）はアドレスごとなので引き継がれない。止めるなら Settings → Pages で無効にし、`pages.yml` を消す。

## データ

- `data/sample_songs.json`：収録する曲（動画 ID・曲名・P 名・チャンネル名・再生数・根拠）。動画 ID は YouTube 公式 oEmbed でチャンネル名を確かめたもの。
- `src/data/songs.json`：画面が読むデータ。次のどちらかで作る。
  - `npm run data:sample -- 2026-12-05`：見本（手入力の概数）から作る（API が使えないときの予備）。画面に「見本データ：再生数は推定を含む」と出る。
  - いまの公開データは `data:fetch` で取ったもの（2026-12-06）。キーは Windows のユーザー環境変数から渡し、ファイル・ログ・ビルドには入れない。
  - `YOUTUBE_API_KEY=... npm run data:fetch`：YouTube Data API v3 の `videos.list`（statistics）で再生数を取り直す。埋め込み不可・削除済みは外す。取得日時が画面に出る。
- 候補のファイル（再生数なし）：`data/candidates.json`・`candidates2.json`・`candidates3.json`（oEmbed で確かめて手で集めた分）、`candidates4.json`（2026-12-06 の 1,000 曲追加分）。`npm run data:fetch` で全部まとめて再生数とボーカルを取り（videos.list、50 本で 1 単位）、画面用の軽い `public/songs.json` を作る。
- 1,000 曲追加のやり方（API の search は使わない）：
  1. `node scripts/harvest_channels.mjs`：今の曲の公式チャンネル（177 個）の「アップロード」一覧を playlistItems.list でたどり、videos.list で詳細を取る。Shorts・告知・ライブ・歌ってみた・カラオケ・10 万回未満・ボーカルのクレジットなしを外し、`data/harvest.json` に（約 1,700 単位）。
  2. `node scripts/pick_harvest.mjs 1100 12`：曲名をタイトルから取り出し、人の歌い手（feat. の相手が合成音声でない・CV 表記）とライブを外し、同じ曲（作り直し版も）を 1 本にし、1 人の P を 12 曲までにして選ぶ → `data/candidates4.json`。何人もいるチャンネル（初音ミク公式など）は、タイトルに P 名があるときだけ。
  3. `npm run data:fetch`。
- 各曲の `vocalCheck: true` は、ボーカルがタイトルのクレジットで決まらなかった「不確か」な曲（「ボーカルが違う？」の提案を集める対象）。

## 収録の基準

入れるのは、次のチャンネルにある**合成音声版の公式 MV** だけ。動画 ID はすべて YouTube 公式 oEmbed で、チャンネル名（author_name）を確かめる。

1. ボカロ P 本人の公式チャンネル。
2. ボカロ P のプロジェクトや公式レーベルが運営するチャンネル（例：IA PROJECT、KEMU VOXX、TOY'S FACTORY）。
3. 合成音声の権利者の公式チャンネル（例：クリプトン・フューチャー・メディアの「Hatsune Miku」）。

入れないもの：転載、歌ってみた・カバー、ファン MV、切り抜き、耐久動画、自動生成の Topic チャンネル、Shorts、ライブ映像、本人歌唱版（合成音声版が別にある場合はそちらを入れる）。同じ曲が複数あるときは 1 本にする。1 人の P は最大 12 曲（1,000 曲追加のときに 8 曲から変えた。8 曲のままだと 660 曲しか増やせなかったため）。

そのまま入れる境目の例：作り直し版（「まにまに 2025 Edit」など）、亡くなった P の公式レーベルのチャンネル（椎名もた／U/M/A/A）、P 本人のサブチャンネル（傘村トータ）。

運営者がはっきりしないチャンネルは入れない（2026-12-05 時点では、crownrecord、ifcat110、「M＆K」、ZERO などを除外）。
- YouTube のページをスクレイピングしない。音源・映像・サムネイルを保存しない（サムネイルは `i.ytimg.com` の URL を表示するだけ、再生は youtube-nocookie の公式埋め込み）。

## レア度（`src/rarity.js`）

| 再生回数ランク | 再生数 | 出る確率 | 曲数（2,681 曲のとき） | ダブりのかけら | 交換のかけら |
|---|---|---|---|---|---|
| GOD | 1.5 億回〜 | 0.4% | 3 | +150 | 1000 |
| LR | 1 億〜1.5 億回 | 1.0% | 13 | +60 | 500 |
| UR | 3,000 万〜1 億回 | 3.6% | 97 | +25 | 250 |
| SSR | 1,000 万〜3,000 万回 | 8% | 219 | +10 | 120 |
| SR | 300 万〜1,000 万回 | 13% | 415 | +5 | 70 |
| HR | 100 万〜300 万回 | 18% | 483 | +3 | 40 |
| R | 30 万〜100 万回 | 26% | 687 | +2 | 20 |
| N | 10 万〜30 万回 | 30% | 764 | +1 | 10 |

- 8 段。最上位は案では 3 億回〜だったが、いま 3 億回を超える曲が無い（最多 2.37 億回）ので、空の段を作らないよう 1.5 億回〜にした。曲が増えて 3 億回超が出たら見直す。
- 10 連の 10 枚目は SR 以上。60 回続けて UR 以上が出なければ、次は UR 以上（天井）。確率はレア度ごとに決め、その中の曲は均等（今日のピックアップ P の曲だけ 3 倍）。パックに無い段は抜いて按分する。
- 演出：SR 以上で予兆と揺れ・昇格演出（4 回に 1 回、ひとつ下の色から）、SSR 以上で光線、UR 以上でカードが回ってキラ加工、LR は「虹確定」、GOD は「神確定」と専用の演出（暗転 → 金の GOD → 揺れ）。
- 1,647 曲中 1,581 曲を収録（2026-12-06、526 曲から 1,055 曲を追加）。10 万回未満は入らない。公式チャンネルから広く集めたので、知名度の低めの曲が増え、曲数の割合は N 15%→28%・UR 11%→5% に動いた。出る確率（段ごと）は変えていないので、引いたときの段の出やすさは前と同じ。境目は変えていない（見直す案は 2026-12-06 の報告にある）。
- その後 1,100 曲を足して 2,681 曲（2026-12-06）。曲数の割合は N 28%・R 26%・HR 18%・SR 15%・SSR 8%・UR 4%・LR と GOD は 1% 未満。

## 遊びの流れ：引く → かけら → 解放（`src/game.js`、端末の localStorage だけ）

- 回数の制限はない。最初は単発だけ。1 枚引くたびにかけら +2、ダブりはさらに上乗せ（上の表の「ダブりのかけら」）。
- かけらで順に解放する。下のゲージがいつも「次の解放」を見せる。
  | 順 | 解放 | かけら |
  |---|---|---|
  | 1 | 10 連（いつでも引ける） | 100 |
  | 2〜 | ボーカル別パック（順番は固定：初音ミク・v flower・重音テト・GUMI・鏡音リン・レン・IA・歌愛ユキ・MEIKO・巡音ルカ・可不・KAITO、そのあとに 8 曲以上になったボーカルを曲数順：音街ウナ・結月ゆかり・裏命・星界） | 150 から 60 ずつ増える（〜990） |
  - 最初の 10 連は、ログインボーナス 20 と単発 40 回前後で届く（手で遊んで 5〜7 分くらい）。
  - ボーカル別パックは、その歌声の曲が 8 曲以上あるボーカルだけ。曲が増えて新しいパックができたら、`src/game.js` の FIXED に書き足して順番を固定する。
- ログインボーナスはかけらだけ（連続 1〜7 日目：20・20・40・20・20・40・100）。
- かけらで未入手の曲と交換もできる（上の表の「交換のかけら」）。解放とどちらに使うかは遊ぶ人が決める。
- 天井（60 回で UR 以上）・ピックアップ P（3 倍）はどのパックでも同じ。実績に「10連を解放」「ボーカル別パックを 3 つ解放」を足した。
- 課金・広告・個人情報の入力はない。ブラウザーのデータを消すと記録も消える。前の版で 30 枚以上引いていた人は、10 連を解放済みにする。

## 見た目の素材（`src/skin.js`・`src/theme.css`）

- 画像素材は Codex が `art_src/socage/` に作った元素材（背景 2・パック 8・カード枠 8・ボタン土台 2・かけら 3・光 1）。`art_src/` は Codex 専用で、git には入れない（重いので .gitignore）。
- 取り込みは Python（Pillow）で：縁のノイズは「いちばん大きい連結成分だけ残す」で除去、カード枠はシートから成分ごとに切り直して中央を透明に、WebP に縮小して `public/skin/` へ（合計約 1.3MB）。
- 使う画像は `src/skin.js` の `SKIN` に書く。null にした部分は CSS のグラデーションで代わりに描く。キャラクターの絵・文字・ロゴは入っていない。

## マイリストと推しレベル（`src/main.js`・`src/oshi.css`）

- ランク（N〜GOD）は **YouTube の再生回数の目安**で、曲の良し悪しではない。画面では「再生回数ランク」と呼び、ホーム・図鑑・マイリストに 1 行の説明を置く。
- 結果のカード・詳しく・図鑑の ♡ でマイリストへ（端末に保存）。マイリストのタブで、追加順／推しレベル順に並べ替え、▶ 聴く（YouTube 埋め込み）、強化ができる。
- **推しレベル**：再生回数ランクとは別の、自分だけの評価。どの曲でも Lv1→Lv10 まで育てられる。かけら：20・29・42・61・88・128・185・269・390（計 1,212）。今の手に入り方（1 枚 +2、ダブり上乗せ、ログボ 20〜100）で、1 曲を最大にするのに遊んで数日。
- 見た目：Lv3〜 曲名が光る、Lv5〜 ピンクの光、Lv7〜 回る光の輪とキラ、Lv10（MAX）は虹の輪・星の背景・虹の曲名・「最推し」。GOD と同じくらい派手。
- 強化の演出は音ズの効果音（tier・coin・unlock、MAX は GOD のファンファーレ）。マイリストから外しても推しレベルは残る。
- 前の「推しにする」（プロフィールに 1 枚飾る）は「プロフィールに飾る」に言い換えた。

## イベントメーター「みんなで 10,000 回まわしたら 3,000 曲追加！」（pages.dev のときだけ）

- 画面：スマホはホームの上、PC は右の欄。合計・％・あと何回・自分の貢献（端末に保存）。10 連は 10 回。達成したら演出と「追加準備中」。
- 仕組み：`functions/api/spins.js`（Cloudflare Pages Functions）＋ D1。合計は `UPDATE ... SET total = total + ?` の 1 文で足すので、同時に送られても数え漏れ・二重カウントが出ない（KV は使わない）。
  - 送るのはガチャの結果の動画 ID（1〜10 個）だけ。IP はハッシュにして、1 分あたり 40 回まで数える。個人情報は集めない。
  - 通信が失敗してもガチャは普通に遊べる（メーターは「集計中」、送れなかった分は最大 50 回ぶん端末にためて次に送る）。
  - 試験：node:sqlite で D1 の代わりを作り、同時に 200 件（10 連）送って 2,000 回が漏れなく足されること、回数制限、目標到達を確かめた。開発中は `npm run dev` の `?event` で、偽の /api/spins（vite.config.js）を使ってメーターを見られる。
- 公開済み（2026-12-07）：D1 vocagacha を作り、`migrations/0001_event.sql` を当てた（合計 0・目標 10,000）。本番で 1 回引いて合計が 1 増えるのを確かめ、テストの 2 回ぶん（API から 1・画面から 1）は D1 で引き戻して 0 にした。
  - 今の合計を見る：`npx wrangler@4 d1 execute vocagacha --remote --command "SELECT * FROM event_total"`

### イベントの追加待ちの曲（`data/event_pool.json`、3,000 曲）

- 達成まで公開しない。サイトが読むのは `public/songs.json` だけで、このファイルは読まない（`build_data.mjs` も使わない）。
- 基準は本編と同じ（公式の動画、人の歌い手と合作を除く、1 人の P は本編と合わせて 12 曲まで）で、**再生回数の下限だけ 5 万回**。
- 作り方（2026-12-06）：
  1. `MIN_VIEWS=50000 OUT=event_pool_vocadb.json node scripts/harvest_vocadb.mjs 99999 12`（VocaDB、videos.list 約 385 単位）
  2. `MIN_VIEWS=50000 REUSE_RAW=1 node scripts/harvest_channels.mjs`（前に取った公式チャンネルの一覧を使い、API は使わない）
  3. `EVENT_EXTRA=event_pool_vocadb.json OUT=event_pool_channels.json node scripts/pick_harvest.mjs 99999 12`
  4. `node scripts/build_event_pool.mjs 3000`（年ごとに均して 3,000 曲。製品のデモ動画などは外す）
- 中身：3,000 曲・P 1,196 人。ランクは N（5 万〜10 万回）1,006・N 1,092・R 627・HR 208・SR 52・SSR 12・UR 3。年代は 2007-10：51・2011-14：293・2015-18：579・2019-22：917・2023-26：1,160。不確かなボーカル 796 曲。

### イベントの曲を公開する（達成したら、人が確かめてから。自動ではつながない）

自動でつなぐと、確かめていない 3,000 曲がそのまま出る・いたずらで合計が増えたときに止められないので、**手で公開する**。

1. 達成を確かめる：`npx wrangler@4 d1 execute vocagacha --remote --command "SELECT * FROM event_total"`（画面のメーターが金色になり「追加準備中」と出ている）。Leica からゆせさんに知らせ、公開してよいか返事をもらう。
2. `node scripts/release_event.mjs` → `data/candidates6.json` ができる（もうあれば止まる）。
3. `src/rarity.js` の N の `min` を `50_000`、`label` を `'5万回〜'` にする（いまの曲のランクは変わらない。5 万〜10 万回の曲が N の下に入る）。
4. `npm run data:fetch`（再生数を取り直す。約 120 単位）→ ランクの割合と新しいボーカル別パックを確かめる（新しいパックは `src/game.js` の FIXED の後ろに足す）。
5. `npm run build` → 確かめて push（pages.dev なら `npm run deploy:cf`）。メーターの文言を「追加しました」にする。

## 結果の共有（pages.dev のときだけ。準備中・まだ公開していない）

- 結果画面の「結果を共有」→ ブラウザーで共有カード（`src/shareCard.js`、JPEG 1200×630）を描き、`POST /api/share`（`functions/api/share.js`）に送る → `/r/<code>` の URL で投稿文を作る（X・LINE・リンクのコピー・画像で保存）。GitHub Pages では前のまま（X の投稿画面を開くだけ）。
- カード：当てた曲の YouTube サムネイル（i.ytimg.com、黒帯を除いて枠いっぱい）、再生回数ランク、曲名、作曲者、再生回数（10 連は合計といちばん上の曲を大きく）。UR 以上は光・粒・光る文字。出典「サムネイルは YouTube」を入れる。
- `/r/<code>`（`functions/r/[code].js`）：カード・何が当たったか・「自分も回す」・曲ごとの「YouTube で聴く」。og:title・og:description は、送られた文字でなく、サーバーが曲のデータから作る。`/og/<code>.jpg`（`functions/og/[name].js`）がカードの画像。
- 置き場所：D1 の `share`（`migrations/0002_share.sql`）。90 日で消える（新しい共有のときに少しずつ）。
- 検査：動画 ID が収録曲で 1 曲か 10 曲・JPEG・1200×630・300KB まで・IP のハッシュごとに 1 時間 20 回。
- 消す：`node scripts/share_admin.mjs list`／`delete <code>`／`delete-ip <hash>`／`stats`（CLOUDFLARE_ACCOUNT_ID を入れてから）。
- 無料枠の目安：1 枚 110〜200KB。D1 は 5GB まで（90 日で約 2.5 万〜4.5 万枚）、書き込みは 1 日 10 万行。サーバーで画像を描く形は、無料プランの CPU 上限（1 回 10ms）を超えるので使わない。
- 公開するとき：`npx wrangler@4 d1 migrations apply vocagacha --remote`（0002 を当てる）→ `npm run deploy:cf`。

## 当たった曲の自動再生（`src/player.js`）

- YouTube 公式の埋め込み（IFrame Player API、youtube-nocookie）だけを使う。音源はダウンロードしない。プレイヤーは画面に見える大きさ（高さ 200px 以上）で出す。
- 引くボタンのタップで API を読み込み始め、結果を出したら開封の効果音が終わるころ（N 0.9 秒〜GOD 4.3 秒）に再生。10 連は最後に出た最高レアの曲。
- 音つきで始まらなければ音なしで再生し「音を出す」を出す。それも止められたら「▶ 聴く」。ミュートと自動再生のオン・オフはプロフィールの設定と結果の画面で切り替え（端末に保存）。

## 効果音（`src/sound.js`）

- **効果音：Audiostock**（ゆせさんの Google ドライブ「音ズ素材」から。利用条件はゆせさんが確認済み）。
- 元の MP3 は `sound_src/`（git に入れない）。`python scripts/make_sounds.py` で、頭の無音を切り・短くし・音の大きさをそろえたモノラル 96kbps の MP3 を `public/sound/` に作る。どの素材から作ったかは `data/sound_sources.json`。選んだ候補は `sound_picks.md`。
- 鳴らす場所は `src/sound.js` の `SOUND_FILES`（キー：tap・tearTick・tear・flip・tension・promote・coin・unlock・fresh・burst・god_hit・reveal_N〜reveal_GOD）。ファイルが読めないときは、ブラウザーで合成した音で鳴る。`credit` はサイトの「このサイトについて」に出る。
- 遊ぶ人が効果音を選んだり一覧で鳴らしたりする機能は作らない。

## ボーカル（`scripts/vocals.mjs`）

- `data:fetch` のとき、YouTube Data API の snippet（動画タイトル・説明文）のクレジットから読む。タイトルにあればタイトルだけを使う。説明文は「Vocal / feat. / 歌」の行と冒頭 6 行だけを読み、プロセカなどのキャラクター一覧の行は読まない。
- 取れない曲は、曲名と P から確かめられたものだけ `data/vocals_manual.json` に根拠つきで書く（いまは 3 曲）。それ以外は「その他」。
- 各曲の `vocalSource` に取得元（youtube-title / youtube-description / manual / none）を残す。2026-12-06：タイトル 305・説明文 11・手入力 3・その他 5。
- ボーカル名は文字だけで表示する。キャラクターの画像は使わない。

## 図鑑

その端末の `localStorage` にだけ保存。サーバーは持たない。
