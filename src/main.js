import './style.css';
import data from './data/songs.json';
import { RARITIES, ORDER, rank, best, rarityOf, formatViews, formatDate, activeRates } from './rarity.js';
import { S, save, owns, ownedCount } from './store.js';
import { createGame, checkIn, left, msToReset, PITY, DAILY, SHARD_COST } from './game.js';
import { achievementList, checkAchievements, FRAMES, frameUnlocked } from './achievements.js';
import { sfx, setSound } from './sound.js';
import { buzz, BUZZ, confetti, flyTo, holo, wait, reduceMotion } from './fx.js';
import { saveResultImage, saveProfileImage } from './shareImage.js';

const SITE_NAME = 'ボカロ曲ガチャ';
const HASHTAG = 'ボカロ曲ガチャ';

const songs = data.songs
  .map((s) => ({ ...s, rarity: rarityOf(s.views) }))
  .filter((s) => s.rarity)
  .sort((a, b) => b.views - a.views);
const byId = new Map(songs.map((s) => [s.id, s]));
const asOf = formatDate(data.fetchedAt);
const isSample = data.source !== 'youtube-data-api';
const game = createGame(songs);
setSound(S.sound);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
const pct = () => Math.floor((ownedCount(songs) / songs.length) * 100);
const titleText = () => achievementList(songs).find((a) => a.id === S.title)?.title || '';
const fmtTime = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/* ---------- アイコン（線の太さをそろえた 1 セット） ---------- */
const ICON = {
  pack: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M5 7h14"/><circle cx="12" cy="14" r="3.5"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5h6.5a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z"/><path d="M20 4.5h-6.5a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2H20z"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6"/></svg>',
  shard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19 9l-7 12.5L5 9z"/><path d="M5 9h14M12 2.5 9.5 9l2.5 12.5L14.5 9z"/></svg>',
};

/* ---------- 骨組み ---------- */
const app = $('#app');
app.innerHTML = `
  <header class="top">
    <span class="logo">${SITE_NAME}</span>
    <span class="shards" aria-label="かけら">${ICON.shard}<b class="num" id="shard-n"></b></span>
  </header>

  <main class="view" id="v-gacha"></main>
  <main class="view" id="v-zukan" hidden></main>
  <main class="view" id="v-me" hidden></main>

  <div class="dock" id="dock">
    <button class="btn btn-primary" id="btn-one" type="button"></button>
    <button class="btn" id="btn-ten" type="button"></button>
  </div>
  <nav class="tabbar" aria-label="画面の切り替え">
    <button type="button" data-tab="gacha" aria-current="page">${ICON.pack}<span>ガチャ</span></button>
    <button type="button" data-tab="zukan" id="tab-zukan">${ICON.book}<span>図鑑</span><i class="badge" id="new-badge" hidden></i></button>
    <button type="button" data-tab="me">${ICON.me}<span>プロフィール</span></button>
  </nav>

  <div class="stage" id="stage" hidden></div>
  <div class="sheet" id="sheet" hidden role="dialog" aria-modal="true"></div>
  <div class="toasts" id="toasts" aria-live="polite"></div>
`;

let tab = 'gacha';

/* ---------- 共通の表示更新 ---------- */
function refreshChrome() {
  $('#shard-n').textContent = S.shards.toLocaleString('ja-JP');
  const nb = $('#new-badge');
  nb.hidden = !S.newIds.length;
  nb.textContent = S.newIds.length > 99 ? '99+' : S.newIds.length;
  const one = left('single');
  const ten = left('ten');
  const t = fmtTime(msToReset());
  $('#btn-one').innerHTML = one ? `1曲引く<small>今日あと ${one} 回</small>` : `1曲引く<small>回復まで ${t}</small>`;
  $('#btn-ten').innerHTML = ten ? `10連<small>あと ${ten} 回・SR以上1枚</small>` : `10連<small>回復まで ${t}</small>`;
  $('#btn-one').classList.toggle('is-empty', !one);
  $('#btn-ten').classList.toggle('is-empty', !ten);
  $('#dock').hidden = tab !== 'gacha';
}

function showTab(name) {
  if (tab === 'zukan' && name !== 'zukan' && S.newIds.length) {
    S.newIds = [];
    save();
  }
  tab = name;
  for (const b of $$('.tabbar button')) b.toggleAttribute('aria-current', b.dataset.tab === name);
  for (const v of ['gacha', 'zukan', 'me']) $(`#v-${v}`).hidden = v !== name;
  if (name === 'gacha') renderGacha();
  if (name === 'zukan') renderZukan();
  if (name === 'me') renderMe();
  refreshChrome();
  window.scrollTo(0, 0);
}
$('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  sfx.tap();
  showTab(b.dataset.tab);
});

/* ---------- ガチャ画面 ---------- */
function packInner(stripClass = '') {
  return `
    <span class="pack-strip ${stripClass}"><span class="perf"></span></span>
    <span class="glow" aria-hidden="true"></span>
    <span class="pack-body">
      <span class="pack-name">公式MVパック</span>
      <span class="disc" aria-hidden="true"><span></span></span>
      <span class="pack-count num">${songs.length} 曲収録</span>
    </span>`;
}

