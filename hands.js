import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { WRIST_OFFSET, DROPS_WRIST_OFFSET } from './kinematics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 隣り合う断面どうしを凸包でつなぐ関数を返す。toWorld は断面の座標を実際の位置へ移す */
function createChain(group, material, toWorld) {
  // 断面: 中心(c) と 2方向の半径(a, b) で作る8角形。z は外側が正
  const ring = ([c, a, b]) =>
    Array.from({ length: 8 }, (_, i) => {
      const t = ((i + 0.5) / 8) * Math.PI * 2;
      return toWorld(V(...c)
        .addScaledVector(V(...a), Math.cos(t))
        .addScaledVector(V(...b), Math.sin(t)));
    });
  return (sections) => {
    for (let i = 0; i < sections.length - 1; i++) {
      const points = [...ring(sections[i]), ...ring(sections[i + 1])];
      group.add(new THREE.Mesh(new ConvexGeometry(points), material));
    }
  };
}

/**
 * 下ハンを握り込む手（ローポリ）
 * grip: 握り位置, side: 右 = 1 / 左 = -1, barAngle: ハンドル全体の傾き (rad)
 */
export function createDropsHand(grip, side, barAngle, skinMat) {
  const group = new THREE.Group();
  // バーに沿う座標: x = バーの前方向, y = バーから手首側, z = 外側。原点はバーの中心
  const BAR_SLOPE = THREE.MathUtils.degToRad(33); // 握る部分のバーの傾き（cockpit.js の曲線から）
  const BAR_LIFT = 8; // 握り位置の計算点からバーの中心まで
  const zAxis = V(0, 0, 1);
  const angle = barAngle + BAR_SLOPE;
  const chain = createChain(group, skinMat, (p) => {
    p.y += BAR_LIFT;
    p.z *= side;
    return p.applyAxisAngle(zAxis, angle).add(grip);
  });

  const wristAt = V(DROPS_WRIST_OFFSET.x, DROPS_WRIST_OFFSET.y, 0).applyAxisAngle(zAxis, -angle);
  const wrist = [[wristAt.x, wristAt.y - BAR_LIFT, 0], [19, 0, 0], [0, 0, 17]];

  // 手の甲 → 指の付け根 → バーの下 → 内側の指先
  chain([
    wrist,
    [[-1, 27, 14], [29, 2, 0], [0, 6, 12]],
    [[0, 6, 25], [32, 4, 0], [0, 1, 10]],
    [[0, -14, 18], [31, 6, 0], [0, -6, 7]],
    [[0, -20, -2], [30, 7, 0], [0, -8, -1]],
    [[0, -9, -19], [28, 7, 0], [0, -4, -7]],
  ]);
  // 親指: バーの上を越えて内側へ
  chain([
    [[6, 31, 4], [14, 0, 0], [0, 4, 13]],
    [[30, 23, -10], [9, 4, 0], [0, 6, 9]],
    [[45, 10, -22], [8, 0, 0], [0, 7, 6]],
  ]);
  return group;
}

/**
 * ブラケットを握るミトン型の手（ローポリ）
 * hood: ブラケット上の接点, side: 右 = 1 / 左 = -1
 */
export function createHand(hood, side, skinMat) {
  const group = new THREE.Group();
  const chain = createChain(group, skinMat, (p) => {
    p.z *= side;
    return p.add(hood);
  });

  // 手のひら: 手首 → 中央 → 指の付け根
  const wrist = [[WRIST_OFFSET.x, WRIST_OFFSET.y, 0], [0, 0, 21], [6, 16, 0]];
  const palm = [[-12, 13, 1], [0, 0, 31], [2, 15, 0]];
  const knuckle = [[28, 19, 5], [0, 0, 31], [-3, 13, 0]];
  chain([wrist, palm, knuckle]);

  // 4本指ひとかたまり: ブラケット外側を巻き込む
  const proximal = [[50, 16, 20], [14, 6, 14], [-6, 10, -4]];
  const middle = [[53, -3, 27], [18, 0, 0], [0, 2, 9]];
  const tip = [[47, -30, 20], [13, 0, 0], [0, 3, 7]];
  chain([knuckle, proximal]);
  chain([proximal, middle, tip]);

  // 親指: 内側に回してブラケットを挟む
  const root = [[-26, 14, -20], [0, 0, 12], [4, 12, 0]];
  const joint = [[8, 7, -29], [0, 3, 11], [4, 11, -2]];
  const end = [[36, -8, -25], [0, 4, 8], [6, 7, 0]];
  chain([root, joint]);
  chain([joint, end]);

  return group;
}
