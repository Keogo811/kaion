import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTube } from '../src/features/import/links.js';
import { fromName, readTags } from '../src/features/import/tags.js';
import { relief, levels, vivid } from '../src/features/import/analyse.js';
import { parseLyrics } from '../src/features/player/lyrics.js';
import { clock, length, plain } from '../src/shared/format.js';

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

test('paroles minutées', () => {
  assert.equal(parseLyrics('Sans repère\nDu tout'), null);
  assert.deepEqual(parseLyrics('[00:10.50]Deux\n[00:01]Un\n[ar:X]'), [{ at: 1, words: 'Un' }, { at: 10.5, words: 'Deux' }]);
});

test('durées et recherche', () => {
  assert.equal(clock(65.9), '1:05');
  assert.equal(clock(3661), '1:01:01');
  assert.equal(clock(NaN), '0:00');
  assert.equal(length(5400), '1 h 30');
  assert.equal(plain('Été'), 'ete');
});
