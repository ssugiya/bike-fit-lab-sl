import * as THREE from 'three';
import { annulusGeometry, mergeParts } from './meshes.js';

const TIRE_HALF_WIDTH = 14; // 28C
const SPOKES = 16;

const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.95 }); // 黒いゴム
const rimMat = new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: 0.5, metalness: 0.15, flatShading: true }); // カーボン
const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.45, metalness: 0.2 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.4, metalness: 0.3 }); // スポーク、スプロケット

/** 原点がハブ中心のホイール。スポークとスプロケットは1つのメッシュにまとめる */
export function createWheel({ wheelOuterRadius, rimOuterRadius, rimHeight }, withCassette) {
  const wheel = new THREE.Group();
  const tireCenter = wheelOuterRadius - TIRE_HALF_WIDTH;
  const rimInner = rimOuterRadius - rimHeight;

  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(tireCenter, TIRE_HALF_WIDTH, 6, 48), tireMat));
  wheel.add(new THREE.Mesh(annulusGeometry(rimInner, tireCenter + 2, 16, 27, 48), rimMat));

  const hub = new THREE.CylinderGeometry(16, 16, 100, 8);
  hub.rotateX(Math.PI / 2);
  wheel.add(new THREE.Mesh(hub, hubMat));

  const up = new THREE.Vector3(0, 1, 0);
  const steel = Array.from({ length: SPOKES }, (_, i) => {
    const a = (i / SPOKES) * Math.PI * 2;
    const from = new THREE.Vector3(0, 0, i % 2 === 0 ? 25 : -25);
    const dir = new THREE.Vector3(Math.cos(a) * rimInner, Math.sin(a) * rimInner, 0).sub(from);
    const geo = new THREE.CylinderGeometry(1.2, 1.2, dir.length(), 6, 1, true);
    geo.translate(0, dir.length() / 2, 0);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    return geo.translate(from.x, from.y, from.z);
  });
  if (withCassette) {
    [66, 52, 40, 28].forEach((radius, i) => {
      const cog = new THREE.CylinderGeometry(radius, radius, 4, 16);
      cog.rotateX(Math.PI / 2);
      steel.push(cog.translate(0, 0, 26 + i * 8)); // +z がドライブ側
    });
  }
  wheel.add(new THREE.Mesh(mergeParts(steel), steelMat));
  return wheel;
}
