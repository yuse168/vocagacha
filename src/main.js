import './style.css';
import data from './data/songs.json';
import { RARITIES, ORDER, rank, rarityOf, formatViews, formatDate, makeDrawer } from './rarity.js';
import { sfx, setSound } from './sound.js';
import { store } from './store.js';
import { saveResultImage } from './shareImage.js';

const SITE_NAME = 'ボカロ曲ガチャ';
const HASHTAG = 'ボカロ曲ガチャ';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const songs = data.songs
  .map((s) => ({ ...s, rarity: rarityOf(s.views) }))
  .filter((s) => s.rarity)
  .sort((a, b) => b.views - a.views);
const asOf = formatDate(data.fetchedAt);
const isSample = data.source !== 'youtube-data-api';
const drawer = makeDrawer(songs);
setSound(store.sound);

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? Math.min(ms, 60) : ms));
const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

/* ---------- 画面の骨組み ---------- */

const app = $('#app');
app.innerHTML = `
  <header class="bar">
    <span class="logo">${SITE_NAME}</span>
    <div class="bar-actions">
      <button class="chip" id="btn-zukan" type="button">図鑑 <b class="num" id="zukan-count"></b></button>
      <button class="chip" id="btn-sound" type="button" aria-pressed="true"></button>
    </div>
  </header>

  <main class="home">
    <p class="kicker">非公式・無料・登録不要</p>
    <h1 class="title">ボカロ曲<br />ガチャ</h1>
    <p class="lead">YouTube の公式 MV <b class="num">${songs.length}</b> 曲から 1 曲。<br />再生数が多い曲ほどレア。</p>

    <button class="pack" id="pack" type="button" aria-label="1曲引く">
      ${packInner()}
    </button>

    <div class="draw">
      <button class="btn btn-primary" id="btn-one" type="button">1曲引く</button>
      <button class="btn" id="btn-ten" type="button">10連<small>10枚目は SR 以上</small></button>
    </div>

    <table class="rates" aria-label="レア度と出る確率">
      <tbody>
        ${RARITIES.map((r) => {
          const rate = drawer.rates().find((x) => x.key === r.key);
          return `<tr><th><span class="rar r-${r.key}">${r.key}</span></th><td>${r.label}</td><td class="num">${
            rate ? rate.pct.toFixed(1) + '%' : '—'
          }</td><td class="num">${drawer.pools[r.key].length}曲</td></tr>`;
        }).join('')}
      </tbody>
    </table>
    <p class="asof">YouTube 再生数・${asOf}時点${isSample ? '（見本データ：再生数は推定を含む）' : ''}</p>
  </main>

  <footer class="foot">
    <p><b>非公式のファンサイトです。</b>YouTube・各ボカロ P・レーベル・合成音声の開発元とは関係ありません。曲・MV・サムネイルの権利は、各作者と権利者にあります。</p>
    <p>収録は、ボカロ P 本人・P のプロジェクトや公式レーベル・合成音声の権利者の公式チャンネルにある公式 MV だけです（転載・歌ってみたは含めません）。再生は YouTube 公式の埋め込みプレイヤーで行い、音源や映像を保存・配布していません。</p>
    <p>図鑑はこの端末のブラウザーにだけ保存されます。<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 利用規約</a> ・ <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google プライバシーポリシー</a></p>
  </footer>

  <div class="stage" id="stage" hidden></div>
  <div class="sheet" id="sheet" hidden role="dialog" aria-modal="true"></div>
`;

function packInner(extra = '') {
  return `
    <span class="pack-strip ${extra}"><span class="perf"></span></span>
    <span class="pack-body">
      <span class="pack-name">公式MVパック</span>
      <span class="disc" aria-hidden="true"><span></span></span>
      <span class="pack-count num">${songs.length} 曲収録</span>
      <span class="pack-tiers">N・R・SR・SSR・UR</span>
    </span>`;
}

function refreshHeader() {
  $('#zukan-count').textContent = `${store.ownedCount(songs)}/${songs.length}`;
  const b = $('#btn-sound');
  b.textContent = store.sound ? '音 ON' : '音 OFF';
  b.setAttribute('aria-pressed', String(store.sound));
}
refreshHeader();

