// ==========================================
// 関節に重ねる角度の扇。体に近い側の骨を0°として、先の骨が今どの範囲にあるかを針で示す
// ==========================================
import * as THREE from 'three';
import { KNEE_MAX_LIMITS, KNEE_MIN_LIMITS, ELBOW_LIMITS, deg2rad } from './kinematics.js';

const COLORS = { green: 0x22c55e, yellow: 0xeab308, red: 0xef4444 };
const zones = (first, low, high, locked) =>
  [[first, low, 'yellow'], [low, high, 'green'], [high, locked, 'yellow'], [locked, 180, 'red']];

// 判定と同じ境目を使う。肘の判定は曲げ角（まっすぐで0°）なので、骨どうしの角度に直す
const knee = KNEE_MAX_LIMITS;
const elbow = ELBOW_LIMITS;
export const KNEE_MAX_FAN = { showRoot: true, inner: 135, outer: 215, labelDeg: 205, labelRadius: 215, zones: zones(105, knee.low, knee.high, knee.locked) };
export const KNEE_MIN_FAN = {
  showRoot: true,
  inner: 135,
  outer: 215,
  labelDeg: 255,
  labelRadius: 150,
  zones: [
    [40, KNEE_MIN_LIMITS.locked, 'red'],
    [KNEE_MIN_LIMITS.locked, KNEE_MIN_LIMITS.low, 'yellow'],
    [KNEE_MIN_LIMITS.low, 105, 'green'],
  ],
};
export const ELBOW_FAN = {
  inner: 120, outer: 190, labelDeg: 104, labelRadius: 215, zones: zones(120, 180 - elbow.high, 180 - elbow.low, 180 - elbow.locked),
};

// 背中の角度は良し悪しではなく好みなので、判定の色を使わず、青の濃淡だけで向きを示す
const TORSO_RANGE = [25, 65];
const TORSO_STEPS = 16;
const torsoDeg = (i) => TORSO_RANGE[0] + ((TORSO_RANGE[1] - TORSO_RANGE[0]) * i) / TORSO_STEPS;
const torsoColor = (t) => new THREE.Color(0x1d4ed8).lerp(new THREE.Color(0xbae6fd), t).getHex();
export const TORSO_FAN = {
  showRoot: true,
  inner: 300,
  outer: 365,
  labelDeg: 92,
  labelRadius: 500,
  zones: Array.from({ length: TORSO_STEPS }, (_, i) => [torsoDeg(i), torsoDeg(i + 1), torsoColor(i / (TORSO_STEPS - 1))]),
};

// 脚や車体に隠れないよう、奥行きを無視して最後に描く
export const overlayMat = (color, opacity) => new THREE.MeshBasicMaterial({
  color, opacity, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
});

export function createJointFan({ inner, outer, labelDeg, labelRadius, showRoot = false, zones: ranges }) {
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

  // 範囲の色は、判定の名前か、色そのもの
  ranges.forEach(([from, to, status]) => {
    const geometry = new THREE.RingGeometry(inner, outer, 24, 1, deg2rad(from), deg2rad(to - from));
    const mesh = new THREE.Mesh(geometry, overlayMat(COLORS[status] ?? status, status in COLORS && status !== 'green' ? 0.75 : 1));
    mesh.renderOrder = 10;
    group.add(mesh);
  });

  // 直前の値の印。扇の外側から指す三角
  const mark = new THREE.Group();
  mark.visible = false;
  [[25, 0x111827, 11], [16, 0xe2e8f0, 12]].forEach(([size, color, order]) => {
    const triangle = new THREE.Mesh(new THREE.CircleGeometry(size, 3, Math.PI), overlayMat(color, 1));
    triangle.position.x = outer + 27;
    triangle.renderOrder = order;
    mark.add(triangle);
  });
  group.add(mark);

  // 骨の向きを示す白い線。扇とは別に、出したり消したりできる
  const guide = new THREE.Group();
  group.add(guide);
  const createBar = () => {
    const bar = new THREE.Group();
    [[18, 0x111827, 11], [9, 0xffffff, 12]].forEach(([width, color, order]) => {
      const length = outer + 15 + width;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, width).translate(length / 2, 0, 0), overlayMat(color, 1));
      mesh.renderOrder = order;
      bar.add(mesh);
    });
    guide.add(bar);
    return bar;
  };
  const needle = createBar();

  // 体が扇から離れる関節では、体に近い側の骨と関節も描き、何の角度かを残す
  if (showRoot) {
    createBar();
    [[17, 0x111827, 11], [12, 0xffffff, 12]].forEach(([radius, color, order]) => {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), overlayMat(color, 1));
      dot.renderOrder = order;
      guide.add(dot);
    });
  }

  const positionAt = (deg, radius) =>
    new THREE.Vector3(Math.cos(deg2rad(deg)), Math.sin(deg2rad(deg)), 0).multiplyScalar(radius).applyMatrix4(group.matrix);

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
    /** 直前の値の印を置く。null なら消す */
    setMark(angleDeg) {
      mark.visible = angleDeg !== null;
      if (mark.visible) mark.rotation.z = deg2rad(angleDeg);
    },
    /** 白い線の濃さ。0 で消える */
    setGuide(strength) {
      guide.visible = strength > 0;
      guide.traverse(({ material }) => { if (material) material.opacity = strength; });
    },
    /** 数値を置く場所。扇の端より少し外で、体や車体に重なりにくい側 */
    labelPosition: () => positionAt(labelDeg, labelRadius),
    /** 扇の両端の言葉を置く場所 */
    endPositions: () => [first - 7, last + 7].map((deg) => positionAt(deg, (inner + outer) / 2)),
  };
}
