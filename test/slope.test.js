import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PERCENT, createTerrain, fixedSlope, slopeAngle } from '../src/slope.js';

const percentOf = (terrain) => Math.tan(terrain.angle) * 100;

/** 長く走ったときの、1m ごとの勾配 */
function ride(meters) {
  let seed = 7;
  const terrain = createTerrain({ random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
  return Array.from({ length: meters }, () => { terrain.advance(1); return percentOf(terrain); });
}

test('平地で始まり、上り・下り・平地のどれにもなる', () => {
  const road = ride(30000);
  assert.ok(road.slice(0, 75).every((p) => p === 0));
  assert.ok(road.some((p) => p > 3) && road.some((p) => p < -3));
  assert.ok(road.slice(1000).some((p, i, rest) => p === 0 && rest[i + 50] === 0));
});

test('坂は3〜15%で、滑らかに変わる', () => {
  const road = ride(30000);
  const held = road.filter((p, i) => i > 0 && Math.abs(p - road[i - 1]) < 1e-9 && Math.abs(p) > 1e-9);
  assert.ok(held.length > 5000 && held.every((p) => Math.abs(p) > 2.999 && Math.abs(p) < MAX_PERCENT + 0.001));
  assert.ok(road.every((p, i) => i === 0 || Math.abs(p - road[i - 1]) < 0.5));
});

test('走り直すと平地に戻る', () => {
  const terrain = createTerrain({ random: () => 0.9 });
  for (let i = 0; i < 200; i++) terrain.advance(1);
  assert.notEqual(terrain.angle, 0);
  terrain.reset();
  assert.equal(terrain.angle, 0);
});

test('URL で勾配を固定できる', () => {
  assert.equal(fixedSlope('?slope=-5'), -5);
  assert.equal(fixedSlope('?slope=0'), 0);
  assert.equal(fixedSlope('?slope='), null);
  assert.equal(fixedSlope('?m=a'), null);
  const terrain = createTerrain({ fixed: 40 });
  terrain.advance(1000);
  assert.equal(terrain.angle, slopeAngle(MAX_PERCENT));
});
