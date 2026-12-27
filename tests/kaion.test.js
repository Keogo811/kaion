import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTube } from '../src/features/import/links.js';
import { fromName, readTags } from '../src/features/import/tags.js';
import { relief, levels, vivid } from '../src/features/import/analyse.js';
import { readLyrics, writeLyrics, isTimed, lineAt, mark, guessLanguage, toTranslate, align, translateOnline } from '../src/features/lyrics/text.js';
import { clock, length, plain } from '../src/shared/format.js';

import { toRomaji, readTokens } from '../src/features/lyrics/kana.js';
import { motionOf, BANDS, FPS } from '../src/features/import/motion.js';
import { isOpen, isPublic, showcase } from '../server/catalogue.js';

const ID = 'dQw4w9WgXcQ';

test('liens YouTube', () => {
  for (const l of [`https://www.youtube.com/watch?v=${ID}&t=3`, `https://youtu.be/${ID}?si=abc`, `https://m.youtube.com/shorts/${ID}`,
    `https://music.youtube.com/watch?v=${ID}`, `youtu.be/${ID}`, `Regarde : https://youtu.be/${ID}`]) assert.equal(parseYouTube(l)?.video, ID, l);
  assert.deepEqual(parseYouTube('https://www.youtube.com/playlist?list=PLabc-123'), { video: null, playlist: 'PLabc-123' });
  // Les « mix » automatiques ne sont pas de vraies playlists.
  assert.deepEqual(parseYouTube(`https://www.youtube.com/watch?v=${ID}&list=RD${ID}`), { video: ID, playlist: null });
  for (const l of ['https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.pirate.fr/watch?v=dQw4w9WgXcQ', 'bonjour', '']) assert.equal(parseYouTube(l), null, l);
});

test('nom de fichier', () => {
  assert.deepEqual(fromName('03 - Farya - Belisarius.mp3'), { artist: 'Farya', title: 'Belisarius' });
  assert.deepEqual(fromName('Grandma.mp3'), { title: 'Grandma' });
  assert.deepEqual(fromName('07 Titre_du_fichier.wav'), { title: 'Titre du fichier' });
  assert.deepEqual(fromName('1945.mp3'), { title: '1945' });
});

test('étiquettes ID3 : UTF-16, latin, et fichier abîmé', () => {
  const frame = (id, body) => Buffer.concat([Buffer.from(id), Buffer.from([0, 0, body.length >> 8, body.length & 255, 0, 0]), body]);
  const body = Buffer.concat([
    frame('TIT2', Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from('赤い花', 'utf16le')])),
    frame('TPE1', Buffer.concat([Buffer.from([0]), Buffer.from('Françoise', 'latin1')])),
  ]);
  const file = Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, 0, 0, body.length >> 7, body.length & 127]), body]);
  const cut = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const tags = readTags(cut(file), 'x.mp3');
  assert.equal(tags.title, '赤い花');
  assert.equal(tags.artist, 'Françoise');
  assert.equal(readTags(cut(file.subarray(0, 25)), 'Secours.mp3').title, 'Secours');
});

test('relief du son', () => {
  const r = relief(Float32Array.from({ length: 800 }, (_, i) => (i < 400 ? 0 : 0.5)), 8);
  assert.deepEqual([...r], [0, 0, 0, 0, 255, 255, 255, 255]);
  assert.deepEqual([...levels(btoa(String.fromCharCode(0, 128, 255)))], [0, 128, 255]);
  assert.equal(vivid([200, 10, 10, 255, 200, 10, 10, 255]), '#c80a0a');
});

test('paroles : minutage, sections, aller-retour', () => {
  assert.equal(isTimed(readLyrics('Sans repère\nDu tout')), false);
  const lines = readLyrics('[ar:X]\n[00:10.50]Deux\n[00:01.00]Un');
  assert.deepEqual(lines.map((l) => [l.at, l.words]), [[1, 'Un'], [10.5, 'Deux']]);
  assert.equal(writeLyrics(lines), '[00:01.00]Un\n[00:10.50]Deux');
  assert.deepEqual([0, 1, 9, 11].map((t) => lineAt(lines, t)), [-1, 0, 0, 1]);
  assert.deepEqual(readLyrics('[Chorus]\nLa la').map((l) => l.section), [true, false]);
  // Le minutage ne change pas l'empreinte : la traduction reste valable.
  assert.equal(mark(readLyrics('Un\nDeux')), mark(lines));
});

test('langue des paroles', () => {
  assert.equal(guessLanguage('La neige tombe sur le fleuve et je ne dors pas'), 'fr');
  assert.equal(guessLanguage('The snow falls on the river and I am not asleep'), 'en');
  assert.equal(guessLanguage('赤い花の唄'), 'ja');
  assert.equal(guessLanguage('Тёмная ночь, только пули свистят по степи'), 'ru');
  assert.equal(guessLanguage('Ich bin nicht allein in der Nacht'), 'de');
});