function renderGacha() {
  const toPity = PITY - S.pity;
  const pu = game.pickup;
  const puSongs = pu ? songs.filter((s) => s.producer === pu) : [];
  $('#v-gacha').innerHTML = `
    ${
      pu
        ? `<section class="pickup">
        <span class="pickup-tag">今日のピックアップ</span>
        <b class="pickup-p">${esc(pu)}</b>
        <span class="pickup-note">${puSongs.length} 曲が 3 倍出やすい・0 時に入れ替え</span>
      </section>`
        : ''
    }
    <button class="pack" id="pack" type="button" aria-label="1曲引く">${packInner()}</button>
    <p class="pack-hint">引いたら、<b>帯を指で右へなぞって</b>開ける</p>

    <section class="meters">
      <div class="meter-row">
        <span>SSR 以上確定まで</span><b class="num">あと ${toPity} 回</b>
      </div>
      <div class="bar" role="img" aria-label="天井まで ${S.pity} / ${PITY}"><span style="width:${(S.pity / PITY) * 100}%"></span></div>
      <div class="meter-row">
        <span>図鑑</span><b class="num">${ownedCount(songs)} / ${songs.length}（${pct()}%）</b>
      </div>
    </section>

    <details class="rates">
      <summary>レア度と出る確率</summary>
      <table><tbody>
        ${activeRates(game.pools)
          .map(
            (r) =>
              `<tr><th><span class="rar r-${r.key}">${r.key}</span></th><td>${r.label}</td><td class="num">${r.pct.toFixed(1)}%</td><td class="num">${game.pools[r.key].length}曲</td></tr>`
          )
          .join('')}
      </tbody></table>
      <p>10連の 10 枚目は SR 以上。${PITY} 回続けて SSR 以上が出なければ、次は SSR 以上。ピックアップは同じレア度の中で 3 倍。</p>
    </details>
    <p class="asof">YouTube 再生数・${asOf}時点${isSample ? '（見本データ：再生数は推定を含む）' : ''}</p>
    <p class="legal-short">非公式ファンサイトです。曲・MV・サムネイルの権利は各作者と権利者にあります。<button type="button" class="link" id="about-link">このサイトについて</button></p>
  `;
  $('#pack').addEventListener('click', () => startDraw('single'));
  $('#about-link').addEventListener('click', openAbout);
}

$('#btn-one').addEventListener('click', () => startDraw('single'));
$('#btn-ten').addEventListener('click', () => startDraw('ten'));

/* ---------- カード ---------- */
function cardHTML(s, { big = false, fresh = false, frame = '' } = {}) {
  const shiny = rank(s.rarity) >= 3 ? 'holo' : '';
  return `
    <article class="card r-${s.rarity} ${big ? 'card-big' : ''} ${shiny} ${frame ? 'frame-' + frame : ''}" data-id="${s.id}">
      <div class="obi">
        <span class="rar-text">${s.rarity}</span>
        <span class="obi-views num">${formatViews(s.views)}</span>
      </div>
      <div class="jacket">
        <img src="${thumb(s.id)}" alt="${esc(s.title)} のサムネイル（YouTube）" decoding="async" />
        ${fresh ? '<span class="new">NEW</span>' : ''}
      </div>
      <div class="meta">
        <h3 class="song">${esc(s.title)}</h3>
        <p class="producer">${esc(s.producer)}</p>
        ${big ? `<p class="asof-s">YouTube 再生数・${asOf}時点${isSample ? '（推定を含む見本）' : ''}</p>` : ''}
      </div>
    </article>`;
}

function playerHTML(s) {
  return `
    <div class="player">
      <button class="play" type="button" data-play="${s.id}">
        <span class="play-icon" aria-hidden="true"></span>ここで聴く<small>YouTube の埋め込みプレイヤー</small>
      </button>
      <a class="yt-link" href="${watchUrl(s.id)}" target="_blank" rel="noopener">YouTube で開く・${esc(s.channel || s.producer)}</a>
    </div>`;
}

function bindPlayer(root) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-play]');
    if (!btn) return;
    const s = byId.get(btn.dataset.play);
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

/* ---------- 開封 ---------- */
let busy = false;

