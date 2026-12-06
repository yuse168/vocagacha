import './style.css';
import './theme.css';
import { applySkin, packStyle } from './skin.js';
// 曲のデータは JS に入れず、public/songs.json を別に読む（JS を軽く、データだけ差し替えられるように）
const data = await fetch(`${import.meta.env.BASE_URL}songs.json`, { cache: 'no-cache' })
  .then((r) => r.json())
  .then((d) => ({
    ...d,
    songs: d.rows.map(([id, title, producer, views, vocals, channel, check]) => ({
      id, title, producer, views, channel, vocals: vocals ? vocals.split('|') : [], vocalCheck: Boolean(check),
    })),
  }));
import { RARITIES, ORDER, rank, best, rarityOf, rarityLabel, formatViews, formatDate, activeRates } from './rarity.js';
import { S, save, owns, ownedCount } from './store.js';
import { createGame, checkIn, makePacks, makeUnlocks, isUnlocked, OSHI_MAX, oshiCost, PITY, PITY_TIER, TEN_TIER, BASE_SHARDS, SHARD_COST, LOGIN_GIFT } from './game.js';
// 演出の段の目安
const [R_SR, R_SSR, R_UR, R_LR] = ['SR', 'SSR', 'UR', 'LR'].map(rank);
import { achievementList, checkAchievements, FRAMES, frameUnlocked } from './achievements.js';
import { sfx, setSound, soundCredits } from './sound.js';
import { buzz, BUZZ, confetti, flyTo, holo, wait } from './fx.js';
import { equalizer, waveform, pulse } from './viz.js';
import { loadYT, mountPlayer, pauseCurrent } from './player.js';
import './vocalo.css';
import './desktop.css';
import './oshi.css';
import { saveResultImage, saveProfileImage } from './shareImage.js';
import { drawShareCard, shareTexts } from './shareCard.js';

const SITE_NAME = 'ボカロ曲ガチャ';
const HASHTAG = 'ボカロ曲ガチャ';

const songs = data.songs
  .map((s) => ({ ...s, vocals: s.vocals || [], rarity: rarityOf(s.views) }))
  .filter((s) => s.rarity)
  .sort((a, b) => b.views - a.views);
const byId = new Map(songs.map((s) => [s.id, s]));
const asOf = formatDate(data.fetchedAt);
const isSample = data.source !== 'youtube-data-api';
const packs = makePacks(songs);
const packOf = (key) => packs.find((p) => p.key === key) || packs[0];
const UNLOCKS = makeUnlocks(packs);
const game = createGame(songs, packs);
setSound(S.sound);
applySkin();
// 前の版（1 日の回数があった版）で遊んでいた人は、10 連を解放済みにする
if (S.pulls >= 30 && !S.unlocked.includes('ten')) {
  S.unlocked.push('ten');
  save();
}
if (!isUnlocked(S.pack)) S.pack = 'all';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
const pct = () => Math.floor((ownedCount(songs) / songs.length) * 100);
const titleText = () => achievementList(songs).find((a) => a.id === S.title)?.title || '';
const vocalText = (s) => (s.vocals.length ? s.vocals.join('・') : 'その他');
const nextUnlock = () => UNLOCKS.find((u) => !isUnlocked(u.id));

