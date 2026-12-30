import * as THREE from 'three';
import { flatBarShape } from './flat-bar.js';
import { isFlatBar } from './kinematics.js';

const mat = (color, roughness, metalness) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
const barMat = mat(0x2b2d30, 0.45, 0.15); // カーボン
export const tapeMat = mat(0x222630, 0.85, 0.04);
const bodyMat = mat(0x1f2022, 0.9, 0.02); // ゴムのブラケット
const leverMat = mat(0x44474c, 0.4, 0.2);

/** 筒の終わり側の口を、端の頂点を使ってふさぐ */
function capTubeEnd(geometry) {
  const { tubularSegments, radialSegments } = geometry.parameters;
  const base = tubularSegments * (radialSegments + 1);
  const index = [...geometry.index.array];
  for (let i = 1; i < radialSegments - 1; i++) index.push(base, base + i + 1, base + i);
  geometry.setIndex(index);
  return geometry;
}

/** フラットバー + グリップとブレーキレバー（ローポリ）。原点はクランプの中心 */
function createFlatBar(setup, barTapeColor) {
  const group = new THREE.Group();
  tapeMat.color.set(barTapeColor);
  const { points, gripStart, gripEnd } = flatBarShape(setup);
  const at = ({ x, y, z }, side) => new THREE.Vector3(x, y, z * side);
  const curve = new THREE.CatmullRomCurve3([...points.slice(1).reverse().map((p) => at(p, -1)), ...points.map((p) => at(p, 1))], false, 'centripetal');
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 11, 7, false), barMat));

  const up = new THREE.Vector3(0, 1, 0);
  const rod = (from, to, radius, material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), 8), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
    return mesh;
  };
  [1, -1].forEach((side) => {
    const [start, end] = [at(gripStart, side), at(gripEnd, side)];
    const out = end.clone().sub(start).normalize();
    // グリップの前は、棒に直角で水平な向き
    const ahead = new THREE.Vector3(out.z * side, 0, -out.x * side).normalize();
    group.add(rod(start, end.clone().addScaledVector(out, 4), 16, tapeMat));
    const mount = start.clone().addScaledVector(out, -14);
    const pivot = mount.clone().addScaledVector(ahead, 34).addScaledVector(up, -12);
    group.add(rod(mount.clone().addScaledVector(out, -9), mount.clone().addScaledVector(out, 9), 16, bodyMat));
    group.add(rod(mount, pivot, 7, bodyMat));
    group.add(rod(pivot, start.clone().addScaledVector(out, 88).addScaledVector(ahead, 50).addScaledVector(up, -18), 5, leverMat));
  });
  return group;
}

/**
 * ドロップハンドル + STIレバー（ローポリ）
 * stemTip: クランプ中心 / hood: ブラケット上の手を置く点 (z=0)
 * 座標は X+ 前方, Y+ 上, 単位 mm
 */
export function createCockpit(stemTip, hood, setup, barTapeColor = '#222630') {
  if (isFlatBar(setup)) {
    const bar = createFlatBar(setup, barTapeColor);
    bar.position.copy(stemTip);
    return bar;
  }
  const { handleWidth, handleDrop, handleReach = 80, handleAngle = 0 } = setup;
  const group = new THREE.Group();
  const halfW = handleWidth / 2;
  const baseHood = { x: stemTip.x + handleReach, y: stemTip.y + 15, z: 0 };

  tapeMat.color.set(barTapeColor);

  // ハンドルバー: 左エンド → クランプ → 右エンドを1本の曲線にする
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fromHood = (dx, dy, z) => V(baseHood.x + dx, baseHood.y + dy, z);
  // リーチとドロップは、メーカー表記と同じくクランプ中心から測る
  const fromClamp = (dx, dy, z) => V(stemTip.x + dx, stemTip.y + dy, z);
  const rampX = (t) => THREE.MathUtils.lerp(stemTip.x, baseHood.x, t);
  const rampY = (t) => THREE.MathUtils.lerp(stemTip.y, baseHood.y - 20, t);

  const half = (side) => {
    const z = side * halfW;
    return [
      V(stemTip.x, stemTip.y, side * halfW * 0.4),          // 上ハン
      V(stemTip.x + 4, stemTip.y, side * (halfW - 38)),     // 肩の曲げ始め
      V(rampX(0.4), rampY(0.4), side * (halfW - 6)),        // 肩
      fromHood(-12, -20, z),                                // ブラケット取付部
      // コンパクト形状: 上寄りで最も前に出て、丸く後ろへ巻き込む
      fromClamp(handleReach, -handleDrop * 0.36, z),        // 最も前に出る点
      fromClamp(handleReach - 7, -handleDrop * 0.6, z),
      fromClamp(handleReach - 25, -handleDrop * 0.82, z),
      fromClamp(handleReach - 52, -handleDrop * 0.96, z),
      fromClamp(handleReach - 82, -handleDrop, z),          // 下ハン
      fromClamp(handleReach - 118, -handleDrop, z),         // エンド
    ];
  };

  const points = [
    ...half(-1).reverse(),
    V(stemTip.x, stemTip.y, 0),
    ...half(1),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 12, 7, false), barMat));

  // バーテープ（肩〜ブラケット〜下ハン〜エンドを少し太めに巻いて表現）
  [-1, 1].forEach((side) => {
    const tapePoints = half(side).slice(2);
    const tapeCurve = new THREE.CatmullRomCurve3(tapePoints, false, 'centripetal');
    group.add(new THREE.Mesh(capTubeEnd(new THREE.TubeGeometry(tapeCurve, 24, 13.5, 7, false)), tapeMat));
  });

  // 側面の輪郭を押し出して、角を1段だけ面取り
  const extrude = (outline, width, bevel, material) => {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    return new THREE.Mesh(geo, material);
  };

  // ブラケット本体 (原点 = hood。後ろが低く、先端にツノ)
  const bracket = [
    [-32, -16], [-14, -2], [20, -1], [38, 14], [52, 20],
    [63, 10], [62, -14], [48, -30], [18, -36], [-20, -30],
  ];
  // ブレーキレバー (前に膨らんでから下で少し後ろへ戻る)
  const blade = [
    [46, -24], [60, -28], [68, -62], [64, -96], [52, -122],
    [43, -118], [53, -92], [56, -64],
  ];

  [-1, 1].forEach((side) => {
    const sti = new THREE.Group();
    sti.position.set(baseHood.x, baseHood.y, side * halfW);
    sti.add(extrude(bracket, 36, 8, bodyMat));
    sti.add(extrude(blade, 12, 3, leverMat));

    // 変速レバー (ブレーキレバーの後ろ、外側の小パドル)
    const paddle = extrude([[44, -34], [54, -36], [54, -78], [44, -82]], 8, 2, barMat);
    paddle.position.z = side * 8;
    sti.add(paddle);

    group.add(sti);
  });

  const pivot = new THREE.Group();
  pivot.position.copy(stemTip);
  pivot.rotation.z = THREE.MathUtils.degToRad(handleAngle + 6);
  group.position.set(-stemTip.x, -stemTip.y, 0);
  pivot.add(group);
  return pivot;
}