function toast(html, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = html;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

async function startDraw(kind) {
  if (busy) return;
  if (!left(kind)) {
    sfx.tap();
    toast(`今日の${kind === 'ten' ? '10連' : '単発'}は終わりです。<b class="num">${fmtTime(msToReset())}</b> 後に回復します。図鑑ではかけらで交換できます。`);
    return;
  }
  busy = true;
  sfx.tap();
  const results = game.draw(kind); // 図鑑の NEW の数は、開封を見せ終わってから更新する
  try {
    await opening(results, kind);
  } finally {
    busy = false;
  }
}

/** 帯を指でなぞって破る。タップでも開く。破れたら resolve */
function tearInteraction(stage, onProgress) {
  return new Promise((resolve) => {
    let startX = null;
    let p = 0;
    let lastStep = 0;
    let done = false;
    const ctl = new AbortController();
    const set = (v) => {
      p = Math.max(0, Math.min(1, v));
      stage.style.setProperty('--tear', p.toFixed(3));
      const step = Math.floor(p * 10);
      if (step > lastStep) {
        sfx.tearTick(p);
        buzz(BUZZ.tick);
      }
      lastStep = step;
      onProgress(p);
    };
    const finish = () => {
      if (done) return;
      done = true;
      ctl.abort();
      resolve();
    };
    const auto = (to) => {
      const from = p;
      const t0 = performance.now();
      const dur = to === 1 ? 420 : 200;
      (function f(t) {
        const k = Math.min(1, (t - t0) / dur);
        set(from + (to - from) * (1 - (1 - k) ** 2));
        if (k < 1) requestAnimationFrame(f);
        else if (to === 1) finish();
      })(t0);
    };
    const o = { signal: ctl.signal };
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      startX = e.clientX;
    }, o);
    stage.addEventListener('pointermove', (e) => {
      if (startX == null) return;
      set((e.clientX - startX) / Math.min(260, innerWidth * 0.6));
      if (p >= 1) finish();
    }, o);
    const up = (e) => {
      if (startX == null) return;
      const moved = Math.abs(e.clientX - startX);
      startX = null;
      if (moved < 10 || p > 0.5) auto(1);
      else auto(0);
    };
    stage.addEventListener('pointerup', up, o);
    stage.addEventListener('pointercancel', up, o);
  });
}

async function opening(results, kind) {
  const songsOut = results.map((r) => r.song);
  const top = best(songsOut).rarity;
  // 昇格演出：SR 以上のとき 4 回に 1 回、ひとつ下の色から始めて上がる
  const promo = rank(top) >= 2 && Math.random() < 0.25;
  let shown = promo ? ORDER[rank(top) - 1] : top;

  const stage = $('#stage');
  stage.className = `stage g-${shown}`;
  stage.style.setProperty('--tear', 0);
  stage.hidden = false;
  stage.innerHTML = `
    <div class="flash" aria-hidden="true"></div>
    <div class="rays" aria-hidden="true"></div>
    <div class="stage-pack">${packInner()}</div>
    <p class="stamp" aria-hidden="true">虹確定</p>
    <p class="stage-hint">帯を右へなぞって開ける<small>タップでも開きます</small></p>
  `;
  document.body.classList.add('lock');
  await wait(20);
  stage.classList.add('in');

  let stamped = false;
  await tearInteraction(stage, (p) => {
    stage.classList.toggle('shaking', p > 0.05 && rank(shown) >= 2);
    if (shown === 'UR' && p > 0.5 && !stamped) {
      stamped = true;
      stage.classList.add('stamped');
      buzz(BUZZ.SR);
    }
  });
  $('.stage-hint', stage).remove();
  sfx.tear();
  buzz(BUZZ.tear);
  stage.classList.remove('shaking');
  stage.classList.add('torn');
  await wait(380);

  if (promo) {
    stage.classList.add('charge');
    await wait(520);
    sfx.promote();
    buzz(BUZZ.promote);
    stage.classList.add('promote');
    await wait(260);
    shown = top;
    stage.classList.remove(...ORDER.map((k) => `g-${k}`));
    stage.classList.add(`g-${top}`);
    if (top === 'UR') stage.classList.add('stamped');
    await wait(420);
  }

  stage.classList.add('burst', `burst-${top}`);
  if (results.length === 1) {
    sfx.reveal(top);
    buzz(BUZZ[top]);
    confetti(top);
  }
  await wait(rank(top) >= 3 ? 560 : 300);

  if (results.length === 1) showSingle(stage, results[0], kind);
  else await showTen(stage, results, kind);
}

function closeStage() {
  const stage = $('#stage');
  stage.hidden = true;
  stage.innerHTML = '';
  stage.className = 'stage';
  document.body.classList.remove('lock');
  renderGacha();
  refreshChrome();
}

function rarityLine(r) {
  return { N: 'N　10万回再生〜', R: 'R　100万回再生〜', SR: 'SR　1,000万回再生〜', SSR: 'SSR　5,000万回再生〜', UR: 'UR　1億回再生〜' }[r];
}

function afterReveal(results, sourceEls) {
  // 新しい曲は図鑑へ飛ばす。実績はトーストで知らせる
  const tabEl = $('#tab-zukan');
  results.forEach((r, i) => {
    if (r.fresh && i < 4) setTimeout(() => flyTo(sourceEls[i], tabEl).then(refreshChrome), 500 + i * 160);
  });
  const shards = results.reduce((a, r) => a + r.shards, 0);
  if (shards) {
    setTimeout(() => {
      sfx.coin();
      toast(`ダブりが<b>かけら +${shards}</b> になりました`);
    }, 900);
  }
  const got = checkAchievements(songs);
  got.forEach((a, i) =>
    setTimeout(() => {
      sfx.unlock();
      buzz(BUZZ.SR);
      toast(`<span class="toast-k">実績</span>${esc(a.name)}<br><small>称号「${esc(a.title)}」</small>`, 'toast-ach');
    }, 1500 + i * 900)
  );
  refreshChrome();
}

