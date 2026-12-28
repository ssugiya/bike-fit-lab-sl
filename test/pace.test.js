import test from 'node:test';
import assert from 'node:assert/strict';
import { isFast, pickRival, pickRivals, pickRivalStance, relativeSpeed, roadSpeed } from '../pace.js';

const slow = { stance: 'seated', cadence: 80 };
const attack = { stance: 'attack', cadence: 80 };

test('80rpm は時速33km、0rpm は止まる', () => {
  assert.ok(Math.abs(roadSpeed(80) * 3.6 - 33) < 1e-9);
  assert.equal(roadSpeed(0), 0);
});

test('ゆっくりなら相手に抜かれ、アタックか高回転なら相手を抜く', () => {
  assert.ok(relativeSpeed(slow) > 0);
  assert.ok(relativeSpeed({ stance: 'standing', cadence: 80 }) > 0);
  assert.ok(relativeSpeed(attack) < 0);
  assert.ok(relativeSpeed({ stance: 'seated', cadence: 200 }) < 0);
  assert.equal(isFast({ stance: 'attack', cadence: 0 }), false); // 止まっていれば抜けない
});

test('すれ違う速さは、どの回転数でも見て分かる範囲に収まる', () => {
  for (const stance of ['seated', 'standing', 'attack']) {
    for (let cadence = 0; cadence <= 220; cadence += 10) {
      const speed = Math.abs(relativeSpeed({ stance, cadence }));
      assert.ok(speed >= 0.5 && speed <= 0.9, `${stance} ${cadence}rpm: ${speed}`);
    }
  }
});

test('抜いてくる相手はいつもアタック、抜く相手は3通り', () => {
  const picks = (me) => new Set([0, 0.4, 0.9].map((r) => pickRivalStance(me, () => r)));
  assert.deepEqual([...picks(slow)], ['attack']);
  assert.deepEqual([...picks(attack)], ['seated', 'standing', 'attack']);
});

test('今の1台は現れず、続けて同じ1台も避ける', () => {
  const first = () => 0;
  assert.equal(pickRival([], { current: null, last: null }, first), null);
  assert.equal(pickRival(['1'], { current: '1', last: null }, first), null);
  assert.equal(pickRival(['1', '2', '3'], { current: '1', last: '2' }, first), '3');
  assert.equal(pickRival(['1', '2'], { current: '1', last: '2' }, first), '2'); // ほかにいなければ同じ1台
});

test('2台で来るときも、今の1台と同じ1台は重ならない', () => {
  const picks = (slots, count) => pickRivals(slots, { current: '1', last: null, count }, () => 0);
  assert.deepEqual(picks(['1', '2', '3', '4'], 2), ['2', '3']);
  assert.deepEqual(picks(['1', '2', '3', '4'], 1), ['2']);
  assert.deepEqual(picks(['1', '2'], 2), ['2']); // 愛車が足りなければ1台で来る
  assert.deepEqual(picks(['1'], 2), []);
});

test('後ろの端から出たものは前の端へ回り、間隔は変わらない', async () => {
  const { loopX } = await import('../pace.js');
  assert.equal(loopX(0, 9000), 0);
  assert.equal(loopX(-9001, 9000), 8999);
  for (const distance of [0, 1234, 1e7 + 5]) {
    const xs = [0, 1, 2, 3, 4, 5].map((i) => loopX(i * 3000 - distance, 9000)).sort((a, b) => a - b);
    assert.ok(xs[0] >= -9000 && xs[5] < 9000);
    xs.slice(1).forEach((x, i) => assert.ok(Math.abs(x - xs[i] - 3000) < 1e-6));
  }
});
