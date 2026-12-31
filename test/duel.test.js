import test from 'node:test';
import assert from 'node:assert/strict';
import { slopeAngle } from '../src/slope.js';
import { PERSONAS } from '../src/persona.js';
import { COAST_S, FOLLOW_GAP, canCatch, createDuel, dragOf, effortCost, isMilestone, parseWins, rivalSkill, spinCost, passSpeed, passingZ } from '../src/duel.js';

const easy = { stance: 'seated', cadence: 80 };
const fast = { stance: 'seated', cadence: 130 };
const attack = { stance: 'attack', cadence: 170 };
const DT = 1 / 60;
/** done になるまで（最長 limit 秒）進め、かかった秒数を返す */
const until = (duel, me, done, limit = 60) => {
  let t = 0;
  while (t < limit && !done(duel)) { duel.step(DT, me); t += DT; }
  return t;
};
const run = (duel, me, seconds) => { until(duel, me, () => false, seconds); return duel.place; };
// 相手が下がって休む動きは、専用のテストでだけ見る
const settled = () => { const duel = createDuel({ x: 0, restAt: 0 }); run(duel, easy, 8); return duel; };

test('食いつくと後ろに付き、休んでいる間は離されない', () => {
  const duel = settled();
  assert.ok(Math.abs(duel.x - FOLLOW_GAP) < 60);
  assert.equal(run(duel, easy, 30), 'behind');
});

test('追い抜きは、じわじわ進む。速く回すほど早い', () => {
  const pass = (me) => until(settled(), me, ({ x }) => x < -1700);
  const [slow, quick] = [pass(fast), pass({ stance: 'seated', cadence: 200 })];
  assert.ok(slow > 6 && slow < 11, `${slow}`);
  assert.ok(quick > 3.5 && quick < slow, `${quick}`);
  assert.ok(passSpeed(attack) > passSpeed({ ...attack, stance: 'seated' }));
});

test('緩めると少しずつ離れ、離れきる前に回し直せば追いつける', () => {
  const eased = (cadence) => {
    const duel = settled();
    return { time: until(duel, { ...easy, cadence }, ({ place }) => place === 'dropped', 20), duel };
  };
  const [slow, slower, stopped] = [70, 60, 0].map(eased);
  [slow, slower, stopped].forEach(({ duel }) => assert.equal(duel.place, 'dropped'));
  assert.ok(slow.time > 5 && slower.time > 3 && stopped.time > 0.7, `${slow.time} ${slower.time} ${stopped.time}`);
  assert.ok(slow.time > slower.time && slower.time > stopped.time);

  const duel = settled();
  run(duel, { ...easy, cadence: 70 }, 4);
  assert.equal(duel.place, 'behind');
  assert.ok(duel.x > FOLLOW_GAP + 300);
  run(duel, { ...easy, cadence: 80 }, 4);
  assert.ok(Math.abs(duel.x - FOLLOW_GAP) < 50);
});

test('足を止めるほど相手は速く逃げ、40rpm以上では今までどおりゆっくり離れる', () => {
  const escape = (cadence) => {
    const duel = settled();
    const time = until(duel, { ...easy, cadence }, ({ place }) => place === 'dropped', 20);
    return { time, velocity: duel.velocity };
  };
  const [stopped, ten, thirty, forty] = [0, 10, 30, 40].map(escape);
  assert.ok(stopped.velocity > ten.velocity && ten.velocity > thirty.velocity, `${stopped.velocity} ${ten.velocity} ${thirty.velocity}`);
  assert.ok(stopped.time < 1.5 && ten.time < 1.5, `${stopped.time} ${ten.time}`);
  assert.ok(forty.velocity <= 700);

  // 自分が前にいても、足を止めれば一気に抜かれる
  const ahead = createDuel({ x: -1950, restAt: 0 });
  const time = until(ahead, { ...easy, cadence: 0 }, ({ place }) => place === 'dropped', 20);
  assert.ok(time < 4, `${time}`);
});

test('前で緩めても、抜かれる途中では負けにならない', () => {
  const duel = createDuel({ x: -1950, restAt: 0 });
  until(duel, { ...easy, cadence: 70 }, ({ x }) => x >= 1750, 10);
  assert.equal(duel.place, 'behind');
});