function actionsHTML(kind) {
  const n = left(kind);
  return `
    <div class="stage-actions">
      <button class="btn btn-primary" data-act="again" type="button" ${n ? '' : 'disabled'}>${kind === 'ten' ? 'もう10連' : 'もう1曲'}<small>${n ? `今日あと ${n} 回` : '今日は終わり'}</small></button>
      <button class="btn" data-act="share" type="button">X に投稿</button>
      <button class="btn btn-quiet" data-act="image" type="button">画像で保存</button>
      <button class="btn btn-quiet" data-act="close" type="button">とじる</button>
    </div>`;
}

function bindActions(root, results, kind) {
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const list = results.map((r) => r.song);
    if (act === 'again') {
      closeStage();
      startDraw(kind);
    } else if (act === 'share') shareToX(list);
    else if (act === 'image') saveResultImage(list, shareOpts());
    else if (act === 'close') closeStage();
  });
}

function showSingle(stage, r, kind) {
  const s = r.song;
  const wrap = document.createElement('div');
  wrap.className = `result result-one spin-${s.rarity}`;
  wrap.innerHTML = `
    <p class="result-label r-text-${s.rarity}">${rarityLine(s.rarity)}</p>
    ${cardHTML(s, { big: true, fresh: r.fresh })}
    ${r.shards ? `<p class="dup">ダブり：<b>かけら +${r.shards}</b>（引いた回数 ${S.owned[s.id]}）</p>` : ''}
    ${playerHTML(s)}
    ${actionsHTML(kind)}`;
  stage.append(wrap);
  holo($('.card', wrap));
  bindPlayer(wrap);
  bindActions(wrap, [r], kind);
  afterReveal([r], [$('.card', wrap)]);
}

async function showTen(stage, results, kind) {
  // いちばんレアな 1 枚を最後にとっておく
  const order = [...results];
  const bi = order.reduce((m, r, i) => (rank(r.song.rarity) > rank(order[m].song.rarity) ? i : m), 0);
  order.push(order.splice(bi, 1)[0]);

  const wrap = document.createElement('div');
  wrap.className = 'result result-ten';
  wrap.innerHTML = `
    <p class="result-label">10連</p>
    <div class="grid10">
      ${order
        .map(
          (r, i) => `
        <button class="slot" type="button" data-i="${i}" aria-label="${i + 1}枚目">
          <span class="slot-back"></span>
          <span class="slot-front r-${r.song.rarity}">
            <img src="${thumb(r.song.id, 'mqdefault')}" alt="" />
            <span class="slot-rar">${r.song.rarity}</span>
            ${r.fresh ? '<i class="slot-new">NEW</i>' : ''}
          </span>
        </button>`
        )
        .join('')}
    </div>
    <div class="ten-bottom"><button class="btn btn-quiet" id="skip" type="button">スキップ</button></div>
    <ol class="ten-list" hidden></ol>`;
  stage.append(wrap);
  const slots = $$('.slot', wrap);
  let skip = false;
  $('#skip', wrap).addEventListener('click', () => {
    skip = true;
  });

  for (let i = 0; i < slots.length; i++) {
    const r = order[i];
    const rr = rank(r.song.rarity);
    const isLast = i === slots.length - 1;
    if (skip) {
      slots[i].classList.add('flipped');
      continue;
    }
    if (isLast && rr >= 2) {
      // 最後の 1 枚：溜めてから大きく見せる
      slots[i].classList.add('charging', `c-${r.song.rarity}`);
      sfx.tension();
      buzz(BUZZ.tear);
      await wait(rr >= 3 ? 900 : 500);
      slots[i].classList.remove('charging');
      slots[i].classList.add('flipped');
      sfx.reveal(r.song.rarity);
      buzz(BUZZ[r.song.rarity]);
      confetti(r.song.rarity);
      flashStage(stage, r.song.rarity);
      if (rr >= 3) await bigReveal(stage, r);
      else await wait(420);
    } else {
      slots[i].classList.add('flipped');
      if (rr >= 2) {
        sfx.reveal(r.song.rarity);
        buzz(BUZZ[r.song.rarity]);
        flashStage(stage, r.song.rarity);
        await wait(420);
      } else {
        sfx.flip();
        await wait(Math.max(120, 240 - i * 14));
      }
    }
  }
  if (skip) {
    const top = best(order.map((r) => r.song)).rarity;
    sfx.reveal(top);
    buzz(BUZZ[top]);
    confetti(top);
  }
  $('.ten-bottom', wrap).remove();

  const list = $('.ten-list', wrap);
  list.innerHTML = order
    .map(
      (r, i) => `
      <li><button class="row" type="button" data-row="${i}">
        <span class="rar r-${r.song.rarity}">${r.song.rarity}</span>
        <span class="row-main"><span class="row-title">${esc(r.song.title)}</span><span class="row-p">${esc(r.song.producer)}</span></span>
        <span class="row-views num">${formatViews(r.song.views)}</span>
        ${r.fresh ? '<span class="new new-inline">NEW</span>' : `<span class="row-shard num">+${r.shards}</span>`}
      </button></li>`
    )
    .join('');
  list.hidden = false;
  wrap.insertAdjacentHTML('beforeend', actionsHTML(kind));
  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-row]');
    if (row) openDetail(order[+row.dataset.row].song);
  });
  bindActions(wrap, order, kind);
  afterReveal(order, slots);
}

