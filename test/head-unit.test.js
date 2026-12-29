import test from 'node:test';
import assert from 'node:assert/strict';
import { RESTING_BPM, formatDistance, parseDistance, pulseScale, shownPower, steadyBpm, steadyPower, stepBpm, stepPower } from '../src/head-unit.js';

const at = (cadence, stance = 'seated') => ({ stance, cadence });
const after = (bpm, seconds, me) => {
  for (let t = 0; t < seconds; t += 1 / 60) bpm = stepBpm(bpm, 1 / 60, me);
  return bpm;
};

test('速く回すほど、立って踏むほど心拍は上がり、人の範囲に収まる', () => {
  for (const stance of ['seated', 'standing', 'attack']) {
    let last = 0;
    for (let cadence = 0; cadence <= 220; cadence += 10) {
      const bpm = steadyBpm(at(cadence, stance));
      assert.ok(bpm >= last && bpm >= RESTING_BPM && bpm <= 192, `${stance} ${cadence}: ${bpm}`);
      last = bpm;
    }
  }
  assert.ok(steadyBpm(at(100, 'attack')) > steadyBpm(at(100, 'standing')));
  assert.ok(steadyBpm({ ...at(90), isSheltered: true }) < steadyBpm(at(90)));
  assert.equal(steadyBpm(at(0, 'attack')), RESTING_BPM);
});

test('仕掛けてもすぐには上がらず、緩めてからはもっとゆっくり下がる', () => {
  const [easy, hard] = [at(80), at(140, 'attack')];
  const [low, high] = [easy, hard].map(steadyBpm);
  const share = (bpm) => (bpm - low) / (high - low);
  assert.ok(share(after(low, 1, hard)) < 0.25);
  assert.ok(share(after(low, 10, hard)) > 0.75);
  assert.ok(share(after(high, 10, easy)) > 0.4);
});

test('こまの長さが違っても、同じ心拍になる', () => {
  const me = at(120);
  assert.ok(Math.abs(stepBpm(stepBpm(100, 0.05, me), 0.05, me) - stepBpm(100, 0.1, me)) < 1e-9);
});

test('拍の瞬間に大きくなり、次の拍までに戻る', () => {
  assert.ok(pulseScale(3) > 1.25 && pulseScale(3.95) < 1.01);
});

test('パワーは速く回すほど、立って踏むほど上がり、後ろや低い姿勢では下がる', () => {
  assert.equal(steadyPower(at(0)), 0);
  for (let cadence = 10; cadence <= 220; cadence += 10) assert.ok(steadyPower(at(cadence)) > steadyPower(at(cadence - 10)), `${cadence}`);
  assert.ok(steadyPower(at(100, 'attack')) > steadyPower(at(100, 'standing')));
  assert.ok(steadyPower({ ...at(90), isSheltered: true }) < steadyPower({ ...at(90), drag: 0.9 }));
  assert.ok(steadyPower({ ...at(90), drag: 0.9 }) < steadyPower(at(90)));
  assert.ok(steadyPower(at(220, 'attack')) <= 1200);
});

test('パワーは仕掛けた直後に跳ね上がり、足を止めると0になる', () => {
  const [easy, hard] = [at(80), at(140, 'attack')];
  let watts = steadyPower(easy);
  for (let i = 0; i < 60; i++) watts = stepPower(watts, 1 / 60, hard);
  assert.ok(watts > steadyPower(hard) * 0.9);
  for (let i = 0; i < 180; i++) watts = stepPower(watts, 1 / 60, at(0));
  assert.equal(shownPower(watts, 1), 0);
});

test('表示するパワーの揺れは、4%までに収まる', () => {
  for (let t = 0; t < 20; t += 0.1) assert.ok(Math.abs(shownPower(500, t) - 500) <= 20);
});

test('距離は、増えるほど小数を減らして4文字までに収める', () => {
  assert.deepEqual([0, 1.234, 12.34, 345.67, 1234.56].map(formatDistance), ['0.00', '1.23', '12.3', '345.7', '1234.6']);
});

test('端末に残した距離を読む。壊れた値は 0 とみなす', () => {
  assert.equal(parseDistance('12.345'), 12.345);
  for (const stored of [null, '', 'abc', '-2', 'NaN', 'Infinity']) assert.equal(parseDistance(stored), 0, `${stored}`);
});