test('体力の減りは緩やかで、後ろで休むとすぐ戻る', () => {
  for (let cadence = 120; cadence <= 160; cadence += 10) {
    for (const stance of ['seated', 'attack']) assert.ok(1 / (effortCost({ stance, cadence }) + spinCost({ cadence })) >= 8, `${stance} ${cadence}`);
  }
  const duel = settled();
  run(duel, attack, 7);
  const used = 1 - duel.stamina.me;
  assert.ok(used > 0.2);
  const back = until(duel, easy, ({ stamina }) => stamina.me >= 0.99);
  assert.ok(back < 14, `${back}`);
});

test('後ろで休んでから仕掛けると勝て、いきなり全開では体力が足りない', () => {
  for (const rivalStamina of [0.7, 0.85, 1]) {
    const rested = createDuel({ rivalStamina, restAt: 0 });
    run(rested, easy, 20);
    until(rested, attack, ({ place }) => place === 'won', 25);
    assert.equal(rested.place, 'won', `${rivalStamina}`);
    assert.ok(rested.x <= -1700, `${rested.x}`); // 抜き切ってから決着する
  }
  for (const rivalStamina of [0.85, 1]) {
    const rash = createDuel({ rivalStamina });
    until(rash, attack, ({ place, isCoasting }) => place === 'won' || isCoasting);
    assert.equal(rash.isCoasting, true, `${rivalStamina}`);
  }
});

test('ただ速く回すだけでは、相手は後ろで休めるのでちぎれない', () => {
  const duel = settled();
  until(duel, { stance: 'seated', cadence: 120 }, ({ isCoasting }) => isCoasting);
  assert.ok(duel.stamina.rival > 0.3);
});

test('自分の体力が尽きると惰性で走り、その後休めば立て直せる', () => {
  const duel = settled();
  until(duel, fast, ({ isCoasting }) => isCoasting);
  const time = until(duel, { ...easy, cadence: 0 }, ({ isCoasting }) => !isCoasting);
  assert.ok(Math.abs(time - COAST_S) < 0.1, `${time}`);
  assert.equal(run(duel, easy, 12), 'behind'); // 足を止めている間は、離されたことにならない
  assert.ok(duel.stamina.me > 0.9);
});

test('休まずに仕掛け直すと、置いていかれる', () => {
  const duel = settled();
  until(duel, attack, ({ place }) => place === 'won' || place === 'dropped', 90);
  const again = createDuel({ rivalStamina: 1 });
  until(again, attack, ({ place }) => place === 'won' || place === 'dropped', 90);
  assert.equal(again.place, 'dropped');
});

test('相手の体力が尽きると、足を止めて下がっていく。緩めていても抜ける', () => {
  const duel = settled();
  run(duel, easy, 12);
  until(duel, attack, ({ isRivalCoasting }) => isRivalCoasting);
  const from = duel.x;
  run(duel, easy, 1.5);
  assert.ok(duel.x < from || duel.place === 'won');
});

test('並ばれる前に加速すると自分が前で始まり、緩めると抜かれる', () => {
  const duel = createDuel({ x: -1500 });
  assert.equal(run(duel, fast, 3), 'front');
  run(duel, easy, 10);
  assert.ok(duel.x > 1700);
});

test('前後に並ぶと同じ列に入り、重なる間は横へよける', () => {
  for (const x of [FOLLOW_GAP, -FOLLOW_GAP]) assert.ok(Math.abs(passingZ(x)) < 1);
  for (const x of [0, 900, -1600]) assert.ok(passingZ(x) <= -790);
  assert.ok(canCatch(500) && canCatch(-1500) && !canCatch(3000));
});

/** 相手が疲れて後ろへ下がり、回復してアタックを始めるところまで進める */
const attacked = (options) => {
  const duel = createDuel({ rivalStamina: 0.9, ...options });
  until(duel, easy, ({ isRivalAttacking }) => isRivalAttacking);
  return duel;
};