function flashStage(stage, rarity) {
  stage.classList.remove('pop', ...ORDER.map((k) => `pop-${k}`));
  void stage.offsetWidth;
  stage.classList.add('pop', `pop-${rarity}`);
}

function bigReveal(stage, r) {
  return new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = `big-reveal spin-${r.song.rarity}`;
    ov.innerHTML = `${cardHTML(r.song, { big: true, fresh: r.fresh })}<p class="big-tap">タップで続ける</p>`;
    stage.append(ov);
    holo($('.card', ov));
    const done = () => {
      ov.remove();
      resolve();
    };
    ov.addEventListener('click', done, { once: true });
    setTimeout(() => ov.isConnected && done(), 2600);
  });
}

/* ---------- シート（詳細・交換・案内） ---------- */
function openSheet(html, onClick) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<div class="sheet-scrim" data-close></div><div class="sheet-body"><div class="grabber" aria-hidden="true"></div>${html}</div>`;
  sheet.hidden = false;
  document.body.classList.add('lock');
  const handler = (e) => {
    if (e.target.closest('[data-close]')) return closeSheet();
    onClick?.(e);
  };
  sheet.addEventListener('click', handler);
  sheet._handler = handler;
  return sheet;
}
function closeSheet() {
  const sheet = $('#sheet');
  sheet.removeEventListener('click', sheet._handler);
  sheet.hidden = true;
  sheet.innerHTML = '';
  if ($('#stage').hidden) document.body.classList.remove('lock');
}

function openDetail(s) {
  const isFav = S.fav === s.id;
  const sheet = openSheet(
    `
    ${cardHTML(s, { big: true })}
    ${playerHTML(s)}
    <p class="owned-n">引いた回数 <b class="num">${S.owned[s.id] || 0}</b></p>
    <div class="sheet-actions">
      <button class="btn ${isFav ? '' : 'btn-primary'}" data-act="fav" type="button">${isFav ? '推しにしています' : '推しにする'}</button>
      <button class="btn" data-act="share" type="button">X に投稿</button>
      <button class="btn btn-quiet" data-close type="button">とじる</button>
    </div>`,
    (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') {
        S.fav = s.id;
        save();
        sfx.unlock();
        toast(`「${esc(s.title)}」を推しカードにしました`);
        closeSheet();
        if (tab === 'me') renderMe();
      } else if (act === 'share') shareToX([s]);
    }
  );
  holo($('.card', sheet));
  bindPlayer(sheet);
}

function openExchange(s) {
  const cost = SHARD_COST[s.rarity];
  const can = S.shards >= cost;
  openSheet(
    `
    <h2 class="sheet-title">かけらで交換</h2>
    <div class="ex-card r-${s.rarity}">
      <span class="rar r-${s.rarity}">${s.rarity}</span>
      <div><b>${esc(s.title)}</b><br><small>${esc(s.producer)}・${formatViews(s.views)}</small></div>
    </div>
    <p class="ex-cost">必要 <b class="num">${cost}</b>　手持ち <b class="num">${S.shards}</b></p>
    <p class="ex-note">かけらは、ダブったカードと毎日のログインでたまります。</p>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-act="ex" type="button" ${can ? '' : 'disabled'}>${can ? `かけら ${cost} で交換` : `あと ${cost - S.shards} 足りません`}</button>
      <button class="btn btn-quiet" data-close type="button">とじる</button>
    </div>`,
    (e) => {
      if (!e.target.closest('[data-act="ex"]')) return;
      if (!game.exchange(s)) return;
      sfx.coin();
      sfx.reveal(s.rarity);
      buzz(BUZZ[s.rarity]);
      confetti(s.rarity);
      closeSheet();
      openDetail(s);
      afterReveal([{ song: s, fresh: false, shards: 0 }], []);
      renderZukan();
    }
  );
}

/* ---------- 図鑑 ---------- */
let zukanMode = 'rarity';
function zcell(s) {
  if (owns(s.id)) {
    return `<button class="zcell r-${s.rarity}" type="button" data-id="${s.id}">
      <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="lazy" decoding="async" width="320" height="180" />
      <span class="zname">${esc(s.title)}</span>
      <span class="zp">${esc(s.producer)}</span>
      ${S.newIds.includes(s.id) ? '<i class="znew">NEW</i>' : ''}
      ${S.owned[s.id] > 1 ? `<span class="zx num">×${S.owned[s.id]}</span>` : ''}
      ${S.fav === s.id ? '<span class="zfav">推し</span>' : ''}
    </button>`;
  }
  return `<button class="zcell zlock r-${s.rarity}" type="button" data-lock="${s.id}">
    <span class="zq">？</span>
    <span class="zname">${esc(s.producer)}</span>
    <span class="zp num">${formatViews(s.views)}</span>
    <span class="zp zcost num">${ICON.shard}${SHARD_COST[s.rarity]}</span>
  </button>`;
}

function renderZukan() {
  const own = ownedCount(songs);
  let body;
  if (zukanMode === 'rarity') {
    body = [...ORDER]
      .reverse()
      .map((k) => {
        const pool = game.pools[k];
        if (!pool.length) return '';
        const n = pool.filter((s) => owns(s.id)).length;
        return `<section class="tier"><h3><span class="rar r-${k}">${k}</span><span class="num">${n} / ${pool.length}</span>${n === pool.length ? '<span class="comp">コンプ</span>' : ''}</h3><div class="zgrid">${pool.map(zcell).join('')}</div></section>`;
      })
      .join('');
  } else {
    const byP = {};
    for (const s of songs) (byP[s.producer] ||= []).push(s);
    body = Object.entries(byP)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ja'))
      .map(([p, l]) => {
        const n = l.filter((s) => owns(s.id)).length;
        return `<section class="tier"><h3><span class="pname">${esc(p)}</span><span class="num">${n} / ${l.length}</span>${n === l.length && l.length >= 2 ? '<span class="comp">コンプ</span>' : ''}${p === game.pickup ? '<span class="pu">ピックアップ</span>' : ''}</h3><div class="zgrid">${l.map(zcell).join('')}</div></section>`;
      })
      .join('');
  }
  $('#v-zukan').innerHTML = `
    <section class="zhead">
      <h1 class="zukan-title">図鑑</h1>
      <p class="zukan-n"><b class="num">${own}</b> / ${songs.length} 曲<span class="num">${pct()}%</span></p>
      <div class="bar bar-thick"><span style="width:${(own / songs.length) * 100}%"></span></div>
      <p class="zhelp">？のカードは、かけらで交換できます（手持ち <b class="num">${S.shards}</b>）</p>
      <div class="seg" role="tablist">
        <button type="button" role="tab" data-mode="rarity" aria-selected="${zukanMode === 'rarity'}">レア度</button>
        <button type="button" role="tab" data-mode="p" aria-selected="${zukanMode === 'p'}">P 別</button>
      </div>
    </section>
    ${body}
    <p class="asof">YouTube 再生数・${asOf}時点${isSample ? '（見本データ：再生数は推定を含む）' : ''}</p>`;
}
$('#v-zukan').addEventListener('click', (e) => {
  const m = e.target.closest('[data-mode]');
  if (m) {
    zukanMode = m.dataset.mode;
    sfx.tap();
    return renderZukan();
  }
  const c = e.target.closest('[data-id]');
  if (c) return openDetail(byId.get(c.dataset.id));
  const l = e.target.closest('[data-lock]');
  if (l) openExchange(byId.get(l.dataset.lock));
});

/* ---------- プロフィール ---------- */
function renderMe() {
  const fav = S.fav && owns(S.fav) ? byId.get(S.fav) : null;
  const list = achievementList(songs);
  const earned = list.filter((a) => S.earned.includes(a.id));
  const shownBadges = list.filter((a) => !a.producer || S.earned.includes(a.id));
  $('#v-me').innerHTML = `
    <section class="me-head">
      <p class="me-title">${titleText() ? `称号「${esc(titleText())}」` : '称号なし'}</p>
      ${
        fav
          ? `<div class="showcase">${cardHTML(fav, { big: true, frame: S.frame })}</div>`
          : `<div class="showcase-empty">推しカードを 1 枚飾れます<br><small>図鑑でカードを開き「推しにする」</small></div>`
      }
    </section>
    <section class="stats">
      <div><b class="num">${pct()}%</b><span>図鑑 ${ownedCount(songs)}/${songs.length}</span></div>
      <div><b class="num">${S.pulls}</b><span>引いた枚数</span></div>
      <div><b class="num">${S.login.streak}</b><span>連続日数</span></div>
      <div><b class="num">${S.shards}</b><span>かけら</span></div>
    </section>
    <div class="me-actions">
      <button class="btn btn-primary" id="share-me" type="button">プロフィールを X に投稿</button>
      <button class="btn btn-quiet" id="img-me" type="button">画像で保存</button>
    </div>

    <h2 class="me-h">カードの枠</h2>
    <div class="frames">
      ${FRAMES.map((f) => {
        const ok = frameUnlocked(f);
        return `<button type="button" class="frame-chip fc-${f.key}" data-frame="${f.key}" ${ok ? '' : 'disabled'} aria-pressed="${S.frame === f.key}">${f.name}<small>${ok ? (S.frame === f.key ? '使用中' : '使う') : esc(f.hint)}</small></button>`;
      }).join('')}
    </div>

    <h2 class="me-h">実績 <span class="num">${earned.length} / ${list.length}</span></h2>
    <ul class="badges">
      ${shownBadges
        .map((a) => {
          const ok = S.earned.includes(a.id);
          return `<li><button type="button" class="badge-item ${ok ? 'ok' : ''}" data-title="${esc(a.id)}" ${ok ? '' : 'disabled'} aria-pressed="${S.title === a.id}">
            <span class="b-mark ${a.badge ? 'r-' + a.badge : ''}">${a.badge || (ok ? '★' : '・')}</span>
            <span class="b-text"><b>${esc(a.name)}</b><small>${ok ? `称号「${esc(a.title)}」${S.title === a.id ? '・表示中' : '・タップで表示'}` : 'まだ'}</small></span>
          </button></li>`;
        })
        .join('')}
    </ul>
    <p class="me-note">P ごとのコンプ実績は、達成すると増えます。</p>

    <h2 class="me-h">設定</h2>
    <div class="settings">
      <button type="button" class="set" id="set-sound" aria-pressed="${S.sound}">効果音<b>${S.sound ? 'ON' : 'OFF'}</b></button>
      <button type="button" class="set" id="set-haptics" aria-pressed="${S.haptics}">振動<b>${S.haptics ? 'ON' : 'OFF'}</b></button>
      <button type="button" class="set" id="set-tutorial">遊び方<b>見る</b></button>
      <button type="button" class="set" id="set-about">このサイトについて<b>見る</b></button>
    </div>
  `;
  if (fav) holo($('.showcase .card'));
}
$('#v-me').addEventListener('click', (e) => {
  const f = e.target.closest('[data-frame]');
  if (f && !f.disabled) {
    S.frame = f.dataset.frame;
    save();
    sfx.tap();
    return renderMe();
  }
  const t = e.target.closest('[data-title]');
  if (t && !t.disabled) {
    S.title = t.dataset.title;
    save();
    sfx.tap();
    return renderMe();
  }
  const id = e.target.closest('button')?.id;
  if (id === 'set-sound') {
    S.sound = !S.sound;
    setSound(S.sound);
    save();
    sfx.tap();
    renderMe();
  } else if (id === 'set-haptics') {
    S.haptics = !S.haptics;
    save();
    buzz(BUZZ.R);
    renderMe();
  } else if (id === 'set-tutorial') openTutorial();
  else if (id === 'set-about') openAbout();
  else if (id === 'share-me') shareProfile();
  else if (id === 'img-me') saveProfileImage(profileData(), shareOpts());
  else if (e.target.closest('.showcase .card')) openDetail(byId.get(S.fav));
});

/* ---------- 共有 ---------- */
function shareOpts() {
  return { asOf, siteName: SITE_NAME, sample: isSample, owned: ownedCount(songs), total: songs.length, title: titleText() };
}
function profileData() {
  return { fav: S.fav && owns(S.fav) ? byId.get(S.fav) : null, pulls: S.pulls, streak: S.login.streak };
}
function openX(text) {
  const url = `${location.origin}${location.pathname}`;
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
}
function shareToX(list) {
  const b = best(list);
  let text;
  if (list.length === 1) {
    text = `【${b.rarity}】${b.title} / ${b.producer} を引いた\nYouTube ${formatViews(b.views)}（${asOf}時点${isSample ? '・推定' : ''}）`;
  } else {
    const counts = [...ORDER]
      .reverse()
      .map((k) => [k, list.filter((s) => s.rarity === k).length])
      .filter(([, n]) => n)
      .map(([k, n]) => `${k}×${n}`)
      .join(' ');
    text = `10連の結果：${counts}\nいちばん上は【${b.rarity}】${b.title} / ${b.producer}`;
  }
  text += `\n図鑑 ${ownedCount(songs)}/${songs.length}（${pct()}%）\n#${HASHTAG}`;
  openX(text);
}
function shareProfile() {
  const p = profileData();
  let text = `図鑑 ${ownedCount(songs)}/${songs.length}（${pct()}%）・連続 ${S.login.streak} 日`;
  if (titleText()) text += `\n称号「${titleText()}」`;
  if (p.fav) text += `\n推し：【${p.fav.rarity}】${p.fav.title} / ${p.fav.producer}`;
  openX(`${text}\n#${HASHTAG}`);
}

