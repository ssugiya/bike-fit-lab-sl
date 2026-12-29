import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel, rivalSkill } from '../src/duel.js';
import { PERSONAS, SPREAD, pickPersona } from '../src/persona.js';

const DT = 1 / 30;
const seat = (cadence) => ({ stance: 'seated', cadence });
const attack = (cadence) => ({ stance: 'attack', cadence });
/** いつも同じ順番で出る乱数 */
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

test('性格は5通りで、体力と戻りの早さがばらつく', () => {
  const random = seeded(1);
  const picks = Array.from({ length: 200 }, () => pickPersona(random));
  assert.deepEqual(new Set(picks.map(({ kind }) => kind)), new Set(Object.keys(PERSONAS)));
  for (const { kind, tank } of picks) assert.ok(Math.abs(tank / PERSONAS[kind].tank - 1) <= SPREAD + 1e-9);
  assert.ok(new Set(picks.map(({ tank }) => tank)).size > 100);
  assert.ok(pickPersona(() => 0.9999999).kind);
});

/** 前で疲れた自分が 70rpm に落とし、相手の後ろへ入れたか */
const slipsBehind = (persona, random) => {
  const duel = createDuel({ x: -1950, rivalStamina: 0.5, persona, random });
  for (let t = 0; t < 6; t += DT) {
    duel.step(DT, seat(70));
    if (duel.place === 'behind' && !duel.isRivalAttacking) return true;
  }
  return false;
};

test('前で70rpmに落としても、相手が前へ出てくれるとは限らない', () => {
  const share = (persona) => {
    const random = seeded(3);
    return Array.from({ length: 200 }, () => slipsBehind(persona, random)).filter(Boolean).length / 200;
  };
  assert.equal(share(PERSONAS.follower), 0);
  for (const [kind, persona] of Object.entries(PERSONAS)) assert.ok(Math.abs(share(persona) - (1 - persona.follow)) < 0.12, kind);
});

test('後ろで休み始めた相手は、70rpmに落としても追い出せない', () => {
  const duel = createDuel({ rivalStamina: 0.5, restAt: 0.6, persona: { ...PERSONAS.allrounder, follow: 0 } });
  for (let t = 0; t < 30 && !(duel.isRivalResting && duel.x < -1750); t += DT) duel.step(DT, seat(80));
  const from = duel.stamina.rival;
  for (let t = 0; t < 2; t += DT) duel.step(DT, seat(70));
  assert.equal(duel.isRivalResting, true);
  assert.ok(duel.stamina.rival > from);
});

test('後ろで70rpmに落としても、疲れた相手は前から下がれる', () => {
  const duel = createDuel({ rivalStamina: 0.9, restAt: 0.6 });
  while (duel.stamina.rival > 0.62) duel.step(DT, seat(80));
  let rested = false;
  for (let t = 0; t < 5; t += DT) { duel.step(DT, seat(70)); rested ||= duel.isRivalResting; }
  assert.equal(rested, true);
});

test('逃げる相手は、休まなくても前から何度も仕掛ける', () => {
  const surges = (persona) => {
    const duel = createDuel({ restAt: 0, persona, random: seeded(5) });
    let count = 0;
    let was = false;
    for (let t = 0; t < 30; t += DT) {
      duel.step(DT, duel.isRivalAttacking ? seat(120) : seat(80));
      if (duel.isRivalAttacking && !was) count++;
      was = duel.isRivalAttacking;
    }
    return count;
  };
  assert.ok(surges(PERSONAS.escaper) >= 2);
  assert.equal(surges(PERSONAS.allrounder), 0);
});

test('どの性格でも、いちばん強い段階で、体力が多めに出ても、勝てる戦い方がある', () => {
  // 後ろか前で休み、相手の体力が減ったら最後まで踏む。相手の仕掛けには1秒遅れて食らいつく
  const wins = (persona, { cadence, below, from }) => {
    const random = seeded(9);
    let won = 0;
    for (let i = 0; i < 12; i++) {
      const duel = createDuel({ rivalStamina: 0.7 + 0.3 * random(), restAt: 0.5 + 0.2 * random(), skill: rivalSkill(100), persona, random });
      let go = false;
      let seen = 0;
      for (let t = 0; t < 120 && !['won', 'dropped'].includes(duel.place); t += 1 / 15) {
        seen = duel.isRivalAttacking ? seen + 1 / 15 : 0;
        if (!seen || seen > 1) go ||= duel.stamina.me >= from && duel.stamina.rival < below;
        if (duel.isRivalCoasting) go = true;
        duel.step(1 / 15, duel.isCoasting ? seat(0) : go ? attack(cadence) : seen > 1 ? seat(120) : seat(80));
        if (duel.isCoasting) go = false;
      }
      won += duel.place === 'won';
    }
    return won / 12;
  };
  const plans = [120, 160].flatMap((cadence) => [0.45, 0.6].flatMap((below) => [0.6, 0.9].map((from) => ({ cadence, below, from }))));
  for (const [kind, persona] of Object.entries(PERSONAS)) {
    const strong = { ...persona, tank: persona.tank * (1 + SPREAD), recover: persona.recover * (1 + SPREAD) };
    const best = Math.max(...plans.map((plan) => wins(strong, plan)));
    assert.ok(best >= 0.6, `${kind}: ${best}`);
  }
});

test('一瞬だけ足を緩めて前へ出させ、後ろで休む手は、どの性格にも通じない', () => {
  for (const [kind, persona] of Object.entries(PERSONAS)) {
    const duel = createDuel({ x: -1950, rivalStamina: 0.85, persona, random: seeded(4) });
    duel.step(DT, seat(10));
    assert.equal(duel.isRivalAttacking, true, kind);
  }
});

test('どの性格の仕掛けも、80rpmのまま見送れば離され、追えば付いていける', () => {
  const after = (persona, cadence) => {
    const duel = createDuel({ x: -1950, rivalStamina: 0.85, persona, random: seeded(4) });
    duel.step(DT, seat(10)); // 隙を見せて、仕掛けさせる
    for (let t = 0; t < 12 && duel.isRivalAttacking && duel.place !== 'dropped'; t += DT) duel.step(DT, seat(cadence));
    return duel.place;
  };
  for (const [kind, persona] of Object.entries(PERSONAS)) {
    assert.equal(after(persona, 80), 'dropped', kind);
    assert.equal(after(persona, 130), 'behind', kind);
  }
});

test('誘いに乗った相手が、仕掛けの途中で尽きて自滅することはない', () => {
  for (const [kind, persona] of Object.entries(PERSONAS)) {
    for (let rivalStamina = 0.3; rivalStamina <= 1; rivalStamina += 0.05) {
      const duel = createDuel({ x: -1950, rivalStamina, persona, random: seeded(4) });
      duel.step(DT, seat(10));
      for (let t = 0; t < 12 && duel.place !== 'dropped'; t += DT) {
        duel.step(DT, seat(80));
        assert.equal(duel.isRivalCoasting, false, `${kind} ${rivalStamina.toFixed(2)}`);
      }
    }
  }
});