/* ---------- アイコン（線の太さをそろえた 1 セット） ---------- */
const ICON = {
  pack: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M5 7h14"/><circle cx="12" cy="14" r="3.5"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5h6.5a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z"/><path d="M20 4.5h-6.5a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2H20z"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
  shard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19 9l-7 12.5L5 9z"/><path d="M5 9h14M12 2.5 9.5 9l2.5 12.5L14.5 9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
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
  <main class="view" id="v-list" hidden></main>
  <main class="view" id="v-me" hidden></main>

  <div class="dock" id="dock">
    <div class="goal" id="goal"></div>
    <div class="dock-btns">
      <button class="btn btn-primary" id="btn-one" type="button"></button>
      <button class="btn" id="btn-ten" type="button"></button>
    </div>
  </div>
  <nav class="tabbar" aria-label="画面の切り替え">
    <button type="button" data-tab="gacha" aria-current="page">${ICON.pack}<span>ガチャ</span></button>
    <button type="button" data-tab="zukan" id="tab-zukan">${ICON.book}<span>図鑑</span><i class="badge" id="new-badge" hidden></i></button>
    <button type="button" data-tab="list">${ICON.heart}<span>マイリスト</span></button>
    <button type="button" data-tab="me">${ICON.me}<span>プロフィール</span></button>
  </nav>

  <div class="stage" id="stage" hidden></div>
  <div class="sheet" id="sheet" hidden role="dialog" aria-modal="true"></div>
  <div class="toasts" id="toasts" aria-live="polite"></div>
`;

let tab = 'gacha';

// 下のボタン（解放ゲージ＋引くボタン）の実際の高さを、画面の下の余白に使う（文字が裏に隠れないように）
try {
  new ResizeObserver(([e]) => {
    if (e.contentRect.height) document.documentElement.style.setProperty('--dock-h', `${Math.ceil(e.target.offsetHeight)}px`);
  }).observe(document.getElementById('dock'));
} catch {}

/* ---------- 共通の表示更新（かけら・次の解放ゲージ・ボタン） ---------- */
function refreshChrome() {
  $('#shard-n').textContent = S.shards.toLocaleString('ja-JP');
  const nb = $('#new-badge');
  nb.hidden = !S.newIds.length;
  nb.textContent = S.newIds.length > 99 ? '99+' : S.newIds.length;

  const pack = packOf(S.pack);
  $('#btn-one').innerHTML = `1曲引く<small>${esc(pack.label)}</small>`;
  const ten = isUnlocked('ten');
  const tenCost = UNLOCKS[0].cost;
  $('#btn-ten').innerHTML = ten ? `10連<small>${TEN_TIER}以上1枚</small>` : `${ICON.lock}10連<small>かけら ${tenCost} で解放</small>`;
  $('#btn-ten').classList.toggle('is-locked', !ten);

  const u = nextUnlock();
  const goal = $('#goal');
  if (!u) {
    goal.innerHTML = `<p class="goal-done">すべて解放しました。図鑑のコンプを目指そう</p>`;
  } else {
    const ok = S.shards >= u.cost;
    goal.innerHTML = `
      <div class="goal-text"><span>次の解放</span><b>${esc(u.name)}</b><span class="num goal-n">${Math.min(S.shards, u.cost)} / ${u.cost}</span></div>
      <div class="goal-row">
        <div class="gauge ${ok ? 'full' : ''}"><span style="width:${Math.min(100, (S.shards / u.cost) * 100)}%"></span></div>
        <button class="btn btn-unlock" id="btn-unlock" type="button" ${ok ? '' : 'disabled'}>${ok ? '解放する' : `あと ${u.cost - S.shards}`}</button>
      </div>`;
  }
  $('#dock').hidden = tab !== 'gacha';
}

function showTab(name) {
  if (tab === 'zukan' && name !== 'zukan' && S.newIds.length) {
    S.newIds = [];
    save();
  }
  tab = name;
  for (const b of $$('.tabbar button')) b.toggleAttribute('aria-current', b.dataset.tab === name);
  for (const v of ['gacha', 'zukan', 'list', 'me']) $(`#v-${v}`).hidden = v !== name;
  if (name === 'gacha') renderGacha();
  if (name === 'zukan') renderZukan();
  if (name === 'me') renderMe();
  if (name === 'list') renderMylist();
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
function packInner(pack = packOf(S.pack)) {
  const name = pack.key === 'all' ? '公式MVパック' : `${pack.label}`;
  return `
    <span class="pack-strip"><span class="perf"></span></span>
    <span class="glow" aria-hidden="true"></span>
    <span class="pack-body">
      <span class="pack-kind">${pack.key === 'all' ? '全曲' : 'ボーカル別'}</span>
      <span class="pack-name">${esc(name)}</span>
      <span class="disc" aria-hidden="true"><span></span></span>
      <canvas class="pack-wave" aria-hidden="true"></canvas>
      <span class="knobs" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="pack-count num">${pack.songs.length} SONGS</span>
    </span>`;
}

/** PC の右の欄：かけら・次の解放・最近引いた曲（スマホでは隠す。中身はスマホの下の帯や図鑑にもある） */
function sidePanelHTML() {
  const u = nextUnlock();
  const recent = (S.recent || []).map((id) => byId.get(id)).filter(Boolean).slice(0, 8);
  return `
    <aside class="side-r">
      ${meterHTML('side')}
      <div class="side-box">
        <p class="pc-h">かけら</p>
        <p class="side-shards num">${S.shards.toLocaleString('ja-JP')}</p>
        ${
          u
            ? `<p class="side-next">次の解放 <b>${esc(u.name)}</b><span class="num">${Math.min(S.shards, u.cost)} / ${u.cost}</span></p>
               <div class="gauge ${S.shards >= u.cost ? 'full' : ''}"><span style="width:${Math.min(100, (S.shards / u.cost) * 100)}%"></span></div>
               <button class="btn btn-unlock side-unlock" type="button" ${S.shards >= u.cost ? '' : 'disabled'}>${S.shards >= u.cost ? '解放する' : `あと ${u.cost - S.shards}`}</button>`
            : '<p class="side-next">すべて解放しました</p>'
        }
      </div>
      <div class="side-box">
        <p class="pc-h">最近引いた曲</p>
        ${
          recent.length
            ? `<ol class="recent">${recent
                .map(
                  (s) => `<li><button type="button" class="recent-item" data-id="${s.id}">
                    <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="lazy" width="96" height="54" />
                    <span class="recent-main"><b>${esc(s.title)}</b><small>${esc(s.producer)}</small></span>
                    <span class="rar r-${s.rarity}">${s.rarity}</span>
                  </button></li>`
                )
                .join('')}</ol>`
            : '<p class="side-empty">まだありません</p>'
        }
      </div>
    </aside>`;
}

function renderGacha() {
  const pack = packOf(S.pack);
  const pu = game.pickup;
  const puN = pu ? pack.songs.filter((s) => s.producer === pu).length : 0;
  const next = nextUnlock();
  $('#v-gacha').innerHTML = `
    <div class="col c-eq">${meterHTML('top')}<canvas class="eq eq-home" aria-hidden="true"></canvas></div>
    <div class="col c-left"><p class="pc-h">ガチャを選ぶ</p>
    <div class="banners" role="tablist" aria-label="ガチャを選ぶ">
      ${packs
        .map((p, i) => {
          const u = UNLOCKS.find((x) => x.id === p.key);
          const open = isUnlocked(p.key);
          const isNext = next && u && next.id === u.id;
          const topTier = [...ORDER].reverse().find((k) => p.songs.some((s) => s.rarity === k));
          return `<button type="button" role="tab" class="banner ${open ? '' : 'locked'} ${isNext ? 'next' : ''}" style="--h:${(265 + i * 47) % 360};${packStyle(p.key)}" data-pack="${esc(p.key)}" aria-selected="${S.pack === p.key}" ${open ? '' : 'aria-disabled="true"'}>
            <span class="banner-tags"><span class="banner-tag">${p.key === 'all' ? '全曲ガチャ' : 'ボーカル別ガチャ'}</span>${S.pack === p.key ? '<span class="banner-sel">選択中</span>' : ''}</span>
            <b class="banner-title">${esc(p.label)}</b>
            <span class="banner-sub num">${p.songs.length} 曲収録・最高 ${topTier}</span>
            ${open ? '' : `<span class="banner-lock">${ICON.lock}<span>かけら <b class="num">${u.cost}</b> で解放${isNext ? '（次の目標）' : ''}</span></span>`}
          </button>`;
        })
        .join('')}
    </div></div>
    <div class="col c-main">
    <button class="pack" id="pack" type="button" aria-label="1曲引く" style="${packStyle(pack.key)}">${packInner(pack)}</button>
    <p class="pack-hint">引いたら、<b>帯を指で右へなぞって</b>開ける</p>
    <p class="rank-note">${RANK_NOTE}</p>

    ${
      pu
        ? `<p class="pickup"><span class="pickup-tag">今日のピックアップ</span><b>${esc(pu)}</b><span class="pickup-note">${puN ? `このパックに ${puN} 曲・3 倍出やすい` : 'このパックには入っていません'}</span></p>`
        : ''
    }
    <p class="kbd-hint"><kbd>Space</kbd> 1曲引く　<kbd>Enter</kbd> 10連　<kbd>Esc</kbd> とじる</p>
    </div>

    <div class="col c-right">
    ${sidePanelHTML()}
    <section class="meters">
      <div class="meter-row"><span>${PITY_TIER} 以上確定まで</span><b class="num">あと ${PITY - S.pity} 回</b></div>
      <div class="bar" role="img" aria-label="天井まで ${S.pity} / ${PITY}"><span style="width:${(S.pity / PITY) * 100}%"></span></div>
      <div class="meter-row"><span>図鑑</span><b class="num">${ownedCount(songs)} / ${songs.length}（${pct()}%）</b></div>
    </section>

    <details class="rates">
      <summary>このパックの再生回数ランクと確率</summary>
      <table><tbody>
        ${activeRates(game.poolsOf(pack))
          .map(
            (r) =>
              `<tr><th><span class="rar r-${r.key}">${r.key}</span></th><td>${r.label}</td><td class="num">${r.pct.toFixed(1)}%</td><td class="num">${game.poolsOf(pack)[r.key].length}曲</td></tr>`
          )
          .join('')}
      </tbody></table>
      <p>1 枚引くたびにかけら +${BASE_SHARDS}。ダブりはさらに上乗せ。10連の 10 枚目は ${TEN_TIER} 以上。${PITY} 回続けて ${PITY_TIER} 以上が出なければ、次は ${PITY_TIER} 以上。ピックアップ P の曲は同じレア度の中で 3 倍。</p>
    </details>
    <p class="asof">YouTube 再生数・${asOf}時点${isSample ? '（見本データ：再生数は推定を含む）' : ''}</p>
    <p class="legal-short">非公式ファンサイトです。曲・MV・サムネイルの権利は各作者と権利者にあります。ボーカル名は文字だけで表示しています。<button type="button" class="link" id="about-link">このサイトについて</button></p>
    </div>
  `;
  $('#pack').addEventListener('click', () => startDraw('single'));
  equalizer($('.eq-home'), { bars: 32 });
  waveform($('#pack .pack-wave'));
  $('#about-link').addEventListener('click', openAbout);
  const sel = $('.banner[aria-selected="true"]');
  if (sel) sel.parentElement.scrollLeft = sel.offsetLeft - (sel.parentElement.clientWidth - sel.clientWidth) / 2;
}

$('#v-gacha').addEventListener('click', (e) => {
  if (e.target.closest('.side-unlock')) return doUnlock();
  const ri = e.target.closest('.recent-item');
  if (ri) return openDetail(byId.get(ri.dataset.id));
  const c = e.target.closest('[data-pack]');
  if (!c) return;
  const key = c.dataset.pack;
  if (!isUnlocked(key)) {
    const u = UNLOCKS.find((x) => x.id === key);
    sfx.tap();
    toast(`${esc(u.name)}は、かけら <b class="num">${u.cost}</b> で解放できます${nextUnlock()?.id === key ? '' : '（順番に解放）'}`);
    return;
  }
  S.pack = key;
  save();
  sfx.tap();
  renderGacha();
  refreshChrome();
});

$('#btn-one').addEventListener('click', () => startDraw('single'));
$('#btn-ten').addEventListener('click', () => {
  if (!isUnlocked('ten')) {
    sfx.tap();
    const u = UNLOCKS[0];
    toast(S.shards >= u.cost ? '下の「解放する」で 10連を解放できます' : `10連は、かけら <b class="num">${u.cost}</b> で解放。あと <b class="num">${u.cost - S.shards}</b>`);
    return;
  }
  startDraw('ten');
});
$('#dock').addEventListener('click', (e) => {
  if (e.target.closest('#btn-unlock')) doUnlock();
});

/* ---------- 解放 ---------- */
async function doUnlock() {
  const u = nextUnlock();
  if (!u || busy || !game.unlock(u)) return;
  busy = true;
  const stage = $('#stage');
  stage.className = 'stage unlock-stage';
  stage.hidden = false;
  document.body.classList.add('lock');
  stage.innerHTML = `
    <div class="flash" aria-hidden="true"></div>
    <div class="rays" aria-hidden="true"></div>
    <div class="fx-light" aria-hidden="true"></div>
    <div class="unlock-box">
      ${u.pack ? `<span class="unlock-pack" style="${packStyle(u.pack.key)}"></span>` : '<span class="unlock-gem"></span>'}
      <p class="unlock-k">解放</p>
      <h2 class="unlock-name">${esc(u.name)}</h2>
      <p class="unlock-note">${esc(u.note)}</p>
      <button class="btn btn-primary" id="unlock-go" type="button">${u.pack ? `${esc(u.pack.label)}パックで引く` : '10連を引く'}</button>
      <button class="btn btn-quiet" id="unlock-close" type="button">あとで</button>
    </div>`;
  await wait(20);
  stage.classList.add('in', 'burst', 'burst-LR');
  sfx.unlock();
  sfx.reveal('LR');
  buzz(BUZZ.LR);
  confetti('LR');
  if (u.pack) S.pack = u.pack.key;
  save();
  const got = checkAchievements(songs);
  got.forEach((a, i) => setTimeout(() => toast(`<span class="toast-k">実績</span>${esc(a.name)}<br><small>称号「${esc(a.title)}」</small>`, 'toast-ach'), 1200 + i * 900));
  busy = false;
  $('.unlock-box', stage).addEventListener('click', (e) => {
    const go = e.target.closest('#unlock-go');
    if (!go && !e.target.closest('#unlock-close')) return;
    closeStage();
    if (go) startDraw(u.id === 'ten' ? 'ten' : 'single');
  });
  refreshChrome();
}

/* ---------- カード ---------- */
/** 「1.62億回」を、数字を大きく・単位を小さく */
function viewsHTML(n) {
  const m = formatViews(n).match(/^([\d.,]+)(.*)$/);
  return m ? `<b>${m[1]}</b><span class="unit">${m[2]}</span>` : formatViews(n);
}
/* ---------- マイリストと推しレベル（再生回数ランクとは別の、自分だけの評価） ---------- */
const RANK_NOTE = 'ランクは YouTube の再生回数の目安で、曲の良し悪しではありません。好きな曲は ♡ でマイリストに入れて、推しレベルで育てよう。';
const HEART_ON = '♥︎';
const HEART_OFF = '♡︎';
const inList = (id) => (S.mylist || []).some((m) => m.id === id);
const oshiLv = (id) => (inList(id) ? (S.oshiLv || {})[id] || 1 : 0);
const oshiTier = (lv) => (lv >= OSHI_MAX ? 'max' : lv >= 7 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1);
const oshiClass = (id) => (oshiLv(id) ? `oshi ot-${oshiTier(oshiLv(id))}` : '');
const oshiBadge = (id) => {
  const lv = oshiLv(id);
  return lv ? `<span class="oshi-badge">${HEART_ON} 推し Lv.${lv}${lv >= OSHI_MAX ? ' MAX' : ''}</span>` : '';
};
const pips = (lv) => `<span class="pips" aria-label="推しレベル ${lv} / ${OSHI_MAX}">${Array.from({ length: OSHI_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>`;
function heartBtn(id, cls) {
  const on = inList(id);
  return `<button type="button" class="heart ${cls}" data-heart="${id}" aria-pressed="${on}" aria-label="${on ? 'マイリストから外す' : 'マイリストに入れる'}">${on ? HEART_ON : HEART_OFF}</button>`;
}
function toggleList(id) {
  const s = byId.get(id);
  if (!s) return;
  S.mylist ||= [];
  S.oshiLv ||= {};
  if (inList(id)) {
    S.mylist = S.mylist.filter((m) => m.id !== id);
    toast(`「${esc(s.title)}」をマイリストから外しました<br><small>推しレベルは残ります（入れ直すと戻ります）</small>`);
    sfx.tap();
  } else {
    S.mylist.push({ id, at: Date.now() });
    S.oshiLv[id] ||= 1;
    toast(`「${esc(s.title)}」をマイリストに入れました<br><small>かけらで推しレベルを育てられます</small>`);
    sfx.coin();
    buzz(BUZZ.R);
  }
  save();
  const on = inList(id);
  for (const b of $$(`[data-heart="${id}"]`)) {
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'マイリストから外す' : 'マイリストに入れる');
    if (b.classList.contains('heart')) b.textContent = on ? HEART_ON : HEART_OFF;
  }
  for (const c of $$(`.card[data-id="${id}"]`)) refreshCardOshi(c, id);
  const sheet = $('#sheet');
  if (!sheet.hidden && sheet._detailId === id) openDetail(s);
  if (tab === 'list') renderMylist();
  if (tab === 'zukan') renderZukan();
  checkAchievements(songs);
}
function refreshCardOshi(c, id) {
  c.classList.remove('oshi', 'ot-1', 'ot-2', 'ot-3', 'ot-4', 'ot-max');
  const cls = oshiClass(id);
  if (cls) c.classList.add(...cls.split(' '));
  const w = $('.oshi-badge-wrap', c);
  if (w) w.innerHTML = oshiBadge(id);
}
function oshiUp(id) {
  const lv = oshiLv(id);
  if (!lv || lv >= OSHI_MAX) return false;
  const cost = oshiCost(lv);
  if (S.shards < cost) {
    sfx.tap();
    toast(`かけらがあと <b class="num">${cost - S.shards}</b> 足りません`);
    return false;
  }
  S.shards -= cost;
  S.oshiLv[id] = lv + 1;
  save();
  oshiFx(byId.get(id), lv + 1);
  for (const c of $$(`.card[data-id="${id}"]`)) refreshCardOshi(c, id);
  refreshChrome();
  checkAchievements(songs);
  return true;
}
function oshiFx(s, lv) {
  const max = lv >= OSHI_MAX;
  const el = document.createElement('div');
  el.className = `oshi-up ot-${oshiTier(lv)}`;
  el.innerHTML = `<p class="ou-k">推しレベル UP</p><p class="ou-lv"><span>Lv.</span>${lv}</p>${max ? '<p class="ou-max">MAX</p>' : ''}<p class="ou-song">${esc(s.title)}</p>`;
  document.body.append(el);
  sfx.tier(lv);
  if (max) sfx.reveal('GOD');
  else if (lv >= 7) sfx.unlock();
  else setTimeout(() => sfx.coin(), 120);
  buzz(max ? BUZZ.GOD : lv >= 7 ? BUZZ.SSR : BUZZ.SR);
  confetti(max ? 'GOD' : lv >= 7 ? 'LR' : lv >= 5 ? 'UR' : 'SR');
  pulse(0.3 + lv * 0.05);
  setTimeout(() => el.classList.add('out'), max ? 2200 : 1100);
  setTimeout(() => el.remove(), max ? 2700 : 1500);
}
// ♡ はどこにあっても、ほかのクリックより先に受ける（カードを開く・演出を進める などに渡さない）
document.addEventListener(
  'click',
  (e) => {
    const h = e.target.closest?.('[data-heart]');
    if (!h) return;
    e.stopPropagation();
    e.preventDefault();
    toggleList(h.dataset.heart);
  },
  true
);

