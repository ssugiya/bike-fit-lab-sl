import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { FOLDERS, findTracks, playableScene } from '../src/bgm-files.js';
import { SONGS } from '../src/bgm.js';

test('すべての層に置き場所があり、フォルダーが実際にある', () => {
  const parts = [...Object.values(SONGS).flatMap(({ parts: each }) => Object.keys(each)), 'fill'];
  assert.deepEqual(Object.keys(FOLDERS).sort(), parts.sort());
  for (const folder of Object.values(FOLDERS)) assert.ok(existsSync(new URL(`../${folder}`, import.meta.url)), folder);
});

test('01 から続いている MP3 だけを見つける', async () => {
  const placed = new Set(['bgm/cruise/drums/01.mp3', 'bgm/cruise/drums/02.mp3', 'bgm/cruise/drums/04.mp3', 'bgm/battle/01.mp3']);
  const tracks = await findTracks({ exists: async (file) => placed.has(file) });
  assert.deepEqual(tracks.map(({ part, name }) => `${part} ${name}`), ['drums 01.mp3', 'drums 02.mp3', 'battle 01.mp3']);
  assert.deepEqual(await findTracks({ exists: async () => false }), []);
});

test('曲がない場面は、ある曲で代えるか、鳴らさない', () => {
  const [cruise, battle] = [{ part: 'chords' }, { part: 'battle' }];
  assert.equal(playableScene('battle', [cruise, battle]), 'battle');
  assert.equal(playableScene('battle', [cruise]), 'ride');
  assert.equal(playableScene('garage', [cruise]), 'garage');
  assert.equal(playableScene('ride', [battle]), null);
  assert.equal(playableScene('battle', [battle]), 'battle');
  assert.equal(playableScene('garage', []), null);
});
