// ==========================================
// 前を走る人が受ける風の線。どちらが風よけの中で休めているかを見せる
// ==========================================
import * as THREE from 'three';

const COUNT = 22;
const NEUTRAL_COUNT = 12;
const COUNT_PER_DRAG = 100; // 姿勢による差は1割ほどなので、見て分かるよう大げさに変える
const FRONT = 1500;  // 走る人の前から
const BACK = -650;   // 背中の後ろまで
const SPEED = 5200;  // mm/s
const HEIGHT = [250, 1650];
const HALF_DEPTH = 320;

export function createWind() {
  const positions = new Float32Array(COUNT * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;
  const scatter = (x) => ({
    x, length: 260 + Math.random() * 380, y: THREE.MathUtils.lerp(...HEIGHT, Math.random()), z: (Math.random() * 2 - 1) * HALF_DEPTH, pace: 0.8 + Math.random() * 0.5,
  });
  const streaks = Array.from({ length: COUNT }, () => scatter(THREE.MathUtils.lerp(BACK, FRONT, Math.random())));

  return {
    lines,
    /** x, z: 前を走る人の位置 / amount: 濃さ 0〜1 / drag: 受ける風の強さ。1 が基準 */
    update(dt, { x, z, groundY, amount, drag = 1 }) {
      lines.visible = amount > 0;
      if (!lines.visible) return;
      material.opacity = 0.85 * amount;
      const count = THREE.MathUtils.clamp(Math.round(NEUTRAL_COUNT + (drag - 1) * COUNT_PER_DRAG), 0, COUNT);
      geometry.setDrawRange(0, count * 2);
      lines.position.set(x, groundY, z);
      streaks.forEach((streak, i) => {
        streak.x -= SPEED * streak.pace * dt;
        if (streak.x < BACK) Object.assign(streak, scatter(FRONT + Math.random() * 500));
        positions.set([streak.x, streak.y, streak.z, streak.x + streak.length, streak.y, streak.z], i * 6);
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
