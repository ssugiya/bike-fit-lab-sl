import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_KEYS, findSlot, freeSlot, isSameSetup, nextSlot } from '../garage.js';

const bike = (height, extra = {}) => ({
  frameColor: '#ffffff', frameSize: '54', rider: { height, crankAngle: 0 }, setup: { stemLength: 100 }, ...extra,
});

test('漕いだ位置や画像が違っても、同じ設定と見分ける', () => {
  const saved = bike(1780, { label: 'M1', thumb: 'data:' });
  assert.ok(isSameSetup(saved, bike(1780, { rider: { height: 1780, crankAngle: 90 } })));
  assert.ok(!isSameSetup(saved, bike(1790)));
  assert.ok(!isSameSetup(saved, bike(1780, { frameColor: '#000000' })));
});

test('項目を持たない以前の保存データも、残りが同じなら見つかる', () => {
  const { setup, ...old } = bike(1780);
  assert.equal(findSlot({ 3: old }, bike(1780)), '3');
  assert.equal(findSlot({ 3: old }, bike(1790)), null);
});

test('空きは若い番号から使い、いっぱいなら null', () => {
  assert.equal(freeSlot({}), '1');
  assert.equal(freeSlot({ 1: bike(1), 3: bike(3) }), '2');
  assert.equal(freeSlot(Object.fromEntries(SLOT_KEYS.map((k) => [k, bike(1)]))), null);
});

test('矢印は空きを飛ばして一周し、未保存の姿からは端に移る', () => {
  const slots = { 1: bike(1), 4: bike(4), 6: bike(6) };
  assert.equal(nextSlot(slots, '1', 1), '4');
  assert.equal(nextSlot(slots, '6', 1), '1');
  assert.equal(nextSlot(slots, '1', -1), '6');
  assert.equal(nextSlot(slots, null, 1), '1');
  assert.equal(nextSlot(slots, null, -1), '6');
  assert.equal(nextSlot({}, null, 1), null);
});