test('前を引いて疲れた相手は後ろへ下がって休み、回復するとアタックしてくる', () => {
  for (const restAt of [0.5, 0.7]) {
    const duel = createDuel({ rivalStamina: 0.9, restAt });
    const tired = until(duel, easy, ({ isRivalResting }) => isRivalResting);
    assert.ok(tired > 3 && tired < 25, `${tired}`);
    until(duel, easy, ({ x }) => x < -1700, 12);
    assert.equal(duel.place, 'front');
    const rest = until(duel, easy, ({ isRivalAttacking }) => isRivalAttacking);
    assert.ok(rest > 1.5 && rest < 8, `${rest}`);
    assert.ok(duel.x < -1700);
  }
});

test('相手のアタックは、速く漕げば食らいつけ、緩めたままだと離される', () => {
  const held = attacked();
  until(held, fast, ({ isRivalAttacking }) => !isRivalAttacking);
  assert.equal(held.place, 'behind');
  assert.ok(held.stamina.rival < 0.6); // 仕掛けた相手は疲れている
  const late = attacked();
  const time = until(late, easy, ({ place }) => place === 'dropped', 15);
  assert.equal(late.place, 'dropped');
  assert.ok(time > 4, `${time}`); // 気づいてから間に合うだけの時間がある
});

test('相手が後ろで休んでいる間に仕掛けると、ちぎれる', () => {
  const duel = createDuel({ rivalStamina: 0.9, restAt: 0.6 });
  until(duel, easy, ({ x, isRivalResting }) => isRivalResting && x < -1700);
  until(duel, attack, ({ place }) => place === 'won', 20);
  assert.equal(duel.place, 'won');
});

test('ちぎった台数を読む。保存がないときや壊れた値は0になる', () => {
  assert.equal(parseWins('3'), 3);
  for (const stored of [null, '', 'abc', '-2', '1.5', 'Infinity']) assert.equal(parseWins(stored), 0, `${stored}`);
});

test('ちぎった台数が増えるほど、相手は後ろでうまく休む', () => {
  assert.equal(rivalSkill(0), 0);
  assert.equal(rivalSkill(2), 0);
  assert.ok(rivalSkill(3) > 0 && rivalSkill(8) > rivalSkill(3));
  assert.equal(rivalSkill(1000), rivalSkill(100));
  const left = [0, 8, 100].map((wins) => {
    const duel = createDuel({ x: -1950, restAt: 0, skill: rivalSkill(wins) });
    run(duel, attack, 5);
    return duel.stamina.rival;
  });
  assert.ok(left[0] < left[1] && left[1] < left[2], `${left}`);
});

test('いちばん強い相手にも、アタックに合わせて仕掛ければ勝てる', () => {
  for (const rivalStamina of [0.7, 1]) for (const restAt of [0.5, 0.7]) {
    const duel = attacked({ rivalStamina, restAt, skill: rivalSkill(100) });
    until(duel, easy, ({ x }) => x > 1700, 8);
    run(duel, easy, 1); // 気づいて操作するまで
    until(duel, attack, ({ place }) => place === 'won' || place === 'dropped', 30);
    assert.equal(duel.place, 'won', `${rivalStamina} ${restAt}`);
  }
});

test('上体を低くすると前での減りが抑えられ、起こすと後ろで早く回復する', () => {
  const low = 25;
  const high = 65;
  const pulled = [low, 45, high].map((torsoAngle) => {
    const duel = createDuel({ x: -1950, restAt: 0 });
    run(duel, { ...fast, torsoAngle }, 5);
    return duel.stamina.me;
  });
  assert.ok(pulled[0] > pulled[1] && pulled[1] > pulled[2], `${pulled}`);
  const rested = [low, 45, high].map((torsoAngle) => {
    const duel = createDuel({ x: -1950, restAt: 0 });
    run(duel, fast, 12);
    run(duel, { ...easy, torsoAngle }, 6);
    return duel.stamina.me;
  });
  assert.ok(rested[0] < rested[1] && rested[1] < rested[2], `${rested}`);
});

test('アタック中は、座ったときの上体の角度に左右されない', () => {
  assert.equal(dragOf({ ...attack, torsoAngle: 25 }), 1);
  assert.equal(dragOf(easy), 1);
  assert.ok(dragOf({ ...easy, stance: 'standing' }) > 1);
});