function cardHTML(s, { big = false, fresh = false, frame = '' } = {}) {
  const shiny = rank(s.rarity) >= R_UR || oshiLv(s.id) >= 7 ? 'holo' : '';
  return `
    <article class="card r-${s.rarity} ${big ? 'card-big' : ''} ${shiny} ${oshiClass(s.id)} ${frame ? 'frame-' + frame : ''}" data-id="${s.id}">
      <i class="oshi-aura" aria-hidden="true"></i><i class="oshi-bg" aria-hidden="true"></i>
      <div class="obi">
        <span class="rar-text" title="再生回数ランク">${s.rarity}</span>
        ${heartBtn(s.id, 'card-heart')}
        <span class="obi-views num">${viewsHTML(s.views)}</span>
      </div>
      <div class="jacket">
        <span class="art"><img src="${thumb(s.id)}" alt="${esc(s.title)} のサムネイル（YouTube）" decoding="async" /></span>
        <i class="frame-img" aria-hidden="true"></i>
        ${fresh ? '<span class="new">NEW</span>' : ''}
      </div>
      <div class="meta">
        <p class="oshi-badge-wrap">${oshiBadge(s.id)}</p>
        <h3 class="song">${esc(s.title)}</h3>
        <p class="producer"><span class="by">作曲</span>${esc(s.producer)}</p>
        <p class="asof-s">歌：${esc(vocalText(s))}${big ? `・${asOf}時点${isSample ? '（推定を含む見本）' : ''}` : ''}</p>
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

/* 当たった曲の自動再生（開封の演出が終わってから） */
const REVEAL_MS = { N: 900, R: 1000, HR: 1300, SR: 1700, SSR: 2100, UR: 2700, LR: 3500, GOD: 4300 };
function autoPlayerHTML(s) {
  const off = S.music === false;
  return `
    <div class="player auto">
      <div class="yt-box"></div>
      <div class="yt-ctrl">
        <span class="yt-status">${off ? '自動再生はオフ（プロフィールの設定）' : '開封が終わったら、この曲が流れます'}</span>
        <button type="button" class="yt-btn" data-listen ${off ? '' : 'hidden'}>▶ 聴く</button>
        <button type="button" class="yt-btn" data-mute aria-pressed="${Boolean(S.musicMuted)}">${S.musicMuted ? 'ミュート中' : '音あり'}</button>
      </div>
      <a class="yt-link" href="${watchUrl(s.id)}" target="_blank" rel="noopener">YouTube で開く・${esc(s.channel || s.producer)}</a>
    </div>`;
}
async function startAuto(root, s, delay) {
  const box = $('.player.auto', root);
  if (!box) return;
  const status = $('.yt-status', box);
  const listen = $('[data-listen]', box);
  const muteBtn = $('[data-mute]', box);
  let p = null;
  const label = () => {
    muteBtn.textContent = S.musicMuted ? 'ミュート中' : '音あり';
    muteBtn.setAttribute('aria-pressed', String(Boolean(S.musicMuted)));
  };
  muteBtn.addEventListener('click', () => {
    if (p && p.isMuted() && !S.musicMuted) {
      // 自動再生のために音なしになっていたものを、このタップで音ありに
      p.unMute();
      if (p.getPlayerState() !== 1) p.playVideo();
      status.textContent = '再生中';
      label();
      return;
    }
    S.musicMuted = !S.musicMuted;
    save();
    label();
    if (!p) return;
    if (S.musicMuted) p.mute();
    else {
      p.unMute();
      if (p.getPlayerState() !== 1) p.playVideo();
    }
  });
  listen.addEventListener('click', () => {
    if (!p) return;
    if (!S.musicMuted) p.unMute();
    p.playVideo();
    listen.hidden = true;
    status.textContent = '始まらないときは、動画の ▶ をタップしてください';
  });
  try {
    p = await mountPlayer($('.yt-box', box), s.id, {
      delay,
      muted: Boolean(S.musicMuted),
      autoplay: S.music !== false,
      onState: (st) => {
        if (st === 'playing') {
          status.textContent = '再生中';
          listen.hidden = true;
        } else if (st === 'muted') {
          status.textContent = S.musicMuted ? 'ミュートで再生中' : '音なしで再生中。「音を出す」で音が出ます';
          if (!S.musicMuted) muteBtn.textContent = '音を出す';
          listen.hidden = true;
        } else if (st === 'blocked') {
          status.textContent = 'この端末では自動再生が止められました';
          listen.hidden = false;
        } else if (st === 'error') {
          status.textContent = 'この動画は埋め込みで再生できません';
        }
      },
    });
  } catch {
    status.textContent = 'プレイヤーを読み込めませんでした';
  }
}

function bindPlayer(root) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-play]');
    if (!btn) return;
    pauseCurrent();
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
  const pack = packOf(S.pack);
  const results = game.draw(kind, pack); // 図鑑の NEW の数は、開封を見せ終わってから更新する
  if (!results) return;
  if (S.music !== false) loadYT().catch(() => {}); // このタップを起点にプレイヤーを読み込み始める
  // 最近引いた曲（PC の右の欄）
  S.recent = [...new Set([...results.map((r) => r.song.id).reverse(), ...(S.recent || [])])].slice(0, 12);
  save();
  sendSpins(results.map((r) => r.song.id)); // イベントメーター（待たない。失敗してもガチャは続く）
  busy = true;
  sfx.tap();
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
  const top = best(results.map((r) => r.song)).rarity;
  // 昇格演出：SR 以上のとき 4 回に 1 回、ひとつ下の色から始めて上がる（出る確率は変わらない）
  // 単発で SR 以上は、開けてから曲が分かるまでに「再生回数のカウンター」で溜める（昇格演出の代わり）
  const useCounter = results.length === 1 && rank(top) >= R_SR;
  const promo = !useCounter && rank(top) >= R_SR && Math.random() < 0.25;
  const shown = promo ? ORDER[rank(top) - 1] : top;
  const stampText = (k) => (k === 'GOD' ? '神確定' : '虹確定');

  const stage = $('#stage');
  stage.className = `stage g-${shown}`;
  stage.style.setProperty('--tear', 0);
  stage.hidden = false;
  stage.innerHTML = `
    <div class="flash" aria-hidden="true"></div>
    <div class="rays" aria-hidden="true"></div>
    <div class="fx-light" aria-hidden="true"></div>
    <canvas class="stage-wave" aria-hidden="true"></canvas>
    <canvas class="eq eq-stage" aria-hidden="true"></canvas>
    <div class="stage-pack" style="${packStyle(S.pack)}">${packInner()}</div>
    <p class="stamp" aria-hidden="true">${stampText(shown)}</p>
    <p class="god-slam" aria-hidden="true">GOD<small>1.5億回再生〜</small></p>
    <p class="stage-hint">帯を右へなぞって開ける<small>タップでも開きます</small></p>
  `;
  document.body.classList.add('lock');
  await wait(20);
  stage.classList.add('in');
  waveform($('.stage-wave', stage), { width: 3 });
  equalizer($('.eq-stage', stage), { bars: 24 });
  waveform($('.stage-pack .pack-wave', stage));

  let stamped = false;
  await tearInteraction(stage, (p) => {
    stage.classList.toggle('shaking', p > 0.05 && rank(shown) >= R_SR);
    if (rank(shown) >= R_LR && p > 0.5 && !stamped) {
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
    stage.classList.remove(...ORDER.map((k) => `g-${k}`));
    stage.classList.add(`g-${top}`);
    if (rank(top) >= R_LR) {
      $('.stamp', stage).textContent = stampText(top);
      stage.classList.add('stamped');
    }
    await wait(420);
  }

  if (useCounter) await countUp(stage, results[0].song, { god: true });

  if (top === 'GOD' && !useCounter) {
    // 最上位だけの演出：暗転 → 金の「GOD」が落ちてくる → 画面が揺れる
    stage.classList.add('god-dark');
    await wait(700);
    stage.classList.add('god');
    setTimeout(() => sfx.god_hit(), 420); // 金文字が着地する瞬間
    sfx.reveal('GOD');
    buzz(BUZZ.GOD);
    await wait(1300);
    stage.classList.remove('god-dark');
  }

  stage.classList.add('burst', `burst-${top}`);
  pulse(0.4 + rank(top) * 0.08); // 開封で波形が走る（上の段ほど大きく）
  if (rank(top) >= R_SR) sfx.burst();
  if (results.length === 1) {
    if (top !== 'GOD') sfx.reveal(top);
    if (top !== 'GOD') buzz(BUZZ[top]);
    confetti(top);
  }
  await wait(rank(top) >= R_UR ? 560 : 300);

  if (results.length === 1) showSingle(stage, results[0], kind);
  else await showTen(stage, results, kind);
}

/* 再生回数のカウンター：0 から勢いよく増え、ランクの境目を越えるたびに光・揺れ・音。最後に実際の回数で止まる */
const COUNT_MS = { SR: 1400, SSR: 2000, UR: 2700, LR: 3400, GOD: 4000 }; // GOD でも、開けてから曲が分かるまで約 6 秒
function liveViews(v) {
  if (v >= 1e8) return [(v / 1e8).toFixed(2), '億回'];
  if (v >= 1e4) return [Math.floor(v / 1e4).toLocaleString('ja-JP'), '万回'];
  return [Math.floor(v).toLocaleString('ja-JP'), '回'];
}
async function countUp(stage, song, { scale = 1, god = false } = {}) {
  const dur = (COUNT_MS[song.rarity] || 1500) * scale;
  const tiers = [...RARITIES].reverse().filter((r) => r.min <= song.views); // 下の段から、この曲の段まで
  const el = document.createElement('div');
  el.className = 'counter';
  el.innerHTML = `
    <p class="cnt-k">YOUTUBE VIEWS</p>
    <p class="cnt-n"><b class="num">0</b><span>回</span></p>
    <div class="cnt-bar"><span></span></div>
    <p class="cnt-tier"><span class="rar r-N">…</span><small>再生回数を数えています</small></p>
    <p class="cnt-skip">タップで飛ばす</p>`;
  stage.append(el);
  stage.classList.add('counting');
  const nEl = $('.cnt-n b', el);
  const uEl = $('.cnt-n span', el);
  const tierEl = $('.cnt-tier', el);
  const bar = $('.cnt-bar span', el);
  let skip = reduceMotionNow();
  el.addEventListener('click', () => (skip = true));
  sfx.tension();
  const lo = 4; // 1 万回から
  const hi = Math.log10(song.views);
  const top = Math.log10(2.5e8);
  let next = 0;
  const hit = (t, i, loud) => {
    tierEl.innerHTML = `<span class="rar r-${t.key}">${t.key}</span><small>${t.label}</small>`;
    if (!loud) return;
    tierEl.classList.remove('hit');
    el.classList.remove('shake');
    void el.offsetWidth;
    tierEl.classList.add('hit');
    if (rank(t.key) >= R_SR) el.classList.add('shake');
    flashStage(stage, t.key);
    pulse(0.25 + i * 0.06);
    sfx.tier(i);
    buzz(BUZZ.tick);
    if (t.key === 'GOD' && god) {
      stage.classList.add('god');
      sfx.god_hit();
      buzz(BUZZ.GOD);
    }
  };
  const t0 = performance.now();
  await new Promise((resolve) => {
    (function frame(now) {
      let p = Math.min(1, (now - t0) / dur);
      if (skip) p = 1;
      if (import.meta.env.DEV && window.__freezeCount != null) p = Math.min(p, window.__freezeCount); // 確認用（撮影のため止める）
      const v = p >= 1 ? song.views : 10 ** (lo + (hi - lo) * p ** 1.35);
      const [a, b] = liveViews(v);
      nEl.textContent = a;
      uEl.textContent = b;
      bar.style.width = `${Math.min(100, ((Math.log10(v) - lo) / (top - lo)) * 100)}%`;
      const crossed = [];
      while (next < tiers.length && v >= tiers[next].min) crossed.push([tiers[next], next++]);
      crossed.forEach(([t, i], j) => hit(t, i, !skip || j === crossed.length - 1));
      if (p < 1) requestAnimationFrame(frame);
      else resolve();
    })(t0);
  });
  el.classList.add('done');
  await wait(skip ? 200 : 450);
  el.remove();
  stage.classList.remove('counting');
}
const reduceMotionNow = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function closeStage() {
  const stage = $('#stage');
  stage.hidden = true;
  stage.innerHTML = '';
  stage.className = 'stage';
  document.body.classList.remove('lock');
  if (tab === 'gacha') renderGacha();
  refreshChrome();
}

function rarityLine(r) {
  return `${r}　${rarityLabel(r).replace('回〜', '回再生〜')}`;
}

/** 開封のあと：NEW を図鑑へ飛ばし、かけらとゲージを更新し、解放できるなら知らせる */
function afterReveal(results, sourceEls) {
  const tabEl = $('#tab-zukan');
  results.forEach((r, i) => {
    if (r.fresh && i < 4)
      setTimeout(() => {
        if (i === 0) sfx.fresh(); // NEW の音は 1 回だけ
        flyTo(sourceEls[i], tabEl).then(refreshChrome);
      }, 500 + i * 160);
  });
  const before = S.shards - results.reduce((a, r) => a + r.shards, 0);
  const u = nextUnlock();
  if (u && before < u.cost && S.shards >= u.cost) {
    setTimeout(() => {
      sfx.unlock();
      buzz(BUZZ.SR);
      toast(`<span class="toast-k">解放できます</span><b>${esc(u.name)}</b><br><small>とじたあと、下の「解放する」から</small>`, 'toast-ach');
    }, 1100);
  }
  const got = checkAchievements(songs);
  got.forEach((a, i) =>
    setTimeout(() => {
      sfx.unlock();
      buzz(BUZZ.SR);
      toast(`<span class="toast-k">実績</span>${esc(a.name)}<br><small>称号「${esc(a.title)}」</small>`, 'toast-ach');
    }, 1800 + i * 900)
  );
  refreshChrome();
}

function shardLine(results) {
  const total = results.reduce((a, r) => a + r.shards, 0);
  const u = nextUnlock();
  return `<div class="gain">
    <span>かけら <b class="num">+${total}</b></span>
    ${u ? `<span class="gain-goal">${esc(u.name)}まで <b class="num">${Math.max(0, u.cost - S.shards)}</b></span>` : ''}
    ${u ? `<div class="gauge small ${S.shards >= u.cost ? 'full' : ''}"><span style="width:${Math.min(100, (S.shards / u.cost) * 100)}%"></span></div>` : ''}
  </div>`;
}

function actionsHTML(kind) {
  return `
    <div class="stage-actions">
      <button class="btn btn-primary" data-act="again" type="button">${kind === 'ten' ? 'もう10連' : 'もう1曲'}<small>${esc(packOf(S.pack).label)}</small></button>
      <button class="btn" data-act="share" type="button">${SHARE_ON ? '結果を共有' : 'X に投稿'}</button>
      ${SHARE_ON ? '' : '<button class="btn btn-quiet" data-act="image" type="button">画像で保存</button>'}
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
    ${shardLine([r])}
    ${autoPlayerHTML(s)}
    ${actionsHTML(kind)}`;
  stage.append(wrap);
  startAuto(wrap, s, REVEAL_MS[s.rarity]);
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
        <button class="slot" type="button" data-i="${i}" aria-label="${i + 1}枚目：${esc(r.song.title)} / ${esc(r.song.producer)}">
          <span class="slot-back"><span class="slot-tap">タップで開く</span></span>
          <span class="slot-front r-${r.song.rarity}">
            <img src="${thumb(r.song.id, 'mqdefault')}" alt="" />
            <span class="slot-rar">${r.song.rarity}</span>
            <span class="slot-info">
              <b class="slot-title">${esc(r.song.title)}</b>
              <span class="slot-sub"><span class="slot-p">${esc(r.song.producer)}</span><span class="slot-v num">${formatViews(r.song.views)}</span></span>
            </span>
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
  // 格子のカード：まだ裏のカードを押したら全部めくる、表のカードを押したら詳しく（聴ける）
  $('.grid10', wrap).addEventListener('click', (e) => {
    const sl = e.target.closest('.slot');
    if (!sl) return;
    if (!sl.classList.contains('flipped')) skip = true;
    else if ($('.ten-list:not([hidden])', wrap)) openDetail(order[+sl.dataset.i].song);
    else skip = true; // めくっている途中なら、まず全部めくる（もう一度押すと詳しく）
  });

  for (let i = 0; i < slots.length; i++) {
    const r = order[i];
    const rr = rank(r.song.rarity);
    const isLast = i === slots.length - 1;
    if (skip) {
      slots[i].classList.add('flipped');
      continue;
    }
    if (isLast && rr >= R_SR) {
      // 最後の 1 枚：溜めてから大きく見せる（上の段ほど長く）
      slots[i].classList.add('charging', `c-${r.song.rarity}`);
      sfx.tension();
      buzz(BUZZ.tear);
      await wait(rr >= R_LR ? 1300 : rr >= R_UR ? 900 : 500);
      if (rr >= R_SSR) await countUp(stage, r.song, { scale: 0.6 });
      slots[i].classList.remove('charging');
      slots[i].classList.add('flipped');
      sfx.reveal(r.song.rarity);
      buzz(BUZZ[r.song.rarity]);
      confetti(r.song.rarity);
      flashStage(stage, r.song.rarity);
      if (rr >= R_SSR) await bigReveal(stage, r);
      else await wait(420);
    } else {
      slots[i].classList.add('flipped');
      if (rr >= R_SR) {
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
        <span class="row-l"><span class="rar r-${r.song.rarity}">${r.song.rarity}</span>${r.fresh ? '<i class="row-tag new-tag">NEW</i>' : `<i class="row-tag num">+${r.shards}</i>`}</span>
        <span class="row-main">
          <span class="row-title">${esc(r.song.title)}</span>
          <span class="row-sub"><span class="row-p">${esc(r.song.producer)}</span><span class="row-views num">${viewsHTML(r.song.views)}</span></span>
        </span>
      </button></li>`
    )
    .join('');
  list.hidden = false;
  // 10 連の合計再生回数（競えるように）。自己ベストは端末に記録
  const sum = order.reduce((a, r) => a + r.song.views, 0);
  const prevBest = S.tenBest || 0;
  const isBest = sum > prevBest;
  if (isBest) {
    S.tenBest = sum;
    save();
  }
  lastTenSum = sum;
  $('.result-label', wrap).insertAdjacentHTML(
    'afterend',
    `<div class="ten-total ${isBest ? 'best' : ''}">
      <p class="tt-k">10連の合計再生回数</p>
      <p class="tt-n num" data-sum="${sum}">${formatTotal(0)}</p>
      <p class="tt-best">${isBest ? (prevBest ? '自己ベスト更新' : 'これが自己ベスト') : `自己ベスト ${formatTotal(prevBest)}`}</p>
    </div>`
  );
  countTotal($('.tt-n', wrap), sum, isBest);
  list.insertAdjacentHTML('beforebegin', shardLine(order));
  // 10 連は、最後に出た最高レアの曲を流す
  const top = order[order.length - 1].song;
  list.insertAdjacentHTML('beforebegin', `<p class="ten-now">いちばん上の曲：<b>${esc(top.title)}</b>（${top.rarity}）</p>${autoPlayerHTML(top)}`);
  startAuto(wrap, top, 500);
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

