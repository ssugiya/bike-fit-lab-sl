import * as THREE from 'three';
import { annulusGeometry, mergeParts } from './meshes.js';

const SPOKES = 16;

const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.95 }); // 路面に触れる黒いゴム
export const sidewallMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.95 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0x565b63, roughness: 0.5, metalness: 0.15, flatShading: true }); // タイヤと見分けがつく明るさのカーボン
const decalMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.6, side: THREE.DoubleSide });
const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.45, metalness: 0.2 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.4, metalness: 0.3 }); // スポーク、スプロケット

const RIM_INNER_WIDTH = 16;
const DISC_INNER_WIDTH = 36; // ディスクは中心ほど厚い。スプロケットには当たらない
const DISC_INNER_RADIUS = 24;
const MAX_DECAL_HALF = 34;
const DECAL_MARGIN = 9; // リムの外側の縁からロゴまで
const RIM_OUTER_WIDTH = 27;
const DECAL_BARS = 6;

/** タイヤの断面の一部を1周させる。角度は断面の中心から見た向きで、0° が路面側 */
function tireGeometry(tireCenter, half, degs) {
  const outline = degs.map((deg) => {
    const a = (deg / 180) * Math.PI;
    return new THREE.Vector2(tireCenter + Math.cos(a) * half, Math.sin(a) * half);
  });
  return new THREE.LatheGeometry(outline, 48).rotateX(Math.PI / 2);
}

/** リム側面のロゴ風の模様。左右の面に1か所ずつ。リムの深さに合わせて大きくなり、回ると流れて見える */
function decalGeometry(rimInner, rimOuter, innerWidth) {
  const depth = rimOuter - rimInner - DECAL_MARGIN;
  const half = Math.min(MAX_DECAL_HALF, depth * 0.25);
  const center = rimOuter - DECAL_MARGIN - half * 2;
  const [near, far] = [center - half, center + half];
  const point = (radius, deg, side) => {
    const a = (deg / 180) * Math.PI;
    const t = (radius - rimInner) / (rimOuter - rimInner);
    const z = (innerWidth + (RIM_OUTER_WIDTH - innerWidth) * t) / 2 + 0.8; // 斜めの側面から少し浮かせる
    return [Math.cos(a) * radius, Math.sin(a) * radius, z * side];
  };
  const positions = [];
  [1, -1].forEach((side) => {
    for (let bar = 0; bar < DECAL_BARS; bar++) {
      const deg = bar * 8;
      const [a, b, c, d] = [point(near, deg, side), point(near, deg + 5, side), point(far, deg + 7, side), point(far, deg + 2, side)];
      positions.push(...[a, b, c, a, c, d].flat());
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** 原点がハブ中心のホイール。スポークとスプロケットは1つのメッシュにまとめる */
export function createWheel({ wheelOuterRadius, rimOuterRadius, rimHeight, rearDisc = 0 }, isRear) {
  const wheel = new THREE.Group();
  const half = (wheelOuterRadius - rimOuterRadius) / 2; // タイヤの太さの半分
  const tireCenter = wheelOuterRadius - half;
  const bead = 180 - (Math.asin(Math.min(0.5, 12 / half)) / Math.PI) * 180; // 太いタイヤでも、端をリムの幅の中に収める
  const disc = isRear ? rearDisc : 0;
  const rimInner = THREE.MathUtils.lerp(rimOuterRadius - rimHeight, DISC_INNER_RADIUS, disc);
  const innerWidth = THREE.MathUtils.lerp(RIM_INNER_WIDTH, DISC_INNER_WIDTH, disc);

  const rimOuter = rimOuterRadius + 9; // タイヤの側面の色が見えるよう、リムはその内側で終わらせる
  wheel.add(new THREE.Mesh(tireGeometry(tireCenter, half, [-48, -24, 0, 24, 48]), tireMat));
  wheel.add(new THREE.Mesh(
    mergeParts([[-bead, -115, -80, -48], [48, 80, 115, bead]].map((degs) => tireGeometry(tireCenter, half, degs))),
    sidewallMat));
  wheel.add(new THREE.Mesh(annulusGeometry(rimInner, rimOuter, innerWidth, RIM_OUTER_WIDTH, 48), rimMat));
  wheel.add(new THREE.Mesh(decalGeometry(rimInner, rimOuter, innerWidth), decalMat));

  const hub = new THREE.CylinderGeometry(16, 16, 100, 8);
  hub.rotateX(Math.PI / 2);
  wheel.add(new THREE.Mesh(hub, hubMat));

  const up = new THREE.Vector3(0, 1, 0);
  const steel = disc === 1 ? [] : Array.from({ length: SPOKES }, (_, i) => {
    const a = (i / SPOKES) * Math.PI * 2;
    const from = new THREE.Vector3(0, 0, i % 2 === 0 ? 25 : -25);
    const dir = new THREE.Vector3(Math.cos(a) * rimInner, Math.sin(a) * rimInner, 0).sub(from);
    const geo = new THREE.CylinderGeometry(1.2, 1.2, dir.length(), 6, 1, true);
    geo.translate(0, dir.length() / 2, 0);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    return geo.translate(from.x, from.y, from.z);
  });
  if (isRear) {
    [66, 52, 40, 28].forEach((radius, i) => {
      const cog = new THREE.CylinderGeometry(radius, radius, 4, 16);
      cog.rotateX(Math.PI / 2);
      steel.push(cog.translate(0, 0, 26 + i * 8)); // +z がドライブ側
    });
  }
  const spokes = new THREE.Mesh(mergeParts(steel), steelMat);
  spokes.userData.noGhost = true; // 細い線は、影にしても違いが読めず、ちらつくだけになる
  wheel.add(spokes);
  return wheel;
}
