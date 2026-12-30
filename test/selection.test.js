import test from 'node:test';
import assert from 'node:assert/strict';
import { models } from './helpers.js';
import { readFileSync } from 'node:fs';
import { PHONE_RANGES, orderedSizeKeys, nearestSizeKey, neighborSizeKey, stepLean, stepValue, shiftValue, lerpPose, WHEELS, nextWheel, wheelIndex } from '../src/selection.js';

const tarmac = models.find((m) => m.id === 'tarmac_sl8');

test('どのモデルも、矢印を押し続けると全サイズを小さい順に通る', () => {
  for (const model of models) {
    const keys = orderedSizeKeys(model);
    const visited = [keys[0]];
    for (let i = 1; i < keys.length; i++) visited.push(neighborSizeKey(model, visited.at(-1), 1));
    assert.deepEqual([...visited].sort(), Object.keys(model.sizes).sort(), model.id);
    const stacks = visited.map((key) => model.sizes[key].stack);
    assert.deepEqual(stacks, [...stacks].sort((a, b) => a - b), model.id);
  }
});

test('サイズの両端ではとどまる', () => {
  assert.equal(neighborSizeKey(tarmac, '44', -1), '44');
  assert.equal(neighborSizeKey(tarmac, '61', 1), '61');
});

test('カスタムからは一番近いサイズに移る', () => {
  assert.equal(neighborSizeKey(tarmac, 'custom', 1, { stack: 546, reach: 385 }), '54');
});

test('自分自身の寸法に一番近いサイズは、同じ寸法のサイズになる', () => {
  for (const model of models) {
    for (const geometry of Object.values(model.sizes)) {
      const { stack, reach } = model.sizes[nearestSizeKey(model, geometry)];
      assert.deepEqual([stack, reach], [geometry.stack, geometry.reach], model.id);
    }
  }
});

test('身長は1cm単位にそろい、範囲を越えない', () => {
  const range = { step: 10, min: 1500, max: 1950 };
  assert.equal(stepValue(1780, 1, range), 1790);
  assert.equal(stepValue(1785, 1, range), 1790);
  assert.equal(stepValue(1785, -1, range), 1780);
  assert.equal(stepValue(1950, 1, range), 1950);
  assert.equal(stepValue(1500, -1, range), 1500);
});

test('姿の補間は数値だけを混ぜ、文字列は行き先に合わせる', () => {
  const from = { setup: { stemLength: 100, gripMode: 'hoods' } };
  const to = { setup: { stemLength: 120, gripMode: 'drops' } };
  assert.deepEqual(lerpPose(from, to, 0.5), { setup: { stemLength: 110, gripMode: 'drops' } });
  assert.deepEqual(lerpPose(from, to, 1), to);
});

test('半端な値でも同じ幅だけ動き、範囲を越えない', () => {
  const range = { step: 5, min: 560, max: 880 };
  assert.equal(shiftValue(716.3, -1, range), 711.3);
  assert.equal(shiftValue(716.3, 1, range), 721.3);
  assert.equal(shiftValue(562, -1, range), 560);
});

test('ホイールは浅い順に進み、最後は後輪ディスクで止まる', () => {
  let current = WHEELS[0];
  assert.equal(nextWheel(current, -1), null);
  for (let i = 0; i < WHEELS.length; i++) {
    assert.equal(wheelIndex(current), i);
    const next = nextWheel(current, 1);
    if (i === WHEELS.length - 1) assert.equal(next, null);
    else {
      assert.deepEqual(nextWheel(next, -1), current);
      current = next;
    }
  }
  assert.equal(current.rearDisc, 1);
});

test('段階にない深さからは、向きに沿って一番近い段階へ移る', () => {
  assert.equal(nextWheel({ rimHeight: 45, rearDisc: 0 }, 1).rimHeight, 50);
  assert.equal(nextWheel({ rimHeight: 45, rearDisc: 0 }, -1).rimHeight, 35);
  assert.equal(wheelIndex({ rimHeight: 45, rearDisc: 0 }), -1);
  assert.equal(wheelIndex({ rimHeight: 60, rearDisc: 1 }), WHEELS.length - 1); // 前輪の深さを変えてもディスクのまま
});

test('前傾角は、ハンドルに合わせた角度に届くと自動に戻る', () => {
  const range = { step: 1, min: 20, max: 65 };
  const auto = { angle: 45.3, isAuto: true, autoAngle: 45.3 };
  assert.deepEqual(stepLean(auto, 1, range), { angle: 46, isAuto: false });
  assert.deepEqual(stepLean(auto, -1, range), { angle: 45, isAuto: false });
  assert.deepEqual(stepLean({ angle: 46, isAuto: false, autoAngle: 45.3 }, -1, range), { angle: 45.3, isAuto: true });
  assert.deepEqual(stepLean({ angle: 45, isAuto: false, autoAngle: 45.3 }, 1, range), { angle: 45.3, isAuto: true });
  assert.deepEqual(stepLean({ angle: 44, isAuto: false, autoAngle: 45 }, 1, range), { angle: 45, isAuto: true });
  assert.deepEqual(stepLean({ angle: 46, isAuto: false, autoAngle: 45.3 }, 1, range), { angle: 47, isAuto: false });
  assert.deepEqual(stepLean({ angle: 20, isAuto: false, autoAngle: 45.3 }, -1, range), { angle: 20, isAuto: false });
});

test('範囲の外の値は勝手に戻さず、範囲へ近づく向きにだけ動く', () => {
  const range = { step: 5, min: 0, max: 50 };
  assert.equal(stepValue(130, 1, range), 130);
  assert.equal(stepValue(130, -1, range), 125);
  assert.equal(stepValue(-20, -1, range), -20);
  assert.equal(stepValue(-20, 1, range), -15);
  assert.equal(shiftValue(131.5, 1, range), 131.5);
  assert.equal(shiftValue(131.5, -1, range), 126.5);
  assert.deepEqual(stepLean({ angle: 78, isAuto: false, autoAngle: 80 }, 1, { step: 1, min: 20, max: 65 }), { angle: 78, isAuto: false });
});

test('詳細設定は、スマホの操作部より細かく、同じか広い範囲で動かせる', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [key, range] of Object.entries(PHONE_RANGES)) {
    const [, min, max, step] = html.match(new RegExp(`id="inp-${key}" min="(.*?)" max="(.*?)" step="(.*?)"`)).map(Number);
    assert.ok(min <= range.min && max >= range.max && step <= range.step, key);
  }
});