function oshiPanel(s) {
  if (!inList(s.id)) {
    return `<div class="oshi-panel">
      <p class="op-note">好きな曲はマイリストに入れて、かけらで「推しレベル」を育てられます（再生回数ランクとは別。どの曲でも Lv${OSHI_MAX} まで）。</p>
      <button class="btn btn-primary" data-heart="${s.id}" type="button">${HEART_OFF} マイリストに入れる</button>
    </div>`;
  }
  const lv = oshiLv(s.id);
  const max = lv >= OSHI_MAX;
  const cost = max ? 0 : oshiCost(lv);
  return `<div class="oshi-panel ot-${oshiTier(lv)}">
    <p class="op-h">推しレベル <b class="num">Lv.${lv}</b>${max ? ' <span class="op-max">MAX</span>' : ''}</p>
    ${pips(lv)}
    ${
      max
        ? '<p class="op-note">最大まで育てました。</p>'
        : `<button class="btn btn-primary" data-up="${s.id}" type="button" ${S.shards >= cost ? '' : 'disabled'}>かけら ${cost} で Lv.${lv + 1} へ</button>
           <p class="op-note">手持ちのかけら <b class="num">${S.shards}</b></p>`
    }
  </div>`;
}

function openDetail(s, { play = false } = {}) {
  const isFav = S.fav === s.id;
  const sheet = openSheet(
    `
    ${cardHTML(s, { big: true })}
    ${oshiPanel(s)}
    ${playerHTML(s)}
    <p class="owned-n">引いた回数 <b class="num">${S.owned[s.id] || 0}</b></p>
    ${SUGGEST_ON ? `<div class="vfix"><button type="button" class="link vfix-open" data-act="vfix">ボーカルが違う？${s.vocalCheck ? '（この曲は不確か）' : ''}</button></div>` : ''}
    <div class="sheet-actions">
      <button class="btn" data-act="fav" type="button">${isFav ? 'プロフィールに飾っています' : 'プロフィールに飾る'}</button>
      <button class="btn" data-act="share" type="button">X に投稿</button>
      <button class="btn btn-quiet" data-close type="button">とじる</button>
    </div>`,
    (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') {
        S.fav = s.id;
        save();
        sfx.unlock();
        toast(`「${esc(s.title)}」をプロフィールに飾りました`);
        closeSheet();
        if (tab === 'me') renderMe();
      } else if (act === 'share') shareToX([s]);
      else if (act === 'vfix') openVocalFix(s);
      else if (e.target.closest('[data-up]')) {
        if (oshiUp(s.id)) {
          openDetail(s);
          if (tab === 'list') renderMylist();
        }
      }
    }
  );
  sheet._detailId = s.id;
  holo($('.card', sheet));
  bindPlayer(sheet);
  if (play) $('[data-play]', sheet)?.click();
}