/* ---------- 案内・ログインボーナス・このサイトについて ---------- */
function openTutorial(then) {
  const pages = [
    ['パックを開ける', '開いたら、<b>帯を指で右へなぞる</b>と破れます（タップでも開きます）。中からもれる光の色が、レア度の予感です。虹色なら UR 確定。'],
    ['再生数がレア度', `YouTube の再生数が多い曲ほどレア。N 10万回〜、R 100万回〜、SR 1,000万回〜、SSR 5,000万回〜、UR 1億回〜。開けた曲は、その場で公式の埋め込みプレイヤーで聴けます。`],
    ['毎日の楽しみ', `単発 ${DAILY.single} 回と 10連 ${DAILY.ten} 回が毎日 0 時に回復。ダブりは<b>かけら</b>になり、図鑑で好きな曲と交換できます。${PITY} 回で SSR 以上確定。`],
  ];
  let i = 0;
  const draw = () => {
    const [h, p] = pages[i];
    $('.tut', sheet).innerHTML = `
      <p class="tut-step num">${i + 1} / ${pages.length}</p>
      <h2 class="sheet-title">${h}</h2>
      <p class="tut-text">${p}</p>
      <div class="sheet-actions"><button class="btn btn-primary" data-act="next" type="button">${i < pages.length - 1 ? '次へ' : 'はじめる'}</button></div>`;
  };
  const sheet = openSheet('<div class="tut"></div>', (e) => {
    if (!e.target.closest('[data-act="next"]')) return;
    sfx.tap();
    if (i < pages.length - 1) {
      i += 1;
      draw();
    } else {
      S.tutorial = true;
      save();
      closeSheet();
      then?.();
    }
  });
  draw();
}

