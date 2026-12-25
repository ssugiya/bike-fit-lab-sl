import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { WRIST_OFFSET } from './kinematics.js';

/**
 * ブラケットを握るミトン型の手（ローポリ、指先が出るグローブ）
 * hood: ブラケット上の接点, side: 右 = 1 / 左 = -1
 */
export function createHand(hood, side, gloveMat, skinMat) {
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // 断面: 中心(c) と 2方向の半径(a, b) で作る8角形。z は外側が正
  const ring = ([c, a, b]) =>
    Array.from({ length: 8 }, (_, i) => {
      const t = ((i + 0.5) / 8) * Math.PI * 2;
      const p = V(...c)
        .addScaledVector(V(...a), Math.cos(t))
        .addScaledVector(V(...b), Math.sin(t));
      p.z *= side;
      return p.add(hood);
    });

  // 隣り合う断面どうしを凸包でつなぐ
  const chain = (sections, mat) => {
    for (let i = 0; i < sections.length - 1; i++) {
      const points = [...ring(sections[i]), ...ring(sections[i + 1])];
      group.add(new THREE.Mesh(new ConvexGeometry(points), mat));
    }
  };

  // 手のひら: 手首 → 中央 → 指の付け根
  const wrist = [[WRIST_OFFSET.x, WRIST_OFFSET.y, 0], [0, 0, 21], [6, 16, 0]];
  const palm = [[-12, 13, 1], [0, 0, 31], [2, 15, 0]];
  const knuckle = [[28, 19, 5], [0, 0, 31], [-3, 13, 0]];
  chain([wrist, palm, knuckle], gloveMat);

  // 4本指ひとかたまり: ブラケット外側を巻き込む
  const proximal = [[50, 16, 20], [14, 6, 14], [-6, 10, -4]];
  const middle = [[53, -3, 27], [18, 0, 0], [0, 2, 9]];
  const tip = [[47, -30, 20], [13, 0, 0], [0, 3, 7]];
  chain([knuckle, proximal], gloveMat);
  chain([proximal, middle, tip], skinMat);

  // 親指: 内側に回してブラケットを挟む
  const root = [[-26, 14, -20], [0, 0, 12], [4, 12, 0]];
  const joint = [[8, 7, -29], [0, 3, 11], [4, 11, -2]];
  const end = [[36, -8, -25], [0, 4, 8], [6, 7, 0]];
  chain([root, joint], gloveMat);
  chain([joint, end], skinMat);

  return group;
}
