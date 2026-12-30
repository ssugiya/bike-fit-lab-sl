import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { WRIST_OFFSET, FLAT_WRIST_OFFSET, DROPS_WRIST_OFFSET, AERO_TILT, FLAT_BAR_AHEAD } from './kinematics.js';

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

// 手の形。どの握り方も同じ数の断面で作り、持ち替えの途中は断面どうしを混ぜる。
// 断面は [中心, 幅の半径, 厚みの半径]。座標は x = 前, y = 上, z = 外側
// fingers: 手首 → 手のひら → 指の付け根 → 指の中ほど → 指の関節 → 指先
// thumb: 付け根 → 関節 → 先

/** ブラケットを握るミトン型の手。原点はブラケット上の接点 */
const HOODS_HAND = {
  fingers: [
    [[WRIST_OFFSET.x, WRIST_OFFSET.y, 0], [0, 0, 21], [6, 16, 0]],
    [[-12, 13, 1], [0, 0, 31], [2, 15, 0]],
    [[28, 19, 5], [0, 0, 31], [-3, 13, 0]],
    // 4本指ひとかたまり: ブラケット外側を巻き込む
    [[50, 16, 20], [14, 6, 14], [-6, 10, -4]],
    [[53, -3, 27], [18, 0, 0], [0, 2, 9]],
    [[47, -30, 20], [13, 0, 0], [0, 3, 7]],
  ],
  // 内側に回してブラケットを挟む
  thumb: [
    [[-26, 14, -20], [0, 0, 12], [4, 12, 0]],
    [[8, 7, -29], [0, 3, 11], [4, 11, -2]],
    [[36, -8, -25], [0, 4, 8], [6, 7, 0]],
  ],
};

/** 上ハンドルに手のひらを載せ、指を前から下へ、親指を後ろから下へ回す手。バーの中心は x = FLAT_BAR_AHEAD */
const FLAT_HAND = {
  fingers: [
    [[FLAT_WRIST_OFFSET.x, FLAT_WRIST_OFFSET.y, 0], [0, 0, 21], [6, 16, 0]],
    [[FLAT_BAR_AHEAD - 32, 27, 1], [0, 0, 32], [2, 14, 0]],
    [[FLAT_BAR_AHEAD, 28, 2], [0, 0, 33], [0, 12, 0]],
    [[FLAT_BAR_AHEAD + 22, 14, 2], [0, 0, 32], [6, 8, 0]],
    [[FLAT_BAR_AHEAD + 25, -8, 2], [0, 0, 31], [8, 0, 0]],
    [[FLAT_BAR_AHEAD + 10, -24, 1], [0, 0, 29], [5, -6, 0]],
  ],
  thumb: [
    [[FLAT_BAR_AHEAD - 36, 20, -22], [0, 0, 12], [4, 11, 0]],
    [[FLAT_BAR_AHEAD - 24, -2, -32], [0, 0, 10], [8, 3, 0]],
    [[FLAT_BAR_AHEAD - 5, -24, -29], [0, 0, 9], [2, 7, 0]],
  ],
};

const Z_AXIS = V(0, 0, 1);
const Y_AXIS = V(0, 1, 0);

/** TTバーの先を、親指を上にして外側から握る手。x = 前腕の向き、原点は棒の中心 */
const AERO_HAND_ALONG_ARM = {
  fingers: [
    [[-54, 0, 2], [0, 0, 17], [0, 20, 0]],
    [[-26, -3, 11], [0, 0, 16], [-5, 28, 0]],
    [[0, 2, 16], [0, 0, 14], [-5, 31, 0]],
    [[24, 6, 14], [4, 0, 12], [-6, 29, 0]],
    [[33, 8, -2], [9, 0, 6], [-6, 27, 0]],
    [[17, 4, -18], [11, 0, -4], [-5, 24, 0]],
  ],
  thumb: [
    [[-24, 21, 2], [0, 0, 12], [-3, 10, 0]],
    [[4, 34, -4], [0, 0, 11], [-3, 9, 0]],
    [[34, 40, -6], [0, 0, 8], [-2, 7, 0]],
  ],
};