function openLogin(reward) {
  const day = ((reward.streak - 1) % 7) + 1;
  openSheet(
    `
    <h2 class="sheet-title">ログインボーナス</h2>
    <p class="login-streak">連続 <b class="num">${reward.streak}</b> 日目</p>
    <ol class="stamps">
      ${[1, 2, 3, 4, 5, 6, 7]
        .map((d) => {
          const gift = d === 7 ? '10連+1' : d % 3 === 0 ? '単発+2' : 'かけら';
          return `<li class="${d < day ? 'got' : d === day ? 'today' : ''}"><span class="num">${d}</span><small>${gift}</small></li>`;
        })
        .join('')}
    </ol>
    <p class="login-got">今日：<b>かけら +${reward.shards}</b>${reward.single ? `・<b>単発 +${reward.single}</b>` : ''}${reward.ten ? `・<b>10連 +${reward.ten}</b>` : ''}</p>
    <p class="ex-note">今日のパック：単発 ${DAILY.single} 回・10連 ${DAILY.ten} 回が回復しました。</p>
    <div class="sheet-actions"><button class="btn btn-primary" data-close type="button">受け取る</button></div>`,
    (e) => {
      if (e.target.closest('[data-close]')) {
        sfx.coin();
        buzz(BUZZ.R);
      }
    }
  );
}

