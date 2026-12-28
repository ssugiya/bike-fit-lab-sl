// ==========================================
// 愛車の1台が、奥のレーンを走ってすれ違う。たまに2台で来て、互いにも抜き合う
// どちらが抜くかは、いまの自分の漕ぎ方で決まり、途中でも入れ替わる
// ==========================================
import * as THREE from 'three';
import { createRacer } from './racer.js';
import { createGroundShadow } from './shadow.js';
import { RIVAL_CADENCE, isFast, pairChance, pickRivalStance, relativeSpeed, roadSpeed } from './pace.js';

/** 自分の奥側。離すほど小さく映り、画面を横切るのに時間がかかる。2台目はさらに奥を、少し速く走る */
const LANES = [{ z: -2500, pace: 1 }, { z: -3400, pace: 1.7 }];
const EDGE = [2200, 2900];  // 地面の端に合わせて、この範囲で霧の中へ消える (mm)
const START_RANGE = [2500, 4200]; // 現れる位置。狭い画面では近くから出し、映らない時間を短くする
const HALF_LENGTH = 950;    // 自転車の長さの半分
const CATCH_BEFORE = 600;   // 自分の横に並ぶより手前。狭い画面でも、抜いた後まで映る
const LABEL_FADE = 400;
const LABEL_ABOVE_HEAD = 190;
const FIRST_WAIT_S = 3;
const WAIT_S = [8, 12];
const REACTION_S = 1;       // 急に速く（遅く）なったら、これ以内に次の1台を出す
const LEAVE_S = 0.3;
const MIN_WHEEL_SPEED = 6;  // 自分が止まっていても、相手は走っている (m/s)

/** 地面の端で薄くなる材質。uFade は全体の濃さ */
const uFade = { value: 1 };
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, transparent: true });
material.onBeforeCompile = (shader) => {
  shader.uniforms.uFade = uFade;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vRivalX;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRivalX = (modelMatrix * vec4(position, 1.0)).x;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uFade;\nvarying float vRivalX;')
    .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.a *= uFade * (1.0 - smoothstep(${EDGE[0]}.0, ${EDGE[1]}.0, abs(vRivalX)));`);
};

/**
 * pick(count): 次に出す相手 { saved, name } を count 台まで。いなければ空
 */
export function createRivals({ pick }) {
  const group = new THREE.Group();
  const shadows = LANES.map(() => createGroundShadow({ edge: EDGE }));
  let rivals = [];
  let wait = FIRST_WAIT_S;
  let speed = 0;
  let wasFast = false;

  function remove(rival) {
    rival.racer.dispose();
    group.remove(rival.racer.group, rival.shadow.mesh);
    rivals = rivals.filter((each) => each !== rival);
  }

  function appear(me, viewHalfAt) {
    speed = relativeSpeed(me);
    uFade.value = 1;
    rivals = pick(Math.random() < pairChance(me) ? 2 : 1).map(({ saved, name }, i) => {
      const { z, pace } = LANES[i];
      const racer = createRacer({ ...saved, colors: saved, material });
      racer.group.scale.setScalar(1);
      group.add(racer.group, shadows[i].mesh);
      const startX = THREE.MathUtils.clamp(viewHalfAt(z) + HALF_LENGTH, ...START_RANGE);
      return { racer, name, z, pace, startX, shadow: shadows[i], stance: pickRivalStance(me), x: 0, labelPoint: new THREE.Vector3() };
    });
    // 速い方を、1台目が CATCH_BEFORE まで来たときに追いつく分だけ後ろから出す
    const reach = rivals[0]?.startX ?? 0;
    rivals.forEach((rival) => { rival.x = -Math.sign(speed) * Math.max(rival.startX, (reach - CATCH_BEFORE) * rival.pace + CATCH_BEFORE); });
  }

  return {
    group,
    /** 名前と、置く場所と、濃さ */
    labels: () => rivals.map(({ name, labelPoint, x, startX }) => ({
      name,
      point: labelPoint,
      opacity: uFade.value * (1 - THREE.MathUtils.smoothstep(Math.abs(x), startX - HALF_LENGTH - LABEL_FADE, startX - HALF_LENGTH)),
    })),
    /** isOn: 出してよいか / me: { stance, cadence }。止まっていれば cadence は 0 / viewHalfAt(z): 奥行き z で見えている幅の半分 (mm)。描き直しが必要なら true */
    update(dt, { isOn, me, groundY, viewHalfAt }) {
      const fast = isFast(me);
      if (fast !== wasFast) wait = Math.min(wait, REACTION_S);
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
      [...rivals].forEach((rival) => {
        const { racer, shadow, stance, z, pace, startX } = rival;
        const ownSpeed = speed * pace;
        rival.x += ownSpeed * 1000 * dt;
        const { x } = rival;
        const isLeaving = Math.abs(x) > startX + 10 && Math.sign(x) === Math.sign(ownSpeed);
        if (uFade.value <= 0 || isLeaving) {
          remove(rival);
          return;
        }
        racer.group.position.set(x, groundY, z);
        shadow.place(x + racer.wheelSpan[0], x + racer.wheelSpan[1], groundY, z);
        shadow.setOpacity(uFade.value);
        racer.update(dt, { stance, rpm: RIVAL_CADENCE[stance], speed: Math.max(MIN_WHEEL_SPEED, roadSpeed(me.cadence) + ownSpeed) });
        rival.labelPoint.copy(racer.headPosition()).add(racer.group.position);
        rival.labelPoint.y += LABEL_ABOVE_HEAD;
      });
      return true;
    },
  };
}