const tiltToArm = (v) => V(...v).applyAxisAngle(Z_AXIS, AERO_TILT).toArray();
const AERO_HAND = Object.fromEntries(Object.entries(AERO_HAND_ALONG_ARM).map(([part, sections]) =>
  [part, sections.map((section) => section.map(tiltToArm))]));

const BAR_SLOPE = THREE.MathUtils.degToRad(33); // 下ハンの握る部分のバーの傾き（cockpit.js の曲線から）
const BAR_LIFT = 8; // 下ハンの握り位置の計算点からバーの中心まで

/**
 * 下ハンを握り込む手。バーに沿う座標（x = バーの前方向, y = バーから手首側, 原点はバーの中心）で書き、
 * ほかの手と同じ座標に直して返す。barAngle: ハンドル全体の傾き (rad)
 */
function dropsHand(barAngle) {
  const angle = barAngle + BAR_SLOPE;
  const wristAt = V(DROPS_WRIST_OFFSET.x, DROPS_WRIST_OFFSET.y, 0).applyAxisAngle(Z_AXIS, -angle);
  const turn = (v) => V(...v).applyAxisAngle(Z_AXIS, angle).toArray();
  // 厚みの向きは裏返しても同じ形。ほかの手と向きの回り方をそろえ、混ぜたときに潰れないようにする
  const place = ([[x, y, z], a, b]) => [turn([x, y + BAR_LIFT, z]), turn(a), turn(b.map((n) => -n))];
  return {
    // 手の甲 → 指の付け根 → バーの下 → 内側の指先
    fingers: [
      [[wristAt.x, wristAt.y - BAR_LIFT, 0], [19, 0, 0], [0, 0, 17]],
      [[-1, 27, 14], [29, 2, 0], [0, 6, 12]],
      [[0, 6, 25], [32, 4, 0], [0, 1, 10]],
      [[0, -14, 18], [31, 6, 0], [0, -6, 7]],
      [[0, -20, -2], [30, 7, 0], [0, -8, -1]],
      [[0, -9, -19], [28, 7, 0], [0, -4, -7]],
    ].map(place),
    // バーの上を越えて内側へ
    thumb: [
      [[6, 31, 4], [14, 0, 0], [0, 4, 13]],
      [[30, 23, -10], [9, 4, 0], [0, 6, 9]],
      [[45, 10, -22], [8, 0, 0], [0, 7, 6]],
    ].map(place),
  };
}

/** 断面を重みつきで混ぜる。半径は、向きと長さを別々に混ぜて、途中で細らないようにする */
function mixSections(sections, weights) {
  const total = (vectors) => vectors.reduce((sum, v, i) => sum.addScaledVector(v, weights[i]), V(0, 0, 0));
  const [centers, ...radii] = [0, 1, 2].map((part) => sections.map((section) => V(...section[part])));
  return [
    total(centers),
    ...radii.map((vectors) => {
      const length = vectors.reduce((sum, v, i) => sum + v.length() * weights[i], 0);
      return total(vectors.map((v) => v.clone().normalize())).setLength(length);
    }),
  ].map((v) => v.toArray());
}

/**
 * ハンドルを握る手（ローポリ）
 * grip: 握り位置, side: 右 = 1 / 左 = -1
 * weights: 握り方の割合（kinematics.js の gripWeights）, barAngle: ハンドル全体の傾き (rad), yaw: 手を外へ向ける角度 (rad)
 */
export function createHand(grip, side, skinMat, weights = { hoods: 1 }, barAngle = 0, yaw = 0) {
  const shapes = { hoods: HOODS_HAND, flat: FLAT_HAND, drops: dropsHand(barAngle), aero: AERO_HAND };
  const used = Object.keys(shapes).filter((key) => weights[key] > 0);
  const group = new THREE.Group();
  const chain = createChain(group, skinMat, (p) => {
    p.applyAxisAngle(Y_AXIS, -yaw);
    p.z *= side;
    return p.add(grip);
  });
  ['fingers', 'thumb'].forEach((part) => {
    chain(shapes[used[0]][part].map((_, i) =>
      mixSections(used.map((key) => shapes[key][part][i]), used.map((key) => weights[key]))));
  });
  return group;
}
