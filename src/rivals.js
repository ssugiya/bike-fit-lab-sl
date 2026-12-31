// ==========================================
// 愛車の1台が、奥のレーンを走ってすれ違う。たまに2台で来て、互いにも抜き合う
// 抜かれている間に速く漕ぐと食いつき、同じ列で前後に並ぶ (duel.js)
// どちらが抜くかは、いまの自分の漕ぎ方で決まり、途中でも入れ替わる
// ==========================================
import * as THREE from 'three';
import { createRacer } from './racer.js';
import { SUN_SHADOW, createGroundShadow } from './shadow.js';
import { RIVAL_STENCIL } from './speech-label.js';
import { slopePace } from './head-unit.js';
import { createWind } from './wind.js';
import { EDGE, edgeAt, fadeAtEdge, uEdge } from './edge-fade.js';
import { canCatch, createDuel, dragOf, passingZ } from './duel.js';
import { pickPersona } from './persona.js';
import { createTalk } from './rival-talk.js';
import { RIVAL_CADENCE, isFast, pairChance, pickRivalStance, relativeSpeed } from './pace.js';

/** 自分の奥側。離すほど小さく映り、画面を横切るのに時間がかかる。2台目はさらに奥を、少し速く走る */
const LANES = [{ z: -2500, pace: 1 }, { z: -3400, pace: 1.7 }];
const START_RANGE = [2500, 5200]; // 現れる位置。狭い画面では近くから出し、映らない時間を短くする
const HALF_LENGTH = 950;    // 自転車の長さの半分
const CATCH_BEFORE = 600;   // 自分の横に並ぶより手前。狭い画面でも、抜いた後まで映る
const LABEL_FADE = 400;
const LABEL_ABOVE_HEAD = 190;
const LINE_AT = { x: 620, y: 1260 }; // ひとことを出す、ハンドルの上で顔の下。体は漕ぐたびに揺れるので、BB の真下の地面から測る (mm)
const MOUTH_FROM_HEAD = new THREE.Vector3(90, -70, 0);
const FIRST_WAIT_S = 3;
const WAIT_S = [8, 12];
const REACTION_S = 1;       // 急に速く（遅く）なったら、これ以内に次の1台を出す
const LEAVE_S = 0.3;
const DUEL_REACH = 1600;    // 勝負の間はカメラが引くので、その分だけ遠くまで映す (mm)
const DUEL_LEAVE_X = 5200;  // 勝負が終わった相手が消える位置
const FLEE_SPEED = 1;       // これより速く離れていく相手は、逃げている (m/s)
const FLEE_GAIN = 3;        // 逃げる相手が、1秒ごとに速くなる分 (m/s)
const JOIN_S = 1.2;         // 奥のレーンから同じ列へ入る時間
const RIVAL_REST_AT = [0.5, 0.7]; // 疲れて後ろへ下がる体力。読まれないよう、相手ごとに変える
const BEATEN_SPEED = 0.9;   // ちぎれた相手が下がる速さ (m/s)。足を止めているので、だんだん速く離れる
const BEATEN_GAIN = 1.1;    // 1秒ごとに速くなる分 (m/s)
const BEATEN_LEAVE_X = 11000; // 斜め前から振り返って見送れるよう、遠くまで残す
const RIVAL_STAMINA = [0.7, 1]; // 追いついてくるまでに、少し使っている
const DROPS_SHARE = 0.5;    // アタックのときに下ハンドルへ持ち替える相手の割合
const MIN_WHEEL_SPEED = 6;  // 自分が止まっていても、相手は走っている (m/s)

/** 地面の端で薄くなる材質。uFade は全体の濃さ */
const uFade = { value: 1 };
const material = fadeAtEdge(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, transparent: true, stencilWrite: true, stencilRef: RIVAL_STENCIL, stencilZPass: THREE.ReplaceStencilOp }), { uFade });

/**
 * pick(count): 次に出す相手 { saved, name } を count 台まで。いなければ空
 * skill(): 相手が後ろでうまく休む度合い (0〜1)
 * say(trigger, kind): 性格 kind の相手が、その場面で話すセリフ。なければ null
 * onWin(saved): 相手をちぎったとき。saved はその1台
 */