test('traduction : paquets, refrains, lignes en face', async () => {
  const lines = readLyrics(`[Verse]\n${Array.from({ length: 30 }, (_, i) => `line number ${i} of the song`).join('\n')}\n\nline number 0 of the song`);
  const asked = [];
  const pairs = await translateOnline(toTranslate(lines), 'en', 'fr', async (url) => {
    const q = new URL(url).searchParams.get('q');
    asked.push(q);
    // Un paquet revient mal découpé : il doit être redemandé ligne par ligne.
    const text = asked.length === 2 ? 'tout collé' : q.split('\n').map((x) => `FR ${x}`).join('\n');
    return Response.json({ responseStatus: 200, responseData: { translatedText: text } });
  });
  assert.ok(asked.every((q) => new TextEncoder().encode(q).length <= 480));
  const rows = align(lines, pairs).split('\n');
  assert.equal(rows.length, lines.length);
  assert.equal(rows[0], '');
  assert.equal(rows[1], 'FR line number 0 of the song');
  assert.equal(rows.at(-1), rows[1]);
  await assert.rejects(translateOnline(['x'], 'en', 'fr', async () => Response.json({ responseStatus: 429, quotaFinished: true })), /quota/);
});

test('durées et recherche', () => {
  assert.equal(clock(65.9), '1:05');
  assert.equal(clock(3661), '1:01:01');
  assert.equal(clock(NaN), '0:00');
  assert.equal(length(5400), '1 h 30');
  assert.equal(plain('Été'), 'ete');
});

test('romaji : kana, petits signes, particules', () => {
  assert.equal(toRomaji('しゃしん'), 'shashin');
  assert.equal(toRomaji('マッチ'), 'matchi');
  assert.equal(toRomaji('ちょっと'), 'chotto');
  assert.equal(toRomaji('パーティー'), 'paatii');
  assert.equal(toRomaji('しんや'), 'shin’ya');
  const t = (surface_form, reading, pos, pos_detail_1 = '*') => ({ surface_form, reading, pronunciation: reading, pos, pos_detail_1 });
  assert.equal(readTokens([t('君', 'キミ', '名詞'), t('は', 'ハ', '助詞', '係助詞'), t('待っ', 'マッ', '動詞', '自立'), t('て', 'テ', '助詞', '接続助詞'), t('い', 'イ', '動詞', '非自立'), t('た', 'タ', '助動詞'), t('。', '。', '記号')]), 'kimi wa matteita.');
  assert.equal(readTokens([t('一', 'イチ', '名詞'), t('人', 'ニン', '名詞', '接尾')]), 'hitori');
});

test('mouvement : le grave fait bouger les graves, le silence rien', () => {
  const rate = 16000;
  const beat = Float32Array.from({ length: rate * 4 }, (_, i) => (i % rate < rate / 4 ? Math.sin((2 * Math.PI * 60 * i) / rate) : 0));
  const m = motionOf(beat, rate);
  assert.equal(m.length, 2 + BANDS * FPS * 4);
  const at = (sec, b) => m[2 + Math.round(sec * FPS) * BANDS + b];
  assert.ok(at(1.1, 0) > 200, `coup : ${at(1.1, 0)}`);
  assert.ok(at(1.7, 0) < 40, `creux : ${at(1.7, 0)}`);
  assert.ok(motionOf(new Float32Array(rate), rate).slice(2).every((x) => x === 0));
});

test('visiteur : les chansons des autres passent par YouTube, sans fichier ni paroles', () => {
  const base = { id: 'a', title: 'T', published: true, source: 'file', audio_path: 'audio/x.mp3', cover_path: 'covers/x.jpg', lyrics: 'secret', translations: { en: {} }, romaji: {}, tags: [] };
  assert.equal(isPublic({ ...base, kind: 'loved' }), false);
  const loved = { ...base, kind: 'loved', youtube_id: ID };
  assert.equal(isPublic(loved), true);
  assert.equal(isOpen(loved), false);
  const [seen] = showcase({ tracks: [loved], playlists: [] }).tracks;
  assert.equal(JSON.stringify(seen).includes('secret'), false);
  assert.deepEqual([seen.source, seen.audio_path, seen.cover_path], ['youtube', null, null]);
  assert.equal(isOpen({ ...loved, free: true }), true);
  assert.equal(isOpen(base), true); // publié avant les deux salles : une chanson de Keogo
  assert.equal(isOpen({ ...base, published: false }), false);
});