$('#btn-sound').addEventListener('click', () => {
  store.sound = !store.sound;
  setSound(store.sound);
  refreshHeader();
  sfx.tap();
});
$('#btn-one').addEventListener('click', () => open([drawer.one()]));
$('#pack').addEventListener('click', () => open([drawer.one()]));
$('#btn-ten').addEventListener('click', () => open(drawer.ten()));
$('#btn-zukan').addEventListener('click', () => openZukan());

/* ---------- カード ---------- */

function cardHTML(s, { big = false, fresh = false } = {}) {
  return `
    <article class="card r-${s.rarity} ${big ? 'card-big' : ''}" data-id="${s.id}">
      <div class="obi">
        <span class="rar-text">${s.rarity}</span>
        <span class="obi-views num">${formatViews(s.views)}</span>
      </div>
      <div class="jacket">
        <img src="${thumb(s.id)}" alt="${esc(s.title)} のサムネイル（YouTube）" loading="lazy" decoding="async" />
        ${fresh ? '<span class="new">NEW</span>' : ''}
      </div>
      <div class="meta">
        <h3 class="song">${esc(s.title)}</h3>
        <p class="producer">${esc(s.producer)}</p>
        ${big ? `<p class="asof-s">YouTube 再生数・${asOf}時点${isSample ? '（推定を含む見本）' : ''}</p>` : ''}
      </div>
    </article>`;
}

/* ---------- 開封 ---------- */

let busy = false;

async function open(pulled) {
  if (busy) return;
  busy = true;
  sfx.tap();
  const fresh = store.add(pulled);
  refreshHeader();
  const best = pulled.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a));
  const stage = $('#stage');
  const skip = { now: false };

  stage.className = `stage hint-${best.rarity}`;
  stage.hidden = false;
  stage.innerHTML = `
    <div class="flash" aria-hidden="true"></div>
    <div class="rays" aria-hidden="true"></div>
    <p class="stage-hint">タップで開ける</p>
    <div class="stage-pack">${packInner('strip-' + best.rarity)}</div>
  `;
  document.body.classList.add('lock');
  await wait(20);
  stage.classList.add('in');

  // 1 回目のタップで開封（待たずに進めたい人のため 2.4 秒で自動）
  await new Promise((res) => {
    const t = setTimeout(res, 2400);
    stage.addEventListener('click', () => (clearTimeout(t), res()), { once: true });
  });
  $('.stage-hint', stage).textContent = '';

  // 溜め：レア度が高いほど長く震える
  const hold = { N: 0, R: 120, SR: 380, SSR: 700, UR: 1100 }[best.rarity];
  if (hold) {
    if (rank(best.rarity) >= 2) sfx.tension();
    stage.classList.add('shake');
    if (best.rarity === 'UR') stage.classList.add('blackout');
    await wait(hold);
    stage.classList.remove('shake');
  }

  sfx.tear();
  stage.classList.add('torn');
  await wait(260);
  stage.classList.add(`burst`, `burst-${best.rarity}`);
  stage.classList.remove('blackout');
  if (pulled.length === 1) sfx.reveal(best.rarity);
  await wait(rank(best.rarity) >= 3 ? 520 : 260);

  stage.addEventListener('click', (e) => {
    if (e.target.closest('button, a, .card, iframe')) return;
    skip.now = true;
  });

  if (pulled.length === 1) showSingle(stage, pulled[0], fresh[0]);
  else await showTen(stage, pulled, fresh, skip);
  busy = false;
}

function closeStage() {
  const stage = $('#stage');
  stage.hidden = true;
  stage.innerHTML = '';
  document.body.classList.remove('lock');
}

function showSingle(stage, s, fresh) {
  const wrap = document.createElement('div');
  wrap.className = 'result result-one';
  wrap.innerHTML = `
    <p class="result-label r-text-${s.rarity}">${rarityLine(s.rarity)}</p>
    ${cardHTML(s, { big: true, fresh })}
    ${playerHTML(s)}
    <div class="result-actions">
      <button class="btn btn-primary" data-act="again" type="button">もう1曲引く</button>
      <button class="btn" data-act="share" type="button">X に投稿</button>
      <button class="btn btn-quiet" data-act="image" type="button">結果を画像で保存</button>
      <button class="btn btn-quiet" data-act="close" type="button">とじる</button>
    </div>`;
  stage.append(wrap);
  bindPlayer(wrap, s);
  wrap.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again') {
      closeStage();
      open([drawer.one()]);
    } else if (act === 'share') shareToX([s]);
    else if (act === 'image') saveResultImage([s], { asOf, siteName: SITE_NAME, sample: isSample });
    else if (act === 'close') closeStage();
  });
}

