// ==========================================
// TTバー（DHバー）。肘を乗せるパッドと、前へ伸びる2本の棒
// ==========================================
import * as THREE from 'three';
import { AERO_ELBOW_ABOVE_PAD, AERO_TILT } from './kinematics.js';

const mat = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.1, flatShading: true });
const barMat = mat(0x2b2d30, 0.45);
const padMat = mat(0x17181b, 0.95);
const gripMat = mat(0x222630, 0.85);

// ahead: 肘より少し前の前腕を乗せる。outward: 内側を通る棒をよける
const PAD = { length: 105, thickness: 22, width: 76, ahead: 44, outward: 8 };
const BEND = { back: 112, below: 80 }; // 曲がり始める所。握る手の中心から後ろへ、下へ
const TIP = { ahead: 22, above: 38 };  // 棒の先。握る手の中心から
const TUBE_BELOW_PAD = 26; // パッドの上面から棒の中心まで

/** aero: computeAeroBar の結果 / amount: 付け外しの途中の大きさ 0〜1 */
export function createAeroBar(stemTip, aero, amount = 1) {
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x - stemTip.x, y - stemTip.y, z);
  const { elbow, hand } = aero;
  const padTop = elbow.y - AERO_ELBOW_ABOVE_PAD;
  // 棒はパッドの下からまっすぐ伸び、手の手前で軽く上へ曲がって、握る手の中心を通る
  const start = { x: elbow.x - 6, y: padTop - TUBE_BELOW_PAD };
  const bend = { x: hand.x - BEND.back, y: hand.y - BEND.below };
  const slope = (bend.y - start.y) / (bend.x - start.x);
  const tubeAt = (x) => start.y + (x - start.x) * slope;
  const tube = (path, radius, material) => new THREE.Mesh(new THREE.TubeGeometry(path, 14, radius, 8, false), material);
  [1, -1].forEach((side) => {
    const rod = (x0, x1, radius, material) => {
      const [from, to] = [x0, x1].map((x) => V(x, tubeAt(x), side * hand.z));
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), 8), material);
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
      return mesh;
    };
    // 最初の2点をまっすぐな部分の延長に置き、つなぎ目を折れなくする
    const curve = new THREE.CatmullRomCurve3([
      V(bend.x - 25, tubeAt(bend.x - 25), side * hand.z),
      V(bend.x, bend.y, side * hand.z),
      V(hand.x, hand.y, side * hand.z),
      V(hand.x + TIP.ahead, hand.y + TIP.above, side * hand.z),
    ], false, 'centripetal');
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(13, 1), gripMat);
    cap.position.copy(curve.getPoint(1));
    const block = (w, h, d, x, y, z, material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.copy(V(x, y, side * z));
      return mesh;
    };
    // パッドは前腕に沿って傾ける
    const padDown = AERO_ELBOW_ABOVE_PAD + PAD.thickness / 2;
    const pad = block(PAD.length, PAD.thickness, PAD.width,
      elbow.x + PAD.ahead * Math.cos(AERO_TILT) + padDown * Math.sin(AERO_TILT),
      elbow.y + PAD.ahead * Math.sin(AERO_TILT) - padDown * Math.cos(AERO_TILT),
      elbow.z + PAD.outward, padMat);
    pad.rotation.z = AERO_TILT;
    const padBottom = pad.position.y + stemTip.y - PAD.thickness / 2 - 4;
    group.add(
      pad,
      // パッドを高くする台座。ハンドルの上に立てる
      block(34, padBottom - stemTip.y, 28, stemTip.x - 4, (padBottom + stemTip.y) / 2, (elbow.z + hand.z) / 2, barMat),
      block(44, 10, elbow.z - hand.z + 44, stemTip.x - 4, padBottom - 5, (elbow.z + hand.z) / 2, barMat),
      rod(start.x, bend.x, 10.5, barMat),
      tube(curve, 10.5, barMat),
      tube(new THREE.CatmullRomCurve3(curve.getPoints(20).slice(10)), 13, gripMat),
      cap,
    );
  });
  group.position.set(stemTip.x, stemTip.y, 0);
  group.scale.setScalar(Math.max(0.01, amount));
  return group;
}