test('低くしても、休まずに170rpmで回し続けるだけでは強い相手に勝てない', () => {
  const duel = createDuel({ rivalStamina: 1, restAt: 0.6, skill: rivalSkill(100) });
  until(duel, { stance: 'seated', cadence: 170, torsoAngle: 25 }, ({ place }) => place === 'won' || place === 'dropped', 90);
  assert.notEqual(duel.place, 'won');
});

test('前では90rpm、後ろでは110rpmが体力の維持。上なら減り、下なら増える', () => {
  const change = (cadence, x) => {
    const duel = createDuel({ x, restAt: 0 });
    duel.stamina.me = 0.5;
    run(duel, { stance: 'seated', cadence }, 0.4);
    return duel.stamina.me - 0.5;
  };
  for (const [x, steady] of [[-1950, 90], [1950, 110]]) {
    const cadences = [80, 90, 100, 110, 120, 150, 220];
    const changes = cadences.map((cadence) => change(cadence, x));
    cadences.forEach((cadence, i) => assert.equal(Math.sign(Math.round(changes[i] * 1e6)), Math.sign(steady - cadence), `${x} ${cadence}: ${changes[i]}`));
    changes.slice(1).forEach((value, i) => assert.ok(value < changes[i], `${x}: ${changes}`));
  }
});

test('緩めたままなら、相手が疲れていても、どの場面からでもいずれ離される', () => {
  for (const x of [-1950, 0, 1950]) for (const rivalStamina of [0.3, 0.6, 1]) for (const cadence of [0, 60, 70]) {
    const duel = createDuel({ x, rivalStamina, restAt: 0.7 });
    const time = until(duel, { ...easy, cadence }, ({ place }) => place === 'dropped', 45);
    assert.equal(duel.place, 'dropped', `${x} ${rivalStamina} ${cadence}: ${time}`);
  }
});

test('紙吹雪が派手になるのは、10台ごと', () => {
  assert.deepEqual([0, 1, 9, 10, 11, 20].filter(isMilestone), [10, 20]);
});

test('200rpm では数秒で体力が尽き、休んだ後でも押し切れない', () => {
  for (const stance of ['seated', 'attack']) {
    const me = { stance, cadence: 200 };
    const duel = settled();
    let t = 0;
    while (t < 60 && !duel.isCoasting) { duel.step(DT, me); t += DT; }
    assert.ok(t > 3 && t < 6, `${stance} ${t}`);
    assert.notEqual(duel.place, 'won');
  }
});

test('勝負中に足を止めても、短ければ付いていけ、続ければ離される', async () => {
  const { coastCadence, roadSpeed } = await import('../src/pace.js');
  const { coastSpeed } = await import('../src/head-unit.js');
  const coast = (seconds) => {
    const duel = createDuel({ x: 1950, rivalStamina: 1, restAt: 0 });
    let speed = roadSpeed(80);
    for (let t = 0; t < seconds && duel.place !== 'dropped'; t += 1 / 60) {
      speed = coastSpeed(speed, 1 / 60);
      duel.step(1 / 60, { stance: 'seated', cadence: coastCadence(speed) });
    }
    return duel.place;
  };
  assert.equal(coast(3), 'behind');
  assert.equal(coast(12), 'dropped');
});

/** 並んだところ (x = 0) まで進める */
const untilLevel = (duel, me) => { for (let t = 0; t < 30 && Math.abs(duel.x) > 30; t += 1 / 60) duel.step(1 / 60, me); };
const keep = (duel, me, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) duel.step(1 / 60, me); };
const seated = (cadence) => ({ stance: 'seated', cadence });
const attacking = (cadence) => ({ stance: 'attack', cadence });
const coasting = { stance: 'seated', cadence: 70, isCoasting: true };

test('抜かれている途中でも、アタックすればすぐに押し返せる', () => {
  const duel = createDuel({ x: -1950, rivalStamina: 0.5 });
  untilLevel(duel, seated(80));
  assert.ok(duel.velocity > 0);
  keep(duel, attacking(140), 0.8);
  assert.ok(duel.velocity < 0);
});