function openAbout() {
  openSheet(`
    <h2 class="sheet-title">このサイトについて</h2>
    <div class="about">
      <p><b>非公式のファンサイトです。</b>YouTube・各ボカロ P・レーベル・合成音声の開発元とは関係ありません。曲・MV・サムネイルの権利は、各作者と権利者にあります。</p>
      <p>収録は、ボカロ P 本人・P のプロジェクトや公式レーベル・合成音声の権利者の公式チャンネルにある公式 MV だけです（転載・歌ってみたは含めません）。再生は YouTube 公式の埋め込みプレイヤーで行い、音源や映像を保存・配布していません。</p>
      <p>YouTube 再生数・${asOf}時点${isSample ? '。いまは見本データで、再生数には推定を含みます' : '（YouTube Data API で取得）'}。</p>
      <p>無料・登録不要・広告なし・課金なし。図鑑やかけらは、この端末のブラウザーにだけ保存されます（ブラウザーのデータを消すと消えます）。</p>
      <p><a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 利用規約</a> ・ <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google プライバシーポリシー</a></p>
    </div>
    <div class="sheet-actions"><button class="btn btn-quiet" data-close type="button">とじる</button></div>`);
}

/* ---------- 起動 ---------- */
function boot() {
  const reward = checkIn();
  showTab('gacha');
  const showLogin = () => reward && openLogin(reward);
  if (!S.tutorial) openTutorial(showLogin);
  else showLogin();
  checkAchievements(songs);
}
boot();

setInterval(() => {
  const r = checkIn();
  if (r) {
    if (tab === 'gacha') renderGacha();
    if ($('#sheet').hidden && $('#stage').hidden) openLogin(r);
  }
  if (!left('single') || !left('ten')) refreshChrome();
}, 1000);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

// 確認用（npm run dev のときだけ）
if (import.meta.env.DEV) {
  window.__dev = {
    S,
    save,
    force(k, kind = 'single') {
      const pool = game.pools[k];
      const s = pool[Math.floor(Math.random() * pool.length)];
      const fresh = !S.owned[s.id];
      S.owned[s.id] = (S.owned[s.id] || 0) + 1;
      if (fresh) S.newIds.push(s.id);
      save();
      return opening([{ song: s, fresh, shards: 0 }], kind);
    },
    refill() {
      S.daily.single = 5;
      S.daily.ten = 1;
      save();
      refreshChrome();
    },
    give(n) {
      S.shards += n;
      save();
      refreshChrome();
    },
  };
}

export { RARITIES };