/* ---------- イベントメーター「みんなで 10,000 回まわしたら 3,000 曲追加！」（pages.dev のときだけ） ---------- */
// 合計はサーバー（Pages Functions + D1）。通信が失敗してもガチャは普通に遊べ、メーターは「集計中」になるだけ。
const EVENT_ON = /\.pages\.dev$/.test(location.hostname) || (import.meta.env.DEV && location.search.includes('event'));
let eventState = null; // { total, goal, done }
// GitHub Pages（旧アドレス）では、メーターの場所に新しいアドレスへの案内を出す
const MOVED = /\.github\.io$/.test(location.hostname);
function meterHTML(where) {
  if (MOVED) {
    return `<section class="ev ev-${where} ev-moved"><p class="ev-h">新しいアドレスに引っ越しました</p><p class="ev-go"><a href="https://vocagacha.pages.dev/" rel="noopener">vocagacha.pages.dev</a></p><p class="ev-note">みんなで回数を集めるイベントは新しいアドレスだけ。図鑑などの記録はブラウザーごとなので、引き継がれません。</p></section>`;
  }
  if (!EVENT_ON) return '';
  const st = eventState;
  const mine = S.eventMine || 0;
  if (!st) {
    return `<section class="ev ev-${where}"><p class="ev-h">みんなで 10,000 回まわしたら <b>3,000 曲追加！</b></p><p class="ev-wait">集計中…</p><p class="ev-mine">あなたの貢献 <b class="num">${mine.toLocaleString('ja-JP')}</b> 回</p></section>`;
  }
  const pctv = Math.min(100, (st.total / st.goal) * 100);
  return `<section class="ev ev-${where} ${st.done ? 'done' : ''}">
    <p class="ev-h">みんなで ${st.goal.toLocaleString('ja-JP')} 回まわしたら <b>3,000 曲追加！</b></p>
    <p class="ev-n"><b class="num">${st.total.toLocaleString('ja-JP')}</b><span class="num"> / ${st.goal.toLocaleString('ja-JP')} 回</span><span class="ev-pct num">${pctv.toFixed(1)}%</span></p>
    <div class="ev-bar"><span style="width:${pctv}%"></span></div>
    <p class="ev-left">${st.done ? '<b>達成！ 3,000 曲を追加準備中</b>' : `あと <b class="num">${(st.goal - st.total).toLocaleString('ja-JP')}</b> 回`}<span class="ev-mine">あなたの貢献 <b class="num">${mine.toLocaleString('ja-JP')}</b> 回</span></p>
  </section>`;
}
function refreshMeter() {
  for (const el of $$('.ev')) {
    const where = el.classList.contains('ev-side') ? 'side' : 'top';
    el.outerHTML = meterHTML(where);
  }
}
function applyEvent(st) {
  if (!st || typeof st.total !== 'number') return;
  const was = eventState?.done;
  eventState = { total: st.total, goal: st.goal, done: st.done };
  refreshMeter();
  if (st.done && !was && !S.eventSeen) {
    S.eventSeen = true;
    save();
    confetti('GOD');
    sfx.reveal('LR');
    toast('<span class="toast-k">イベント達成</span>みんなで 10,000 回！<br><small>3,000 曲を追加準備中です</small>', 'toast-ach');
  }
}
async function fetchEvent() {
  if (!EVENT_ON) return;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}api/spins`, { cache: 'no-store' });
    if (r.ok) applyEvent(await r.json());
  } catch {}
}
async function sendSpins(ids) {
  if (!EVENT_ON) return;
  // 送れなかった分は端末にためて、次に送る（たまるのは最大 50 回ぶん）
  const queue = [...(S.eventPending || []), ...ids].slice(-50);
  S.eventPending = queue;
  save();
  while (S.eventPending.length) {
    const batch = S.eventPending.slice(0, 10);
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}api/spins`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ results: batch }) });
      const j = await r.json().catch(() => null);
      if (!r.ok && r.status !== 429) break;
      S.eventPending = S.eventPending.slice(batch.length);
      if (j?.added) S.eventMine = (S.eventMine || 0) + j.added;
      save();
      applyEvent(j);
      if (r.status === 429) break; // 1 分あたりの上限。残りは捨てる
    } catch {
      break; // 通信できない。次のガチャのときにもう一度
    }
  }
  refreshMeter();
}

