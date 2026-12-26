import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

/**
 * カーボン風ロードフォーク（ローポリ）
 * クラウン底面の頂点をブレード上端と共有して、段差なくつなぐ
 */
export function createFork(htBottom, htTop, hub, material) {
  const group = new THREE.Group();
  const mat = material.clone();
  mat.flatShading = true;

  const down = htBottom.clone().sub(htTop).normalize(); // ステアリング軸（下向き）
  const zAxis = new THREE.Vector3(0, 0, 1);
  const foreOf = (dir) => new THREE.Vector3().crossVectors(dir, zAxis).normalize();

  // [前後, 左右] の点列を、center を通り dir に垂直な面に置く
  const section = (center, dir, outline) =>
    outline.map(([f, z]) => center.clone().addScaledVector(foreOf(dir), f).addScaledVector(zAxis, z));
  const add = (points) => group.add(new THREE.Mesh(new ConvexGeometry(points), mat));

  // クラウン: 上はヘッドチューブ(半径20)に合わせ、下は左右に広げる
  const crownEnd = htBottom.clone().addScaledVector(down, 22);
  const topOutline = Array.from({ length: 8 }, (_, i) => {
    const t = (i / 8) * Math.PI * 2;
    return [Math.cos(t) * 20.5, Math.sin(t) * 20.5];
  });
  const half = [[34, 16], [24, 46], [-24, 46], [-34, 16]]; // 片側の底面
  const bottomOutline = [...half, ...half.map(([f, z]) => [f, -z])];
  add([...section(htBottom, down, topOutline), ...section(crownEnd, down, bottomOutline)]);

  [-1, 1].forEach((side) => {
    const top = section(crownEnd, down, half.map(([f, z]) => [f, z * side]));
    const end = hub.clone().add(new THREE.Vector3(0, 0, side * 53));
    const dir = end.clone().sub(crownEnd.clone().setZ(end.z)).normalize();
    const bottom = section(end, dir, [[14, 6], [14, -6], [-14, -6], [-14, 6]]);
    add([...top, ...bottom]);

    // ドロップアウト
    const geo = new THREE.CylinderGeometry(14, 14, 12, 8);
    geo.rotateX(Math.PI / 2);
    const dropout = new THREE.Mesh(geo, mat);
    dropout.position.copy(end);
    group.add(dropout);
  });

  return group;
}
