import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, findPalette, luminance, randomColors } from '../palettes.js';
import { DEFAULT_COLORS, NEUTRAL_BIKES } from '../defaults.js';

const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const assertValid = ({ frameColorMode, colors }, label) => {
  assert.ok(['solid', 'vertical', 'horizontal'].includes(frameColorMode), label);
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