test('相手のアタックには回転数で競り合え、強く回すほど抜かれにくい', () => {
  const after = (cadence) => {
    const duel = createDuel({ x: -1950, rivalStamina: 0.9 });
    duel.step(1 / 60, seated(10)); // 隙を見せて、仕掛けさせる
    assert.equal(duel.isRivalAttacking, true);
    untilLevel(duel, seated(80));
    keep(duel, attacking(cadence), 2);
    return { x: duel.x, me: duel.stamina.me };
  };
  const [weak, even, strong] = [140, 180, 200].map(after);
  assert.ok(weak.x > even.x && even.x > strong.x);
  assert.ok(strong.x < 200);
  assert.ok(strong.me < weak.me);
});

test('体力が尽きて抜かれたら、すぐには押し返せず、まず後ろに付く', () => {
  const duel = createDuel({ x: -1950, rivalStamina: 1 });
  while (!duel.isCoasting) duel.step(1 / 60, attacking(200));
  while (duel.isCoasting) duel.step(1 / 60, seated(0));
  assert.ok(duel.x < 1750);
  keep(duel, attacking(140), 0.5);
  assert.equal(duel.place, 'behind');
});

test('前で足を止めると、後ろで休んでいた相手もすぐ抜きにくる。余力があれば仕掛けてくる', () => {
  for (const [rivalStamina, attacks] of [[0.9, true], [0.4, false]]) {
    const duel = createDuel({ x: -1950, rivalStamina, persona: { ...PERSONAS.follower } });
    keep(duel, seated(70), 0.5);
    assert.equal(duel.place, 'front');
    keep(duel, coasting, 1);
    assert.equal(duel.isRivalAttacking, attacks);
    assert.ok(duel.velocity > 0 && duel.x > -1950);
  }
});

test('下がってくる途中の相手は、足を止めている間だけ前へ戻る。その間は相手も休む', () => {
  const duel = createDuel({ x: 1950, rivalStamina: 0.62, restAt: 0.6 });
  while (!duel.isRivalResting) duel.step(1 / 60, seated(80));
  untilLevel(duel, seated(80));
  assert.ok(duel.velocity < 0);
  const from = duel.stamina.rival;
  keep(duel, coasting, 1.5);
  assert.ok(duel.velocity > 0);
  assert.ok(duel.stamina.rival > from);
  keep(duel, seated(80), 1.5);
  assert.ok(duel.velocity < 0);
});

test('上りで立つと、速く回さなくても前へ出られる。平地や下り、ゆっくり漕ぐときは出られない', () => {
  const standing = { stance: 'standing', cadence: 80 };
  const onClimb = { ...standing, slope: slopeAngle(3) };
  const time = until(settled(), onClimb, ({ x }) => x < -1700);
  const attackTime = until(settled(), { ...onClimb, stance: 'attack' }, ({ x }) => x < -1700);
  assert.ok(time < 12 && attackTime < time, `${time} ${attackTime}`);
  for (const me of [standing, { ...standing, slope: slopeAngle(-8) }, { ...onClimb, cadence: 50 }, { ...onClimb, stance: 'seated' }]) {
    const duel = settled();
    until(duel, me, () => false, 4);
    assert.ok(duel.place !== 'front' && duel.x > FOLLOW_GAP - 60, `${duel.x}`);
  }
});

test('上りで立つと、アタックの半分だけ体力が減る。座れば戻る', () => {
  const slope = slopeAngle(8);
  const climb = (stance) => effortCost({ stance, cadence: 80, slope });
  assert.equal(climb('standing') * 2, climb('attack'));
  assert.equal(climb('seated'), 0);
  assert.equal(effortCost({ stance: 'standing', cadence: 80 }), 0);
});

test('上りで立って前を引くと、後ろの相手は休みきれずに疲れていく。座って120rpmで回しても疲れない', () => {
  const tire = (me) => {
    const duel = createDuel({ x: -FOLLOW_GAP, rivalStamina: 0.8 });
    until(duel, { ...me, slope: slopeAngle(8) }, () => false, 10);
    return 0.8 - duel.stamina.rival;
  };
  assert.ok(tire({ stance: 'standing', cadence: 80 }) > 0.15);
  assert.ok(tire({ stance: 'seated', cadence: 120 }) < 0.05);
});
