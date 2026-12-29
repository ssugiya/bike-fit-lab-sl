import test from 'node:test';
import assert from 'node:assert/strict';
import { fadeSway, shoulderSway } from '../src/sway.js';

test('肩は1回転に1往復し、踏み込む側へ寄る。上下は1回転に2往復する', () => {
  const [rightDown, leftDown] = [shoulderSway(0), shoulderSway(Math.PI)]; // ペダルが真ん前と真後ろ
  assert.ok(rightDown.lateral > 0);
  assert.ok(Math.abs(rightDown.lateral + leftDown.lateral) < 1e-9);
  assert.ok(Math.abs(rightDown.bob - leftDown.bob) < 1e-9);
  assert.ok(shoulderSway(Math.PI / 2).bob < 0);
});

test('揺れは少しずつ強まり、止めると0に戻って行き過ぎない', () => {
  const half = fadeSway(0, true, 200);
  assert.ok(half > 0 && half < 1);
  assert.equal(fadeSway(half, true, 1000), 1);
  assert.equal(fadeSway(half, false, 1000), 0);
});
