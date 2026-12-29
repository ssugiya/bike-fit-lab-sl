// ==========================================
// サドル。座面とレール
// ==========================================

import * as THREE from 'three';

/**
 * 2点間を結ぶ円柱メッシュを生成
 */
function createTube(p1, p2, radius, material) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 0.001) return new THREE.Object3D();

  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/**
 * ローポリ・サドルを生成
 *
 * 上面輪郭（後部が広く、ノーズへ向けて細くなる）と側面プロファイル
 * （後部がわずかに高く、中央が沈み、ノーズがやや下がる）を
 * 断面ロフトでつなぐ。上面中央には浅い溝を付け、座面らしく見せる。
 * 原点は座面トップ中央付近、X+ が前方、単位は mm。
 */
export function createSaddle(material, railMaterial, length) {
  // [x, 半幅, 上面Y, 下面Y] 後端 → ノーズ先端
  const sections = [
    [-132, 46, -2, -16],
    [-118, 68, 2, -21],
    [-84, 70, 1, -23],
    [-40, 52, -3, -23],
    [10, 36, -5, -21],
    [62, 26, -5, -19],
    [104, 19, -3, -16],
    [132, 13, -3, -13],
    [142, 5, -5, -11],
  ];

  // 上面は左右の座骨部が高く中央が沈む八角形断面
  const ring = (halfWidth, topY, bottomY) => [
    [-halfWidth, topY - 9],
    [-halfWidth * 0.58, topY],
    [0, topY - 4],
    [halfWidth * 0.58, topY],
    [halfWidth, topY - 9],
    [halfWidth * 0.66, bottomY],
    [0, bottomY - 3],
    [-halfWidth * 0.66, bottomY],
  ];

  const positions = [];
  const indices = [];
  const ringSize = 8;

  sections.forEach(([x, halfWidth, topY, bottomY]) => {
    ring(halfWidth, topY, bottomY).forEach(([z, y]) => {
      positions.push(x, y, z);
    });
  });

  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < ringSize; i++) {
      const a = s * ringSize + i;
      const b = s * ringSize + ((i + 1) % ringSize);
      const c = (s + 1) * ringSize + i;
      const d = (s + 1) * ringSize + ((i + 1) % ringSize);
      indices.push(a, c, b, b, c, d);
    }
  }

  // 後端・ノーズ先端のキャップ（扇形）
  const capCenter = (sectionIndex) => {
    const [x, , topY, bottomY] = sections[sectionIndex];
    positions.push(x, (topY + bottomY) / 2, 0);
    return positions.length / 3 - 1;
  };
  const rearCenter = capCenter(0);
  const noseCenter = capCenter(sections.length - 1);
  const noseBase = (sections.length - 1) * ringSize;
  for (let i = 0; i < ringSize; i++) {
    const next = (i + 1) % ringSize;
    indices.push(rearCenter, next, i);
    indices.push(noseCenter, noseBase + i, noseBase + next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals(); // flatShading 前提で面ごとに陰影が付く

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, material));

  // サドルレール（後部からノーズへ収束する2本の細いチューブ）
  [-1, 1].forEach((side) => {
    const rear = new THREE.Vector3(-96, -30, side * 30);
    const mid = new THREE.Vector3(-8, -34, side * 24);
    const front = new THREE.Vector3(96, -24, side * 9);
    group.add(createTube(rear, mid, 3.2, railMaterial));
    group.add(createTube(mid, front, 3.2, railMaterial));
  });

  // 前後の中央で座面の上縁を測る。中央のくぼみは測定に含めない。
  const centerX = (sections[0][0] + sections[sections.length - 1][0]) / 2;
  const i = sections.findIndex(([x]) => x >= centerX);
  const [x0, , y0] = sections[i - 1];
  const [x1, , y1] = sections[i];
  const topY = THREE.MathUtils.lerp(y0, y1, (centerX - x0) / (x1 - x0));
  const modelLength = sections[sections.length - 1][0] - sections[0][0];
  group.scale.x = length / modelLength;
  group.position.set(-centerX * group.scale.x, -topY, 0);
  return group;
}