/* ---------- ボーカルの修正提案（Cloudflare Pages Functions に送る。個人情報は集めない） ---------- */
const SUGGEST_ON = /\.pages\.dev$/.test(location.hostname) || (import.meta.env.DEV && location.search.includes('suggest'));
const FIX_VOICES = ['初音ミク', '鏡音リン', '鏡音レン', '巡音ルカ', 'GUMI', 'IA', '可不', '重音テト', '結月ゆかり', 'KAITO', 'MEIKO', 'v flower', '星界', '裏命', '歌愛ユキ', '音街ウナ', 'ONE', '小春六花', '知声', '足立レイ', 'その他'];
function openVocalFix(s) {
  const cur = new Set(s.vocals);
  openSheet(
    `
    <h2 class="sheet-title">ボーカルの修正を提案</h2>
    <p class="vf-song"><b>${esc(s.title)}</b>／${esc(s.producer)}<br><small>いまの表示：${esc(vocalText(s))}</small></p>
    <p class="vf-q">正しいボーカルを選んでください（複数可）</p>
    <div class="vf-chips">${FIX_VOICES.map((v) => `<label class="vf-chip"><input type="checkbox" value="${esc(v)}" ${cur.has(v) ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>
    <label class="vf-note-l">一覧に無いとき・ひとこと（任意・80 字まで）<input class="vf-note" maxlength="80" placeholder="例：重音テト SV"></label>
    <p class="ex-note">名前やメールは送りません。いただいた提案は、管理人が確かめてからまとめて直します（すぐには反映されません）。</p>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-act="send" type="button">送る</button>
      <button class="btn btn-quiet" data-close type="button">やめる</button>
    </div>`,
    async (e) => {
      const btn = e.target.closest('[data-act="send"]');
      if (!btn) return;
      const sheet = $('#sheet');
      const vocals = $$('.vf-chip input:checked', sheet).map((i) => i.value);
      const note = $('.vf-note', sheet).value.trim();
      if (!vocals.length && !note) return toast('ボーカルを選ぶか、ひとこと書いてください');
      btn.disabled = true;
      btn.textContent = '送っています…';
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/suggest`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: s.id, vocals, note }),
        });
        if (res.status === 429) throw new Error('多すぎ');
        if (!res.ok) throw new Error(String(res.status));
        closeSheet();
        sfx.coin();
        toast('提案を受け取りました。ありがとうございます');
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '送る';
        toast(err.message === '多すぎ' ? '短い時間に送りすぎです。しばらくしてからどうぞ' : '送れませんでした。時間をおいて試してください');
      }
    }
  );
}

/* ---------- マイリストの画面 ---------- */
let listSort = 'added';
function renderMylist() {
  const items = (S.mylist || [])
    .map((m) => ({ ...m, s: byId.get(m.id), lv: (S.oshiLv || {})[m.id] || 1 }))
    .filter((x) => x.s);
  if (listSort === 'lv') items.sort((a, b) => b.lv - a.lv || b.at - a.at);
  else items.sort((a, b) => b.at - a.at);
  $('#v-list').innerHTML = `
    <section class="zhead ml-head">
      <h1 class="zukan-title">マイリスト</h1>
      <p class="zukan-n"><b class="num">${items.length}</b> 曲<span class="num">かけら ${S.shards.toLocaleString('ja-JP')}</span></p>
      <p class="rank-note">${RANK_NOTE}</p>
      <div class="seg" role="tablist">
        <button type="button" role="tab" data-sort="added" aria-selected="${listSort === 'added'}">追加順</button>
        <button type="button" role="tab" data-sort="lv" aria-selected="${listSort === 'lv'}">推しレベル順</button>
      </div>
    </section>
    ${
      items.length
        ? `<ol class="ml-list">${items.map(mlRow).join('')}</ol>`
        : `<div class="showcase-empty">まだ曲がありません<br><small>結果のカードや図鑑の ${HEART_OFF} で、好きな曲を入れよう</small></div>`
    }`;
}
function mlRow({ s, lv }) {
  const max = lv >= OSHI_MAX;
  const cost = max ? 0 : oshiCost(lv);
  return `<li class="ml-row ot-${oshiTier(lv)}">
    <button class="ml-open" type="button" data-id="${s.id}">
      <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="lazy" width="320" height="180" />
      <span class="ml-main">
        <b class="ml-title">${esc(s.title)}</b>
        <span class="ml-p">${esc(s.producer)}</span>
        <span class="ml-v"><span class="rar r-${s.rarity}" title="再生回数ランク">${s.rarity}</span><span class="num">${viewsHTML(s.views)}</span></span>
      </span>
    </button>
    <div class="ml-oshi"><span class="ml-lv num">${HEART_ON} Lv.${lv}${max ? ' MAX' : ''}</span>${pips(lv)}</div>
    <div class="ml-acts">
      <button class="btn btn-quiet ml-btn" type="button" data-listen-ml="${s.id}">▶ 聴く</button>
      <button class="btn ${max ? '' : 'btn-primary'} ml-btn" type="button" data-up="${s.id}" ${max || S.shards < cost ? 'disabled' : ''}>${max ? 'MAX' : `強化 ${ICON.shard}<span class="num">${cost}</span>`}</button>
      ${heartBtn(s.id, 'ml-heart')}
    </div>
  </li>`;
}
$('#v-list').addEventListener('click', (e) => {
  const so = e.target.closest('[data-sort]');
  if (so) {
    listSort = so.dataset.sort;
    sfx.tap();
    return renderMylist();
  }
  const up = e.target.closest('[data-up]');
  if (up) {
    if (oshiUp(up.dataset.up)) renderMylist();
    return;
  }
  const li = e.target.closest('[data-listen-ml]');
  if (li) return openDetail(byId.get(li.dataset.listenMl), { play: true });
  const op = e.target.closest('.ml-open');
  if (op) openDetail(byId.get(op.dataset.id));
});

