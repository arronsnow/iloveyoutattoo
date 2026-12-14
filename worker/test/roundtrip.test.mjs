import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkWrite } from '../src/scope.js';
import { readFile } from '../src/github.js';

const roster = readFileSync(new URL('../../data/artists.json', import.meta.url), 'utf8');

function mockContents(t, text) {
  const content = Buffer.from(text).toString('base64');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ content }));
}

test('a schedule change preserves the real roster’s UTF-8 text', async t => {
  mockContents(t, roster);
  const artists = JSON.parse(roster);
  const artist = artists[1];
  artist.hours = 'Tue – Fri · 12 to 6';
  const result = await checkWrite({}, { role: 'artist', artist: artist.slug }, {
    'data/artists.json': { content: JSON.stringify(artists), encoding: 'utf-8' }
  });
  assert.deepEqual(result, { ok: true });
});

test('a guest caption survives GitHub base64 decoding', async t => {
  const text = JSON.stringify({ photos: [{ caption: 'Renée · May 8–9' }] });
  mockContents(t, text);
  assert.equal(await readFile({}, 'data/galleries/guests.json'), text);
});
