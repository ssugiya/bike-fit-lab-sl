import test from 'node:test';
import assert from 'node:assert/strict';
import { findSmallerSize } from '../src/crank-advice.js';
import { deriveFromHeight } from '../src/defaults.js';
import { models, simulate } from './helpers.js';

const model = models.find((m) => m.id === 'tarmac_sl8');
function stateOf(height, sizeKey, crank) {
  const { crankLength: stock, ...frame } = model.sizes[sizeKey];
  const crankLength = crank ?? stock;
  const derived = deriveFromHeight(height, crankLength);
  const { setup, rider } = simulate({ frame, setup: { ...derived.setup, crankLength }, rider: derived.rider });
  return { frame, setup, rider };
}

test('小さいサイズのクランクで膝が緑になるなら、一番近いサイズを勧める', () => {
  assert.deepEqual(findSmallerSize(model, '54', stateOf(1650, '54')), { sizeKey: '52', crankLength: 170 });
  assert.deepEqual(findSmallerSize(model, '54', stateOf(1620, '54')), { sizeKey: '49', crankLength: 165 });
});

test('サイズを下げても緑にならないとき、下げられないときは勧めない', () => {
  assert.equal(findSmallerSize(model, '54', stateOf(1550, '54')), null);
  assert.equal(findSmallerSize(model, '54', stateOf(1600, '54')), null); // サドルも上げないと緑にならない
  assert.equal(findSmallerSize(model, '44', stateOf(1600, '44', 175)), null);
  assert.equal(findSmallerSize(model, 'custom', stateOf(1650, '54')), null);
  assert.equal(findSmallerSize(undefined, '54', stateOf(1650, '54')), null);
});

test('クランク長が公表されていないサイズは勧めない', () => {
  const sizes = Object.fromEntries(Object.entries(model.sizes).map(([key, { crankLength, ...rest }]) => [key, rest]));
  assert.equal(findSmallerSize({ ...model, sizes }, '54', stateOf(1650, '54')), null);
});
