import test from 'node:test';
import assert from 'node:assert/strict';
import { NEUTRAL_BIKES, pickNeutralBike } from '../src/defaults.js';
import { frameOf, simulate } from './helpers.js';

test('最初に表示するバイクは、どれもフレーム一覧にあり、初期の体型で判定がすべて緑になる', () => {
  for (const { modelId, size } of NEUTRAL_BIKES) {
    const { crankLength, ...frame } = frameOf(modelId, size);
    const statuses = simulate({ frame }).fit.items.map((i) => i.status);
    assert.ok(statuses.every((s) => s === 'green'), `${modelId} ${size}: ${statuses}`);
  }
});

test('最初のバイクは2台から選ばれる', () => {
  assert.equal(pickNeutralBike(() => 0), NEUTRAL_BIKES[0]);
  assert.equal(pickNeutralBike(() => 0.999), NEUTRAL_BIKES[1]);
});
