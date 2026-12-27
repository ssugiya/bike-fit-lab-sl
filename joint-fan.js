// ==========================================
// 関節に重ねる角度の扇。体に近い側の骨を0°として、先の骨が今どの範囲にあるかを針で示す
// ==========================================
import * as THREE from 'three';
import { KNEE_MAX_LIMITS, ELBOW_LIMITS, deg2rad } from './kinematics.js';

const COLORS = { green: 0x22c55e, yellow: 0xeab308, red: 0xef4444 };
const zones = (first, low, high, locked) =>
  [[first, low, 'yellow'], [low, high, 'green'], [high, locked, 'yellow'], [locked, 180, 'red']];

// 判定と同じ境目を使う。肘の判定は曲げ角（まっすぐで0°）なので、骨どうしの角度に直す
const knee = KNEE_MAX_LIMITS;
const elbow = ELBOW_LIMITS;
export const KNEE_FAN = { inner: 135, outer: 215, labelDeg: 205, labelRadius: 215, zones: zones(105, knee.low, knee.high, knee.locked) };
export const ELBOW_FAN = {
  inner: 120, outer: 190, labelDeg: 104, labelRadius: 215, zones: zones(120, 180 - elbow.high, 180 - elbow.low, 180 - elbow.locked),
};

// 脚や車体に隠れないよう、奥行きを無視して最後に描く
const overlayMat = (color, opacity) => new THREE.MeshBasicMaterial({
  color, opacity, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
});

export function createJointFan({ inner, outer, labelDeg, labelRadius, zones: ranges }) {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  group.visible = false;

  // 車体の色に紛れないよう、暗い縁を敷く
  const [first, last] = [ranges[0][0], ranges.at(-1)[1]];
  const backing = new THREE.Mesh(
    new THREE.RingGeometry(inner - 7, outer + 7, 48, 1, deg2rad(first - 2), deg2rad(last - first + 4)),
    overlayMat(0x111827, 0.85)
  );
  backing.renderOrder = 9;
  group.add(backing);

  ranges.forEach(([from, to, status]) => {
    const geometry = new THREE.RingGeometry(inner, outer, 24, 1, deg2rad(from), deg2rad(to - from));
    const mesh = new THREE.Mesh(geometry, overlayMat(COLORS[status], status === 'green' ? 1 : 0.75));
    mesh.renderOrder = 10;
    group.add(mesh);
  });

  const needle = new THREE.Group();
  [[18, 0x111827, 11], [9, 0xffffff, 12]].forEach(([width, color, order]) => {
    const length = outer + 15 + width;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(length, width).translate(length / 2, 0, 0), overlayMat(color, 1));
    bar.renderOrder = order;
    needle.add(bar);
  });
  group.add(needle);

  // 数値を置く場所。扇の端より少し外で、体や車体に重なりにくい側
  const labelLocal = new THREE.Vector3(Math.cos(deg2rad(labelDeg)), Math.sin(deg2rad(labelDeg)), 0)
    .multiplyScalar(labelRadius);

  return {
    group,
    update(root, joint, tip, angleDeg) {
      const near = root.clone().sub(joint).normalize();
      const far = tip.clone().sub(joint).normalize();
      const across = far.clone().addScaledVector(near, -far.dot(near));
      // 一直線だと曲がる向きが決まらないので、画面に沿って曲がるものとする
      if (across.length() < 0.001) across.set(-near.y, near.x, 0);
      across.normalize();
      group.matrix.makeBasis(near, across, near.clone().cross(across)).setPosition(joint);
      group.matrixWorldNeedsUpdate = true;
      needle.rotation.z = deg2rad(angleDeg);
    },
    labelPosition: () => labelLocal.clone().applyMatrix4(group.matrix),
  };
}