function rarityLine(r) {
  return {
    N: 'N　10万回再生〜',
    R: 'R　100万回再生〜',
    SR: 'SR　1,000万回再生〜',
    SSR: 'SSR　5,000万回再生〜',
    UR: 'UR　1億回再生〜',
  }[r];
}

async function showTen(stage, pulled, fresh, skip) {
  const wrap = document.createElement('div');
  wrap.className = 'result result-ten';
  wrap.innerHTML = `
    <p class="result-label">10連の結果</p>
    <div class="grid10">
      ${pulled
        .map(
          (s, i) => `
        <button class="slot" type="button" data-i="${i}" aria-label="${i + 1}枚目">
          <span class="slot-back"></span>
          <span class="slot-front r-${s.rarity}">
            <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="eager" />
            <span class="slot-rar">${s.rarity}</span>
          </span>
        </button>`
        )
        .join('')}
    </div>
    <p class="ten-skip">タップで全部めくる</p>
    <ol class="ten-list" hidden></ol>
    <div class="result-actions" hidden>
      <button class="btn btn-primary" data-act="again" type="button">もう10連</button>
      <button class="btn" data-act="share" type="button">X に投稿</button>
      <button class="btn btn-quiet" data-act="image" type="button">結果を画像で保存</button>
      <button class="btn btn-quiet" data-act="close" type="button">とじる</button>
    </div>`;
  stage.append(wrap);
  const slots = [...wrap.querySelectorAll('.slot')];

  for (let i = 0; i < slots.length; i++) {
    const s = pulled[i];
    slots[i].classList.add('flipped');
    if (!skip.now) {
      if (rank(s.rarity) >= 2) {
        sfx.reveal(s.rarity);
        stage.classList.remove('pop', 'pop-SR', 'pop-SSR', 'pop-UR');
        void stage.offsetWidth;
        stage.classList.add('pop', `pop-${s.rarity}`);
        await wait(rank(s.rarity) >= 3 ? 650 : 360);
      } else {
        sfx.flip();
        await wait(170);
      }
    }
  }
  if (skip.now) sfx.reveal(pulled.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a)).rarity);
  $('.ten-skip', wrap).remove();

  const list = $('.ten-list', wrap);
  list.innerHTML = pulled
    .map(
      (s, i) => `
      <li><button class="row" type="button" data-i="${i}">
        <span class="rar r-${s.rarity}">${s.rarity}</span>
        <span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-p">${esc(s.producer)}</span></span>
        <span class="row-views num">${formatViews(s.views)}</span>
        ${fresh[i] ? '<span class="new new-inline">NEW</span>' : ''}
      </button></li>`
    )
    .join('');
  list.hidden = false;
  $('.result-actions', wrap).hidden = false;

  wrap.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-i]');
    if (pick) return openDetail(pulled[+pick.dataset.i]);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again') {
      closeStage();
      open(drawer.ten());
    } else if (act === 'share') shareToX(pulled);
    else if (act === 'image') saveResultImage(pulled, { asOf, siteName: SITE_NAME, sample: isSample });
    else if (act === 'close') closeStage();
  });
}

/* ---------- 埋め込みプレイヤー（タップしてから読み込む） ---------- */

function playerHTML(s) {
  return `
    <div class="player" data-id="${s.id}">
      <button class="play" type="button" data-play>
        <span class="play-icon" aria-hidden="true"></span>ここで聴く<small>YouTube の埋め込みプレイヤー</small>
      </button>
      <a class="yt-link" href="${watchUrl(s.id)}" target="_blank" rel="noopener">YouTube で開く・${esc(s.channel || s.producer)}</a>
    </div>`;
}

function bindPlayer(root, s) {
  const btn = $('[data-play]', root);
  if (!btn) return;
  btn.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.className = 'yt';
    frame.src = `https://www.youtube-nocookie.com/embed/${s.id}?autoplay=1&playsinline=1&rel=0`;
    frame.title = `${s.title} / ${s.producer}（YouTube）`;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    btn.replaceWith(frame);
  });
}

