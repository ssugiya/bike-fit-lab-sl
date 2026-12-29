// ==========================================
// 道の奥に並ぶビル。走る速さに合わせて後ろへ流れ、数字を出さずに速さを感じさせる
// ==========================================
import * as THREE from 'three';
import { fadeAtEdge } from './edge-fade.js';
import { loopX } from './pace.js';

const FRONT_Z = -5600;      // 手前の面。相手が走る列より奥
// [幅, 高さ, 奥行き, 次のビルとのすき間] (mm)
const SIZES = [
  [2400, 3400, 2200, 500], [1500, 5200, 1500, 900], [3200, 2500, 2600, 400], [1900, 4300, 1900, 700], [2600, 3000, 2000, 1100],
  [1400, 5900, 1400, 500], [2900, 3700, 2400, 800], [1800, 2300, 1800, 400], [2200, 4800, 2000, 1000], [3000, 2800, 2200, 600],
];
const HALF = SIZES.reduce((sum, [width, , , gap]) => sum + width + gap, 0) / 2;
const EDGE = [8500, 12000]; // 奥は広く映るので、地面より遠くまで見せる
const OPACITY = 0.5;        // 乗り手や名前より目立たない濃さ
const SIDE = [600, 2200];   // カメラがビルの側へ回り込むと、視界を塞ぐ前に消える

export function createBuildings() {
  const group = new THREE.Group();
  const uFade = { value: 0 };
  const material = fadeAtEdge(new THREE.MeshLambertMaterial({ color: 0xaab4c0, transparent: true }), {
    uFade, fadesFoot: true, edge: { value: new THREE.Vector2(...EDGE) },
  });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  let left = 0;
  const buildings = SIZES.map(([width, height, depth, gap]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(0, height / 2, FRONT_Z - depth / 2);
    mesh.renderOrder = -3; // 相手や地面より先に描く
    group.add(mesh);
    const start = left + width / 2;
    left += width + gap;
    return { mesh, start };
  });

  return {
    group,
    /** distance: 走った距離 (mm) / cameraZ: カメラの奥行き / amount: 濃さ 0〜1 */
    update({ distance, cameraZ, amount }) {
      uFade.value = OPACITY * amount * THREE.MathUtils.smoothstep(cameraZ, ...SIDE);
      group.visible = uFade.value > 0;
      buildings.forEach(({ mesh, start }) => { mesh.position.x = loopX(start - distance, HALF); });
    },
  };
}
