import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RIDER, DEFAULT_SETUP, NEUTRAL_BIKES, deriveFromHeight, pickNeutralBike } from '../src/defaults.js';

test('初期体型とサドル高は、身長1780mmからの自動計算と一致する', () => {
  const { rider, setup } = deriveFromHeight(1780, DEFAULT_SETUP.crankLength);
  for (const [key, value] of Object.entries(rider)) assert.equal(DEFAULT_RIDER[key], value, key);
  assert.equal(DEFAULT_SETUP.saddleHeight, setup.saddleHeight);
});

test('腕長は上腕と前腕の合計と一致する', () => {
  for (let height = 1500; height <= 1950; height += 5) {
    const { rider } = deriveFromHeight(height, 170);
    assert.equal(rider.armLength, rider.upperArmLength + rider.forearmLength, `${height}mm`);
  }
});

test('身長を変えてもクランク長は変わらず、サドル高はクランク長に応じて決まる', () => {
  const short = deriveFromHeight(1550, 165);
  assert.equal('crankLength' in short.setup, false);
  assert.equal(deriveFromHeight(1550, 160).setup.saddleHeight, short.setup.saddleHeight + 5);
});

test('肩幅は身長に合わせて変わり、初期値の身長では初期値と同じになる', () => {
  assert.equal(deriveFromHeight(DEFAULT_RIDER.height, 170).rider.shoulderWidth, DEFAULT_RIDER.shoulderWidth);
  assert.equal(deriveFromHeight(1500, 170).rider.shoulderWidth, 337);
  assert.equal(deriveFromHeight(1900, 170).rider.shoulderWidth, 427);
});

test('体型で変わるのは肩幅だけで、モデルBの方が狭い', () => {
  for (const height of [1500, 1650, 1780, 1950]) {
    const [a, b] = [0, 1].map((body) => deriveFromHeight(height, 170, body));
    assert.ok(b.rider.shoulderWidth < a.rider.shoulderWidth);
    assert.deepEqual({ ...b.rider, shoulderWidth: 0 }, { ...a.rider, shoulderWidth: 0 });
    assert.deepEqual(b.setup, a.setup);
  }
});

test('新しい1台は、いま出ているモデルとは別のバイクになる', () => {
  for (const { modelId } of NEUTRAL_BIKES) {
    for (const random of [0, 0.5, 0.999]) assert.notEqual(pickNeutralBike(() => random, modelId).modelId, modelId);
  }
  assert.ok(pickNeutralBike(() => 0.999, 'tarmac_sl8'));
});
