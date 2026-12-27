// Lit les kanji avec le dictionnaire de kuromoji, chargé une fois par instance.
import path from 'node:path';
import kuromoji from 'kuromoji';
import { readTokens } from '../src/features/lyrics/kana.js';

let loading;
function tokenizer() {
  loading ??= new Promise((resolve, reject) => {
    const dicPath = process.env.KUROMOJI_DICT || path.join(process.cwd(), 'node_modules/kuromoji/dict');
    kuromoji.builder({ dicPath }).build((e, t) => (e ? reject(e) : resolve(t)));
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
export async function romajiOf(list) {
  const t = await tokenizer();
  return new Map(list.map((line) => [line, readTokens(t.tokenize(line))]));
}