/* ---------- 詳細シート・図鑑 ---------- */

function openSheet(html, onClick) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<div class="sheet-scrim" data-close></div><div class="sheet-body">${html}</div>`;
  sheet.hidden = false;
  document.body.classList.add('lock');
  const handler = (e) => {
    if (e.target.closest('[data-close]')) {
      sheet.hidden = true;
      sheet.innerHTML = '';
      sheet.removeEventListener('click', handler);
      if ($('#stage').hidden) document.body.classList.remove('lock');
      return;
    }
    onClick?.(e);
  };
  sheet.addEventListener('click', handler);
  return sheet;
}

function openDetail(s) {
  const sheet = openSheet(`
    <button class="sheet-close" type="button" data-close aria-label="とじる">とじる</button>
    ${cardHTML(s, { big: true })}
    ${playerHTML(s)}
    <p class="owned-n">この曲を引いた回数：<b class="num">${store.count(s.id)}</b></p>
    <div class="result-actions">
      <button class="btn" data-act="share" type="button">X に投稿</button>
    </div>`, (e) => {
    if (e.target.closest('[data-act="share"]')) shareToX([s]);
  });
  bindPlayer(sheet, s);
}

function openZukan() {
  const owned = store.ownedCount(songs);
  const tiers = [...ORDER].reverse();
  const html = `
    <button class="sheet-close" type="button" data-close aria-label="とじる">とじる</button>
    <h2 class="zukan-title">図鑑 <span class="num">${owned} / ${songs.length}</span> 曲</h2>
    <div class="meter" role="img" aria-label="${songs.length}曲中${owned}曲"><span style="width:${(owned / songs.length) * 100}%"></span></div>
    ${tiers
      .map((k) => {
        const pool = drawer.pools[k];
        if (!pool.length) return '';
        const n = pool.filter((s) => store.has(s.id)).length;
        return `
        <section class="tier">
          <h3><span class="rar r-${k}">${k}</span><span class="num">${n} / ${pool.length}</span></h3>
          <div class="zgrid">
            ${pool
              .map((s) =>
                store.has(s.id)
                  ? `<button class="zcell r-${s.rarity}" type="button" data-id="${s.id}">
                      <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="lazy" />
                      <span class="zname">${esc(s.title)}</span>
                      <span class="zp">${esc(s.producer)}</span>
                      ${store.count(s.id) > 1 ? `<span class="zx num">×${store.count(s.id)}</span>` : ''}
                    </button>`
                  : `<div class="zcell zlock r-${s.rarity}"><span class="zq">？</span><span class="zname">未開封</span><span class="zp num">${formatViews(s.views)}</span></div>`
              )
              .join('')}
          </div>
        </section>`;
      })
      .join('')}
    <p class="asof">YouTube 再生数・${asOf}時点${isSample ? '（見本データ：再生数は推定を含む）' : ''}</p>`;
  openSheet(html, (e) => {
    const c = e.target.closest('.zcell[data-id]');
    if (c) openDetail(songs.find((s) => s.id === c.dataset.id));
  });
}

/* ---------- 共有 ---------- */

function shareToX(list) {
  const best = list.reduce((a, s) => (rank(s.rarity) > rank(a.rarity) ? s : a));
  let text;
  if (list.length === 1) {
    text = `【${best.rarity}】${best.title} / ${best.producer} を引いた\nYouTube ${formatViews(best.views)}（${asOf}時点${isSample ? '・推定' : ''}）`;
  } else {
    const counts = [...ORDER]
      .reverse()
      .map((k) => [k, list.filter((s) => s.rarity === k).length])
      .filter(([, n]) => n)
      .map(([k, n]) => `${k}×${n}`)
      .join(' ');
    text = `10連の結果：${counts}\nいちばん上は【${best.rarity}】${best.title} / ${best.producer}`;
  }
  text += `\n#${HASHTAG}`;
  const url = `${location.origin}${location.pathname}`;
  const href = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  window.open(href, '_blank', 'noopener');
}

// 確認用（npm run dev のときだけ）：window.__force('SSR') でそのレア度を 1 回開ける
if (import.meta.env.DEV) {
  window.__force = (k) => {
    const pool = drawer.pools[k];
    if (pool?.length) open([pool[Math.floor(Math.random() * pool.length)]]);
  };
}
