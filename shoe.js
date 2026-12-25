import * as THREE from 'three';

/**
 * サイクリングシューズ（ローポリ）
 * ankle / pedal: THREE.Vector3。足首角度に合わせて靴全体を傾ける
 */
export function createShoe(ankle, pedal, upperMat, soleMat) {
  const shoe = new THREE.Group();
  shoe.position.copy(pedal);
  // computePedalingFrame の「足首はペダルより65mm上 + 傾き分」から角度を逆算
  shoe.rotation.z = -Math.atan2(ankle.y - pedal.y - 65, pedal.x - ankle.x);

  // 側面の輪郭を押し出して、角を1段だけ面取り（原点はペダル軸, X+がつま先）
  const extrude = (outline, width, bevel, material) => {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    const mesh = new THREE.Mesh(geo, material);
    shoe.add(mesh);
    return mesh;
  };


  // アッパー（かかとカップ → 履き口 → 甲 → つま先）
  extrude([
    [-172, 22], [-174, 48], [-164, 74], [-150, 70], [-125, 62], [-98, 72],
    [-68, 66], [-20, 50], [35, 40], [72, 37], [87, 29], [55, 21], [-40, 19],
  ], 94, 14, soleMat);


  return shoe;
}
