// ==========================================
// 相手をちぎったときの紙吹雪。沿道の両側から舞い上がり、走る速さに合わせて後ろへ流れる
// ==========================================
import * as THREE from 'three';

const COUNT = { normal: 130, milestone: 320 };
const REDUCED_SHARE = 0.5;  // 「視差効果を減らす」では、枚数だけを減らす
const LIFE_S = 1.6;
const SPREAD_S = 1.2;       // カメラが回り込む間も舞い続けるよう、出る時をずらす
const SHRINK_S = 0.4;       // 消える前に小さくなる時間
const START_X = [-500, 2300];
const SIDES = [-1500, 750]; // 奥と手前の沿道
const START_Y = [100, 700];
const RISE = [1800, 3400];  // mm/s
const INWARD = [100, 900];
const GRAVITY = 2600;
const FALL_MAX = 900;       // ひらひら落ちるので、これより速くならない
const DRIFT_SHARE = 0.09;   // 走る速さどおりに流すと、見えないうちに飛び去る
const SIZE = [55, 90];
const WHITE = '#ffffff';
const YELLOW = '#ffd21f';   // 節目に混ぜる、マイヨ・ジョーヌの色

const between = ([from, to]) => THREE.MathUtils.lerp(from, to, Math.random());

export function createConfetti() {
  const geometry = new THREE.PlaneGeometry(1, 0.6);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT.milestone);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  let pieces = [];

  return {
    mesh,
    /** color: ちぎった相手の自転車の色 / isMilestone: 節目の台数か / isReduced: 「視差効果を減らす」か */
    burst({ color: rivalColor, isMilestone, isReduced }) {
      const palette = isMilestone ? [rivalColor, YELLOW, YELLOW, WHITE] : [rivalColor, rivalColor, rivalColor, WHITE];
      const count = Math.round((isMilestone ? COUNT.milestone : COUNT.normal) * (isReduced ? REDUCED_SHARE : 1));
      pieces = Array.from({ length: count }, (_, i) => {
        const side = i % 2;
        // 明るさを少しずつ変えて、1枚ずつ見分けられるようにする
        mesh.setColorAt(i, color.set(palette[Math.floor(Math.random() * palette.length)]).multiplyScalar(0.75 + Math.random() * 0.25));
        return {
          age: -Math.random() * SPREAD_S,
          at: new THREE.Vector3(between(START_X), between(START_Y), SIDES[side]),
          rise: between(RISE),
          inward: between(INWARD) * (side ? -1 : 1),
          pace: 0.7 + Math.random() * 0.6,
          size: between(SIZE),
          angle: [Math.random() * 6, Math.random() * 6],
          spin: [4 + Math.random() * 8, 3 + Math.random() * 6],
        };
      });
      mesh.instanceColor.needsUpdate = true;
      mesh.count = count;
    },
    /** isOn: 道を走っているか / speed: 走る速さ (mm/s)。描き直しが必要なら true */
    update(dt, { isOn, speed, groundY }) {
      const wasVisible = mesh.visible;
      if (!isOn || pieces.every(({ age }) => age >= LIFE_S)) pieces = [];
      mesh.visible = pieces.length > 0;
      if (!mesh.visible) return wasVisible;
      mesh.position.y = groundY;
      pieces.forEach((piece, i) => {
        piece.age += dt;
        if (piece.age > 0) {
          piece.rise = Math.max(-FALL_MAX, piece.rise - GRAVITY * dt);
          piece.at.x -= speed * DRIFT_SHARE * piece.pace * dt;
          piece.at.y = Math.max(0, piece.at.y + piece.rise * dt);
          piece.at.z += piece.inward * dt;
        }
        const isOut = piece.age > 0 && piece.age < LIFE_S;
        dummy.position.copy(piece.at);
        dummy.rotation.set(piece.angle[0] + piece.age * piece.spin[0], piece.angle[1] + piece.age * piece.spin[1], 0);
        dummy.scale.setScalar(isOut ? piece.size * Math.min(1, (LIFE_S - piece.age) / SHRINK_S) : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      return true;
    },
  };
}