export function createRivals({ pick, skill, say, onWin }) {
  const group = new THREE.Group();
  const shadows = LANES.map(() => createGroundShadow({ ...SUN_SHADOW, edge: EDGE }));
  const wind = createWind();
  group.add(wind.lines);
  let rivals = [];
  let wait = FIRST_WAIT_S;
  let speed = 0;
  let wasFast = false;
  let fighting = null; // 勝負中の相手
  let speaker = null;  // 最後に勝負した相手 { rival, talk, point: ひとことを出す場所, mouth: 口元 }。見えなくなっても、言い終えるまで残す
  let reach = 0;       // DUEL_REACH をどれだけ効かせるか。0〜1

  function remove(rival) {
    rival.racer.dispose();
    group.remove(rival.racer.group, rival.shadow.mesh);
    rivals = rivals.filter((each) => each !== rival);
    if (fighting === rival) fighting = null;
  }

  function startDuel() {
    fighting = rivals.find(({ x }) => canCatch(x)) ?? null;
    if (!fighting) return;
    const persona = pickPersona();
    speaker = { rival: fighting, point: new THREE.Vector3(), mouth: new THREE.Vector3(), talk: createTalk({ persona, say: (trigger) => say(trigger, persona.kind) }) };
    fighting.duel = createDuel({ x: fighting.x, rivalStamina: THREE.MathUtils.lerp(...RIVAL_STAMINA, Math.random()), restAt: THREE.MathUtils.lerp(...RIVAL_REST_AT, Math.random()), skill: skill(), persona });
    fighting.pace = 1;
    fighting.startX = DUEL_LEAVE_X;
  }

  /** 勝負を1こま進める。終わったら、ふつうのすれ違いに戻す */
  function stepDuel(rival, dt, me) {
    const { duel } = rival;
    duel.step(dt, me);
    speaker.talk.update(dt, duel, me);
    if (duel.place === 'dropped' || duel.place === 'won') {
      rival.isBeaten = duel.place === 'won'; // 足を止めたまま、後ろへ消える
      rival.stance = rival.isBeaten ? 'seated' : 'attack';
      const leaving = duel.velocity / 1000;
      rival.fleeSpeed = leaving > FLEE_SPEED ? leaving : 0; // 逃げた勢いのまま消える
      rival.duel = null;
      fighting = null;
      if (rival.isBeaten) {
        rival.startX = BEATEN_LEAVE_X;
        rival.beatenSpeed = BEATEN_SPEED;
        onWin(rival.saved);
      }
      return;
    }
    rival.x = duel.x;
    // 前では座って引き、抜かれそうなときと、後ろで食らいつくときは立つ
    rival.stance = duel.isRivalCoasting || (duel.isRivalResting && !isFast(me)) ? 'seated'
      : duel.isRivalAttacking || duel.velocity / 1000 > FLEE_SPEED ? 'attack' : duel.place === 'front' ? (duel.x > 0 ? 'attack' : 'standing') : 'seated';
  }

  function appear(me, viewHalfAt) {
    speed = relativeSpeed(me);
    uFade.value = 1;
    rivals = pick(Math.random() < pairChance(me) ? 2 : 1).map(({ saved, name }, i) => {
      const { z, pace } = LANES[i];
      const racer = createRacer({ ...saved, colors: saved, attacksInDrops: Math.random() < DROPS_SHARE, material });
      racer.group.scale.setScalar(1);
      group.add(racer.group, shadows[i].mesh);
      const startX = THREE.MathUtils.clamp(viewHalfAt(z) + HALF_LENGTH, ...START_RANGE);
      return { racer, saved, name, z, pace, startX, shadow: shadows[i], stance: pickRivalStance(me), x: 0, labelPoint: new THREE.Vector3() };
    });
    // 速い方を、1台目が CATCH_BEFORE まで来たときに追いつく分だけ後ろから出す
    const travel = rivals[0]?.startX ?? 0;
    rivals.forEach((rival) => { rival.x = -Math.sign(speed) * Math.max(rival.startX, (travel - CATCH_BEFORE) * rival.pace + CATCH_BEFORE); });
  }

  return {
    group,
    /** 勝負の様子 { x: 相手の位置, stamina: { me, rival }, isCoasting }。勝負していなければ null */
    get duel() { return fighting?.duel ?? null; },
    /** 相手のひとこと { text, point, mouth }。黙っていれば null */
    get line() { return speaker?.talk.line ? { text: speaker.talk.line, point: speaker.point, mouth: speaker.mouth } : null; },
    /** 画面に見えていて、いま速く漕ぎ出せば食いつける相手がいるか */
    get isCatchable() { return !fighting && !wasFast && rivals.some(({ x, isSeen }) => isSeen && canCatch(x)); },
    /** 名前と、置く場所と、濃さ */
    labels: () => rivals.map(({ name, labelPoint, x, startX, duel }) => ({
      name,
      stamina: duel?.stamina.rival ?? null,
      isAttacking: duel?.isRivalAttacking ?? false,
      point: labelPoint,
      opacity: uFade.value * (1 - THREE.MathUtils.smoothstep(Math.abs(x), startX - HALF_LENGTH - LABEL_FADE, startX - HALF_LENGTH)),
    })),
    /** isOn: 出してよいか / me: { stance, cadence, speed (m/s), torsoAngle }。漕いでいなければ cadence は 0 / viewHalfAt(z): 奥行き z で見えている幅の半分 (mm) / slope: 坂の角度 (ラジアン)。描き直しが必要なら true */
    update(dt, { isOn, me, groundY, viewHalfAt, slope }) {
      if (!fighting) speaker?.talk.update(dt, null, me);
      const fast = isFast(me);
      if (fast !== wasFast) wait = Math.min(wait, REACTION_S);
      if (fast && !wasFast && !fighting && isOn) startDuel();
      wasFast = fast;
      if (!rivals.length) {
        if (!isOn || me.cadence === 0) return false;
        wait -= dt;
        if (wait > 0) return false;
        wait = THREE.MathUtils.lerp(...WAIT_S, Math.random());
        appear(me, viewHalfAt);
        if (!rivals.length) return false;
      }
      uFade.value = isOn ? Math.min(1, uFade.value + dt / LEAVE_S) : uFade.value - dt / LEAVE_S;
      speed += (relativeSpeed(me) - speed) * Math.min(1, dt * 2);
      reach = THREE.MathUtils.clamp(reach + (fighting ? dt : -dt) / JOIN_S, 0, 1);
      uEdge.value.set(...EDGE.map((x) => x + DUEL_REACH * reach));
      [...rivals].forEach((rival) => {
        const { racer, shadow } = rival;
        if (rival.duel) stepDuel(rival, dt, me);
        if (rival.isBeaten) rival.beatenSpeed += BEATEN_GAIN * dt;
        if (rival.fleeSpeed) rival.fleeSpeed += FLEE_GAIN * dt;
        const ownSpeed = rival.duel ? rival.duel.velocity / 1000 : rival.isBeaten ? -rival.beatenSpeed : rival.fleeSpeed || speed * rival.pace;
        if (!rival.duel) rival.x += ownSpeed * 1000 * dt;
        const { x, stance } = rival;
        // 一度食いついた相手は、離れるときも同じ列のまま走る
        if (rival.duel || rival.joined) rival.joined = Math.min(1, (rival.joined ?? 0) + dt / JOIN_S);
        const z = THREE.MathUtils.lerp(rival.z, passingZ(x), THREE.MathUtils.smoothstep(rival.joined ?? 0, 0, 1));
        const isLeaving = Math.abs(x) > rival.startX + 10 && Math.sign(x) === Math.sign(ownSpeed);
        if (uFade.value <= 0 || isLeaving) {
          remove(rival);
          return;
        }
        rival.isSeen = Math.abs(x) < viewHalfAt(z);
        racer.group.position.set(x, groundY, z);
        if (speaker?.rival === rival) speaker.point.set(x + LINE_AT.x, groundY + LINE_AT.y, z);
        shadow.place(x + racer.wheelSpan[0], x + racer.wheelSpan[1], groundY, z);
        shadow.setEdge(...edgeAt(x));
        shadow.setOpacity(uFade.value);
        const rpm = rival.isBeaten || rival.duel?.isRivalCoasting ? 0 : RIVAL_CADENCE[stance];
        rival.rpm = (rival.rpm ?? rpm) + (rpm - (rival.rpm ?? rpm)) * Math.min(1, dt * 5);
        racer.update(dt, { stance, rpm: rival.rpm, speed: Math.max(MIN_WHEEL_SPEED * Math.min(1, slopePace(slope)), me.speed + ownSpeed), slope });
        rival.labelPoint.copy(racer.headPosition()).add(racer.group.position);
        if (speaker?.rival === rival) speaker.mouth.copy(rival.labelPoint).add(MOUTH_FROM_HEAD);
        rival.labelPoint.y += LABEL_ABOVE_HEAD;
      });
      // 前にいる方に風を当てる。抜く途中で入れ替わる
      const duelX = fighting?.duel.x ?? 0;
      const leadsMe = duelX > 0;
      wind.update(dt, { x: leadsMe ? duelX : 0, z: leadsMe ? passingZ(duelX) : 0, groundY, amount: fighting ? reach * uFade.value : 0, drag: leadsMe ? 1 : dragOf(me) });
      return true;
    },
  };
}
