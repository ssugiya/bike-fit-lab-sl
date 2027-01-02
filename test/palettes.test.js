import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, SWATCHES, describePalette, findPalette, luminance, nextSwatch, randomColors } from '../src/palettes.js';
import { DEFAULT_COLORS, NEUTRAL_BIKES } from '../src/defaults.js';

const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const assertValid = ({ frameColorMode, colors }, label) => {
  assert.ok(['solid', 'vertical', 'horizontal', 'quad'].includes(frameColorMode), label);
  assert.deepEqual(Object.keys(colors).sort(), Object.keys(DEFAULT_COLORS).sort(), label);
  for (const [key, color] of Object.entries(colors)) assert.match(color, /^#[0-9a-f]{6}$/, `${label} ${key}`);
  assert.ok(contrast(colors.frameColor, colors.logoColor) >= 2, `${label}: ロゴがフレームに埋もれる`);
};

test('配色セットはすべての色を持ち、名前が重ならず、ロゴが読める', () => {
  assert.equal(new Set(PALETTES.map((p) => p.name)).size, PALETTES.length);
  PALETTES.forEach((p) => assertValid(p, p.name));
});

test('配色セットを選ぶと、その番号として見つかる', () => {
  PALETTES.forEach((p, i) => assert.equal(findPalette({ frameColorMode: p.frameColorMode, ...p.colors }), i, p.name));
  assert.equal(findPalette({ frameColorMode: 'solid', ...DEFAULT_COLORS, jerseyColor: '#123456' }), -1);
  assert.equal(findPalette({ frameColorMode: 'solid', ...DEFAULT_COLORS, frameColor2: '#123456' }), 0);
});

test('起動時のバイクの色は、配色セットに含まれる', () => {
  for (const { colors } of NEUTRAL_BIKES) {
    assert.ok(findPalette({ frameColorMode: 'solid', ...DEFAULT_COLORS, ...colors }) >= 0);
  }
});

test('おまかせの配色は、いつも正しい色で、ロゴが読める', () => {
  let seed = 1;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 2000; i++) assertValid(randomColors(random), `${i}回目`);
});

test('1〜3か所を手直ししても、元の配色セットが分かる', () => {
  PALETTES.forEach((p, index) => {
    const colors = { frameColorMode: p.frameColorMode, ...p.colors };
    assert.deepEqual(describePalette(colors), { index, edited: false });
    const edited = { ...colors, jerseyColor: '#123456', sockColor: '#123456', helmetColor: '#123456' };
    assert.deepEqual(describePalette(edited), { index, edited: true }, p.name);
  });
});

test('おまかせの配色は、配色セットの手直しとは表示しない', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 2000; i++) {
    const { frameColorMode, colors } = randomColors(random);
    assert.equal(describePalette({ frameColorMode, ...colors }).index, -1);
  }
});

test('色見本は矢印で一周し、見本にない色からは端に移る', () => {
  assert.equal(new Set(SWATCHES).size, SWATCHES.length);
  let color = SWATCHES[0];
  for (let i = 0; i < SWATCHES.length; i++) color = nextSwatch(color, 1);
  assert.equal(color, SWATCHES[0]);
  assert.equal(nextSwatch('#123456', 1), SWATCHES[0]);
  assert.equal(nextSwatch('#123456', -1), SWATCHES.at(-1));
});
