import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loftData } from './shapes.js';

/** 断面の列（複数可）を1つのジオメトリにまとめる */
export function loftGeometry(solids) {
  const positions = [];
  const indices = [];
  solids.forEach((rings) => {
    const base = positions.length / 3;
    const data = loftData(rings);
    data.positions.forEach((v) => positions.push(v));
    data.indices.forEach((i) => indices.push(i + base));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** 種類の違うジオメトリを1つにまとめ、描画呼び出しを減らす */
export function mergeParts(parts) {
  const flat = parts.map((geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    return g;
  });
  return mergeGeometries(flat);
}

/**
 * 長さ1の六角断面の手足。placeLimb で2点の間に置く
 * profile: [位置 0〜1, 前後の半径, 左右の半径, 後ろ側へのずらし量]
 */
export function limbGeometry(profile) {
  return loftGeometry([profile.map(([t, rx, rz, shift = 0]) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return { x: shift + Math.sin(a) * rx, y: t, z: Math.cos(a) * rz };
    }))]);
}

const basis = new THREE.Matrix4();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();

/** 手足を p1 から p2 へ向ける。左右方向を固定するので、回しても軸まわりにねじれない。太さは userData.girth 倍 */
export function placeLimb(mesh, p1, p2) {
  axisY.subVectors(p2, p1);
  const len = Math.max(axisY.length(), 0.001);
  axisY.divideScalar(len);
  axisX.crossVectors(axisY, axisZ.set(0, 0, 1)).normalize();
  axisZ.crossVectors(axisX, axisY);
  mesh.position.copy(p1);
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
  const { girth = 1 } = mesh.userData;
  mesh.scale.set(girth, len, girth);
}

/** 中央の抜けた輪（リム、チェーンリング）。内側と外側で厚みを変えられる */
export function annulusGeometry(inner, outer, innerWidth, outerWidth, segments) {
  const outline = [
    [inner, -innerWidth / 2], [outer, -outerWidth / 2],
    [outer, outerWidth / 2], [inner, innerWidth / 2], [inner, -innerWidth / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(outline, segments);
  geo.rotateX(Math.PI / 2);
  return geo;
}