function openExchange(s) {
  const cost = SHARD_COST[s.rarity];
  const can = S.shards >= cost;
  const u = nextUnlock();
  openSheet(
    `
    <h2 class="sheet-title">かけらで交換</h2>
    <div class="ex-card r-${s.rarity}">
      <span class="rar r-${s.rarity}">${s.rarity}</span>
      <div><b>${esc(s.title)}</b><br><small>${esc(s.producer)}・歌：${esc(vocalText(s))}・${formatViews(s.views)}</small></div>
    </div>
    <p class="ex-cost">必要 <b class="num">${cost}</b>　手持ち <b class="num">${S.shards}</b></p>
    <p class="ex-note">かけらは引くたびに貯まります。${u ? `交換すると「${esc(u.name)}」の解放（${u.cost}）が遠のきます。` : ''}</p>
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
      checkAchievements(songs);
      refreshChrome();
      renderZukan();
    }
  );
}

/* ---------- 図鑑 ---------- */
let zukanMode = 'rarity';
function zcell(s) {
  if (owns(s.id)) {
    return `<div class="zcell r-${s.rarity} ${oshiClass(s.id)}" data-id="${s.id}">
      <button class="zopen" type="button" aria-label="${esc(s.title)} を開く"></button>
      <img src="${thumb(s.id, 'mqdefault')}" alt="" loading="lazy" decoding="async" width="320" height="180" />
      <span class="zname">${esc(s.title)}</span>
      <span class="zp">${esc(s.producer)}</span>
      <span class="zv num">${formatViews(s.views)}</span>
      ${S.newIds.includes(s.id) ? '<i class="znew">NEW</i>' : ''}
      ${S.owned[s.id] > 1 ? `<span class="zx num">×${S.owned[s.id]}</span>` : ''}
      ${oshiLv(s.id) ? `<span class="zlv num">${HEART_ON}Lv.${oshiLv(s.id)}</span>` : ''}
      ${heartBtn(s.id, 'zheart')}
    </div>`;
  }
  return `<button class="zcell zlock r-${s.rarity}" type="button" data-lock="${s.id}">
    <span class="zq">？</span>
    <span class="zname">${esc(s.producer)}</span>
    <span class="zp num">${formatViews(s.views)}</span>
    <span class="zp zcost num">${ICON.shard}${SHARD_COST[s.rarity]}</span>
  </button>`;
}

function section(head, list, extra = '') {
  const n = list.filter((s) => owns(s.id)).length;
  return `<section class="tier"><h3>${head}<span class="num">${n} / ${list.length}</span>${n === list.length && list.length >= 2 ? '<span class="comp">コンプ</span>' : ''}${extra}</h3><div class="zgrid">${list.map(zcell).join('')}</div></section>`;
}

function renderZukan() {
  const own = ownedCount(songs);
  let body;
  if (zukanMode === 'rarity') {
    body = [...ORDER]
      .reverse()
      .map((k) => {
        const pool = songs.filter((s) => s.rarity === k);
        return pool.length ? section(`<span class="rar r-${k}">${k}</span>`, pool) : '';
      })
      .join('');
  } else if (zukanMode === 'vocal') {
    const groups = packs.filter((p) => p.key !== 'all').map((p) => [p.label, p.songs]);
    const inPack = new Set(groups.flatMap(([, l]) => l.map((s) => s.id)));
    const rest = songs.filter((s) => !inPack.has(s.id));
    if (rest.length) groups.push(['ほかのボーカル・その他', rest]);
    body = groups.map(([label, list]) => section(`<span class="pname">${esc(label)}</span>`, list)).join('');
  } else {
    const byP = {};
    for (const s of songs) (byP[s.producer] ||= []).push(s);
    body = Object.entries(byP)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ja'))
      .map(([p, l]) => section(`<span class="pname">${esc(p)}</span>`, l, p === game.pickup ? '<span class="pu">ピックアップ</span>' : ''))
      .join('');
  }
  $('#v-zukan').innerHTML = `
    <section class="zhead">
      <h1 class="zukan-title">図鑑</h1>
      <p class="zukan-n"><b class="num">${own}</b> / ${songs.length} 曲<span class="num">${pct()}%</span></p>
      <div class="bar bar-thick"><span style="width:${(own / songs.length) * 100}%"></span></div>
      <p class="zhelp">？のカードは、かけらで交換できます（手持ち <b class="num">${S.shards}</b>）</p>
      <p class="rank-note">${RANK_NOTE}</p>
      <div class="seg seg3" role="tablist">
        <button type="button" role="tab" data-mode="rarity" aria-selected="${zukanMode === 'rarity'}">ランク</button>
        <button type="button" role="tab" data-mode="vocal" aria-selected="${zukanMode === 'vocal'}">ボーカル</button>
        <button type="button" role="tab" data-mode="p" aria-selected="${zukanMode === 'p'}">P 別</button>
      </div>
    </section>
    ${body}
    <p class="asof">YouTube 再生数・${asOf}時点。ボーカルは動画のタイトル・説明文のクレジットから（分からない曲は「その他」）。</p>`;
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
  const opened = UNLOCKS.filter((u) => isUnlocked(u.id)).length;
  $('#v-me').innerHTML = `
    <section class="me-head">
      <p class="me-title">${titleText() ? `称号「${esc(titleText())}」` : '称号なし'}</p>
      ${
        fav
          ? `<div class="showcase">${cardHTML(fav, { big: true, frame: S.frame })}</div>`
          : `<div class="showcase-empty">カードを 1 枚飾れます<br><small>図鑑でカードを開き「プロフィールに飾る」</small></div>`
      }
    </section>
    <section class="stats">
      <div><b class="num">${pct()}%</b><span>図鑑 ${ownedCount(songs)}/${songs.length}</span></div>
      <div><b class="num">${S.pulls}</b><span>引いた枚数</span></div>
      <div><b class="num">${opened}/${UNLOCKS.length}</b><span>解放</span></div>
      <div><b class="num">${S.login.streak}</b><span>連続日数</span></div>
    </section>
    <div class="me-actions">
      <button class="btn btn-primary" id="share-me" type="button">プロフィールを X に投稿</button>
      <button class="btn btn-quiet" id="img-me" type="button">画像で保存</button>
    </div>

    <h2 class="me-h">解放 <span class="num">${opened} / ${UNLOCKS.length}</span></h2>
    <ol class="unlocks">
      ${UNLOCKS.map((u) => `<li class="${isUnlocked(u.id) ? 'ok' : ''}"><span class="u-name">${esc(u.name)}</span><span class="num">${isUnlocked(u.id) ? '解放済み' : `かけら ${u.cost}`}</span></li>`).join('')}
    </ol>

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
      <button type="button" class="set" id="set-music" aria-pressed="${S.music !== false}">当たった曲を流す<b>${S.music !== false ? 'ON' : 'OFF'}</b></button>
      <button type="button" class="set" id="set-mute" aria-pressed="${Boolean(S.musicMuted)}">曲の音<b>${S.musicMuted ? 'ミュート' : 'あり'}</b></button>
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
  } else if (id === 'set-music' || id === 'set-mute') {
    if (id === 'set-music') S.music = S.music === false;
    else S.musicMuted = !S.musicMuted;
    save();
    sfx.tap();
    renderMe();
  } else if (id === 'set-tutorial') openTutorial();
  else if (id === 'set-about') openAbout();
  else if (id === 'share-me') shareProfile();
  else if (id === 'img-me') saveProfileImage(profileData(), shareOpts());
  else if (e.target.closest('.showcase .card')) openDetail(byId.get(S.fav));
});

/* ---------- 共有 ---------- */
function shareOpts() {
  return { asOf, siteName: SITE_NAME, sample: isSample, owned: ownedCount(songs), total: songs.length, title: titleText(), tenBest: S.tenBest || 0 };
}

