import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RIDER, deriveFromHeight } from '../defaults.js';

test('初期体型は、身長1780mmからの自動計算と一致する', () => {
  for (const [key, value] of Object.entries(deriveFromHeight(1780).rider)) {
    assert.equal(DEFAULT_RIDER[key], value, key);
  }
});

test('腕長は上腕と前腕の合計と一致する', () => {
  for (let height = 1500; height <= 1950; height += 5) {
    const { rider } = deriveFromHeight(height);
    assert.equal(rider.armLength, rider.upperArmLength + rider.forearmLength, `${height}mm`);
  }
});
