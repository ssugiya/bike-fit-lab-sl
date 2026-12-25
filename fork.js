import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

/**
 * ロードフォーク（ローポリ）: クラウン + 幅広の直線ブレード + エンド
 */
export function createFork(htBottom, htTop, hub, material) {
  const group = new THREE.Group();
  const mat = material.clone();
  mat.flatShading = true;

  const down = htBottom.clone().sub(htTop).normalize(); // ステアリング軸（下向き）
  const zAxis = new THREE.Vector3(0, 0, 1);

  // dir に垂直な8角形断面。a: 前後の半径, b: 左右の半径
  const ring = (center, dir, a, b) => {
    const fore = new THREE.Vector3().crossVectors(dir, zAxis).normalize();
    return Array.from({ length: 8 }, (_, i) => {
      const t = ((i + 0.5) / 8) * Math.PI * 2;
      return center.clone()
        .addScaledVector(fore, Math.cos(t) * a)
        .addScaledVector(zAxis, Math.sin(t) * b);
    });
  };
  const join = (r1, r2) => group.add(new THREE.Mesh(new ConvexGeometry([...r1, ...r2]), mat));

  // クラウン: ヘッドチューブ下端から左右に広がる
  const crownEnd = htBottom.clone().addScaledVector(down, 22);
  join(ring(htBottom, down, 23, 23), ring(crownEnd, down, 34, 47));

  [-1, 1].forEach((side) => {
    const start = crownEnd.clone().add(new THREE.Vector3(0, 0, side * 36));
    const end = hub.clone().add(new THREE.Vector3(0, 0, side * 53));
    const dir = end.clone().sub(start).normalize();
    // 直線ブレード。a: 横から見た幅の半分, b: 厚みの半分
    join(ring(start, dir, 32, 10), ring(end, dir, 14, 6));

    // ドロップアウト
    const geo = new THREE.CylinderGeometry(14, 14, 12, 8);
    geo.rotateX(Math.PI / 2);
    const dropout = new THREE.Mesh(geo, mat);
    dropout.position.copy(end);
    group.add(dropout);
  });

  return group;
}
