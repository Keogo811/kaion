// Des kana aux lettres latines (Hepburn, voyelles longues écrites comme en japonais : ou, uu).
const ONE = {
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o', カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko', サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so',
  タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to', ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no', ハ: 'ha', ヒ: 'hi', フ: 'fu', ヘ: 'he', ホ: 'ho',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo', ヤ: 'ya', ユ: 'yu', ヨ: 'yo', ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro', ワ: 'wa', ヰ: 'i', ヱ: 'e', ヲ: 'o',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go', ザ: 'za', ジ: 'ji', ズ: 'zu', ゼ: 'ze', ゾ: 'zo', ダ: 'da', ヂ: 'ji', ヅ: 'zu', デ: 'de', ド: 'do',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo', パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po', ヴ: 'vu',
  ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o', ャ: 'ya', ュ: 'yu', ョ: 'yo', ヮ: 'wa', ヵ: 'ka', ヶ: 'ga',
};
const PAIRS = {
  シェ: 'she', ジェ: 'je', チェ: 'che', ティ: 'ti', ディ: 'di', トゥ: 'tu', ドゥ: 'du', デュ: 'dyu', テュ: 'tyu', ツァ: 'tsa', ツェ: 'tse', ツォ: 'tso',
  ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo', フュ: 'fyu', ウィ: 'wi', ウェ: 'we', ウォ: 'wo', ヴァ: 'va', ヴィ: 'vi', ヴェ: 've', ヴォ: 'vo', イェ: 'ye',
};
const katakana = (s) => s.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

export function toRomaji(text) {
  const s = katakana(text.normalize('NFKC'));
  let out = '';
  let double = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'ッ') { double = true; continue; }
    let r;
    const two = s.slice(i, i + 2);
    if (PAIRS[two]) { r = PAIRS[two]; i++; }
    else if ('ャュョ'.includes(s[i + 1] || '-') && ONE[c]?.endsWith('i')) {
      const stem = ONE[c].slice(0, -1);
      r = stem + (/^(sh|ch|j)$/.test(stem) ? ONE[s[i + 1]].slice(1) : ONE[s[i + 1]]);
      i++;
    } else if (c === 'ン') r = /^[アイウエオヤユヨ]/.test(s[i + 1] || '') ? 'n’' : 'n';
    else if (c === 'ー') r = out.match(/[aiueo]$/)?.[0] || '';
    else r = ONE[c] ?? c;
    if (double) { r = (r.startsWith('ch') ? 't' : /^[a-z]/.test(r) && !/^[aiueo]/.test(r) ? r[0] : '') + r; double = false; }
    out += r;
  }
  return out;
}

const PUNCT = { '、': ',', '。': '.', '「': '“', '」': '”', '『': '“', '』': '”', '！': '!', '？': '?', '　': ' ', '・': ' ', '…': '…', '〜': '~', '～': '~' };
const MARK = /^[\p{P}\p{S}\s]+$/u;

/** Une ligne découpée en mots devient une ligne qui se lit. */
export function readTokens(list) {
  // 一人 et 二人 arrivent en deux morceaux, avec une lecture de comptage.
  const tokens = [];
  for (const t of list) {
    const last = tokens.at(-1);
    const people = t.surface_form === '人' && { 一: 'ヒトリ', 二: 'フタリ' }[last?.surface_form];
    if (people) tokens[tokens.length - 1] = { ...last, surface_form: `${last.surface_form}人`, reading: people, pronunciation: people };
    else tokens.push(t);
  }
  let out = '';
  let glue = true;
  let before = '';
  let small = false; // un ッ en fin de morceau double la consonne du suivant
  for (const t of tokens) {
    const w = t.surface_form;
    if (MARK.test(w)) {
      const p = [...w].map((c) => PUNCT[c] ?? c).join('');
      const opens = /^[(“[{]/.test(p);
      small = false;
      before = '';
      out = opens ? `${out.trimEnd()}${out ? ' ' : ''}${p}` : out + p;
      glue = opens;
      if (!opens && !/\s$/.test(out)) glue = false;
      continue;
    }
    let kana = t.reading && t.reading !== '*' ? t.reading : w;
    // は, へ, を se prononcent wa, e, o quand ce sont des particules (et dans こんにちは).
    if (t.pos === '助詞') kana = { は: 'ワ', へ: 'エ', を: 'オ' }[w] || kana;
    else if (/ハ$/.test(kana) && /ワ$/.test(t.pronunciation || '')) kana = kana.replace(/ハ$/, 'ワ');
    const doubled = small;
    small = /[ッっ]$/.test(kana);
    const r = toRomaji(doubled ? `ッ${kana}` : kana);
    // Les terminaisons restent collées au verbe : tabe + te + i + ta → tabeteita.
    const tail = doubled || (t.pos === '助動詞' && /^(動詞|形容詞|助動詞)$/.test(before) && !/^(だ|だっ|です|でし|でしょ|だろ|な|なら|らしい|みたい)$/.test(w))
      || (t.pos === '助詞' && t.pos_detail_1 === '接続助詞' && /^(て|で|ば|ちゃ|じゃ)$/.test(w))
      || (t.pos === '動詞' && /^(接尾|非自立)$/.test(t.pos_detail_1) && /[teっ]$/.test(out.trimEnd()) && w.length < 3)
      || t.pos_detail_1 === '接尾';
    out += (glue || tail || /\s$/.test(out) || !out ? '' : ' ') + r;
    glue = false;
    before = t.pos;
  }
  return out.replace(/\s+/g, ' ').trim();
}
