import test from 'node:test';
import assert from 'node:assert/strict';
import { RESTING_BPM, coastSpeed, formatDistance, formatSlope, parseDistance, pulseScale, shownPower, steadyBpm, steadyPower, steadySpeed, stepBpm, stepPower, stepSpeed } from '../src/head-unit.js';
import { slopeAngle } from '../src/slope.js';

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
  assert.deepEqual([0, 1.234, 12.34, 345.67, 999.94, 999.96, 1234.56].map(formatDistance), ['0.00', '1.23', '12.3', '345.7', '999.9', '1000', '1235']);
});

test('端末に残した距離を読む。壊れた値は 0 とみなす', () => {
  assert.equal(parseDistance('12.345'), 12.345);
  for (const stored of [null, '', 'abc', '-2', 'NaN', 'Infinity']) assert.equal(parseDistance(stored), 0, `${stored}`);
});

const kmh = (me) => steadySpeed(me) * 3.6;

test('速さは80rpmで時速33km。踏むほど伸びるが、全開でも65kmは超えない', () => {
  assert.ok(Math.abs(kmh(at(80)) - 33) < 1e-9);
  assert.equal(kmh(at(0)), 0);
  for (let cadence = 10; cadence <= 220; cadence += 10) assert.ok(kmh(at(cadence)) > kmh(at(cadence - 10)), `${cadence}`);
  assert.ok(kmh(at(120, 'attack')) > kmh(at(120, 'standing')) && kmh(at(120, 'standing')) > kmh(at(120)));
  assert.equal(Math.round(kmh(at(80, 'attack'))), 45);
  for (let cadence = 10; cadence <= 220; cadence += 10) assert.ok(kmh(at(cadence, 'attack')) > kmh(at(cadence - 10, 'attack')), `${cadence}`);
  assert.ok(kmh(at(220, 'attack')) < 65);
});

test('低く伏せると速くなり、相手の後ろではパワーが下がっても速さは落ちない', () => {
  assert.ok(kmh({ ...at(80), drag: 0.9 }) > 33.5);
  const sheltered = { ...at(80), isSheltered: true };
  assert.ok(steadyPower(sheltered) < steadyPower(at(80)));
  assert.equal(kmh(sheltered), kmh(at(80)));
});

test('速さは少し遅れて伸び、緩めるともっとゆっくり落ちる', () => {
  const [easy, hard] = [at(80), at(140, 'attack')];
  const [low, high] = [easy, hard].map(steadySpeed);
  const share = (speed) => (speed - low) / (high - low);
  assert.ok(share(stepSpeed(low, 0.3, hard)) < 0.3);
  assert.ok(share(stepSpeed(low, 3, hard)) > 0.8);
  assert.ok(share(stepSpeed(high, 1.5, easy)) > 0.5);
});

test('斜度は整数の%で、下りには負の符号を付ける', () => {
  assert.equal(formatSlope(Math.atan(0.074)), '7%');
  assert.equal(formatSlope(Math.atan(-0.15)), '-15%');
  assert.equal(formatSlope(Math.atan(-0.002)), '0%');
});

const kmhOn = (percent, me = {}) => steadySpeed({ stance: 'seated', cadence: 80, slope: slopeAngle(percent), ...me }) * 3.6;

test('同じ漕ぎ方でも、上りは急なほど遅く、下りは急なほど速い', () => {
  const speeds = [-15, -10, -5, 0, 5, 10, 15].map((percent) => kmhOn(percent));
  assert.ok(speeds.every((v, i) => i === 0 || v < speeds[i - 1]));
  assert.ok(Math.abs(kmhOn(0) - 33) < 1e-9);
  assert.ok(kmhOn(15) > 9 && kmhOn(-15) < 65, `${speeds}`);
});

test('坂の速さは、使うパワーと釣り合う', () => {
  for (const percent of [-15, -3, 3, 15]) for (const cadence of [1, 40, 80, 220]) for (const stance of ['seated', 'attack']) {
    const v = kmhOn(percent, { stance, cadence }) / 3.6;
    const air = 180 * (v / (33 / 3.6)) ** 3;
    const climb = 80 * 9.8 * 0.4 * Math.sin(slopeAngle(percent)) * v;
    assert.ok(v > 0 && Math.abs(air + climb - steadyPower({ stance, cadence })) < 0.01, `${percent} ${cadence} ${stance}`);
  }
});

test('風の強さは、下りほど速さに効き、上りではあまり効かない', () => {
  const gain = (percent) => kmhOn(percent, { drag: 0.9 }) / kmhOn(percent);
  assert.ok(gain(-10) > gain(0) && gain(0) > gain(10));
});

test('足を止めると、上りでは早く止まり、下りでは転がり続ける', () => {
  const after = (percent, seconds, from = 33 / 3.6) => {
    let speed = from;
    for (let t = 0; t < seconds; t += 0.02) speed = coastSpeed(speed, 0.02, 1, slopeAngle(percent));
    return speed * 3.6;
  };
  assert.ok(after(10, 15) === 0 && after(0, 15) > 0);
  assert.ok(after(-5, 120) > 20 && after(-15, 120) > 40);
  assert.ok(Math.abs(after(-15, 300) - after(-15, 200)) < 0.1);
  assert.ok(after(-5, 120) < kmhOn(-5));
});

test('立って漕ぐ力は、上りが急なほど増える。平地と下りでは変わらない', () => {
  const gain = (percent) => {
    const me = { cadence: 80, slope: slopeAngle(percent) };
    return steadyPower({ ...me, stance: 'standing' }) / steadyPower({ ...me, stance: 'seated' });
  };
  assert.ok(Math.abs(gain(0) - 1.1) < 1e-9 && Math.abs(gain(-10) - 1.1) < 1e-9);
  assert.ok(gain(5) > gain(0) && gain(10) > gain(5) && Math.abs(gain(15) - 1.3) < 1e-9);
  const climb = (stance) => kmhOn(10, { stance, drag: stance === 'standing' ? 1.075 : 1 });
  assert.ok(climb('standing') > climb('seated') + 2 && climb('attack') > climb('standing') + 5);
});
