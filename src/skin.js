// 見た目の画像素材の置き場所（ここ 1 か所）。
// 元素材は art_src/socage/（Codex 作）。整えて WebP にしたものを public/skin/ に置き、ここにパスを書く。
// null にすると、その部分は CSS のグラデーションで代わりに描く。
// いまの見た目は「ボカロらしさ」（src/vocalo.css）。金・宝石の素材（art_src/socage）は使わない。
// art_src/vocalo/ の素材が届いたら、整えて public/skin/vocalo/ に置き、下の VOCALO に書く。
const V = 'skin/vocalo/';
const VOCALO = {
  bg: `${V}bg-wave.webp`, // ホームの背景（シンセ・波形）
  stage: `${V}bg-piano.webp`, // 開封の背景（ピアノロール）
  btnPrimary: `${V}btn-single.webp`, // 「1曲引く」
  btnGold: `${V}btn-ten.webp`, // 「10連」
  shard: `${V}note-cyan.webp`, // かけら（音符）
  gem: `${V}note-magenta.webp`, // 解放の飾り
  light: `${V}fx-wave.webp`, // 開封の光（波形）
  packs: {
    all: `${V}pack-normal.webp`,
    'v:初音ミク': `${V}pack-miku.webp`,
    'v:v flower': `${V}pack-flower.webp`,
    'v:重音テト': `${V}pack-teto.webp`,
    'v:GUMI': `${V}pack-gumi.webp`,
    'v:鏡音リン・レン': `${V}pack-kagamine.webp`,
    'v:IA': `${V}pack-ia.webp`,
    'v:歌愛ユキ': `${V}pack-yuki.webp`,
  },
  frames: {
    N: `${V}frame-n.webp`,
    R: `${V}frame-r.webp`,
    HR: `${V}frame-hr.webp`,
    SR: `${V}frame-sr.webp`,
    SSR: `${V}frame-ssr.webp`,
    UR: `${V}frame-ur.webp`,
    LR: `${V}frame-lr.webp`,
    GOD: `${V}frame-god.webp`,
  },
};
export const SKIN = VOCALO;
// 前のソシャゲ風（金・宝石）の素材。戻すときは SKIN = SOCAGE
export const SOCAGE = {
  bg: 'skin/bg-blue.webp', // 画面全体の背景
  stage: 'skin/bg-pink.webp', // 開封の画面の背景
  btnPrimary: 'skin/btn-red.webp', // 「1回引く」などのボタン土台
  btnGold: 'skin/btn-cyan.webp', // 「10連」のボタン土台
  shard: 'skin/gem-cyan.webp', // かけらのアイコン
  gem: 'skin/gem-rainbow.webp', // 解放の飾り
  light: 'skin/fx-light.webp', // 開封の光のエフェクト
  packs: {
    all: 'skin/pack-normal.webp',
    'v:初音ミク': 'skin/pack-miku.webp',
    'v:v flower': 'skin/pack-flower.webp',
    'v:重音テト': 'skin/pack-teto.webp',
    'v:GUMI': 'skin/pack-gumi.webp',
    'v:鏡音リン・レン': 'skin/pack-kagamine.webp',
    'v:IA': 'skin/pack-ia.webp',
    'v:歌愛ユキ': 'skin/pack-yuki.webp',
  },
  frames: {
    N: 'skin/frame-n.webp',
    R: 'skin/frame-r.webp',
    HR: 'skin/frame-hr.webp',
    SR: 'skin/frame-sr.webp',
    SSR: 'skin/frame-ssr.webp',
    UR: 'skin/frame-ur.webp',
    LR: 'skin/frame-lr.webp',
    GOD: 'skin/frame-god.webp',
  },
};

const url = (p) => `url("${import.meta.env.BASE_URL}${p}")`;

/** パックの画像（無ければ空文字）。style 属性にそのまま入れる */
export const packStyle = (key) => {
  const p = SKIN.packs[key] || SKIN.packs.all;
  return p ? `--pack-img:url('${import.meta.env.BASE_URL}${p}')` : ''; // style="..." の中に入るので一重引用符
};

export function applySkin() {
  const root = document.documentElement;
  const set = (name, p) => p && root.style.setProperty(name, url(p));
  set('--img-bg', SKIN.bg);
  set('--img-stage', SKIN.stage);
  set('--img-btn-primary', SKIN.btnPrimary);
  set('--img-btn-gold', SKIN.btnGold);
  set('--img-shard', SKIN.shard);
  set('--img-gem', SKIN.gem);
  set('--img-light', SKIN.light);
  for (const [k, p] of Object.entries(SKIN.frames)) set(`--img-frame-${k}`, p);
  root.classList.toggle('skin-frames', Object.values(SKIN.frames).some(Boolean));
  root.classList.toggle('skin-shard', Boolean(SKIN.shard));
  root.classList.toggle('skin-pack', Object.values(SKIN.packs).some(Boolean));
  root.classList.toggle('skin-btn', Boolean(SKIN.btnPrimary));
  // 画像を先に読み込んでおく（開封のときに欠けないように）
  for (const p of [SKIN.light, SKIN.stage, ...Object.values(SKIN.frames)]) if (p) new Image().src = `${import.meta.env.BASE_URL}${p}`;
}
