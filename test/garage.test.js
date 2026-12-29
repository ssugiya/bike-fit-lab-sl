import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_KEYS, cleanName, findSlot, freeSlot, isSameSetup, moveSlot, nextSlot } from '../src/garage.js';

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

test('名前は前後の空白を除いて24文字までにし、空ならモデル名に戻す', () => {
  assert.equal(cleanName('  通勤用  '), '通勤用');
  assert.equal(cleanName('レース\n 用'), 'レース 用');
  assert.equal(cleanName('   '), null);
  assert.equal(cleanName('🚲'.repeat(30)), '🚲'.repeat(24)); // 絵文字を途中で切らない
});

test('名前を付けても、同じ設定と見分ける', () => {
  assert.equal(findSlot({ 2: bike(1780, { name: '通勤用' }) }, bike(1780)), '2');
});

test('並べ替えると空きを詰め、どの1台がどこへ移ったか分かる', () => {
  const slots = { 1: bike(1), 4: bike(4), 6: bike(6) };
  const heights = ({ slots: s }) => Object.values(s).map((b) => b.rider.height);
  const toRight = moveSlot(slots, '1', 2);
  assert.deepEqual(Object.keys(toRight.slots), ['1', '2', '3']);
  assert.deepEqual(heights(toRight), [4, 6, 1]);
  assert.deepEqual(toRight.slotOf, { 1: '3', 4: '1', 6: '2' });
  assert.deepEqual(heights(moveSlot(slots, '6', 0)), [6, 1, 4]);
  assert.deepEqual(heights(moveSlot(slots, '4', 1)), [1, 4, 6]);
  assert.deepEqual(heights(moveSlot(slots, '2', 0)), [1, 4, 6]); // ない場所を指しても失わない
  assert.deepEqual(Object.keys(slots), ['1', '4', '6']);
});