/* 10 連の合計：「12億3,456万回」 */
let lastTenSum = 0;
function formatTotal(v) {
  if (v >= 1e8) {
    const oku = Math.floor(v / 1e8);
    const man = Math.floor((v % 1e8) / 1e4);
    return `${oku.toLocaleString('ja-JP')}億${man ? man.toLocaleString('ja-JP') + '万' : ''}回`;
  }
  if (v >= 1e4) return `${Math.floor(v / 1e4).toLocaleString('ja-JP')}万回`;
  return `${Math.floor(v).toLocaleString('ja-JP')}回`;
}
function countTotal(el, sum, isBest) {
  const t0 = performance.now();
  const dur = reduceMotionNow() ? 0 : 1200;
  (function f(now) {
    const p = dur ? Math.min(1, (now - t0) / dur) : 1;
    el.textContent = formatTotal(sum * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(f);
    else if (isBest) {
      el.parentElement.classList.add('pop');
      sfx.tier(6);
      buzz(BUZZ.SR);
    }
  })(t0);
}
function profileData() {
  return { fav: S.fav && owns(S.fav) ? byId.get(S.fav) : null, pulls: S.pulls, streak: S.login.streak };
}
function openX(text) {
  const url = `${location.origin}${location.pathname}`;
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
}
/* ---------- 結果の共有（pages.dev）：カードを描いて /api/share に置き、/r/<code> を投稿する ---------- */
const SHARE_ON = /\.pages\.dev$/.test(location.hostname) || (import.meta.env.DEV && location.search.includes('share'));
const SHARE_TEXT = 0; // 投稿文の案（shareCard.js の shareTexts）。ゆせさんが選んだ案の番号
async function openShareSheet(list) {
  let blob = null;
  let url = `${location.origin}/`;
  let text = '';
  const sheet = openSheet(
    `<h2 class="sheet-title">結果を共有</h2>
     <div class="sh-card"><p class="sh-wait">共有カードを作っています…</p></div>
     <pre class="sh-text" hidden></pre>
     <div class="sheet-actions sh-acts">
       <button class="btn btn-primary" data-act="x" type="button" disabled>X に投稿</button>
       <button class="btn" data-act="line" type="button" disabled>LINE で送る</button>
       <button class="btn btn-quiet" data-act="copy" type="button" disabled>リンクをコピー</button>
       <button class="btn btn-quiet" data-act="save" type="button" disabled>画像で保存</button>
     </div>
     <p class="ex-note">カードには当てた曲の YouTube サムネイルが入ります。共有ページは 90 日で消えます。</p>`,
    async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act || !text) return;
      if (act === 'x') window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      else if (act === 'line') window.open(`https://line.me/R/share?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      else if (act === 'copy') {
        try {
          await navigator.clipboard.writeText(url);
          toast('リンクをコピーしました');
        } catch {
          toast(url);
        }
      } else if (act === 'save' && blob) saveBlob(blob);
    }
  );
  try {
    const c = await drawShareCard(list, { asOf });
    blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    const img = new Image();
    img.className = 'sh-img';
    img.alt = '共有カード';
    img.src = URL.createObjectURL(blob);
    $('.sh-card', sheet).replaceChildren(img);
    const fd = new FormData();
    fd.append('ids', list.map((s) => s.id).join(','));
    fd.append('image', blob, 'card.jpg');
    const res = await fetch(`${import.meta.env.BASE_URL}api/share`, { method: 'POST', body: fd });
    if (res.ok) url = (await res.json()).url;
    else if (res.status === 429) toast('短い時間に共有しすぎです。サイトの URL で投稿します');
    else toast('共有ページを作れなかったので、サイトの URL で投稿します');
  } catch {
    toast('共有ページを作れなかったので、サイトの URL で投稿します');
  }
  if ($('#sheet').hidden) return; // 待つあいだに閉じた
  const opts = shareTexts(list, { url, tenBest: S.tenBest || 0 });
  text = (opts[SHARE_TEXT] || opts[0]).text;
  const pre = $('.sh-text', sheet);
  pre.textContent = text;
  pre.hidden = false;
  for (const b of $$('.sh-acts button', sheet)) b.disabled = (b.dataset.act === 'save' && !blob) ? true : false;
}
function saveBlob(blob) {
  const file = new File([blob], 'vocaloid-gacha.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vocaloid-gacha.jpg';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function shareToX(list) {
  if (SHARE_ON) return openShareSheet(list);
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
    const sum = list.reduce((a, s) => a + s.views, 0);
    text = `10連の合計再生回数 ${formatTotal(sum)}${sum >= (S.tenBest || 0) ? '（自己ベスト）' : ''}\n${counts}\nいちばん上は【${b.rarity}】${b.title} / ${b.producer}`;
  }
  text += `\n図鑑 ${ownedCount(songs)}/${songs.length}（${pct()}%）\n#${HASHTAG}`;
  openX(text);
}
function shareProfile() {
  const p = profileData();
  let text = `図鑑 ${ownedCount(songs)}/${songs.length}（${pct()}%）・解放 ${UNLOCKS.filter((u) => isUnlocked(u.id)).length}/${UNLOCKS.length}`;
  if (titleText()) text += `\n称号「${titleText()}」`;
  if (p.fav) text += `\n推し：【${p.fav.rarity}】${p.fav.title} / ${p.fav.producer}`;
  openX(`${text}\n#${HASHTAG}`);
}

/* ---------- 案内・ログインボーナス・このサイトについて ---------- */
function openTutorial(then) {
  const pages = [
    ['パックを開ける', '「1曲引く」で何回でも引けます。開いたら<b>帯を指で右へなぞる</b>と破れます（タップでも開きます）。中からもれる光の色が、レア度の予感。虹色なら UR 確定。'],
    ['再生回数ランク', `YouTube の再生回数が多い曲ほど出にくい「再生回数ランク」（曲の良し悪しではなく、再生回数の目安です）。好きな曲は ♡ でマイリストに入れて、かけらで推しレベルを育てられます。${[...RARITIES].reverse().map((r) => `${r.key} ${r.label}`).join('、')}。開けた曲は、その場で公式の埋め込みプレイヤーで聴けます。`],
    ['かけらで解放', `引くたびに<b>かけら</b>が貯まります（ダブりはさらに多め）。かけら ${UNLOCKS[0].cost} で<b>10連</b>、その先は<b>ボーカル別パック</b>（${packs
      .filter((p) => p.key !== 'all')
      .map((p) => p.label)
      .join('・')}）を順に解放。下のゲージが次の目標です。`],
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
  openSheet(
    `
    <h2 class="sheet-title">ログインボーナス</h2>
    <p class="login-streak">連続 <b class="num">${reward.streak}</b> 日目</p>
    <ol class="stamps">
      ${LOGIN_GIFT.map((g, i) => {
        const d = i + 1;
        return `<li class="${d < reward.day ? 'got' : d === reward.day ? 'today' : ''}"><span class="num">${d}</span><small class="num">+${g}</small></li>`;
      }).join('')}
    </ol>
    <p class="login-got">今日：<b>かけら +${reward.shards}</b></p>
    <p class="ex-note">7 日目は +${LOGIN_GIFT[6]}。かけらは解放と交換に使えます。</p>
    <div class="sheet-actions"><button class="btn btn-primary" data-close type="button">受け取る</button></div>`,
    (e) => {
      if (e.target.closest('[data-close]')) {
        sfx.coin();
        buzz(BUZZ.R);
        refreshChrome();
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
      <p>YouTube 再生数・${asOf}時点${isSample ? '。いまは見本データで、再生数には推定を含みます' : '（YouTube Data API で取得）'}。ボーカルは動画のタイトル・説明文のクレジットから読み取り、分からない曲は「その他」にしています。キャラクターの画像は使っていません。</p>
      <p>無料・登録不要・広告なし・課金なし。図鑑やかけらは、この端末のブラウザーにだけ保存されます（ブラウザーのデータを消すと消えます）。</p>
      <p>効果音：${soundCredits().length ? soundCredits().map(esc).join('、') : 'すべてブラウザーの中で合成した音です（音源ファイルは使っていません）'}。</p>
      <p><a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 利用規約</a> ・ <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google プライバシーポリシー</a></p>
    </div>
    <div class="sheet-actions"><button class="btn btn-quiet" data-close type="button">とじる</button></div>`);
}

/* ---------- キーボード（PC）：Space 1曲／進める、Enter 10連、Esc とじる ---------- */
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const stage = $('#stage');
  const sheet = $('#sheet');
  if (e.key === 'Escape') {
    if (!sheet.hidden) closeSheet();
    else if (!stage.hidden && $('[data-act="close"]', stage)) closeStage();
    else if (!stage.hidden && $('#unlock-close', stage)) $('#unlock-close', stage).click();
    return;
  }
  if (e.key !== ' ' && e.key !== 'Enter') return;
  if (e.target.closest?.('button, a') && e.key === 'Enter') return; // フォーカス中のボタンは、そのボタンの動きに任せる
  if (!sheet.hidden) return;
  e.preventDefault();
  if (!stage.hidden) {
    // 開封中は、スペースでも Enter でも「先へ進める」
    const step = $('.counter', stage) || $('.big-reveal', stage) || $('#skip', stage);
    if (step) return step.click();
    if ($('.stage-hint', stage)) {
      const o = { clientX: 100, clientY: 300, bubbles: true };
      stage.dispatchEvent(new PointerEvent('pointerdown', o));
      stage.dispatchEvent(new PointerEvent('pointerup', o));
      return;
    }
    const again = $('[data-act="again"]', stage);
    if (again && e.key === ' ') return again.click();
    return;
  }
  if (tab !== 'gacha') return;
  if (e.key === ' ') startDraw('single');
  else $('#btn-ten').click();
});

/* ---------- 起動 ---------- */
function boot() {
  const reward = checkIn();
  showTab('gacha');
  fetchEvent();
  if (EVENT_ON) setInterval(fetchEvent, 60_000);
  const showLogin = () => reward && openLogin(reward);
  if (!S.tutorial) openTutorial(showLogin);
  else showLogin();
  checkAchievements(songs);
}
boot();

// 日付が変わったらログインボーナス
setInterval(() => {
  const r = checkIn();
  if (r && $('#sheet').hidden && $('#stage').hidden) openLogin(r);
}, 60_000);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

// 確認用（npm run dev のときだけ）
if (import.meta.env.DEV) {
  window.__dev = {
    S,
    save,
    force(k, kind = 'single') {
      const pool = game.poolsOf(packOf(S.pack))[k];
      const s = pool[Math.floor(Math.random() * pool.length)];
      const fresh = !S.owned[s.id];
      S.owned[s.id] = (S.owned[s.id] || 0) + 1;
      if (fresh) S.newIds.push(s.id);
      save();
      return opening([{ song: s, fresh, shards: 0 }], kind);
    },
    give(n) {
      S.shards += n;
      save();
      refreshChrome();
    },
  };
}
