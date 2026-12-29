import * as THREE from 'three';
import { loftGeometry } from './meshes.js';

export const shellMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05, flatShading: true });
const ventMat = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.9, flatShading: true });

// 後ろ → 前の断面 [前後位置, 左右の半幅, 上端の高さ, 縁の高さ]。原点は頭の中心
const SECTIONS = [
  [-118, 30, 40, 4],
  [-92, 57, 72, -6],
  [-48, 74, 95, 2],
  [2, 78, 101, 12],
  [48, 71, 92, 21],
  [84, 52, 69, 27],
  [101, 27, 46, 30],
];
const ARCH_SEGMENTS = 7;

// 目（頭の中心あたり）と縁の間に額が見える、かぶる位置。前の縁が目にかからないよう、少し後ろへ傾ける
const RAISE_MM = 16;
const TILT_BACK = 0.12;

// 左の縁から頭頂を越えて右の縁へ。最後の辺が底面になる
const rings = SECTIONS.map(([x, halfWidth, top, rim]) =>
  Array.from({ length: ARCH_SEGMENTS + 1 }, (_, i) => {
    const a = Math.PI * (1 - i / ARCH_SEGMENTS);
    return { x, y: rim + (top - rim) * Math.sin(a), z: halfWidth * Math.cos(a) };
  }));

// 通気口を開ける面 [断面の番号, 左の縁から数えた面の番号]
const VENTS = [
  [1, 2], [1, 4],
  [2, 1], [2, 3], [2, 5],
  [3, 2], [3, 4],
  [4, 1], [4, 3], [4, 5],
];

/** 外側の面を一回り小さくし、少し浮かせた四角を並べる */
function ventGeometry() {
  const toVec = (p) => new THREE.Vector3(p.x, p.y, p.z);
  const positions = [];
  VENTS.forEach(([s, i]) => {
    const [a, b, c, d] = [rings[s][i], rings[s][i + 1], rings[s + 1][i + 1], rings[s + 1][i]].map(toVec);
    const normal = c.clone().sub(a).cross(d.clone().sub(b)).normalize();
    const at = (u, v) => a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v).addScaledVector(normal, 2);
    const quad = [at(0.24, 0.1), at(0.76, 0.1), at(0.66, 0.9), at(0.34, 0.9)];
    [0, 1, 2, 0, 2, 3].forEach((k) => positions.push(...quad[k].toArray()));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const shellGeo = loftGeometry([rings]);
const ventGeo = ventGeometry();
// 形は変わらないので使い回す（disposeGroup で解放しない）
[shellGeo, ventGeo].forEach((geo) => { geo.userData.shared = true; });

/** ロード用ヘルメット（ローポリ）。頭の中心を原点に、+X を前として置く */
export function createHelmet(color) {
  shellMat.color.set(color);
  const group = new THREE.Group();
  group.position.y = RAISE_MM;
  group.rotation.z = TILT_BACK;
  group.add(new THREE.Mesh(shellGeo, shellMat), new THREE.Mesh(ventGeo, ventMat));
  return group;
}
