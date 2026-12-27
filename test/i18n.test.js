import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFeet } from '../i18n.js';

test('身長をフィートとインチにする。12インチは繰り上げる', () => {
  assert.equal(formatFeet(1500), '4′11″');
  assert.equal(formatFeet(1780), '5′10″');
  assert.equal(formatFeet(1800), '5′11″');
  assert.equal(formatFeet(1820), '6′0″'); // 71.65インチ。5′12″ にしない
  assert.equal(formatFeet(1950), '6′5″');
});
