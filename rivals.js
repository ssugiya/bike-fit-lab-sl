// ==========================================
// ガレージに保存した1台が、隣のレーンを走ってすれ違う
// 一度に1台だけ出す。どちらが抜くかは、いまの自分の漕ぎ方で決まり、途中でも入れ替わる
// ==========================================
import * as THREE from 'three';
import { createRacer } from './racer.js';
import { createGroundShadow } from './shadow.js';
import { RIVAL_CADENCE, isFast, pickRivalStance, relativeSpeed, roadSpeed } from './pace.js';

/** 自分の奥側。離すほど小さく映り、画面を横切るのに時間がかかる */
export const LANE_Z = -2500;
const EDGE = [2200, 2900];  // 地面の端に合わせて、この範囲で霧の中へ消える (mm)
const START_RANGE = [2500, 3800]; // 現れる位置。狭い画面では近くから出し、映らない時間を短くする
const HALF_LENGTH = 950;    // 自転車の長さの半分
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
 * pick(): 次に出す1台の { slot, saved, name }。いなければ null
 */
export function createRivals({ pick }) {
  const group = new THREE.Group();
  const shadow = createGroundShadow({ edge: EDGE });
  const labelPoint = new THREE.Vector3();
  let rival = null;
  let wait = FIRST_WAIT_S;
  let speed = 0;
  let startX = START_RANGE[1];
  let wasFast = false;

  function clear() {
    rival?.racer.dispose();
    rival = null;
    group.clear();
  }

  function appear(me) {
    const next = pick();
    if (!next) return;
    const racer = createRacer({ ...next.saved, colors: next.saved, material });
    racer.group.scale.setScalar(1);
    group.add(racer.group, shadow.mesh);
    speed = relativeSpeed(me);
    uFade.value = 1;
    rival = { racer, name: next.name, stance: pickRivalStance(me), x: speed > 0 ? -startX : startX };
  }

  return {
    group,
    get name() { return rival?.name ?? ''; },
    /** 名前を置く場所と濃さ */
    label() {
      if (!rival) return null;
      const opacity = uFade.value * (1 - THREE.MathUtils.smoothstep(Math.abs(rival.x), startX - HALF_LENGTH - LABEL_FADE, startX - HALF_LENGTH));
      return { point: labelPoint, opacity };
    },
    /** isOn: 出してよいか / me: { stance, cadence }。止まっていれば cadence は 0 / viewHalf: 奥のレーンで見えている幅の半分 (mm)。描き直しが必要なら true */
    update(dt, { isOn, me, groundY, viewHalf }) {
      const fast = isFast(me);
      if (fast !== wasFast) wait = Math.min(wait, REACTION_S);
      wasFast = fast;
      if (!rival) {
        if (!isOn || me.cadence === 0) return false;
        wait -= dt;
        if (wait > 0) return false;
        wait = THREE.MathUtils.lerp(...WAIT_S, Math.random());
        startX = THREE.MathUtils.clamp(viewHalf + HALF_LENGTH, ...START_RANGE);
        appear(me);
        if (!rival) return false;
      }
      if (!isOn) uFade.value -= dt / LEAVE_S;
      speed += (relativeSpeed(me) - speed) * Math.min(1, dt * 2);
      rival.x += speed * 1000 * dt;
      if (uFade.value <= 0 || Math.abs(rival.x) > startX + 10) {
        clear();
        return true;
      }
      const { racer, stance, x } = rival;
      racer.group.position.set(x, groundY, LANE_Z);
      shadow.place(x + racer.wheelSpan[0], x + racer.wheelSpan[1], groundY, LANE_Z);
      shadow.setOpacity(uFade.value);
      racer.update(dt, { stance, rpm: RIVAL_CADENCE[stance], speed: Math.max(MIN_WHEEL_SPEED, roadSpeed(me.cadence) + speed) });
      labelPoint.copy(racer.headPosition()).add(racer.group.position);
      labelPoint.y += LABEL_ABOVE_HEAD;
      return true;
    },
  };
}
