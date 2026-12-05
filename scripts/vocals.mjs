// 動画のタイトル・説明文のクレジットから歌声（ボーカル）を読み取る。
// 正式名はどこにあっても拾う。短い呼び名（ミク・テトなど）は、タイトルか「Vocal / feat. / 歌」の行にあるときだけ拾う。
// 見つからなければ空（画面では「その他」）。推測では決めない。
export const VOICES = [
  { name: '初音ミク', full: [/初音ミク/, /hatsune\s*miku/i], short: [/(?<![ァ-ヶー])ミク(?![ァ-ヶー])/, /\bmiku\b/i] },
  { name: '鏡音リン', full: [/鏡音リン/, /kagamine\s*rin/i], short: [/(?<![ァ-ヶー鏡音])リン(?![ァ-ヶー])/] },
  { name: '鏡音レン', full: [/鏡音レン/, /kagamine\s*len/i], short: [/(?<![ァ-ヶー鏡音])レン(?![ァ-ヶー])/] },
  { name: '巡音ルカ', full: [/巡音ルカ/, /megurine\s*luka/i], short: [/(?<![ァ-ヶー])ルカ(?![ァ-ヶー])/] },
  { name: 'GUMI', full: [/\bGUMI\b/, /megpoid/i], short: [/\bgumi\b/i] },
  { name: 'IA', full: [/(?:^|[^A-Za-z])IA(?:[^A-Za-z]|$)/, /ARIA ON THE PLANETES/i], short: [] },
  { name: '可不', full: [/可不/, /\bKAFU\b/], short: [] },
  { name: '重音テト', full: [/重音テト/, /kasane\s*teto/i], short: [/(?<![ァ-ヶー])テト(?![ァ-ヶー])/, /\bteto\b/i] },
  { name: '結月ゆかり', full: [/結月ゆかり/, /yuzuki\s*yukari/i], short: [/(?<![ぁ-ん])ゆかり(?![ぁ-ん])/] },
  { name: 'KAITO', full: [/\bKAITO\b/], short: [] },
  { name: 'MEIKO', full: [/\bMEIKO\b/], short: [] },
  { name: 'v flower', full: [/\bv\s?flower\b/i, /\bv4\s?flower\b/i], short: [/\bflower\b/i] },
  { name: '星界', full: [/星界/], short: [] },
  { name: '裏命', full: [/裏命/, /\bRIME\b/], short: [] },
  { name: '歌愛ユキ', full: [/歌愛ユキ/, /kaai\s*yuki/i], short: [] },
  { name: '音街ウナ', full: [/音街ウナ/, /otomachi\s*una/i], short: [] },
  { name: 'ONE', full: [/\bONE（オネ）|オネ（ONE）|\bONE\s*\(?オネ/], short: [] },
  { name: '小春六花', full: [/小春六花/, /koharu\s*rikka/i], short: [] },
  { name: '知声', full: [/知声/, /\bchis-a\b/i], short: [] },
  { name: '足立レイ', full: [/足立レイ/, /adachi\s*rei/i], short: [] },
  { name: '花隈千冬', full: [/花隈千冬/], short: [] },
  { name: '夏色花梨', full: [/夏色花梨/], short: [] },
  { name: '東北きりたん', full: [/東北きりたん/], short: [] },
  { name: '紲星あかり', full: [/紲星あかり/], short: [] },
  { name: 'ずんだもん', full: [/ずんだもん/], short: [] },
  { name: '雨衣', full: [/雨衣/], short: [] },
  { name: 'Fukase', full: [/\bfukase\b/i], short: [] },
];

const CREDIT_LINE = /(vocal|vo\.|vo:|vo\s|feat|ft\.|歌|唄|singer|ボーカル|ヴォーカル|ボカロ|cast)/i;

/** @returns {{ vocals: string[], source: 'title'|'description'|null, hint: string }} */
export function readVocals(title = '', description = '') {
  // プロセカ等のキャラクター一覧の行は読まない（歌っていない名前が並ぶため）
  const NOISE = /(プロジェクトセカイ|プロセカ|project\s*sekai|colorful\s*stage|セカイ|ゲーム|game)/i;
  const lines = description.split(/\r?\n/).slice(0, 80).filter((l) => !NOISE.test(l));
  const credit = lines.filter((l) => CREDIT_LINE.test(l)).join('\n');
  // 正式名は、クレジット行か冒頭 6 行だけで探す
  description = [...new Set([...lines.slice(0, 6), ...lines.filter((l) => CREDIT_LINE.test(l))])].join('\n');
  const found = new Map(); // name → [source, hint]
  const hit = (re, text) => {
    const m = text.match(re);
    return m ? m[0].trim() : null;
  };
  for (const v of VOICES) {
    let src = null;
    let h = null;
    for (const re of [...v.full, ...v.short]) {
      if ((h = hit(re, title))) {
        src = 'title';
        break;
      }
    }
    if (!src) {
      for (const re of v.full) {
        if ((h = hit(re, description))) {
          src = 'description';
          break;
        }
      }
    }
    if (!src) {
      for (const re of v.short) {
        if ((h = hit(re, credit))) {
          src = 'description';
          break;
        }
      }
    }
    if (src) found.set(v.name, [src, h]);
  }
  // 「鏡音リン・レン」はふたりとも
  if (/鏡音リン[・･&＆\s]*レン/.test(title + description)) {
    found.set('鏡音リン', found.get('鏡音リン') || ['description', '鏡音リン・レン']);
    found.set('鏡音レン', found.get('鏡音レン') || ['description', '鏡音リン・レン']);
  }
  // タイトルにクレジットがあれば、タイトルの分だけを使う（説明文のキャラクター一覧を拾わないため）
  const inTitle = [...found.entries()].filter(([, [s]]) => s === 'title');
  if (inTitle.length) for (const k of [...found.keys()]) if (found.get(k)[0] !== 'title') found.delete(k);
  const vocals = [...found.keys()];
  return {
    vocals,
    source: vocals.length ? (vocals.some((n) => found.get(n)[0] === 'title') ? 'title' : 'description') : null,
    hint: vocals.length ? found.get(vocals[0])[1] : '',
  };
}
